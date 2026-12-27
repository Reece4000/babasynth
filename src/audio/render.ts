// The sound workshop. Struck and plucked instruments and all the drums are
// worked out here once, sample by sample, and then simply played back. That
// allows far richer sounds than live oscillators (ringing bars, wooden bodies,
// two strings beating against each other) and costs a phone one player per note
// instead of ten oscillators. Plain arrays in, plain arrays out: no Web Audio.

const TAU = Math.PI * 2;

export type Channels = Float32Array<ArrayBuffer>[];

/** Small deterministic noise source, so every render of a note is identical. */
function noise(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2147483648 - 1;
  };
}

/** Adds one decaying sine, `t60` seconds long to -60 dB. A two-multiply resonator, so it's cheap. */
function ring(out: Float32Array, sr: number, f: number, amp: number, t60: number, from = 0) {
  if (f >= sr * 0.45 || amp === 0) return;
  const w = (TAU * f) / sr;
  const r = Math.pow(10, -3 / (t60 * sr));
  const k = 2 * r * Math.cos(w);
  const r2 = r * r;
  let y2 = 0;
  let y1 = amp * r * Math.sin(w);
  const end = Math.min(out.length, from + Math.ceil(t60 * 1.15 * sr));
  for (let i = from + 1; i < end; i++) {
    out[i] += y1;
    const y = k * y1 - r2 * y2;
    y2 = y1;
    y1 = y;
  }
}

/** Adds a burst of band-passed noise: a fingertip, a mallet, a knock on wood. */
function knock(out: Float32Array, sr: number, f: number, q: number, amp: number, t60: number, rnd: () => number, from = 0, attack = 0.0006) {
  const g = 2 * Math.sin(Math.PI * Math.min(0.22, f / sr));
  const damp = 1 / q;
  let low = 0;
  let band = 0;
  const end = Math.min(out.length, from + Math.ceil(t60 * 1.2 * sr));
  const k = -6.9 / (t60 * sr);
  const a = 1 / (attack * sr);
  for (let i = from; i < end; i++) {
    const n = i - from;
    const x = rnd() * Math.min(1, n * a) * Math.exp(k * n);
    low += g * band;
    band += g * (x - low - damp * band);
    out[i] += band * amp;
  }
}

/** Second-order peaking EQ, in place: the wooden body of a string instrument. */
function peak(d: Float32Array, sr: number, f: number, q: number, db: number) {
  const A = Math.pow(10, db / 40);
  const w = (TAU * f) / sr;
  const al = Math.sin(w) / (2 * q);
  const c = -2 * Math.cos(w);
  const a0 = 1 + al / A;
  const b0 = (1 + al * A) / a0;
  const b1 = c / a0;
  const b2 = (1 - al * A) / a0;
  const a2 = (1 - al / A) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    d[i] = y;
  }
}

/** Bring the loudest channel to `to`, and fade the last few milliseconds to nothing. */
function finish(ch: Channels, sr: number, to = 0.85): Channels {
  let top = 0;
  for (const d of ch) for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i]));
  const g = top > 0 ? to / top : 0;
  const tail = Math.min(ch[0].length, Math.floor(sr * 0.04));
  for (const d of ch) {
    const from = d.length - tail;
    for (let i = 0; i < d.length; i++) d[i] *= i < from ? g : g * ((d.length - i) / tail);
  }
  return ch;
}

// --- struck things: bars, tines, combs, glass -------------------------------

export interface Partial3 {
  r: number; // ratio to the note
  a: number; // loudness
  d: number; // seconds to -60 dB
  beat?: number; // Hz between the left and right copies: gentle movement
}

export interface StruckSpec {
  partials: Partial3[];
  knocks: { f: number; q: number; a: number; d: number }[];
  dur: number;
  attack?: number; // seconds; softens the very front
  trem?: { rate: number; depth: number }; // a vibraphone's motor
  buzz?: { f: number; a: number }; // a paper membrane rattling along, above `f` Hz
}

