import { mtof, foldIntoRange } from './music';
import { drum, plucked, struck, type Channels, type DrumId, type StruckSpec } from './render';
import { LIGHT } from '../core/device';

export type InstrumentId =
  | 'kalimba' | 'vibes' | 'harp' | 'musicbox' | 'celesta' | 'marimba' | 'banjo' | 'balafon' | 'bell' // struck and plucked, rendered once
  | 'upright' | 'round' // basses
  | 'flute' | 'whistle' | 'horn' | 'fiddle' | 'sea' | 'chip' // blown, bowed and electric, played live
  | 'voice'; // the child's own recording

export interface VoiceSample {
  buffer: AudioBuffer;
  baseMidi: number;
}

/** Rendered notes and drums, made when first needed and kept. */
export class Bank {
  private notes = new Map<string, AudioBuffer>();
  private drums = new Map<DrumId, AudioBuffer>();
  private ctx: BaseAudioContext;
  private queue: (() => void)[] = [];
  private busy = false;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
  }

  private toBuffer(ch: Channels): AudioBuffer {
    const b = this.ctx.createBuffer(ch.length, ch[0].length, this.ctx.sampleRate);
    ch.forEach((d, i) => b.copyToChannel(d, i));
    return b;
  }

  /** Every other semitone is rendered; the ones between are a hair of speed away. */
  note(id: InstrumentId, midi: number): { buf: AudioBuffer; rate: number } | null {
    const make = RENDERERS[id];
    if (!make) return null;
    const m = Math.round(midi / 2) * 2;
    const key = `${id}${m}`;
    let buf = this.notes.get(key);
    if (!buf) {
      buf = this.toBuffer(make(this.ctx.sampleRate, m));
      this.notes.set(key, buf);
    }
    return { buf, rate: Math.pow(2, (midi - m) / 12) };
  }

  drum(id: DrumId): AudioBuffer {
    let b = this.drums.get(id);
    if (!b) this.drums.set(id, (b = this.toBuffer(drum(this.ctx.sampleRate, id))));
    return b;
  }

  /** Get a world's notes and drums ready in idle moments, so the first touch is instant. */
  warm(notes: { id: InstrumentId; midis: number[] }[], drums: DrumId[]) {
    this.queue = [...drums.map((d) => () => void this.drum(d)), ...notes.flatMap(({ id, midis }) => midis.map((m) => () => void this.note(id, m)))];
    // Phones keep only the instruments in use: a world is several megabytes of sound.
    if (LIGHT) {
      const keep = notes.map((n) => n.id as string);
      for (const k of this.notes.keys()) if (!keep.some((id) => k.startsWith(id))) this.notes.delete(k);
    }
    if (!this.busy) this.next();
  }

  private next = () => {
    const job = this.queue.shift();
    this.busy = !!job;
    if (!job) return;
    job();
    if ('requestIdleCallback' in window) window.requestIdleCallback(this.next, { timeout: 120 });
    else setTimeout(this.next, 16);
  };
}

/** Shared resources every voice can draw on. */
export interface Kit {
  noise: AudioBuffer;
  vibrato: AudioNode; // a global LFO, in cents, driven by the joystick
  vibratoRate: AudioNode; // the same LFO as a fraction of playback speed: Safari's buffer players have no detune
  bank: Bank;
  sample: VoiceSample | null;
}

export interface VoiceHandle {
  midi: number;
  start: number;
  end: number;
  release(t: number): void;
  kill(t: number): void;
}

