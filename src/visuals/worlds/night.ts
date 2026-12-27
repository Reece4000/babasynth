import type { NoteEvent } from '../../core/types';
import { circle, ellipse, face, glow, paint, ridge, star, stamp, vertical, type Ctx } from '../draw';
import { Creature, Crossing, WorldScene, type Entity, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeOutElastic, rand, seeded, shade } from '../util';
import { owl } from '../critters';
import { rocket } from '../critters2';

class StarFriend extends Creature {
  private color: string;
  protected leaveTime = 1.2;

  constructor(x: number, y: number, s: number, note: NoteEvent) {
    super(x, y, s, note);
    this.color = note.color;
    this.life = rand(20, 28);
    this.call = 'squeak';
  }

  /** Where it has drifted to, for the lines between stars. */
  at(env: Env) {
    return { x: this.x, y: this.y + Math.sin(env.t * 0.8 + this.seed * 6) * this.s * 0.15 };
  }

  get glowing() {
    return this.leaving >= 0 ? 1 - clamp(this.leaving) : clamp(this.age * 2);
  }

  draw(ctx: Ctx, env: Env) {
    const fade = this.leaving >= 0 ? 1 - clamp(this.leaving) : 1;
    const pop = easeOutElastic(this.age) * fade;
    if (pop < 0.01) return;
    const f = this.face(env);
    const s = this.s;
    const { x, y } = this.at(env);
    const tw = 1 + Math.sin(env.t * 2 + this.seed * 10) * 0.04 + env.beat * 0.04 + f.mouth * 0.1;
    glow(ctx, x, y, s * (2.5 + f.mouth), this.color, 0.42 * fade);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(env.t * 0.5 + this.seed * 4) * 0.15);
    ctx.scale(pop * tw, pop * tw);
    this.jelly(ctx);
    const R = Math.ceil(s / 8) * 8;
    ctx.save();
    ctx.scale(s / R, s / R);
    stamp(ctx, `star${this.ci}`, R * 1.1, env.dpr, (c) => {
      c.lineJoin = 'round';
      c.lineWidth = R * 0.2;
      c.fillStyle = c.strokeStyle = shade(this.color, 0.05);
      star(c, 0, R * 0.05, R * 0.88, 0.54);
      c.fill();
      c.stroke();
      const g = c.createRadialGradient(-R * 0.2, -R * 0.3, R * 0.05, 0, 0, R);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.55, shade(this.color, 0.4));
      g.addColorStop(1, shade(this.color, 0.18));
      c.fillStyle = c.strokeStyle = g;
      star(c, 0, 0, R * 0.84, 0.54);
      c.fill();
      c.stroke();
    });
    ctx.restore();
    face(ctx, 0, s * 0.07, s * 0.48, f);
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

  constructor(x: number, y: number, color: string, s: number, dir = Math.random() < 0.5 ? -1 : 1) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.s = s;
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
    const tx = this.x - this.vx * 0.35;
    const ty = this.y - this.vy * 0.35;
    const g = ctx.createLinearGradient(this.x, this.y, tx, ty);
    g.addColorStop(0, shade(this.color, 0.6));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalAlpha = clamp(1.6 - this.age);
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

class Planet extends Creature {
  private color: string;
  private drift = rand(-1, 1);
  private bands: boolean;

  constructor(x: number, y: number, s: number, note: NoteEvent) {
    super(x, y, s, note);
    this.color = note.color;
    this.call = 'boing';
    this.bands = Math.random() < 0.5;
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    this.x += this.drift * this.s * 0.12 * dt;
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutElastic(this.age / 1.1) * (this.leaving >= 0 ? 1 - clamp(this.leaving) : 1);
    if (pop < 0.01) return;
    const s = this.s;
    const f = this.face(env);
    ctx.save();
    ctx.translate(this.x, this.y + Math.sin(env.t * 0.6 + this.seed * 5) * s * 0.1);
    glow(ctx, 0, 0, s * 2, this.color, 0.3 * pop);
    ctx.scale(pop, pop);
    this.jelly(ctx);
    const ring = shade(this.color, 0.55);
    const arc = (a: number, b: number) => {
      ctx.strokeStyle = ring;
      ctx.lineWidth = s * 0.13;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 1.55, s * 0.42, -0.25, a, b);
      ctx.stroke();
    };
    arc(Math.PI, TAU);
    const g = ctx.createRadialGradient(-s * 0.35, -s * 0.35, s * 0.1, 0, 0, s);
    g.addColorStop(0, shade(this.color, 0.5));
    g.addColorStop(1, shade(this.color, -0.08));
    ctx.fillStyle = g;
    circle(ctx, 0, 0, s);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    if (this.bands) {
      for (const [y, t] of [[-0.55, 0.13], [-0.2, 0.08], [0.55, 0.16]]) {
        ellipse(ctx, 0, y * s, s, t * s, -0.12);
        ctx.fill();
      }
    } else {
      for (const [x, y, r] of [[-0.55, -0.4, 0.2], [0.5, -0.55, 0.13], [0.6, 0.45, 0.2], [-0.4, 0.65, 0.12]]) {
        circle(ctx, x * s, y * s, r * s);
        ctx.fill();
      }
    }
    ctx.restore();
    face(ctx, 0, s * 0.02, s * 0.72, f);
    arc(0.1, Math.PI - 0.1);
    ctx.restore();
  }
}

