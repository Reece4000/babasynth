import type { NoteEvent } from '../../core/types';
import type { CreatureId } from '../../audio/creatures';
import { INK, circle, ellipse, face, glow, paint, ridge, vertical, type Ctx } from '../draw';
import { Creature, Crossing, WorldScene, drawZzz, type Entity, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeOutBack, rand, seeded, shade } from '../util';
import { frog } from '../critters';
import { butterfly, cub, elephant, monkey, parrot } from '../critters2';

type Kind = 'parrot' | 'cub' | 'frog' | 'butterfly' | 'snake';
const CALL: Record<Kind, CreatureId> = { parrot: 'parrot', cub: 'cub', frog: 'frog', butterfly: 'squeak', snake: 'boing' };

class JungleFriend extends Creature {
  private kind: Kind;
  private dir = Math.random() < 0.5 ? -1 : 1;
  private hop = -1;
  private hopFrom = 0;
  private lastBeat = -1;
  private hopTo = 0;

  constructor(kind: Kind, x: number, y: number, s: number, note: NoteEvent) {
    super(x, y, s, note);
    this.kind = kind;
    this.call = CALL[kind];
  }

  poke() {
    super.poke();
    if (this.kind === 'frog' || this.kind === 'cub') this.jump(0);
  }

  relayout(kx: number, ky: (y: number) => number, ks: number) {
    this.hop = -1;
    super.relayout(kx, ky, ks);
  }

  private jump(far: number) {
    if (this.hop >= 0) return;
    this.hop = 0;
    this.hopFrom = this.x;
    this.hopTo = this.x + far;
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    if (this.kind === 'butterfly') {
      const k = this.held ? 0.15 : 1;
      this.x += Math.cos(this.age * 0.9 + this.seed * 9) * this.s * 0.8 * dt * k;
      this.y += (Math.sin(this.age * 1.7 + this.seed * 5) * this.s * 0.7 - this.s * 0.06) * dt * k;
      this.x = clamp(this.x, this.s, env.w - this.s);
      return;
    }
    if (this.hop >= 0) {
      this.hop += dt * (this.kind === 'frog' ? 2 : 2.6);
      const p = clamp(this.hop);
      this.x = this.hopFrom + (this.hopTo - this.hopFrom) * p;
      if (this.hop >= 1) this.hop = -1;
    } else if (env.beatCount !== this.lastBeat && env.beat > 0.9 && (this.kind === 'frog' || this.kind === 'cub')) {
      this.lastBeat = env.beatCount;
      if (Math.random() < 0.12 + env.energy * 0.32) {
        if (Math.random() < 0.3) this.dir *= -1;
        this.jump(clamp(this.x + this.dir * this.s * (this.kind === 'frog' ? 2 : 0), this.s, env.w - this.s) - this.x);
      }
    }
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutBack(this.age / 0.45) * (this.leaving >= 0 ? 1 - clamp(this.leaving) : 1);
    if (pop < 0.01) return;
    const s = this.s;
    const f = this.face(env);
    const hopY = this.hop >= 0 ? Math.sin(this.hop * Math.PI) * s * (this.kind === 'frog' ? 1.5 : 0.6) : 0;
    const t = env.t + this.seed * 9;
    if (this.kind === 'cub' || this.kind === 'frog' || this.kind === 'snake') {
      ctx.fillStyle = 'rgba(10,50,30,0.28)';
      ellipse(ctx, this.x, this.y, s * 0.85 * pop * (1 - hopY / (s * 3)), s * 0.13);
      ctx.fill();
    }
    ctx.save();
    if (this.kind === 'parrot') {
      // on a swing, hung from the canopy
      const a = Math.sin(env.t * 1.5 + this.seed * 6) * (0.06 + f.mouth * 0.07) + env.lean * 0.2;
      const len = this.y + s;
      ctx.translate(this.x, -s);
      ctx.rotate(a);
      ctx.strokeStyle = '#6FB55A';
      ctx.lineWidth = Math.max(1.5, s * 0.06);
      ctx.lineCap = 'round';
      const drop = len * clamp(this.age / 0.3) * (this.leaving >= 0 ? 1 - clamp(this.leaving) : 1);
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, 0);
      ctx.lineTo(-s * 0.6, drop + s * 0.72);
      ctx.moveTo(s * 0.6, 0);
      ctx.lineTo(s * 0.6, drop + s * 0.72);
      ctx.stroke();
      ctx.strokeStyle = '#B98352';
      ctx.lineWidth = s * 0.14;
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, drop + s * 0.72);
      ctx.lineTo(s * 0.7, drop + s * 0.72);
      ctx.stroke();
      ctx.translate(0, drop);
      ctx.scale(this.dir * pop, pop);
      this.jelly(ctx);
      parrot(ctx, s, { t, ...f, flap: f.mouth * Math.abs(Math.sin(env.t * 14)) }, this.note.color);
    } else if (this.kind === 'butterfly') {
      ctx.translate(this.x, this.y);
      glow(ctx, 0, 0, s * 1.9, this.note.color, 0.35 * pop);
      ctx.rotate(Math.sin(this.age * 1.3) * 0.18);
      ctx.scale(pop, pop);
      this.jelly(ctx);
      butterfly(ctx, s, this.note.color, 0.45 + 0.55 * Math.abs(Math.sin(this.age * (6 + f.mouth * 6))), f.mouth, f.sleep);
    } else {
      ctx.translate(this.x, this.y - hopY);
      ctx.scale(this.dir * pop, pop * (1 + env.beat * 0.03));
      this.jelly(ctx);
      if (this.kind === 'cub') {
        ctx.translate(0, -s * 0.84);
        cub(ctx, s, { t, ...f });
      } else if (this.kind === 'frog') {
        ctx.translate(0, -s * 0.72);
        frog(ctx, s, { t, ...f }, hopY / (s * 1.5));
      } else snake(ctx, s, t, f, this.note.color);
    }
    ctx.restore();
  }

  protected middle() {
    return { x: this.x, y: this.kind === 'parrot' || this.kind === 'butterfly' ? this.y : this.y - this.s * 0.7 };
  }
}

