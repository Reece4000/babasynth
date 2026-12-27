import type { NoteEvent } from '../../core/types';
import type { CreatureId } from '../../audio/creatures';
import { circle, cloud, ellipse, face, glow, paint, ridge, vertical, type Ctx } from '../draw';
import { Creature, Crossing, FloatingNote, WorldScene, drawZzz, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeOutBack, rand, seeded, shade } from '../util';
import { chick, cowHead, duck, egg, hen, pig, sheep } from '../critters';
import { tractor } from '../critters2';

type Kind = 'hen' | 'chick' | 'egg' | 'sheep' | 'pig';
const CALL: Record<Kind, CreatureId> = { hen: 'chicken', chick: 'chick', egg: 'pop', sheep: 'sheep', pig: 'pig' };
const FEET: Record<Kind, number> = { hen: 0.97, chick: 0.85, egg: 0.8, sheep: 0.86, pig: 0.8 };

class Animal extends Creature {
  private kind: Kind;
  private dir = Math.random() < 0.5 ? -1 : 1;
  private hop = -1;
  private step = 0;
  private lastBeat = -1;
  onHatch?: () => void;

  constructor(kind: Kind, x: number, y: number, s: number, note: NoteEvent) {
    super(x, y, s, note);
    this.kind = kind;
    this.call = CALL[kind];
    this.leaveTime = 30; // it walks off rather than fading; the edge of the scene ends it
  }

  poke() {
    super.poke();
    if (this.kind === 'egg') this.age = Math.max(this.age, 1.4);
    else this.hop = 0;
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    if (this.kind === 'egg' && this.age > 1.4) {
      this.kind = 'chick';
      this.call = 'chick';
      this.s *= 0.85;
      this.hop = 0;
      this.onHatch?.();
    }
    if (this.hop >= 0) {
      this.hop += dt * 2.6;
      if (this.hop >= 1) this.hop = -1;
    } else if (env.beatCount !== this.lastBeat && env.beat > 0.9 && !this.gone && this.kind !== 'egg') {
      this.lastBeat = env.beatCount;
      if (Math.random() < 0.12 + env.energy * 0.35) this.hop = 0;
      if (Math.random() < 0.08) this.dir *= -1;
    }
    if (this.gone) {
      this.step += dt * 10;
      this.x += this.dir * this.s * 2.6 * dt;
      if (this.x < -this.s * 3 || this.x > env.w + this.s * 3) this.dead = true;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutBack(this.age / 0.45);
    const hopY = this.hop >= 0 ? Math.sin(this.hop * Math.PI) * this.s * 0.7 : 0;
    const f = this.face(env);
    const s = this.s;
    ctx.save();
    ctx.fillStyle = 'rgba(40,80,20,0.2)';
    ellipse(ctx, this.x, this.y + s * FEET[this.kind], s * 0.75 * (1 - hopY / (s * 2)), s * 0.13);
    ctx.fill();
    ctx.translate(this.x, this.y - hopY + s * 0.9);
    ctx.scale(this.dir * pop, pop * (1 + env.beat * 0.03));
    this.jelly(ctx);
    ctx.translate(0, -s * 0.9);
    const pose = { t: env.t, ...f, step: this.gone ? this.step : 0, flap: this.hop >= 0 ? Math.sin(this.hop * 20) : f.mouth * Math.sin(env.t * 20) * 0.5 };
    if (this.kind === 'hen') hen(ctx, s, pose);
    else if (this.kind === 'chick') chick(ctx, s, pose);
    else if (this.kind === 'sheep') sheep(ctx, s, pose);
    else if (this.kind === 'pig') pig(ctx, s, pose);
    else {
      const wob = this.age > 0.4 ? Math.sin(this.age * 18) * 0.12 * clamp((this.age - 0.4) * 2) : 0;
      ctx.translate(0, s * 0.35);
      egg(ctx, s * 0.8, clamp((this.age - 0.6) * 1.5), wob);
    }
    ctx.restore();
  }
}

export class Farm extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  private fenceY = 0;
  private top = 0;
  private bottom = 0;
  private hu = 0;
  private big = 0; // for the hen: stays a good size on wide, short screens
  private barn = { x: 0, y: 0, w: 0, h: 0, open: 0, door: 0 };
  private mill = { x: 0, y: 0, spin: 0, push: 0 };
  private pond = { x: 0, y: 0, dive: 0 };

