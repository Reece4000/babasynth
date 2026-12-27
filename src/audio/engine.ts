import { LIGHT } from '../core/device';
import { Bank, INSTRUMENTS, holdParam, type InstrumentDef, type InstrumentId, type Kit, type VoiceHandle, type VoiceSample } from './instruments';
import { foldIntoRange, mtof } from './music';
import { room, type DrumId, type Room } from './render';

// Rendered notes are one buffer and one filter each, so there's room for plenty.
const MAX_VOICES = LIGHT ? 16 : 28;
const MAX_BACKGROUND = LIGHT ? 6 : 12; // the band's arps and strums, ambient sparkles
const MAX_SINGERS = LIGHT ? 3 : 5;

/** The places the worlds sound like. */
const ROOMS = {
  meadow: { rt: 1.5, pre: 0.014, bright: 0.7, early: 0.5 },
  underwater: { rt: 3.4, pre: 0.03, bright: 0.3, early: 0.2 },
  barn: { rt: 1.1, pre: 0.008, bright: 0.6, early: 1.1 },
  hall: { rt: 3.6, pre: 0.026, bright: 0.5, early: 0.25 },
  nursery: { rt: 0.95, pre: 0.006, bright: 0.8, early: 0.9 },
  snowfield: { rt: 2.8, pre: 0.02, bright: 0.85, early: 0.2 },
  canopy: { rt: 1.8, pre: 0.012, bright: 0.55, early: 1.3 },
} satisfies Record<string, Room>;
export type RoomId = keyof typeof ROOMS;

/** Who joins in when a key is held down. */
interface SingerSpec {
  range: [number, number];
  tilt: number; // how fast the harmonics fall away: low is buzzy, high is pure
  odd?: boolean; // odd harmonics only, which sounds hollow
  mouth: [number, number, number][]; // formants [Hz, Q, gain]
  from: number; // slides up to the note from this fraction of it
  glide: number; // seconds that takes
  attack: number;
  vib: [number, number]; // Hz, cents
  wow: [number, number]; // the mouth opening and closing: Hz, cents
  spread: number; // cents each of the pair is off
  level: number;
}

const SINGERS = {
  // A small child, "aah".
  child: { range: [57, 80], tilt: 1.15, mouth: [[720, 5, 1], [1170, 7, 0.59], [2850, 8, 0.2]], from: 0.97, glide: 0.12, attack: 0.16, vib: [5.3, 14], wow: [1, 0], spread: 6, level: 0.5 },
  // A whale, sliding a long way up and rolling slowly.
  whale: { range: [52, 71], tilt: 1.4, mouth: [[330, 3, 1], [760, 4, 0.7], [1700, 6, 0.2]], from: 0.55, glide: 0.6, attack: 0.25, vib: [0.9, 24], wow: [0.6, 600], spread: 8, level: 0.5 },
  // A fiddle, bowed hard.
  fiddle: { range: [62, 86], tilt: 0.85, mouth: [[520, 2, 0.8], [1250, 2.2, 0.9], [2900, 2, 0.8]], from: 0.985, glide: 0.05, attack: 0.07, vib: [6.2, 18], wow: [1, 0], spread: 3, level: 0.4 },
  // A didgeridoo, its mouth going round twice a beat.
  didgeridoo: { range: [38, 50], tilt: 0.8, mouth: [[400, 4, 1], [1050, 6, 0.9], [2100, 8, 0.5]], from: 0.9, glide: 0.08, attack: 0.05, vib: [5, 4], wow: [3.47, 900], spread: 4, level: 0.6 },
  // A far-off choir, high and pure.
  choir: { range: [69, 90], tilt: 1.9, mouth: [[900, 1.2, 1], [1900, 2.5, 0.5], [3800, 3, 0.3]], from: 1, glide: 0.01, attack: 0.4, vib: [4.4, 8], wow: [1, 0], spread: 12, level: 0.42 },
  // Someone humming with their mouth shut.
  hum: { range: [50, 71], tilt: 2, mouth: [[270, 1.6, 1], [640, 4, 0.22], [2300, 6, 0.03]], from: 0.94, glide: 0.2, attack: 0.2, vib: [4.8, 16], wow: [1, 0], spread: 4, level: 0.5 },
  // A toy robot, going wah-wah-wah.
  robot: { range: [48, 69], tilt: 0.7, odd: true, mouth: [[620, 5, 1], [1450, 8, 0.9], [2500, 9, 0.35]], from: 1, glide: 0.01, attack: 0.02, vib: [7.5, 8], wow: [5, 1000], spread: 7, level: 0.5 },
} satisfies Record<string, SingerSpec>;
export type SingerId = keyof typeof SINGERS;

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

