import { INSTRUMENTS, type InstrumentId } from '../audio/instruments';
import type { RoomId, SingerId } from '../audio/engine';
import type { DrumId } from '../audio/render';
import { SCALES, chord, degreeToMidi, foldIntoRange, type Chord, type Scale } from '../audio/music';

export type WorldId = 'garden' | 'ocean' | 'farm' | 'jungle' | 'snow' | 'night' | 'toybox';

/** One drum's part: sixteen steps, and how lively things must be before it joins in. */
export interface Lane {
  sound: DrumId;
  at: number[];
  min: number;
  level?: number;
  pan?: number;
}

/** A background instrument playing the chords, as strums or one note at a time. */
export interface Comp {
  instrument: InstrumentId;
  style: 'strum' | 'arp';
  at: number[];
  level: number;
  min: number; // below nought: it plays even when nobody else does
  octave: number; // semitones
}

export type PadWave = 'strings' | 'glass' | 'reed' | 'choir' | 'organ' | 'warm';

export interface WorldConfig {
  id: WorldId;
  name: string;
  root: number; // MIDI note of the key centre; degree 0
  scale: Scale;
  tempo: number;
  swing?: number; // how late the off-beats sit, as a fraction of a step
  progression: Chord[]; // every chord tone is in the scale
  bridge: Chord[]; // played third in every four rounds, so the tune goes somewhere
  barsPerChord: number;
  instrument: InstrumentId;
  shift?: number; // semitones the instrument plays above or below the keys
  answer: InstrumentId; // voice the world's hero sings back with
  answerOctave: number;
  motif: number[]; // what the hero sings when it's tapped, in scale degrees
  room: RoomId;
  reverb: number;
  delay: number;
  singer: SingerId; // who joins in on held notes
  pad: { wave: PadWave; cutoff: number; level: number; lo: number; stabs?: number[] }; // stabs: played short, once it's lively
  bass: { instrument: 'upright' | 'round'; level: number; at: number[] }; // negative steps play the fifth
  drums: Lane[];
  fill: Lane[]; // the last bar of every eight, when it's lively
  comps: Comp[];
  texture: { kind: 'none' | 'breeze' | 'waves' | 'hush' | 'rain' | 'snow'; level: number };
  ambient: 'birds' | 'bubbles' | 'crickets' | 'sparkle' | 'jungle' | 'chimes';
  theme: { accent: string; deep: string; soft: string; sky: string };
}

/** Steps as text: 1-9 is how hard, a dot is a rest, a-i is the fifth instead of the root. */
const p = (s: string) => [...s].map((c) => (c === '.' ? 0 : c >= 'a' ? -(c.charCodeAt(0) - 96) / 9 : Number(c) / 9));

// Chords, as semitones above the root (bass first).
const I = chord(0, 0, 4, 7, 2); // add9
const IV = chord(5, 9, 0, 2, 7); // 6/9
const V = chord(7, 7, 2, 9, 4); // 6/9, no third
const vi = chord(9, 9, 0, 4, 7); // m7

