import type { InstrumentId } from '../audio/instruments';
import { SCALES, chord, type Chord, type Scale } from '../audio/music';

export type WorldId = 'garden' | 'ocean' | 'farm' | 'night' | 'toybox';

export interface WorldConfig {
  id: WorldId;
  name: string;
  root: number; // MIDI note of the key centre; degree 0
  scale: Scale;
  tempo: number;
  progression: Chord[]; // every chord tone is in the scale
  barsPerChord: number;
  instrument: InstrumentId;
  answer: InstrumentId; // voice the world's hero sings back with
  answerOctave: number;
  reverb: number;
  delay: number;
  pad: { type: OscillatorType; cutoff: number; level: number; lo: number };
  bass: { type: OscillatorType; level: number; pattern: number[] };
  drums: { kick: number[]; shaker: number[]; tick: number[] } | null;
  comp: { instrument: InstrumentId; style: 'strum' | 'arp'; pattern: number[]; level: number; minEnergy: number; octave: number } | null;
  texture: { kind: 'none' | 'breeze' | 'waves' | 'hush'; level: number };
  ambient: 'birds' | 'bubbles' | 'crickets' | 'sparkle';
  theme: { accent: string; deep: string; soft: string };
}

const _ = 0;

// Chords, as pitch classes above the root (bass first).
const I = chord(0, 0, 4, 7, 2); // add9
const IV = chord(5, 9, 0, 2, 7); // 6/9
const vi = chord(9, 9, 0, 4, 7); // m7