export interface InstrumentDef {
  id: InstrumentId;
  range: [number, number];
  sustain: boolean;
  gain: number;
  play(ctx: BaseAudioContext, out: AudioNode, midi: number, amp: number, vel: number, t: number, kit: Kit): VoiceHandle;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function holdParam(p: AudioParam, t: number) {
  if ('cancelAndHoldAtTime' in p) {
    p.cancelAndHoldAtTime(t);
  } else {
    const v = (p as AudioParam).value;
    (p as AudioParam).cancelScheduledValues(t);
    (p as AudioParam).setValueAtTime(v, t);
  }
}

class Voice implements VoiceHandle {
  readonly vca: GainNode;
  end: number;
  private sources: AudioScheduledSourceNode[] = [];
  // Parts that fall silent early (overtones, a breath) stop early.
  private until = new Map<AudioScheduledSourceNode, number>();
  private vibTargets: [AudioNode, AudioParam][] = [];
  private ctx: BaseAudioContext;
  private kit: Kit;
  midi: number;
  start: number;

  constructor(ctx: BaseAudioContext, out: AudioNode, kit: Kit, midi: number, start: number, dur: number) {
    this.ctx = ctx;
    this.kit = kit;
    this.midi = midi;
    this.start = start;
    this.end = start + dur;
    this.vca = ctx.createGain();
    this.vca.gain.value = 0;
    this.vca.connect(out);
  }

  private wobble(from: AudioNode, p: AudioParam) {
    from.connect(p);
    this.vibTargets.push([from, p]);
  }

  osc(type: OscillatorType, freq: number, vib = true): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    if (vib) this.wobble(this.kit.vibrato, o.detune);
    this.sources.push(o);
    return o;
  }

  buffer(buf: AudioBuffer, rate = 1, loop = false, vib = true): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    s.loop = loop;
    if (vib) this.wobble(this.kit.vibratoRate, s.playbackRate);
    this.sources.push(s);
    return s;
  }

  gain(v: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  filter(type: BiquadFilterType, freq: number, q = 0.7, gain = 0): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.gain.value = gain;
    return f;
  }

  /** A sine partial with its own percussive envelope. */
  partial(freq: number, level: number, decay: number, dest: AudioNode, attack = 0.002, vib = true) {
    const o = this.osc('sine', freq, vib);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, this.start);
    g.gain.linearRampToValueAtTime(level, this.start + attack);
    g.gain.setTargetAtTime(0, this.start + attack, decay / 6.9);
    o.connect(g).connect(dest);
    this.stopBy(o, this.start + attack + decay); // -60 dB by then
    return o;
  }

  /** This source has nothing left to say after `t`. */
  stopBy(s: AudioScheduledSourceNode, t: number) {
    this.until.set(s, t);
  }

  private stopAt(s: AudioScheduledSourceNode) {
    return Math.min(this.end, this.until.get(s) ?? Infinity) + 0.05;
  }

  begin(): this {
    let last: AudioScheduledSourceNode | null = null;
    for (const s of this.sources) {
      s.start(this.start);
      s.stop(this.stopAt(s));
      if (!last || this.stopAt(s) >= this.stopAt(last)) last = s;
    }
    if (last) last.onended = () => this.cleanup();
    return this;
  }

  private cleanup() {
    for (const [from, p] of this.vibTargets) {
      try {
        from.disconnect(p);
      } catch {
        /* already gone */
      }
    }
    this.vca.disconnect();
  }

  reschedule(end: number) {
    if (end >= this.end) return;
    this.end = end;
    for (const s of this.sources) {
      try {
        s.stop(this.stopAt(s));
      } catch {
        /* ignore */
      }
    }
  }

  release(_t: number) {}

  kill(t: number) {
    holdParam(this.vca.gain, t);
    this.vca.gain.linearRampToValueAtTime(0, t + 0.04);
    this.reschedule(t + 0.05);
  }
}

// --- rendered instruments ---------------------------------------------------

type Renderer = (sr: number, midi: number) => Channels;

const STEREO = !LIGHT;
const bar = (spec: (m: number) => StruckSpec): Renderer => (sr, m) => struck(sr, mtof(m), spec(m), STEREO, m);

