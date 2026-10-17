import { mtof, foldIntoRange } from './music';

export type InstrumentId = 'kalimba' | 'vibes' | 'harp' | 'flute' | 'musicbox' | 'whistle' | 'voice';

export interface VoiceSample {
  buffer: AudioBuffer;
  baseMidi: number;
}

/** Shared resources every voice can draw on. */
export interface Kit {
  noise: AudioBuffer;
  vibrato: AudioNode; // a global LFO, in cents, driven by the joystick / wobble knob
  pluckCache: Map<number, { buf: AudioBuffer; rate: number }>;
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
  // Parts that fall silent early (overtones, FM modulators) stop early: on a
  // phone, a few hundred idle oscillators are the difference between clean and crackly.
  private until = new Map<AudioScheduledSourceNode, number>();
  private vibTargets: AudioParam[] = [];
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

  osc(type: OscillatorType, freq: number, vib = true): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    if (vib) {
      this.kit.vibrato.connect(o.detune);
      this.vibTargets.push(o.detune);
    }
    this.sources.push(o);
    return o;
  }

  buffer(buf: AudioBuffer, rate = 1, loop = false, vib = true): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    s.loop = loop;
    if (vib) {
      this.kit.vibrato.connect(s.detune);
      this.vibTargets.push(s.detune);
    }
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
    for (const p of this.vibTargets) {
      try {
        this.kit.vibrato.disconnect(p);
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

function percEnv(p: AudioParam, t: number, peak: number, attack: number, decay: number) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setTargetAtTime(0, t + attack, decay / 6.9);
}

// ---------------------------------------------------------------------------

const kalimba: InstrumentDef = {
  id: 'kalimba',
  range: [36, 99],
  sustain: false,
  gain: 0.62,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const D = clamp(3.4 - (midi - 60) * 0.06, 1.3, 3.8);
    const v = new Voice(ctx, out, kit, midi, t, D);
    const lp = v.filter('lowpass', 1500 + vel * 5000, 0.4);
    lp.connect(v.vca);

    // FM body: a sine whose brightness falls away almost instantly.
    const car = v.osc('sine', f);
    const mod = v.osc('sine', f, false);
    const idx = v.gain(0);
    idx.gain.setValueAtTime(f * (0.7 + vel * 1.5), t);
    idx.gain.setTargetAtTime(0, t, 0.045);
    mod.connect(idx).connect(car.frequency);
    v.stopBy(mod, t + 0.45);
    car.connect(lp);

    v.partial(f * 2, 0.12, D * 0.35, lp);
    v.partial(f * 5.95, 0.07 * vel, 0.18, lp, 0.001);

    percEnv(v.vca.gain, t, amp, 0.003, D);
    return v.begin();
  },
};

const vibes: InstrumentDef = {
  id: 'vibes',
  range: [36, 99],
  sustain: false,
  gain: 0.5,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const D = clamp(5 - (midi - 60) * 0.08, 2, 5.5);
    const v = new Voice(ctx, out, kit, midi, t, D);
    const lp = v.filter('lowpass', 3000 + vel * 3000, 0.5);
    const trem = v.gain(0.8);
    const lfo = v.osc('sine', 4.6, false);
    const depth = v.gain(0.2);
    lfo.connect(depth).connect(trem.gain);
    trem.connect(lp).connect(v.vca);

    v.partial(f, 1, D, trem, 0.004);
    v.partial(f * 4, 0.16, D * 0.3, trem, 0.002);
    v.partial(f * 10, 0.035 * vel, D * 0.06, trem, 0.001);

    percEnv(v.vca.gain, t, amp, 0.004, D);
    return v.begin();
  },
};

function pluckBuffer(ctx: BaseAudioContext, midi: number, kit: Kit) {
  const hit = kit.pluckCache.get(midi);
  if (hit) return hit;
  const sr = ctx.sampleRate;
  const f = mtof(midi);
  const N = Math.max(2, Math.round(sr / f - 0.5));
  const rate = (f * (N + 0.5)) / sr; // correct the integer delay line's tuning
  const len = Math.floor(sr * 3);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < N; i++) {
    last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; // softened burst = nylon-ish
    d[i] = last;
  }
  const loss = 0.9965;
  for (let i = N; i < len; i++) {
    const a = d[i - N];
    const b = i - N - 1 >= 0 ? d[i - N - 1] : 0;
    d[i] = loss * 0.5 * (a + b);
  }
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) for (let i = 0; i < len; i++) d[i] *= 0.9 / peak;
  const res = { buf, rate };
  kit.pluckCache.set(midi, res);
  return res;
}

