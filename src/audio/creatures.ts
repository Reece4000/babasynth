// Little synthesized animal calls, for the pads and for creatures tapped in the
// scene. Stylised and soft:
// they should make a toddler giggle without making a parent wince.

import { fifthOf, mtof, type Scale } from './music';

type Ctx = BaseAudioContext;

function envGain(ctx: Ctx, out: AudioNode, t: number, peak: number, attack: number, hold: number, release: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.setTargetAtTime(0, t + attack + hold, release / 5);
  g.connect(out);
  return g;
}

function panTo(ctx: Ctx, out: AudioNode, pan: number) {
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(out);
  return p;
}

/** A buzzy source pushed through vowel formants: the basis of the bird-ish and beasty calls. */
function formant(
  ctx: Ctx,
  out: AudioNode,
  t: number,
  dur: number,
  pitch: [number, number][],
  formants: [number, number, number][],
  level: number,
  type: OscillatorType = 'sawtooth',
) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(pitch[0][1], t);
  for (const [dt, f] of pitch.slice(1)) o.frequency.exponentialRampToValueAtTime(f, t + dt);
  const g = envGain(ctx, out, t, level, 0.012, Math.max(0, dur - 0.05), 0.06);
  for (const [f, q, gain] of formants) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = q;
    const fg = ctx.createGain();
    fg.gain.value = gain;
    o.connect(bp).connect(fg).connect(g);
  }
  o.start(t);
  o.stop(t + dur + 0.3);
}

function chicken(ctx: Ctx, out: AudioNode, t: number) {
  const vowel: [number, number, number][] = [
    [850, 5, 1.6],
    [1650, 7, 1],
    [2900, 9, 0.5],
  ];
  for (let i = 0; i < 3; i++) {
    const st = t + i * 0.15;
    formant(ctx, out, st, 0.085, [[0, 330], [0.08, 250]], vowel, 0.55);
  }
  formant(ctx, out, t + 0.52, 0.36, [[0, 360], [0.12, 560], [0.36, 400]], [[950, 4, 1.6], [1500, 6, 1]], 0.55);
}

function duck(ctx: Ctx, out: AudioNode, t: number) {
  for (let i = 0; i < 2; i++) {
    formant(ctx, out, t + i * 0.24, 0.17, [[0, 300], [0.17, 230]], [[1150, 9, 2.2], [2300, 10, 1]], 0.5, 'square');
  }
}

function cow(ctx: Ctx, out: AudioNode, t: number) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(118, t);
  o.frequency.linearRampToValueAtTime(150, t + 0.45);
  o.frequency.linearRampToValueAtTime(104, t + 1.25);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 6;
  lp.frequency.setValueAtTime(320, t);
  lp.frequency.linearRampToValueAtTime(950, t + 0.4);
  lp.frequency.linearRampToValueAtTime(420, t + 1.25);
  const g = envGain(ctx, out, t, 0.6, 0.18, 0.85, 0.3);
  o.connect(lp).connect(g);
  o.start(t);
  o.stop(t + 1.8);
}

function bird(ctx: Ctx, out: AudioNode, t: number, root: number, scale: Scale) {
  const tones = [...scale, 12].map((s) => mtof(root + 36 + s));
  const chirp = (st: number, f: number, len: number, up = 1.35) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f / up, st);
    o.frequency.exponentialRampToValueAtTime(f, st + len * 0.7);
    const g = envGain(ctx, out, st, 0.22, 0.008, len * 0.5, len * 0.4);
    o.connect(g);
    o.start(st);
    o.stop(st + len + 0.2);
  };
  chirp(t, tones[3], 0.08);
  chirp(t + 0.12, tones[4], 0.08);
  for (let i = 0; i < 6; i++) chirp(t + 0.3 + i * 0.055, tones[i % 2 ? 5 : 2], 0.045, 1.15);
}

// cos^8 pulse train from four harmonics, with the DC supplied by the gain's base
// value: smooth 0..1 bumps, so the ribbit pulses without clicks or polarity flips.
const PULSE_DC = 35 / 128;
const pulseWaves = new WeakMap<Ctx, PeriodicWave>();
function pulseWave(ctx: Ctx) {
  let w = pulseWaves.get(ctx);
  if (!w) {
    const real = new Float32Array([0, 56 / 128, 28 / 128, 8 / 128, 1 / 128]);
    w = ctx.createPeriodicWave(real, new Float32Array(real.length), { disableNormalization: true });
    pulseWaves.set(ctx, w);
  }
  return w;
}

