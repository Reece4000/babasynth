import type { NoteEvent } from '../../core/types';
import { NOTE_COLORS } from '../../core/worlds';
import { circle, cloud, ellipse, face, paint, roundRect, star, vertical, type Ctx } from '../draw';
import { Creature, Crossing, WorldScene, drawZzz, type Entity, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeOutBack, rand, seeded, shade } from '../util';
import { duck, frog, pig, sheep, teddy } from '../critters';
import { penguin, toyWheel, trainEngine } from '../critters2';

const GRAVITY = 2.6; // in units of u per s²

class Block extends Creature {
  private vy = 0;
  private vx = 0;
  private rot = 0;
  private vr = 0;
  private target: number;
  private color: string;
  private squash = 0;
  private landed = false;
  private mark: number;
  tumbling = false;

  constructor(x: number, y: number, target: number, size: number, note: NoteEvent) {
    super(x, y, size, note);
    this.target = target;
    this.color = note.color;
    this.call = 'pop';
    this.life = Infinity;
    this.mark = Math.floor(this.seed * 4);
  }

  hit(x: number, y: number) {
    const r = Math.max(22, this.s * 0.55);
    return !this.tumbling && Math.abs(x - this.x) < r && Math.abs(y - this.y) < r;
  }

  retire() {
    this.topple();
  }

  topple() {
    if (this.tumbling) return;
    this.tumbling = true;
    this.vx = rand(-1, 1) * this.s * 6;
    this.vy = -rand(2, 5) * this.s;
    this.vr = rand(-5, 5);
  }

  /** The block below went away. */
  settle(target: number) {
    if (target === this.target) return;
    this.target = target;
    this.landed = false;
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    this.squash *= Math.exp(-dt * 7);
    if (this.landed && !this.tumbling) return;
    this.vy += GRAVITY * env.u * dt;
    this.y += this.vy * dt;
    if (this.tumbling) {
      this.x += this.vx * dt;
      this.rot += this.vr * dt;
      if (this.y > env.floor + this.s * 2) this.dead = true;
    } else if (this.y >= this.target) {
      this.y = this.target;
      this.vy = 0;
      this.landed = true;
      this.squash = 1;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const s = this.s;
    const f = this.face(env);
    const sq = Math.sin(this.squash * Math.PI) * 0.18 * this.squash;
    ctx.save();
    ctx.translate(this.x, this.y + s * 0.5);
    ctx.rotate(this.rot);
    ctx.scale(1 + sq + f.mouth * 0.04, 1 - sq - f.mouth * 0.03 + env.beat * 0.02);
    this.jelly(ctx, 0.6);
    ctx.translate(0, -s * 0.5);
    ctx.fillStyle = shade(this.color, -0.2);
    roundRect(ctx, -s / 2, -s / 2 + s * 0.05, s, s * 0.95, s * 0.17);
    ctx.fill();
    ctx.fillStyle = this.color;
    roundRect(ctx, -s / 2, -s / 2, s, s * 0.93, s * 0.17);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    roundRect(ctx, -s * 0.44, -s * 0.46, s * 0.88, s * 0.12, s * 0.06);
    ctx.fill();
    ctx.fillStyle = shade(this.color, 0.55);
    if (this.mark === 0) circle(ctx, 0, 0, s * 0.35);
    else if (this.mark === 1) star(ctx, 0, s * 0.02, s * 0.45, 0.62);
    else if (this.mark === 2) roundRect(ctx, -s * 0.32, -s * 0.32, s * 0.64, s * 0.64, s * 0.12);
    else {
      ctx.beginPath(); // a heart
      ctx.moveTo(0, s * 0.38);
      ctx.bezierCurveTo(-s * 0.62, s * 0.02, -s * 0.36, -s * 0.46, 0, -s * 0.2);
      ctx.bezierCurveTo(s * 0.36, -s * 0.46, s * 0.62, s * 0.02, 0, s * 0.38);
    }
    ctx.fill();
    face(ctx, 0, 0, s * 0.42, f);
    ctx.restore();
  }
}

class Ball extends Creature {
  private vx: number;
  private vy = 0;
  private rot = 0;
  private color: string;
  private floorY: number;

  private maxX: number;