export interface PlayOpts {
  gain?: number;
  when?: number;
  pan?: number; // -1..1
}

interface Singer {
  gain: GainNode;
  oscs: OscillatorNode[];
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
  private verbIn: GainNode;
  private verbOut: GainNode;
  private rooms = new Map<RoomId, AudioBuffer>();
  private roomId: RoomId | null = null;
  private roomOut: GainNode | null = null;
  private pans: StereoPannerNode[] = [];
  private bgPans: StereoPannerNode[] = [];
  private throat: GainNode;
  private formants: BiquadFilterNode[] = [];
  private formantGains: GainNode[] = [];
  private singerVib: GainNode;
  private singers = new Map<string, Singer>();
  private singer: SingerSpec = SINGERS.child;
  private singerWaves = new Map<SingerSpec, PeriodicWave>();
  private singerRate: AudioParam;
  private wowRate: AudioParam;
  private wowDepth: GainNode;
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
    pre.gain.value = 0.62; // leaves the compressor room, so a busy moment still sounds bigger than a calm one

    // Reverb
    const verbIn = (this.verbIn = ctx.createGain());
    this.verbOut = ctx.createGain();
    this.verbOut.gain.value = 0.9;
    this.verbOut.connect(pre);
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

    // Low notes to the left, high notes to the right, like sitting at a piano.
    const row = (bus: AudioNode) =>
      Array.from({ length: 7 }, (_, i) => {
        const p = ctx.createStereoPanner();
        p.pan.value = (i - 3) / 3;
        p.connect(bus);
        return p;
      });
    this.pans = row(this.instBus);
    this.bgPans = row(this.atmosBus);