const RENDERERS: Partial<Record<InstrumentId, Renderer>> = {
  // Steel tines on a wooden box: a round note, a bright "tink" that vanishes, a thumb on the wood.
  kalimba: bar((m) => {
    const D = clamp(3.1 - (m - 60) * 0.05, 1, 3.6);
    return {
      dur: D,
      partials: [
        { r: 1, a: 1, d: D, beat: 0.5 },
        { r: 2, a: 0.13, d: D * 0.4, beat: 0.9 },
        { r: 3, a: 0.04, d: D * 0.25 },
        { r: 5.42, a: 0.13, d: 0.24, beat: 2 },
        { r: 8.9, a: 0.05, d: 0.1 },
      ],
      knocks: [
        { f: 280, q: 2, a: 0.5, d: 0.07 },
        { f: 2300, q: 1.2, a: 0.16, d: 0.014 },
      ],
    };
  }),
  // Aluminium bars tuned 1:4:10 under soft mallets, with the motor turning.
  vibes: bar((m) => {
    const D = clamp(5 - (m - 60) * 0.075, 1.8, 5);
    return {
      dur: D,
      attack: 0.002,
      trem: { rate: 4.7, depth: 0.34 },
      partials: [
        { r: 1, a: 1, d: D, beat: 0.35 },
        { r: 4, a: 0.2, d: D * 0.3, beat: 0.8 },
        { r: 10, a: 0.045, d: D * 0.07 },
      ],
      knocks: [{ f: 520, q: 1, a: 0.16, d: 0.022 }],
    };
  }),
  // Rosewood: tuned 1:4:9.2, short, with the tube underneath blooming a moment later.
  marimba: bar((m) => {
    const D = clamp(1.55 - (m - 60) * 0.02, 0.55, 2.1);
    return {
      dur: D * 1.1,
      partials: [
        { r: 1, a: 1, d: D, beat: 0.6 },
        { r: 1.003, a: 0.35, d: D * 1.05 },
        { r: 4, a: 0.26, d: D * 0.28, beat: 1.4 },
        { r: 9.2, a: 0.08, d: D * 0.1 },
      ],
      knocks: [
        { f: 640, q: 1.1, a: 0.65, d: 0.026 },
        { f: 2100, q: 1, a: 0.12, d: 0.008 },
      ],
    };
  }),
  // A plucked steel comb in a little wooden box.
  musicbox: bar((m) => {
    const D = clamp(3.3 - (m - 70) * 0.05, 1.1, 3.4);
    return {
      dur: D,
      partials: [
        { r: 1, a: 1, d: D, beat: 0.45 },
        { r: 2, a: 0.26, d: D * 0.5, beat: 1.1 },
        { r: 3.01, a: 0.11, d: D * 0.3, beat: 0.7 },
        { r: 5.43, a: 0.07, d: D * 0.14 },
        { r: 8.2, a: 0.03, d: D * 0.06 },
      ],
      knocks: [
        { f: 4300, q: 0.9, a: 0.3, d: 0.007 },
        { f: 620, q: 1.4, a: 0.14, d: 0.03 },
      ],
    };
  }),
  // Frosted glass: a celesta with a long, airy halo.
  celesta: bar((m) => {
    const D = clamp(4 - (m - 66) * 0.065, 1.2, 4.2);
    return {
      dur: D,
      attack: 0.0016,
      partials: [
        { r: 1, a: 1, d: D, beat: 0.4 },
        { r: 2, a: 0.24, d: D * 0.6, beat: 0.9 },
        { r: 2.76, a: 0.05, d: D * 0.2 },
        { r: 4, a: 0.13, d: D * 0.32, beat: 1.6 },
        { r: 5.4, a: 0.05, d: D * 0.15 },
        { r: 8.02, a: 0.03, d: D * 0.1, beat: 2.4 },
      ],
      knocks: [{ f: 5200, q: 1, a: 0.12, d: 0.009 }],
    };
  }),
  // Nylon strings on a small wooden body, somewhere between a harp and a ukulele.
  harp: (sr, m) =>
    plucked(
      sr,
      mtof(m),
      {
        dur: clamp(2.9 - (m - 60) * 0.03, 1.3, 3),
        t60: clamp(3.4 - (m - 60) * 0.045, 1, 3.8),
        bright: clamp(0.52 + (m - 60) * 0.006, 0.4, 0.8),
        pick: 0.28,
        body: [
          [128, 1.6, 3],
          [265, 1.4, 4],
          [560, 1.2, 2.5],
        ],
      },
      STEREO,
      m,
    ),
  // Steel strings over a drum skin: all twang, and gone almost at once.
  banjo: (sr, m) =>
    plucked(
      sr,
      mtof(m),
      {
        dur: clamp(1.5 - (m - 60) * 0.015, 0.8, 1.7),
        t60: clamp(1.7 - (m - 60) * 0.025, 0.6, 2.1),
        bright: 0.95,
        pick: 0.09,
        body: [
          [310, 1.6, 4],
          [760, 1.8, 7],
          [1700, 1.4, 5],
          [3300, 1.2, 4],
        ],
        knock: { f: 420, q: 1.6, a: 0.5, d: 0.045 },
      },
      STEREO,
      m,
    ),
  // A West African balafon: a dry wooden bar over a gourd with a buzzing paper membrane.
  balafon: bar((m) => {
    const D = clamp(0.95 - (m - 50) * 0.012, 0.4, 1.1);
    return {
      dur: D * 1.1,
      partials: [
        { r: 1, a: 1, d: D, beat: 0.8 },
        { r: 3.02, a: 0.22, d: D * 0.35, beat: 1.8 },
        { r: 6.3, a: 0.12, d: D * 0.14 },
      ],
      buzz: { f: 900, a: 0.8 },
      knocks: [
        { f: 420, q: 1.4, a: 0.9, d: 0.035 },
        { f: 1500, q: 1.2, a: 0.4, d: 0.012 },
      ],
    };
  }),
  // A small cast bell: the upper tones nearly as strong as the note, all shimmering against each other.
  bell: bar((m) => {
    const D = clamp(4.8 - (m - 72) * 0.07, 1.6, 4.8);
    return {
      dur: D,
      partials: [
        { r: 1, a: 1, d: D, beat: 0.9 },
        { r: 2, a: 0.42, d: D * 0.7, beat: 1.7 },
        { r: 3, a: 0.5, d: D * 0.55, beat: 2.3 },
        { r: 4.17, a: 0.26, d: D * 0.3, beat: 3 },
        { r: 5.43, a: 0.26, d: D * 0.22, beat: 4 },
        { r: 6.79, a: 0.16, d: D * 0.15 },
        { r: 8.21, a: 0.1, d: D * 0.1 },
      ],
      knocks: [{ f: 6500, q: 0.9, a: 0.3, d: 0.03 }],
    };
  }),
  // A double bass, plucked. Strong second and third harmonics, so a phone speaker still carries the tune.
  upright: bar((m) => ({
    dur: 1.7,
    partials: [1, 0.62, 0.34, 0.16, 0.09, 0.05].map((a, i) => ({ r: i + 1, a, d: 1.9 / Math.pow(i + 1, 0.75), beat: 0.2 * i })),
    knocks: [
      { f: 180, q: 1, a: 0.35, d: 0.05 },
      { f: 1100, q: 1, a: 0.1 + (m > 45 ? 0.02 : 0), d: 0.012 },
    ],
  })),
  round: bar(() => ({
    dur: 2.4,
    attack: 0.018,
    partials: [
      { r: 1, a: 1, d: 2.6 },
      { r: 2, a: 0.34, d: 1.7, beat: 0.25 },
      { r: 3, a: 0.1, d: 1, beat: 0.4 },
    ],
    knocks: [],
  })),
};