const harp: InstrumentDef = {
  id: 'harp',
  range: [36, 99],
  sustain: false,
  gain: 0.7,
  play(ctx, out, midi, amp, vel, t, kit) {
    const { buf, rate } = pluckBuffer(ctx, midi, kit);
    const D = 2.9;
    const v = new Voice(ctx, out, kit, midi, t, D);
    const src = v.buffer(buf, rate);
    const lp = v.filter('lowpass', 1600 + vel * 4200, 0.5);
    const body = v.filter('peaking', 240, 1, 3);
    src.connect(body).connect(lp).connect(v.vca);
    v.vca.gain.setValueAtTime(0, t);
    v.vca.gain.linearRampToValueAtTime(amp, t + 0.002);
    v.vca.gain.setTargetAtTime(0, t + 1.6, 0.24);
    return v.begin();
  },
};

const flute: InstrumentDef = {
  id: 'flute',
  range: [36, 99],
  sustain: true,
  gain: 0.42,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const v = new Voice(ctx, out, kit, midi, t, 4.4);
    const lp = v.filter('lowpass', 2200 + vel * 1600, 0.4);
    lp.connect(v.vca);

    const o1 = v.osc('sine', f);
    const o2 = v.osc('triangle', f);
    const g2 = v.gain(0.16);
    const o3 = v.osc('sine', f * 2);
    const g3 = v.gain(0.06);
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    o3.connect(g3).connect(lp);

    // Vibrato that blooms after the attack, like a singer.
    const lfo = v.osc('sine', 5.1, false);
    const vd = v.gain(0);
    vd.gain.setValueAtTime(0, t);
    vd.gain.linearRampToValueAtTime(f * 0.0065, t + 0.7);
    lfo.connect(vd);
    vd.connect(o1.frequency);
    vd.connect(o2.frequency);

    // Breath.
    const br = v.buffer(kit.noise, 1, true, false);
    const bp = v.filter('bandpass', f * 1.6, 1.4);
    const bg = v.gain(0);
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.5, t + 0.02);
    bg.gain.setTargetAtTime(0.07, t + 0.03, 0.08);
    br.connect(bp).connect(bg).connect(lp);

    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.05);
    g.setTargetAtTime(amp * 0.78, t + 0.06, 0.25);
    g.setTargetAtTime(0, t + 3.2, 0.2); // never drone, even if a key is sat on

    v.release = (tr: number) => {
      holdParam(g, tr);
      g.setTargetAtTime(0, tr, 0.12);
      v.reschedule(tr + 0.9);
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
    const v = new Voice(ctx, out, kit, midi, t, 0.9);
    const o = v.osc('sine', f);
    o.frequency.setValueAtTime(f * 0.9, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
    o.connect(v.vca);
    v.partial(f * 2, 0.05, 0.3, v.vca);
    const g = v.vca.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + 0.018);
    g.setTargetAtTime(amp * 0.6, t + 0.03, 0.08);
    g.setTargetAtTime(0, t + 0.22, 0.08);
    return v.begin();
  },
};

const musicbox: InstrumentDef = {
  id: 'musicbox',
  range: [36, 101],
  sustain: false,
  gain: 0.5,
  play(ctx, out, midi, amp, vel, t, kit) {
    const f = mtof(midi);
    const D = clamp(3.2 - (midi - 70) * 0.06, 1.2, 3.4);
    const v = new Voice(ctx, out, kit, midi, t, D);
    const lp = v.filter('lowpass', 5000 + vel * 3000, 0.4);
    lp.connect(v.vca);
    v.partial(f, 1, D, lp, 0.001);
    v.partial(f * 2, 0.2, D * 0.45, lp, 0.001);
    v.partial(f * 3.01, 0.08, D * 0.25, lp, 0.001);
    v.partial(f * 5.43, 0.04 * vel, D * 0.1, lp, 0.001);
    // A tiny mechanical tick.
    const click = v.buffer(kit.noise, 1, false, false);
    const hp = v.filter('highpass', 3500, 0.7);
    const cg = v.gain(0);
    percEnv(cg.gain, t, 0.12, 0.001, 0.012);
    click.connect(hp).connect(cg).connect(v.vca);
    percEnv(v.vca.gain, t, amp, 0.001, D);
    return v.begin();
  },
};

const voice: InstrumentDef = {
  id: 'voice',
  range: [48, 96],
  sustain: false,
  gain: 0.85,
  play(ctx, out, midi, amp, vel, t, kit) {
    const sample = kit.sample;
    if (!sample) return kalimba.play(ctx, out, midi, amp, vel, t, kit);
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
  kalimba,
  vibes,
  harp,
  flute,
  musicbox,
  whistle,
  voice,
};
