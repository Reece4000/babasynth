// Big friends who visit when a drum pad (or number key) is hit. They pass
// over any world, so a chicken can wander through the ocean.

import { circle, face, type Ctx } from './draw';
import { bird, cowHead, duck, frog, hen, owl } from './critters';
import type { Entity, Env } from './scene';
import { TAU, blink, clamp, easeInOut, easeOutBack, rand } from './util';
import { NOTE_COLORS } from '../core/worlds';

abstract class Visitor implements Entity {
  dead = false;
  protected age = 0;
  protected abstract life: number;
  update(dt: number) {
    this.age += dt;
    if (this.age > this.life) this.dead = true;
  }
  abstract draw(ctx: Ctx, env: Env): void;
}

/** Walks or flies across the screen, left to right or back. */
class Crosser extends Visitor {
  protected life: number;
  private kind: 'hen' | 'duck' | 'bird' | 'frog';
  private dir: number;
  private y: number;
  private s: number;

  constructor(kind: 'hen' | 'duck' | 'bird' | 'frog', env: Env) {
    super();
    this.kind = kind;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.s = env.u * (kind === 'bird' ? 0.07 : kind === 'frog' ? 0.075 : 0.085);
    this.y = kind === 'bird' ? rand(env.top + env.vis * 0.15, env.top + env.vis * 0.5) : env.floor - env.u * 0.02 - this.s;
    this.life = kind === 'frog' ? 3.2 : kind === 'bird' ? 3 : 3.6;
  }

  draw(ctx: Ctx, env: Env) {
    const p = this.age / this.life;
    const span = env.w + this.s * 6;
    const x0 = this.dir > 0 ? -this.s * 3 : env.w + this.s * 3;
    let x = x0 + this.dir * span * p;
    let y = this.y;
    let stretch = 0;
    if (this.kind === 'frog') {
      // three big hops
      const hops = 3;
      const hp = (p * hops) % 1;
      const k = Math.floor(p * hops);
      x = x0 + this.dir * span * ((k + easeInOut(hp)) / hops);
      y = this.y - Math.sin(hp * Math.PI) * env.u * 0.18;
      stretch = Math.sin(hp * Math.PI);
    } else if (this.kind === 'bird') {
      y = this.y + Math.sin(this.age * 4) * env.u * 0.04;
    } else {
      y = this.y - Math.abs(Math.sin(this.age * 9)) * this.s * 0.15;
    }
    const pose = {
      t: env.t,
      mouth: Math.max(0, Math.sin(this.age * 7)) * 0.9,
      blink: blink(env.t, 0.5),
      step: this.age * 16,
      flap: this.kind === 'bird' ? Math.sin(this.age * 18) : Math.sin(this.age * 14) * 0.4,
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(this.dir, 1);
    if (this.kind === 'hen') hen(ctx, this.s, pose);
    else if (this.kind === 'duck') duck(ctx, this.s, pose);
    else if (this.kind === 'bird') bird(ctx, this.s, pose, '#6CB8F0');
    else frog(ctx, this.s, pose, stretch);
    ctx.restore();
  }
}

class CowPeek extends Visitor {
  protected life = 3;
  private x: number;
  constructor(env: Env) {
    super();
    this.x = rand(env.w * 0.25, env.w * 0.75);
  }
  draw(ctx: Ctx, env: Env) {
    const s = env.u * 0.16;
    const inP = easeOutBack(this.age / 0.6);
    const outP = easeInOut((this.age - 2.3) / 0.7);
    const rise = inP - outP;
    const y = env.floor + s * 0.8 - rise * s * 1.7;
    ctx.save();
    ctx.translate(this.x, y);
    ctx.rotate(Math.sin(this.age * 2.5) * 0.08);
    cowHead(ctx, s, { t: env.t, mouth: this.age > 0.5 && this.age < 1.8 ? clamp(Math.sin(((this.age - 0.5) / 1.3) * Math.PI) * 1.2) : 0, blink: blink(env.t, 0.9) });
    ctx.restore();
  }
}

class OwlPeek extends Visitor {
  protected life = 3.4;
  private side = Math.random() < 0.5 ? -1 : 1;
  draw(ctx: Ctx, env: Env) {
    const s = env.u * 0.12;
    const inP = easeOutBack(this.age / 0.6);
    const outP = easeInOut((this.age - 2.6) / 0.8);
    const slide = inP - outP;
    const x = this.side < 0 ? -s + slide * s * 1.9 : env.w + s - slide * s * 1.9;
    const y = env.top + env.vis * 0.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.side * (0.25 - slide * 0.15) + Math.sin(this.age * 3) * 0.05);
    owl(ctx, s, { t: env.t, mouth: this.age > 0.6 && this.age < 1.9 ? Math.max(0, Math.sin(this.age * 6)) : 0, blink: this.age > 2 && this.age < 2.15 ? 1 : 0, flap: Math.sin(this.age * 5) * 0.3 });
    ctx.restore();
  }
}

