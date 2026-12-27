import type { NoteEvent } from '../../core/types';
import { NOTE_COLORS } from '../../core/worlds';
import { circle, ellipse, face, glow, paint, ridge, sideFace, star, vertical, type Ctx } from '../draw';
import { Creature, Crossing, WorldScene, drawZzz, type Entity, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeOutBack, easeOutElastic, rand, seeded, shade } from '../util';
import { octopus } from '../critters';
import { turtle, whale } from '../critters2';

class Bubble implements Entity {
  dead = false;
  private x: number;
  private y: number;
  private r: number;
  private ph = rand(0, TAU);
  private v: number;

  constructor(x: number, y: number, r: number) {
    this.x = x;
    this.y = y;
    this.r = r;
    this.v = r * rand(4, 7);
  }

  update(dt: number) {
    this.y -= this.v * dt;
    this.ph += dt * 3;
    if (this.y < -this.r * 4) this.dead = true;
  }

  draw(ctx: Ctx) {
    const x = this.x + Math.sin(this.ph) * this.r * 0.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(1, this.r * 0.18);
    circle(ctx, x, this.y, this.r);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    circle(ctx, x - this.r * 0.35, this.y - this.r * 0.35, this.r * 0.22);
    ctx.fill();
  }
}

type Kind = 'round' | 'long' | 'puffer' | 'turtle' | 'jelly' | 'star';

class SeaFriend extends Creature {
  private color: string;
  private kind: Kind;
  private dir: number;
  private speed: number;
  private floorY: number;
  private rot = 0;

  constructor(kind: Kind, x: number, y: number, s: number, note: NoteEvent, floorY: number) {
    super(x, y, s, note);
    this.kind = kind;
    this.color = note.color;
    this.floorY = floorY;
    this.dir = x < 0 ? 1 : Math.random() < 0.5 ? -1 : 1;
    this.speed = s * (kind === 'turtle' ? 0.7 : rand(0.8, 1.4));
    this.call = kind === 'star' || kind === 'turtle' ? 'squeak' : 'bloop';
    this.life = kind === 'star' ? 24 : 60;
  }

