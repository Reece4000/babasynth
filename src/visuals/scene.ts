import type { NoteEvent } from '../core/types';
import type { CreatureId } from '../audio/creatures';
import { circle, musicNote, sparkle, type Ctx } from './draw';
import { TAU, approach, blink, clamp, easeOutCubic, rand } from './util';

/** Everything an entity needs to know about the moment. */
export interface Env {
  w: number;
  h: number;
  u: number; // the unit things are sized in: grows with the part of the scene you can see
  vis: number; // height of that part, between the top controls and the keyboard
  dpr: number; // canvas pixels per CSS px; cached layers should match it
  floor: number; // y where the on-screen keys begin; ground lives just above
  top: number; // y below the top controls
  t: number;
  dt: number;
  beat: number; // 1 on each beat, decaying
  beatCount: number;
  energy: number;
  sleep: number; // 0 awake .. 1 asleep
  mic: number; // mic loudness 0..1
  sing: number[]; // per colour, 1 when that colour just played
  anySing: number;
  wobble: number;
  hero: number; // the world's hero is singing (answers, mic)
  lean: number; // joystick sideways: wind, -1..1
  fx: Fx;
}

/** What the knobs are doing to the picture. */
export interface Fx {
  sparkle: number;
  space: number;
  echo: number;
  band: number;
  speed: number; // time multiplier
  sky: number; // 0 day .. 0.5 sunset .. 1 night
  echoTime: number;
}

export interface Entity {
  dead: boolean;
  update(dt: number, env: Env): void;
  draw(ctx: Ctx, env: Env): void;
  retire?(): void;
}

/** What a finger landed on. */
export type Touched =
  | { kind: 'creature'; who: Creature }
  | { kind: 'hero' }
  | { kind: 'thing'; call?: CreatureId; tune?: number[] }; // scenery: a cloud, a barn door

/** Something with a face that a note made. Tap it and it plays that note again; hold the key and it sings on. */
export abstract class Creature implements Entity {
  dead = false;
  x: number;
  y: number;
  s: number;
  readonly note: NoteEvent;
  readonly ci: number;
  readonly seed = Math.random();
  held = false;
  call?: CreatureId;
  protected age = 0;
  protected leaving = -1; // 0..1 once it's on its way out
  protected leaveTime = 0.8;
  protected life = rand(24, 36);
  private poked = 9;
  private swell = 0;

  constructor(x: number, y: number, s: number, note: NoteEvent) {
    this.x = x;
    this.y = y;
    this.s = s;
    this.note = note;
    this.ci = note.colorIndex;
  }

  abstract draw(ctx: Ctx, env: Env): void;

  update(dt: number, _env: Env) {
    this.age += dt;
    this.poked += dt;
    this.swell = approach(this.swell, this.held ? 1 : 0, 7, dt);
    if (this.held) this.age = Math.min(this.age, this.life - 2);
    if (this.age > this.life) this.retire();
    if (this.leaving >= 0) {
      this.leaving += dt / this.leaveTime;
      if (this.leaving >= 1) this.dead = true;
    }
  }

  retire() {
    if (this.leaving < 0 && !this.held) this.leaving = 0;
  }

  get gone() {
    return this.leaving >= 0;
  }

  poke() {
    this.poked = 0;
    this.age = Math.min(this.age, this.life - 8);
  }

  /** Where a finger should land, if not the middle of it. */
  protected middle(_env: Env) {
    return { x: this.x, y: this.y };
  }

  hit(x: number, y: number, env: Env) {
    if (this.gone) return false;
    const m = this.middle(env);
    return Math.hypot(x - m.x, y - m.y) < Math.max(24, this.s * 1.15);
  }

  /** The scene changed size: `ky` maps an old height to its new one. */
  relayout(kx: number, ky: (y: number) => number, ks: number) {
    this.x *= kx;
    this.y = ky(this.y);
    this.s *= ks;
  }

  /** How open its mouth is. */
  protected mouth(env: Env) {
    return Math.max(env.sing[this.ci], this.swell * (0.78 + 0.22 * Math.sin(env.t * 11)), this.poked < 0.5 ? 1 - this.poked * 2 : 0);
  }