interface House {
  x: number;
  y: number;
  s: number;
  on: number; // seconds of light left; negative while it's off
  lit: number;
  wave: number;
}

export class Night extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private fg: HTMLCanvasElement | null = null;
  private stars: { x: number; y: number; r: number; ph: number }[] = [];
  private flies: { x: number; y: number; ph: number; sp: number }[] = [];
  private houses: House[] = [];
  private trail: StarFriend[] = [];
  private hillTop = 0;
  private hu = 0;
  private owl = { x: 0, y: 0, hoot: 0 };

  constructor() {
    super();
    this.maxEntities = 24;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    const u = (this.hu = Math.min(env.u, env.vis * 0.95));
    this.hillTop = env.floor - u * 0.2;
    const r = seeded(4);
    this.stars = Array.from({ length: Math.min(110, Math.round((w * env.vis) / 6500)) }, () => ({ x: r() * w, y: r() * this.hillTop, r: 0.6 + r() * 1.5, ph: r() * TAU }));
    this.flies = Array.from({ length: 14 }, () => ({ x: r() * w, y: this.hillTop + r() * u * 0.17, ph: r() * TAU, sp: 0.5 + r() }));
    const n = Math.max(3, Math.min(6, Math.round(w / (u * 0.24))));
    this.houses = Array.from({ length: n }, (_, i) => {
      const x = w * (0.26 + (i / (n - 1)) * 0.66);
      return { x, y: this.farHill(x) + u * 0.012, s: u * (0.052 + (i % 2) * 0.016), on: 9, lit: 1, wave: 0 };
    });
    this.owl = { ...this.owl, x: w * 0.02 + u * 0.115, y: this.hillTop - u * 0.115 };
    this.renderStatic(env);
  }

  private farHill(x: number) {
    return this.hillTop - this.hu * 0.03 + Math.sin((x / this.w) * TAU * 0.9 + 1.2) * this.hu * 0.03;
  }

  private renderStatic(env: Env) {
    const { w, h } = this;
    const u = this.hu;
    const f = env.floor;
    this.bg = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, f, '#10143C', '#2B2A6B', '#574A96', '#9A6BA8');
      x.fillRect(0, 0, w, h);
      // the milky way: a band of soft light
      x.save();
      x.translate(w * 0.55, env.top + env.vis * 0.34);
      x.rotate(-0.5);
      const L = Math.hypot(w, env.vis) * 0.62;
      for (const [k, a] of [[1, 0.1], [0.55, 0.12]]) {
        x.save();
        x.scale(1, 0.2 * k);
        const g = x.createRadialGradient(0, 0, 0, 0, 0, L);
        g.addColorStop(0, `rgba(215,190,255,${a * 1.6})`);
        g.addColorStop(1, 'rgba(215,190,255,0)');
        x.fillStyle = g;
        circle(x, 0, 0, L);
        x.fill();
        x.restore();
      }
      const r = seeded(31);
      x.fillStyle = '#FFFFFF';
      for (let i = 0; i < 170; i++) {
        x.globalAlpha = 0.2 + r() * 0.45;
        circle(x, (r() * 2 - 1) * L, (r() + r() - 1) * L * 0.17, 0.4 + r() * 0.7);
        x.fill();
      }
      x.restore();
    });

    this.fg = paint(w, h, env.dpr, (x) => {
      ridge(x, w, h, (px) => this.farHill(px) - u * 0.07 + Math.sin(px / (u * 0.16)) * u * 0.025, 'rgba(66,56,124,0.75)');
      ridge(x, w, h, (px) => this.farHill(px), vertical(x, this.hillTop - u * 0.06, f, '#3D3880', '#2C2866'));
      for (const b of this.houses) {
        const s = b.s;
        x.fillStyle = '#5A4C93';
        x.fillRect(b.x + s * 0.2, b.y - s * 1.7, s * 0.16, s * 0.5);
        x.fillStyle = '#4A4289';
        x.fillRect(b.x - s * 0.5, b.y - s * 0.85, s, s * 0.9);
        x.fillStyle = '#6B57A6';
        x.beginPath();
        x.moveTo(b.x - s * 0.68, b.y - s * 0.8);
        x.lineTo(b.x, b.y - s * 1.5);
        x.lineTo(b.x + s * 0.68, b.y - s * 0.8);
        x.closePath();
        x.fill();
      }
      ridge(x, w, h, (px) => this.hillTop + u * 0.055 + Math.sin((px / w) * TAU * 1.3 + 3.1) * u * 0.022, vertical(x, this.hillTop, f, '#2F2B6C', '#231F55'));
      // pines along the ridge
      const r = seeded(17);
      x.fillStyle = '#25215A';
      for (let i = 0; i < Math.round(w / (u * 0.09)); i++) {
        const px = w * 0.3 + r() * w * 0.7;
        const py = this.hillTop + u * 0.075 + Math.sin((px / w) * TAU * 1.3 + 3.1) * u * 0.022;
        const s = u * (0.03 + r() * 0.035);
        x.beginPath();
        for (let k = 0; k < 3; k++) {
          x.moveTo(px - s * (0.5 - k * 0.12), py - s * k * 0.5);
          x.lineTo(px, py - s * (0.95 + k * 0.5));
          x.lineTo(px + s * (0.5 - k * 0.12), py - s * k * 0.5);
        }
        x.fill();
      }
      ridge(x, w, h, (px) => f - u * 0.05 + Math.sin((px / w) * TAU * 1.7 + 0.4) * u * 0.014, vertical(x, f - u * 0.06, h, '#1E1B4B', '#131130'));
      // the owl's tree
      const o = this.owl;
      const tx = w * 0.02;
      x.strokeStyle = '#1A1744';
      x.lineCap = 'round';
      x.lineWidth = u * 0.045;
      x.beginPath();
      x.moveTo(tx, f);
      x.quadraticCurveTo(tx + u * 0.02, this.hillTop, tx - u * 0.01, this.hillTop - u * 0.3);
      x.stroke();
      x.lineWidth = u * 0.018;
      x.beginPath();
      x.moveTo(tx, o.y + u * 0.09);
      x.quadraticCurveTo(o.x - u * 0.04, o.y + u * 0.05, o.x + u * 0.08, o.y + u * 0.045);
      x.stroke();
      x.fillStyle = '#1F1B4F';
      for (const [dx, dy, dr] of [[-0.02, -0.3, 0.1], [0.06, -0.33, 0.075], [-0.03, -0.4, 0.08], [0.04, -0.41, 0.06]]) {
        circle(x, tx + dx * u, this.hillTop + dy * u, dr * u);
        x.fill();
      }
    });
  }

  hero(env: Env) {
    const r = env.u * 0.095;
    const x = Math.min(env.w * 0.8, env.w - r * 1.4);
    const y = env.top + Math.max(r * 1.35, env.vis * 0.2);
    return { x, y, r: r * 1.2, mx: x, my: y + r * 0.35 };
  }

  protected thing(x: number, y: number, env: Env): Touched | null {
    const u = this.hu;
    const o = this.owl;
    if (Math.hypot(x - o.x, y - o.y) < Math.max(28, u * 0.075)) {
      o.hoot = 1.3;
      return { kind: 'thing', call: 'owl' };
    }
    for (const b of this.houses) {
      if (Math.abs(x - b.x) < Math.max(20, b.s * 0.8) && y > b.y - Math.max(44, b.s * 1.7) && y < b.y + 12) {
        const off = b.on > 0;
        b.on = off ? -7 : 22;
        b.wave = off ? 0 : 2.5;
        return { kind: 'thing', call: 'pop', tune: off ? [4, 0] : [0, 4, 7] };
      }
    }
    if (y < this.hillTop - u * 0.05) return null;
    this.entities.push(new ShootingStar(x, env.top + env.vis * 0.2, '#FFE9B8', env.u * 0.02));
    return { kind: 'thing', tune: [7, 9, 10] };
  }

  magic(env: Env) {
    const s = env.u * 0.12;
    const y0 = this.hillTop - env.vis * 0.12;
    this.parade.push(
      new Crossing(7.5, s * 3, 1, (ctx, e, x, age) => {
        const p = clamp(age / 7.5);
        const y = y0 - Math.sin(p * Math.PI * 0.62) * env.vis * 0.55;
        const slope = (-Math.cos(p * Math.PI * 0.62) * Math.PI * 0.62 * env.vis * 0.55) / (e.w + s * 4);
        for (let i = 0; i < 14; i++) {
          const k = i / 14;
          const bx = x - s * (1.1 + i * 0.34);
          ctx.fillStyle = `rgba(255,${230 - i * 6},${190 + i * 4},${0.3 * (1 - k)})`;
          circle(ctx, bx, y - slope * s * i * 0.34 + Math.sin(age * 7 + i) * s * 0.06, s * (0.14 + k * 0.22));
          ctx.fill();
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan(slope));
        rocket(ctx, s, age, Math.max(0, Math.sin(age * 6)) * 0.9);
        ctx.restore();
      }),
    );
    for (let i = 0; i < 9; i++) {
      window.setTimeout(() => this.entities.push(new ShootingStar(rand(0.05, 0.95) * env.w, env.top + rand(0, 0.35) * env.vis, ['#FF8FA3', '#FFD27A', '#8FE0C0', '#8FC7F5', '#C9A8FF'][i % 5], env.u * rand(0.015, 0.026), 1)), 500 + i * 420);
    }
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    ctx.fillStyle = '#FFFFFF';
    for (const s of this.stars) {
      ctx.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(env.t * 1.5 + s.ph));
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    ctx.globalAlpha = 1;

    const m = this.hero(env);
    const mr = (m.r / 1.2) * (1 + env.beat * 0.02);
    glow(ctx, m.x, m.y, mr * 3.2, '#FFF3C4', 0.4);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(mr / (m.r / 1.2), mr / (m.r / 1.2));
    const R = m.r / 1.2;
    stamp(ctx, 'moon', R * 1.05, env.dpr, (x) => {
      const g = x.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
      g.addColorStop(0, '#FFFDEE');
      g.addColorStop(0.7, '#FFF0BE');
      g.addColorStop(1, '#F6D98E');
      x.fillStyle = g;
      circle(x, 0, 0, R);
      x.fill();
      x.fillStyle = 'rgba(226,190,115,0.35)';
      for (const [cx, cy, cr] of [[0.52, -0.44, 0.17], [-0.6, 0.42, 0.13], [-0.32, -0.66, 0.1], [0.56, 0.52, 0.09], [0.08, 0.76, 0.12]]) {
        circle(x, cx * R, cy * R, cr * R);
        x.fill();
      }
    });
    ctx.restore();
    // the moon dozes until there's music
    const awake = Math.max(env.hero, env.anySing * 0.8, env.energy) > 0.25 && env.sleep < 0.5;
    face(ctx, m.x, m.y + mr * 0.03, mr * 0.8, { blink: blink(env.t, 0.8), mouth: env.hero, sleep: awake ? 0 : 1 });

    this.lines(ctx, env);
  }

  /** Each star is joined to the one before it, so a tune draws a constellation. */
  private lines(ctx: Ctx, env: Env) {
    this.trail = this.trail.filter((s) => !s.dead);
    if (this.trail.length < 2) return;
    ctx.strokeStyle = '#E6DCFF';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, env.u * 0.004);
    ctx.setLineDash([env.u * 0.004, env.u * 0.014]);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1];
      const b = this.trail[i];
      const p = a.at(env);
      const q = b.at(env);
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < a.s + b.s || d > env.u * 0.8) continue;
      ctx.globalAlpha = 0.75 * Math.min(a.glowing, b.glowing);
      const grow = b.glowing;
      const kx = (q.x - p.x) / d;
      const ky = (q.y - p.y) / d;
      ctx.beginPath();
      ctx.moveTo(p.x + kx * a.s, p.y + ky * a.s);
      ctx.lineTo(p.x + kx * (a.s + (d - a.s - b.s) * grow), p.y + ky * (a.s + (d - a.s - b.s) * grow));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  drawFront(ctx: Ctx, env: Env) {
    if (this.fg) ctx.drawImage(this.fg, 0, 0, this.w, this.h);
    const u = this.hu;
    for (const b of this.houses) {
      b.on += b.on > 0 ? 0 : env.dt;
      if (b.on > -0.05 && b.on <= 0) b.on = 9;
      b.lit += ((b.on > 0 ? 1 : 0) - b.lit) * Math.min(1, env.dt * 10);
      b.wave = Math.max(0, b.wave - env.dt);
      const s = b.s;
      const wy = b.y - s * 0.42;
      if (b.lit > 0.03) glow(ctx, b.x, wy, s * 1.5, '#FFC85A', 0.55 * b.lit);
      ctx.fillStyle = b.lit > 0.5 ? '#FFDD8C' : '#352F6E';
      ctx.beginPath();
      ctx.roundRect(b.x - s * 0.24, wy - s * 0.22, s * 0.48, s * 0.44, s * 0.06);
      ctx.fill();
      if (b.wave > 0) face(ctx, b.x, wy, s * 0.4, { mouth: 0.6 * clamp(b.wave) });
      else {
        ctx.fillStyle = b.lit > 0.5 ? '#E0A95A' : '#4A4289';
        ctx.fillRect(b.x - s * 0.02, wy - s * 0.22, s * 0.04, s * 0.44);
        ctx.fillRect(b.x - s * 0.24, wy - s * 0.02, s * 0.48, s * 0.04);
      }
    }
    const o = this.owl;
    o.hoot = Math.max(0, o.hoot - env.dt);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(1 + (o.hoot > 0 ? Math.sin(o.hoot * 14) * 0.05 : 0), 1);
    owl(ctx, u * 0.052, { t: env.t, mouth: o.hoot > 0 ? Math.abs(Math.sin(o.hoot * 7)) : 0, blink: blink(env.t, 0.33), sleep: env.sleep });
    ctx.restore();

    // fireflies come out as the music grows
    const n = Math.min(this.flies.length, Math.round(4 + env.energy * 10));
    for (let i = 0; i < n; i++) {
      const f = this.flies[i];
      const x = f.x + Math.sin(env.t * 0.4 * f.sp + f.ph) * u * 0.08;
      const y = f.y + Math.cos(env.t * 0.55 * f.sp + f.ph) * u * 0.04;
      const a = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(env.t * 3 * f.sp + f.ph));
      glow(ctx, x, y, u * 0.028, '#E9FF8A', 0.6 * a);
      ctx.fillStyle = `rgba(250,255,190,${a})`;
      circle(ctx, x, y, u * 0.0045);
      ctx.fill();
    }
  }

  spawn(e: NoteEvent, env: Env) {
    const top = env.top + env.u * 0.06;
    const bottom = this.hillTop - env.u * 0.05;
    let x = e.pos ? e.pos.x : this.px(e.x);
    let y = e.pos ? clamp(e.pos.y, top, bottom) : bottom - (0.04 + e.x * 0.9) * (bottom - top) + rand(-1, 1) * env.u * 0.05;
    // Nothing lands on the moon's face: slide it round to the side or underneath.
    const m = this.hero(env);
    const clear = m.r + env.u * 0.07;
    if (!e.pos && Math.hypot(x - m.x, y - m.y) < clear) {
      const a = x > m.x && m.x + clear < env.w ? rand(0, 1.1) : rand(1.3, 3.1);
      x = clamp(m.x + Math.cos(a) * clear, env.u * 0.05, env.w - env.u * 0.05);
      y = Math.min(bottom, m.y + Math.sin(a) * clear);
    }
    const planet = e.colorIndex === 0 && Math.random() < 0.5;
    if (e.colorIndex === 4 && Math.random() < 0.3) this.entities.push(new ShootingStar(x, y, e.color, env.u * 0.02));
    if (planet) this.add(new Planet(x, y, env.u * 0.046 * (e.scale ?? 1), e));
    else {
      const s = new StarFriend(x, y, env.u * (0.046 + e.velocity * 0.02) * (e.scale ?? 1), e);
      this.trail.push(s);
      if (this.trail.length > 14) this.trail.shift();
      this.add(s);
    }
    return { x, y };
  }
}
