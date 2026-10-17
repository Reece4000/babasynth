import type { NoteEvent } from '../../core/types';
import { circle, cloud, ellipse, face, glow, leaf, type Ctx } from '../draw';
import { WorldScene, drawZzz, type Entity, type Env } from '../scene';
import { TAU, blink, clamp, easeInCubic, easeOutBack, easeOutElastic, rand, seeded, shade } from '../util';
import { bird as drawBird } from '../critters';

const STEM = '#4F9D52';
const LEAF = '#62B865';

class Flower implements Entity {
  dead = false;
  private age = 0;
  private retiring = -1;
  private phase = rand(0, TAU);
  private seed = Math.random();
  readonly x: number;
  private base: number;
  private height: number;
  private r: number;
  private color: string;
  private ci: number;
  private kind: number;
  private life = rand(26, 38);

  constructor(x: number, base: number, height: number, r: number, color: string, ci: number) {
    this.x = x;
    this.base = base;
    this.height = height;
    this.r = r;
    this.color = color;
    this.ci = ci;
    this.kind = ci;
  }

  retire() {
    if (this.retiring < 0) this.retiring = 0;
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > this.life) this.retire();
    if (this.retiring >= 0) {
      this.retiring += dt * 1.4;
      if (this.retiring >= 1) this.dead = true;
    }
  }

  headPoint(env: Env) {
    const sway = this.sway(env);
    const len = this.height * easeOutBack(this.age / 0.5);
    return { x: this.x + Math.sin(sway) * len, y: this.base - Math.cos(sway) * len };
  }

  private sway(env: Env) {
    return Math.sin(env.t * 1.3 + this.phase) * 0.06 + Math.sin(env.t * 9 + this.phase) * env.wobble * 0.18 + env.mic * Math.sin(env.t * 6 + this.phase) * 0.12;
  }

  draw(ctx: Ctx, env: Env) {
    const fade = this.retiring >= 0 ? 1 - easeInCubic(this.retiring) : 1;
    const grow = easeOutBack(this.age / 0.5) * fade;
    const bloom = easeOutElastic((this.age - 0.12) / 1.1) * fade;
    const sway = this.sway(env);
    const len = this.height * grow;
    const tx = this.x + Math.sin(sway) * len;
    const ty = this.base - Math.cos(sway) * len;

    ctx.strokeStyle = STEM;
    ctx.lineWidth = Math.max(2, this.r * 0.2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.x, this.base);
    ctx.quadraticCurveTo(this.x - Math.sin(sway) * len * 0.3, this.base - len * 0.55, tx, ty);
    ctx.stroke();

    const lp = 0.45;
    const lx = this.x + (tx - this.x) * lp * 0.6;
    const ly = this.base - len * lp;
    leaf(ctx, lx, ly, this.r * 1.1 * grow, -0.5 + sway, LEAF);
    leaf(ctx, lx, ly + len * 0.15, this.r * 0.9 * grow, Math.PI + 0.5 + sway, LEAF);

    const sing = env.sing[this.ci];
    const sc = bloom * (1 + env.beat * 0.05 + sing * 0.14);
    if (sc <= 0.01) return;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(sway * 0.6);
    ctx.scale(sc, sc);
    this.head(ctx, env, sing);
    ctx.restore();
  }

  private head(ctx: Ctx, env: Env, sing: number) {
    const r = this.r;
    const c = this.color;
    const fo = { blink: blink(env.t, this.seed), mouth: sing, sleep: env.sleep };
    switch (this.kind) {
      case 0: {
        // tulip
        ctx.fillStyle = shade(c, -0.12);
        ctx.beginPath();
        ctx.moveTo(-r * 0.95, -r * 0.6);
        ctx.quadraticCurveTo(-r * 1.05, r * 0.95, 0, r * 0.95);
        ctx.quadraticCurveTo(r * 1.05, r * 0.95, r * 0.95, -r * 0.6);
        ctx.lineTo(r * 0.5, -r * 0.1);
        ctx.lineTo(0, -r * 0.85);
        ctx.lineTo(-r * 0.5, -r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.35);
        ctx.quadraticCurveTo(-r * 0.75, r * 0.85, 0, r * 0.85);
        ctx.quadraticCurveTo(r * 0.75, r * 0.85, r * 0.55, -r * 0.35);
        ctx.lineTo(0, -r * 0.05);
        ctx.closePath();
        ctx.fill();
        face(ctx, 0, r * 0.32, r * 0.55, fo);
        break;
      }
      case 1: {
        // daisy
        ctx.fillStyle = c;
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * TAU;
          ellipse(ctx, Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.5, r * 0.24, a);
          ctx.fill();
        }
        ctx.fillStyle = '#FFE6A3';
        circle(ctx, 0, 0, r * 0.6);
        ctx.fill();
        face(ctx, 0, 0, r * 0.55, fo);
        break;
      }
      case 2: {
        // pom-pom
        ctx.fillStyle = shade(c, 0.25);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          circle(ctx, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, r * 0.32);
          ctx.fill();
        }
        ctx.fillStyle = c;
        circle(ctx, 0, 0, r * 0.88);
        ctx.fill();
        face(ctx, 0, 0, r * 0.6, fo);
        break;
      }
      case 3: {
        // sunflower-ish
        ctx.fillStyle = shade(c, -0.1);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU + 0.2;
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(r * 0.45, -r * 0.2);
          ctx.quadraticCurveTo(r * 1.35, 0, r * 0.45, r * 0.2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = c;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(r * 0.4, -r * 0.18);
          ctx.quadraticCurveTo(r * 1.15, 0, r * 0.4, r * 0.18);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#F7D6A0';
        circle(ctx, 0, 0, r * 0.58);
        ctx.fill();
        face(ctx, 0, 0, r * 0.52, fo);
        break;
      }
      default: {
        // five round petals
        ctx.fillStyle = c;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - Math.PI / 2;
          circle(ctx, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.52);
          ctx.fill();
        }
        ctx.fillStyle = '#FFF4DA';
        circle(ctx, 0, 0, r * 0.55);
        ctx.fill();
        face(ctx, 0, 0, r * 0.5, fo);
      }
    }
  }
}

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

  draw(ctx: Ctx, env: Env) {
    const s = this.s * clamp(this.age / 0.3);
    const flap = 0.25 + Math.abs(Math.sin(this.age * 13)) * 0.75;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.age * 2) * 0.2);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * flap, 1);
      ctx.fillStyle = this.color;
      ellipse(ctx, s * 0.55, -s * 0.35, s * 0.55, s * 0.45, -0.4);
      ctx.fill();
      ctx.fillStyle = shade(this.color, 0.3);
      ellipse(ctx, s * 0.42, s * 0.32, s * 0.36, s * 0.3, 0.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      circle(ctx, s * 0.62, -s * 0.4, s * 0.14);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#3A2B48';
    ellipse(ctx, 0, 0, s * 0.12, s * 0.5);
    ctx.fill();
    ctx.strokeStyle = '#3A2B48';
    ctx.lineWidth = s * 0.06;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.45);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.8, -s * 0.3, -s * 0.85);
    ctx.moveTo(0, -s * 0.45);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.8, s * 0.3, -s * 0.85);
    ctx.stroke();
    void env;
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

  constructor(env: Env) {
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.x = this.dir > 0 ? -env.u * 0.1 : env.w + env.u * 0.1;
    this.y = rand(env.h * 0.15, env.h * 0.35);
    this.s = env.u * 0.035;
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
    drawBird(ctx, this.s, { t: env.t, flap: Math.sin(this.age * 16), mouth: Math.max(0, Math.sin(this.age * 9)) * 0.6 });
    ctx.restore();
  }
}