  protected face(env: Env) {
    return { blink: blink(env.t, this.seed), mouth: this.mouth(env), sleep: this.mouth(env) > 0.2 ? 0 : env.sleep };
  }

  /** Squash and stretch: jelly when poked, a little bigger while it's singing. */
  protected jelly(ctx: Ctx, amount = 1) {
    const j = this.poked < 1.2 ? Math.exp(-this.poked * 4.5) * Math.cos(this.poked * 21) * 0.26 * amount : 0;
    const k = 1 + this.swell * 0.14;
    ctx.scale((1 + j) * k, (1 - j) * k);
  }
}

export abstract class WorldScene {
  entities: Entity[] = [];
  /** The special event crossing the scene, if there is one. */
  protected parade: Entity[] = [];
  protected w = 0;
  protected h = 0;
  protected maxEntities = 28;

  resize(w: number, h: number, _env: Env) {
    this.w = w;
    this.h = h;
  }

  abstract drawBack(ctx: Ctx, env: Env): void;
  drawFront(_ctx: Ctx, _env: Env): void {}
  /** Create something for a note; return where it appeared, for sparkles. */
  abstract spawn(e: NoteEvent, env: Env): { x: number; y: number };
  ambient(_what: string, _env: Env): void {}
  /** Where the hero is: its middle, how big it is, and where its mouth is. */
  abstract hero(env: Env): { x: number; y: number; r: number; mx: number; my: number };
  /** Would something this size, standing here, get in the hero's way? */
  protected crowds(x: number, s: number, env: Env) {
    const h = this.hero(env);
    return Math.abs(x - h.x) < h.r * 0.85 + s * 0.7;
  }
  /** Scenery that does something when it's tapped. */
  protected thing(_x: number, _y: number, _env: Env): Touched | null {
    return null;
  }
  /** Something special: a rainbow, a whale, a train. */
  abstract magic(env: Env): void;

  touch(x: number, y: number, env: Env): Touched | null {
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e instanceof Creature && !e.dead && e.hit(x, y, env)) {
        e.poke();
        return { kind: 'creature', who: e };
      }
    }
    const h = this.hero(env);
    if (Math.hypot(x - h.x, y - h.y) < h.r) return { kind: 'hero' };
    return this.thing(x, y, env);
  }

  relayout(was: { w: number; top: number; vis: number; u: number }, env: Env) {
    const ky = (y: number) => env.top + ((y - was.top) * env.vis) / was.vis;
    for (const e of this.entities) if (e instanceof Creature) e.relayout(env.w / was.w, ky, env.u / was.u);
  }

  hold(id: number, on: boolean) {
    for (const e of this.entities) if (e instanceof Creature && e.note.id === id) e.held = on;
  }

  add(e: Entity) {
    this.entities.push(e);
    const live = this.entities.filter((x) => !x.dead && !(x instanceof Creature && (x.gone || x.held)));
    if (live.length > this.maxEntities) {
      const victim = live.find((x) => x.retire);
      victim?.retire?.();
    }
  }

  update(dt: number, env: Env) {
    for (const e of this.entities) e.update(dt, env);
    this.entities = this.entities.filter((e) => !e.dead);
    for (const e of this.parade) e.update(dt, env);
    this.parade = this.parade.filter((e) => !e.dead);
  }

  draw(ctx: Ctx, env: Env) {
    this.drawBack(ctx, env);
    // Whoosh: the creatures and plants lean in the wind, pivoting on the ground.
    const k = env.lean * 0.3;
    if (Math.abs(k) > 0.001) {
      ctx.save();
      ctx.transform(1, 0, -k, 1, k * env.floor, 0);
    }
    this.drawEntities(ctx, env);
    if (Math.abs(k) > 0.001) ctx.restore();
    this.drawFront(ctx, env);
  }

  protected drawEntities(ctx: Ctx, env: Env) {
    for (const e of this.parade) e.draw(ctx, env);
    for (const e of this.entities) e.draw(ctx, env);
  }

  /** Night falls over the scene as it dozes off. */
  protected dim(ctx: Ctx, env: Env, rgb: string, amount: number) {
    if (env.sleep < 0.01) return;
    ctx.fillStyle = `rgba(${rgb},${env.sleep * amount})`;
    ctx.fillRect(0, 0, env.w, env.h);
  }

  /** Map a 0..1 pitch to an x position with comfortable margins. */
  px(x: number) {
    return this.w * (0.08 + x * 0.84);
  }
}