  relayout(kx: number, ky: (y: number) => number, ks: number) {
    this.floorY = ky(this.floorY);
    super.relayout(kx, ky, ks);
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    const pace = (1 - env.sleep * 0.6) * (this.held ? 0.15 : 1);
    if (this.kind === 'jelly') {
      const pulse = Math.max(0, Math.sin(this.age * 2.6));
      this.y -= (this.s * 0.25 + pulse * this.s * 0.8) * dt * pace;
      this.x += Math.sin(this.age * 0.7 + this.seed * 5) * this.s * 0.2 * dt;
      if (this.y < env.top - this.s * 2) this.dead = true;
    } else if (this.kind === 'star') {
      // starfish sink and settle on the sand
      if (this.y < this.floorY) {
        this.y = Math.min(this.floorY, this.y + this.s * 1.4 * dt * pace);
        this.rot += dt * 0.8;
      }
    } else {
      if (this.age > 0.5) this.x += this.dir * this.speed * dt * pace * (1 + env.energy * 0.4);
      this.y += Math.sin(this.age * 1.3 + this.seed * 9) * this.s * 0.25 * dt;
      if (this.x < -this.s * 3 || this.x > env.w + this.s * 3) this.dead = true;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutElastic(this.age / 0.8) * (this.leaving >= 0 ? 1 - clamp(this.leaving) : 1);
    if (pop <= 0.01) return;
    const fo = this.face(env);
    const sing = fo.mouth;
    const s = this.s;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(pop, pop);
    this.jelly(ctx);

    if (this.kind === 'jelly') {
      const pulse = Math.max(0, Math.sin(this.age * 2.6));
      glow(ctx, 0, 0, s * 1.7, this.color, 0.35 + sing * 0.3);
      ctx.strokeStyle = shade(this.color, 0.35);
      ctx.lineWidth = s * 0.08;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const tx = -s * 0.5 + i * s * 0.25;
        ctx.beginPath();
        ctx.moveTo(tx, s * 0.1);
        for (let k = 1; k <= 4; k++) ctx.lineTo(tx + Math.sin(this.age * 3 + i + k) * s * 0.12, s * 0.1 + k * s * 0.28);
        ctx.stroke();
      }
      ctx.save();
      ctx.scale(1 + pulse * 0.08, 1 - pulse * 0.12);
      ctx.globalAlpha = 0.92;
      const g = ctx.createRadialGradient(-s * 0.2, -s * 0.5, s * 0.1, 0, -s * 0.2, s);
      g.addColorStop(0, shade(this.color, 0.55));
      g.addColorStop(1, this.color);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.1, s * 0.75, s * 0.78, 0, Math.PI, TAU);
      for (let i = 0; i < 5; i++) {
        const x0 = s * 0.75 - (i * s * 1.5) / 5;
        ctx.quadraticCurveTo(x0 - s * 0.15, s * 0.32, x0 - s * 0.3, s * 0.1);
      }
      ctx.fill();
      ctx.restore();
      face(ctx, 0, -s * 0.18, s * 0.55, fo);
    } else if (this.kind === 'star') {
      ctx.rotate(Math.sin(this.rot) * 0.4);
      ctx.fillStyle = shade(this.color, -0.12);
      star(ctx, 0, s * 0.06, s, 0.5);
      ctx.fill();
      const g = ctx.createRadialGradient(0, -s * 0.2, s * 0.1, 0, 0, s);
      g.addColorStop(0, shade(this.color, 0.3));
      g.addColorStop(1, this.color);
      ctx.fillStyle = g;
      star(ctx, 0, 0, s * 0.95, 0.5);
      ctx.fill();
      ctx.fillStyle = shade(this.color, 0.45);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * TAU;
        circle(ctx, Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55, s * 0.06);
        ctx.fill();
        circle(ctx, Math.cos(a) * s * 0.38, Math.sin(a) * s * 0.38, s * 0.035);
        ctx.fill();
      }
      face(ctx, 0, s * 0.05, s * 0.46, fo);
    } else if (this.kind === 'turtle') {
      ctx.scale(this.dir, 1);
      turtle(ctx, s, { t: this.age + this.seed * 9, ...fo }, this.color);
    } else if (this.kind === 'puffer') {
      ctx.scale(this.dir, 1);
      const inflate = 1 + sing * 0.3 + env.beat * 0.04;
      ctx.scale(inflate, inflate);
      ctx.fillStyle = shade(this.color, -0.15);
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        const c = Math.cos(a);
        const n = Math.sin(a);
        ctx.moveTo((c * 0.62 + n * 0.08) * s, (n * 0.62 - c * 0.08) * s);
        ctx.lineTo(c * 0.88 * s, n * 0.88 * s);
        ctx.lineTo((c * 0.62 - n * 0.08) * s, (n * 0.62 + c * 0.08) * s);
      }
      const wag = Math.sin(this.age * 8) * s * 0.08;
      ctx.moveTo(-s * 0.6, 0);
      ctx.lineTo(-s * 0.95, -s * 0.25 + wag);
      ctx.lineTo(-s * 0.95, s * 0.25 + wag);
      ctx.fill();
      ctx.fillStyle = vertical(ctx, -s * 0.7, s * 0.7, this.color, shade(this.color, 0.55));
      circle(ctx, 0, 0, s * 0.68);
      ctx.fill();
      sideFace(ctx, s * 0.25, -s * 0.12, s * 0.8, fo);
      this.lips(ctx, s * 0.6, s * 0.12, s, sing);
    } else {
      ctx.scale(this.dir, 1);
      const long = this.kind === 'long';
      const ry = long ? 0.44 : 0.64;
      const wag = Math.sin(this.age * 9 + this.seed * 5) * 0.35;
      ctx.save();
      ctx.translate(-s * 0.82, 0);
      ctx.rotate(wag);
      ctx.fillStyle = shade(this.color, -0.12);
      ctx.beginPath();
      ctx.moveTo(s * 0.1, 0);
      ctx.quadraticCurveTo(-s * 0.3, -s * 0.5, -s * 0.5, -s * 0.45);
      ctx.quadraticCurveTo(-s * 0.32, 0, -s * 0.5, s * 0.45);
      ctx.quadraticCurveTo(-s * 0.3, s * 0.5, s * 0.1, 0);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, -s * ry * 0.86);
      ctx.quadraticCurveTo(-s * 0.05, -s * (ry + 0.38), s * 0.3, -s * ry * 0.8);
      ctx.fill();
      ctx.fillStyle = vertical(ctx, -s * ry, s * ry, shade(this.color, 0.08), this.color, shade(this.color, 0.6));
      ellipse(ctx, 0, 0, s, s * ry);
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (long) {
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillRect(-s * 0.38, -s, s * 0.17, s * 2);
        ctx.fillRect(s * 0.02, -s, s * 0.15, s * 2);
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = s * 0.035;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(-s * 0.55 + (i % 3) * s * 0.24, -s * 0.14 + Math.floor(i / 3) * s * 0.24, s * 0.12, -0.45 * Math.PI, 0.45 * Math.PI);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.fillStyle = shade(this.color, 0.2);
      ellipse(ctx, -s * 0.05, s * 0.14, s * 0.24, s * 0.13, 0.5 + Math.sin(this.age * 7) * 0.3);
      ctx.fill();
      sideFace(ctx, s * 0.45, -s * 0.12, s * 0.85, fo);
      this.lips(ctx, s * 0.82, s * 0.12, s, sing);
    }
    ctx.restore();
  }

  private lips(ctx: Ctx, x: number, y: number, s: number, sing: number) {
    ctx.fillStyle = '#3A2B48';
    if (sing > 0.1) {
      ellipse(ctx, x, y, s * 0.07, s * 0.05 + sing * s * 0.08);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#3A2B48';
      ctx.lineWidth = s * 0.05;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x - s * 0.06, y - s * 0.04, s * 0.07, 0.1 * Math.PI, 0.7 * Math.PI);
      ctx.stroke();
    }
  }
}

