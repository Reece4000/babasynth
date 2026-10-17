import type { NoteEvent } from '../../core/types';
import { NOTE_COLORS } from '../../core/worlds';
import { circle, cloud, ellipse, face, roundRect, type Ctx } from '../draw';
import { WorldScene, drawZzz, type Entity, type Env } from '../scene';
import { TAU, blink, clamp, rand, seeded, shade } from '../util';
import { duck, teddy } from '../critters';

const GRAVITY = 2.6; // in units of u per s²

class Block implements Entity {
  dead = false;
  x: number;
  y: number;
  vy = 0;
  vx = 0;
  rot = 0;
  vr = 0;
  target: number;
  size: number;
  color: string;
  ci: number;
  seed = Math.random();
  squash = 0;
  tumbling = false;
  age = 0;
  private landed = false;

  constructor(x: number, y: number, target: number, size: number, color: string, ci: number) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.size = size;
    this.color = color;
    this.ci = ci;
  }

  topple() {
    this.tumbling = true;
    this.vx = rand(-1, 1) * this.size * 6;
    this.vy = -rand(2, 5) * this.size;
    this.vr = rand(-5, 5);
  }

  update(dt: number, env: Env) {
    this.age += dt;
    if (this.tumbling) {
      this.vy += GRAVITY * env.u * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.rot += this.vr * dt;
      if (this.y > env.h + this.size * 2) this.dead = true;
      return;
    }
    if (!this.landed) {
      this.vy += GRAVITY * env.u * dt;
      this.y += this.vy * dt;
      if (this.y >= this.target) {
        this.y = this.target;
        this.vy = 0;
        this.landed = true;
        this.squash = 1;
      }
    }
    this.squash *= Math.exp(-dt * 7);
  }

  draw(ctx: Ctx, env: Env) {
    const s = this.size;
    const sing = env.sing[this.ci];
    const sq = Math.sin(this.squash * Math.PI) * 0.18 * this.squash;
    ctx.save();
    ctx.translate(this.x, this.y + s * 0.5);
    ctx.rotate(this.rot);
    ctx.scale(1 + sq + sing * 0.04, 1 - sq - sing * 0.03 + env.beat * 0.02);
    ctx.translate(0, -s * 0.5);
    ctx.fillStyle = shade(this.color, -0.18);
    roundRect(ctx, -s / 2, -s / 2 + s * 0.06, s, s, s * 0.18);
    ctx.fill();
    ctx.fillStyle = this.color;
    roundRect(ctx, -s / 2, -s / 2, s, s * 0.94, s * 0.18);
    ctx.fill();
    ctx.fillStyle = shade(this.color, 0.28);
    roundRect(ctx, -s * 0.36, -s * 0.38, s * 0.72, s * 0.7, s * 0.12);
    ctx.fill();
    face(ctx, 0, -s * 0.02, s * 0.36, { blink: blink(env.t, this.seed), mouth: sing, sleep: env.sleep });
    ctx.restore();
  }
}

class Ball implements Entity {
  dead = false;
  private x: number;
  private y: number;
  private vx: number;
  private vy = 0;
  private r: number;
  private rot = 0;
  private color: string;
  private floorY: number;
  private age = 0;

  constructor(x: number, y: number, r: number, color: string, floorY: number) {
    this.x = x;
    this.y = y;
    this.r = r;
    this.color = color;
    this.floorY = floorY;
    this.vx = (Math.random() < 0.5 ? -1 : 1) * r * rand(2, 4);
  }

