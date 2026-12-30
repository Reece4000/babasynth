// The conductor turns every kind of input (MIDI, touch, keyboard, voice) into
// in-key notes, plays them, tells the scene to celebrate, and decides when the
// world should sing back or doze off.

import { AudioEngine } from '../audio/engine';
import { Atmosphere } from '../audio/atmosphere';
import { Mic } from '../audio/mic';
import { CREATURES, playCreature } from '../audio/creatures';
import { INSTRUMENTS, type InstrumentId } from '../audio/instruments';
import { KEY_BOTTOM, KEY_SPAN, degreeToMidi, degreeToX, foldIntoRange, ftom, keyToDegree, midiToDegree, mod } from '../audio/music';
import type { Stage } from '../visuals/stage';
import { NOTE_COLORS, WORLDS, leadNote, type WorldId } from './worlds';
import type { NoteEvent, NoteSource } from './types';
import { loadSettings, saveSettings, type Settings } from './settings';

const SLEEP_AFTER_MS = 60_000;
/** Hold a key this long and the note's creature starts to sing. */
const HOLD_MS = 260;
/** Playing this many notes, while it's lively, brings on something special. */
const MAGIC_AFTER = 44;
const MAGIC_FIRST = 24;
const MAGIC_GAP_MS = 45_000;

const KNOB_REST = [0.72, 0.5, 0.5, 0.5, 0, 0.5, 0, 0];

export const KNOBS = ['Sparkle', 'Space', 'Echo', 'Size', 'Band', 'Speed', 'Sky', 'Twins'] as const;

type Events = {
  note: NoteEvent;
  noteoff: string;
  world: WorldId;
  knob: { i: number; v: number };
  pad: number;
  /** A real joystick moved: x -1..1, y -1..1 with down positive, as on screen. */
  stick: { x: number; y: number };
  sleep: boolean;
  voice: boolean;
  recording: boolean;
  settings: Settings;
  miclevel: number;
};

export class Conductor {
  readonly engine: AudioEngine;
  readonly atmos: Atmosphere;
  readonly mic: Mic;
  settings: Settings;
  worldId: WorldId;
  useVoice = false;
  sleeping = false;

  private stage: Stage | null = null;
  private listeners = new Map<keyof Events, Set<(v: never) => void>>();
  private nextId = 1;
  private lastInput = performance.now();
  private phrase: { deg: number; t: number; vel: number }[] = [];
  private answerTimer: number | null = null;
  private lastAnswer = 0;
  private timers: number[] = [];
  private micTimer: number | null = null;
  private micState = { voiced: 0, unvoiced: 0, deg: null as number | null, cand: null as number | null, stable: 0, lastAt: 0 };
  private holds = new Map<string, { timer: number; id: number }>();
  private notesSinceMagic = 0;
  private lastMagic = -Infinity;
  private heroBusyUntil = 0;
  private askingMic = false;
  private joyX = 0; // pitch bend, -1..1
  private joyUp = 0; // mod wheel, 0..1
  private joyDown = 0; // CC2 on the MPK's stick, 0..1
  /** Knob positions, 0..1. Sparkle, space and echo are remembered settings. */
  knobs: number[];

  constructor(world: WorldId) {
    this.worldId = world;
    this.settings = loadSettings();
    this.knobs = [this.settings.brightness, this.settings.space, this.settings.echo, 0.5, 0, 0.5, 0, 0];
    this.engine = new AudioEngine();
    this.atmos = new Atmosphere(this.engine, WORLDS[world], (ev) => {
      const delay = Math.max(0, (ev.time - this.engine.now) * 1000);
      if (ev.kind === 'beat') window.setTimeout(() => this.stage?.beat(ev.beat), delay);
      else if (ev.kind === 'ambient') window.setTimeout(() => this.stage?.ambient(ev.what), delay);
    });
    this.mic = new Mic(this.engine.ctx);
    this.applySettings();
  }

  // --- lifecycle ---------------------------------------------------------