export function struck(sr: number, f: number, spec: StruckSpec, stereo: boolean, seed: number): Channels {
  const n = Math.ceil(sr * spec.dur);
  const ch: Channels = Array.from({ length: stereo ? 2 : 1 }, () => new Float32Array(n));
  ch.forEach((d, c) => {
    const side = stereo ? (c ? 1 : -1) : 0;
    for (const p of spec.partials) ring(d, sr, f * p.r + (side * (p.beat ?? 0)) / 2, p.a, p.d);
    if (spec.buzz) {
      // The membrane slaps against its hole on every swing, so it dies away sooner than the note.
      const keep = Math.exp((-TAU * spec.buzz.f) / sr);
      let was = Math.tanh(1);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const s = Math.tanh(4 * (d[i] + 0.25));
        y = keep * (y + s - was);
        was = s;
        d[i] += y * spec.buzz.a;
      }
    }
    const rnd = noise(seed + c * 7);
    for (const k of spec.knocks) knock(d, sr, k.f, k.q, k.a, k.d, rnd);
    if (spec.attack) {
      const k = -1 / (spec.attack * sr);
      const m = Math.min(n, Math.ceil(spec.attack * sr * 8));
      for (let i = 0; i < m; i++) d[i] *= 1 - Math.exp(k * i);
    }
    if (spec.trem) {
      const w = (TAU * spec.trem.rate) / sr;
      for (let i = 0; i < n; i++) d[i] *= 1 - spec.trem.depth * (0.5 + 0.5 * Math.sin(w * i + (c ? Math.PI * 0.6 : 0)));
    }
  });
  return finish(ch, sr);
}

// --- plucked strings (extended Karplus-Strong) ------------------------------

export interface PluckSpec {
  dur: number;
  t60: number;
  bright: number; // 0 dull .. 1 wiry
  pick: number; // where along the string it's plucked, 0..0.5
  body: [number, number, number][]; // f, q, dB
  knock?: { f: number; q: number; a: number; d: number }; // the finger, or a drum-skin belly
}

function string(out: Float32Array, sr: number, f: number, spec: PluckSpec, rnd: () => number) {
  const s = 0.5 - 0.44 * spec.bright; // the loop's one-zero lowpass, which also delays by about `s`
  const g = Math.pow(10, -3 / (spec.t60 * f));
  const delay = sr / f - s;
  const N = Math.max(2, Math.floor(delay - 0.3));
  const frac = delay - N;
  const c = (1 - frac) / (1 + frac); // allpass for the fraction of a sample, so high notes stay in tune
  const line = new Float32Array(N);
  let lp = 0;
  let mean = 0;
  const soft = 0.35 + 0.4 * spec.bright;
  for (let i = 0; i < N; i++) {
    lp += (rnd() - lp) * soft;
    line[i] = lp;
    mean += lp / N;
  }
  const at = Math.max(1, Math.round(N * spec.pick));
  const raw = line.slice();
  for (let i = 0; i < N; i++) line[i] = raw[i] - mean - 0.75 * (raw[(i - at + N) % N] - mean);
  let prev = 0, ax = 0, ay = 0;
  for (let i = 0, p = 0; i < out.length; i++) {
    const x = line[p];
    out[i] += x;
    const y = (1 - s) * x + s * prev;
    prev = x;
    const ap = c * y + ax - c * ay;
    ax = y;
    ay = ap;
    line[p] = g * ap;
    if (++p === N) p = 0;
  }
}

export function plucked(sr: number, f: number, spec: PluckSpec, stereo: boolean, seed: number): Channels {
  const n = Math.ceil(sr * spec.dur);
  const ch: Channels = Array.from({ length: stereo ? 2 : 1 }, () => new Float32Array(n));
  ch.forEach((d, c) => {
    // Two strings a hair apart, as on a twelve-string or a harp's sympathetic ring.
    const cents = stereo ? (c ? 1.6 : -1.6) : 0;
    string(d, sr, f * Math.pow(2, cents / 1200), spec, noise(seed + c * 13));
    for (const [bf, q, db] of spec.body) peak(d, sr, bf, q, db);
    const k = spec.knock ?? { f: 1900, q: 1.2, a: 0.12, d: 0.012 };
    knock(d, sr, k.f, k.q, k.a, k.d, noise(seed + 5 + c));
  });
  return finish(ch, sr);
}

// --- drums ------------------------------------------------------------------

export type DrumId =
  | 'kick' | 'thud' | 'stomp' | 'heart'
  | 'shaker' | 'shell' | 'brush' | 'sleigh'
  | 'snap' | 'clap' | 'toysnare'
  | 'wood' | 'clave' | 'tick'
  | 'bongoHi' | 'bongoLo' | 'conga'
  | 'triangle' | 'swell';

