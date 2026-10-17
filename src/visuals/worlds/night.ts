import type { NoteEvent } from '../../core/types';
import { circle, ellipse, face, glow, star, type Ctx } from '../draw';
import { WorldScene, type Entity, type Env } from '../scene';
import { TAU, blink, clamp, easeOutElastic, rand, seeded, shade } from '../util';

class StarFriend implements Entity {
  dead = false;
  private age = 0;
  private retiring = -1;
  private seed = Math.random();
  private x: number;
  private y: number;
  private s: number;
  private color: string;
  private ci: number;
  private spin = rand(-0.3, 0.3);

  constructor(x: number, y: number, s: number, color: string, ci: number) {
    this.x = x;
    this.y = y;
    this.s = s;
    this.color = color;
    this.ci = ci;
  }

  retire() {
    if (this.retiring < 0) this.retiring = 0;
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > 18) this.retire();
    if (this.retiring >= 0) {
      this.retiring += dt * 0.8;
      if (this.retiring >= 1) this.dead = true;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const fade = this.retiring >= 0 ? 1 - clamp(this.retiring) : 1;
    const pop = easeOutElastic(this.age / 1) * fade;
    if (pop < 0.01) return;
    const sing = env.sing[this.ci];
    const tw = 1 + Math.sin(env.t * 2 + this.seed * 10) * 0.04 + sing * 0.18 + env.beat * 0.04;
    const s = this.s * tw;
    const y = this.y + Math.sin(env.t * 0.8 + this.seed * 6) * this.s * 0.15;
    glow(ctx, this.x, y, s * (2.4 + sing), this.color, 0.35 * fade);
    ctx.save();
    ctx.translate(this.x, y);
    ctx.rotate(Math.sin(env.t * 0.5 + this.seed * 4) * 0.15 + this.spin * this.age * 0.1);
    ctx.scale(pop, pop);
    const c = shade(this.color, 0.35);
    ctx.fillStyle = shade(this.color, 0.1);
    star(ctx, 0, s * 0.04, s, 0.52);
    ctx.fill();
    const g = ctx.createRadialGradient(-s * 0.2, -s * 0.3, s * 0.05, 0, 0, s);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, c);
    g.addColorStop(1, shade(this.color, 0.15));
    ctx.fillStyle = g;
    star(ctx, 0, 0, s * 0.94, 0.52);
    ctx.fill();
    face(ctx, 0, s * 0.08, s * 0.4, { blink: blink(env.t, this.seed), mouth: sing, sleep: env.sleep });
    ctx.restore();
  }
}

class ShootingStar implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private vx: number;
  private vy: number;
  private color: string;
  private s: number;

  constructor(x: number, y: number, color: string, s: number) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.s = s;
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.vx = dir * s * 14;
    this.vy = s * 5;
  }

  update(dt: number) {
    this.age += dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.age > 1.6) this.dead = true;
  }

  draw(ctx: Ctx) {
    const a = clamp(1.6 - this.age);
    const len = 0.35;
    const tx = this.x - this.vx * len;
    const ty = this.y - this.vy * len;
    const g = ctx.createLinearGradient(this.x, this.y, tx, ty);
    g.addColorStop(0, shade(this.color, 0.6));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = g;
    ctx.lineWidth = this.s * 0.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    glow(ctx, this.x, this.y, this.s * 1.6, '#FFFFFF', 0.7);
    ctx.fillStyle = '#FFFFFF';
    star(ctx, this.x, this.y, this.s * 0.6, 0.5);
    ctx.fill();
    ctx.restore();
  }
}

class Planet implements Entity {
  dead = false;
  private age = 0;
  private seed = Math.random();
  private x: number;
  private y: number;
  private s: number;
  private color: string;
  private ci: number;
  private v = rand(-1, 1);

  constructor(x: number, y: number, s: number, color: string, ci: number) {
    this.x = x;
    this.y = y;
    this.s = s;
    this.color = color;
    this.ci = ci;
  }

  retire() {
    this.age = Math.max(this.age, 22);
  }