interface Kelp {
  x: number;
  h: number;
  ph: number;
  c: string;
  wdt: number;
}

export class Ocean extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private kelp: Kelp[] = [];
  private frontKelp: Kelp[] = [];
  private floorY = 0;
  private bubbleTimer = 0;
  private bubbles: Bubble[] = [];
  private shoal: { x: number; y: number; ph: number }[] = [];
  private chest = { x: 0, y: 0, s: 0, open: 0, lid: 0 };

  constructor() {
    super();
    this.maxEntities = 26;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    this.floorY = env.floor - env.u * 0.045;
    const r = seeded(11);
    const n = Math.max(6, Math.round((w / env.u) * 8));
    this.kelp = Array.from({ length: n }, (_, i) => ({
      x: w * (0.02 + (i / n) * 0.96 + r() * 0.05),
      h: env.vis * (0.24 + r() * 0.34),
      ph: r() * TAU,
      c: ['#3FAE8A', '#4CBB8F', '#2F9C86'][Math.floor(r() * 3)],
      wdt: env.u * (0.014 + r() * 0.01),
    }));
    this.frontKelp = [
      { x: w * 0.01, h: env.vis * 0.52, ph: 1, c: '#1F8A72', wdt: env.u * 0.028 },
      { x: w * 0.055, h: env.vis * 0.34, ph: 2.4, c: '#2A9A7C', wdt: env.u * 0.024 },
      { x: w * 0.985, h: env.vis * 0.4, ph: 2, c: '#1F8A72', wdt: env.u * 0.028 },
    ];
    this.shoal = Array.from({ length: 16 }, () => ({ x: r() * 2 - 1, y: r() * 2 - 1, ph: r() * TAU }));
    this.chest = { ...this.chest, x: w * 0.3, y: this.floorY + env.u * 0.012, s: env.u * 0.055 };
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const { w, h } = this;
    const u = env.u;
    const f = this.floorY;
    this.bg = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, env.floor, '#B8F3EC', '#63CFDD', '#36A2CF', '#2A79B8');
      x.fillRect(0, 0, w, h);
      // reefs, fading into the blue
      ridge(x, w, h, (px) => f - env.vis * 0.24 + Math.sin((px / u) * 5 + 1) * u * 0.05 + Math.sin((px / u) * 13) * u * 0.018, 'rgba(60,140,190,0.45)');
      ridge(x, w, h, (px) => f - env.vis * 0.12 + Math.sin((px / u) * 6 + 3) * u * 0.045 + Math.sin((px / u) * 17) * u * 0.014, 'rgba(38,104,162,0.6)');
      // sand
      ridge(x, w, h, (px) => f + Math.sin((px / u) * 7) * u * 0.014, vertical(x, f - u * 0.03, h, '#FBE8BE', '#EBCF97', '#D6B27A'));
      x.strokeStyle = 'rgba(200,160,105,0.35)';
      x.lineWidth = u * 0.004;
      const r = seeded(5);
      for (let i = 0; i < 16; i++) {
        const px = r() * w;
        const py = f + u * (0.03 + r() * 0.12);
        x.beginPath();
        x.moveTo(px, py);
        x.quadraticCurveTo(px + u * 0.03, py - u * 0.008, px + u * 0.06, py);
        x.stroke();
      }
      for (let i = 0; i < 22; i++) {
        x.fillStyle = ['rgba(200,160,110,0.6)', 'rgba(255,245,230,0.9)', 'rgba(255,170,160,0.8)'][Math.floor(r() * 3)];
        ellipse(x, r() * w, f + u * (0.02 + r() * 0.1), u * (0.004 + r() * 0.008), u * 0.005);
        x.fill();
      }

      // coral garden
      const branch = (bx: number, by: number, a: number, len: number, depth: number, color: string) => {
        const ex = bx + Math.cos(a) * len;
        const ey = by + Math.sin(a) * len;
        x.beginPath();
        x.moveTo(bx, by);
        x.lineTo(ex, ey);
        x.stroke();
        if (depth > 0) {
          branch(ex, ey, a - 0.45, len * 0.72, depth - 1, color);
          branch(ex, ey, a + 0.45, len * 0.72, depth - 1, color);
        } else {
          x.fillStyle = shade(color, 0.4);
          circle(x, ex, ey, x.lineWidth * 0.75);
          x.fill();
        }
      };
      const coral = (cx: number, color: string, sc: number) => {
        x.strokeStyle = color;
        x.lineCap = 'round';
        x.lineWidth = u * 0.017 * sc;
        branch(cx, f + u * 0.02, -Math.PI / 2, u * 0.058 * sc, 2, color);
      };
      const tubes = (cx: number, color: string, sc: number) => {
        for (const [dx, th] of [[-0.03, 0.08], [0, 0.12], [0.03, 0.095]]) {
          const tw = u * 0.024 * sc;
          const tx = cx + dx * u * sc;
          const ty = f + u * 0.02 - th * u * sc;
          x.fillStyle = vertical(x, ty, f + u * 0.02, shade(color, 0.2), shade(color, -0.12));
          x.beginPath();
          x.roundRect(tx - tw / 2, ty, tw, th * u * sc, tw * 0.4);
          x.fill();
          x.fillStyle = shade(color, -0.35);
          ellipse(x, tx, ty + tw * 0.12, tw * 0.36, tw * 0.15);
          x.fill();
        }
      };
      const brain = (cx: number, color: string, sc: number) => {
        const br = u * 0.05 * sc;
        const g = x.createRadialGradient(cx - br * 0.3, f - br * 0.4, br * 0.1, cx, f, br);
        g.addColorStop(0, shade(color, 0.4));
        g.addColorStop(1, color);
        x.fillStyle = g;
        x.beginPath();
        x.arc(cx, f + u * 0.02, br, Math.PI, TAU);
        x.fill();
        x.strokeStyle = shade(color, -0.15);
        x.lineWidth = u * 0.004;
        for (let i = 1; i < 4; i++) {
          x.beginPath();
          for (let k = 0; k <= 12; k++) {
            const a = Math.PI + (k / 12) * Math.PI;
            const rr = br * (i / 4) + Math.sin(k * 2.2 + i) * br * 0.06;
            x.lineTo(cx + Math.cos(a) * rr, f + u * 0.02 + Math.sin(a) * rr);
          }
          x.stroke();
        }
      };
      brain(w * 0.13, '#F7A6C4', 1);
      coral(w * 0.19, '#FF7E93', 1.1);
      tubes(w * 0.44, '#B08CF0', 1);
      coral(w * 0.52, '#FFB36B', 0.85);
      brain(w * 0.6, '#FFD27A', 0.8);
      tubes(w * 0.7, '#FF9F7A', 0.8);
      // the octopus's rock
      const hx = this.hero(env).x;
      x.fillStyle = vertical(x, f - u * 0.06, f + u * 0.03, '#6F8DB8', '#4C6A98');
      x.beginPath();
      x.moveTo(hx - u * 0.13, f + u * 0.03);
      x.bezierCurveTo(hx - u * 0.12, f - u * 0.06, hx - u * 0.05, f - u * 0.05, hx, f - u * 0.055);
      x.bezierCurveTo(hx + u * 0.08, f - u * 0.06, hx + u * 0.13, f - u * 0.01, hx + u * 0.15, f + u * 0.03);
      x.fill();
    });
  }

  hero(env: Env) {
    const x = Math.min(env.w * 0.85, env.w - env.u * 0.12);
    const y = this.floorY - env.u * 0.12;
    return { x, y, r: env.u * 0.1, mx: x, my: y - env.u * 0.03 };
  }

  protected thing(x: number, y: number): Touched | null {
    const c = this.chest;
    if (Math.abs(x - c.x) < Math.max(30, c.s * 1.2) && y > c.y - c.s * 1.5 && y < c.y + c.s * 0.7) {
      c.open = 4;
      return { kind: 'thing', call: 'bubbles', tune: [0, 2, 4, 5, 7, 9, 10] };
    }
    return null;
  }

  magic(env: Env) {
    const s = Math.min(env.u * 0.36, env.w * 0.5);
    const y = env.top + env.vis * 0.34;
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.parade.push(
      new Crossing(11, s * 2.4, dir, (ctx, e, x, age) => {
        ctx.save();
        ctx.translate(x - dir * s, y + Math.sin(age * 0.9) * env.vis * 0.05);
        ctx.scale(dir, 1);
        ctx.rotate(Math.cos(age * 0.9) * 0.05);
        whale(ctx, s, { t: age, mouth: Math.max(0, Math.sin(age * 2.2)) * 0.9, blink: blink(e.t, 0.2) });
        ctx.restore();
        if (Math.random() < 0.3) this.bubbles.push(new Bubble(x - dir * s * 0.2 + rand(-20, 20), y - s * 0.2, e.u * rand(0.006, 0.018)));
      }),
    );
  }

  private drawKelp(ctx: Ctx, k: Kelp, env: Env) {
    const n = 9;
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const x = k.x + Math.sin(env.t * 1.1 + k.ph + f * 2.5) * k.h * 0.1 * f + Math.sin(env.t * 8 + f * 4) * env.wobble * k.h * 0.06 * f;
      pts.push([x, this.floorY + env.u * 0.03 - f * k.h, k.wdt * (1 - f * 0.8)]);
    }
    ctx.fillStyle = k.c;
    ctx.beginPath();
    ctx.moveTo(pts[0][0] - pts[0][2], pts[0][1]);
    for (const p of pts) ctx.lineTo(p[0] - p[2], p[1]);
    for (let i = n; i >= 0; i--) ctx.lineTo(pts[i][0] + pts[i][2], pts[i][1]);
    // leaves, alternating
    for (let i = 1; i < n; i++) {
      const [x, y] = pts[i];
      const side = i % 2 ? 1 : -1;
      const len = k.wdt * 3 * (1 - i / (n + 3));
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + side * len * 0.6, y - len * 0.7, x + side * len, y - len * 0.45);
      ctx.quadraticCurveTo(x + side * len * 0.6, y + len * 0.05, x, y);
    }
    ctx.fill();
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    // sunlight on the surface, and shafts of it coming down
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${0.34 * (1 - env.sleep * 0.7)})`;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= env.w + 24; x += 24) ctx.lineTo(x, env.vis * (0.035 + k * 0.03) + Math.sin(x / (env.u * 0.09) + env.t * (0.8 - k * 1.5)) * env.u * 0.011);
      ctx.lineTo(env.w + 24, 0);
      ctx.fill();
    }
    const deep = env.floor * 0.95;
    ctx.fillStyle = vertical(ctx, 0, deep, `rgba(255,255,230,${0.3 * (1 - env.sleep * 0.7)})`, 'rgba(255,255,230,0)');
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const cx = env.w * (0.06 + i * 0.22) + Math.sin(env.t * 0.15 + i * 2) * env.w * 0.05;
      const wd = env.u * (0.05 + 0.03 * Math.sin(env.t * 0.3 + i));
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx + wd, 0);
      ctx.lineTo(cx + wd * 2.2 + env.u * 0.12, deep);
      ctx.lineTo(cx + env.u * 0.08, deep);
    }
    ctx.fill();
    ctx.restore();

    // a far-off shoal, turning together
    const sx = env.w * (0.5 + 0.62 * Math.sin(env.t * 0.09));
    const dir = Math.cos(env.t * 0.09) > 0 ? 1 : -1;
    const sy = env.top + env.vis * (0.3 + 0.08 * Math.sin(env.t * 0.21));
    ctx.fillStyle = 'rgba(30,95,150,0.42)';
    ctx.beginPath();
    for (const f of this.shoal) {
      const x = sx + f.x * env.u * 0.14 + Math.sin(env.t * 0.9 + f.ph) * env.u * 0.012;
      const y = sy + f.y * env.u * 0.055 + Math.sin(env.t * 1.3 + f.ph) * env.u * 0.01;
      const s = env.u * 0.011;
      ctx.moveTo(x + s, y);
      ctx.ellipse(x, y, s, s * 0.45, 0, 0, TAU);
      ctx.moveTo(x - dir * s * 0.8, y);
      ctx.lineTo(x - dir * s * 1.7, y - s * 0.5);
      ctx.lineTo(x - dir * s * 1.7, y + s * 0.5);
    }
    ctx.fill();

    for (const k of this.kelp) this.drawKelp(ctx, k, env);

    this.bubbleTimer -= env.dt;
    if (this.bubbleTimer <= 0) {
      this.bubbleTimer = rand(0.4, 1.2) / (1 + env.energy * 2);
      const k = this.kelp[Math.floor(Math.random() * this.kelp.length)];
      if (k) this.bubbles.push(new Bubble(k.x, this.floorY, env.u * rand(0.006, 0.014)));
    }
    this.drawChest(ctx, env);
    for (const b of this.bubbles) {
      b.update(env.dt);
      b.draw(ctx);
    }
    this.bubbles = this.bubbles.filter((b) => !b.dead);

    const hp = this.hero(env);
    ctx.save();
    ctx.translate(hp.x, hp.y + Math.sin(env.t * 1.2) * env.u * 0.006);
    const boing = 1 + env.beat * 0.025 + env.hero * 0.06;
    octopus(ctx, env.u * 0.095 * boing, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.6), sleep: env.sleep }, env.energy);
    ctx.restore();
    drawZzz(ctx, hp.x - env.u * 0.02, hp.y - env.u * 0.11, env.u * 0.03, env.t, env.sleep);
  }

  private drawChest(ctx: Ctx, env: Env) {
    const c = this.chest;
    c.open = Math.max(0, c.open - env.dt);
    c.lid += ((c.open > 0 ? 1 : 0) - c.lid) * Math.min(1, env.dt * 7);
    const s = c.s;
    if (c.open > 1 && Math.random() < 0.35) this.bubbles.push(new Bubble(c.x + rand(-0.5, 0.5) * s, c.y - s * 0.7, env.u * rand(0.006, 0.015)));
    ctx.save();
    ctx.translate(c.x, c.y);
    if (c.lid > 0.02) glow(ctx, 0, -s * 0.6, s * 2, '#FFE07A', 0.7 * c.lid);
    // lid, hinged at the back
    ctx.save();
    ctx.translate(-s * 0.8, -s * 0.52);
    ctx.rotate(-c.lid * 1.1);
    ctx.fillStyle = '#A8683F';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0, -s * 0.52, s * 0.4, -s * 0.52);
    ctx.lineTo(s * 1.2, -s * 0.52);
    ctx.quadraticCurveTo(s * 1.6, -s * 0.52, s * 1.6, 0);
    ctx.fill();
    ctx.fillStyle = '#FFD15C';
    ctx.fillRect(0, -s * 0.09, s * 1.6, s * 0.09);
    ctx.restore();
    if (c.lid > 0.05) {
      for (const [x, y, i] of [[-0.45, -0.56, 1], [-0.1, -0.64, 0], [0.26, -0.58, 3], [0.52, -0.54, 4], [0.05, -0.52, 1]]) {
        ctx.fillStyle = i === 1 ? '#FFD15C' : NOTE_COLORS[i];
        circle(ctx, x * s, y * s * (0.7 + 0.3 * easeOutBack(c.lid)), s * 0.16);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#8F5533';
    ctx.beginPath();
    ctx.roundRect(-s * 0.8, -s * 0.52, s * 1.6, s * 0.85, s * 0.08);
    ctx.fill();
    ctx.fillStyle = '#FFD15C';
    ctx.fillRect(-s * 0.8, -s * 0.52, s * 1.6, s * 0.09);
    ctx.fillRect(-s * 0.56, -s * 0.52, s * 0.11, s * 0.85);
    ctx.fillRect(s * 0.45, -s * 0.52, s * 0.11, s * 0.85);
    ctx.beginPath();
    ctx.roundRect(-s * 0.13, -s * 0.5, s * 0.26, s * 0.3, s * 0.05);
    ctx.fill();
    ctx.restore();
  }

  drawFront(ctx: Ctx, env: Env) {
    for (const k of this.frontKelp) this.drawKelp(ctx, k, env);
    this.dim(ctx, env, '20,30,90', 0.38);
  }

  spawn(e: NoteEvent, env: Env) {
    const top = env.top + env.u * 0.07;
    const bottom = this.floorY - env.u * 0.06;
    const x = e.pos ? e.pos.x : this.px(e.x);
    const y = e.pos ? clamp(e.pos.y, top, bottom) : bottom - e.x * (bottom - top) * 0.92 + rand(-1, 1) * env.u * 0.03;
    const kinds: Kind[] = ['round', 'long', Math.random() < 0.4 ? 'turtle' : 'puffer', 'jelly', 'star'];
    const kind = kinds[e.colorIndex];
    const s = env.u * (kind === 'star' ? 0.05 : kind === 'jelly' ? 0.055 : 0.06) * (0.85 + e.velocity * 0.35) * (e.scale ?? 1);
    this.add(new SeaFriend(kind, x, y, s, e, this.floorY + env.u * 0.01));
    for (let i = 0; i < 4; i++) this.bubbles.push(new Bubble(x + rand(-1, 1) * s, y, env.u * rand(0.006, 0.012)));
    return { x, y };
  }

  ambient(what: string, env: Env) {
    if (what !== 'whale') return;
    const h = this.hero(env);
    for (let i = 0; i < 6; i++) this.bubbles.push(new Bubble(h.x + rand(-20, 20), h.y - env.u * 0.08, env.u * rand(0.008, 0.016)));
  }
}
