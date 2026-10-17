// Microphone: loudness for the visuals, pitch tracking for "sing along", and
// short recordings that become a playable instrument.

import { ftom } from './music';

export interface MicFrame {
  level: number; // 0..1, smoothed loudness
  freq: number | null;
  clarity: number;
}

/** McLeod-style normalised square difference pitch detector. */
export function detectPitch(buf: Float32Array, sr: number): { freq: number; clarity: number } | null {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.008) return null;

  const minLag = Math.floor(sr / 1100);
  const maxLag = Math.min(Math.floor(n / 2), Math.floor(sr / 75));
  const nsdf = new Float32Array(maxLag + 1);
  for (let tau = minLag; tau <= maxLag; tau++) {
    let acf = 0;
    let m = 0;
    for (let i = 0; i < n - tau; i++) {
      const a = buf[i];
      const b = buf[i + tau];
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }
  // Find key maxima between positive zero crossings; take the first one near the best.
  let best = 0;
  const peaks: number[] = [];
  let tau = minLag;
  while (tau < maxLag && nsdf[tau] > 0) tau++;
  while (tau < maxLag) {
    while (tau < maxLag && nsdf[tau] <= 0) tau++;
    let peakTau = tau;
    while (tau < maxLag && nsdf[tau] > 0) {
      if (nsdf[tau] > nsdf[peakTau]) peakTau = tau;
      tau++;
    }
    if (peakTau < maxLag) {
      peaks.push(peakTau);
      best = Math.max(best, nsdf[peakTau]);
    }
  }
  if (!peaks.length || best < 0.5) return null;
  const chosen = peaks.find((p) => nsdf[p] >= best * 0.88) ?? peaks[0];
  const a = nsdf[chosen - 1] ?? nsdf[chosen];
  const b = nsdf[chosen];
  const c = nsdf[chosen + 1] ?? nsdf[chosen];
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
  const period = chosen + (Number.isFinite(shift) ? Math.max(-1, Math.min(1, shift)) : 0);
  return { freq: sr / period, clarity: b };
}

export class Mic {
  private ctx: AudioContext;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private buf = new Float32Array(2048);
  private smooth = 0;
  private noiseFloor = 0.01;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  get active() {
    return !!this.stream;
  }

  async start() {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const src = this.ctx.createMediaStreamSource(this.stream);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 70;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    src.connect(hp).connect(this.analyser); // never routed to the speakers: no feedback
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser = null;
    this.smooth = 0;
  }

  read(): MicFrame {
    if (!this.analyser) return { level: 0, freq: null, clarity: 0 };
    this.analyser.getFloatTimeDomainData(this.buf);
    let s = 0;
    for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / this.buf.length);
    // Track the room's background level slowly so a humming fridge doesn't count.
    this.noiseFloor = rms < this.noiseFloor ? this.noiseFloor * 0.9 + rms * 0.1 : this.noiseFloor * 0.999 + rms * 0.001;
    const lvl = Math.min(1, Math.max(0, (rms - this.noiseFloor * 1.5) * 9));
    this.smooth = lvl > this.smooth ? this.smooth * 0.4 + lvl * 0.6 : this.smooth * 0.88 + lvl * 0.12;
    const p = detectPitch(this.buf, this.ctx.sampleRate);
    return { level: this.smooth, freq: p?.freq ?? null, clarity: p?.clarity ?? 0 };
  }

  /** Record a short clip, trim the silence, and work out what note it's on. */
  async record(seconds = 2.2): Promise<{ buffer: AudioBuffer; baseMidi: number } | null> {
    await this.start();
    const stream = this.stream!;
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const mimeType = types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((res) => (rec.onstop = () => res()));
    rec.start();
    await new Promise((r) => setTimeout(r, seconds * 1000));
    rec.stop();
    await done;
    const blob = new Blob(chunks, { type: rec.mimeType });
    const raw = await this.ctx.decodeAudioData(await blob.arrayBuffer());
    return trimAndTune(this.ctx, raw);
  }
}

function trimAndTune(ctx: BaseAudioContext, raw: AudioBuffer): { buffer: AudioBuffer; baseMidi: number } | null {
  const sr = raw.sampleRate;
  const src = raw.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < src.length; i++) peak = Math.max(peak, Math.abs(src[i]));
  if (peak < 0.02) return null;

  // Find where the sound starts and stops, in 10ms windows.
  const win = Math.floor(sr * 0.01);
  const thresh = peak * 0.12;
  let first = -1;
  let last = -1;
  for (let i = 0; i + win < src.length; i += win) {
    let m = 0;
    for (let j = i; j < i + win; j++) m = Math.max(m, Math.abs(src[j]));
    if (m > thresh) {
      if (first < 0) first = i;
      last = i + win;
    }
  }
  if (first < 0) return null;
  first = Math.max(0, first - win * 2);
  last = Math.min(src.length, last + win * 6, first + Math.floor(sr * 1.6));
  const len = last - first;

  const out = ctx.createBuffer(1, len, sr);
  const d = out.getChannelData(0);
  const gain = 0.85 / peak;
  const fadeIn = Math.floor(sr * 0.006);
  const fadeOut = Math.floor(sr * 0.12);
  for (let i = 0; i < len; i++) {
    let g = gain;
    if (i < fadeIn) g *= i / fadeIn;
    if (i > len - fadeOut) g *= (len - i) / fadeOut;
    d[i] = src[first + i] * g;
  }

  // Median pitch of the voiced frames, so the clip plays in tune with the world.
  const frame = 2048;
  const pitches: number[] = [];
  for (let i = 0; i + frame < len; i += frame / 2) {
    const p = detectPitch(d.subarray(i, i + frame), sr);
    if (p && p.clarity > 0.8 && p.freq > 80 && p.freq < 1000) pitches.push(ftom(p.freq));
  }
  pitches.sort((a, b) => a - b);
  const baseMidi = pitches.length >= 2 ? pitches[Math.floor(pitches.length / 2)] : 64;
  return { buffer: out, baseMidi };
}