/** Play a rendered note: one buffer, one filter that opens with a harder touch. */
function rendered(id: InstrumentId, range: [number, number], gain: number, tone: [number, number]): InstrumentDef {
  return {
    id,
    range,
    sustain: false,
    gain,
    play(ctx, out, midi, amp, vel, t, kit) {
      const { buf, rate } = kit.bank.note(id, midi)!;
      const v = new Voice(ctx, out, kit, midi, t, buf.duration / rate);
      const lp = v.filter('lowpass', tone[0] + vel * tone[1], 0.4);
      v.buffer(buf, rate).connect(lp).connect(v.vca);
      v.vca.gain.setValueAtTime(amp, t);
      return v.begin();
    },
  };
}

// --- live instruments -------------------------------------------------------

const flute: InstrumentDef = {
  id: 'flute',
  range: [36, 99],
  sustain: true,
  gain: 0.42,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 5.4);
    const lp = v.filter('lowpass', 2000 + vel * 2000, 0.4);
    lp.connect(v.vca);

    const o1 = v.osc('sine', f);
    const o2 = v.osc('triangle', f);
    const g2 = v.gain(0.2);
    const o3 = v.osc('sine', f * 2);
    const g3 = v.gain(0);
    // Overblown for an instant, like a real mouthpiece, then round.
    g3.gain.setValueAtTime(0.26, t);
    g3.gain.setTargetAtTime(0.07, t + 0.02, 0.06);
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    o3.connect(g3).connect(lp);
    for (const o of [o1, o2]) {
      o.frequency.setValueAtTime(f * 0.985, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    }

    // Vibrato that blooms after the attack, like a singer, taking the loudness with it.
    const lfo = v.osc('sine', 5.1, false);
    const vd = v.gain(0);
    vd.gain.setValueAtTime(0, t + 0.15);
    vd.gain.linearRampToValueAtTime(11, t + 0.9);
    lfo.connect(vd);
    vd.connect(o1.detune);
    vd.connect(o2.detune);

    // Breath.
    const br = v.buffer(kit.noise, 1, true, false);
    const bp = v.filter('bandpass', Math.min(6000, f * 2), 1.8);
    const bg = v.gain(0);
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.6, t + 0.025);
    bg.gain.setTargetAtTime(0.09, t + 0.035, 0.07);
    br.connect(bp).connect(bg).connect(lp);

    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.045);
    g.setTargetAtTime(amp * 0.78, t + 0.06, 0.25);
    g.setTargetAtTime(0, t + 4, 0.25); // never drone, even if a key is sat on

    v.release = (tr: number) => {
      holdParam(g, tr);
      g.setTargetAtTime(0, tr, 0.14);
      v.reschedule(tr + 1);
    };
    return v.begin();
  },
};

