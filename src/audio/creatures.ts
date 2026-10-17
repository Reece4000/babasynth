// Little synthesized animal calls for the MPK's drum pads. Stylised and soft:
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

export const CREATURES = ['chicken', 'duck', 'cow', 'bird', 'frog', 'bubbles', 'boing', 'owl'] as const;
export type CreatureId = (typeof CREATURES)[number];

export function playCreature(ctx: Ctx, out: AudioNode, id: CreatureId, root: number, scale: Scale) {
  const t = ctx.currentTime + 0.01;
  const r = root - 12;
  switch (id) {
    case 'chicken':
      return chicken(ctx, out, t);
    case 'duck':
      return duck(ctx, out, t);
    case 'cow':
      return cow(ctx, out, t);
    case 'bird':
      return bird(ctx, out, t, r, scale);
    case 'frog':
      return frog(ctx, out, t);
    case 'bubbles':
      return bubbles(ctx, out, t);
    case 'boing':
      return boing(ctx, out, t, root);
    case 'owl':
      return owl(ctx, out, t, root, scale);
  }
}