  async start() {
    await this.engine.resume();
    const w = WORLDS[this.worldId];
    this.engine.setWorldMix(w.reverb, w.delay, w.tempo);
    this.atmos.start();
    this.timers.push(
      window.setInterval(() => {
        this.stage?.setState({ energy: this.atmos.energy });
        if (!this.sleeping && performance.now() - this.lastInput > SLEEP_AFTER_MS) this.setSleeping(true);
      }, 120),
    );
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  dispose() {
    this.timers.forEach((t) => clearInterval(t));
    this.atmos.stop();
    this.mic.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    void this.engine.ctx.close();
  }

  private onVisibility = () => {
    if (document.hidden) void this.engine.ctx.suspend();
    else void this.engine.ctx.resume();
  };

  attachStage(stage: Stage | null) {
    this.stage = stage;
    this.pushFx();
  }

  on<K extends keyof Events>(k: K, fn: (v: Events[K]) => void): () => void {
    let set = this.listeners.get(k);
    if (!set) this.listeners.set(k, (set = new Set()));
    set.add(fn as (v: never) => void);
    return () => set.delete(fn as (v: never) => void);
  }

  private emit<K extends keyof Events>(k: K, v: Events[K]) {
    this.listeners.get(k)?.forEach((fn) => (fn as (v: Events[K]) => void)(v));
  }

  // --- worlds ------------------------------------------------------------

  setWorld(id: WorldId, origin?: { x: number; y: number }) {
    this.useVoice = false;
    this.emit('voice', false);
    this.wake();
    if (id === this.worldId) return;
    this.worldId = id;
    const w = WORLDS[id];
    this.engine.setWorldMix(w.reverb, w.delay, w.tempo);
    this.atmos.setWorld(w);
    this.atmos.setTempoKnob(this.knobs[5]);
    this.syncTempo();
    this.stage?.setWorld(id, origin);
    this.pushFx();
    this.emit('world', id);
  }

  get hasVoice() {
    return !!this.engine.kit.sample;
  }

  setUseVoice(on: boolean) {
    this.useVoice = on && this.hasVoice;
    this.emit('voice', this.useVoice);
  }

  async recordVoice(): Promise<boolean> {
    if (this.askingMic) return false;
    this.wake();
    this.askingMic = true;
    try {
      // The browser may be asking for permission: only say "go" once the microphone is on.
      await this.mic.start();
      this.emit('recording', true);
      const sample = await this.mic.record(2.2);
      if (!sample) return false;
      this.engine.setSample(sample);
      this.setUseVoice(true);
      this.ensureMicLoop();
      // Play it straight back as a little tune so they hear themselves.
      [0, 2, 4, 5].forEach((d, i) => window.setTimeout(() => this.keyOn(`demo${i}`, d, 0.7), 250 + i * 260));
      return true;
    } catch {
      return false;
    } finally {
      this.askingMic = false;
      this.emit('recording', false);
    }
  }

  private get instrument(): InstrumentId {
    return this.useVoice ? 'voice' : WORLDS[this.worldId].instrument;
  }

  // --- notes -------------------------------------------------------------

  /** A degree of the scale (on-screen keys, computer keyboard). */
  keyOn(key: string, degree: number, vel = 0.8, source: NoteSource = 'keys', pos?: { x: number; y: number }) {
    this.play(key, degree, vel, source, pos, degreeToX(degree));
  }

  /** A MIDI note number (hardware or the on-screen keyboard): one scale step per key. */
  midiOn(key: string, note: number, vel: number, source: NoteSource = 'midi', degShift = 0, at?: number) {
    const x = Math.min(1, Math.max(0, at ?? (note - KEY_BOTTOM) / KEY_SPAN));
    this.play(key, keyToDegree(note) + degShift, vel, source, undefined, x, 0, note);
  }

  /** A finger on the scene. True if it landed on something; if not, the caller plays a new note there. */
  touch(key: string, x: number, y: number): boolean {
    const hit = this.stage?.touch(x, y);
    if (!hit) return false;
    this.wake();
    const w = WORLDS[this.worldId];
    if (hit.kind === 'hero') {
      this.heroSings(w.motif.map((deg, i) => ({ deg, len: (60 / this.atmos.tempo) * (i === w.motif.length - 1 ? 1.5 : 0.5), vel: 0.7 })));
      this.atmos.bump(0.4);
    } else if (hit.kind === 'creature') {
      const n = hit.who.note;
      this.sound(key, { ...n, key, velocity: 0.8, pos: { x, y }, again: true }, this.instrument);
      if (hit.who.call) playCreature(this.engine.ctx, this.engine.creatureOut(0.55), hit.who.call, w.root, w.scale);
    } else {
      if (hit.call) playCreature(this.engine.ctx, this.engine.creatureOut(0.75), hit.call, w.root, w.scale);
      const t = this.engine.now;
      hit.tune?.forEach((d, i) => this.engine.playBackground(w.instrument, leadNote(w, d), 0.4, t + 0.02 + i * 0.09, 0.6, (x / window.innerWidth) * 2 - 1));
      this.atmos.bump(0.5);
    }
    return true;
  }

  private inRange(id: InstrumentId, midi: number) {
    const [lo, hi] = INSTRUMENTS[id].range;
    return foldIntoRange(midi, lo, hi);
  }

  private get sizeShift() {
    const s = this.knobs[3];
    return s < 0.3 ? -5 : s > 0.7 ? 5 : 0;
  }

  /** Sound a note, tell the picture, and see whether the key stays down. */
  private sound(key: string, ev: NoteEvent, inst: InstrumentId): boolean {
    if (!this.engine.noteOn(key, inst, ev.midi, ev.velocity, { pan: ev.x * 1.6 - 0.8 })) return false;
    this.letGo(key);
    this.stage?.note(ev);
    this.emit('note', ev);
    if (ev.source === 'mic' || ev.source === 'answer' || this.useVoice) return true;
    const timer = window.setTimeout(() => {
      this.engine.sing(key, ev.midi);
      this.stage?.hold(ev.id, true);
    }, HOLD_MS);
    this.holds.set(key, { timer, id: ev.id });
    return true;
  }

  private letGo(key: string) {
    const h = this.holds.get(key);
    if (!h) return;
    this.holds.delete(key);
    clearTimeout(h.timer);
    this.engine.hush(key);
    this.stage?.hold(h.id, false);
  }

  noteOff(key: string) {
    if (key === '*') {
      for (const k of [...this.holds.keys()]) this.letGo(k);
      this.engine.allNotesOff();
      return;
    }
    this.letGo(key);
    this.engine.noteOff(key);
    this.engine.noteOff(`${key}~2`);
    this.engine.noteOff(`${key}~4`);
    this.emit('noteoff', key);
  }

  private play(key: string, baseDegree: number, vel: number, source: NoteSource, pos: { x: number; y: number } | undefined, x: number, twin = 0, raw?: number) {
    const w = WORLDS[this.worldId];
    const instId = this.instrument;
    const degree = baseDegree + (source === 'mic' ? 0 : this.sizeShift);
    const written = degreeToMidi(w.root, w.scale, degree) + (w.shift ?? 0);
    const midi = leadNote(w, degree);
    const ci = mod(degree, 5);
    const ev: NoteEvent = {
      id: this.nextId++,
      key,
      degree,
      midi,
      velocity: vel,
      colorIndex: ci,
      color: NOTE_COLORS[ci],
      x: Math.min(1, Math.max(0, x + twin * 0.04)),
      pos: pos && twin ? { x: pos.x + twin * 22, y: pos.y - twin * 26 } : pos,
      source,
      scale: 1.5 - this.knobs[3] * 0.8,
      raw: twin ? undefined : raw,
    };
    if (!twin) {
      if (!this.sound(key, ev, instId)) return;
    } else {
      if (!this.engine.noteOn(key, instId, midi, vel, { pan: ev.x * 1.6 - 0.8 })) return;
      this.stage?.note(ev);
    }
    this.atmos.bump(vel);
    if (source !== 'mic') this.wake();
    if (twin) return;
    this.maybeMagic();
    // Twins knob: harmony a third, then a sixth, above (still in the scale).
    if (source !== 'mic' && this.knobs[7] > 0.3) {
      this.play(`${key}~2`, baseDegree + 2, vel * 0.7, source, pos, x, 2);
      if (this.knobs[7] > 0.7) this.play(`${key}~4`, baseDegree + 4, vel * 0.6, source, pos, x, 4);
    }
    if (source !== 'mic') {
      // Remember the note as it was heard: the instrument's range may have folded it an octave.
      this.phrase.push({ deg: degree + 5 * Math.round((midi - written) / 12), t: performance.now(), vel });
      if (this.phrase.length > 16) this.phrase.shift();
      if (this.answerTimer !== null) clearTimeout(this.answerTimer);
      this.answerTimer = window.setTimeout(() => this.maybeAnswer(), 1300);
    }
  }

  pad(i: number, vel = 0.8) {
    const w = WORLDS[this.worldId];
    playCreature(this.engine.ctx, this.engine.creatureOut(), CREATURES[i % 8], w.root, w.scale);
    this.stage?.visitor(i);
    this.emit('pad', i);
    this.atmos.bump(vel * 0.6);
    this.wake();
  }

  // --- something special --------------------------------------------------

  private maybeMagic() {
    this.notesSinceMagic++;
    const now = performance.now();
    const first = this.lastMagic === -Infinity;
    if (this.notesSinceMagic < (first ? MAGIC_FIRST : MAGIC_AFTER) || this.atmos.energy < 0.55 || now - this.lastMagic < MAGIC_GAP_MS) return;
    this.magic();
  }

  /** The world's big moment: a cymbal swell, a run up the scale, and something wonderful goes by. */
  magic() {
    this.notesSinceMagic = 0;
    this.lastMagic = performance.now();
    const w = WORLDS[this.worldId];
    const t = this.atmos.nextBeat(this.engine.now + 0.1);
    this.atmos.celebrate();
    this.engine.drum('swell', t, 0.09, this.engine.atmosBus);
    for (let i = 0; i < 16; i++) {
      const m = this.inRange('celesta', degreeToMidi(w.root, w.scale, i));
      this.engine.playBackground(i % 2 ? 'musicbox' : 'celesta', m, 0.16 + i * 0.008, t + 0.3 + i * 0.075, 0.6, -0.8 + i * 0.105);
    }
    for (const d of [5, 7, 9, 10]) this.engine.playBackground(w.instrument, leadNote(w, d), 0.3, t + 1.5, 0.7, (d - 7.5) * 0.2);
    window.setTimeout(() => this.stage?.magic(), Math.max(0, (t + 0.2 - this.engine.now) * 1000));
  }

  /**
   * Call and response: after a little phrase and a pause, the world's hero sings
   * it back. The answer keeps the child's notes, contour and rhythm (tidied onto
   * the band's grid), starts on a beat, and if the phrase didn't end on the home
   * note it walks there by step, so it always sounds finished.
   */
  private maybeAnswer() {
    this.answerTimer = null;
    if (!this.settings.answer || this.sleeping) return;
    const now = performance.now();
    const recent = this.phrase.filter((p) => now - p.t < 6000);
    this.phrase = [];

    // A chord or a palm smash is one moment of the tune; the ear follows its top note.
    const moments: { deg: number; t: number; vel: number }[] = [];
    for (const p of recent) {
      const last = moments[moments.length - 1];
      if (last && p.t - last.t < 70) {
        last.deg = Math.max(last.deg, p.deg);
        last.vel = Math.max(last.vel, p.vel);
      } else moments.push({ ...p });
    }
    if (moments.length < 3 || now - this.lastAnswer < 9000 || Math.random() > 0.75) return;
    this.lastAnswer = now;

    const call = moments.slice(-6);
    const beat = 60 / this.atmos.tempo;
    const sixteenth = beat / 4;

    // Rhythm: each gap rounded to the nearest sixteenth, between a sixteenth and a half note.
    const notes = call.map((n, i) => {
      const next = call[i + 1];
      const steps = next ? Math.min(8, Math.max(1, Math.round((next.t - n.t) / 1000 / sixteenth))) : 0;
      return { deg: n.deg, len: steps * sixteenth, vel: n.vel };
    });

    // Cadence: walk by step to the nearest home note (never more than two steps away).
    const last = notes[notes.length - 1];
    const r = mod(last.deg, 5);
    const home = r <= 2 ? last.deg - r : last.deg + 5 - r;
    if (home !== last.deg) {
      last.len = 2 * sixteenth;
      const dir = Math.sign(home - last.deg);
      for (let d = last.deg + dir; d !== home + dir; d += dir) notes.push({ deg: d, len: 2 * sixteenth, vel: last.vel });
    }
    notes[notes.length - 1].len = Math.max(beat * 1.5, 0.6);

    this.heroSings(notes);
  }

  /** The world's hero sings some notes, starting on the next beat. */
  private heroSings(notes: { deg: number; len: number; vel: number }[]) {
    if (performance.now() < this.heroBusyUntil) return;
    const w = WORLDS[this.worldId];
    // In the hero's octave, moving the whole phrase together so its shape survives.
    const inst = INSTRUMENTS[w.answer];
    const [lo, hi] = inst.range;
    let midis = notes.map((n) => degreeToMidi(w.root, w.scale, n.deg) + w.answerOctave * 12);
    const top = Math.max(...midis);
    const bottom = Math.min(...midis);
    let shift = 0;
    while (top + shift > hi && bottom + shift - 12 >= lo) shift -= 12;
    while (bottom + shift < lo && top + shift + 12 <= hi) shift += 12;
    midis = midis.map((m) => foldIntoRange(m + shift, lo, hi));

    let when = this.atmos.nextBeat(this.engine.now + 0.06);
    this.heroBusyUntil = performance.now() + (when - this.engine.now + notes.reduce((a, n) => a + n.len, 0)) * 1000;
    notes.forEach((n, i) => {
      const key = `answer${i}`;
      const midi = midis[i];
      this.engine.noteOn(key, w.answer, midi, 0.42 + 0.2 * n.vel, { when, gain: 0.75, pan: 0.3 });
      const ci = mod(n.deg, 5);
      const ev: NoteEvent = { id: this.nextId++, key, degree: n.deg, midi, velocity: 0.5, colorIndex: ci, color: NOTE_COLORS[ci], x: degreeToX(n.deg), source: 'answer' };
      const startMs = (when - this.engine.now) * 1000;
      window.setTimeout(() => this.stage?.answer(ev), startMs);
      window.setTimeout(() => this.engine.noteOff(key), startMs + n.len * 1000 * 0.95);
      when += n.len;
    });
  }

  // --- sleep -------------------------------------------------------------

  private wake() {
    this.lastInput = performance.now();
    if (this.sleeping) this.setSleeping(false);
  }

  private setSleeping(s: boolean) {
    this.sleeping = s;
    this.atmos.setSleeping(s);
    this.stage?.setState({ sleep: s ? 1 : 0 });
    this.emit('sleep', s);
  }

  // --- controls ----------------------------------------------------------

  knob(i: number, v: number) {
    this.knobs[i] = v;
    switch (i) {
      case 0:
        this.update({ brightness: v });
        break;
      case 1:
        this.update({ space: v });
        break;
      case 2:
        this.update({ echo: v });
        break;
      case 4:
        this.atmos.energyFloor = v * 0.9;
        break;
      case 5:
        this.atmos.setTempoKnob(v);
        this.syncTempo();
        break;
      case 6:
        this.atmos.setSky(v);
        break;
    }
    this.pushFx();
    this.emit('knob', { i, v });
  }

  /** Put every knob back where it started. */
  resetKnobs() {
    KNOB_REST.forEach((v, i) => this.knob(i, v));
  }

  private syncTempo() {
    const w = WORLDS[this.worldId];
    this.engine.setWorldMix(w.reverb, w.delay, this.atmos.tempo);
  }

  private pushFx() {
    const k = this.knobs;
    this.stage?.setFx({
      sparkle: k[0],
      space: k[1],
      echo: k[2],
      band: k[4],
      speed: 0.6 + k[5] * 0.9,
      sky: k[6],
      echoTime: (60 / this.atmos.tempo) * 0.75,
    });
  }

  /**
   * The joystick is one control. The MPK's stick sends pitch bend and mod wheel
   * together on any diagonal, so rather than two effects fighting, how far it's
   * pushed (in any direction) sets one wiggle-and-whoosh amount. Only the
   * sideways part leans the world, so straight up or down blows neither way.
   */
  bend(a: number) {
    this.joyX = a;
    this.applyJoystick();
    this.emitStick();
  }

  /** Up and down arrive separately, so a late zero from one can't cancel the other. */
  modWheel(dir: 'up' | 'down', v: number) {
    if (dir === 'up') this.joyUp = v;
    else this.joyDown = v;
    this.applyJoystick();
    this.emitStick();
  }

  private emitStick() {
    this.emit('stick', { x: this.joyX, y: this.joyDown - this.joyUp });
  }

  /** On-screen stick: x -1..1, y -1..1 (any direction counts). */
  joystick(x: number, y: number) {
    this.joyX = x;
    this.joyUp = Math.max(0, -y);
    this.joyDown = Math.max(0, y);
    this.applyJoystick();
  }

  private applyJoystick() {
    const amt = Math.min(1, Math.max(Math.abs(this.joyX), this.joyUp, this.joyDown));
    this.engine.setWobble(amt);
    this.engine.setWhoosh(amt * 0.7);
    this.stage?.setState({ wobble: amt, lean: this.joyX });
  }

  update(p: Partial<Settings>) {
    const prevSing = this.settings.singAlong;
    this.settings = { ...this.settings, ...p };
    saveSettings(this.settings);
    this.applySettings();
    if (p.singAlong !== undefined && p.singAlong !== prevSing) {
      if (!p.singAlong) this.resetSung();
      if (p.singAlong) void this.mic.start().then(() => this.ensureMicLoop()).catch(() => this.update({ singAlong: false }));
    }
    this.emit('settings', this.settings);
  }

  private applySettings() {
    const s = this.settings;
    this.engine.setVolume(s.volume);
    this.engine.setSpace(s.space);
    this.engine.setEcho(s.echo);
    this.engine.setBrightness(s.brightness);
    this.atmos.level = s.atmosphere;
    this.atmos.groove = s.groove ? 'auto' : 'off';
  }

  // --- microphone --------------------------------------------------------

  private ensureMicLoop() {
    if (this.micTimer !== null) return;
    this.micTimer = window.setInterval(() => this.micTick(), 33);
  }

  private resetSung() {
    if (this.micState.deg !== null) this.engine.noteOff('mic');
    this.micState = { voiced: 0, unvoiced: 0, deg: null, cand: null, stable: 0, lastAt: 0 };
  }

  stopMic() {
    this.resetSung();
    if (this.micTimer !== null) clearInterval(this.micTimer);
    this.micTimer = null;
    this.mic.stop();
    this.stage?.setState({ mic: 0 });
  }

  private micTick() {
    if (!this.mic.active) return;
    const f = this.mic.read();
    this.stage?.setState({ mic: f.level });
    this.emit('miclevel', f.level);
    if (!this.settings.singAlong) return;

    const ms = this.micState;
    const now = performance.now();
    // Our own speakers leak into the mic; demand that the voice is clearly louder.
    const out = this.engine.outputLevel();
    const voiced = f.freq !== null && f.clarity > 0.88 && f.level > 0.1 + out * 2.5 && f.freq > 80 && f.freq < 1000;
    if (voiced) {
      ms.voiced++;
      ms.unvoiced = 0;
      const w = WORLDS[this.worldId];
      const deg = midiToDegree(w.root, w.scale, ftom(f.freq!));
      if (deg === ms.cand) ms.stable++;
      else {
        ms.cand = deg;
        ms.stable = 1;
      }
      if (ms.voiced >= 3 && ms.stable >= 3 && deg !== ms.deg && now - ms.lastAt > 160) {
        this.play('mic', deg, 0.45 + f.level * 0.35, 'mic', undefined, degreeToX(deg));
        ms.deg = deg;
        ms.lastAt = now;
        this.lastInput = now;
        if (this.sleeping) this.setSleeping(false);
      }
    } else {
      ms.unvoiced++;
      if (ms.unvoiced > 5) {
        if (ms.deg !== null) this.engine.noteOff('mic');
        ms.deg = null;
        ms.voiced = 0;
      }
    }
  }
}