export class Garden extends WorldScene {
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  private sky: HTMLCanvasElement | null = null;
  private hills: HTMLCanvasElement | null = null;
  private tufts: { x: number; s: number; ph: number }[] = [];
  private floor = 0;
  private u = 0;
  private hu = 0; // scenery unit: fits the visible sky-to-ground height

  constructor() {
    super();
    this.maxEntities = 26;
  }

  groundY(x: number) {
    return this.floor - this.u * 0.035 + Math.sin((x / this.w) * TAU * 1.2 + 0.6) * this.u * 0.018;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    this.floor = env.floor;
    this.u = env.u;
    this.hu = Math.min(env.u, (env.floor - env.top) * 0.78);
    const r = seeded(7);
    this.clouds = Array.from({ length: 5 }, (_, i) => ({
      x: (i / 5) * w + r() * w * 0.15,
      y: h * (0.1 + r() * 0.18),
      s: env.u * (0.07 + r() * 0.06),
      v: 6 + r() * 8,
    }));
    this.tufts = [];
    for (let x = 0; x < w + 30; x += env.u * 0.045) this.tufts.push({ x: x + r() * 20, s: env.u * (0.02 + r() * 0.018), ph: r() * TAU });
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
    const [sky, sx] = mk();
    const g = sx.createLinearGradient(0, 0, 0, this.floor);
    g.addColorStop(0, '#86CFF2');
    g.addColorStop(0.55, '#C7EAF5');
    g.addColorStop(1, '#FFF1D8');
    sx.fillStyle = g;
    sx.fillRect(0, 0, this.w, this.h);
    this.sky = sky;

    const [hills, hx] = mk();
    const w = this.w;
    const f = this.floor;
    const u = this.hu;
    const layer = (base: number, a1: number, k1: number, p1: number, a2: number, k2: number, color: string) => {
      hx.fillStyle = color;
      hx.beginPath();
      hx.moveTo(0, this.h);
      for (let x = 0; x <= w + 20; x += 16) {
        hx.lineTo(x, base + Math.sin((x / w) * TAU * k1 + p1) * a1 + Math.sin((x / w) * TAU * k2 + p2(p1)) * a2);
      }
      hx.lineTo(w, this.h);
      hx.closePath();
      hx.fill();
    };
    const p2 = (p: number) => p * 1.7 + 1;
    layer(f - u * 0.34, u * 0.05, 0.8, 0.5, u * 0.02, 2.1, '#BFE3C2');
    layer(f - u * 0.24, u * 0.04, 1.1, 2.2, u * 0.015, 2.7, '#A3D79E');
    // little lollipop trees on the middle hill
    const r = seeded(3);
    for (let i = 0; i < 6; i++) {
      const tx = w * (0.08 + i * 0.17 + r() * 0.06);
      const ty = f - u * 0.2 + Math.sin((tx / w) * TAU * 0.9 + 3.6) * u * 0.035;
      const tr = u * (0.03 + r() * 0.02);
      hx.strokeStyle = '#8C6A4F';
      hx.lineWidth = tr * 0.25;
      hx.beginPath();
      hx.moveTo(tx, ty);
      hx.lineTo(tx, ty - tr * 1.4);
      hx.stroke();
      hx.fillStyle = r() < 0.5 ? '#79C27A' : '#8ACB7C';
      hx.beginPath();
      hx.arc(tx, ty - tr * 1.8, tr, 0, TAU);
      hx.fill();
      hx.fillStyle = 'rgba(255,255,255,0.18)';
      hx.beginPath();
      hx.arc(tx - tr * 0.3, ty - tr * 2.1, tr * 0.35, 0, TAU);
      hx.fill();
    }
    layer(f - u * 0.15, u * 0.03, 0.7, 4.1, u * 0.012, 1.9, '#8FCC85');
    // front ground
    const gg = hx.createLinearGradient(0, f - u * 0.08, 0, this.h);
    gg.addColorStop(0, '#78C06F');
    gg.addColorStop(1, '#5EA95A');
    hx.fillStyle = gg;
    hx.beginPath();
    hx.moveTo(0, this.h);
    for (let x = 0; x <= w + 20; x += 12) hx.lineTo(x, this.groundY(x));
    hx.lineTo(w, this.h);
    hx.closePath();
    hx.fill();
    this.hills = hills;
  }