  update(dt: number, env: Env) {
    this.age += dt;
    this.vy += GRAVITY * env.u * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y + this.r > this.floorY) {
      this.y = this.floorY - this.r;
      this.vy = -Math.abs(this.vy) * 0.62;
      if (Math.abs(this.vy) < this.r * 2) this.vy = 0;
      this.vx *= 0.92;
    }
    this.rot += (this.vx / this.r) * dt;
    if (this.x < -this.r * 3 || this.x > env.w + this.r * 3 || this.age > 14) this.dead = true;
  }

  draw(ctx: Ctx) {
    const r = this.r;
    ctx.fillStyle = 'rgba(120,70,40,0.15)';
    const lift = clamp((this.floorY - this.y - r) / (r * 6));
    ellipse(ctx, this.x, this.floorY, r * (0.9 - lift * 0.4), r * 0.18);
    ctx.fill();
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.globalAlpha = clamp(14 - this.age);
    ctx.rotate(this.rot);
    const segs = [this.color, '#FFFFFF', shade(this.color, 0.45), '#FFFFFF', this.color, '#FFFFFF'];
    segs.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (i / segs.length) * TAU, ((i + 1) / segs.length) * TAU);
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = '#FFFFFF';
    circle(ctx, 0, 0, r * 0.18);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    circle(ctx, this.x - r * 0.35, this.y - r * 0.4, r * 0.25);
    ctx.fill();
  }
}

class RubberDuck implements Entity {
  dead = false;
  private x: number;
  private y: number;
  private vy = 0;
  private s: number;
  private floorY: number;
  private age = 0;
  private dir = Math.random() < 0.5 ? -1 : 1;
  private ci: number;
  private seed = Math.random();

  constructor(x: number, y: number, s: number, floorY: number, ci: number) {
    this.x = x;
    this.y = y;
    this.s = s;
    this.floorY = floorY;
    this.ci = ci;
  }

  retire() {
    this.age = Math.max(this.age, 15);
  }

  update(dt: number, env: Env) {
    this.age += dt;
    this.vy += GRAVITY * env.u * dt;
    this.y += this.vy * dt;
    const ground = this.floorY - this.s * 0.9;
    if (this.y > ground) {
      this.y = ground;
      this.vy = -Math.abs(this.vy) * 0.45;
      if (Math.abs(this.vy) < this.s * 2) this.vy = 0;
    }
    if (this.age > 16) this.dead = true;
  }

  draw(ctx: Ctx, env: Env) {
    ctx.save();
    ctx.globalAlpha = clamp(16 - this.age);
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(env.t * 3 + this.seed * 5) * 0.08);
    ctx.scale(this.dir, 1);
    duck(ctx, this.s, { t: env.t, mouth: env.sing[this.ci], blink: blink(env.t, this.seed), sleep: env.sleep });
    ctx.restore();
  }
}