class BubbleBurst extends Visitor {
  protected life = 4;
  private bubbles: { x: number; r: number; v: number; ph: number; d: number; c: string }[];
  constructor(env: Env) {
    super();
    this.bubbles = Array.from({ length: 26 }, () => ({
      x: rand(0, env.w),
      r: env.u * rand(0.012, 0.04),
      v: env.u * rand(0.2, 0.42),
      ph: rand(0, TAU),
      d: rand(0, 0.8),
      c: NOTE_COLORS[Math.floor(Math.random() * 5)],
    }));
  }
  draw(ctx: Ctx, env: Env) {
    for (const b of this.bubbles) {
      const t = this.age - b.d;
      if (t < 0) continue;
      const y = env.floor - t * b.v;
      const x = b.x + Math.sin(t * 3 + b.ph) * b.r;
      if (y < -b.r) continue;
      ctx.save();
      ctx.globalAlpha = clamp(this.life - this.age);
      const g = ctx.createRadialGradient(x - b.r * 0.3, y - b.r * 0.3, b.r * 0.1, x, y, b.r);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.15)');
      g.addColorStop(1, b.c);
      ctx.fillStyle = g;
      circle(ctx, x, y, b.r);
      ctx.fill();
      ctx.restore();
    }
  }
}

class Boing extends Visitor {
  protected life = 2.8;
  private x: number;
  private color = NOTE_COLORS[Math.floor(Math.random() * 5)];
  constructor(env: Env) {
    super();
    this.x = rand(env.w * 0.2, env.w * 0.8);
  }
  draw(ctx: Ctx, env: Env) {
    const s = env.u * 0.07;
    const up = easeOutBack(this.age / 0.35) * (1 - easeInOut((this.age - 2.2) / 0.6));
    const springLen = env.u * 0.25 * up * (1 + Math.sin(this.age * 14) * 0.18 * Math.exp(-this.age * 2));
    const base = env.floor + s * 0.2;
    ctx.save();
    ctx.strokeStyle = '#B9B4C8';
    ctx.lineWidth = s * 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const coils = 7;
    for (let i = 0; i <= coils * 8; i++) {
      const f = i / (coils * 8);
      const x = this.x + Math.sin(f * coils * TAU) * s * 0.35;
      const y = base - f * springLen;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const hy = base - springLen - s * 0.8;
    const g = ctx.createRadialGradient(this.x - s * 0.3, hy - s * 0.3, s * 0.1, this.x, hy, s);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.35, this.color);
    g.addColorStop(1, this.color);
    ctx.fillStyle = g;
    circle(ctx, this.x, hy, s);
    ctx.fill();
    ctx.restore();
    drawBoingFace(ctx, this.x, hy, s, env, this.age);
  }
}

function drawBoingFace(ctx: Ctx, x: number, y: number, s: number, env: Env, age: number) {
  face(ctx, x, y + s * 0.05, s * 0.75, { mouth: Math.max(0, Math.sin(age * 8)) * 0.8, blink: blink(env.t, 0.1) });
}

export function makeVisitor(i: number, env: Env): Entity {
  switch (i % 8) {
    case 0:
      return new Crosser('hen', env);
    case 1:
      return new Crosser('duck', env);
    case 2:
      return new CowPeek(env);
    case 3:
      return new Crosser('bird', env);
    case 4:
      return new Crosser('frog', env);
    case 5:
      return new BubbleBurst(env);
    case 6:
      return new Boing(env);
    default:
      return new OwlPeek();
  }
}
