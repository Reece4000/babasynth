import type { NoteEvent } from '../../core/types';
import { circle, cloud, ellipse, face, glow, leaf, paint, ridge, stamp, vertical, type Ctx } from '../draw';
import { Creature, WorldScene, drawZzz, type Entity, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeInCubic, easeInOut, easeOutBack, easeOutElastic, rand, seeded, shade } from '../util';
import { bird as drawBird } from '../critters';
import { bee, butterfly, snail } from '../critters2';
import { NOTE_COLORS } from '../../core/worlds';

class Flower extends Creature {
  private height: number;
  private color: string;
  private phase = rand(0, TAU);

  constructor(x: number, base: number, height: number, r: number, note: NoteEvent) {
    super(x, base, r, note);
    this.height = height;
    this.color = note.color;
    this.leaveTime = 0.7;
    this.call = 'pop';
  }

  relayout(kx: number, ky: (y: number) => number, ks: number) {
    this.height = ky(this.y) - ky(this.y - this.height);
    super.relayout(kx, ky, ks);
  }

  protected middle(env: Env) {
    const sway = this.sway(env);
    return { x: this.x + Math.sin(sway) * this.height, y: this.y - Math.cos(sway) * this.height };
  }

  private sway(env: Env) {
    return Math.sin(env.t * 1.3 + this.phase) * 0.06 + Math.sin(env.t * 9 + this.phase) * env.wobble * 0.18 + env.mic * Math.sin(env.t * 6 + this.phase) * 0.12;
  }

