// The living backdrop: a slow pad that moves through the world's chords, a
// soft bass, a nature texture, little ambient calls, and a gentle band that
// fades in the more the child plays and drifts away when they stop.

import type { AudioEngine } from './engine';
import { bassNote, degreeToMidi, fifthOf, mtof, voiceChord, type Chord } from './music';
import type { WorldConfig } from '../core/worlds';

export type AtmosEvent =
  | { kind: 'beat'; time: number; beat: number }
  | { kind: 'chord'; time: number; chord: Chord }
  | { kind: 'ambient'; time: number; what: string };

interface PadVoice {
  gain: GainNode;
  oscs: OscillatorNode[];
  filters: BiquadFilterNode[];
}

export type GrooveMode = 'auto' | 'off';

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Atmosphere {
  energy = 0;
  energyFloor = 0; // the MPK 'band' knob holds the groove in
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
  private bassBus: GainNode;
  private drumBus: GainNode;
  private texBus: GainNode;
  private ambBus: GainNode;
  private padLfo: OscillatorNode;
  private padLfoDepth: GainNode;
  private texSrc: AudioBufferSourceNode | null = null;
  private texLfo: OscillatorNode | null = null;
  private texFade: GainNode | null = null;
  private drumLevel = 0;
  private compLevel = 0;
  private arpIdx = 0;
  private tempoOverride: number | null = null;

  constructor(engine: AudioEngine, world: WorldConfig, onEvent: (ev: AtmosEvent) => void) {
    this.e = engine;
    this.world = world;
    this.chord = world.progression[0];
    this.onEvent = onEvent;
    const ctx = engine.ctx;
    const mk = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(engine.atmosBus);
      return g;
    };
    this.padBus = mk();
    this.padTone = ctx.createBiquadFilter();
    this.padTone.type = 'lowpass';
    this.padTone.frequency.value = 9000;
    this.padBus.disconnect();
    this.padBus.connect(this.padTone).connect(engine.atmosBus);
    this.bassBus = mk();
    this.drumBus = mk();
    this.texBus = mk();
    this.ambBus = mk();
    this.padLfo = ctx.createOscillator();
    this.padLfo.frequency.value = 0.07;
    this.padLfoDepth = ctx.createGain();
    this.padLfo.connect(this.padLfoDepth);
    this.padLfo.start();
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
    this.nextTime = Math.max(this.nextTime, t + (first ? 0.15 : 0.3));
    this.releasePad(t);
    this.startTexture();
    this.padLfoDepth.gain.setTargetAtTime(w.pad.cutoff * 0.35, t, 0.5);
  }

  bump(vel: number) {
    this.energy = Math.min(1, this.energy + 0.045 + 0.05 * vel);
  }

  setSleeping(s: boolean) {
    this.sleeping = s;
  }

  private tick() {
    const nowMs = performance.now();
    const dt = Math.min(0.5, (nowMs - this.lastTick) / 1000);
    this.lastTick = nowMs;
    this.energy = Math.max(this.energyFloor, this.energy * Math.exp(-dt / 13));

    const t = this.ctx.currentTime;
    const w = this.world;
    const lvl = this.level * (this.sleeping ? 0.55 : 1);
    const grooveAllowed = this.groove !== 'off' && !this.sleeping;
    this.drumLevel = grooveAllowed && w.drums ? smoothstep(0.32, 0.6, this.energy) : 0;
    this.compLevel = grooveAllowed && w.comp ? smoothstep(w.comp.minEnergy, w.comp.minEnergy + 0.15, this.energy) : 0;
    const bassLvl = 0.55 + 0.45 * smoothstep(0.15, 0.4, this.energy);

    this.padBus.gain.setTargetAtTime(w.pad.level * lvl, t, 0.8);
    this.bassBus.gain.setTargetAtTime(w.bass.level * lvl * bassLvl, t, 0.5);
    this.drumBus.gain.setTargetAtTime(0.5 * lvl * this.drumLevel, t, 0.6);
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

    if (step % perChord === 0) {
      this.chord = w.progression[this.chordIdx % w.progression.length];
      this.chordIdx++;
      this.startPad(t);
      this.onEvent({ kind: 'chord', time: t, chord: this.chord });
    }
    if (s16 % 4 === 0) this.onEvent({ kind: 'beat', time: t, beat: step / 4 });

    // Bass: always marks the chord change; fills in its pattern once the child is playing.
    const bp = w.bass.pattern[s16];
    if (step % perChord === 0) this.bass(t, 1);
    else if (bp && this.energy > 0.18 && !this.sleeping) this.bass(t, bp);

    if (w.drums && this.drumLevel > 0.02) {
      const swing = s16 % 2 ? (60 / this.tempo / 4) * 0.12 : 0;
      if (w.drums.kick[s16]) this.kick(t, w.drums.kick[s16]);
      if (w.drums.shaker[s16]) this.shaker(t + swing, w.drums.shaker[s16]);
      if (w.drums.tick[s16]) this.tick16(t + swing, w.drums.tick[s16]);
    }

    if (w.comp && this.compLevel > 0.02) {
      const v = w.comp.pattern[s16];
      if (v) this.compHit(t, v * this.compLevel * w.comp.level * this.level);
    }

    this.ambient(t);
  }

  // --- pad --------------------------------------------------------------

  private releasePad(t: number) {
    for (const p of this.pad) {
      p.gain.gain.cancelScheduledValues(t);
      p.gain.gain.setTargetAtTime(0, t, 1.1);
      for (const o of p.oscs) o.stop(t + 7);
      const filters = p.filters;
      p.oscs[0].onended = () => {
        for (const f of filters) {
          try {
            this.padLfoDepth.disconnect(f.frequency);
          } catch {
            /* ignore */
          }
        }
      };
    }
    this.pad = [];
  }

  private startPad(t: number) {
    const w = this.world;
    this.releasePad(t);
    const notes = voiceChord(w.root, this.chord, w.pad.lo);
    const per = 1 / notes.length;
    for (const m of notes) {
      const f = mtof(m);
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.setTargetAtTime(per, t, 0.9);
      g.connect(this.padBus);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = w.pad.cutoff;
      lp.Q.value = 0.6;
      this.padLfoDepth.connect(lp.frequency);
      lp.connect(g);
      const oscs: OscillatorNode[] = [];
      for (const det of [-7, 7]) {
        const o = this.ctx.createOscillator();
        o.type = w.pad.type;
        o.frequency.value = f;
        o.detune.value = det + (Math.random() - 0.5) * 4;
        o.connect(lp);
        o.start(t);
        oscs.push(o);
      }
      if (w.pad.type === 'sine') {
        // Glassy octave shimmer for the ocean.
        const o = this.ctx.createOscillator();
        o.frequency.value = f * 2;
        const og = this.ctx.createGain();
        og.gain.value = 0.18;
        o.connect(og).connect(lp);
        o.start(t);
        oscs.push(o);
      }
      this.pad.push({ gain: g, oscs, filters: [lp] });
    }
  }

  // --- bass & drums -----------------------------------------------------

  private bass(t: number, v: number) {
    const ctx = this.ctx;
    const f = mtof(bassNote(this.world.root, this.chord, 36));
    const o = ctx.createOscillator();
    o.type = this.world.bass.type;
    o.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.1;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.03);
    g.gain.setTargetAtTime(v * 0.45, t + 0.04, 0.22);
    g.gain.setTargetAtTime(0, t + 0.9, 0.25);
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(this.bassBus);
    o.start(t);
    o2.start(t);
    o.stop(t + 2.4);
    o2.stop(t + 2.4);
  }

  private kick(t: number, v: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(135, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.65, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.01, 0.09);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.6);
  }

  private shaker(t: number, v: number) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.e.kit.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.55, t + 0.012);
    g.gain.setTargetAtTime(0, t + 0.014, 0.025);
    s.connect(hp).connect(g).connect(this.drumBus);
    s.start(t, Math.random() * 3);
    s.stop(t + 0.2);
  }

  private tick16(t: number, v: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = mtof(this.world.root + 24 + fifthOf(this.world.scale));
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.28, t + 0.002);
    g.gain.setTargetAtTime(0, t + 0.003, 0.022);
    o.connect(bp).connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.25);
  }

  private compHit(t: number, amp: number) {
    const comp = this.world.comp;
    if (!comp) return;
    const notes = voiceChord(this.world.root, this.chord, this.world.pad.lo + 7 + comp.octave);
    if (comp.style === 'strum') {
      notes.forEach((m, i) => this.e.playBackground(comp.instrument, m, amp * 0.6, t + i * 0.028, 0.4));
    } else {
      const m = notes[this.arpIdx++ % notes.length];
      this.e.playBackground(comp.instrument, m, amp, t, 0.45);
    }
  }

  // --- texture & ambient ------------------------------------------------

  private startTexture() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (this.texSrc) {
      const old = this.texSrc;
      const oldLfo = this.texLfo;
      this.texFade?.gain.setTargetAtTime(0, t, 0.4);
      old.stop(t + 2.5);
      oldLfo?.stop(t + 2.5);
    }
    this.texSrc = null;
    this.texLfo = null;
    this.texFade = null;
    const kind = this.world.texture.kind;
    if (kind === 'none') return;

    const src = ctx.createBufferSource();
    src.buffer = this.e.kit.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    if (kind === 'waves') {
      f.type = 'lowpass';
      f.frequency.value = 520;
      g.gain.value = 0.55;
      lfo.frequency.value = 0.11;
      depth.gain.value = 0.45;
    } else if (kind === 'breeze') {
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 0.6;
      g.gain.value = 0.5;
      lfo.frequency.value = 0.06;
      depth.gain.value = 0.4;
    } else {
      f.type = 'lowpass';
      f.frequency.value = 320;
      g.gain.value = 0.6;
      lfo.frequency.value = 0.05;
      depth.gain.value = 0.2;
    }
    lfo.connect(depth).connect(g.gain);
    const fade = ctx.createGain();
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(1, t + 2);
    src.connect(f).connect(g).connect(fade).connect(this.texBus);
    src.start(t, Math.random() * 3);
    lfo.start(t);
    this.texSrc = src;
    this.texFade = fade;
    this.texLfo = lfo;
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
      this.e.playBackground('musicbox', m, 0.12, t, 0.3);
    }
  }
}