  constructor(x: number, y: number, r: number, note: NoteEvent, floorY: number, maxX: number) {
    super(x, y, r, note);
    this.maxX = maxX;
    this.color = note.color;
    this.floorY = floorY;
    this.vx = (Math.random() < 0.5 ? -1 : 1) * r * rand(1.6, 3.2);
    this.life = 16;
    this.call = 'boing';
  }

  poke() {
    super.poke();
    this.vy = -this.s * 22;
    this.vx = (Math.random() < 0.5 ? -1 : 1) * this.s * 3;
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    const r = this.s;
    this.vy += GRAVITY * env.u * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y + r > this.floorY) {
      this.y = this.floorY - r;
      this.vy = -Math.abs(this.vy) * 0.62;
      if (Math.abs(this.vy) < r * 2) this.vy = env.beat > 0.9 && env.energy > 0.3 ? -r * 9 : 0;
      this.vx *= 0.95;
    }
    if ((this.x < r && this.vx < 0) || (this.x > this.maxX && this.vx > 0)) this.vx *= -1;
    this.rot += (this.vx / r) * dt;
  }

  draw(ctx: Ctx, env: Env) {
    const r = this.s;
    const f = this.face(env);
    const a = this.leaving >= 0 ? 1 - clamp(this.leaving) : 1;
    const lift = clamp((this.floorY - this.y - r) / (r * 8));
    ctx.fillStyle = `rgba(120,70,40,${0.18 * a})`;
    ellipse(ctx, this.x, this.floorY, r * (0.9 - lift * 0.4), r * 0.18);
    ctx.fill();
    ctx.save();
    ctx.translate(this.x, this.y + r);
    ctx.scale(a, a);
    this.jelly(ctx);
    ctx.translate(0, -r);
    ctx.save();
    ctx.rotate(this.rot);
    [this.color, '#FFFFFF', shade(this.color, 0.45), '#FFFFFF', this.color, '#FFFFFF'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (i / 6) * TAU, ((i + 1.03) / 6) * TAU);
      ctx.fill();
    });
    ctx.restore();
    ctx.fillStyle = '#FFF6E6';
    circle(ctx, 0, 0, r * 0.55);
    ctx.fill();
    face(ctx, 0, 0, r * 0.62, f);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ellipse(ctx, -r * 0.45, -r * 0.55, r * 0.22, r * 0.13, -0.7);
    ctx.fill();
    ctx.restore();
  }
}

class RubberDuck extends Creature {
  private vy = 0;
  private floorY: number;
  private dir = Math.random() < 0.5 ? -1 : 1;

  constructor(x: number, y: number, s: number, floorY: number, note: NoteEvent) {
    super(x, y, s, note);
    this.floorY = floorY;
    this.life = 20;
    this.call = 'duck';
  }

  poke() {
    super.poke();
    this.vy = -this.s * 9;
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    this.vy += GRAVITY * env.u * dt;
    this.y += this.vy * dt;
    const ground = this.floorY - this.s * 0.9;
    if (this.y > ground) {
      this.y = ground;
      this.vy = -Math.abs(this.vy) * 0.45;
      if (Math.abs(this.vy) < this.s * 2) this.vy = 0;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const a = this.leaving >= 0 ? 1 - clamp(this.leaving) : 1;
    ctx.save();
    ctx.translate(this.x, this.y + this.s * 0.9);
    ctx.rotate(Math.sin(env.t * 3 + this.seed * 5) * 0.07);
    ctx.scale(this.dir * a, a);
    this.jelly(ctx);
    ctx.translate(0, -this.s * 0.9);
    duck(ctx, this.s, { t: env.t, ...this.face(env) });
    ctx.restore();
  }
}

/** Paper falling from the ceiling. */
class Confetti implements Entity {
  dead = false;
  private age = 0;
  private bits: { x: number; y: number; v: number; ph: number; c: string }[];

  constructor(env: Env) {
    this.bits = Array.from({ length: 54 }, (_, i) => ({ x: rand(0, env.w), y: env.top - rand(0, env.vis * 0.9), v: env.vis * rand(0.2, 0.34), ph: rand(0, TAU), c: NOTE_COLORS[i % 5] }));
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > 9) this.dead = true;
  }

