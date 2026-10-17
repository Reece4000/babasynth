// Which MIDI controls drive the eight knobs and eight pads. Starts on the Akai
// MPK mini's defaults (knobs on CC 70-77, pads on notes 36-43 on channel 10) and
// can be re-taught from the grown-ups panel with MIDI learn. Saved per browser.

export type BindingKind = 'cc' | 'note' | 'pc';

export interface Binding {
  kind: BindingKind;
  num: number; // CC number, note number or program number
  ch: number | null; // 0-15, or null for any channel
}

export interface MidiMap {
  knobs: (Binding | null)[];
  pads: (Binding | null)[];
}

export type Slot = { group: 'knobs' | 'pads'; i: number };

const KEY = 'babasynth.midimap.v1';
const range8 = (f: (i: number) => Binding) => Array.from({ length: 8 }, (_, i) => f(i));

export const defaultMap = (): MidiMap => ({
  knobs: range8((i) => ({ kind: 'cc', num: 70 + i, ch: null })),
  pads: range8((i) => ({ kind: 'note', num: 36 + i, ch: 9 })),
});

function load(): MidiMap {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const m = JSON.parse(raw) as MidiMap;
      if (m.knobs?.length === 8 && m.pads?.length === 8) return m;
    }
  } catch {
    /* private mode etc. */
  }
  return defaultMap();
}

let map = load();
let learning: Slot | null = null;
const listeners = new Set<() => void>();

function changed(save = true) {
  if (save) {
    try {
      localStorage.setItem(KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((l) => l());
}

export const getMap = () => map;
export const getLearning = () => learning;

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function setLearning(slot: Slot | null) {
  learning = slot;
  changed(false);
}

export function clearBinding(slot: Slot) {
  map = { ...map, [slot.group]: map[slot.group].map((b, i) => (i === slot.i ? null : b)) };
  changed();
}

export function resetMap() {
  learning = null;
  map = defaultMap();
  changed();
}

const same = (a: Binding, b: Binding) => a.kind === b.kind && a.num === b.num && (a.ch === null || b.ch === null || a.ch === b.ch);

/** Binds the control to the slot being learned, taking it off any other slot. */
function learn(b: Binding) {
  if (!learning) return;
  const { group, i: at } = learning;
  const drop = (list: (Binding | null)[]) => list.map((x) => (x && same(x, b) ? null : x));
  map = { knobs: drop(map.knobs), pads: drop(map.pads) };
  map[group][at] = b;
  learning = null;
  changed();
}

export function find(group: 'knobs' | 'pads', kind: BindingKind, num: number, ch: number): number {
  return map[group].findIndex((b) => b !== null && b.kind === kind && b.num === num && (b.ch === null || b.ch === ch));
}

/**
 * Offers a message to MIDI learn. Knobs learn from a control change; pads from
 * a note, a control change or a program change. Returns true if it was taken.
 */
export function offerToLearn(kind: BindingKind, num: number, ch: number): boolean {
  if (!learning) return false;
  if (learning.group === 'knobs' && kind !== 'cc') return false;
  learn({ kind, num, ch });
  return true;
}

export function describe(b: Binding | null): string {
  if (!b) return 'Not set';
  const what = b.kind === 'cc' ? `CC ${b.num}` : b.kind === 'pc' ? `Prog ${b.num + 1}` : `Note ${b.num}`;
  return b.ch === null ? what : `${what} · ch ${b.ch + 1}`;
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** Note name with middle C (60) as C3, as Akai and Ableton label it. */
export const noteName = (n: number) => `${NAMES[n % 12]}${Math.floor(n / 12) - 2}`;