  update(dt: number) {
    this.age += dt;
    this.x += this.v * this.s * 0.15 * dt;
    if (this.age > 23) this.dead = true;
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutElastic(this.age / 1.1) * clamp(23 - this.age);
    if (pop < 0.01) return;
    const s = this.s;
    const sing = env.sing[this.ci];
    ctx.save();
    ctx.translate(this.x, this.y + Math.sin(env.t * 0.6 + this.seed * 5) * s * 0.1);
    ctx.scale(pop * (1 + sing * 0.08), pop * (1 + sing * 0.08));
    const ring = shade(this.color, 0.5);
    ctx.strokeStyle = ring;
    ctx.lineWidth = s * 0.12;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.55, s * 0.4, -0.25, Math.PI, TAU);
    ctx.stroke();
    const g = ctx.createRadialGradient(-s * 0.35, -s * 0.35, s * 0.1, 0, 0, s);
    g.addColorStop(0, shade(this.color, 0.45));
    g.addColorStop(1, this.color);
    ctx.fillStyle = g;
    circle(ctx, 0, 0, s);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ellipse(ctx, 0, -s * 0.35, s * 0.8, s * 0.12);
    ctx.fill();
    face(ctx, 0, s * 0.05, s * 0.6, { blink: blink(env.t, this.seed), mouth: sing, sleep: env.sleep });
    ctx.strokeStyle = ring;
    ctx.lineWidth = s * 0.12;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.55, s * 0.4, -0.25, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
}

