import { LIGHT } from '../core/device';
import { INSTRUMENTS, holdParam, type InstrumentDef, type InstrumentId, type Kit, type VoiceHandle, type VoiceSample } from './instruments';

const MAX_VOICES = LIGHT ? 12 : 22;
const MAX_BACKGROUND = LIGHT ? 4 : 8; // the band's arps and strums, ambient sparkles

/**
 * iPhones mute Web Audio when the ring/silent switch is on, unless the page is
 * treated as media playback. Safari 17+ has an API for that; older iOS switches
 * over when an HTML audio element plays, so loop a silent one. Call from a tap.
 */
let iosUnmuted = false;
function unmuteIos() {
  if (iosUnmuted) return;
  iosUnmuted = true;
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    nav.audioSession.type = 'playback';
    return;
  }
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) return;
  // 0.1 s of silence as an 8 kHz, 8-bit mono WAV.
  const n = 800;
  const bytes = new Uint8Array(44 + n);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, n, true);
  bytes.fill(128, 44);
  const el = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
  el.loop = true;
  el.setAttribute('playsinline', '');
  void el.play().catch(() => {});
}

function makeNoise(ctx: BaseAudioContext, seconds = 4): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // Gently pink-ish noise (Paul Kellet's economy filter).
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
  }
  return buf;
}

function makeImpulse(ctx: BaseAudioContext, seconds = 3.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const pre = Math.floor(rate * 0.018);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      if (i < pre) {
        d[i] = 0;
        continue;
      }
      const x = (i - pre) / (len - pre);
      const env = Math.pow(1 - x, 2.6) * Math.min(1, (i - pre) / (rate * 0.01));
      const k = 0.75 - 0.6 * x; // darker as it decays, like a real room
      lp += ((Math.random() * 2 - 1) - lp) * k;
      d[i] = lp * env * 0.5;
    }
  }
  return buf;
}

export interface PlayOpts {
  gain?: number;
  when?: number;
  dest?: AudioNode;
}

export class AudioEngine {
  readonly ctx: AudioContext;
  readonly instBus: GainNode;
  readonly atmosBus: GainNode;
  readonly sfxBus: GainNode;
  readonly kit: Kit;
  readonly analyser: AnalyserNode;
  private master: GainNode;
  private tone: BiquadFilterNode;
  private reverbSend: GainNode;
  private atmosVerb: GainNode;
  private delaySend: GainNode;
  private delayL: DelayNode;
  private delayR: DelayNode;
  private delayFb: GainNode;
  private vibDepth: GainNode;
  private voices: VoiceHandle[] = [];
  private background: VoiceHandle[] = [];
  private held = new Map<string, { voice: VoiceHandle; inst: InstrumentDef }>();
  private recent: number[] = [];
  private creatures: { gain: GainNode; start: number }[] = [];
  private levelBuf: Float32Array<ArrayBuffer>;
  private baseReverb = 0.3;
  private baseDelay = 0.15;
  private spaceKnob = 0.5;
  private echoKnob = 0.5;

  constructor() {
    // A bigger buffer on phones: a little more latency, no crackles.
    const ctx = new AudioContext({ latencyHint: LIGHT ? 'balanced' : 'interactive' });
    this.ctx = ctx;

    this.instBus = ctx.createGain();
    this.atmosBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    const pre = ctx.createGain();

    // Reverb
    const verbIn = ctx.createGain();
    const conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx, LIGHT ? 2.2 : 3.4);
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.9;
    verbIn.connect(conv).connect(verbOut).connect(pre);
    this.reverbSend = ctx.createGain();
    this.atmosVerb = ctx.createGain();
    this.atmosVerb.gain.value = 0.55;
    const sfxVerb = ctx.createGain();
    sfxVerb.gain.value = 0.25;
    this.instBus.connect(this.reverbSend).connect(verbIn);
    this.atmosBus.connect(this.atmosVerb).connect(verbIn);
    this.sfxBus.connect(sfxVerb).connect(verbIn);

