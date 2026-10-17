import type { NoteEvent } from '../../core/types';
import { circle, ellipse, face, sideFace, star, type Ctx } from '../draw';
import { WorldScene, drawZzz, type Entity, type Env } from '../scene';
import { TAU, blink, clamp, easeOutElastic, rand, seeded, shade } from '../util';
import { octopus } from '../critters';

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

type Kind = 'round' | 'long' | 'puffer' | 'jelly' | 'star';

class SeaFriend implements Entity {
  dead = false;
  private age = 0;
  private retiring = -1;
  private seed = Math.random();
  private x: number;
  private y: number;
  private s: number;
  private color: string;
  private ci: number;
  private kind: Kind;
  private dir: number;
  private speed: number;
  private floorY: number;
  private rot = 0;

  constructor(kind: Kind, x: number, y: number, s: number, color: string, ci: number, floorY: number) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.s = s;
    this.color = color;
    this.ci = ci;
    this.floorY = floorY;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.speed = s * rand(0.9, 1.6);
  }

  retire() {
    if (this.retiring < 0) this.retiring = 0;
  }

  update(dt: number, env: Env) {
    this.age += dt;
    const sleepy = 1 - env.sleep * 0.6;
    if (this.retiring >= 0) {
      this.retiring += dt;
      if (this.retiring > 1) this.dead = true;
    }
    if (this.kind === 'round' || this.kind === 'long' || this.kind === 'puffer') {
      if (this.age > 0.5) this.x += this.dir * this.speed * dt * sleepy * (1 + env.energy * 0.4);
      this.y += Math.sin(this.age * 1.3 + this.seed * 9) * this.s * 0.25 * dt;
      if (this.x < -this.s * 3 || this.x > env.w + this.s * 3) this.dead = true;
    } else if (this.kind === 'jelly') {
      const pulse = Math.max(0, Math.sin(this.age * 2.6));
      this.y -= (this.s * 0.3 + pulse * this.s * 0.9) * dt * sleepy;
      this.x += Math.sin(this.age * 0.7 + this.seed * 5) * this.s * 0.2 * dt;
      if (this.y < -this.s * 3) this.dead = true;
    } else {
      // starfish sink and settle on the sand
      if (this.y < this.floorY) {
        this.y = Math.min(this.floorY, this.y + this.s * 1.4 * dt);
        this.rot += dt * 0.8;
      }
      if (this.age > 24) this.retire();
    }
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutElastic(this.age / 0.8) * (this.retiring >= 0 ? 1 - clamp(this.retiring) : 1);
    if (pop <= 0.01) return;
    const sing = env.sing[this.ci];
    const fo = { blink: blink(env.t, this.seed), mouth: sing, sleep: env.sleep };
    const s = this.s;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(pop, pop);

    if (this.kind === 'jelly') {
      const pulse = Math.max(0, Math.sin(this.age * 2.6));
      // tentacles
      ctx.strokeStyle = shade(this.color, 0.35);
      ctx.lineWidth = s * 0.08;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const tx = -s * 0.5 + i * s * 0.25;
        ctx.beginPath();
        ctx.moveTo(tx, s * 0.1);
        for (let k = 1; k <= 4; k++) {
          ctx.lineTo(tx + Math.sin(this.age * 3 + i + k) * s * 0.12, s * 0.1 + k * s * 0.28);
        }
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
      face(ctx, 0, -s * 0.18, s * 0.5, fo);
    } else if (this.kind === 'star') {
      ctx.rotate(Math.sin(this.rot) * 0.4);
      ctx.fillStyle = shade(this.color, -0.1);
      star(ctx, 0, s * 0.05, s, 0.5);
      ctx.fill();
      ctx.fillStyle = this.color;
      star(ctx, 0, 0, s * 0.95, 0.5);
      ctx.fill();
      ctx.fillStyle = shade(this.color, 0.4);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * TAU;
        circle(ctx, Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55, s * 0.06);
        ctx.fill();
      }
      face(ctx, 0, s * 0.05, s * 0.42, fo);
    } else if (this.kind === 'puffer') {
      ctx.scale(this.dir, 1);
      const inflate = 1 + sing * 0.3 + env.beat * 0.04;
      ctx.scale(inflate, inflate);
      ctx.fillStyle = shade(this.color, -0.15);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(s * 0.62, -s * 0.08);
        ctx.lineTo(s * 0.86, 0);
        ctx.lineTo(s * 0.62, s * 0.08);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, 0);
      ctx.lineTo(-s * 0.95, -s * 0.25 + Math.sin(this.age * 8) * s * 0.08);
      ctx.lineTo(-s * 0.95, s * 0.25 + Math.sin(this.age * 8) * s * 0.08);
      ctx.fill();
      const g = ctx.createLinearGradient(0, -s * 0.7, 0, s * 0.7);
      g.addColorStop(0, this.color);
      g.addColorStop(1, shade(this.color, 0.5));
      ctx.fillStyle = g;
      circle(ctx, 0, 0, s * 0.68);
      ctx.fill();
      sideFace(ctx, s * 0.25, -s * 0.12, s * 0.75, fo);
      this.mouth(ctx, s * 0.6, s * 0.12, s, sing);
    } else {
      ctx.scale(this.dir, 1);
      const long = this.kind === 'long';
      const ry = long ? 0.42 : 0.62;
      const wag = Math.sin(this.age * 9 + this.seed * 5) * 0.35;
      // tail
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
      // dorsal fin
      ctx.fillStyle = shade(this.color, -0.12);
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, -s * ry * 0.9);
      ctx.quadraticCurveTo(-s * 0.05, -s * (ry + 0.35), s * 0.25, -s * ry * 0.85);
      ctx.fill();
      const g = ctx.createLinearGradient(0, -s * ry, 0, s * ry);
      g.addColorStop(0, this.color);
      g.addColorStop(1, shade(this.color, 0.55));
      ctx.fillStyle = g;
      ellipse(ctx, 0, 0, s, s * ry);
      ctx.fill();
      if (long) {
        ctx.save();
        ellipse(ctx, 0, 0, s, s * ry);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(-s * 0.35, -s, s * 0.14, s * 2);
        ctx.fillRect(0, -s, s * 0.12, s * 2);
        ctx.restore();
      }
      // side fin
      ctx.fillStyle = shade(this.color, 0.2);
      ellipse(ctx, -s * 0.05, s * 0.12, s * 0.22, s * 0.12, 0.5 + Math.sin(this.age * 7) * 0.3);
      ctx.fill();
      sideFace(ctx, s * 0.45, -s * 0.12, s * 0.8, fo);
      this.mouth(ctx, s * 0.82, s * 0.12, s, sing);
    }
    ctx.restore();
  }

  private mouth(ctx: Ctx, x: number, y: number, s: number, sing: number) {
    ctx.fillStyle = '#3A2B48';
    if (sing > 0.1) {
      ellipse(ctx, x, y, s * 0.06, s * 0.05 + sing * s * 0.06);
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

export class Ocean extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private kelp: { x: number; h: number; ph: number; c: string; wdt: number }[] = [];
  private frontKelp: { x: number; h: number; ph: number; c: string; wdt: number }[] = [];
  private floorY = 0;
  private bubbleTimer = 0;
  private ambientBubbles: Bubble[] = [];

  constructor() {
    super();
    this.maxEntities = 30;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    this.floorY = env.floor - env.u * 0.05;
    const r = seeded(11);
    this.kelp = [];
    for (let i = 0; i < 9; i++) {
      this.kelp.push({ x: w * (0.03 + i * 0.12 + r() * 0.05), h: env.u * (0.22 + r() * 0.22), ph: r() * TAU, c: r() < 0.5 ? '#3FAE8A' : '#4CBB8F', wdt: env.u * 0.022 });
    }
    this.frontKelp = [
      { x: w * 0.02, h: env.u * 0.3, ph: 1, c: '#2E9B78', wdt: env.u * 0.03 },
      { x: w * 0.97, h: env.u * 0.24, ph: 2, c: '#2E9B78', wdt: env.u * 0.03 },
    ];
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const dpr = env.dpr;
    const c = document.createElement('canvas');
    c.width = Math.ceil(this.w * dpr);
    c.height = Math.ceil(this.h * dpr);
    const x = c.getContext('2d')!;
    x.scale(dpr, dpr);
    const w = this.w;
    const h = this.h;
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8EE0E6');
    g.addColorStop(0.35, '#4DB5D2');
    g.addColorStop(0.75, '#2C7DB8');
    g.addColorStop(1, '#215E9A');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    // distant rocks
    x.fillStyle = 'rgba(35,95,150,0.55)';
    x.beginPath();
    x.moveTo(0, h);
    for (let px = 0; px <= w + 20; px += 20) x.lineTo(px, this.floorY - env.u * 0.12 + Math.sin(px * 0.006 + 1) * env.u * 0.06 + Math.sin(px * 0.017) * env.u * 0.02);
    x.lineTo(w, h);
    x.fill();
    // sand
    const sg = x.createLinearGradient(0, this.floorY - env.u * 0.05, 0, h);
    sg.addColorStop(0, '#F4DDAE');
    sg.addColorStop(1, '#E2C38C');
    x.fillStyle = sg;
    x.beginPath();
    x.moveTo(0, h);
    for (let px = 0; px <= w + 20; px += 16) x.lineTo(px, this.floorY + Math.sin(px * 0.008) * env.u * 0.02);
    x.lineTo(w, h);
    x.fill();
    // shells & pebbles
    const r = seeded(5);
    for (let i = 0; i < 14; i++) {
      const px = r() * w;
      const py = this.floorY + env.u * (0.03 + r() * 0.08);
      x.fillStyle = r() < 0.5 ? 'rgba(200,160,110,0.6)' : 'rgba(255,240,220,0.8)';
      x.beginPath();
      x.ellipse(px, py, env.u * (0.006 + r() * 0.01), env.u * 0.006, 0, 0, TAU);
      x.fill();
    }
    // coral
    const coral = (cx: number, color: string, sc: number) => {
      x.strokeStyle = color;
      x.lineCap = 'round';
      x.lineWidth = env.u * 0.018 * sc;
      const base = this.floorY + env.u * 0.02;
      const branch = (bx: number, by: number, a: number, len: number, depth: number) => {
        const ex = bx + Math.cos(a) * len;
        const ey = by + Math.sin(a) * len;
        x.beginPath();
        x.moveTo(bx, by);
        x.lineTo(ex, ey);
        x.stroke();
        if (depth > 0) {
          branch(ex, ey, a - 0.45, len * 0.7, depth - 1);
          branch(ex, ey, a + 0.45, len * 0.7, depth - 1);
        } else {
          x.fillStyle = color;
          x.beginPath();
          x.arc(ex, ey, x.lineWidth * 0.8, 0, TAU);
          x.fill();
        }
      };
      branch(cx, base, -Math.PI / 2, env.u * 0.06 * sc, 2);
    };
    coral(w * 0.18, '#FF8FA3', 1);
    coral(w * 0.62, '#FFB36B', 0.8);
    coral(w * 0.42, '#FF8FA3', 0.6);
    this.bg = c;
  }

  heroPoint(env: Env) {
    return { x: env.w * 0.86, y: this.floorY - env.u * 0.12 };
  }

  private drawKelp(ctx: Ctx, k: { x: number; h: number; ph: number; c: string; wdt: number }, env: Env) {
    const n = 10;
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const y = this.floorY + env.u * 0.03 - f * k.h;
      const x = k.x + Math.sin(env.t * 1.1 + k.ph + f * 2.5) * k.h * 0.12 * f + Math.sin(env.t * 8 + f * 4) * env.wobble * k.h * 0.06 * f;
      const wd = k.wdt * (1 - f * 0.7);
      left.push([x - wd, y]);
      right.push([x + wd, y]);
    }
    ctx.fillStyle = k.c;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const p of left) ctx.lineTo(p[0], p[1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    // light rays
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const cx = env.w * (0.15 + i * 0.25) + Math.sin(env.t * 0.15 + i * 2) * env.w * 0.04;
      const g = ctx.createLinearGradient(0, 0, 0, env.h * 0.8);
      g.addColorStop(0, `rgba(255,255,255,${0.16 * (1 - env.sleep * 0.7)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - env.w * 0.03, 0);
      ctx.lineTo(cx + env.w * 0.04, 0);
      ctx.lineTo(cx + env.w * 0.12, env.h * 0.8);
      ctx.lineTo(cx - env.w * 0.02, env.h * 0.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    for (const k of this.kelp) this.drawKelp(ctx, k, env);

    // ambient bubbles
    this.bubbleTimer -= env.dt;
    if (this.bubbleTimer <= 0) {
      this.bubbleTimer = rand(0.4, 1.2) / (1 + env.energy * 2);
      const k = this.kelp[Math.floor(Math.random() * this.kelp.length)];
      if (k) this.ambientBubbles.push(new Bubble(k.x, this.floorY, env.u * rand(0.006, 0.014)));
    }
    for (const b of this.ambientBubbles) {
      b.update(env.dt);
      b.draw(ctx);
    }
    this.ambientBubbles = this.ambientBubbles.filter((b) => !b.dead);

    // octopus hero
    const hp = this.heroPoint(env);
    ctx.save();
    ctx.translate(hp.x, hp.y + env.u * 0.05 + Math.sin(env.t * 1.2) * env.u * 0.008);
    octopus(ctx, env.u * 0.085 * (1 + env.beat * 0.025), { t: env.t, mouth: env.hero, blink: blink(env.t, 0.6), sleep: env.sleep }, env.energy);
    ctx.restore();
    drawZzz(ctx, hp.x + env.u * 0.06, hp.y - env.u * 0.06, env.u * 0.03, env.t, env.sleep);
  }

  drawFront(ctx: Ctx, env: Env) {
    for (const k of this.frontKelp) this.drawKelp(ctx, k, env);
    if (env.sleep > 0.01) {
      ctx.fillStyle = `rgba(20,30,90,${env.sleep * 0.35})`;
      ctx.fillRect(0, 0, env.w, env.h);
    }
  }

  spawn(e: NoteEvent, env: Env) {
    const top = env.top + env.u * 0.08;
    const bottom = this.floorY - env.u * 0.08;
    const x = e.pos ? e.pos.x : this.px(e.x);
    const y = e.pos ? clamp(e.pos.y, top, bottom) : bottom - e.x * (bottom - top) + rand(-1, 1) * env.u * 0.03;
    const kinds: Kind[] = ['round', 'long', 'puffer', 'jelly', 'star'];
    const kind = kinds[e.colorIndex];
    const s = env.u * (kind === 'jelly' ? 0.045 : kind === 'star' ? 0.04 : 0.05) * (0.85 + e.velocity * 0.35) * (e.scale ?? 1);
    this.add(new SeaFriend(kind, x, y, s, e.color, e.colorIndex, this.floorY + env.u * 0.02));
    for (let i = 0; i < 4; i++) this.entities.push(new Bubble(x + rand(-1, 1) * s, y, env.u * rand(0.006, 0.012)));
    return { x, y };
  }

  ambient(what: string, env: Env) {
    if (what !== 'whale') return;
    for (let i = 0; i < 6; i++) this.entities.push(new Bubble(env.w * 0.86 + rand(-20, 20), this.floorY - env.u * 0.15, env.u * rand(0.008, 0.016)));
  }
}