export class Night extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private fg: HTMLCanvasElement | null = null;
  private stars: { x: number; y: number; r: number; ph: number }[] = [];
  private flies: { x: number; y: number; ph: number; sp: number }[] = [];
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  private hillTop = 0;

  constructor() {
    super();
    this.maxEntities = 26;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    this.hillTop = env.floor - env.u * 0.16;
    const r = seeded(4);
    this.stars = Array.from({ length: Math.round((w * h) / 9000) }, () => ({ x: r() * w, y: r() * this.hillTop, r: 0.5 + r() * 1.6, ph: r() * TAU }));
    this.flies = Array.from({ length: 14 }, () => ({ x: r() * w, y: this.hillTop + r() * env.u * 0.15, ph: r() * TAU, sp: 0.5 + r() }));
    this.clouds = Array.from({ length: 3 }, (_, i) => ({ x: (i / 3) * w, y: h * (0.15 + r() * 0.2), s: env.u * (0.08 + r() * 0.05), v: 3 + r() * 4 }));
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const dpr = env.dpr;
    const mk = () => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(this.w * dpr);
      c.height = Math.ceil(this.h * dpr);
      const x = c.getContext('2d')!;
      x.scale(dpr, dpr);
      return [c, x] as const;
    };
    const w = this.w;
    const h = this.h;
    const u = env.u;
    const [bg, bx] = mk();
    const g = bx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#171B45');
    g.addColorStop(0.55, '#33306E');
    g.addColorStop(1, '#6A4E8E');
    bx.fillStyle = g;
    bx.fillRect(0, 0, w, h);
    this.bg = bg;

    const [fg, fx] = mk();
    const hill = (base: number, amp: number, k: number, p: number, color: string) => {
      fx.fillStyle = color;
      fx.beginPath();
      fx.moveTo(0, h);
      for (let px = 0; px <= w + 20; px += 14) fx.lineTo(px, base + Math.sin((px / w) * TAU * k + p) * amp);
      fx.lineTo(w, h);
      fx.fill();
    };
    hill(this.hillTop - u * 0.05, u * 0.04, 0.9, 1.2, '#2E2A63');
    // cosy houses with warm windows
    const r = seeded(17);
    for (let i = 0; i < 5; i++) {
      const hx = w * (0.18 + i * 0.16 + r() * 0.04);
      const hy = this.hillTop - u * 0.05 + Math.sin((hx / w) * TAU * 0.9 + 1.2) * u * 0.04 + u * 0.01;
      const hw = u * (0.04 + r() * 0.02);
      fx.fillStyle = '#26225A';
      fx.fillRect(hx - hw / 2, hy - hw * 0.8, hw, hw * 0.8);
      fx.beginPath();
      fx.moveTo(hx - hw * 0.65, hy - hw * 0.78);
      fx.lineTo(hx, hy - hw * 1.35);
      fx.lineTo(hx + hw * 0.65, hy - hw * 0.78);
      fx.fill();
      fx.fillStyle = '#FFD782';
      fx.shadowColor = '#FFC85A';
      fx.shadowBlur = u * 0.02;
      fx.fillRect(hx - hw * 0.18, hy - hw * 0.55, hw * 0.36, hw * 0.3);
      fx.shadowBlur = 0;
    }
    hill(this.hillTop + u * 0.02, u * 0.03, 1.3, 3.1, '#221F4F');
    // a tree on the left
    fx.fillStyle = '#1B1942';
    fx.fillRect(w * 0.06, this.hillTop - u * 0.1, u * 0.018, u * 0.15);
    fx.beginPath();
    fx.arc(w * 0.06 + u * 0.009, this.hillTop - u * 0.14, u * 0.06, 0, TAU);
    fx.arc(w * 0.06 - u * 0.03, this.hillTop - u * 0.1, u * 0.04, 0, TAU);
    fx.arc(w * 0.06 + u * 0.05, this.hillTop - u * 0.1, u * 0.045, 0, TAU);
    fx.fill();
    hill(env.floor - u * 0.04, u * 0.015, 1.7, 0.4, '#1A1840');
    this.fg = fg;
  }

  heroPoint(env: Env) {
    return { x: env.w * 0.15, y: Math.max(env.top + env.u * 0.12, env.h * 0.2) + env.u * 0.03 };
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    ctx.fillStyle = '#FFFFFF';
    for (const s of this.stars) {
      ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(env.t * 1.5 + s.ph));
      circle(ctx, s.x, s.y, s.r);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // the moon
    const mx = env.w * 0.15;
    const my = Math.max(env.top + env.u * 0.12, env.h * 0.2);
    const mr = env.u * 0.075 * (1 + env.beat * 0.02);
    glow(ctx, mx, my, mr * 3.2, '#FFF3C4', 0.32);
    const mg = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
    mg.addColorStop(0, '#FFFBE6');
    mg.addColorStop(1, '#FBE7A6');
    ctx.fillStyle = mg;
    circle(ctx, mx, my, mr);
    ctx.fill();
    ctx.fillStyle = 'rgba(230,200,130,0.35)';
    circle(ctx, mx + mr * 0.45, my - mr * 0.35, mr * 0.16);
    ctx.fill();
    circle(ctx, mx - mr * 0.5, my + mr * 0.45, mr * 0.12);
    ctx.fill();
    // the moon dozes unless it's singing
    const awake = Math.max(env.hero, env.anySing * 0.8) > 0.25;
    face(ctx, mx, my + mr * 0.05, mr * 0.75, { blink: blink(env.t, 0.8), mouth: env.hero, sleep: awake ? 0 : 1 });

    for (const c of this.clouds) {
      c.x += c.v * env.dt;
      if (c.x - c.s > env.w) c.x = -c.s * 1.2;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#5B4F93';
      ellipse(ctx, c.x, c.y, c.s, c.s * 0.25);
      ctx.fill();
      ellipse(ctx, c.x + c.s * 0.3, c.y - c.s * 0.12, c.s * 0.5, c.s * 0.22);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  drawFront(ctx: Ctx, env: Env) {
    if (this.fg) ctx.drawImage(this.fg, 0, 0, this.w, this.h);
    // fireflies come out as the music grows
    const n = Math.round(4 + env.energy * 10);
    for (let i = 0; i < Math.min(n, this.flies.length); i++) {
      const f = this.flies[i];
      const x = f.x + Math.sin(env.t * 0.4 * f.sp + f.ph) * env.u * 0.08;
      const y = f.y + Math.cos(env.t * 0.55 * f.sp + f.ph) * env.u * 0.03;
      const a = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(env.t * 3 * f.sp + f.ph));
      glow(ctx, x, y, env.u * 0.02, '#E9FF8A', 0.5 * a);
      ctx.fillStyle = `rgba(250,255,190,${a})`;
      circle(ctx, x, y, env.u * 0.0035);
      ctx.fill();
    }
  }

  spawn(e: NoteEvent, env: Env) {
    const top = env.top + env.u * 0.06;
    const bottom = this.hillTop - env.u * 0.08;
    const x = e.pos ? e.pos.x : this.px(e.x);
    const y = e.pos ? clamp(e.pos.y, top, bottom) : bottom - (0.15 + e.x * 0.8) * (bottom - top) + rand(-1, 1) * env.u * 0.04;
    if (e.colorIndex === 4 && Math.random() < 0.5) {
      this.entities.push(new ShootingStar(x, y, e.color, env.u * 0.02));
      return { x, y };
    }
    if (e.x < 0.25 && Math.random() < 0.4) {
      this.add(new Planet(x, y, env.u * 0.04 * (e.scale ?? 1), e.color, e.colorIndex));
      return { x, y };
    }
    this.add(new StarFriend(x, y, env.u * (0.035 + e.velocity * 0.02) * (e.scale ?? 1), e.color, e.colorIndex));
    return { x, y };
  }
}