const whistle: InstrumentDef = {
  id: 'whistle',
  range: [67, 96],
  sustain: false,
  gain: 0.3,
  play(ctx, out, midi, amp, _vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 1);
    const o = v.osc('sine', f);
    o.frequency.setValueAtTime(f * 0.9, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
    const lfo = v.osc('sine', 6, false);
    const vd = v.gain(0);
    vd.gain.setValueAtTime(0, t + 0.08);
    vd.gain.linearRampToValueAtTime(16, t + 0.25);
    lfo.connect(vd).connect(o.detune);
    o.connect(v.vca);
    v.partial(f * 2, 0.05, 0.3, v.vca);
    const br = v.buffer(kit.noise, 1, true, false);
    const bp = v.filter('bandpass', Math.min(9000, f * 1.5), 3);
    const bg = v.gain(0.12);
    br.connect(bp).connect(bg).connect(v.vca);
    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.018);
    g.setTargetAtTime(amp * 0.6, t + 0.03, 0.08);
    g.setTargetAtTime(0, t + 0.26, 0.09);
    return v.begin();
  },
};

/** A soft, rounded horn: what an elephant would play. */
const horn: InstrumentDef = {
  id: 'horn',
  range: [45, 74],
  sustain: false,
  gain: 0.4,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 1.4);
    const lp = v.filter('lowpass', f * 1.5, 1.2);
    lp.frequency.setValueAtTime(f * 1.2, t);
    lp.frequency.linearRampToValueAtTime(Math.min(3200, f * (3.5 + vel * 3)), t + 0.09);
    lp.frequency.setTargetAtTime(f * 2.2, t + 0.12, 0.18);
    for (const cents of [-5, 5]) {
      const o = v.osc('sawtooth', f);
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      o.detune.value = cents;
      o.connect(v.gain(0.4)).connect(lp);
    }
    lp.connect(v.vca);
    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.05);
    g.setTargetAtTime(amp * 0.7, t + 0.08, 0.1);
    g.setTargetAtTime(0, t + 0.36, 0.12);
    return v.begin();
  },
};