    // Ping-pong echo with a dark, thin feedback path so repeats sit back.
    this.delaySend = ctx.createGain();
    this.delayL = ctx.createDelay(2);
    this.delayR = ctx.createDelay(2);
    this.delayFb = ctx.createGain();
    this.delayFb.gain.value = 0.38;
    const fbLp = ctx.createBiquadFilter();
    fbLp.type = 'lowpass';
    fbLp.frequency.value = 2600;
    const fbHp = ctx.createBiquadFilter();
    fbHp.type = 'highpass';
    fbHp.frequency.value = 320;
    const merger = ctx.createChannelMerger(2);
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.8;
    const sendLp = ctx.createBiquadFilter();
    sendLp.type = 'lowpass';
    sendLp.frequency.value = 4000;
    this.instBus.connect(this.delaySend).connect(sendLp).connect(this.delayL);
    this.delayL.connect(this.delayR);
    this.delayR.connect(fbHp).connect(fbLp).connect(this.delayFb).connect(this.delayL);
    this.delayL.connect(merger, 0, 0);
    this.delayR.connect(merger, 0, 1);
    merger.connect(delayOut).connect(pre);
    const delayVerb = ctx.createGain();
    delayVerb.gain.value = 0.35;
    delayOut.connect(delayVerb).connect(verbIn);

    this.instBus.connect(pre);
    this.atmosBus.connect(pre);
    this.sfxBus.connect(pre);

    // Master: soft top end, then glue and a hard ceiling so nothing is ever harsh.
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 9000;
    this.tone.Q.value = 0.5;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 35;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.006;
    comp.release.value = 0.3;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.levelBuf = new Float32Array(this.analyser.fftSize);
    pre.connect(this.tone).connect(hp).connect(comp).connect(limiter).connect(this.master);
    this.master.connect(ctx.destination);
    this.master.connect(this.analyser);

    // Global vibrato LFO (cents) for the joystick / wobble knob.
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.6;
    this.vibDepth = ctx.createGain();
    this.vibDepth.gain.value = 0;
    vib.connect(this.vibDepth);
    vib.start();

