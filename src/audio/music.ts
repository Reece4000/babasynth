// Music theory helpers. Each world has a five-note scale, and everything
// the player touches is snapped to it. All the scales are built only from whole
// tones and minor thirds, and the pad only uses scale tones, so nothing in the
// melody register is ever a semitone apart. That is the "no wrong notes"
// guarantee. The one exception is a chord's bass (the IV in Garden and Farm),
// which sits well over an octave below and colours the chord rather than
// clashing with it.

/** Five semitone offsets above the root, ascending, no two a semitone apart. */
export type Scale = readonly number[];

export const SCALES = {
  major: [0, 2, 4, 7, 9], // sunny, the nursery-rhyme scale
  suspended: [0, 2, 5, 7, 10], // open and floaty, no third
  dorian: [0, 3, 5, 7, 9], // soft minor with a bright sixth: a lullaby
  lydian: [0, 2, 4, 6, 9], // a raised fourth: a little bit of magic
  minor: [0, 3, 5, 7, 10], // earthy and rhythmic
  open: [0, 2, 5, 7, 9], // no third at all: still, wide, wintry
} satisfies Record<string, Scale>;

export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const ftom = (f: number) => 69 + 12 * Math.log2(f / 440);

export function degreeToMidi(root: number, scale: Scale, degree: number): number {
  return root + 12 * Math.floor(degree / 5) + scale[mod(degree, 5)];
}

/** Nearest scale degree to a MIDI note (ties go up). */
export function midiToDegree(root: number, scale: Scale, midi: number): number {
  const m = Math.round(midi);
  const near = Math.floor((m - root) / 12) * 5;
  let best = near;
  for (let d = near - 1; d <= near + 5; d++) {
    const dist = Math.abs(degreeToMidi(root, scale, d) - m);
    const bestDist = Math.abs(degreeToMidi(root, scale, best) - m);
    if (dist < bestDist || (dist === bestDist && d > best)) best = d;
  }
  return best;
}

/** The scale's fifth, or its sixth when it has no fifth (Lydian). */
export const fifthOf = (scale: Scale) => (scale.includes(7) ? 7 : scale[4]);

/**
 * Keys step through the scale one note per key, so neighbouring keys never
 * share a note. The lowest key of a 25-key board in its default octave (C3)
 * plays the root two octaves down; the board spans about five octaves.
 */
export const KEY_BOTTOM = 48;
export const KEY_SPAN = 24;
export const keyToDegree = (note: number) => note - KEY_BOTTOM - 10;
export const degreeToX = (degree: number) => Math.min(1, Math.max(0, (degree + 10) / KEY_SPAN));

export function foldIntoRange(midi: number, lo: number, hi: number): number {
  let m = midi;
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return m;
}

export interface Chord {
  bass: number; // semitones above the key root
  tones: number[]; // pitch classes above the root, all in the world's scale
}

export const chord = (bass: number, ...tones: number[]): Chord => ({ bass, tones });

export function voiceChord(root: number, chord: Chord, lo: number): number[] {
  const notes = chord.tones
    .map((pc) => foldIntoRange(root + pc, lo, lo + 11))
    .sort((a, b) => a - b);
  // Open the voicing: lift the second note an octave.
  if (notes.length >= 4) notes[1] += 12;
  return notes.sort((a, b) => a - b);
}

export function bassNote(root: number, chord: Chord, lo = 36): number {
  return foldIntoRange(root + chord.bass, lo, lo + 11);
}
