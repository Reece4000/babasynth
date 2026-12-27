// The living backdrop: a slow pad that moves through the world's chords, a
// soft bass, a nature texture, little ambient calls, and a gentle band that
// builds up player by player the more the child plays and drifts away when
// they stop.

import type { AudioEngine } from './engine';
import { KEY_SPAN, bassNote, degreeToMidi, foldIntoRange, mod, mtof, voiceChord, type Chord } from './music';
import { leadNote, type Comp, type Lane, type PadWave, type WorldConfig } from '../core/worlds';

export type AtmosEvent =
  | { kind: 'beat'; time: number; beat: number }
  | { kind: 'chord'; time: number; chord: Chord }
  | { kind: 'ambient'; time: number; what: string };

interface PadVoice {
  gains: GainNode[];
  oscs: OscillatorNode[];
}

export type GrooveMode = 'auto' | 'off';

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Pad timbres, as the loudness of each harmonic. */
const WAVES: Record<PadWave, number[]> = {
  strings: Array.from({ length: 20 }, (_, i) => 1 / Math.pow(i + 1, 1.25)),
  glass: [1, 0.24, 0.03, 0.12, 0, 0.03, 0, 0.04],
  reed: [0.8, 0.5, 0.62, 0.3, 0.34, 0.14, 0.16, 0.07, 0.08, 0.03], // a squeezebox
  choir: [1, 0.62, 0.42, 0.2, 0.08, 0.05, 0.06, 0.08, 0.05, 0.02], // a sung vowel, roughly
  organ: [1, 0.55, 0.08, 0.32, 0, 0.05, 0, 0.12],
  warm: [1, 0.42, 0.24, 0.1, 0.05, 0.02],
};

export class Atmosphere {
  energy = 0;
  energyFloor = 0; // the Band knob holds the groove in
  level = 0.8;
  groove: GrooveMode = 'auto';
  sleeping = false;
  chord: Chord;

  private e: AudioEngine;
  private world: WorldConfig;
  private onEvent: (ev: AtmosEvent) => void;
  private step = 0;
  private nextTime = 0;
  private chordIdx = 0;
  private timer: number | null = null;
  private lastTick = 0;
  private pad: PadVoice[] = [];
  private padBus: GainNode;
  private padTone: BiquadFilterNode;
  private padStabs: GainNode; // chops the pad into short chords
  private stabbing = false;
  private padSides: BiquadFilterNode[] = []; // left and right, opening at opposite times
  private waves = new Map<PadWave, PeriodicWave>();
  private bassBus: GainNode;
  private drumBus: GainNode;
  private drumPans = new Map<number, AudioNode>();
  private texBus: GainNode;
  private ambBus: GainNode;
  private padLfoDepth: GainNode;
  private tex: { srcs: AudioScheduledSourceNode[]; fade: GainNode } | null = null;
  private arpIdx: number[] = [0, 0, 0];
  private tempoOverride: number | null = null;
  private groovy = false;