    // One throat for all the singers: a bank of formants, so each extra voice is only two oscillators.
    this.throat = ctx.createGain();
    const throatOut = ctx.createGain();
    throatOut.gain.value = 1;
    this.wowDepth = ctx.createGain();
    this.wowDepth.gain.value = 0;
    const wow = ctx.createOscillator();
    this.wowRate = wow.frequency;
    wow.connect(this.wowDepth);
    wow.start();
    this.singer.mouth.forEach(([f, q, g]) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = g;
      this.wowDepth.connect(bp.detune);
      this.throat.connect(bp).connect(fg).connect(throatOut);
      this.formants.push(bp);
      this.formantGains.push(fg);
    });
    throatOut.connect(this.instBus);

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
    const vibRate = ctx.createGain();
    vibRate.gain.value = Math.LN2 / 1200; // cents to a fraction of playback speed
    this.vibDepth.connect(vibRate);

    this.singerVib = ctx.createGain();
    this.singerVib.gain.value = 14;
    const sv = ctx.createOscillator();
    sv.frequency.value = 5.3;
    this.singerRate = sv.frequency;
    sv.connect(this.singerVib);
    sv.start();

    this.kit = { noise: makeNoise(ctx), vibrato: this.vibDepth, vibratoRate: vibRate, bank: new Bank(ctx), sample: null };
  }

  /** Move to another room, letting the old one ring out underneath. */
  setRoom(id: RoomId) {
    if (id === this.roomId) return;
    this.roomId = id;
    const ctx = this.ctx;
    const t = this.now;
    let buf = this.rooms.get(id);
    if (!buf) {
      const spec: Room = { ...ROOMS[id] };
      if (LIGHT) spec.rt = Math.min(2.2, spec.rt * 0.8);
      const ch = room(ctx.sampleRate, spec);
      buf = ctx.createBuffer(2, ch[0].length, ctx.sampleRate);
      ch.forEach((d, i) => buf!.copyToChannel(d, i));
      this.rooms.set(id, buf);
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const gate = ctx.createGain();
    gate.gain.setValueAtTime(0, t);
    gate.gain.linearRampToValueAtTime(1, t + 0.5);
    this.verbIn.connect(gate).connect(conv).connect(this.verbOut);
    const old = this.roomOut;
    if (old) {
      old.gain.cancelScheduledValues(t);
      old.gain.setTargetAtTime(0, t, 0.15);
      window.setTimeout(() => {
        this.verbIn.disconnect(old);
        old.disconnect();
      }, 1200);
    }
    this.roomOut = gate;
  }

  /** Who sings along with held notes. */
  setSinger(id: SingerId) {
    const s: SingerSpec = SINGERS[id];
    this.singer = s;
    const t = this.now;
    s.mouth.forEach(([f, q, g], i) => {
      this.formants[i].frequency.setTargetAtTime(f, t, 0.1);
      this.formants[i].Q.setTargetAtTime(q, t, 0.1);
      this.formantGains[i].gain.setTargetAtTime(g, t, 0.1);
    });
    this.singerRate.setTargetAtTime(s.vib[0], t, 0.1);
    this.singerVib.gain.setTargetAtTime(s.vib[1], t, 0.1);
    this.wowRate.setTargetAtTime(s.wow[0], t, 0.1);
    this.wowDepth.gain.setTargetAtTime(s.wow[1], t, 0.1);
  }

  private singerWave(s: SingerSpec) {
    let w = this.singerWaves.get(s);
    if (!w) {
      const im = Float32Array.from({ length: 28 }, (_, n) => (n === 0 || (s.odd && n % 2 === 0) ? 0 : 1 / Math.pow(n, s.tilt)));
      this.singerWaves.set(s, (w = this.ctx.createPeriodicWave(new Float32Array(28), im)));
    }
    return w;
  }

  /** A key is being held: a little voice joins in on the note and stays until it's let go. */
  sing(key: string, midi: number) {
    this.hush(key);
    while (this.singers.size >= MAX_SINGERS) this.hush(this.singers.keys().next().value!);
    const ctx = this.ctx;
    const t = this.now;
    const s = this.singer;
    const f = mtof(foldIntoRange(midi, s.range[0], s.range[1]));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.setTargetAtTime(s.level / Math.sqrt(1 + this.singers.size * 0.6), t, s.attack);
    gain.gain.setTargetAtTime(0, t + 7, 0.6); // a sat-on key gets tired eventually
    const oscs = [-s.spread, s.spread].map((cents) => {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.singerWave(s));
      o.frequency.setValueAtTime(f * s.from, t);
      o.frequency.exponentialRampToValueAtTime(f, t + s.glide);
      o.detune.value = cents;
      this.singerVib.connect(o.detune);
      this.vibDepth.connect(o.detune);
      o.connect(gain);
      o.start(t);
      o.stop(t + 11);
      return o;
    });
    oscs[0].onended = () => {
      for (const o of oscs) {
        try {
          this.singerVib.disconnect(o.detune);
          this.vibDepth.disconnect(o.detune);
        } catch {
          /* already gone */
        }
      }
      gain.disconnect();
    };
    gain.connect(this.throat);
    this.singers.set(key, { gain, oscs });
  }

  hush(key: string) {
    const s = this.singers.get(key);
    if (!s) return;
    this.singers.delete(key);
    const t = this.now;
    holdParam(s.gain.gain, t);
    s.gain.gain.setTargetAtTime(0, t, 0.14);
    for (const o of s.oscs) o.stop(t + 1);
  }

  drum(id: DrumId, when: number, gain: number, out: AudioNode, rate = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.kit.bank.drum(id);
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(out);
    s.start(when);
  }

  /** The nearest of seven seats, never quite at the far ends. */
  private panAt(row: StereoPannerNode[], pan: number) {
    return row[Math.round((Math.min(1, Math.max(-1, pan)) * 0.75 + 1) * 3)];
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
    const voice = inst.play(this.ctx, this.panAt(this.pans, opts.pan ?? 0), midi, amp, vel, t, this.kit);
    this.voices.push(voice);
    this.held.set(key, { voice, inst });
    return voice;
  }

  noteOff(key: string) {
    this.hush(key);
    const h = this.held.get(key);
    if (!h) return;
    this.held.delete(key);
    if (h.inst.sustain) h.voice.release(this.now);
  }

  /** Background notes from the accompaniment: no key, no density ducking. */
  playBackground(instId: InstrumentId, midi: number, amp: number, when: number, vel = 0.5, pan = 0) {
    const inst = INSTRUMENTS[instId];
    this.prune(when);
    if (this.voices.length >= MAX_VOICES) return;
    this.background = this.background.filter((b) => b.end > when);
    while (this.background.length >= MAX_BACKGROUND) this.background.shift()?.kill(when);
    const v = inst.play(this.ctx, this.panAt(this.bgPans, pan), midi, amp * inst.gain, vel, when, this.kit);
    if (inst.sustain) v.release(when + 0.35);
    this.background.push(v);
  }

  /** An output for one animal call: quieter when several overlap, and at most four at once. */
  creatureOut(level = 1): GainNode {
    const t = this.now;
    this.creatures = this.creatures.filter((c) => t - c.start < 1.8);
    while (this.creatures.length >= 4) {
      const old = this.creatures.shift()!;
      holdParam(old.gain.gain, t);
      old.gain.gain.linearRampToValueAtTime(0, t + 0.08);
    }
    const g = this.ctx.createGain();
    g.gain.value = level / Math.sqrt(1 + 0.7 * this.creatures.length);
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
    for (const k of [...this.singers.keys()]) this.hush(k);
  }

  private prune(t: number) {
    if (this.voices.length > 8) this.voices = this.voices.filter((v) => v.end > t);
  }
}