  draw(ctx: Ctx, env: Env) {
    const s = env.u * 0.011;
    for (const b of this.bits) {
      const y = b.y + this.age * b.v;
      if (y < 0 || y > env.floor) continue;
      ctx.save();
      ctx.translate(b.x + Math.sin(this.age * 2 + b.ph) * env.u * 0.025, y);
      ctx.rotate(b.ph + this.age * 2.2);
      ctx.scale(1, Math.cos(this.age * 6 + b.ph));
      ctx.fillStyle = b.c;
      ctx.fillRect(-s, -s * 0.55, s * 2, s * 1.1);
      ctx.restore();
    }
  }
}

export class Toybox extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private cols = 8;
  private stacks: Block[][] = [];
  private floorLine = 0;
  private restY = 0;
  private toys = 0;
  private hu = 0;
  private big = 0; // for the toys: they stay a good size on wide, short screens
  private jack = { x: 0, y: 0, s: 0, out: 0, pop: 0 };

  constructor() {
    super();
    this.maxEntities = 44;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    const u = (this.hu = Math.min(env.u, env.vis * 0.95));
    const big = (this.big = Math.max(u, env.u * 0.66));
    this.floorLine = env.floor - u * 0.2;
    this.restY = env.floor - u * 0.06;
    this.cols = Math.max(4, Math.min(10, Math.round((w * 0.62) / (big * 0.115))));
    this.stacks = Array.from({ length: this.cols }, () => []);
    this.entities = [];
    this.jack = { ...this.jack, x: w * 0.09, y: this.floorLine + u * 0.045, s: big * 0.07 };
    this.renderStatic(env);
  }

  private colX(c: number) {
    return this.w * 0.05 + (c + 0.5) * ((this.w * 0.66) / this.cols);
  }

  private renderStatic(env: Env) {
    const { w, h, hu: u, floorLine: fl } = this;
    this.bg = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, fl, '#FFE3CF', '#FFD3BE', '#FFC6B4');
      x.fillRect(0, 0, w, fl);
      // wallpaper stars
      const step = u * 0.105;
      for (let yy = step * 0.5, row = 0; yy < fl; yy += step, row++) {
        for (let xx = (row % 2) * step * 0.5; xx < w + step; xx += step) {
          x.fillStyle = 'rgba(255,255,255,0.4)';
          if ((row + Math.round(xx / step)) % 2) star(x, xx, yy, u * 0.013, 0.5);
          else circle(x, xx, yy, u * 0.006);
          x.fill();
        }
      }

      // window with an evening-gold sky
      const ww = Math.min(this.big * 0.42, w * 0.46);
      const wh = Math.min(ww * 0.74, (fl - env.top) * 0.44);
      const wx = w * 0.46 - ww / 2;
      const wy = env.top + (fl - env.top) * 0.2;
      x.fillStyle = 'rgba(190,110,80,0.18)';
      roundRect(x, wx - u * 0.02, wy - u * 0.006, ww + u * 0.04, wh + u * 0.04, u * 0.025);
      x.fill();
      x.fillStyle = '#FFFFFF';
      roundRect(x, wx - u * 0.018, wy - u * 0.018, ww + u * 0.036, wh + u * 0.036, u * 0.025);
      x.fill();
      x.save();
      roundRect(x, wx, wy, ww, wh, u * 0.014);
      x.clip();
      x.fillStyle = vertical(x, wy, wy + wh, '#8FD0F3', '#D8F0F8', '#FFF0D2');
      x.fillRect(wx, wy, ww, wh);
      cloud(x, wx + ww * 0.3, wy + wh * 0.32, u * 0.055, '#FFFFFF', 'rgba(170,205,230,0.5)');
      cloud(x, wx + ww * 0.8, wy + wh * 0.52, u * 0.04, '#FFFFFF', 'rgba(170,205,230,0.5)');
      x.fillStyle = '#A5D98C';
      ellipse(x, wx + ww * 0.3, wy + wh * 1.12, ww * 0.6, wh * 0.34);
      x.fill();
      x.fillStyle = '#8CCB7C';
      ellipse(x, wx + ww * 0.9, wy + wh * 1.14, ww * 0.5, wh * 0.3);
      x.fill();
      x.restore();
      x.fillStyle = '#FFFFFF';
      x.fillRect(wx + ww / 2 - u * 0.006, wy, u * 0.012, wh);
      x.fillRect(wx, wy + wh / 2 - u * 0.006, ww, u * 0.012);
      for (const side of [-1, 1]) {
        const cx = side < 0 ? wx - u * 0.02 : wx + ww + u * 0.02;
        x.fillStyle = '#FF8FA3';
        x.beginPath();
        x.moveTo(cx + side * u * 0.045, wy - u * 0.035);
        x.lineTo(cx - side * u * 0.075, wy - u * 0.035);
        x.quadraticCurveTo(cx - side * u * 0.07, wy + wh * 0.5, cx + side * u * 0.012, wy + wh * 0.62);
        x.quadraticCurveTo(cx - side * u * 0.02, wy + wh * 0.9, cx - side * u * 0.012, wy + wh + u * 0.05);
        x.lineTo(cx + side * u * 0.045, wy + wh + u * 0.05);
        x.fill();
        x.fillStyle = '#FFD15C';
        x.fillRect(Math.min(cx + side * u * 0.01, cx + side * u * 0.045), wy + wh * 0.6, u * 0.035, u * 0.014);
      }
      x.fillStyle = '#E8798D';
      roundRect(x, wx - u * 0.075, wy - u * 0.05, ww + u * 0.15, u * 0.02, u * 0.01);
      x.fill();

      // light from the window on the floor
      x.fillStyle = '#FFFFFF';
      x.fillRect(0, fl - u * 0.02, w, u * 0.026);
      x.fillStyle = vertical(x, fl, h, '#F2C79B', '#E3AF7E', '#C98F61');
      x.fillRect(0, fl + u * 0.006, w, h - fl);
      const r = seeded(2);
      x.strokeStyle = 'rgba(160,100,60,0.22)';
      x.lineWidth = Math.max(1, u * 0.003);
      for (let yy = fl + u * 0.05, gap = u * 0.05; yy < h; yy += gap, gap *= 1.12) {
        x.beginPath();
        x.moveTo(0, yy);
        x.lineTo(w, yy);
        x.stroke();
        for (let xx = r() * u * 0.2; xx < w; xx += u * (0.22 + r() * 0.16)) {
          x.beginPath();
          x.moveTo(xx, yy - gap);
          x.lineTo(xx, yy);
          x.stroke();
        }
      }
      // rug
      const rx = w * 0.4;
      for (const [k, c] of [[1, '#6FC3E3'], [0.9, '#FFF3DD'], [0.8, '#8FD3EA'], [0.52, '#A9E0F0']] as const) {
        x.fillStyle = c;
        ellipse(x, rx, this.restY, w * 0.42 * k, u * 0.062 * k);
        x.fill();
      }

      // a shelf of books and a globe
      const sx = Math.min(w * 0.86, w - u * 0.13);
      const sy = env.top + (fl - env.top) * 0.36;
      x.fillStyle = '#C98F61';
      roundRect(x, sx - u * 0.1, sy, u * 0.2, u * 0.016, u * 0.005);
      x.fill();
      let bx = sx - u * 0.09;
      for (const [c, bw, bh] of [['#5AA8E8', 0.02, 0.075], ['#FFB547', 0.016, 0.062], ['#5FD3A0', 0.022, 0.082], ['#FF6B6B', 0.017, 0.068]] as const) {
        x.fillStyle = c;
        roundRect(x, bx, sy - bh * u, bw * u, bh * u, u * 0.003);
        x.fill();
        x.fillStyle = 'rgba(255,255,255,0.6)';
        x.fillRect(bx, sy - bh * u * 0.8, bw * u, u * 0.005);
        bx += (bw + 0.002) * u;
      }
      x.fillStyle = '#C98F61';
      x.fillRect(sx + u * 0.048, sy - u * 0.02, u * 0.006, u * 0.02);
      x.fillStyle = '#7CC6F0';
      circle(x, sx + u * 0.051, sy - u * 0.046, u * 0.032);
      x.fill();
      x.fillStyle = '#8CCB7C';
      ellipse(x, sx + u * 0.04, sy - u * 0.054, u * 0.013, u * 0.009, 0.5);
      x.fill();
      ellipse(x, sx + u * 0.062, sy - u * 0.036, u * 0.012, u * 0.01, -0.4);
      x.fill();
    });
  }

  private bear(env: Env) {
    const s = this.big * 0.125;
    return { x: Math.min(env.w * 0.87, env.w - s * 1.15), y: this.restY - s * 0.95, s };
  }

  hero(env: Env) {
    const b = this.bear(env);
    return { x: b.x, y: b.y, r: b.s * 1.15, mx: b.x, my: b.y - b.s * 0.4 };
  }

  protected thing(x: number, y: number): Touched | null {
    const j = this.jack;
    if (Math.abs(x - j.x) < Math.max(26, j.s * 0.8) && y > j.y - j.s * 2 && y < j.y + j.s * 0.2) {
      j.pop = 2.2;
      return { kind: 'thing', call: 'boing', tune: [0, 4, 7, 9] };
    }
    return null;
  }

  magic(env: Env) {
    const s = Math.min(this.hu * 0.14, env.w * 0.2);
    const y = this.restY - s * 0.2;
    const riders = [frog, penguin, pig, sheep];
    this.parade.push(
      new Crossing(12, s * 9.5, 1, (ctx, e, x, age) => {
        ctx.save();
        ctx.translate(x - s, y);
        for (let i = 0; i < 7; i++) {
          const k = (age * 0.8 + i / 7) % 1;
          ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - k)})`;
          circle(ctx, s * 0.56 - k * s * 1.8, -s * (1.05 + k * 1.1) + Math.sin(k * 6 + i) * s * 0.07, s * (0.1 + k * 0.24));
          ctx.fill();
        }
        riders.forEach((draw, i) => {
          const cx = -s * (1.72 + i * 1.5);
          ctx.fillStyle = '#4A3B5C';
          ctx.fillRect(cx + s * 0.5, s * 0.1, s * 0.4, s * 0.07);
          ctx.save();
          ctx.translate(cx, -s * (0.4 + Math.abs(Math.sin(age * 5 + i)) * 0.12));
          draw(ctx, s * 0.48, { t: age, mouth: Math.max(0, Math.sin(age * 5 + i * 1.4)), blink: blink(e.t, i / 4) });
          ctx.restore();
          ctx.fillStyle = [NOTE_COLORS[0], NOTE_COLORS[1], NOTE_COLORS[3], NOTE_COLORS[4]][i];
          roundRect(ctx, cx - s * 0.62, -s * 0.18, s * 1.24, s * 0.38, s * 0.08);
          ctx.fill();
          for (const wx of [-0.34, 0.34]) toyWheel(ctx, cx + wx * s, s * 0.24, s * 0.19, '#FFB547', x);
        });
        trainEngine(ctx, s, age, x, Math.max(0, Math.sin(age * 4)) * 0.9);
        ctx.restore();
      }),
      new Confetti(env),
    );
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    const u = env.u;
    // bunting, each colour jumping for its own notes
    const y0 = env.top + u * 0.01;
    const n = Math.max(8, Math.round(env.w / (u * 0.08)));
    const sag = (f: number) => y0 + Math.sin(f * Math.PI) * u * 0.05;
    ctx.strokeStyle = 'rgba(120,80,60,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) ctx.lineTo((i / n) * env.w, sag(i / n));
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const ci = i % 5;
      ctx.save();
      ctx.translate(f * env.w, sag(f));
      ctx.rotate(Math.sin(env.t * 2 + i) * 0.06 + env.sing[ci] * Math.sin(env.t * 14 + i) * 0.2);
      ctx.fillStyle = NOTE_COLORS[ci];
      ctx.beginPath();
      ctx.moveTo(-u * 0.027, 0);
      ctx.lineTo(u * 0.027, 0);
      ctx.lineTo(0, u * 0.06 * (1 + env.sing[ci] * 0.2));
      ctx.fill();
      ctx.restore();
    }

    this.drawJack(ctx, env);
    const b = this.bear(env);
    ctx.fillStyle = 'rgba(120,70,40,0.18)';
    ellipse(ctx, b.x, this.restY, b.s * 0.9, b.s * 0.14);
    ctx.fill();
    ctx.save();
    ctx.translate(b.x, b.y - env.beat * b.s * 0.04);
    teddy(ctx, b.s, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.4), sleep: env.sleep }, Math.max(env.hero, env.anySing * 0.5) * (0.5 + 0.5 * Math.sin(env.t * 10)));
    ctx.restore();
    drawZzz(ctx, b.x + b.s * 0.4, b.y - b.s * 1.2, u * 0.03, env.t, env.sleep, '#9C6B4A');
  }

  private drawJack(ctx: Ctx, env: Env) {
    const j = this.jack;
    j.pop = Math.max(0, j.pop - env.dt);
    const up = j.pop > 0 ? easeOutBack(clamp((2.2 - j.pop) / 0.3)) * clamp(j.pop / 0.25) : 0;
    const s = j.s;
    ctx.save();
    ctx.translate(j.x, j.y);
    if (up > 0.02) {
      const top = -s * (0.8 + up * 0.75);
      const sway = Math.sin(env.t * 9) * s * 0.09 * up;
      ctx.strokeStyle = '#8E8AA8';
      ctx.lineWidth = s * 0.07;
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) ctx.lineTo(Math.sin(i * 0.9) * s * 0.18 + (sway * i) / 28, -s * 0.7 + ((top + s * 0.7) * i) / 28);
      ctx.stroke();
      ctx.save();
      ctx.translate(sway, top - s * 0.15);
      ctx.fillStyle = '#FFE3C2';
      circle(ctx, 0, 0, s * 0.34);
      ctx.fill();
      for (const [dx, c] of [[-0.3, '#FF6B6B'], [0.3, '#4CB8F5']] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.24);
        ctx.quadraticCurveTo(dx * s * 0.6, -s * 0.78, dx * s * 1.7, -s * 0.42);
        ctx.quadraticCurveTo(dx * s * 1.1, -s * 0.28, dx * s * 0.95, -s * 0.12);
        ctx.fill();
        ctx.fillStyle = '#FFD15C';
        circle(ctx, dx * s * 1.7, -s * 0.4, s * 0.08);
        ctx.fill();
      }
      face(ctx, 0, s * 0.02, s * 0.46, { mouth: 0.8 });
      ctx.restore();
    }
    ctx.fillStyle = '#7A5BD0';
    ctx.save();
    ctx.translate(-s * 0.5, -s * 0.8);
    ctx.rotate(-up * 1.9);
    roundRect(ctx, 0, -s * 0.09, s, s * 0.12, s * 0.04);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = vertical(ctx, -s * 0.8, 0, '#B08CF0', '#8F6AE0');
    roundRect(ctx, -s * 0.5, -s * 0.78, s, s * 0.8, s * 0.07);
    ctx.fill();
    ctx.fillStyle = '#FFD15C';
    star(ctx, 0, -s * 0.38, s * 0.27, 0.5);
    ctx.fill();
    ctx.restore();
  }

  drawFront(ctx: Ctx, env: Env) {
    this.dim(ctx, env, '60,40,110', 0.32);
  }

  spawn(e: NoteEvent, env: Env) {
    const u = env.u;
    this.toys++;
    const span = this.w * 0.66;
    const left = this.w * 0.05;
    const looseX = clamp(e.pos ? e.pos.x : this.px(e.x), u * 0.05, this.bear(env).x - this.bear(env).s * 1.4);
    if (e.colorIndex === 1 && this.toys % 2) {
      const r = u * 0.05 * (e.scale ?? 1);
      this.add(new Ball(looseX, env.top + u * 0.05, r, e, this.restY + u * 0.01, this.bear(env).x - this.bear(env).s - r));
      return { x: looseX, y: this.restY - u * 0.15 };
    }
    if (e.colorIndex === 3 && this.toys % 2) {
      this.add(new RubberDuck(looseX, env.top + u * 0.05, u * 0.058 * (e.scale ?? 1), this.restY + u * 0.012, e));
      return { x: looseX, y: this.restY - u * 0.12 };
    }
    const from = e.pos ? (e.pos.x - left) / span : e.x;
    const col = Math.floor(clamp(from, 0, 0.999) * this.cols);
    const size = Math.min(this.big * 0.105, (span / this.cols) * 0.94);
    const room = Math.max(2, Math.floor((this.restY - env.top - u * 0.1) / size) - 1);
    if (this.stacks[col].length >= Math.min(5, room)) {
      for (const b of this.stacks[col]) b.topple();
      this.stacks[col] = [];
    }
    const stack = this.stacks[col];
    const target = this.restY - (stack.length + 0.5) * size * 0.97;
    const b = new Block(this.colX(col) + rand(-1, 1) * size * 0.05, env.top - size, target, size, e);
    stack.push(b);
    this.add(b);
    return { x: b.x, y: target };
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    for (let i = 0; i < this.stacks.length; i++) {
      this.stacks[i] = this.stacks[i].filter((b) => !b.dead && !b.tumbling);
      this.stacks[i].forEach((b, k) => b.settle(this.restY - (k + 0.5) * b.s * 0.97));
    }
  }
}