export class Toybox extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private cols = 9;
  private stacks: Block[][] = [];
  private floorLine = 0;
  private restY = 0;
  private toyCount = 0;

  constructor() {
    super();
    this.maxEntities = 60;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    this.floorLine = env.floor - env.u * 0.16;
    this.restY = env.floor - env.u * 0.06;
    this.stacks = Array.from({ length: this.cols }, () => []);
    for (const e of this.entities) e.dead = true;
    this.renderStatic(env);
  }

  private colX(c: number) {
    return this.w * 0.08 + (c + 0.5) * ((this.w * 0.68) / this.cols);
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
    const u = env.u;
    const fl = this.floorLine;

    const wall = x.createLinearGradient(0, 0, 0, fl);
    wall.addColorStop(0, '#FFE9D6');
    wall.addColorStop(1, '#FFD9BF');
    x.fillStyle = wall;
    x.fillRect(0, 0, w, fl);
    // wallpaper: soft polka dots
    x.fillStyle = 'rgba(255,255,255,0.45)';
    const step = u * 0.07;
    for (let yy = step * 0.5; yy < fl; yy += step) {
      for (let xx = (Math.round(yy / step) % 2) * step * 0.5; xx < w; xx += step) {
        x.beginPath();
        x.arc(xx, yy, u * 0.006, 0, TAU);
        x.fill();
      }
    }
    // window
    const wx = w * 0.34;
    const wy = env.top + u * 0.1;
    const ww = Math.min(u * 0.34, w * 0.3);
    const wh = Math.min(u * 0.24, fl - wy - u * 0.07);
    if (wh > u * 0.06) {
      const sky = x.createLinearGradient(0, wy, 0, wy + wh);
      sky.addColorStop(0, '#9ED8F5');
      sky.addColorStop(1, '#DDF3FB');
      x.fillStyle = '#FFFFFF';
      x.beginPath();
      x.roundRect(wx - u * 0.015, wy - u * 0.015, ww + u * 0.03, wh + u * 0.03, u * 0.025);
      x.fill();
      x.fillStyle = sky;
      x.beginPath();
      x.roundRect(wx, wy, ww, wh, u * 0.015);
      x.fill();
      x.save();
      x.beginPath();
      x.roundRect(wx, wy, ww, wh, u * 0.015);
      x.clip();
      cloud(x, wx + ww * 0.3, wy + wh * 0.4, u * 0.05, '#FFFFFF', 'rgba(170,205,230,0.5)');
      cloud(x, wx + ww * 0.78, wy + wh * 0.7, u * 0.035, '#FFFFFF', 'rgba(170,205,230,0.5)');
      x.restore();
      x.fillStyle = '#FFFFFF';
      x.fillRect(wx + ww / 2 - u * 0.006, wy, u * 0.012, wh);
      x.fillRect(wx, wy + wh / 2 - u * 0.006, ww, u * 0.012);
      // curtains
      x.fillStyle = '#FF9FB0';
      for (const side of [-1, 1]) {
        const cx = side < 0 ? wx - u * 0.03 : wx + ww + u * 0.03;
        x.beginPath();
        x.moveTo(cx, wy - u * 0.03);
        x.quadraticCurveTo(cx + side * -u * 0.07, wy + wh * 0.5, cx + side * u * 0.01, wy + wh + u * 0.04);
        x.lineTo(cx + side * u * 0.05, wy + wh + u * 0.04);
        x.lineTo(cx + side * u * 0.05, wy - u * 0.03);
        x.closePath();
        x.fill();
      }
      x.fillStyle = '#E8879A';
      x.fillRect(wx - u * 0.06, wy - u * 0.045, ww + u * 0.12, u * 0.018);
    }
    // a framed rainbow over the teddy
    const fx = w * 0.86;
    const fy = Math.max(env.top + u * 0.14, fl - u * 0.36);
    x.fillStyle = '#FFFFFF';
    x.beginPath();
    x.roundRect(fx - u * 0.07, fy - u * 0.05, u * 0.14, u * 0.1, u * 0.012);
    x.fill();
    x.lineWidth = u * 0.008;
    NOTE_COLORS.forEach((col, i) => {
      x.strokeStyle = col;
      x.beginPath();
      x.arc(fx, fy + u * 0.035, u * (0.055 - i * 0.009), Math.PI, TAU);
      x.stroke();
    });

    // skirting & floor
    x.fillStyle = '#FFFFFF';
    x.fillRect(0, fl - u * 0.015, w, u * 0.02);
    const fg = x.createLinearGradient(0, fl, 0, h);
    fg.addColorStop(0, '#EEC195');
    fg.addColorStop(1, '#DDA674');
    x.fillStyle = fg;
    x.fillRect(0, fl + u * 0.005, w, h - fl);
    x.strokeStyle = 'rgba(160,100,60,0.22)';
    x.lineWidth = 1.5;
    const r = seeded(2);
    for (let yy = fl + u * 0.04; yy < h; yy += u * 0.045) {
      x.beginPath();
      x.moveTo(0, yy);
      x.lineTo(w, yy);
      x.stroke();
      for (let xx = r() * u * 0.2; xx < w; xx += u * (0.2 + r() * 0.15)) {
        x.beginPath();
        x.moveTo(xx, yy - u * 0.045);
        x.lineTo(xx, yy);
        x.stroke();
      }
    }
    // rug
    x.fillStyle = '#BFE4F2';
    x.beginPath();
    x.ellipse(w * 0.42, this.restY, w * 0.36, u * 0.05, 0, 0, TAU);
    x.fill();
    x.strokeStyle = '#94D0E6';
    x.lineWidth = u * 0.008;
    x.beginPath();
    x.ellipse(w * 0.42, this.restY, w * 0.33, u * 0.038, 0, 0, TAU);
    x.stroke();
    this.bg = c;
  }

  heroPoint(env: Env) {
    return { x: env.w * 0.87, y: this.restY - env.u * 0.17 };
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    // bunting
    const u = env.u;
    const y0 = env.top + u * 0.015;
    const n = Math.max(8, Math.round(env.w / (u * 0.07)));
    ctx.strokeStyle = 'rgba(120,80,60,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const fx = (i / n) * env.w;
      const sag = Math.sin((i / n) * Math.PI) * u * 0.04;
      if (i === 0) ctx.moveTo(fx, y0 + sag);
      else ctx.lineTo(fx, y0 + sag);
    }
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const fx = f * env.w;
      const fy = y0 + Math.sin(f * Math.PI) * u * 0.04;
      const ci = i % 5;
      const swing = Math.sin(env.t * 2 + i) * 0.06 + env.sing[ci] * Math.sin(env.t * 14 + i) * 0.2;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(swing);
      ctx.fillStyle = NOTE_COLORS[ci];
      ctx.beginPath();
      ctx.moveTo(-u * 0.022, 0);
      ctx.lineTo(u * 0.022, 0);
      ctx.lineTo(0, u * 0.05 * (1 + env.sing[ci] * 0.15));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // teddy
    const hp = this.heroPoint(env);
    ctx.save();
    ctx.translate(env.w * 0.87, this.restY - u * 0.09 - env.beat * u * 0.004);
    teddy(ctx, u * 0.1, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.4), sleep: env.sleep }, Math.max(env.hero, env.anySing * 0.5) * (0.5 + 0.5 * Math.sin(env.t * 10)));
    ctx.restore();
    drawZzz(ctx, hp.x + u * 0.05, hp.y - u * 0.06, u * 0.03, env.t, env.sleep, '#9C6B4A');
  }

  drawFront(ctx: Ctx, env: Env) {
    if (env.sleep > 0.01) {
      ctx.fillStyle = `rgba(60,40,110,${env.sleep * 0.3})`;
      ctx.fillRect(0, 0, env.w, env.h);
    }
  }

  spawn(e: NoteEvent, env: Env) {
    const u = env.u;
    this.toyCount++;
    if (e.colorIndex === 1) {
      const x = e.pos ? e.pos.x : this.px(e.x) * 0.85;
      const r = u * 0.035 * (e.scale ?? 1);
      this.entities.push(new Ball(x, env.top + u * 0.05, r, e.color, this.restY));
      return { x, y: this.restY - u * 0.15 };
    }
    if (e.colorIndex === 3 && this.toyCount % 2 === 0) {
      const x = e.pos ? e.pos.x : this.px(e.x) * 0.85;
      this.add(new RubberDuck(x, env.top + u * 0.05, u * 0.045 * (e.scale ?? 1), this.restY, e.colorIndex));
      return { x, y: this.restY - u * 0.12 };
    }
    const fromX = e.pos ? (e.pos.x - this.w * 0.08) / (this.w * 0.68) : e.x;
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor(fromX * this.cols)));
    const size = Math.min(u * 0.075, ((this.w * 0.68) / this.cols) * 0.9);
    const stack = this.stacks[col];
    const maxH = Math.max(3, Math.floor((this.restY - env.top - u * 0.2) / size));
    if (stack.length >= Math.min(6, maxH)) {
      for (const b of stack) b.topple();
      this.stacks[col] = [];
    }
    const s2 = this.stacks[col];
    const x = this.colX(col) + rand(-1, 1) * size * 0.06;
    const target = this.restY - (s2.length + 0.5) * size * 0.97;
    const b = new Block(x, env.top - size, target, size, e.color, e.colorIndex);
    s2.push(b);
    this.entities.push(b);
    return { x, y: target };
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    // keep stacks tidy if blocks were dropped elsewhere
    for (let i = 0; i < this.stacks.length; i++) this.stacks[i] = this.stacks[i].filter((b) => !b.dead && !b.tumbling);
  }
}