/** A drum skin or beater: a sine that drops in pitch as it decays. */
function drop(out: Float32Array, sr: number, f0: number, f1: number, fall: number, amp: number, t60: number, from = 0) {
  let ph = 0;
  const k = -6.9 / (t60 * sr);
  const end = Math.min(out.length, from + Math.ceil(t60 * 1.15 * sr));
  for (let i = from; i < end; i++) {
    const n = i - from;
    ph += (TAU * (f1 + (f0 - f1) * Math.exp(-n / (fall * sr)))) / sr;
    out[i] += Math.sin(ph) * amp * Math.exp(k * n) * Math.min(1, n / (0.0015 * sr));
  }
}

function skin(out: Float32Array, sr: number, f: number, t60: number, rnd: () => number, slap: number) {
  drop(out, sr, f * 1.18, f, 0.018, 1, t60);
  drop(out, sr, f * 1.8, f * 1.59, 0.012, 0.42, t60 * 0.5);
  drop(out, sr, f * 2.4, f * 2.14, 0.01, 0.24, t60 * 0.35);
  knock(out, sr, f * 6, 0.9, slap, 0.02, rnd);
}

/** Cheap one-pole highpass, in place. */
function thin(d: Float32Array, sr: number, f: number) {
  const a = Math.exp((-TAU * f) / sr);
  let lp = 0;
  for (let i = 0; i < d.length; i++) {
    lp = d[i] + (lp - d[i]) * a;
    d[i] -= lp;
  }
}