/** Coiled up with its head swaying: standing on y = 0. */
function snake(ctx: Ctx, s: number, t: number, f: { blink: number; mouth: number; sleep: number }, color: string) {
  const dark = shade(color, -0.14);
  for (const [y, rx, c] of [[-0.16, 0.86, dark], [-0.4, 0.68, color], [-0.62, 0.5, shade(color, 0.08)]] as const) {
    ctx.fillStyle = c;
    ellipse(ctx, 0, y * s, rx * s, s * 0.19);
    ctx.fill();
    ctx.fillStyle = shade(color, 0.45);
    for (const dx of [-0.55, 0, 0.55]) {
      ellipse(ctx, dx * rx * s, (y + 0.05 - Math.abs(dx) * 0.06) * s, s * 0.085, s * 0.055);
      ctx.fill();
    }
  }
  const sway = Math.sin(t * 2) * 0.16;
  const hx = sway * s;
  const hy = -s * (1.36 + f.mouth * 0.08);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.3;
  ctx.beginPath();
  ctx.moveTo(s * 0.1, -s * 0.66);
  ctx.quadraticCurveTo(s * (0.3 - sway), -s * 0.95, hx, hy);
  ctx.stroke();
  ctx.fillStyle = color;
  ellipse(ctx, hx, hy, s * 0.44, s * 0.36);
  ctx.fill();
  if (f.mouth < 0.1 && Math.sin(t * 1.3) > 0.75) {
    ctx.strokeStyle = '#F0506A';
    ctx.lineWidth = s * 0.045;
    ctx.beginPath();
    ctx.moveTo(hx, hy + s * 0.18);
    ctx.lineTo(hx, hy + s * 0.42);
    ctx.lineTo(hx - s * 0.07, hy + s * 0.5);
    ctx.moveTo(hx, hy + s * 0.42);
    ctx.lineTo(hx + s * 0.07, hy + s * 0.5);
    ctx.stroke();
  }
  face(ctx, hx, hy, s * 0.66, f);
}