function frog(ctx: Ctx, out: AudioNode, t: number) {
  const syll = (st: number, dur: number, f: number, rate: number) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(f, st);
    o.frequency.linearRampToValueAtTime(f * 1.15, st + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.Q.value = 0.5;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 2.5;
    const am = ctx.createGain();
    am.gain.value = PULSE_DC;
    const lfo = ctx.createOscillator();
    lfo.setPeriodicWave(pulseWave(ctx));
    lfo.frequency.setValueAtTime(rate, st);
    lfo.frequency.linearRampToValueAtTime(rate * 1.2, st + dur);
    lfo.connect(am.gain);
    const g = envGain(ctx, out, st, 0.8, 0.015, dur - 0.035, 0.05);
    o.connect(lp).connect(bp).connect(am).connect(g);
    o.start(st);
    lfo.start(st);
    o.stop(st + dur + 0.2);
    lfo.stop(st + dur + 0.2);
  };
  syll(t, 0.12, 130, 34);
  syll(t + 0.19, 0.17, 150, 40);
}

function bubbles(ctx: Ctx, out: AudioNode, t: number) {
  for (let i = 0; i < 8; i++) {
    const st = t + Math.random() * 0.7;
    const f0 = 260 + Math.random() * 280;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f0, st);
    o.frequency.exponentialRampToValueAtTime(f0 * 3.2, st + 0.06);
    const p = panTo(ctx, out, Math.random() * 1.4 - 0.7);
    const g = envGain(ctx, p, st, 0.3, 0.004, 0.025, 0.04);
    o.connect(g);
    o.start(st);
    o.stop(st + 0.2);
  }
}

function boing(ctx: Ctx, out: AudioNode, t: number, root: number) {
  const f = mtof(root - 12);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.5);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 13;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(f * 0.6, t);
  depth.gain.exponentialRampToValueAtTime(1, t + 0.7);
  lfo.connect(depth).connect(o.frequency);
  const g = envGain(ctx, out, t, 0.5, 0.005, 0.15, 0.6);
  o.connect(g);
  o.start(t);
  lfo.start(t);
  o.stop(t + 1);
  lfo.stop(t + 1);
}

function owl(ctx: Ctx, out: AudioNode, t: number, root: number, scale: Scale) {
  const hoo = (st: number, semis: number, dur: number) => {
    const f = mtof(root + semis);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f * 1.03, st);
    o.frequency.linearRampToValueAtTime(f * 0.97, st + dur);
    const o2 = ctx.createOscillator();
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.08;
    const g = envGain(ctx, out, st, 0.42, 0.07, dur - 0.12, 0.12);
    o.connect(g);
    o2.connect(g2).connect(g);
    o.start(st);
    o2.start(st);
    o.stop(st + dur + 0.3);
    o2.stop(st + dur + 0.3);
  };
  hoo(t, fifthOf(scale), 0.42);
  hoo(t + 0.6, scale[2], 0.22);
  hoo(t + 0.86, 0, 0.42);
}

/** Slow amplitude wobble for bleats and brays: a formant voice whose pitch and level both shake. */
function sheep(ctx: Ctx, out: AudioNode, t: number) {
  const dur = 0.62;
  const shake = ctx.createGain();
  shake.gain.value = 0.7;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 9.5;
  const depth = ctx.createGain();
  depth.gain.value = 0.3;
  lfo.connect(depth).connect(shake.gain);
  shake.connect(out);
  lfo.start(t);
  lfo.stop(t + dur + 0.4);
  const pitch: [number, number][] = [[0, 330]];
  for (let i = 1; i <= 11; i++) pitch.push([i * 0.054, i % 2 ? 372 : 318]);
  formant(ctx, shake, t, dur, pitch, [[780, 5, 1.5], [1850, 7, 0.9], [2800, 8, 0.35]], 0.5);
}