  draw(ctx: Ctx, env: Env) {
    const r = this.s;
    const fade = this.leaving >= 0 ? 1 - easeInCubic(this.leaving) : 1;
    const grow = easeOutBack(this.age / 0.5) * fade;
    const bloom = easeOutElastic((this.age - 0.12) / 1.1) * fade;
    const sway = this.sway(env);
    const len = this.height * grow;
    const tx = this.x + Math.sin(sway) * len;
    const ty = this.y - Math.cos(sway) * len;

    ctx.lineCap = 'round';
    for (const [w, c, dx] of [[0.24, '#3F8A47', 0], [0.12, '#6CBF67', -0.03]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(2, r * w);
      ctx.beginPath();
      ctx.moveTo(this.x + dx * r, this.y);
      ctx.quadraticCurveTo(this.x - Math.sin(sway) * len * 0.3 + dx * r, this.y - len * 0.55, tx + dx * r, ty);
      ctx.stroke();
    }
    const lx = this.x + (tx - this.x) * 0.27;
    const ly = this.y - len * 0.45;
    leaf(ctx, lx, ly, r * 1.15 * grow, -0.5 + sway, '#62B865');
    leaf(ctx, lx, ly + len * 0.15, r * 0.95 * grow, Math.PI + 0.5 + sway, '#54A85B');

    const sc = bloom * (1 + env.beat * 0.05 + env.sing[this.ci] * 0.12);
    if (sc <= 0.01) return;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(sway * 0.6);
    ctx.scale(sc, sc);
    this.jelly(ctx);
    // Petals are painted once at a tidy size, then stamped.
    const R = Math.ceil(r / 8) * 8;
    ctx.save();
    ctx.scale(r / R, r / R);
    stamp(ctx, `flower${this.ci}`, R * 1.45, env.dpr, (x) => petals(x, R, this.ci, this.color));
    ctx.restore();
    const [fy, fs] = [[0.3, 0.6], [0, 0.58], [0, 0.66], [0, 0.55], [0, 0.55]][this.ci];
    face(ctx, 0, r * fy, r * fs, this.face(env));
    ctx.restore();
  }
}

function petals(x: Ctx, r: number, kind: number, c: string) {
  const heart = (rad: number, col: string) => {
    const g = x.createRadialGradient(-rad * 0.3, -rad * 0.35, rad * 0.1, 0, 0, rad);
    g.addColorStop(0, shade(col, 0.5));
    g.addColorStop(1, col);
    x.fillStyle = 'rgba(90,50,70,0.12)';
    circle(x, 0, rad * 0.08, rad * 1.06);
    x.fill();
    x.fillStyle = g;
    circle(x, 0, 0, rad);
    x.fill();
  };
  const petal = (a: number, dist: number, len: number, wid: number, inner: string, outer: string) => {
    x.save();
    x.rotate(a);
    const g = x.createLinearGradient(dist - len, 0, dist + len, 0);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    x.fillStyle = g;
    ellipse(x, dist, 0, len, wid);
    x.fill();
    x.restore();
  };
  if (kind === 0) {
    // tulip
    const cup = (w: number, top: number, fill: string | CanvasGradient) => {
      x.fillStyle = fill;
      x.beginPath();
      x.moveTo(-r * w, -r * top);
      x.bezierCurveTo(-r * w * 1.25, r * 0.6, -r * 0.5, r, 0, r);
      x.bezierCurveTo(r * 0.5, r, r * w * 1.25, r * 0.6, r * w, -r * top);
      x.quadraticCurveTo(r * w * 0.62, -r * top * 0.7, r * w * 0.5, -r * 0.05);
      x.quadraticCurveTo(r * w * 0.2, -r * top * 1.1, 0, -r * (top + 0.22));
      x.quadraticCurveTo(-r * w * 0.2, -r * top * 1.1, -r * w * 0.5, -r * 0.05);
      x.quadraticCurveTo(-r * w * 0.62, -r * top * 0.7, -r * w, -r * top);
      x.fill();
    };
    cup(0.92, 0.66, shade(c, -0.14));
    cup(0.74, 0.42, vertical(x, -r * 0.6, r, shade(c, 0.28), c));
  } else if (kind === 1) {
    for (let i = 0; i < 12; i++) petal((i / 12) * TAU + 0.13, r * 0.78, r * 0.5, r * 0.2, shade(c, -0.12), shade(c, 0.05));
    for (let i = 0; i < 12; i++) petal((i / 12) * TAU, r * 0.72, r * 0.48, r * 0.19, c, shade(c, 0.35));
    heart(r * 0.62, '#FFDD8C');
  } else if (kind === 2) {
    // pom-pom
    for (let ring = 0; ring < 3; ring++) {
      const n = 14 - ring * 2;
      const rr = r * (1 - ring * 0.2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + ring * 0.2;
        x.fillStyle = shade(c, 0.06 + ring * 0.15);
        circle(x, Math.cos(a) * rr * 0.86, Math.sin(a) * rr * 0.86, r * 0.23);
        x.fill();
      }
    }
    heart(r * 0.66, shade2(c));
  } else if (kind === 3) {
    // cornflower: pointed petals in two rows
    for (const [n, off, len, col] of [[14, 0.22, 1.32, shade(c, -0.14)], [14, 0, 1.12, shade(c, 0.12)]] as const) {
      for (let i = 0; i < n; i++) {
        x.save();
        x.rotate((i / n) * TAU + off);
        x.fillStyle = col;
        x.beginPath();
        x.moveTo(r * 0.4, -r * 0.19);
        x.quadraticCurveTo(r * len * 0.8, -r * 0.16, r * len, 0);
        x.quadraticCurveTo(r * len * 0.8, r * 0.16, r * 0.4, r * 0.19);
        x.fill();
        x.restore();
      }
    }
    heart(r * 0.6, '#F9CF92');
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const px = Math.cos(a) * r * 0.64;
      const py = Math.sin(a) * r * 0.64;
      const g = x.createRadialGradient(0, 0, r * 0.2, px, py, r * 0.62);
      g.addColorStop(0, shade(c, -0.1));
      g.addColorStop(1, shade(c, 0.26));
      x.fillStyle = g;
      circle(x, px, py, r * 0.53);
      x.fill();
    }
    heart(r * 0.57, '#FFEFC4');
  }
}

/** A pale version of a colour, as a hex, for the middle of the pom-pom. */
const shade2 = (c: string) => ({ '#5FD3A0': '#A8EBCB' })[c] ?? '#FFF1CF';