  constructor(engine: AudioEngine, world: WorldConfig, onEvent: (ev: AtmosEvent) => void) {
    this.e = engine;
    this.world = world;
    this.chord = world.progression[0];
    this.onEvent = onEvent;
    const ctx = engine.ctx;
    const mk = (out: AudioNode = engine.atmosBus) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    };
    this.padTone = ctx.createBiquadFilter();
    this.padTone.type = 'lowpass';
    this.padTone.frequency.value = 9000;
    this.padTone.connect(engine.atmosBus);
    this.padStabs = ctx.createGain();
    this.padStabs.connect(this.padTone);
    this.padBus = mk(this.padStabs);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    this.padLfoDepth = ctx.createGain();
    this.padLfoDepth.gain.value = 0;
    lfo.connect(this.padLfoDepth);
    lfo.start();
    for (const side of [-1, 1]) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = world.pad.cutoff;
      lp.Q.value = 0.6;
      const flip = ctx.createGain();
      flip.gain.value = side;
      this.padLfoDepth.connect(flip).connect(lp.frequency);
      const pan = ctx.createStereoPanner();
      pan.pan.value = side * 0.65;
      lp.connect(pan).connect(this.padBus);
      this.padSides.push(lp);
    }
    this.bassBus = mk();
    this.drumBus = mk();
    this.texBus = mk();
    this.ambBus = mk();
  }

  private get ctx() {
    return this.e.ctx;
  }

  get tempo() {
    return this.tempoOverride ?? this.world.tempo;
  }

  /** Audio time of the first beat at or after `after`, on the band's own grid. */
  nextBeat(after: number): number {
    const sp = 60 / this.tempo / 4;
    let step = this.step;
    let t = this.nextTime;
    if (t < after) {
      const k = Math.ceil((after - t) / sp);
      step += k;
      t += k * sp;
    }
    while (step % 4 !== 0) {
      step++;
      t += sp;
    }
    return t;
  }

  setTempoKnob(v: number | null) {
    this.tempoOverride = v === null ? null : Math.round(this.world.tempo * (0.75 + v * 0.5));
  }

  /** Sky knob: day is open and airy, night is warm and hushed. */
  setSky(v: number) {
    this.padTone.frequency.setTargetAtTime(9000 * Math.pow(0.15, v), this.ctx.currentTime, 0.3);
  }

  start() {
    this.nextTime = this.ctx.currentTime + 0.15;
    this.lastTick = performance.now();
    this.setWorld(this.world, true);
    this.timer = window.setInterval(() => this.tick(), 25);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  setWorld(w: WorldConfig, first = false) {
    this.world = w;
    this.tempoOverride = null;
    const t = this.ctx.currentTime;
    // Start the new world on a fresh downbeat, slightly ahead.
    this.step = 0;
    this.chordIdx = 0;
    this.arpIdx = [0, 0, 0];
    this.nextTime = Math.max(this.nextTime, t + (first ? 0.15 : 0.3));
    this.releasePad(t);
    this.e.setRoom(w.room);
    this.e.setSinger(w.singer);
    this.padStabs.gain.cancelScheduledValues(t);
    this.padStabs.gain.setTargetAtTime(1, t, 0.2);
    this.stabbing = false;
    this.startTexture();
    for (const f of this.padSides) f.frequency.setTargetAtTime(w.pad.cutoff, t, 0.3);
    this.padLfoDepth.gain.setTargetAtTime(w.pad.cutoff * 0.35, t, 0.5);
    this.warm();
  }

  private warm() {
    const w = this.world;
    const keys = Array.from({ length: KEY_SPAN + 1 }, (_, i) => i - 10)
      .sort((a, b) => Math.abs(a - 2) - Math.abs(b - 2)) // the middle of the board first
      .map((d) => leadNote(w, d));
    const chords = [...w.progression, ...w.bridge];
    this.e.kit.bank.warm(
      [
        { id: w.instrument, midis: keys },
        { id: w.bass.instrument, midis: chords.map((c) => bassNote(w.root, c, 36)) },
        ...w.comps.map((c) => ({ id: c.instrument, midis: [...new Set(chords.flatMap((ch) => this.compNotes(c, ch)))] })),
        { id: w.answer, midis: [] },
      ],
      [...new Set([...w.drums, ...w.fill].map((l) => l.sound))],
    );
  }

  bump(vel: number) {
    this.energy = Math.min(1, this.energy + 0.045 + 0.05 * vel);
  }

  setSleeping(s: boolean) {
    this.sleeping = s;
  }

  /** Something special is happening: everyone joins in for a while. */
  celebrate() {
    this.energy = 1;
  }

  private tick() {
    const nowMs = performance.now();
    const dt = Math.min(0.5, (nowMs - this.lastTick) / 1000);
    this.lastTick = nowMs;
    this.energy = Math.max(this.energyFloor, this.energy * Math.exp(-dt / 13));

    const t = this.ctx.currentTime;
    const w = this.world;
    const lvl = this.level * (this.sleeping ? 0.55 : 1);
    this.groovy = this.groove !== 'off' && !this.sleeping;
    const bassLvl = 0.6 + 0.4 * smoothstep(0.15, 0.4, this.energy);

    this.padBus.gain.setTargetAtTime(w.pad.level * lvl, t, 0.8);
    this.bassBus.gain.setTargetAtTime(w.bass.level * lvl * bassLvl, t, 0.5);
    this.drumBus.gain.setTargetAtTime(0.5 * lvl * (this.groovy ? 1 : 0), t, 0.4);
    this.texBus.gain.setTargetAtTime(w.texture.level * lvl * 6, t, 1);
    this.ambBus.gain.setTargetAtTime(0.6 * lvl, t, 1);

    const spStep = 60 / this.tempo / 4;
    if (this.nextTime < t) {
      const missed = Math.ceil((t - this.nextTime) / spStep);
      this.step += missed;
      this.nextTime += missed * spStep;
    }
    while (this.nextTime < t + 0.12) {
      this.schedule(this.step, this.nextTime);
      this.nextTime += spStep;
      this.step++;
    }
  }

  private schedule(step: number, t: number) {
    const w = this.world;
    const perChord = 16 * w.barsPerChord;
    const s16 = step % 16;
    const late = s16 % 2 ? (60 / this.tempo / 4) * (w.swing ?? 0) : 0;

    if (step % perChord === 0) {
      // Four rounds make a tune: home, home, somewhere else, home.
      const round = Math.floor(this.chordIdx / w.progression.length) % 4;
      const from = round === 2 ? w.bridge : w.progression;
      this.chord = from[this.chordIdx % from.length];
      this.chordIdx++;
      this.startPad(t);
      this.onEvent({ kind: 'chord', time: t, chord: this.chord });
    }
    if (s16 % 4 === 0) this.onEvent({ kind: 'beat', time: t, beat: step / 4 });

    // Pad: long chords while it's calm; some worlds play them short once it's lively.
    const stab = this.padStabs.gain;
    if (w.pad.stabs && this.groovy && this.energy > 0.22) {
      const v = w.pad.stabs[s16];
      if (v) {
        stab.setTargetAtTime(v * 1.5, t + late, 0.01);
        stab.setTargetAtTime(0.1, t + late + 90 / this.tempo / 4, 0.05);
      } else if (!this.stabbing) stab.setTargetAtTime(0.1, t, 0.15);
      this.stabbing = true;
    } else if (this.stabbing) {
      this.stabbing = false;
      stab.setTargetAtTime(1, t, 0.5);
    }

    // Bass: always marks the chord change; fills in its pattern once the child is playing.
    const b = w.bass.at[s16];
    if (step % perChord === 0) this.bass(t, 1);
    else if (b && this.energy > 0.18 && !this.sleeping) this.bass(t + late, b);

    if (this.groovy) {
      for (const lane of w.drums) this.hit(lane, s16, t + late);
      if (Math.floor(step / 16) % 8 === 7) for (const lane of w.fill) this.hit(lane, s16, t + late);
      w.comps.forEach((c, i) => {
        const v = c.at[s16] * smoothstep(c.min, c.min + 0.16, this.energy);
        if (v > 0.02) this.comp(c, i, t + late, v * c.level * this.level);
      });
    }
    this.ambient(t);
  }

  // --- pad --------------------------------------------------------------

  private releasePad(t: number) {
    for (const p of this.pad) {
      for (const g of p.gains) {
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(0, t, 1.1);
      }
      for (const o of p.oscs) o.stop(t + 7);
      const gains = p.gains;
      p.oscs[0].onended = () => gains.forEach((g) => g.disconnect());
    }
    this.pad = [];
  }

  private wave(id: PadWave) {
    let w = this.waves.get(id);
    if (!w) {
      const h = WAVES[id];
      const im = new Float32Array([0, ...h]);
      // Spread the phases so the harmonics don't all peak together.
      const re = im.map((a, i) => a * Math.sin(i * i * 1.7));
      w = this.ctx.createPeriodicWave(re, im.map((a, i) => a * Math.cos(i * i * 1.7)));
      this.waves.set(id, w);
    }
    return w;
  }

  private startPad(t: number) {
    const w = this.world;
    this.releasePad(t);
    const notes = voiceChord(w.root, this.chord, w.pad.lo);
    const wave = this.wave(w.pad.wave);
    for (const m of notes) {
      const oscs: OscillatorNode[] = [];
      const gains = this.padSides.map((side, i) => {
        const o = this.ctx.createOscillator();
        o.setPeriodicWave(wave);
        o.frequency.value = mtof(m);
        o.detune.value = (i ? 6 : -6) + (Math.random() - 0.5) * 5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.setTargetAtTime(1.5 / notes.length, t, 0.9);
        o.connect(g).connect(side);
        o.start(t);
        oscs.push(o);
        return g;
      });
      this.pad.push({ gains, oscs });
    }
  }

  // --- the band ----------------------------------------------------------

  private bass(t: number, v: number) {
    const w = this.world;
    let m = bassNote(w.root, this.chord, 36);
    if (v < 0) m = (w.scale as readonly number[]).includes(mod(this.chord.bass + 7, 12)) ? foldIntoRange(m + 7, 34, 46) : m + 12;
    const { buf, rate } = this.e.kit.bank.note(w.bass.instrument, m)!;
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    const beats = (60 / this.tempo) * 2;
    g.gain.setValueAtTime(Math.abs(v), t);
    g.gain.setTargetAtTime(0, t + beats, 0.15);
    s.connect(g).connect(this.bassBus);
    s.start(t);
  }

  private hit(lane: Lane, s16: number, t: number) {
    const v = lane.at[s16] * smoothstep(lane.min, lane.min + 0.16, this.energy);
    if (v < 0.03) return;
    const human = 0.88 + Math.random() * 0.24;
    this.e.drum(lane.sound, t + Math.random() * 0.004, v * human * (lane.level ?? 0.5), this.drumOut(lane.pan ?? 0), 0.985 + Math.random() * 0.03);
  }

  private drumOut(pan: number): AudioNode {
    if (!pan) return this.drumBus;
    let p = this.drumPans.get(pan);
    if (!p) {
      const s = this.ctx.createStereoPanner();
      s.pan.value = pan;
      s.connect(this.drumBus);
      this.drumPans.set(pan, (p = s));
    }
    return p;
  }

  private compNotes(c: Comp, ch: Chord) {
    return voiceChord(this.world.root, ch, this.world.pad.lo + 7 + c.octave);
  }

  private comp(c: Comp, i: number, t: number, amp: number) {
    const notes = this.compNotes(c, this.chord);
    if (c.style === 'strum') {
      notes.forEach((m, k) => this.e.playBackground(c.instrument, m, amp * 0.7, t + k * 0.026, 0.4, -0.5 + k * 0.3));
    } else {
      // Up and over the chord, not just round and round.
      const n = notes.length;
      const k = this.arpIdx[i]++ % (2 * n - 2);
      const at = k < n ? k : 2 * n - 2 - k;
      this.e.playBackground(c.instrument, notes[at], amp, t, 0.45, 0.15 + at * 0.22);
    }
  }

  // --- texture & ambient ------------------------------------------------

  private startTexture() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (this.tex) {
      const old = this.tex;
      old.fade.gain.cancelScheduledValues(t);
      old.fade.gain.setTargetAtTime(0, t, 0.4);
      for (const s of old.srcs) s.stop(t + 2.5);
      old.srcs[0].onended = () => old.fade.disconnect();
      this.tex = null;
    }
    const kind = this.world.texture.kind;
    if (kind === 'none') return;
    // [filter, Hz, Q, steady level, how far it swells, swells per second]
    const shape: Record<string, [BiquadFilterType, number, number, number, number, number]> = {
      waves: ['lowpass', 520, 0.6, 0.55, 0.45, 0.11],
      breeze: ['bandpass', 900, 0.6, 0.5, 0.4, 0.06],
      hush: ['lowpass', 320, 0.6, 0.6, 0.2, 0.05],
      rain: ['bandpass', 3400, 0.5, 0.5, 0.18, 0.08],
      snow: ['bandpass', 620, 1.6, 0.4, 0.38, 0.07],
    };
    const [type, hz, q, steady, swell, rate] = shape[kind];
    const fade = ctx.createGain();
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(1, t + 2);
    fade.connect(this.texBus);
    const srcs: AudioScheduledSourceNode[] = [];
    // Two sides that swell at slightly different times, so it moves around you.
    [-0.8, 0.8].forEach((pan, i) => {
      const src = ctx.createBufferSource();
      src.buffer = this.e.kit.noise;
      src.loop = true;
      src.playbackRate.value = i ? 0.93 : 1;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz * (i ? 1.12 : 0.92);
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = steady * 0.75;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate * (i ? 1.31 : 1);
      const depth = ctx.createGain();
      depth.gain.value = swell * 0.75;
      lfo.connect(depth).connect(g.gain);
      const pn = ctx.createStereoPanner();
      pn.pan.value = pan;
      src.connect(f).connect(g).connect(pn).connect(fade);
      src.start(t, i * 1.7);
      lfo.start(t);
      srcs.push(src, lfo);
      if (kind === 'waves') {
        // Foam hissing up the beach as each wave arrives.
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2400;
        const fg = ctx.createGain();
        fg.gain.value = 0.05;
        const fd = ctx.createGain();
        fd.gain.value = 0.05;
        lfo.connect(fd).connect(fg.gain);
        src.connect(hp).connect(fg).connect(pn);
      }
    });
    this.tex = { srcs, fade };
  }

  private ambient(t: number) {
    if (Math.random() > 0.012) return;
    const ctx = this.ctx;
    const w = this.world;
    const out = ctx.createStereoPanner();
    out.pan.value = Math.random() * 1.6 - 0.8;
    out.connect(this.ambBus);
    const pent = (deg: number, oct: number) => degreeToMidi(w.root, w.scale, deg) + oct * 12;

    if (w.ambient === 'birds') {
      const n = 2 + Math.floor(Math.random() * 3);
      const base = Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        const st = t + i * (0.09 + Math.random() * 0.05);
        const fq = mtof(pent(base + (i % 2) * 2, 2));
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(fq * 0.8, st);
        o.frequency.exponentialRampToValueAtTime(fq, st + 0.05);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(0.07, st + 0.01);
        g.gain.setTargetAtTime(0, st + 0.04, 0.02);
        o.connect(g).connect(out);
        o.start(st);
        o.stop(st + 0.2);
      }
      this.onEvent({ kind: 'ambient', time: t, what: 'bird' });
    } else if (w.ambient === 'crickets') {
      for (let i = 0; i < 3; i++) {
        const st = t + i * 0.22;
        const o = ctx.createOscillator();
        o.frequency.value = 4300;
        const am = ctx.createGain();
        am.gain.value = 0;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 32;
        lfo.connect(am.gain);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(0.018, st + 0.02);
        g.gain.setTargetAtTime(0, st + 0.12, 0.03);
        o.connect(am).connect(g).connect(out);
        o.start(st);
        lfo.start(st);
        o.stop(st + 0.3);
        lfo.stop(st + 0.3);
      }
    } else if (w.ambient === 'bubbles') {
      if (Math.random() < 0.12) {
        // A distant whale, tuned to the key.
        const f = mtof(pent(0, -1));
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(mtof(pent(2, -1)), t + 1.2);
        o.frequency.exponentialRampToValueAtTime(mtof(pent(1, -1)), t + 2.6);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.8);
        g.gain.setTargetAtTime(0, t + 2, 0.4);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 4.5);
        this.onEvent({ kind: 'ambient', time: t, what: 'whale' });
      } else {
        for (let i = 0; i < 3; i++) {
          const st = t + Math.random() * 0.4;
          const f0 = 300 + Math.random() * 300;
          const o = ctx.createOscillator();
          o.frequency.setValueAtTime(f0, st);
          o.frequency.exponentialRampToValueAtTime(f0 * 2.5, st + 0.05);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, st);
          g.gain.linearRampToValueAtTime(0.06, st + 0.004);
          g.gain.setTargetAtTime(0, st + 0.02, 0.015);
          o.connect(g).connect(out);
          o.start(st);
          o.stop(st + 0.15);
        }
      }
    } else if (w.ambient === 'sparkle') {
      const m = pent(Math.floor(Math.random() * 5), 2);
      this.e.playBackground('musicbox', m, 0.12, t, 0.3, Math.random() * 1.6 - 0.8);
    } else if (w.ambient === 'chimes') {
      // Icicles knocking together in the wind.
      const n = 3 + Math.floor(Math.random() * 3);
      let d = 5 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        this.e.playBackground('celesta', pent(d, 1), 0.07 - i * 0.008, t + i * (0.09 + Math.random() * 0.09), 0.3, Math.random() * 1.6 - 0.8);
        d += Math.random() < 0.6 ? -1 : 2;
      }
    } else if (w.ambient === 'jungle') {
      if (Math.random() < 0.45) {
        // A far-off bird: one long rising whoop.
        const f = mtof(pent(Math.floor(Math.random() * 3), 1));
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f, t);
        o.frequency.setTargetAtTime(f * 1.5, t + 0.16, 0.07);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.06, t + 0.05);
        g.gain.setTargetAtTime(0, t + 0.42, 0.08);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 1);
        this.onEvent({ kind: 'ambient', time: t, what: 'bird' });
      } else {
        // Tree frogs, two notes back and forth.
        const f = mtof(pent(3, 2));
        for (let i = 0; i < 4; i++) {
          const st = t + i * 0.13;
          const o = ctx.createOscillator();
          o.frequency.value = i % 2 ? f * 0.84 : f;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, st);
          g.gain.linearRampToValueAtTime(0.035, st + 0.008);
          g.gain.setTargetAtTime(0, st + 0.03, 0.014);
          o.connect(g).connect(out);
          o.start(st);
          o.stop(st + 0.15);
        }
      }
    }
  }
}