function pig(ctx: Ctx, out: AudioNode, t: number) {
  for (const [at, dur, f] of [[0, 0.11, 150], [0.17, 0.17, 185]]) {
    formant(ctx, out, t + at, dur, [[0, f], [dur, f * 0.72]], [[480, 4, 1.6], [1250, 6, 1], [2300, 8, 0.4]], 0.7);
    // the snort
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 38;
    const g = envGain(ctx, out, t + at, 0.09, 0.01, dur - 0.05, 0.05);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 1.5;
    o.connect(bp).connect(g);
    o.start(t + at);
    o.stop(t + at + dur + 0.2);
  }
}

/** A run of tiny gliding whistles: chicks, robins and mice are all made of these. */
function peeps(ctx: Ctx, out: AudioNode, t: number, notes: [number, number, number, number][], level: number) {
  for (const [at, from, to, len] of notes) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, t + at);
    o.frequency.exponentialRampToValueAtTime(to, t + at + len);
    const g = envGain(ctx, out, t + at, level, 0.006, len * 0.6, len * 0.5);
    o.connect(g);
    o.start(t + at);
    o.stop(t + at + len + 0.2);
  }
}

function chick(ctx: Ctx, out: AudioNode, t: number) {
  peeps(ctx, out, t, [[0, 2700, 3300, 0.06], [0.12, 2800, 3500, 0.06], [0.24, 3000, 2500, 0.09]], 0.2);
}

function robin(ctx: Ctx, out: AudioNode, t: number, root: number, scale: Scale) {
  const f = (d: number) => mtof(root + 24 + scale[d]);
  peeps(ctx, out, t, [[0, f(2), f(4), 0.07], [0.1, f(4), f(3), 0.06], [0.19, f(3), f(4) * 1.02, 0.05], [0.26, f(4), f(2), 0.05], [0.33, f(2), f(3), 0.12]], 0.2);
}

function penguin(ctx: Ctx, out: AudioNode, t: number) {
  const honk: [number, number, number][] = [[620, 4, 1.4], [1400, 6, 1], [2500, 8, 0.4]];
  formant(ctx, out, t, 0.1, [[0, 250], [0.1, 300]], honk, 0.5);
  formant(ctx, out, t + 0.16, 0.3, [[0, 290], [0.1, 350], [0.3, 240]], honk, 0.55);
}

function fox(ctx: Ctx, out: AudioNode, t: number) {
  const yip: [number, number, number][] = [[900, 4, 1.4], [1900, 6, 0.9]];
  formant(ctx, out, t, 0.08, [[0, 480], [0.04, 700], [0.08, 520]], yip, 0.45);
  formant(ctx, out, t + 0.15, 0.11, [[0, 520], [0.05, 780], [0.11, 540]], yip, 0.5);
}

function monkey(ctx: Ctx, out: AudioNode, t: number) {
  const oo: [number, number, number][] = [[420, 5, 1.8], [900, 7, 0.6]];
  const ah: [number, number, number][] = [[950, 4, 1.5], [1500, 6, 1], [2900, 8, 0.4]];
  formant(ctx, out, t, 0.1, [[0, 300], [0.1, 380]], oo, 0.55);
  formant(ctx, out, t + 0.16, 0.1, [[0, 320], [0.1, 420]], oo, 0.55);
  formant(ctx, out, t + 0.33, 0.12, [[0, 520], [0.06, 680], [0.12, 560]], ah, 0.5);
  formant(ctx, out, t + 0.5, 0.16, [[0, 560], [0.07, 740], [0.16, 500]], ah, 0.5);
}

function parrot(ctx: Ctx, out: AudioNode, t: number) {
  const beak: [number, number, number][] = [[1300, 5, 1.5], [2400, 7, 1], [3300, 9, 0.4]];
  formant(ctx, out, t, 0.12, [[0, 520], [0.05, 700], [0.12, 430]], beak, 0.42);
  formant(ctx, out, t + 0.19, 0.26, [[0, 600], [0.08, 820], [0.26, 420]], beak, 0.42);
}