class Butterfly implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private color: string;
  private s: number;
  private seed = rand(0, 10);
  private dir = Math.random() < 0.5 ? -1 : 1;

  constructor(x: number, y: number, color: string, s: number) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.s = s;
  }

  update(dt: number, env: Env) {
    this.age += dt;
    this.x += (this.dir * 30 + Math.sin(this.age * 1.7 + this.seed) * 60) * dt * (env.u / 800);
    this.y -= (28 + Math.sin(this.age * 2.3) * 30) * dt * (env.u / 800);
    if (this.y < -this.s * 2 || this.age > 14) this.dead = true;
  }

  draw(ctx: Ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.age * 2) * 0.2);
    butterfly(ctx, this.s * clamp(this.age / 0.3), this.color, Math.abs(Math.sin(this.age * 11)));
    ctx.restore();
  }
}

class Bluebird implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private s: number;
  private dir: number;
  private color: string;

  constructor(env: Env, color = '#5AA9E6') {
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.x = this.dir > 0 ? -env.u * 0.1 : env.w + env.u * 0.1;
    this.y = rand(env.top + env.vis * 0.12, env.top + env.vis * 0.4);
    this.s = env.u * 0.035;
    this.color = color;
  }

  update(dt: number, env: Env) {
    this.age += dt;
    this.x += this.dir * env.u * 0.22 * dt;
    if (this.x < -env.u * 0.3 || this.x > env.w + env.u * 0.3) this.dead = true;
  }

  draw(ctx: Ctx, env: Env) {
    ctx.save();
    ctx.translate(this.x, this.y + Math.sin(this.age * 5) * this.s * 0.6);
    ctx.scale(this.dir, 1);
    drawBird(ctx, this.s, { t: env.t, flap: Math.sin(this.age * 16), mouth: Math.max(0, Math.sin(this.age * 9)) * 0.6 }, this.color);
    ctx.restore();
  }
}

/** A rainbow that paints itself across the sky, with petals coming down after it. */
class Rainbow implements Entity {
  dead = false;
  private age = 0;
  private bits: { x: number; y: number; v: number; ph: number; c: string }[];