  constructor() {
    super();
    this.maxEntities = 18;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    const u = (this.hu = Math.min(env.u, env.vis * 0.95));
    this.big = Math.max(u, env.u * 0.66);
    this.bottom = env.floor - u * 0.05;
    this.fenceY = env.floor - u * 0.34;
    this.top = this.fenceY + u * 0.09;
    const r = seeded(21);
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ x: (i / 4) * w + r() * 80, y: env.top + env.vis * (0.06 + r() * 0.18), s: env.u * (0.06 + r() * 0.045), v: 5 + r() * 6 }));
    const bw = Math.min(u * 0.34, w * 0.4);
    this.barn = { ...this.barn, x: w * 0.04, y: this.fenceY + u * 0.02, w: bw, h: bw * 0.6 };
    this.mill = { ...this.mill, x: Math.max(w * 0.52, this.barn.x + bw + u * 0.1), y: this.fenceY - u * 0.27 };
    this.pond = { ...this.pond, x: w * 0.34, y: this.bottom - u * 0.015 };
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const { w, h, fenceY: fy, hu: u } = this;
    const horizon = fy - u * 0.12;
    this.bg = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, horizon, '#7CC6F0', '#B4E1F5', '#FFF1D2');
      x.fillRect(0, 0, w, h);
      ridge(x, w, h, (px) => horizon - u * 0.1 + Math.sin((px / w) * TAU * 0.9 + 2) * u * 0.05, '#C4E3BF');
      ridge(x, w, h, (px) => horizon - u * 0.03 + Math.sin((px / w) * TAU * 1.3 + 4) * u * 0.035, '#B2DA92');

      // a patchwork of fields
      x.save();
      x.beginPath();
      x.rect(0, horizon + u * 0.01, w, fy - horizon + u * 0.05);
      x.clip();
      const cols = ['#F3D77C', '#A9D679', '#E9C765', '#97CB6E'];
      const n = Math.max(4, Math.round(w / (u * 0.26)));
      const mid = w * 0.55;
      for (let i = 0; i < n; i++) {
        const at = (k: number, y: number) => mid + (k - mid) * (y ? 1.6 : 1);
        const a = (i / n) * w;
        const b = ((i + 1) / n) * w;
        x.fillStyle = cols[i % 4];
        x.beginPath();
        x.moveTo(at(a, 0), horizon);
        x.lineTo(at(b, 0), horizon);
        x.lineTo(at(b, 1), fy + u * 0.06);
        x.lineTo(at(a, 1), fy + u * 0.06);
        x.fill();
        x.strokeStyle = shade(cols[i % 4], -0.12);
        x.lineWidth = u * 0.005;
        for (let k = 1; k < 5; k++) {
          const c = a + ((b - a) * k) / 5;
          x.beginPath();
          x.moveTo(at(c, 0), horizon);
          x.lineTo(at(c, 1), fy + u * 0.06);
          x.stroke();
        }
      }
      x.restore();

      // orchard trees at the far right
      for (const [tx, ts] of [[0.72, 0.8], [0.98, 1.1]]) {
        const px = w * tx;
        const s = u * 0.075 * ts;
        x.fillStyle = '#8C6A4F';
        x.fillRect(px - s * 0.12, fy - s * 0.9, s * 0.24, s * 1.1);
        const g = x.createRadialGradient(px - s * 0.3, fy - s * 1.9, s * 0.1, px, fy - s * 1.5, s * 1.1);
        g.addColorStop(0, '#A6DA80');
        g.addColorStop(1, '#6DB25C');
        x.fillStyle = g;
        circle(x, px, fy - s * 1.5, s);
        x.fill();
        x.fillStyle = '#F0604F';
        for (const [ax, ay] of [[-0.45, -1.3], [0.3, -1.7], [0.1, -1.1], [0.5, -1.25], [-0.2, -1.9]]) {
          circle(x, px + ax * s, fy + ay * s, s * 0.1);
          x.fill();
        }
      }

      // the barn, without its doors
      const b = this.barn;
      const by = b.y - b.h;
      const roof = (g: number) => {
        x.beginPath();
        x.moveTo(b.x - b.w * g, by + b.h * 0.04);
        x.lineTo(b.x + b.w * 0.18, by - b.h * (0.42 + g));
        x.lineTo(b.x + b.w * 0.5, by - b.h * (0.62 + g));
        x.lineTo(b.x + b.w * 0.82, by - b.h * (0.42 + g));
        x.lineTo(b.x + b.w * (1 + g), by + b.h * 0.04);
      };
      x.fillStyle = vertical(x, by - b.h * 0.6, b.y, '#F07262', '#D9524A');
      roof(0);
      x.lineTo(b.x + b.w, b.y);
      x.lineTo(b.x, b.y);
      x.fill();
      x.strokeStyle = 'rgba(150,40,40,0.18)';
      x.lineWidth = u * 0.003;
      for (let i = 1; i < 12; i++) {
        x.beginPath();
        x.moveTo(b.x + (b.w * i) / 12, by);
        x.lineTo(b.x + (b.w * i) / 12, b.y);
        x.stroke();
      }
      x.strokeStyle = '#8F3B3F';
      x.lineWidth = u * 0.022;
      x.lineJoin = 'round';
      x.lineCap = 'round';
      roof(0.04);
      x.stroke();
      x.fillStyle = '#5B2E33';
      x.fillRect(b.x + b.w * 0.3, b.y - b.h * 0.72, b.w * 0.4, b.h * 0.72);
      x.fillStyle = '#FFF1C9';
      x.strokeStyle = '#FFF8EE';
      x.lineWidth = u * 0.008;
      circle(x, b.x + b.w * 0.5, by - b.h * 0.18, b.w * 0.075);
      x.fill();
      x.stroke();

      // windmill tower
      const m = this.mill;
      x.fillStyle = vertical(x, m.y, fy, '#FFFDF6', '#EAD9C2');
      x.beginPath();
      x.moveTo(m.x - u * 0.045, fy + u * 0.01);
      x.lineTo(m.x - u * 0.026, m.y);
      x.lineTo(m.x + u * 0.026, m.y);
      x.lineTo(m.x + u * 0.045, fy + u * 0.01);
      x.fill();
      x.fillStyle = '#5AA8E8';
      x.beginPath();
      x.moveTo(m.x - u * 0.034, m.y + u * 0.004);
      x.quadraticCurveTo(m.x, m.y - u * 0.075, m.x + u * 0.034, m.y + u * 0.004);
      x.fill();
      x.fillStyle = '#9A6A4B';
      x.beginPath();
      x.roundRect(m.x - u * 0.013, fy - u * 0.045, u * 0.026, u * 0.055, [u * 0.013, u * 0.013, 0, 0]);
      x.fill();

      // fence
      x.fillStyle = '#FFF6E6';
      const post = u * 0.02;
      for (let px = u * 0.02; px < w; px += u * 0.105) {
        x.beginPath();
        x.roundRect(px, fy - u * 0.045, post, u * 0.1, [post * 0.5, post * 0.5, 0, 0]);
        x.fill();
      }
      x.fillRect(0, fy - u * 0.026, w, u * 0.013);
      x.fillRect(0, fy + u * 0.012, w, u * 0.013);

      // the yard
      ridge(x, w, h, (px) => fy + u * 0.045 + Math.sin(px / (u * 0.13)) * u * 0.005, vertical(x, fy, h, '#A3D873', '#7FC25E', '#5FA54B'));
      const r = seeded(9);
      for (let i = 0; i < 60; i++) {
        const px = r() * w;
        const py = fy + u * 0.07 + r() * (env.floor - fy);
        if (i % 3) {
          x.strokeStyle = 'rgba(70,140,55,0.35)';
          x.lineWidth = u * 0.004;
          x.beginPath();
          x.moveTo(px - u * 0.006, py - u * 0.01);
          x.lineTo(px, py);
          x.lineTo(px + u * 0.007, py - u * 0.012);
          x.stroke();
        } else {
          x.fillStyle = ['#FFFFFF', '#FFE36E', '#FFB3C7'][Math.floor(r() * 3)];
          circle(x, px, py, u * 0.005);
          x.fill();
        }
      }
      // pond
      const p = this.pond;
      x.fillStyle = '#6FAF57';
      ellipse(x, p.x, p.y, u * 0.155, u * 0.042);
      x.fill();
      x.fillStyle = vertical(x, p.y - u * 0.035, p.y + u * 0.035, '#8FD6F0', '#5FB5E0');
      ellipse(x, p.x, p.y + u * 0.003, u * 0.143, u * 0.034);
      x.fill();
      x.strokeStyle = '#5B9A4C';
      x.lineWidth = u * 0.006;
      x.lineCap = 'round';
      for (const dx of [-0.135, -0.12, 0.13]) {
        x.beginPath();
        x.moveTo(p.x + dx * u, p.y + u * 0.01);
        x.lineTo(p.x + (dx + 0.006) * u, p.y - u * 0.075);
        x.stroke();
        x.fillStyle = '#8C5A3C';
        ellipse(x, p.x + (dx + 0.006) * u, p.y - u * 0.075, u * 0.007, u * 0.018);
        x.fill();
      }

      // hay for the hen
      const k = this.perch(env);
      const hs = this.big * 0.1;
      x.fillStyle = vertical(x, k.y, k.y + hs, '#FFDD7A', '#E8B64A');
      x.beginPath();
      x.roundRect(k.x - hs * 1.05, k.y, hs * 2.1, hs, hs * 0.18);
      x.fill();
      x.strokeStyle = 'rgba(190,135,40,0.5)';
      x.lineWidth = u * 0.004;
      for (let i = 0; i < 16; i++) {
        const lx = k.x + (r() * 1.7 - 0.95) * hs;
        const ly = k.y + (0.14 + r() * 0.72) * hs;
        x.beginPath();
        x.moveTo(lx, ly);
        x.lineTo(lx + hs * 0.24, ly + (r() - 0.5) * hs * 0.1);
        x.stroke();
      }
      x.fillStyle = '#D9665C';
      for (const dx of [-0.55, 0.45]) x.fillRect(k.x + dx * hs, k.y, hs * 0.08, hs);
    });
  }

  private perch(env: Env) {
    return { x: Math.min(env.w * 0.87, env.w - this.big * 0.13), y: this.fenceY - this.hu * 0.02 };
  }

  hero(env: Env) {
    const p = this.perch(env);
    const s = this.big * 0.09;
    return { x: p.x, y: p.y - s * 0.7, r: s * 1.25, mx: p.x - s * 0.8, my: p.y - s * 1.1 };
  }

  protected thing(x: number, y: number): Touched | null {
    const u = this.hu;
    const m = this.mill;
    if (Math.hypot(x - m.x, y - m.y) < u * 0.12) {
      m.push = 1;
      return { kind: 'thing', tune: [0, 2, 4, 5, 7] };
    }
    const b = this.barn;
    if (x > b.x && x < b.x + b.w && y > b.y - b.h * 1.5 && y < b.y) {
      b.open = 3;
      return { kind: 'thing', call: 'cow' };
    }
    const p = this.pond;
    if (Math.abs(x - p.x) < u * 0.15 && Math.abs(y - p.y + u * 0.03) < u * 0.07) {
      p.dive = 1.4;
      return { kind: 'thing', call: 'duck' };
    }
    return null;
  }

  magic(env: Env) {
    const s = Math.min(this.hu * 0.13, env.w * 0.2);
    const y = this.top + (this.bottom - this.top) * 0.5;
    const riders = [pig, sheep, hen, chick];
    this.parade.push(
      new Crossing(12, s * 11, 1, (ctx, e, x, age) => {
        ctx.save();
        ctx.translate(x - s, y - s * 0.6);
        const spin = x;
        tractor(ctx, s, age, spin);
        ctx.save();
        ctx.translate(-s * 0.24, -s * 0.72);
        cowHead(ctx, s * 0.27, { t: age, mouth: e.beat, blink: blink(e.t, 0.4) });
        ctx.restore();
        riders.forEach((draw, i) => {
          const cx = -s * (1.95 + i * 1.75);
          ctx.strokeStyle = '#5B4A52';
          ctx.lineWidth = s * 0.07;
          ctx.beginPath();
          ctx.moveTo(cx + s * 0.7, s * 0.24);
          ctx.lineTo(cx + s * 1.1, s * 0.24);
          ctx.stroke();
          ctx.save();
          ctx.translate(cx, -s * (0.34 + Math.abs(Math.sin(age * 5 + i)) * 0.14));
          draw(ctx, s * (i === 3 ? 0.44 : 0.56), { t: age, mouth: Math.max(0, Math.sin(age * 5 + i * 1.4)), blink: blink(e.t, i / 4) });
          ctx.restore();
          ctx.fillStyle = ['#5AA8E8', '#FFC24D', '#5FD3A0', '#FF9FB0'][i];
          ctx.beginPath();
          ctx.roundRect(cx - s * 0.76, -s * 0.08, s * 1.5, s * 0.42, s * 0.08);
          ctx.fill();
          for (const wx of [-0.42, 0.4]) {
            ctx.save();
            ctx.translate(cx + wx * s, s * 0.4);
            ctx.rotate(spin / (s * 0.2));
            ctx.fillStyle = '#4A3B44';
            circle(ctx, 0, 0, s * 0.21);
            ctx.fill();
            ctx.fillStyle = '#FFE3A8';
            circle(ctx, 0, 0, s * 0.1);
            ctx.fill();
            ctx.fillStyle = '#4A3B44';
            ctx.fillRect(-s * 0.02, -s * 0.09, s * 0.04, s * 0.18);
            ctx.restore();
          }
        });
        ctx.restore();
      }),
    );
  }

  drawBack(ctx: Ctx, env: Env) {
    const u = this.hu;
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    for (const c of this.clouds) {
      c.x += c.v * env.dt;
      if (c.x - c.s > env.w) c.x = -c.s * 1.2;
      cloud(ctx, c.x, c.y, c.s, '#FFFFFF', 'rgba(170,205,230,0.5)');
    }
    const sx = env.w * 0.7;
    const sy = env.top + env.vis * 0.16;
    const sr = env.u * 0.05;
    glow(ctx, sx, sy, sr * 3.4, '#FFF0B0', 0.65 * (1 - env.sleep * 0.7));
    ctx.fillStyle = '#FFD964';
    circle(ctx, sx, sy, sr * (1 + env.beat * 0.03));
    ctx.fill();
    face(ctx, sx, sy + sr * 0.05, sr * 0.75, { blink: blink(env.t, 0.7), sleep: env.sleep, mouth: env.anySing * 0.4 });
    // windmill sails
    const m = this.mill;
    m.push *= Math.exp(-env.dt * 0.6);
    m.spin += env.dt * (0.4 + env.energy * 1.8 + m.push * 9) * (1 - env.sleep * 0.6);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.spin);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(TAU / 4);
      ctx.fillStyle = '#C9A27C';
      ctx.fillRect(0, -u * 0.003, u * 0.125, u * 0.006);
      ctx.fillStyle = i % 2 ? '#FFFFFF' : '#FFE9A8';
      ctx.beginPath();
      ctx.roundRect(u * 0.024, 0, u * 0.1, u * 0.032, u * 0.006);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,130,100,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = '#E25A4E';
    circle(ctx, 0, 0, u * 0.013);
    ctx.fill();
    ctx.restore();

    this.drawBarnDoors(ctx, env);

    // a duck on the pond
    const p = this.pond;
    p.dive = Math.max(0, p.dive - env.dt);
    const dive = Math.sin(clamp(p.dive / 1.4) * Math.PI);
    const dx = p.x + Math.sin(env.t * 0.3) * u * 0.06;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = u * 0.003;
    for (let i = 0; i < 2; i++) {
      const k = (env.t * 0.5 + i / 2) % 1;
      ctx.globalAlpha = 1 - k;
      ellipse(ctx, dx, p.y + u * 0.004, u * (0.03 + k * 0.05), u * (0.008 + k * 0.012));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - u * 0.2, p.y - u * 0.3, u * 0.4, u * 0.31);
    ctx.clip();
    ctx.translate(dx, p.y - u * 0.022 + Math.sin(env.t * 2) * u * 0.002);
    ctx.scale(Math.cos(env.t * 0.3) > 0 ? 1 : -1, 1);
    ctx.rotate(dive * 1.7);
    duck(ctx, u * 0.034, { t: env.t, mouth: env.anySing * 0.5, blink: blink(env.t, 0.55), sleep: env.sleep }, '#FFFFFF');
    ctx.restore();

    // the hen
    const k = this.perch(env);
    const hs = this.big * 0.09;
    ctx.save();
    ctx.translate(k.x, k.y + hs * 0.16);
    ctx.scale(-1, 1 + env.beat * 0.03);
    ctx.translate(0, -hs * 0.8);
    hen(ctx, hs, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.2), sleep: env.sleep, flap: env.hero * Math.sin(env.t * 18) * 0.5 }, true);
    ctx.restore();
    drawZzz(ctx, k.x - hs * 0.4, k.y - hs * 1.9, u * 0.03, env.t, env.sleep);
  }

  private drawBarnDoors(ctx: Ctx, env: Env) {
    const b = this.barn;
    b.open = Math.max(0, b.open - env.dt);
    b.door += ((b.open > 0 ? 1 : 0) - b.door) * Math.min(1, env.dt * 7);
    const dw = b.w * 0.2;
    const dh = b.h * 0.72;
    const x0 = b.x + b.w * 0.3;
    const y0 = b.y - dh;
    if (b.door > 0.03) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0 - b.h, dw * 2, dh + b.h);
      ctx.clip();
      ctx.translate(x0 + dw, b.y - dh * 0.4 + dh * 0.7 * (1 - easeOutBack(b.door)));
      cowHead(ctx, dw * 0.72, { t: env.t, mouth: b.open > 2 ? Math.sin((3 - b.open) * Math.PI) : 0, blink: blink(env.t, 0.1) });
      ctx.restore();
    }
    for (const side of [0, 1]) {
      const shut = 1 - b.door * 0.82;
      const wide = dw * shut;
      const x = side ? x0 + dw * 2 - wide : x0;
      ctx.fillStyle = '#C94A40';
      ctx.fillRect(x, y0, wide, dh);
      ctx.strokeStyle = '#FFF8EE';
      ctx.lineWidth = Math.max(1.2, this.hu * 0.006);
      ctx.strokeRect(x, y0, wide, dh);
      ctx.beginPath();
      ctx.moveTo(x, side ? y0 + dh : y0);
      ctx.lineTo(x + wide, side ? y0 : y0 + dh);
      ctx.stroke();
    }
  }

  drawFront(ctx: Ctx, env: Env) {
    this.dim(ctx, env, '60,50,120', 0.32);
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    // nearer the bottom is nearer to you
    this.entities.sort((a, b) => (a instanceof Creature ? a.y + a.s : 1e9) - (b instanceof Creature ? b.y + b.s : 1e9));
  }

  spawn(e: NoteEvent, env: Env) {
    const kinds: Kind[] = ['hen', 'chick', 'egg', 'sheep', 'pig'];
    const kind = kinds[e.colorIndex];
    const small = kind === 'chick' || kind === 'egg';
    const size = env.u * (small ? 0.042 : 0.062) * (e.scale ?? 1);
    const x = clamp(e.pos ? e.pos.x : this.px(e.x) + rand(-1, 1) * env.u * 0.03, size, env.w - size);
    const depth = e.pos ? clamp((e.pos.y - this.top) / (this.bottom - this.top)) : rand(this.crowds(x, size, env) ? 0.6 : 0, 1);
    const s = size * (0.82 + depth * 0.36);
    const y = this.top + depth * (this.bottom - this.top);
    const a = new Animal(kind, x, y - s * 0.9, s, e);
    if (kind === 'egg') a.onHatch = () => this.entities.push(new FloatingNote(x, y - s * 2, e.color, env.u * 0.035));
    this.add(a);
    return { x, y: y - s };
  }
}