export function drum(sr: number, id: DrumId): Channels {
  const rnd = noise(id.length * 31 + id.charCodeAt(0) * 7 + id.charCodeAt(1));
  const make = (secs: number) => new Float32Array(Math.ceil(sr * secs));
  const fuzz = (d: Float32Array, attack: number, t60: number, amp: number, from = 0) => {
    const k = -6.9 / (t60 * sr);
    for (let i = from; i < d.length; i++) {
      const n = i - from;
      d[i] += rnd() * amp * Math.min(1, n / (attack * sr)) * Math.exp(k * Math.max(0, n - attack * sr));
    }
  };
  let d: Float32Array<ArrayBuffer>;
  switch (id) {
    case 'kick':
      d = make(0.5);
      drop(d, sr, 150, 52, 0.028, 1, 0.42);
      drop(d, sr, 300, 104, 0.02, 0.22, 0.16); // enough second harmonic for a phone speaker
      knock(d, sr, 1400, 0.8, 0.12, 0.008, rnd);
      break;
    case 'thud': // underwater, or a mitten on snow
      d = make(0.8);
      drop(d, sr, 95, 48, 0.05, 1, 0.7);
      drop(d, sr, 190, 96, 0.04, 0.3, 0.3);
      break;
    case 'stomp': // a boot on a barn floor
      d = make(0.4);
      drop(d, sr, 120, 66, 0.02, 1, 0.24);
      drop(d, sr, 260, 170, 0.012, 0.4, 0.12);
      knock(d, sr, 480, 1.1, 0.7, 0.05, rnd);
      break;
    case 'heart':
      d = make(0.6);
      drop(d, sr, 72, 50, 0.04, 1, 0.34);
      drop(d, sr, 140, 100, 0.03, 0.25, 0.2);
      break;
    case 'shaker':
      d = make(0.16);
      fuzz(d, 0.014, 0.075, 1);
      thin(d, sr, 5200);
      thin(d, sr, 4200);
      break;
    case 'shell': // a handful of seashells
      d = make(0.3);
      for (let i = 0; i < 9; i++) knock(d, sr, 2600 + (rnd() + 1) * 1700, 5, 0.6, 0.03, rnd, Math.floor(sr * (0.004 + i * 0.011 + (rnd() + 1) * 0.004)));
      break;
    case 'brush':
      d = make(0.34);
      fuzz(d, 0.05, 0.22, 1);
      thin(d, sr, 1800);
      thin(d, sr, 900);
      break;
    case 'sleigh':
      d = make(0.42);
      for (let h = 0; h < 4; h++) {
        const at = Math.floor(sr * h * 0.011);
        for (const f of [3180, 3960, 4720, 5830, 7080, 8450]) ring(d, sr, f * (1 + rnd() * 0.02), 0.2 + rnd() * 0.06, 0.24 - h * 0.03, at);
      }
      knock(d, sr, 6200, 1, 0.25, 0.05, rnd);
      break;
    case 'snap':
      d = make(0.22);
      for (const [at, a] of [[0, 0.5], [0.009, 0.35], [0.017, 1]]) knock(d, sr, 1900, 3, a, at === 0.017 ? 0.09 : 0.012, rnd, Math.floor(sr * at));
      knock(d, sr, 3300, 2, 0.4, 0.03, rnd, Math.floor(sr * 0.017));
      break;
    case 'clap':
      d = make(0.3);
      for (const [at, a] of [[0, 0.6], [0.011, 0.7], [0.021, 0.55], [0.03, 1]]) knock(d, sr, 1250, 1.6, a, at === 0.03 ? 0.13 : 0.016, rnd, Math.floor(sr * at));
      thin(d, sr, 500);
      break;
    case 'toysnare':
      d = make(0.24);
      skin(d, sr, 290, 0.13, rnd, 0.5);
      for (let i = 0; i < d.length; i++) d[i] += rnd() * 0.22 * Math.exp((-6.9 * i) / (0.11 * sr));
      thin(d, sr, 180);
      break;
    case 'wood':
      d = make(0.18);
      ring(d, sr, 820, 1, 0.09);
      ring(d, sr, 1240, 0.5, 0.06);
      ring(d, sr, 2350, 0.2, 0.03);
      knock(d, sr, 1500, 1.5, 0.4, 0.01, rnd);
      break;
    case 'clave':
      d = make(0.2);
      ring(d, sr, 1950, 1, 0.11);
      ring(d, sr, 4900, 0.16, 0.03);
      knock(d, sr, 2600, 1.5, 0.3, 0.006, rnd);
      break;
    case 'tick': // a wind-up toy
      d = make(0.07);
      ring(d, sr, 2700, 0.7, 0.02);
      ring(d, sr, 4300, 0.5, 0.012);
      knock(d, sr, 3800, 1.4, 0.6, 0.006, rnd);
      break;
    case 'bongoHi':
      d = make(0.3);
      skin(d, sr, 392, 0.17, rnd, 0.7);
      break;
    case 'bongoLo':
      d = make(0.36);
      skin(d, sr, 262, 0.22, rnd, 0.6);
      break;
    case 'conga':
      d = make(0.55);
      skin(d, sr, 174, 0.4, rnd, 0.35);
      break;
    case 'triangle':
      d = make(1.3);
      for (const [f, a, t] of [[2480, 0.5, 1.2], [4120, 1, 1], [5710, 0.6, 0.8], [7930, 0.35, 0.5]]) ring(d, sr, f, a, t);
      break;
    case 'swell': // a soft cymbal rising into something special
      d = make(3.2);
      for (let i = 0; i < d.length; i++) {
        const t = i / sr;
        d[i] = rnd() * (t < 1.5 ? Math.pow(t / 1.5, 3) : Math.exp(-(t - 1.5) * 3.2));
      }
      thin(d, sr, 4200);
      thin(d, sr, 2600);
      break;
  }
  return finish([d], sr, 0.9);
}

// --- rooms ------------------------------------------------------------------

export interface Room {
  rt: number; // seconds to -60 dB
  pre: number; // seconds before the first reflection
  bright: number; // 0..1, how much treble survives
  early: number; // strength of the first few distinct reflections
}

/** A stereo impulse response: a scatter of early reflections, then a tail that darkens as it fades. */
export function room(sr: number, r: Room): Channels {
  const n = Math.ceil(sr * (r.pre + r.rt));
  const pre = Math.floor(sr * r.pre);
  return [0, 1].map((c) => {
    const d = new Float32Array(n);
    const rnd = noise(91 + c * 17);
    const decay = -6.9 / (r.rt * sr);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = i - pre;
      const x = t / (n - pre);
      lp += (rnd() - lp) * (0.25 + 0.65 * r.bright) * (1 - 0.75 * x);
      d[i] = lp * Math.exp(decay * t) * Math.min(1, t / (sr * 0.02)); // builds, rather than slaps
    }
    for (let k = 0; k < 9; k++) {
      const at = pre + Math.floor(sr * (0.004 + 0.0085 * k + (rnd() + 1) * 0.003));
      if (at < n) d[at] += (rnd() > 0 ? 1 : -1) * r.early * Math.pow(0.8, k);
    }
    thin(d, sr, 140); // no boom
    return d;
  });
}
