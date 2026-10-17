import type { NoteEvent } from '../../core/types';
import { circle, cloud, ellipse, glow, type Ctx } from '../draw';
import { FloatingNote, WorldScene, drawZzz, type Entity, type Env } from '../scene';
import { TAU, blink, clamp, easeOutBack, rand, seeded } from '../util';
import { chick, egg, hen, pig, sheep } from '../critters';

type Kind = 'hen' | 'chick' | 'egg' | 'sheep' | 'pig';

class Animal implements Entity {
  dead = false;
  private age = 0;
  private seed = Math.random();
  private kind: Kind;
  private x: number;
  private y: number;
  private s: number;
  private ci: number;
  private face = Math.random() < 0.5 ? -1 : 1;
  private hop = -1;
  private walking = false;
  private step = 0;
  private life = rand(22, 32);
  private hatched = false;
  private lastBeat = -1;
  onHatch?: () => void;

  constructor(kind: Kind, x: number, y: number, s: number, ci: number) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.s = s;
    this.ci = ci;
  }

  retire() {
    this.walking = true;
  }

  update(dt: number, env: Env) {
    this.age += dt;
    if (this.age > this.life) this.walking = true;
    if (this.kind === 'egg' && !this.hatched && this.age > 1.4) {
      this.hatched = true;
      this.kind = 'chick';
      this.s *= 0.85;
      this.hop = 0;
      this.onHatch?.();
    }
    if (this.hop >= 0) {
      this.hop += dt * 2.6;
      if (this.hop >= 1) this.hop = -1;
    } else if (env.beatCount !== this.lastBeat && env.beat > 0.9 && !this.walking && this.kind !== 'egg') {
      this.lastBeat = env.beatCount;
      if (Math.random() < 0.12 + env.energy * 0.35) this.hop = 0;
      if (Math.random() < 0.08) this.face *= -1;
    }
    if (this.walking) {
      this.step += dt * 10;
      this.x += this.face * this.s * 2.2 * dt;
      if (this.x < -this.s * 3 || this.x > env.w + this.s * 3) this.dead = true;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutBack(this.age / 0.45);
    const hopY = this.hop >= 0 ? Math.sin(this.hop * Math.PI) * this.s * 0.7 : 0;
    const sing = env.sing[this.ci];
    const squash = 1 + env.beat * 0.04;
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(40,70,20,0.18)';
    const feet = { hen: 0.97, chick: 0.85, egg: 0.8, sheep: 0.86, pig: 0.8 }[this.kind];
    ellipse(ctx, this.x, this.y + this.s * feet, this.s * 0.7 * (1 - hopY / (this.s * 2)), this.s * 0.12);
    ctx.fill();
    ctx.translate(this.x, this.y - hopY);
    ctx.scale(this.face * pop, pop / squash);
    ctx.scale(1, squash * squash);
    const pose = { t: env.t, mouth: sing, blink: blink(env.t, this.seed), sleep: env.sleep, step: this.walking ? this.step : 0, flap: this.hop >= 0 ? Math.sin(this.hop * 20) : sing * Math.sin(env.t * 20) * 0.5 };
    switch (this.kind) {
      case 'hen':
        hen(ctx, this.s, pose);
        break;
      case 'chick':
        chick(ctx, this.s, pose);
        break;
      case 'egg': {
        const wob = this.age > 0.4 ? Math.sin(this.age * 18) * 0.12 * clamp((this.age - 0.4) * 2) : 0;
        ctx.translate(0, this.s * 0.35);
        egg(ctx, this.s * 0.8, clamp((this.age - 0.6) * 1.5), wob);
        break;
      }
      case 'sheep':
        sheep(ctx, this.s, pose);
        break;
      case 'pig':
        pig(ctx, this.s, pose);
        break;
    }
    ctx.restore();
  }
}