function elephant(ctx: Ctx, out: AudioNode, t: number) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const f = o.frequency;
  f.setValueAtTime(230, t);
  f.exponentialRampToValueAtTime(420, t + 0.16);
  f.linearRampToValueAtTime(450, t + 0.6);
  f.exponentialRampToValueAtTime(300, t + 0.95);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 21;
  const depth = ctx.createGain();
  depth.gain.value = 22;
  lfo.connect(depth).connect(o.frequency);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2;
  lp.frequency.setValueAtTime(500, t);
  lp.frequency.linearRampToValueAtTime(2400, t + 0.2);
  lp.frequency.linearRampToValueAtTime(900, t + 0.95);
  const g = envGain(ctx, out, t, 0.2, 0.07, 0.72, 0.18);
  o.connect(lp).connect(g);
  o.start(t);
  lfo.start(t);
  o.stop(t + 1.3);
  lfo.stop(t + 1.3);
}

/** A purr that turns into a tiny roar. */
function cub(ctx: Ctx, out: AudioNode, t: number) {
  formant(ctx, out, t, 0.5, [[0, 140], [0.18, 210], [0.5, 125]], [[560, 4, 1.7], [1100, 6, 1], [2300, 8, 0.4]], 0.6);
}

function whale(ctx: Ctx, out: AudioNode, t: number, root: number, scale: Scale) {
  const o = ctx.createOscillator();
  const n = (d: number) => mtof(root - 12 + scale[d]);
  o.frequency.setValueAtTime(n(0), t);
  o.frequency.exponentialRampToValueAtTime(n(3), t + 0.9);
  o.frequency.exponentialRampToValueAtTime(n(2), t + 1.6);
  o.frequency.exponentialRampToValueAtTime(n(4), t + 2.3);
  const o2 = ctx.createOscillator();
  o2.type = 'triangle';
  o2.frequency.setValueAtTime(n(0) * 2, t);
  o2.frequency.exponentialRampToValueAtTime(n(3) * 2, t + 0.9);
  o2.frequency.exponentialRampToValueAtTime(n(2) * 2, t + 1.6);
  o2.frequency.exponentialRampToValueAtTime(n(4) * 2, t + 2.3);
  const g2 = ctx.createGain();
  g2.gain.value = 0.18;
  const g = envGain(ctx, out, t, 0.3, 0.35, 1.6, 0.5);
  o.connect(g);
  o2.connect(g2).connect(g);
  for (const x of [o, o2]) {
    x.start(t);
    x.stop(t + 3);
  }
}

/** One bubble with a tone: fish, jellyfish and the like. */
function bloop(ctx: Ctx, out: AudioNode, t: number) {
  peeps(ctx, out, t, [[0, 260, 720, 0.07], [0.11, 320, 980, 0.06]], 0.32);
}

function squeak(ctx: Ctx, out: AudioNode, t: number) {
  peeps(ctx, out, t, [[0, 900, 1500, 0.09], [0.13, 1400, 850, 0.12]], 0.22);
}

function pop(ctx: Ctx, out: AudioNode, t: number) {
  peeps(ctx, out, t, [[0, 420, 1100, 0.04]], 0.32);
}

/** The eight pads, in order. */
export const CREATURES = ['chicken', 'duck', 'cow', 'bird', 'frog', 'bubbles', 'boing', 'owl'] as const;
export type CreatureId =
  | (typeof CREATURES)[number]
  | 'sheep' | 'pig' | 'chick' | 'robin' | 'penguin' | 'fox' | 'monkey' | 'parrot'
  | 'elephant' | 'cub' | 'whale' | 'bloop' | 'squeak' | 'pop';

const CALLS: Record<CreatureId, (ctx: Ctx, out: AudioNode, t: number, root: number, scale: Scale) => void> = {
  chicken,
  duck,
  cow,
  bird: (ctx, out, t, root, scale) => bird(ctx, out, t, root - 12, scale),
  frog,
  bubbles,
  boing,
  owl,
  sheep,
  pig,
  chick,
  robin,
  penguin,
  fox,
  monkey,
  parrot,
  elephant,
  cub,
  whale,
  bloop,
  squeak,
  pop,
};

export function playCreature(ctx: Ctx, out: AudioNode, id: CreatureId, root: number, scale: Scale) {
  CALLS[id](ctx, out, ctx.currentTime + 0.01, root, scale);
}