  heroPoint(env: Env) {
    return { x: env.w * 0.84, y: Math.min(Math.max(env.top + env.u * 0.1, env.h * 0.18), this.floor - this.hu * 0.48) + env.u * 0.03 };
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.sky) ctx.drawImage(this.sky, 0, 0, this.w, this.h);

    for (const c of this.clouds) {
      c.x += c.v * env.dt;
      if (c.x - c.s > env.w) c.x = -c.s * 1.2;
      cloud(ctx, c.x, c.y, c.s, '#FFFFFF', 'rgba(170,205,230,0.5)');
    }

    // the sun
    const sx = env.w * 0.84;
    const sy = Math.min(Math.max(env.top + env.u * 0.1, env.h * 0.18), this.floor - this.hu * 0.48);
    const sr = env.u * 0.075 * (1 + env.beat * 0.03);
    glow(ctx, sx, sy, sr * 3, '#FFE9A8', 0.55 * (1 - env.sleep * 0.6));
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(env.t * 0.08);
    ctx.fillStyle = '#FFE08A';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ellipse(ctx, Math.cos(a) * sr * 1.5, Math.sin(a) * sr * 1.5, sr * (0.26 + env.beat * 0.04), sr * 0.13, a);
      ctx.fill();
    }
    ctx.restore();
    const sg = ctx.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, sr * 0.2, sx, sy, sr);
    sg.addColorStop(0, '#FFEB8F');
    sg.addColorStop(1, '#FFC93E');
    ctx.fillStyle = sg;
    circle(ctx, sx, sy, sr);
    ctx.fill();
    face(ctx, sx, sy + sr * 0.05, sr * 0.8, { blink: blink(env.t, 0.3), mouth: Math.max(env.hero, env.mic), sleep: env.sleep });
    drawZzz(ctx, sx + sr, sy - sr * 0.8, env.u * 0.03, env.t, env.sleep, '#ffffff');

    if (this.hills) ctx.drawImage(this.hills, 0, 0, this.w, this.h);
    if (env.sleep > 0.01) {
      ctx.fillStyle = `rgba(60,50,120,${env.sleep * 0.28})`;
      ctx.fillRect(0, 0, env.w, env.h);
    }
  }

  drawFront(ctx: Ctx, env: Env) {
    // grass tufts in front of the stems
    ctx.fillStyle = '#5FAE58';
    for (const t of this.tufts) {
      const y = this.groundY(t.x) + t.s * 0.5;
      const sway = Math.sin(env.t * 1.6 + t.ph) * 0.15 + Math.sin(env.t * 9 + t.ph) * env.wobble * 0.3 + env.lean * (0.9 + Math.sin(env.t * 12 + t.ph) * 0.15);
      for (let i = -1; i <= 1; i++) {
        const bx = t.x + i * t.s * 0.35;
        const tipX = bx + i * t.s * 0.35 + sway * t.s;
        ctx.beginPath();
        ctx.moveTo(bx - t.s * 0.14, y);
        ctx.quadraticCurveTo(bx, y - t.s * 0.5, tipX, y - t.s * (1 - Math.abs(i) * 0.25));
        ctx.quadraticCurveTo(bx + t.s * 0.05, y - t.s * 0.4, bx + t.s * 0.14, y);
        ctx.fill();
      }
    }
  }

  spawn(e: NoteEvent, env: Env) {
    const x = e.pos ? e.pos.x : this.px(e.x) + rand(-env.u * 0.03, env.u * 0.03);
    const base = this.groundY(x) + env.u * 0.01;
    const height = this.hu * (0.16 + e.x * 0.42 + rand(0, 0.04)) * Math.sqrt(e.scale ?? 1);
    const k = e.scale ?? 1;
    const r = env.u * (0.032 + e.velocity * 0.022) * k;
    // One flower per spot: a new bloom replaces whatever was growing right there.
    for (const o of this.entities) if (o instanceof Flower && Math.abs(o.x - x) < r * 0.7) o.retire();
    const f = new Flower(x, base, height, r, e.color, e.colorIndex);
    this.add(f);
    const head = { x, y: base - height };
    if (e.x > 0.6 && Math.random() < 0.45) this.entities.push(new Butterfly(head.x, head.y, e.color, env.u * 0.03));
    return head;
  }

  ambient(what: string, env: Env) {
    if (what === 'bird' && Math.random() < 0.5) this.entities.push(new Bluebird(env));
  }
}