/** A country fiddle: a bowed string in a small wooden box. */
const fiddle: InstrumentDef = {
  id: 'fiddle',
  range: [55, 93],
  sustain: true,
  gain: 0.2,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 5.4);
    const lp = v.filter('lowpass', 3200 + vel * 2600, 0.5);
    const body = v.filter('peaking', 480, 1.6, 5);
    const nose = v.filter('peaking', 1250, 1.4, 5);
    body.connect(nose).connect(lp).connect(v.vca);
    const o = v.osc('sawtooth', f);
    o.frequency.setValueAtTime(f * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    o.connect(body);
    const lfo = v.osc('sine', 6.1, false);
    const vd = v.gain(0);
    vd.gain.setValueAtTime(0, t + 0.12);
    vd.gain.linearRampToValueAtTime(15, t + 0.4);
    lfo.connect(vd).connect(o.detune);
    // The bow biting the string.
    const br = v.buffer(kit.noise, 1, true, false);
    const bp = v.filter('bandpass', 2600, 1);
    const bg = v.gain(0.5);
    bg.gain.setTargetAtTime(0.05, t + 0.02, 0.04);
    br.connect(bp).connect(bg).connect(lp);
    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.05);
    g.setTargetAtTime(amp * 0.8, t + 0.08, 0.2);
    g.setTargetAtTime(0, t + 4, 0.25);
    v.release = (tr: number) => {
      holdParam(g, tr);
      g.setTargetAtTime(0, tr, 0.09);
      v.reschedule(tr + 0.7);
    };
    return v.begin();
  },
};

/** Underwater: each note bloops up to pitch, opens like a wave breaking, then ripples as it sinks away. */
const sea: InstrumentDef = {
  id: 'sea',
  range: [38, 93],
  sustain: true,
  gain: 0.51,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 7);
    const lp = v.filter('lowpass', f, 9);
    lp.frequency.setValueAtTime(f, t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(5200, f * (5 + vel * 3)), t + 0.14);
    lp.frequency.setTargetAtTime(Math.min(2800, f * 3), t + 0.15, 0.4);
    lp.connect(v.vca);
    const ripple = v.osc('sine', 3.1, false);
    const depth = v.gain(0);
    depth.gain.setValueAtTime(0, t + 0.1);
    depth.gain.linearRampToValueAtTime(800, t + 0.7);
    ripple.connect(depth).connect(lp.detune);
    for (const [type, cents, level] of [['sawtooth', -11, 0.42], ['sawtooth', 10, 0.42], ['sawtooth', 1200, 0.16]] as const) {
      const o = v.osc(type, f);
      o.detune.value = cents;
      o.frequency.setValueAtTime(f * 0.62, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.075);
      o.connect(v.gain(level)).connect(lp);
    }
    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.02);
    g.setTargetAtTime(amp * 0.7, t + 0.08, 0.4);
    g.setTargetAtTime(0, t + 4.5, 0.4); // never drone, even if a key is sat on
    v.release = (tr: number) => {
      holdParam(g, tr);
      g.setTargetAtTime(0, tr, 0.42);
      v.reschedule(tr + 2.6);
    };
    return v.begin();
  },
};

