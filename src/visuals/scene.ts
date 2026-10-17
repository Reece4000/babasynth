import type { NoteEvent } from '../core/types';
import { circle, musicNote, sparkle, type Ctx } from './draw';
import { TAU, clamp, easeOutCubic, rand } from './util';

/** Everything an entity needs to know about the moment. */
export interface Env {
  w: number;
  h: number;
  u: number; // unit: min(w, h)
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
  lean: number; // joystick up: wind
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

export abstract class WorldScene {
  entities: Entity[] = [];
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
  /** Where the hero's mouth is, for floating notes when it sings. */
  abstract heroPoint(env: Env): { x: number; y: number };

  add(e: Entity) {
    this.entities.push(e);
    const live = this.entities.filter((x) => !x.dead);
    if (live.length > this.maxEntities) {
      const victim = live.find((x) => x.retire);
      victim?.retire?.();
    }
  }

  update(dt: number, env: Env) {
    for (const e of this.entities) e.update(dt, env);
    this.entities = this.entities.filter((e) => !e.dead);
  }

  draw(ctx: Ctx, env: Env) {
    this.drawBack(ctx, env);
    // Whoosh: the creatures and plants lean in the wind, pivoting on the ground.
    const k = env.lean * 0.3;
    if (Math.abs(k) > 0.001) {
      ctx.save();
      ctx.transform(1, 0, -k, 1, k * env.floor, 0);
    }
    for (const e of this.entities) e.draw(ctx, env);
    if (Math.abs(k) > 0.001) ctx.restore();
    this.drawFront(ctx, env);
  }

  /** Map a 0..1 pitch to an x position with comfortable margins. */
  px(x: number) {
    return this.w * (0.08 + x * 0.84);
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