    this.kit = { noise: makeNoise(ctx), vibrato: this.vibDepth, pluckCache: new Map(), sample: null };
  }

  get now() {
    return this.ctx.currentTime;
  }

  async resume() {
    unmuteIos();
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  setWorldMix(reverb: number, delay: number, tempo: number) {
    this.baseReverb = reverb;
    this.baseDelay = delay;
    const t = this.now;
    const dt = (60 / tempo) * 0.75; // dotted eighth
    this.delayL.delayTime.setTargetAtTime(dt, t, 0.05);
    this.delayR.delayTime.setTargetAtTime(dt, t, 0.05);
    this.applySends();
  }

  private applySends() {
    const t = this.now;
    this.reverbSend.gain.setTargetAtTime(this.baseReverb * (0.3 + this.spaceKnob * 1.4), t, 0.1);
    this.delaySend.gain.setTargetAtTime(this.baseDelay * (this.echoKnob * 2), t, 0.1);
    this.delayFb.gain.setTargetAtTime(0.2 + this.echoKnob * 0.3, t, 0.1);
  }

  /** 0..1, 0.5 = the world's own amount. */
  setSpace(v: number) {
    this.spaceKnob = v;
    this.applySends();
  }

  setEcho(v: number) {
    this.echoKnob = v;
    this.applySends();
  }

  private bright = 0.72;
  private whooshAmt = 0;

  setBrightness(v: number) {
    this.bright = v;
    this.applyTone();
  }

  /** Joystick up: open the filter right up, like a gust of wind. */
  setWhoosh(v: number) {
    this.whooshAmt = v;
    this.applyTone();
    this.reverbSend.gain.setTargetAtTime(this.baseReverb * (0.3 + this.spaceKnob * 1.4) * (1 + v * 0.8), this.now, 0.08);
  }

  private applyTone() {
    const f = 1400 * Math.pow(2, this.bright * 3.4) * (1 + this.whooshAmt * 1.6);
    this.tone.frequency.setTargetAtTime(Math.min(18000, f), this.now, 0.06);
  }

  setVolume(v: number) {
    this.master.gain.setTargetAtTime(v * 0.95, this.now, 0.05);
  }

  setWobble(v: number) {
    this.vibDepth.gain.setTargetAtTime(v * 38, this.now, 0.04);
  }

  setSample(s: VoiceSample | null) {
    this.kit.sample = s;
  }

  setAtmosphereVerb(v: number) {
    this.atmosVerb.gain.setTargetAtTime(v, this.now, 0.2);
  }

  /** RMS of what's coming out of the speakers, 0..1. */
  outputLevel(): number {
    this.analyser.getFloatTimeDomainData(this.levelBuf);
    let s = 0;
    for (let i = 0; i < this.levelBuf.length; i++) s += this.levelBuf[i] * this.levelBuf[i];
    return Math.sqrt(s / this.levelBuf.length);
  }

  /** Play a note the child asked for. Returns null if it was a duplicate. */
  noteOn(key: string, instId: InstrumentId, midi: number, vel: number, opts: PlayOpts = {}): VoiceHandle | null {
    const inst = INSTRUMENTS[instId];
    const t = Math.max(this.now, opts.when ?? 0);
    this.prune(t);

    // MIDI controllers and fast fingers can double-fire; ignore exact repeats.
    for (const v of this.voices) if (v.midi === midi && v.start <= t && t - v.start < 0.035) return null;

    const prev = this.held.get(key);
    if (prev) {
      prev.voice.release(t);
      this.held.delete(key);
    }

    // The more notes in a short window, the softer each one: a palm-smash
    // becomes a shimmer instead of a wall of sound.
    this.recent = this.recent.filter((r) => t - r < 0.4);
    this.recent.push(t);
    const density = 1 / Math.sqrt(1 + 0.55 * (this.recent.length - 1));
    const velCurve = 0.38 + 0.62 * Math.pow(vel, 0.8);
    // Gentler at the far ends of the keyboard: no boomy lows, no piercing highs.
    const tilt = midi < 50 ? 1 - Math.min(0.45, (50 - midi) * 0.035) : midi > 86 ? 1 - Math.min(0.45, (midi - 86) * 0.035) : 1;
    const amp = inst.gain * velCurve * density * tilt * (opts.gain ?? 1);

    while (this.voices.length >= MAX_VOICES) this.voices.shift()?.kill(t);
    const voice = inst.play(this.ctx, opts.dest ?? this.instBus, midi, amp, vel, t, this.kit);
    this.voices.push(voice);
    this.held.set(key, { voice, inst });
    return voice;
  }

  noteOff(key: string) {
    const h = this.held.get(key);
    if (!h) return;
    this.held.delete(key);
    if (h.inst.sustain) h.voice.release(this.now);
  }

  /** Background notes from the accompaniment: no key, no density ducking. */
  playBackground(instId: InstrumentId, midi: number, amp: number, when: number, vel = 0.5) {
    const inst = INSTRUMENTS[instId];
    this.prune(when);
    if (this.voices.length >= MAX_VOICES) return;
    this.background = this.background.filter((b) => b.end > when);
    while (this.background.length >= MAX_BACKGROUND) this.background.shift()?.kill(when);
    const v = inst.play(this.ctx, this.atmosBus, midi, amp * inst.gain, vel, when, this.kit);
    if (inst.sustain) v.release(when + 0.35);
    this.background.push(v);
  }

  /** An output for one animal call: quieter when several overlap, and at most four at once. */
  creatureOut(): GainNode {
    const t = this.now;
    this.creatures = this.creatures.filter((c) => t - c.start < 1.8);
    while (this.creatures.length >= 4) {
      const old = this.creatures.shift()!;
      holdParam(old.gain.gain, t);
      old.gain.gain.linearRampToValueAtTime(0, t + 0.08);
    }
    const g = this.ctx.createGain();
    g.gain.value = 1 / Math.sqrt(1 + 0.7 * this.creatures.length);
    g.connect(this.sfxBus);
    this.creatures.push({ gain: g, start: t });
    window.setTimeout(() => g.disconnect(), 3000);
    return g;
  }

  allNotesOff() {
    const t = this.now;
    for (const v of this.voices) v.kill(t);
    this.voices = [];
    this.held.clear();
  }

  private prune(t: number) {
    if (this.voices.length > 8) this.voices = this.voices.filter((v) => v.end > t);
  }
}