/** A battery toy keyboard with a tiny speaker. Every note hops down from the octave above. */
const chip: InstrumentDef = {
  id: 'chip',
  range: [48, 93],
  sustain: true,
  gain: 0.38,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 5.4);
    const hp = v.filter('highpass', 280, 0.5);
    const honk = v.filter('peaking', 1600, 1.2, 6);
    const lp = v.filter('lowpass', 2800 + vel * 1800, 0.5);
    hp.connect(honk).connect(lp).connect(v.vca);
    const lfo = v.osc('sine', 7, false);
    const vd = v.gain(0);
    vd.gain.setValueAtTime(0, t + 0.22);
    vd.gain.linearRampToValueAtTime(16, t + 0.4);
    lfo.connect(vd);
    for (const [type, mul, level] of [['square', 1, 0.7], ['triangle', 2, 0.3]] as const) {
      const o = v.osc(type, f * mul);
      o.frequency.setValueAtTime(f * mul * 2, t);
      o.frequency.setValueAtTime(f * mul, t + 0.045);
      vd.connect(o.detune);
      o.connect(v.gain(level)).connect(hp);
    }
    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.003);
    g.setTargetAtTime(amp * 0.6, t + 0.05, 0.08);
    g.setTargetAtTime(0, t + 4, 0.2);
    v.release = (at: number) => {
      const tr = Math.max(at, t + 0.16); // even the quickest tap gets the whole hop
      holdParam(g, tr);
      g.setTargetAtTime(0, tr, 0.04);
      v.reschedule(tr + 0.35);
    };
    return v.begin();
  },
};

const INST_KALIMBA = rendered('kalimba', [36, 99], 0.62, [1500, 6000]);

const voice: InstrumentDef = {
  id: 'voice',
  range: [48, 96],
  sustain: false,
  gain: 0.85,
  play(ctx, out, midi, amp, vel, t, kit) {
    const sample = kit.sample;
    if (!sample) return INST_KALIMBA.play(ctx, out, midi, amp, vel, t, kit);
    // Keep the pitch near the recording so it never sounds like a chipmunk.
    const target = foldIntoRange(midi, sample.baseMidi - 7, sample.baseMidi + 9);
    const rate = Math.pow(2, (target - sample.baseMidi) / 12);
    const dur = sample.buffer.duration / rate;
    const v = new Voice(ctx, out, kit, midi, t, dur);
    const src = v.buffer(sample.buffer, rate);
    const lp = v.filter('lowpass', 4500 + vel * 4000, 0.5);
    src.connect(lp).connect(v.vca);
    v.vca.gain.setValueAtTime(0, t);
    v.vca.gain.linearRampToValueAtTime(amp, t + 0.006);
    v.vca.gain.setValueAtTime(amp, t + Math.max(0.01, dur - 0.08));
    v.vca.gain.linearRampToValueAtTime(0, t + dur);
    return v.begin();
  },
};

export const INSTRUMENTS: Record<InstrumentId, InstrumentDef> = {
  kalimba: INST_KALIMBA,
  vibes: rendered('vibes', [36, 99], 0.56, [2600, 4500]),
  harp: rendered('harp', [36, 99], 1.1, [1500, 5200]),
  musicbox: rendered('musicbox', [36, 101], 0.5, [4200, 5000]),
  celesta: rendered('celesta', [40, 101], 0.52, [3600, 6000]),
  marimba: rendered('marimba', [38, 98], 0.72, [1800, 6000]),
  banjo: rendered('banjo', [43, 96], 1.25, [3000, 7000]),
  balafon: rendered('balafon', [38, 86], 0.82, [2600, 5000]),
  bell: rendered('bell', [52, 105], 0.5, [5000, 7000]),
  upright: rendered('upright', [28, 55], 1, [700, 900]),
  round: rendered('round', [28, 55], 1, [600, 700]),
  flute,
  whistle,
  horn,
  fiddle,
  sea,
  chip,
  voice,
};