  constructor(env: Env) {
    this.bits = Array.from({ length: 46 }, () => ({ x: rand(0, env.w), y: rand(-env.vis * 1.2, 0), v: rand(0.16, 0.3) * env.vis, ph: rand(0, TAU), c: NOTE_COLORS[Math.floor(rand(0, 5))] }));
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > 12) this.dead = true;
  }

  arc(ctx: Ctx, env: Env) {
    const sweep = easeInOut(this.age / 1.8);
    const a = clamp((12 - this.age) / 3) * 0.8;
    // Wider than it's tall on a computer, taller than it's wide on a phone, so it always clears the hills.
    const rx = Math.min(env.w * 0.54, env.vis * 0.95);
    const ry = env.vis * 0.76;
    const cy = env.floor - env.vis * 0.04;
    ctx.save();
    const band = Math.min(rx, ry) * 0.062;
    ctx.lineWidth = band * 1.04;
    NOTE_COLORS.forEach((c, i) => {
      ctx.globalAlpha = a;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.ellipse(env.w * 0.48, cy, rx - i * band, ry - i * band, 0, Math.PI, Math.PI * (1 + sweep));
      ctx.stroke();
    });
    ctx.restore();
  }

  draw(ctx: Ctx, env: Env) {
    ctx.save();
    for (const b of this.bits) {
      const y = env.top + b.y + (this.age - 1) * b.v;
      if (y < 0 || y > env.floor) continue;
      ctx.globalAlpha = clamp((12 - this.age) / 2);
      ctx.save();
      ctx.translate(b.x + Math.sin(this.age * 1.6 + b.ph) * env.u * 0.04, y);
      ctx.rotate(this.age * 1.8 + b.ph);
      ctx.fillStyle = shade(b.c, 0.3);
      ellipse(ctx, 0, 0, env.u * 0.012, env.u * 0.006);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

interface Cloud {
  x: number;
  y: number;
  s: number;
  v: number;
  seed: number;
  rain: number; // seconds of rain left
}

export class Garden extends WorldScene {
  private clouds: Cloud[] = [];
  private sky: HTMLCanvasElement | null = null;
  private hills: HTMLCanvasElement | null = null;
  private front: HTMLCanvasElement | null = null;
  private tufts: { x: number; s: number; ph: number }[] = [];
  private floor = 0;
  private u = 0;
  private hu = 0; // scenery unit: fits the visible sky-to-ground height
  private rainbow: Rainbow | null = null;
  private snail = { x: 0, tuck: 0, tucked: 0 };
  private house = { x: 0, y: 0, r: 0, pop: 0 }; // the bird box in the tree

  constructor() {
    super();
    this.maxEntities = 24;
  }

  groundY(x: number) {
    return this.floor - this.u * 0.03 + Math.sin((x / this.w) * TAU * 1.2 + 0.6) * this.u * 0.016;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    this.floor = env.floor;
    this.u = env.u;
    this.hu = Math.min(env.u, env.vis * 0.95);
    const r = seeded(7);
    this.clouds = Array.from({ length: w > env.u * 1.2 ? 5 : 4 }, (_, i, ) => ({
      x: ((i + 0.3) / 5) * w * 1.15 + r() * w * 0.1,
      y: env.top + env.vis * (0.1 + (i % 2) * 0.13 + r() * 0.08),
      s: env.u * (0.075 + r() * 0.045),
      v: 5 + r() * 6,
      seed: r(),
      rain: 0,
    }));
    this.tufts = [];
    for (let x = 0; x < w + 30; x += env.u * 0.042) this.tufts.push({ x: x + r() * 20, s: env.u * (0.02 + r() * 0.02), ph: r() * TAU });
    this.snail.x = w * 0.62;
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const { w, h } = this;
    const f = this.floor;
    const u = this.hu;
    const wave = (base: number, a1: number, k1: number, p1: number, a2: number, k2: number) => (x: number) =>
      base + Math.sin((x / w) * TAU * k1 + p1) * a1 + Math.sin((x / w) * TAU * k2 + p1 * 1.7 + 1) * a2;

    this.sky = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, f, '#5FB8EC', '#9AD8F4', '#D8F0F1', '#FFEFCF');
      x.fillRect(0, 0, w, h);
    });

    this.hills = paint(w, h, env.dpr, (x) => {
      const far = wave(f - u * 0.4, u * 0.05, 0.8, 0.5, u * 0.02, 2.1);
      ridge(x, w, h, far, vertical(x, f - u * 0.46, f - u * 0.2, '#B5DDD0', '#CDE9C6'));
      const mid = wave(f - u * 0.27, u * 0.045, 1.1, 2.2, u * 0.015, 2.7);
      ridge(x, w, h, mid, vertical(x, f - u * 0.33, f, '#A2D997', '#8CCB84'));
      const r = seeded(3);

      // a cottage on the hill, with a path down to the garden
      const cx = w * 0.4;
      const cy = mid(cx) + u * 0.012;
      const c = u * 0.075;
      x.fillStyle = '#EAD9B4';
      x.beginPath();
      x.moveTo(cx - c * 0.12, cy);
      x.bezierCurveTo(cx - c * 1.4, cy + u * 0.09, cx + c * 2, cy + u * 0.13, cx + c * 0.4, f);
      x.lineTo(cx + c * 1.5, f);
      x.bezierCurveTo(cx + c * 2.9, cy + u * 0.13, cx - c * 0.3, cy + u * 0.09, cx + c * 0.14, cy);
      x.fill();
      x.fillStyle = '#C77B63';
      x.fillRect(cx + c * 0.34, cy - c * 1.7, c * 0.2, c * 0.6);
      x.fillStyle = '#FFF6E6';
      x.fillRect(cx - c * 0.7, cy - c * 0.85, c * 1.4, c * 0.9);
      x.fillStyle = '#E8806A';
      x.beginPath();
      x.moveTo(cx - c * 0.95, cy - c * 0.8);
      x.quadraticCurveTo(cx - c * 0.3, cy - c * 1.1, cx, cy - c * 1.72);
      x.quadraticCurveTo(cx + c * 0.3, cy - c * 1.1, cx + c * 0.95, cy - c * 0.8);
      x.closePath();
      x.fill();
      x.fillStyle = '#8FC7E8';
      for (const dx of [-0.42, 0.42]) {
        x.beginPath();
        x.arc(cx + c * dx, cy - c * 0.48, c * 0.15, 0, TAU);
        x.fill();
      }
      x.fillStyle = '#9A6A4B';
      x.beginPath();
      x.roundRect(cx - c * 0.14, cy - c * 0.5, c * 0.28, c * 0.52, [c * 0.14, c * 0.14, 0, 0]);
      x.fill();

      // round trees and poplars
      for (let i = 0; i < 9; i++) {
        const tx = w * (0.03 + i * 0.118 + r() * 0.05);
        if (Math.abs(tx - cx) < c * 1.8) continue;
        const ty = mid(tx) + u * 0.012;
        const tr = u * (0.026 + r() * 0.022);
        x.strokeStyle = '#8C6A4F';
        x.lineWidth = tr * 0.25;
        x.beginPath();
        x.moveTo(tx, ty);
        x.lineTo(tx, ty - tr * 1.4);
        x.stroke();
        const tall = i % 3 === 1;
        const col = r() < 0.5 ? '#6FBB74' : '#86C96F';
        const g = x.createRadialGradient(tx - tr * 0.4, ty - tr * 2.4, tr * 0.2, tx, ty - tr * 1.8, tr * (tall ? 2 : 1.3));
        g.addColorStop(0, shade(col, 0.3));
        g.addColorStop(1, col);
        x.fillStyle = g;
        ellipse(x, tx, ty - tr * (tall ? 2.6 : 1.8), tr * (tall ? 0.62 : 1), tr * (tall ? 1.9 : 1));
        x.fill();
      }

      const near = wave(f - u * 0.15, u * 0.03, 0.7, 4.1, u * 0.012, 1.9);
      ridge(x, w, h, near, vertical(x, f - u * 0.18, f, '#93D283', '#79C26F'));
      for (let i = 0; i < 70; i++) {
        const px = r() * w;
        x.fillStyle = ['#FFFFFF', '#FFE98F', '#FFC4D3'][Math.floor(r() * 3)];
        circle(x, px, near(px) + u * (0.015 + r() * 0.1), u * (0.0022 + r() * 0.002));
        x.fill();
      }
      ridge(x, w, h, (px) => this.groundY(px), vertical(x, f - u * 0.06, h, '#79C66C', '#5BAA58', '#3F8A47'));
    });

    // The old tree at the edge, close enough to climb.
    const t = this.hu;
    const tx = -w * 0.01;
    this.house = { x: tx + t * 0.135, y: f - t * 0.44, r: t * 0.055, pop: 0 };
    this.front = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, f - t * 0.7, f, '#9A7253', '#7E5B42');
      x.beginPath();
      x.moveTo(tx - t * 0.08, f + t * 0.02);
      x.quadraticCurveTo(tx + t * 0.02, f - t * 0.3, tx - t * 0.02, f - t * 0.72);
      x.lineTo(tx + t * 0.075, f - t * 0.72);
      x.quadraticCurveTo(tx + t * 0.06, f - t * 0.56, tx + t * 0.2, f - t * 0.62);
      x.lineTo(tx + t * 0.2, f - t * 0.6);
      x.quadraticCurveTo(tx + t * 0.08, f - t * 0.5, tx + t * 0.06, f - t * 0.28);
      x.quadraticCurveTo(tx + t * 0.07, f - t * 0.08, tx + t * 0.14, f + t * 0.02);
      x.fill();
      const puffs: [number, number, number, string][] = [
        [-0.02, -0.78, 0.2, '#4F9F58'], [0.16, -0.74, 0.14, '#4F9F58'], [0.04, -0.92, 0.17, '#58AB5E'],
        [0.17, -0.85, 0.11, '#66B968'], [-0.03, -0.86, 0.15, '#6FC26E'], [0.09, -0.79, 0.1, '#74C772'],
      ];
      for (const [px, py, pr, col] of puffs) {
        const g = x.createRadialGradient(tx + (px - pr * 0.3) * t, f + (py - pr * 0.4) * t, pr * t * 0.1, tx + px * t, f + py * t, pr * t);
        g.addColorStop(0, shade(col, 0.2));
        g.addColorStop(1, col);
        x.fillStyle = g;
        circle(x, tx + px * t, f + py * t, pr * t);
        x.fill();
      }
      // bird box
      const b = this.house;
      x.strokeStyle = '#7E5B42';
      x.lineWidth = t * 0.006;
      x.beginPath();
      x.moveTo(b.x, b.y - t * 0.19);
      x.lineTo(b.x, b.y - b.r);
      x.stroke();
      x.fillStyle = '#FFD98A';
      x.beginPath();
      x.roundRect(b.x - b.r * 0.72, b.y - b.r * 0.6, b.r * 1.44, b.r * 1.6, b.r * 0.2);
      x.fill();
      x.fillStyle = '#E8806A';
      x.beginPath();
      x.moveTo(b.x - b.r, b.y - b.r * 0.5);
      x.lineTo(b.x, b.y - b.r * 1.35);
      x.lineTo(b.x + b.r, b.y - b.r * 0.5);
      x.closePath();
      x.fill();
      x.fillStyle = '#5B4136';
      circle(x, b.x, b.y + b.r * 0.15, b.r * 0.36);
      x.fill();
    });
  }

  private sun(env: Env) {
    const r = env.u * 0.082;
    return { x: Math.min(env.w * 0.82, env.w - r * 1.75), y: env.top + Math.max(env.u * 0.13, env.vis * 0.17), r };
  }

  hero(env: Env) {
    const s = this.sun(env);
    return { x: s.x, y: s.y, r: s.r * 1.4, mx: s.x, my: s.y + s.r * 0.4 };
  }

  protected thing(x: number, y: number, env: Env): Touched | null {
    const b = this.house;
    if (Math.hypot(x - b.x, y - b.y) < Math.max(28, b.r * 1.6)) {
      b.pop = 2.4;
      return { kind: 'thing', call: 'robin' };
    }
    if (Math.abs(x - this.snail.x) < env.u * 0.05 && y > this.groundY(x) - env.u * 0.06) {
      this.snail.tuck = 2;
      return { kind: 'thing', call: 'squeak', tune: [2, 0] };
    }
    for (const c of this.clouds) {
      if (Math.abs(x - c.x) < c.s && Math.abs(y - c.y) < c.s * 0.55) {
        c.rain = 3.4;
        return { kind: 'thing', call: 'bubbles', tune: [9, 8, 7, 5, 6, 4, 3, 2, 0] };
      }
    }
    return null;
  }

  magic(env: Env) {
    this.rainbow = new Rainbow(env);
    this.parade.push(this.rainbow);
    for (let i = 0; i < 9; i++) this.entities.push(new Butterfly(rand(0.1, 0.9) * env.w, this.floor - env.vis * rand(0.05, 0.3), NOTE_COLORS[i % 5], env.u * 0.032));
    this.entities.push(new Bluebird(env), new Bluebird(env, '#FF9FB0'));
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.sky) ctx.drawImage(this.sky, 0, 0, this.w, this.h);
    const { x: sx, y: sy, r } = this.sun(env);

    // broad, slow beams of light
    const reach = Math.hypot(env.w, env.vis);
    const beam = ctx.createRadialGradient(sx, sy, r, sx, sy, reach);
    beam.addColorStop(0, `rgba(255,246,205,${0.4 * (1 - env.sleep * 0.8)})`);
    beam.addColorStop(0.7, 'rgba(255,246,205,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + env.t * 0.035;
      const hw = 0.09 + 0.03 * Math.sin(env.t * 0.4 + i * 2);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - hw) * reach, sy + Math.sin(a - hw) * reach);
      ctx.lineTo(sx + Math.cos(a + hw) * reach, sy + Math.sin(a + hw) * reach);
    }
    ctx.fill();

    for (const c of this.clouds) {
      c.x += c.v * env.dt;
      if (c.x - c.s > env.w) c.x = -c.s * 1.2;
      const wet = clamp(c.rain);
      c.rain = Math.max(0, c.rain - env.dt);
      if (wet > 0) {
        ctx.strokeStyle = '#8FCBEE';
        ctx.lineWidth = Math.max(1.5, c.s * 0.03);
        ctx.lineCap = 'round';
        ctx.globalAlpha = wet * 0.9;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const p = (env.t * 1.3 + i * 0.377) % 1;
          const x = c.x + ((i / 15) * 2 - 1) * c.s * 0.72;
          const y = c.y + c.s * 0.35 + p * (this.floor - c.y - c.s * 0.4);
          ctx.moveTo(x, y);
          ctx.lineTo(x - c.s * 0.02, y + c.s * 0.13);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const jig = wet * Math.sin(env.t * 22) * c.s * 0.015;
      cloud(ctx, c.x + jig, c.y, c.s, wet > 0.5 ? '#E3EEF8' : '#FFFFFF', 'rgba(150,195,228,0.5)');
      if (c.seed > 0.35 || wet > 0) face(ctx, c.x + c.s * 0.05 + jig, c.y + c.s * 0.1, c.s * 0.5, { blink: blink(env.t, c.seed), mouth: wet, sleep: wet ? 0 : env.sleep });
    }

    const sr = r * (1 + env.beat * 0.03);
    glow(ctx, sx, sy, sr * 3.2, '#FFE9A8', 0.6 * (1 - env.sleep * 0.6));
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(env.t * 0.08);
    ctx.fillStyle = '#FFE08A';
    const shine = Math.max(env.hero, env.mic);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const d = sr * (1.46 + shine * 0.12 * Math.sin(env.t * 9 + i * 2));
      ellipse(ctx, Math.cos(a) * d, Math.sin(a) * d, sr * (0.24 + env.beat * 0.04 + (i % 2) * 0.05), sr * 0.13, a);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(sr / r, sr / r);
    stamp(ctx, 'sun', r * 1.05, env.dpr, (x) => {
      const g = x.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
      g.addColorStop(0, '#FFF3A6');
      g.addColorStop(0.6, '#FFD655');
      g.addColorStop(1, '#FFBE38');
      x.fillStyle = g;
      circle(x, 0, 0, r);
      x.fill();
    });
    ctx.restore();
    face(ctx, sx, sy + sr * 0.05, sr * 0.8, { blink: blink(env.t, 0.3), mouth: shine, sleep: env.sleep });
    drawZzz(ctx, sx - sr, sy - sr * 0.9, env.u * 0.03, env.t, env.sleep, '#ffffff');

    if (this.rainbow) {
      if (this.rainbow.dead) this.rainbow = null;
      else this.rainbow.arc(ctx, env);
    }
    if (this.hills) ctx.drawImage(this.hills, 0, 0, this.w, this.h);
    // smoke from the cottage
    const cx = this.w * 0.4 + this.hu * 0.034;
    const cy = this.floor - this.hu * 0.42;
    for (let i = 0; i < 4; i++) {
      const p = (env.t * 0.13 + i / 4) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - p)})`;
      circle(ctx, cx + Math.sin(p * 5 + i) * this.hu * 0.012 + p * this.hu * 0.03, cy - p * this.hu * 0.12, this.hu * (0.008 + p * 0.016));
      ctx.fill();
    }
    if (this.front) ctx.drawImage(this.front, 0, 0, this.w, this.h);

    const b = this.house;
    b.pop = Math.max(0, b.pop - env.dt);
    if (b.pop > 0) {
      const out = easeOutBack(clamp((2.4 - b.pop) / 0.3)) * clamp(b.pop / 0.3);
      ctx.save();
      ctx.translate(b.x + b.r * 0.5 * out, b.y + b.r * 0.12);
      ctx.scale(out, out);
      drawBird(ctx, b.r * 0.62, { t: env.t, mouth: Math.max(0, Math.sin(env.t * 16)), flap: Math.sin(env.t * 14) * 0.4 }, '#5AA9E6', '#FFB08A');
      ctx.restore();
    }
    this.dim(ctx, env, '60,50,120', 0.3);
  }

  drawFront(ctx: Ctx, env: Env) {
    // a snail, going somewhere, slowly
    const n = this.snail;
    n.tuck = Math.max(0, n.tuck - env.dt);
    n.tucked += ((n.tuck > 0 ? 1 : 0) - n.tucked) * Math.min(1, env.dt * 9);
    if (n.tuck <= 0) n.x += env.u * 0.008 * env.dt * (1 - env.sleep);
    if (n.x > env.w + env.u * 0.06) n.x = -env.u * 0.06;
    const ns = env.u * 0.024;
    ctx.save();
    ctx.translate(n.x, this.groundY(n.x) - ns * 0.62);
    snail(ctx, ns, { t: env.t }, n.tucked);
    ctx.restore();

    ctx.fillStyle = '#56A552';
    for (const t of this.tufts) {
      const y = this.groundY(t.x) + t.s * 0.5;
      const sway = Math.sin(env.t * 1.6 + t.ph) * 0.15 + Math.sin(env.t * 9 + t.ph) * env.wobble * 0.3 + env.lean * (0.9 + Math.sin(env.t * 12 + t.ph) * 0.15);
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        const bx = t.x + i * t.s * 0.35;
        const tipX = bx + i * t.s * 0.35 + sway * t.s;
        ctx.moveTo(bx - t.s * 0.14, y);
        ctx.quadraticCurveTo(bx, y - t.s * 0.5, tipX, y - t.s * (1 - Math.abs(i) * 0.25));
        ctx.quadraticCurveTo(bx + t.s * 0.05, y - t.s * 0.4, bx + t.s * 0.14, y);
      }
      ctx.fill();
    }

    // bees turn up when the flowers are busy
    const bees = Math.min(4, Math.round(env.energy * 5 - 1));
    for (let i = 0; i < bees; i++) {
      const k = env.t * (0.5 + i * 0.07) + i * 2.1;
      const x = env.w * (0.5 + 0.4 * Math.sin(k * 0.9 + i));
      const y = this.floor - env.vis * (0.3 + 0.14 * Math.sin(k * 1.7)) + Math.sin(env.t * 7 + i) * env.u * 0.006;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(Math.cos(k * 0.9 + i) > 0 ? 1 : -1, 1);
      bee(ctx, env.u * 0.02, { t: env.t });
      ctx.restore();
    }
  }

  spawn(e: NoteEvent, env: Env) {
    const k = e.scale ?? 1;
    const r = env.u * (0.04 + e.velocity * 0.02) * k;
    const x = clamp(e.pos ? e.pos.x : this.px(e.x) + rand(-env.u * 0.02, env.u * 0.02), r * 0.8, env.w - r * 0.8);
    const base = this.groundY(x) + env.u * 0.01;
    const want = e.pos ? base - e.pos.y : this.hu * (0.17 + e.x * 0.4 + rand(0, 0.05)) * Math.sqrt(k);
    const sun = this.sun(env);
    const room = Math.abs(x - sun.x) < sun.r * 1.5 + r ? base - sun.y - sun.r * 1.75 - r * 1.3 : env.vis * 0.86;
    const height = clamp(want, this.hu * 0.13, Math.max(this.hu * 0.13, room));
    // One flower per spot: a new bloom replaces whatever was growing right there.
    for (const o of this.entities) if (o instanceof Flower && Math.abs(o.x - x) < r * 0.7) o.retire();
    this.add(new Flower(x, base, height, r, e));
    const head = { x, y: base - height };
    if (e.x > 0.6 && Math.random() < 0.3) this.entities.push(new Butterfly(head.x, head.y, e.color, env.u * 0.028));
    return head;
  }

  ambient(what: string, env: Env) {
    if (what === 'bird' && Math.random() < 0.5) this.entities.push(new Bluebird(env));
  }
}