interface Vine {
  x: number;
  len: number;
  ph: number;
  push: number;
}

/** Droplets thrown up by the elephant or the waterfall. */
class Splash implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private s: number;
  private bits = Array.from({ length: 16 }, () => ({ a: rand(-2.6, -0.5), v: rand(0.7, 1.4), r: rand(0.5, 1) }));

  constructor(x: number, y: number, s: number) {
    this.x = x;
    this.y = y;
    this.s = s;
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > 1.1) this.dead = true;
  }

  draw(ctx: Ctx) {
    const t = this.age;
    ctx.fillStyle = `rgba(200,240,255,${clamp((1.1 - t) * 2)})`;
    ctx.beginPath();
    for (const b of this.bits) {
      const x = this.x + Math.cos(b.a) * b.v * t * this.s;
      const y = this.y + (Math.sin(b.a) * b.v * t + 1.3 * t * t) * this.s;
      const r = this.s * 0.05 * b.r;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
  }
}

export class Jungle extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private fg: HTMLCanvasElement | null = null;
  private top = 0;
  private bottom = 0;
  private hu = 0;
  private big = 0; // for the elephant: stays a good size on wide, short screens
  private vines: Vine[] = [];
  private fall = { x: 0, w: 0, top: 0, bottom: 0, gush: 0 };
  private bush = { x: 0, y: 0, s: 0, peek: 0 };

  constructor() {
    super();
    this.maxEntities = 20;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    const u = (this.hu = Math.min(env.u, env.vis * 0.95));
    this.big = Math.max(u, env.u * 0.66);
    this.top = env.floor - u * 0.17;
    this.bottom = env.floor - u * 0.04;
    const r = seeded(13);
    const n = Math.max(5, Math.round(w / (u * 0.15)));
    this.vines = Array.from({ length: n }, (_, i) => ({ x: ((i + 0.2 + r() * 0.6) / n) * w, len: env.top + env.vis * (0.14 + r() * 0.24), ph: r() * TAU, push: 0 }));
    this.fall = { ...this.fall, x: w * 0.33, w: u * 0.13, top: env.top + env.vis * 0.2, bottom: this.top - u * 0.015 };
    this.bush = { ...this.bush, x: w * 0.06, y: this.bottom + u * 0.01, s: u * 0.085 };
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const { w, h, hu: u, fall } = this;
    const f = env.floor;
    this.bg = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, f, '#5FC7A4', '#A6E3AE', '#E9F3B4', '#CDE8A0');
      x.fillRect(0, 0, w, h);
      const sun = x.createRadialGradient(w * 0.55, env.top + env.vis * 0.2, 0, w * 0.55, env.top + env.vis * 0.2, Math.hypot(w, env.vis) * 0.55);
      sun.addColorStop(0, 'rgba(255,250,205,0.9)');
      sun.addColorStop(1, 'rgba(255,250,205,0)');
      x.fillStyle = sun;
      x.fillRect(0, 0, w, h);
      const r = seeded(6);

      // trunks fading into the mist
      for (const [n, wd, c, leafC, y0] of [[6, 0.03, '#9BD1A0', '#8CCB9B', 0.24], [4, 0.05, '#74B586', '#63AE7E', 0.17]] as const) {
        for (let i = 0; i < n * Math.max(1, w / (u * 1.2)); i++) {
          const px = r() * w;
          x.fillStyle = c;
          x.beginPath();
          x.moveTo(px - wd * u * 0.8, this.top);
          x.quadraticCurveTo(px - wd * u * 0.3, f - u * 0.4, px - wd * u * 0.45, 0);
          x.lineTo(px + wd * u * 0.45, 0);
          x.quadraticCurveTo(px + wd * u * 0.3, f - u * 0.4, px + wd * u * 0.8, this.top);
          x.fill();
        }
        ridge(x, w, h, (px) => f - u * y0 + Math.sin(px / (u * 0.045)) * u * 0.014 + Math.sin(px / (u * 0.13) + n) * u * 0.028, leafC);
      }

      // the cliff
      const cw = fall.w;
      x.fillStyle = vertical(x, fall.top, fall.bottom, '#8FA0A8', '#6B7E8C');
      x.beginPath();
      x.moveTo(fall.x - cw * 1.5, fall.bottom + u * 0.04);
      x.bezierCurveTo(fall.x - cw * 1.6, fall.top + u * 0.1, fall.x - cw * 1.1, fall.top - u * 0.02, fall.x - cw * 0.5, fall.top - u * 0.012);
      x.lineTo(fall.x + cw * 0.5, fall.top - u * 0.012);
      x.bezierCurveTo(fall.x + cw * 1.2, fall.top - u * 0.02, fall.x + cw * 1.5, fall.top + u * 0.12, fall.x + cw * 1.6, fall.bottom + u * 0.04);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 9; i++) {
        const side = i % 2 ? 1 : -1;
        ellipse(x, fall.x + side * cw * (0.75 + r() * 0.35), fall.top + (0.2 + r() * 0.75) * (fall.bottom - fall.top), cw * 0.16, cw * 0.09);
        x.fill();
      }
      x.fillStyle = '#6FBF5F';
      for (const [dx, s] of [[-1.05, 0.34], [-0.72, 0.28], [0.72, 0.3], [1.06, 0.36]]) {
        circle(x, fall.x + dx * cw, fall.top + cw * 0.06 + Math.abs(dx) * cw * 0.1, cw * s);
        x.fill();
      }

      // jungle floor
      ridge(x, w, h, (px) => this.top + Math.sin((px / w) * TAU * 1.2 + 0.7) * u * 0.014, vertical(x, this.top, h, '#6BBE5E', '#459A50', '#2C7441'));
      // pool under the falls, with lily pads
      const py = fall.bottom + u * 0.032;
      x.fillStyle = '#3F9A5E';
      ellipse(x, fall.x, py, u * 0.2, u * 0.045);
      x.fill();
      x.fillStyle = vertical(x, py - u * 0.036, py + u * 0.036, '#8CE0E8', '#46B4CF');
      ellipse(x, fall.x, py, u * 0.186, u * 0.036);
      x.fill();
      for (const [dx, dy] of [[-0.12, 0.008], [0.11, 0.014], [0.05, 0.022]]) {
        x.fillStyle = '#7ED07A';
        ellipse(x, fall.x + dx * u, py + dy * u, u * 0.026, u * 0.009);
        x.fill();
        x.fillStyle = '#FF9FC0';
        circle(x, fall.x + dx * u, py + (dy - 0.007) * u, u * 0.0075);
        x.fill();
      }
      // ferns and flowers
      for (let i = 0; i < Math.round(w / (u * 0.075)); i++) {
        const fx = r() * w;
        const fy = this.top + u * (0.015 + r() * 0.03);
        if (Math.abs(fx - fall.x) < u * 0.22) continue;
        const s = u * (0.035 + r() * 0.03);
        x.strokeStyle = ['#3E9A52', '#56AF58', '#2F8A4C'][i % 3];
        x.lineWidth = s * 0.14;
        x.lineCap = 'round';
        for (let k = -2; k <= 2; k++) {
          x.beginPath();
          x.moveTo(fx, fy);
          x.quadraticCurveTo(fx + k * s * 0.35, fy - s * 1.1, fx + k * s * 0.72, fy - s * (0.75 - Math.abs(k) * 0.12));
          x.stroke();
        }
        if (i % 3 === 0) {
          x.fillStyle = ['#FF7FA5', '#FFC24D', '#C99BFF'][i % 9 === 0 ? 0 : (i / 3) % 3 | 0];
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * TAU;
            circle(x, fx + Math.cos(a) * s * 0.17, fy - s * 0.95 + Math.sin(a) * s * 0.17, s * 0.13);
            x.fill();
          }
          x.fillStyle = '#FFF3B0';
          circle(x, fx, fy - s * 0.95, s * 0.1);
          x.fill();
        }
      }
    });

    // canopy overhead and big leaves at the corners
    this.fg = paint(w, h, env.dpr, (x) => {
      const r = seeded(19);
      const edge = env.top * 0.55 + env.vis * 0.035;
      for (const [c, d] of [['#2E8050', 0.035], ['#3F9A5A', 0.012], ['#56B263', -0.012]] as const) {
        x.fillStyle = c;
        x.beginPath();
        x.moveTo(0, 0);
        for (let px = 0; px < w + u * 0.05; px += u * 0.055) {
          const y = edge + d * env.vis + (r() - 0.4) * u * 0.03;
          x.lineTo(px, y);
          x.quadraticCurveTo(px + u * 0.03, y + u * 0.055, px + u * 0.055, y - u * 0.004);
        }
        x.lineTo(w + u * 0.1, 0);
        x.fill();
      }
      const big = (bx: number, by: number, len: number, a: number, c: string) => {
        x.save();
        x.translate(bx, by);
        x.rotate(a);
        x.fillStyle = c;
        x.beginPath();
        x.moveTo(0, 0);
        x.bezierCurveTo(len * 0.2, -len * 0.42, len * 0.8, -len * 0.34, len, 0);
        x.bezierCurveTo(len * 0.8, len * 0.34, len * 0.2, len * 0.42, 0, 0);
        x.fill();
        x.strokeStyle = shade(c, 0.22);
        x.lineWidth = len * 0.022;
        x.lineCap = 'round';
        x.beginPath();
        x.moveTo(0, 0);
        x.lineTo(len * 0.92, 0);
        for (let i = 1; i < 6; i++) {
          for (const side of [-1, 1]) {
            x.moveTo(len * i * 0.15, 0);
            x.lineTo(len * (i * 0.15 + 0.13), side * len * (0.22 - Math.abs(i - 3) * 0.035));
          }
        }
        x.stroke();
        x.restore();
      };
      const cy = env.top + env.vis * 0.05;
      big(-u * 0.03, cy, u * 0.24, 0.75, '#2F8A52');
      big(-u * 0.04, cy + u * 0.1, u * 0.2, 0.35, '#48A85C');
      big(w + u * 0.03, cy - u * 0.02, u * 0.22, Math.PI - 0.8, '#2F8A52');
      big(w + u * 0.04, cy + u * 0.07, u * 0.18, Math.PI - 0.4, '#48A85C');
      const b = this.bush;
      big(b.x - b.s * 0.7, f + u * 0.01, u * 0.17, -1.9, '#2F8A52');
      big(b.x + b.s * 0.9, f + u * 0.01, u * 0.15, -1.15, '#3B9A57');
      for (const [dx, dy, s, c] of [[-0.8, -0.4, 0.75, '#2F8A4C'], [0.75, -0.35, 0.7, '#37934F'], [0, -0.6, 0.8, '#45A557'], [-0.35, -0.2, 0.7, '#54B45E'], [0.4, -0.15, 0.66, '#54B45E']] as const) {
        x.fillStyle = c;
        circle(x, b.x + dx * b.s, b.y + dy * b.s, b.s * s);
        x.fill();
      }
      for (const [dx, dy] of [[-0.5, -0.5], [0.3, -0.7], [0.55, -0.1], [-0.1, -0.15]]) {
        x.fillStyle = '#FF6F7F';
        circle(x, b.x + dx * b.s, b.y + dy * b.s, b.s * 0.1);
        x.fill();
      }
    });
  }

  private jumbo(env: Env) {
    const s = this.big * 0.155;
    const feet = this.top + (this.bottom - this.top) * 0.3;
    return { x: Math.min(env.w * 0.82, env.w - s * 1.12), y: feet - s * 0.96, s, feet };
  }

  hero(env: Env) {
    const e = this.jumbo(env);
    return { x: e.x, y: e.y, r: e.s * 1.15, mx: e.x - e.s * 0.66, my: e.y - e.s * 0.7 };
  }

  protected thing(x: number, y: number): Touched | null {
    const f = this.fall;
    const b = this.bush;
    if (Math.abs(x - b.x) < Math.max(30, b.s * 1.4) && y > b.y - b.s * 2.2) {
      b.peek = 2;
      return { kind: 'thing', call: 'monkey' };
    }
    if (Math.abs(x - f.x) < f.w * 0.9 && y > f.top && y < f.bottom + this.hu * 0.05) {
      f.gush = 1;
      this.entities.push(new Splash(f.x, f.bottom, this.hu * 0.24));
      return { kind: 'thing', call: 'bubbles', tune: [9, 7, 5, 4, 2, 0] };
    }
    for (const v of this.vines) {
      if (Math.abs(x - v.x) < 26 && y < v.len + 20) {
        v.push = 1;
        return { kind: 'thing', call: 'parrot' };
      }
    }
    return null;
  }

  magic(env: Env) {
    const s = this.hu * 0.095;
    for (let i = 0; i < 4; i++) {
      const lag = i * 1.05;
      this.parade.push(
        new Crossing(7 + lag, s * 4, 1, (ctx, e, _x, age) => {
          const t = age - lag;
          if (t < 0) return;
          const p = t / 7;
          const x = -s * 2 + p * (e.w + s * 4);
          // Vine to vine: a long swing, a let-go, and another.
          const n = Math.max(2, Math.round(e.w / (this.hu * 0.42)));
          const k = (p * n) % 1;
          const a = -Math.cos(k * Math.PI) * 0.8;
          const len = e.top + e.vis * 0.42;
          ctx.save();
          ctx.translate(x - Math.sin(a) * len * 0.35, -s);
          ctx.rotate(-a * 0.62);
          ctx.strokeStyle = '#5DA84F';
          ctx.lineWidth = s * 0.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, len + s * 0.3);
          ctx.stroke();
          ctx.translate(0, len + s * 1.12);
          monkey(ctx, s, { t: age + i, mouth: Math.abs(Math.sin(age * 5 + i)) * 0.9, blink: blink(e.t, i / 4) });
          ctx.restore();
        }),
      );
    }
    const j = this.jumbo(env);
    for (let i = 0; i < 4; i++) window.setTimeout(() => this.entities.push(new Splash(j.x - j.s * 0.66, j.y - j.s * 0.7, this.hu * 0.34)), 300 + i * 700);
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    const u = this.hu;
    // sunbeams through the leaves
    ctx.fillStyle = vertical(ctx, 0, this.top, `rgba(255,253,215,${0.4 * (1 - env.sleep * 0.7)})`, 'rgba(255,253,215,0)');
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const cx = env.w * (0.1 + i * 0.21) + Math.sin(env.t * 0.13 + i * 2) * u * 0.04;
      const wd = u * (0.045 + 0.02 * Math.sin(env.t * 0.31 + i * 1.7));
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx + wd, 0);
      ctx.lineTo(cx + wd * 1.8 - u * 0.17, this.top);
      ctx.lineTo(cx - u * 0.17, this.top);
    }
    ctx.fill();
    this.drawFalls(ctx, env);

    for (const v of this.vines) {
      v.push *= Math.exp(-env.dt * 1.1);
      const a = Math.sin(env.t * 0.8 + v.ph) * 0.05 + Math.sin(env.t * 4 + v.ph) * v.push * 0.35 + env.lean * 0.3 + Math.sin(env.t * 9 + v.ph) * env.wobble * 0.06;
      const ex = v.x + Math.sin(a) * v.len;
      const ey = Math.cos(a) * v.len;
      const mx = v.x + Math.sin(a * 0.4) * v.len * 0.55;
      ctx.strokeStyle = '#4C9C4E';
      ctx.lineWidth = Math.max(2, u * 0.008);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(v.x, 0);
      ctx.quadraticCurveTo(mx, ey * 0.6, ex, ey);
      ctx.stroke();
      ctx.fillStyle = '#6DBB5C';
      ctx.beginPath();
      for (let i = 1; i <= 7; i++) {
        const k = i / 7;
        const x = (1 - k) * (1 - k) * v.x + 2 * (1 - k) * k * mx + k * k * ex;
        const y = 2 * (1 - k) * k * ey * 0.6 + k * k * ey;
        if (y < env.top * 0.5) continue;
        const side = i % 2 ? 1 : -1;
        const s = u * 0.024;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + side * s, y - s * 0.7, x + side * s * 1.5, y + s * 0.5);
        ctx.quadraticCurveTo(x + side * s * 0.5, y + s * 0.8, x, y);
      }
      ctx.fill();
    }

    const j = this.jumbo(env);
    ctx.fillStyle = 'rgba(10,50,30,0.28)';
    ellipse(ctx, j.x, j.feet, j.s * 0.85, j.s * 0.13);
    ctx.fill();
    ctx.save();
    ctx.translate(j.x, j.feet);
    ctx.scale(1, 1 + env.beat * 0.03);
    ctx.translate(0, j.y - j.feet);
    const sing = Math.max(env.hero, env.anySing * 0.25);
    elephant(ctx, j.s, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.25), sleep: env.sleep, flap: sing * Math.sin(env.t * 9) }, clamp(env.hero * 1.4));
    ctx.restore();
    drawZzz(ctx, j.x - j.s * 0.2, j.y - j.s * 1.1, u * 0.03, env.t, env.sleep);
  }

  private drawFalls(ctx: Ctx, env: Env) {
    const f = this.fall;
    const u = this.hu;
    f.gush *= Math.exp(-env.dt * 1.4);
    const wd = f.w * (0.5 + f.gush * 0.22 + env.beat * 0.01);
    const H = f.bottom - f.top;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(f.x - wd * 0.86, f.top - u * 0.012);
    ctx.lineTo(f.x + wd * 0.86, f.top - u * 0.012);
    ctx.quadraticCurveTo(f.x + wd, f.top + H * 0.3, f.x + wd * 1.08, f.bottom + u * 0.02);
    ctx.lineTo(f.x - wd * 1.08, f.bottom + u * 0.02);
    ctx.quadraticCurveTo(f.x - wd, f.top + H * 0.3, f.x - wd * 0.86, f.top - u * 0.012);
    ctx.fillStyle = vertical(ctx, f.top, f.bottom, '#D5F7FB', '#8EDDEA', '#C9F3F8');
    ctx.fill();
    ctx.clip();
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const k = (env.t * (0.42 + (i % 3) * 0.09 + f.gush * 0.4) + i * 0.618) % 1;
      const x = f.x + (((i * 0.618) % 1) * 2 - 1) * wd * 0.92;
      ctx.strokeStyle = `rgba(255,255,255,${0.75 - (i % 3) * 0.2})`;
      ctx.lineWidth = u * (0.005 + (i % 3) * 0.003);
      ctx.beginPath();
      ctx.moveTo(x, f.top + k * k * H * 1.1);
      ctx.lineTo(x, f.top + k * k * H * 1.1 + H * (0.05 + k * 0.16));
      ctx.stroke();
    }
    ctx.restore();
    // foam and mist where it lands
    for (let i = 0; i < 7; i++) {
      const b = Math.sin(env.t * 4 + i * 2.1);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      circle(ctx, f.x + ((i - 3) / 3) * wd * 1.05, f.bottom + u * 0.02 + b * u * 0.003, u * (0.017 + 0.004 * b + f.gush * 0.007));
      ctx.fill();
    }
    glow(ctx, f.x, f.bottom, u * 0.16, '#FFFFFF', 0.4 + f.gush * 0.3);
  }

  drawFront(ctx: Ctx, env: Env) {
    const b = this.bush;
    b.peek = Math.max(0, b.peek - env.dt);
    if (b.peek > 0) {
      const up = easeOutBack(clamp((2 - b.peek) / 0.28)) * clamp(b.peek / 0.25);
      const s = b.s * 0.62;
      ctx.save();
      ctx.translate(b.x + Math.sin(env.t * 7) * s * 0.05, b.y - b.s * (0.6 + up * 0.95));
      monkey(ctx, s, { t: env.t, mouth: Math.abs(Math.sin(env.t * 8)) * 0.9 });
      ctx.restore();
    }
    if (this.fg) ctx.drawImage(this.fg, 0, 0, this.w, this.h);
    // eyes in the bush, now and then
    if (b.peek <= 0 && Math.sin(env.t * 0.45) > 0.55) {
      const e = 1 - blink(env.t, 0.62);
      for (const dx of [-0.15, 0.15]) {
        ctx.fillStyle = '#FFFBE6';
        ellipse(ctx, b.x + dx * b.s, b.y - b.s * 0.72, b.s * 0.115, b.s * 0.125 * e + 0.4);
        ctx.fill();
        ctx.fillStyle = INK;
        ellipse(ctx, b.x + (dx + 0.02) * b.s, b.y - b.s * 0.72, b.s * 0.055, b.s * 0.07 * e + 0.3);
        ctx.fill();
      }
    }
    this.dim(ctx, env, '15,30,80', 0.36);
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    this.entities.sort((a, b) => order(a) - order(b));
  }

  spawn(e: NoteEvent, env: Env) {
    const kinds: Kind[] = ['parrot', 'cub', 'frog', 'butterfly', 'snake'];
    const kind = kinds[e.colorIndex];
    let near = Math.random();
    let s = env.u * { parrot: 0.062, cub: 0.062, frog: 0.05, butterfly: 0.05, snake: 0.056 }[kind] * (0.86 + near * 0.28) * (e.scale ?? 1);
    const x = clamp(e.pos ? e.pos.x : this.px(e.x) + rand(-1, 1) * env.u * 0.03, s * 1.1, env.w - s * 1.1);
    if (kind === 'parrot' || kind === 'butterfly') {
      const lo = env.top + env.vis * 0.16 + s;
      const hi = this.top - s * 1.5;
      const y = e.pos ? clamp(e.pos.y, lo, hi) : hi - (0.1 + e.x * 0.85) * (hi - lo) * (kind === 'parrot' ? 0.8 : 1);
      this.add(new JungleFriend(kind, x, y, s, e));
      return { x, y };
    }
    if (this.crowds(x, s, env)) {
      near = 1; // right at the front, so the elephant looks over the top of it
      s *= 0.88;
    }
    const lo = this.top + env.u * 0.03;
    const y = e.pos ? clamp(e.pos.y + s * 0.8, lo, this.bottom) : lo + near * (this.bottom - lo);
    this.add(new JungleFriend(kind, x, y, s, e));
    return { x, y: y - s };
  }
}

/** Swings and wings behind, then the ground from back to front. */
const order = (e: Entity) => (e instanceof JungleFriend ? (e.ci === 0 ? 0 : e.ci === 3 ? 1e6 : e.y) : 1e7);