export const WORLDS: Record<WorldId, WorldConfig> = {
  garden: {
    id: 'garden',
    name: 'Garden',
    root: 60,
    scale: SCALES.major,
    tempo: 88,
    progression: [I, IV, vi, IV],
    barsPerChord: 2,
    instrument: 'kalimba',
    answer: 'whistle',
    answerOctave: 1,
    reverb: 0.32,
    delay: 0.16,
    pad: { type: 'triangle', cutoff: 1100, level: 0.11, lo: 53 },
    bass: { type: 'sine', level: 0.18, pattern: [1, _, _, _, _, _, _, _, 0.6, _, _, 0.4, _, _, _, _] },
    drums: {
      kick: [1, _, _, _, _, _, _, _, 0.75, _, _, _, _, _, _, _],
      shaker: [_, _, 0.5, _, 0.25, _, 0.6, _, _, _, 0.5, _, 0.25, _, 0.6, 0.2],
      tick: [_, _, _, _, 0.5, _, _, _, _, _, _, _, 0.5, _, _, _],
    },
    comp: { instrument: 'kalimba', style: 'arp', pattern: [1, _, 0.5, _, 0.7, _, 0.5, _, 1, _, 0.5, _, 0.7, _, 0.5, _], level: 0.22, minEnergy: 0.62, octave: 12 },
    texture: { kind: 'breeze', level: 0.018 },
    ambient: 'birds',
    theme: { accent: '#FF8A5B', deep: '#2F6B4F', soft: '#FFF3DD' },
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
    barsPerChord: 2,
    instrument: 'vibes',
    answer: 'flute',
    answerOctave: -1,
    reverb: 0.5,
    delay: 0.26,
    pad: { type: 'sine', cutoff: 1800, level: 0.13, lo: 50 },
    bass: { type: 'sine', level: 0.2, pattern: [1, _, _, _, _, _, 0.5, _, _, _, _, _, _, _, _, _] },
    drums: {
      kick: [1, _, _, _, _, _, _, _, _, _, 0.5, _, _, _, _, _],
      shaker: [_, _, _, _, 0.5, _, _, _, _, _, _, _, 0.5, _, _, 0.2],
      tick: [_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _],
    },
    comp: { instrument: 'vibes', style: 'strum', pattern: [0.6, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _], level: 0.16, minEnergy: 0.3, octave: 12 },
    texture: { kind: 'waves', level: 0.07 },
    ambient: 'bubbles',
    theme: { accent: '#32B6C9', deep: '#123F70', soft: '#DDF6F7' },
  },
  farm: {
    id: 'farm',
    name: 'Farm',
    root: 65,
    scale: SCALES.major,
    tempo: 100,
    // Plain country I-IV-I-V, the sixth chords giving it a hoedown lilt.
    progression: [
      chord(0, 0, 4, 7, 9), // I6
      IV,
      chord(0, 0, 4, 7, 9), // I6
      chord(7, 7, 2, 4, 9), // V6/9, no third
    ],
    barsPerChord: 1,
    instrument: 'harp',
    answer: 'whistle',
    answerOctave: 2,
    reverb: 0.22,
    delay: 0.12,
    pad: { type: 'triangle', cutoff: 900, level: 0.08, lo: 52 },
    bass: { type: 'triangle', level: 0.17, pattern: [1, _, _, _, _, _, _, _, 0.7, _, _, _, _, _, _, _] },
    drums: {
      kick: [1, _, _, _, _, _, _, _, 0.8, _, _, _, _, _, _, _],
      shaker: [0.3, _, 0.6, _, 0.3, _, 0.6, _, 0.3, _, 0.6, _, 0.3, _, 0.6, _],
      tick: [_, _, _, _, 0.6, _, _, _, _, _, _, _, 0.6, _, _, 0.3],
    },
    comp: { instrument: 'harp', style: 'strum', pattern: [_, _, _, _, 0.7, _, _, _, _, _, _, _, 0.7, _, 0.4, _], level: 0.2, minEnergy: 0.25, octave: 0 },
    texture: { kind: 'breeze', level: 0.012 },
    ambient: 'birds',
    theme: { accent: '#E85D4A', deep: '#6B3F1F', soft: '#FFF4E0' },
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
    barsPerChord: 2,
    instrument: 'flute',
    answer: 'musicbox',
    answerOctave: 1,
    reverb: 0.58,
    delay: 0.24,
    pad: { type: 'sawtooth', cutoff: 650, level: 0.1, lo: 51 },
    bass: { type: 'sine', level: 0.17, pattern: [1, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _] },
    drums: null,
    comp: { instrument: 'musicbox', style: 'arp', pattern: [0.6, _, _, _, 0.4, _, _, _, 0.5, _, _, _, 0.4, _, _, _], level: 0.12, minEnergy: 0.35, octave: 12 },
    texture: { kind: 'hush', level: 0.02 },
    ambient: 'crickets',
    theme: { accent: '#9C8CFF', deep: '#1B1F4B', soft: '#E9E4FF' },
  },
  toybox: {
    id: 'toybox',
    name: 'Toybox',
    root: 61,
    scale: SCALES.lydian,
    tempo: 96,
    progression: [
      chord(0, 0, 4, 9, 2), // I 6/9
      chord(2, 2, 6, 9, 4), // II add9, the Lydian sparkle
      chord(9, 9, 0, 4, 2), // vi add11
      chord(2, 2, 6, 9, 4), // II
    ],
    barsPerChord: 1,
    instrument: 'musicbox',
    answer: 'kalimba',
    answerOctave: 0,
    reverb: 0.26,
    delay: 0.14,
    pad: { type: 'triangle', cutoff: 1300, level: 0.08, lo: 53 },
    bass: { type: 'triangle', level: 0.17, pattern: [1, _, _, _, 0.5, _, _, _, 0.8, _, _, _, 0.5, _, _, _] },
    drums: {
      kick: [1, _, _, _, _, _, _, _, 0.7, _, _, _, _, _, _, _],
      shaker: [_, _, 0.4, _, _, _, 0.4, _, _, _, 0.4, _, _, _, 0.4, _],
      tick: [_, _, _, _, 0.7, _, _, 0.3, _, _, _, _, 0.7, _, _, _],
    },
    comp: { instrument: 'kalimba', style: 'arp', pattern: [0.8, _, 0.4, _, 0.6, _, 0.4, _, 0.8, _, 0.4, _, 0.6, _, 0.4, _], level: 0.16, minEnergy: 0.6, octave: 0 },
    texture: { kind: 'none', level: 0 },
    ambient: 'sparkle',
    theme: { accent: '#FF6B8B', deep: '#7A3E2B', soft: '#FFE8D1' },
  },
};

export const WORLD_ORDER: WorldId[] = ['garden', 'ocean', 'farm', 'night', 'toybox'];

/** The five note colours. Every degree of the scale keeps its colour everywhere. */
export const NOTE_COLORS = ['#FF6B6B', '#FFB547', '#5FD3A0', '#4CB8F5', '#A07CF7'];