export class Farm extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  private fenceY = 0;
  private groundTop = 0;
  private groundBottom = 0;

  constructor() {
    super();
    this.maxEntities = 18;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    const su = Math.min(env.u, (env.floor - env.top) * 0.85);
    this.groundBottom = env.floor - su * 0.08;
    this.fenceY = env.floor - su * 0.26;
    this.groundTop = this.fenceY + env.u * 0.06;
    const r = seeded(21);
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ x: (i / 4) * w + r() * 80, y: h * (0.08 + r() * 0.16), s: env.u * (0.06 + r() * 0.05), v: 5 + r() * 6 }));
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
    const u = env.u;
    const horizon = this.fenceY - u * 0.12;

    const sky = x.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#A9DDF7');
    sky.addColorStop(1, '#FFF2DA');
    x.fillStyle = sky;
    x.fillRect(0, 0, w, h);

    // distant hills
    x.fillStyle = '#C9E6A6';
    x.beginPath();
    x.moveTo(0, h);
    for (let px = 0; px <= w + 20; px += 16) x.lineTo(px, horizon - u * 0.06 + Math.sin(px * 0.004 + 2) * u * 0.05);
    x.lineTo(w, h);
    x.fill();

    // fields with crop rows
    x.fillStyle = '#B5DB84';
    x.fillRect(0, horizon, w, h - horizon);
    x.save();
    x.beginPath();
    x.rect(0, horizon, w, this.fenceY - horizon + u * 0.02);
    x.clip();
    x.strokeStyle = 'rgba(120,170,70,0.35)';
    x.lineWidth = u * 0.008;
    for (let i = -20; i < 40; i++) {
      x.beginPath();
      x.moveTo(w * 0.5 + i * u * 0.05, horizon);
      x.lineTo(w * 0.5 + i * u * 0.2, this.fenceY + u * 0.04);
      x.stroke();
    }
    x.restore();

    // barn
    const bx = w * 0.06;
    const bw = Math.min(u * 0.22, w * 0.2);
    const bh = bw * 0.62;
    const by = this.fenceY - bh + u * 0.03;
    x.fillStyle = '#E25A4E';
    x.beginPath();
    x.moveTo(bx, by + bh);
    x.lineTo(bx, by);
    x.lineTo(bx + bw * 0.18, by - bh * 0.42);
    x.lineTo(bx + bw * 0.5, by - bh * 0.62);
    x.lineTo(bx + bw * 0.82, by - bh * 0.42);
    x.lineTo(bx + bw, by);
    x.lineTo(bx + bw, by + bh);
    x.closePath();
    x.fill();
    x.strokeStyle = '#FFF8EE';
    x.lineWidth = u * 0.008;
    x.lineJoin = 'round';
    x.stroke();
    x.fillStyle = '#B5443B';
    x.beginPath();
    x.moveTo(bx - bw * 0.04, by + bh * 0.02);
    x.lineTo(bx + bw * 0.18, by - bh * 0.46);
    x.lineTo(bx + bw * 0.5, by - bh * 0.68);
    x.lineTo(bx + bw * 0.82, by - bh * 0.46);
    x.lineTo(bx + bw * 1.04, by + bh * 0.02);
    x.lineTo(bx + bw * 0.96, by + bh * 0.02);
    x.lineTo(bx + bw * 0.78, by - bh * 0.36);
    x.lineTo(bx + bw * 0.5, by - bh * 0.54);
    x.lineTo(bx + bw * 0.22, by - bh * 0.36);
    x.lineTo(bx + bw * 0.04, by + bh * 0.02);
    x.closePath();
    x.fill();
    // door
    const dw = bw * 0.34;
    const dx = bx + bw * 0.33;
    const dy = by + bh * 0.3;
    x.fillStyle = '#C94A40';
    x.fillRect(dx, dy, dw, bh * 0.7);
    x.strokeStyle = '#FFF8EE';
    x.strokeRect(dx, dy, dw, bh * 0.7);
    x.beginPath();
    x.moveTo(dx, dy);
    x.lineTo(dx + dw, dy + bh * 0.7);
    x.moveTo(dx + dw, dy);
    x.lineTo(dx, dy + bh * 0.7);
    x.stroke();
    // hayloft
    x.fillStyle = '#FFF1C9';
    x.beginPath();
    x.arc(bx + bw * 0.5, by - bh * 0.12, bw * 0.08, 0, TAU);
    x.fill();
    x.stroke();

    // fence
    const postW = u * 0.018;
    x.fillStyle = '#D9A066';
    for (let px = u * 0.02; px < w; px += u * 0.11) {
      x.beginPath();
      x.roundRect(px, this.fenceY - u * 0.05, postW, u * 0.1, postW * 0.4);
      x.fill();
    }
    x.fillStyle = '#E6B47E';
    x.fillRect(0, this.fenceY - u * 0.035, w, u * 0.014);
    x.fillRect(0, this.fenceY + u * 0.005, w, u * 0.014);

    // the yard
    const gg = x.createLinearGradient(0, this.fenceY, 0, h);
    gg.addColorStop(0, '#9AD372');
    gg.addColorStop(1, '#7DBE5C');
    x.fillStyle = gg;
    x.beginPath();
    x.moveTo(0, this.fenceY + u * 0.05);
    for (let px = 0; px <= w + 20; px += 16) x.lineTo(px, this.fenceY + u * 0.05 + Math.sin(px * 0.01) * u * 0.006);
    x.lineTo(w, h);
    x.lineTo(0, h);
    x.fill();
    // flowers dotted in the grass
    const r = seeded(9);
    for (let i = 0; i < 40; i++) {
      const px = r() * w;
      const py = this.fenceY + u * 0.07 + r() * (h - this.fenceY);
      x.fillStyle = ['#FFFFFF', '#FFE36E', '#FFB3C7'][Math.floor(r() * 3)];
      x.beginPath();
      x.arc(px, py, u * 0.005, 0, TAU);
      x.fill();
    }
    // hay bale for the hero hen
    const hx = w * 0.88;
    const hy = this.fenceY + u * 0.02;
    x.fillStyle = '#F2C75C';
    x.beginPath();
    x.roundRect(hx - u * 0.1, hy - u * 0.06, u * 0.2, u * 0.11, u * 0.02);
    x.fill();
    x.strokeStyle = '#D9A93C';
    x.lineWidth = u * 0.005;
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      x.moveTo(hx - u * 0.09, hy - u * 0.04 + i * u * 0.02);
      x.lineTo(hx + u * 0.09, hy - u * 0.04 + i * u * 0.02);
      x.stroke();
    }
    this.bg = c;
  }

  heroPoint(env: Env) {
    return { x: env.w * 0.88 + env.u * 0.05, y: this.fenceY - env.u * 0.15 };
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    const u = env.u;
    // sun peeking
    glow(ctx, env.w * 0.62, env.h * 0.13, u * 0.14, '#FFF0B0', 0.6 * (1 - env.sleep * 0.7));
    ctx.fillStyle = '#FFD964';
    circle(ctx, env.w * 0.62, env.h * 0.13, u * 0.045);
    ctx.fill();
    for (const c of this.clouds) {
      c.x += c.v * env.dt;
      if (c.x - c.s > env.w) c.x = -c.s * 1.2;
      cloud(ctx, c.x, c.y, c.s, '#FFFFFF', 'rgba(180,210,230,0.5)');
    }
    // windmill
    const wx = env.w * 0.36;
    const wy = this.fenceY - u * 0.17;
    ctx.fillStyle = '#F3E6D3';
    ctx.beginPath();
    ctx.moveTo(wx - u * 0.022, this.fenceY);
    ctx.lineTo(wx - u * 0.01, wy);
    ctx.lineTo(wx + u * 0.01, wy);
    ctx.lineTo(wx + u * 0.022, this.fenceY);
    ctx.fill();
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(env.t * (0.4 + env.energy * 2.2));
    for (let i = 0; i < 4; i++) {
      ctx.rotate(TAU / 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(u * 0.008, -u * 0.009, u * 0.085, u * 0.022, u * 0.006);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,130,100,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = '#E25A4E';
    circle(ctx, 0, 0, u * 0.011);
    ctx.fill();
    ctx.restore();

    // hero hen on her hay bale
    const hp = this.heroPoint(env);
    ctx.save();
    ctx.translate(env.w * 0.88, this.fenceY - u * 0.085 - env.beat * u * 0.004);
    ctx.scale(-1, 1);
    hen(ctx, u * 0.065, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.2), sleep: env.sleep, flap: env.hero * Math.sin(env.t * 18) * 0.5 }, true);
    ctx.restore();
    drawZzz(ctx, hp.x, hp.y - u * 0.02, u * 0.03, env.t, env.sleep);
  }

  drawFront(ctx: Ctx, env: Env) {
    if (env.sleep > 0.01) {
      ctx.fillStyle = `rgba(60,50,120,${env.sleep * 0.3})`;
      ctx.fillRect(0, 0, env.w, env.h);
    }
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    // draw back-to-front: animals nearer the bottom are in front
    this.entities.sort((a, b) => ((a as unknown as { y: number }).y ?? 0) - ((b as unknown as { y: number }).y ?? 0));
  }

  spawn(e: NoteEvent, env: Env) {
    const kinds: Kind[] = ['hen', 'chick', 'egg', 'sheep', 'pig'];
    const kind = kinds[e.colorIndex];
    const x = e.pos ? e.pos.x : this.px(e.x) + rand(-1, 1) * env.u * 0.03;
    const depth = e.pos ? clamp((e.pos.y - this.groundTop) / (this.groundBottom - this.groundTop)) : Math.random();
    const y = this.groundTop + depth * (this.groundBottom - this.groundTop);
    const base = kind === 'chick' || kind === 'egg' ? 0.032 : kind === 'hen' ? 0.048 : 0.055;
    const s = env.u * base * (0.85 + depth * 0.35) * (e.scale ?? 1);
    const a = new Animal(kind, x, y - s * 0.9, s, e.colorIndex);
    if (kind === 'egg') a.onHatch = () => this.entities.push(new FloatingNote(x, y - s * 2, e.color, env.u * 0.035));
    this.add(a);
    this.entities.push(new FloatingNote(x + s * 0.4, y - s * 2.2, e.color, env.u * 0.035));
    return { x, y: y - s };
  }
}