/** Something that travels the whole width of the scene once, then is gone. */
export class Crossing implements Entity {
  dead = false;
  age = 0;
  private secs: number;
  private reach: number;
  private paintIt: (ctx: Ctx, env: Env, x: number, age: number, dir: number) => void;
  private dir: number;

  /** `reach` is how much of it sticks out behind its front, so it clears the edge. */
  constructor(secs: number, reach: number, dir: number, paintIt: Crossing['paintIt']) {
    this.secs = secs;
    this.reach = reach;
    this.dir = dir;
    this.paintIt = paintIt;
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > this.secs) this.dead = true;
  }

  draw(ctx: Ctx, env: Env) {
    const p = this.age / this.secs;
    const from = this.dir > 0 ? -this.reach * 0.2 : env.w + this.reach * 0.2;
    this.paintIt(ctx, env, from + this.dir * p * (env.w + this.reach * 1.4), this.age, this.dir);
  }
}

// --- shared effects ------------------------------------------------------

export class Ripple implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private color: string;
  private size: number;

  private strength: number;

  constructor(x: number, y: number, color: string, size: number, delay = 0, strength = 1) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = size;
    this.age = -delay;
    this.strength = strength;
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > 0.9) this.dead = true;
  }

  draw(ctx: Ctx) {
    if (this.age < 0) return;
    const p = easeOutCubic(this.age / 0.9);
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.55 * this.strength;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.size * 0.12 * (1 - p) + 1;
    circle(ctx, this.x, this.y, this.size * (0.3 + p * 1.2));
    ctx.stroke();
    ctx.restore();
  }
}

export class Sparkles implements Entity {
  dead = false;
  private parts: { x: number; y: number; vx: number; vy: number; r: number; spin: number }[] = [];
  private age = 0;
  private color: string;

  constructor(x: number, y: number, color: string, size: number, count = 7) {
    this.color = color;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.3, 0.3);
      const sp = size * rand(1.4, 2.6);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - size * 0.6, r: size * rand(0.08, 0.16), spin: rand(-4, 4) });
    }
  }

  update(dt: number) {
    this.age += dt;
    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
    }
    if (this.age > 1) this.dead = true;
  }

  draw(ctx: Ctx) {
    const a = 1 - clamp(this.age);
    ctx.save();
    for (const p of this.parts) {
      ctx.globalAlpha = a;
      ctx.fillStyle = this.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin * this.age);
      sparkle(ctx, 0, 0, p.r * (0.6 + a * 0.6));
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

export class FloatingNote implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private color: string;
  private size: number;
  private drift = rand(-1, 1);

  constructor(x: number, y: number, color: string, size: number) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = size;
  }

  update(dt: number) {
    this.age += dt;
    this.y -= this.size * 1.6 * dt;
    this.x += Math.sin(this.age * 3 + this.drift * 3) * this.size * 0.6 * dt;
    if (this.age > 1.8) this.dead = true;
  }

  draw(ctx: Ctx) {
    const pop = clamp(this.age / 0.2);
    ctx.save();
    ctx.globalAlpha = clamp(1.8 - this.age) * 0.95;
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.age * 2.5 + this.drift) * 0.25);
    ctx.scale(pop, pop);
    musicNote(ctx, 0, 0, this.size, this.color);
    ctx.restore();
  }
}

/** Gentle Z's above a sleeping hero. */
export function drawZzz(ctx: Ctx, x: number, y: number, s: number, t: number, alpha: number, color = '#ffffff') {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `700 ${Math.round(s)}px "Fredoka Variable", "Fredoka", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.35 + i / 3) % 1;
    ctx.globalAlpha = alpha * Math.sin(p * Math.PI);
    const sz = 0.6 + p * 0.6;
    ctx.save();
    ctx.translate(x + p * s * 1.2 + Math.sin(p * 6) * s * 0.15, y - p * s * 2.2);
    ctx.scale(sz, sz);
    ctx.fillText('z', 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