export const WORLDS: Record<WorldId, WorldConfig> = {
  garden: {
    id: 'garden',
    name: 'Garden',
    root: 60,
    scale: SCALES.major,
    tempo: 90,
    swing: 0.12,
    progression: [I, IV, vi, IV],
    bridge: [vi, V, IV, V],
    barsPerChord: 2,
    instrument: 'kalimba',
    answer: 'whistle',
    answerOctave: 1,
    motif: [2, 4, 5, 4, 2, 5],
    room: 'meadow',
    reverb: 0.3,
    delay: 0.16,
    singer: 'child',
    pad: { wave: 'strings', cutoff: 1500, level: 0.1, lo: 53 },
    bass: { instrument: 'upright', level: 0.3, at: p('9.......6..4..f.') },
    drums: [
      { sound: 'shaker', at: p('..5.3.6...5.3.62'), min: 0.26, level: 0.34, pan: 0.4 },
      { sound: 'kick', at: p('9.......6.......'), min: 0.34, level: 0.62 },
      { sound: 'snap', at: p('....7.......7...'), min: 0.46, level: 0.4, pan: -0.25 },
      { sound: 'wood', at: p('......4...5...4.'), min: 0.66, level: 0.24, pan: 0.55 },
    ],
    fill: [{ sound: 'wood', at: p('........4.5.6.78'), min: 0.6, level: 0.3, pan: -0.4 }],
    comps: [
      { instrument: 'harp', style: 'strum', at: p('6...............'), level: 0.15, min: 0.3, octave: 0 },
      { instrument: 'kalimba', style: 'arp', at: p('6.....4...5.....'), level: 0.13, min: -0.2, octave: 12 },
      { instrument: 'kalimba', style: 'arp', at: p('..4.6.4.8.4.6.4.'), level: 0.2, min: 0.58, octave: 12 },
    ],
    texture: { kind: 'breeze', level: 0.018 },
    ambient: 'birds',
    theme: { accent: '#FF8A5B', deep: '#2F6B4F', soft: '#FFF3DD', sky: '#7CC9F0' },
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean',
    root: 62,
    scale: SCALES.suspended,
    tempo: 72,
    progression: [
      chord(0, 0, 7, 2, 5), // Isus
      chord(7, 7, 10, 2, 5), // v7
      chord(10, 10, 2, 5, 0), // bVII add9
      chord(5, 5, 0, 2, 7), // IV sus2
    ],
    bridge: [
      chord(10, 10, 2, 5, 0), // bVII
      chord(5, 5, 0, 2, 7), // IV
      chord(7, 7, 10, 2, 5), // v7
      chord(0, 0, 7, 2, 5), // Isus
    ],
    barsPerChord: 2,
    instrument: 'sea',
    answer: 'flute',
    answerOctave: -1,
    motif: [0, 3, 2, 4, 5],
    room: 'underwater',
    reverb: 0.48,
    delay: 0.26,
    singer: 'whale',
    pad: { wave: 'glass', cutoff: 2000, level: 0.09, lo: 45 },
    bass: { instrument: 'round', level: 0.34, at: p('9.....5.....d...') },
    drums: [
      { sound: 'shell', at: p('....5.......5..3'), min: 0.28, level: 0.3, pan: 0.45 },
      { sound: 'thud', at: p('9.........5.....'), min: 0.36, level: 0.6 },
      { sound: 'conga', at: p('......4.......53'), min: 0.55, level: 0.26, pan: -0.4 },
    ],
    fill: [{ sound: 'bongoLo', at: p('..........3.4.56'), min: 0.6, level: 0.26, pan: 0.3 }],
    comps: [
      { instrument: 'vibes', style: 'strum', at: p('6...............'), level: 0.17, min: -0.2, octave: 17 },
      { instrument: 'harp', style: 'arp', at: p('..5.4.5.6.5.4.3.'), level: 0.16, min: 0.42, octave: 17 },
    ],
    texture: { kind: 'waves', level: 0.05 },
    ambient: 'bubbles',
    theme: { accent: '#32B6C9', deep: '#123F70', soft: '#DDF6F7', sky: '#8FE3E8' },
  },
  farm: {
    id: 'farm',
    name: 'Farm',
    root: 65,
    scale: SCALES.major,
    tempo: 102,
    swing: 0.18,
    // Plain country I-IV-I-V, the sixth chords giving it a hoedown lilt.
    progression: [chord(0, 0, 4, 7, 9), IV, chord(0, 0, 4, 7, 9), V],
    bridge: [vi, IV, chord(0, 0, 4, 7, 9), V],
    barsPerChord: 1,
    instrument: 'banjo',
    answer: 'fiddle',
    answerOctave: 0,
    motif: [0, 0, 2, 3, 2, 0],
    room: 'barn',
    reverb: 0.2,
    delay: 0.1,
    singer: 'fiddle',
    pad: { wave: 'reed', cutoff: 2400, level: 0.09, lo: 57, stabs: p('....9.......9.5.') },
    bass: { instrument: 'upright', level: 0.42, at: p('9.......h.......') },
    drums: [
      { sound: 'stomp', at: p('9.......7.......'), min: 0.28, level: 0.5 },
      { sound: 'shaker', at: p('3.6.3.6.3.6.3.6.'), min: 0.34, level: 0.3, pan: 0.35 },
      { sound: 'clap', at: p('....7.......7...'), min: 0.48, level: 0.3, pan: -0.2 },
      { sound: 'wood', at: p('..3...5.4..3..5.'), min: 0.64, level: 0.24, pan: 0.5 },
    ],
    fill: [{ sound: 'wood', at: p('......5.5.6.6677'), min: 0.55, level: 0.3, pan: 0.5 }],
    comps: [
      { instrument: 'banjo', style: 'arp', at: p('7.56.57.7.56.575'), level: 0.13, min: 0.3, octave: 0 },
      { instrument: 'banjo', style: 'arp', at: p('6...5.5.6...4...'), level: 0.13, min: -0.2, octave: -7 },
    ],
    texture: { kind: 'breeze', level: 0.012 },
    ambient: 'birds',
    theme: { accent: '#E85D4A', deep: '#7A3B28', soft: '#FFF4E0', sky: '#9FD9F7' },
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle',
    root: 62,
    scale: SCALES.minor,
    tempo: 104,
    progression: [
      chord(0, 0, 3, 7, 10), // i7
      chord(3, 3, 7, 10, 0), // bIII6
      chord(10, 10, 5, 0, 3), // bVII sus
      chord(5, 5, 0, 3, 10), // iv7 sus
    ],
    bridge: [
      chord(3, 3, 7, 10, 0),
      chord(5, 5, 0, 3, 10),
      chord(10, 10, 5, 0, 3),
      chord(10, 10, 5, 0, 3),
    ],
    barsPerChord: 2,
    instrument: 'balafon',
    shift: -12,
    answer: 'horn',
    answerOctave: -1,
    motif: [0, 2, 3, 2, 5],
    room: 'canopy',
    reverb: 0.3,
    delay: 0.2,
    singer: 'didgeridoo',
    pad: { wave: 'warm', cutoff: 900, level: 0.055, lo: 50 },
    bass: { instrument: 'upright', level: 0.36, at: p('9..5..g...7..5..') },
    drums: [
      { sound: 'shaker', at: p('6.4.7.4.6.4.7.45'), min: 0.24, level: 0.28, pan: 0.5 },
      { sound: 'conga', at: p('8.....5.6.....67'), min: 0.3, level: 0.4, pan: -0.35 },
      { sound: 'bongoHi', at: p('..5.4..5..5.4.5.'), min: 0.44, level: 0.24, pan: 0.3 },
      { sound: 'bongoLo', at: p('....7......4....'), min: 0.44, level: 0.28, pan: 0.15 },
      { sound: 'clave', at: p('7..7..7...7.7...'), min: 0.66, level: 0.16, pan: -0.55 },
    ],
    fill: [
      { sound: 'bongoHi', at: p('........5566..88'), min: 0.5, level: 0.32, pan: 0.3 },
      { sound: 'conga', at: p('............77..'), min: 0.5, level: 0.42, pan: -0.35 },
    ],
    comps: [
      { instrument: 'marimba', style: 'arp', at: p('7..5..7..5..6.4.'), level: 0.17, min: -0.2, octave: 0 },
      { instrument: 'balafon', style: 'arp', at: p('..6.5...6..5..6.'), level: 0.16, min: 0.5, octave: 0 },
    ],
    texture: { kind: 'rain', level: 0.02 },
    ambient: 'jungle',
    theme: { accent: '#F2A33A', deep: '#1F5B3A', soft: '#F1F6D8', sky: '#BFE8B0' },
  },
  snow: {
    id: 'snow',
    name: 'Snow',
    root: 64,
    scale: SCALES.open,
    tempo: 80,
    progression: [
      chord(5, 5, 9, 0, 2), // IV6
      chord(0, 0, 7, 2, 9), // I6/9, no third
      chord(2, 2, 5, 9, 0), // ii7
      chord(7, 7, 0, 2, 5), // V7sus
    ],
    bridge: [
      chord(2, 2, 5, 9, 0),
      chord(9, 9, 0, 2, 5), // vi sus
      chord(5, 5, 9, 0, 2),
      chord(7, 7, 0, 2, 5),
    ],
    barsPerChord: 2,
    instrument: 'bell',
    shift: 12,
    answer: 'flute',
    answerOctave: 1,
    motif: [3, 2, 0, 2, 3, 3],
    room: 'snowfield',
    reverb: 0.42,
    delay: 0.2,
    singer: 'choir',
    pad: { wave: 'choir', cutoff: 2800, level: 0.085, lo: 62 },
    bass: { instrument: 'round', level: 0.32, at: p('9.......5..4....') },
    drums: [
      { sound: 'sleigh', at: p('6.3.7.3.6.3.7.35'), min: 0.26, level: 0.2, pan: 0.35 },
      { sound: 'thud', at: p('9.......6.4.....'), min: 0.36, level: 0.5 },
      { sound: 'brush', at: p('....6.......6...'), min: 0.48, level: 0.3, pan: -0.3 },
      { sound: 'triangle', at: p('........5.......'), min: 0.66, level: 0.1, pan: 0.6 },
    ],
    fill: [{ sound: 'sleigh', at: p('........4.5.6677'), min: 0.55, level: 0.22, pan: 0.35 }],
    comps: [
      { instrument: 'bell', style: 'arp', at: p('6.......4.....3.'), level: 0.09, min: -0.2, octave: 5 },
      { instrument: 'celesta', style: 'arp', at: p('7.4.5.4.6.4.5.3.'), level: 0.13, min: 0.45, octave: 0 },
    ],
    texture: { kind: 'snow', level: 0.016 },
    ambient: 'chimes',
    theme: { accent: '#5AA8E8', deep: '#3A5A8C', soft: '#EFF6FF', sky: '#B9C8F2' },
  },
  night: {
    id: 'night',
    name: 'Night',
    root: 63,
    scale: SCALES.dorian,
    tempo: 64,
    progression: [
      chord(0, 0, 3, 7, 9), // i6
      chord(5, 5, 9, 0, 3), // IV7, the Dorian lift
      chord(3, 3, 7, 0, 5), // bIII 6/9
      chord(5, 5, 9, 0, 3), // IV7
    ],
    bridge: [
      chord(3, 3, 7, 0, 5),
      chord(5, 5, 9, 0, 3),
      chord(0, 0, 3, 7, 9),
      chord(5, 5, 9, 0, 3),
    ],
    barsPerChord: 2,
    instrument: 'flute',
    answer: 'musicbox',
    answerOctave: 1,
    motif: [4, 3, 2, 0, 2, 0],
    room: 'hall',
    reverb: 0.52,
    delay: 0.24,
    singer: 'hum',
    pad: { wave: 'choir', cutoff: 800, level: 0.12, lo: 46 },
    bass: { instrument: 'round', level: 0.3, at: p('9.........c.....') },
    drums: [
      { sound: 'heart', at: p('9..6............'), min: 0.4, level: 0.4 },
      { sound: 'brush', at: p('........5.......'), min: 0.52, level: 0.2, pan: 0.3 },
    ],
    fill: [],
    comps: [
      { instrument: 'harp', style: 'strum', at: p('5...............'), level: 0.12, min: 0.26, octave: 5 },
      { instrument: 'musicbox', style: 'arp', at: p('6.......4.......'), level: 0.1, min: -0.2, octave: 17 },
      { instrument: 'musicbox', style: 'arp', at: p('....4.......4...'), level: 0.12, min: 0.45, octave: 17 },
    ],
    texture: { kind: 'hush', level: 0.02 },
    ambient: 'crickets',
    theme: { accent: '#9C8CFF', deep: '#2A2A66', soft: '#E9E4FF', sky: '#171B45' },
  },
  toybox: {
    id: 'toybox',
    name: 'Toybox',
    root: 61,
    scale: SCALES.lydian,
    tempo: 98,
    swing: 0.2,
    progression: [
      chord(0, 0, 4, 9, 2), // I 6/9
      chord(2, 2, 6, 9, 4), // II add9, the Lydian sparkle
      chord(9, 9, 0, 4, 2), // vi add11
      chord(2, 2, 6, 9, 4), // II
    ],
    bridge: [
      chord(9, 9, 0, 4, 2),
      chord(2, 2, 6, 9, 4),
      chord(0, 0, 4, 9, 2),
      chord(2, 2, 6, 9, 4),
    ],
    barsPerChord: 1,
    instrument: 'chip',
    answer: 'musicbox',
    answerOctave: 1,
    motif: [0, 2, 4, 2, 5, 5],
    room: 'nursery',
    reverb: 0.24,
    delay: 0.14,
    singer: 'robot',
    pad: { wave: 'organ', cutoff: 2200, level: 0.1, lo: 57, stabs: p('..9...8...9...8.') },
    bass: { instrument: 'upright', level: 0.32, at: p('9...5...7...5...') },
    drums: [
      { sound: 'tick', at: p('6.3.5.3.6.3.5.3.'), min: 0.2, level: 0.2, pan: 0.5 },
      { sound: 'kick', at: p('9.......7.......'), min: 0.34, level: 0.55 },
      { sound: 'toysnare', at: p('....7..3....7...'), min: 0.48, level: 0.28, pan: -0.2 },
      { sound: 'triangle', at: p('........5.......'), min: 0.62, level: 0.1, pan: 0.6 },
    ],
    fill: [{ sound: 'toysnare', at: p('........3.4.5567'), min: 0.55, level: 0.3, pan: -0.2 }],
    comps: [
      { instrument: 'musicbox', style: 'arp', at: p('6..5..6.....5...'), level: 0.11, min: -0.2, octave: 20 },
      { instrument: 'musicbox', style: 'arp', at: p('7.4.5.4.7.4.5.4.'), level: 0.13, min: 0.4, octave: 8 },
      { instrument: 'chip', style: 'arp', at: p('7...7...7...7.77'), level: 0.09, min: 0.7, octave: 8 },
    ],
    texture: { kind: 'none', level: 0 },
    ambient: 'sparkle',
    theme: { accent: '#FF6B8B', deep: '#7A3E50', soft: '#FFE8D1', sky: '#FFE3CC' },
  },
};

export const WORLD_ORDER: WorldId[] = ['garden', 'ocean', 'farm', 'jungle', 'snow', 'night', 'toybox'];

/** The five note colours. Every degree of the scale keeps its colour everywhere. */
export const NOTE_COLORS = ['#FF6B6B', '#FFB547', '#5FD3A0', '#4CB8F5', '#A07CF7'];

/** The note a world's own instrument plays for a degree: in its octave, and never outside its range. */
export function leadNote(w: WorldConfig, degree: number): number {
  const [lo, hi] = INSTRUMENTS[w.instrument].range;
  return foldIntoRange(degreeToMidi(w.root, w.scale, degree) + (w.shift ?? 0), lo, hi);
}
