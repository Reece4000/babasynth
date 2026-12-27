import type { NoteEvent } from '../../core/types';
import type { CreatureId } from '../../audio/creatures';
import { NOTE_COLORS } from '../../core/worlds';
import { INK, circle, ellipse, face, glow, paint, ridge, stamp, vertical, type Ctx } from '../draw';
import { Creature, Crossing, Sparkles, WorldScene, drawZzz, type Entity, type Env, type Touched } from '../scene';
import { TAU, blink, clamp, easeInOut, easeOutBack, rand, seeded, shade } from '../util';
import { bird as drawBird } from '../critters';
import { fox, penguin, snowman } from '../critters2';

type Kind = 'robin' | 'fox' | 'tree' | 'penguin' | 'flake';
const CALL: Record<Kind, CreatureId> = { robin: 'robin', fox: 'fox', tree: 'pop', penguin: 'penguin', flake: 'squeak' };

class SnowFriend extends Creature {
  private kind: Kind;
  private dir = Math.random() < 0.5 ? -1 : 1;
  private hop = -1;
  private lastBeat = -1;
  private rest: number;
  private drift = rand(0, TAU);

  /** `rest` is the height its feet end up at. Robins fly down to it; snowflakes take their time. */
  constructor(kind: Kind, x: number, y: number, s: number, note: NoteEvent, rest: number) {
    super(x, y, s, note);
    this.kind = kind;
    this.rest = rest;
    this.call = CALL[kind];
    if (kind === 'flake') this.life = 60;
  }

  poke() {
    super.poke();
    if (this.kind !== 'tree' && this.kind !== 'flake') this.hop = 0;
  }

  relayout(kx: number, ky: (y: number) => number, ks: number) {
    this.rest = ky(this.rest);
    super.relayout(kx, ky, ks);
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    const s = this.s;
    if (this.kind === 'flake') {
      this.y += s * (this.held ? 0.05 : 0.34) * dt * (1 - env.sleep * 0.5);
      this.x += Math.sin(this.age * 0.9 + this.drift) * s * 0.35 * dt + env.lean * s * 3 * dt;
      if (this.y > this.rest) this.retire();
      return;
    }
    if (this.kind === 'robin' && this.y < this.rest) this.y = Math.min(this.rest, this.y + s * 4.5 * dt);
    if (this.hop >= 0) {
      this.hop += dt * 2.6;
      if (this.hop >= 1) this.hop = -1;
    } else if (env.beatCount !== this.lastBeat && env.beat > 0.9 && this.kind !== 'tree') {
      this.lastBeat = env.beatCount;
      if (Math.random() < 0.12 + env.energy * 0.35) this.hop = 0;
      if (Math.random() < 0.08) this.dir *= -1;
    }
  }

  draw(ctx: Ctx, env: Env) {
    const pop = easeOutBack(this.age / 0.45) * (this.leaving >= 0 ? 1 - clamp(this.leaving) : 1);
    if (pop < 0.01) return;
    const s = this.s;
    const f = this.face(env);
    if (this.kind === 'flake') {
      ctx.save();
      ctx.translate(this.x, this.y);
      glow(ctx, 0, 0, s * 1.9, this.note.color, 0.35 * pop);
      ctx.scale(pop, pop);
      this.jelly(ctx);
      ctx.save();
      ctx.rotate(this.age * 0.35 * this.dir);
      const R = Math.ceil(s / 8) * 8;
      ctx.scale(s / R, s / R);
      stamp(ctx, `flake${this.ci}${this.seed < 0.5 ? 'a' : 'b'}`, R * 1.15, env.dpr, (x) => flakeArt(x, R, this.note.color, this.seed < 0.5));
      ctx.restore();
      face(ctx, 0, 0, s * 0.5, f);
      ctx.restore();
      return;
    }
    const flying = this.kind === 'robin' && this.y < this.rest - 1;
    const hopY = this.hop >= 0 ? Math.sin(this.hop * Math.PI) * s * 0.6 : 0;
    ctx.fillStyle = 'rgba(90,120,180,0.2)';
    ellipse(ctx, this.x, this.rest + s * 0.02, s * 0.75 * pop * (1 - hopY / (s * 2)), s * 0.12);
    ctx.fill();
    ctx.save();
    ctx.translate(this.x, this.y - hopY);
    ctx.scale(this.dir * pop, pop * (1 + env.beat * 0.03));
    this.jelly(ctx, this.kind === 'tree' ? 0.5 : 1);
    const flap = this.hop >= 0 ? Math.sin(this.hop * 20) : f.mouth * Math.sin(env.t * 18) * 0.5;
    if (this.kind === 'tree') this.tree(ctx, env, s, f);
    else {
      ctx.translate(0, -s * 0.9);
      const pose = { t: env.t + this.seed * 9, ...f, flap: flying ? Math.sin(env.t * 24) : flap };
      if (this.kind === 'fox') fox(ctx, s, pose);
      else if (this.kind === 'penguin') penguin(ctx, s, pose);
      else {
        ctx.translate(0, s * 0.12);
        drawBird(ctx, s, pose, '#B98A66', '#FF7A6B');
      }
    }
    ctx.restore();
  }

  private tree(ctx: Ctx, env: Env, s: number, f: { blink: number; mouth: number; sleep: number }) {
    const R = Math.ceil(s / 8) * 8;
    ctx.save();
    ctx.scale(s / R, s / R);
    ctx.translate(0, -R * 1.1);
    stamp(ctx, 'pine', R * 1.2, env.dpr, (x) => pineArt(x, R));
    ctx.restore();
    // fairy lights, taking turns
    const spots = [[-0.42, -0.42], [0.02, -0.3], [0.44, -0.46], [-0.3, -1], [0.3, -0.98], [-0.14, -1.52], [0.2, -1.46]];
    spots.forEach(([x, y], i) => {
      const on = (Math.floor(env.t * 2.5) + i) % 3 === 0 ? 1 : 0.45 + f.mouth * 0.5;
      const c = NOTE_COLORS[i % 5];
      glow(ctx, x * s, y * s, s * 0.24, c, 0.75 * on);
      ctx.fillStyle = shade(c, on > 0.8 ? 0.45 : 0.1);
      circle(ctx, x * s, y * s, s * 0.062);
      ctx.fill();
    });
    face(ctx, 0, -s * 0.68, s * 0.52, f);
  }
}

function flakeArt(x: Ctx, r: number, c: string, forked: boolean) {
  x.lineCap = 'round';
  for (const [w, col] of [[0.17, shade(c, 0.08)], [0.085, '#FFFFFF']] as const) {
    x.strokeStyle = col;
    x.lineWidth = r * w;
    x.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const p = (d: number, off: number) => [Math.cos(a + off) * d * r, Math.sin(a + off) * d * r] as const;
      x.moveTo(0, 0);
      x.lineTo(...p(1, 0));
      for (const side of [-1, 1]) {
        x.moveTo(...p(0.66, 0));
        x.lineTo(...p(0.94, side * 0.27));
        if (forked) {
          x.moveTo(...p(0.5, 0));
          x.lineTo(...p(0.72, side * 0.4));
        }
      }
    }
    x.stroke();
  }
  const g = x.createRadialGradient(-r * 0.12, -r * 0.16, r * 0.05, 0, 0, r * 0.46);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, shade(c, 0.5));
  x.fillStyle = shade(c, 0.08);
  circle(x, 0, 0, r * 0.47);
  x.fill();
  x.fillStyle = g;
  circle(x, 0, 0, r * 0.42);
  x.fill();
}

/** A snowy pine, 2.2r tall, drawn so its foot is at y = 1.1r. */
function pineArt(x: Ctx, r: number) {
  x.translate(0, r * 1.1);
  x.fillStyle = '#8C6A4F';
  x.fillRect(-r * 0.1, -r * 0.24, r * 0.2, r * 0.24);
  for (const [y, w, h] of [[-0.18, 0.78, 0.86], [-0.78, 0.6, 0.76], [-1.3, 0.42, 0.72]]) {
    const layer = (g: number) => {
      x.beginPath();
      x.moveTo(0, (y - h) * r);
      x.quadraticCurveTo(w * 0.42 * r, (y - h * 0.4) * r, w * r, (y - g) * r);
      x.quadraticCurveTo(w * 0.72 * r, (y + 0.09 - g) * r, w * 0.5 * r, (y - 0.01 - g) * r);
      x.quadraticCurveTo(w * 0.25 * r, (y + 0.12 - g) * r, 0, (y + 0.02 - g) * r);
      x.quadraticCurveTo(-w * 0.25 * r, (y + 0.12 - g) * r, -w * 0.5 * r, (y - 0.01 - g) * r);
      x.quadraticCurveTo(-w * 0.72 * r, (y + 0.09 - g) * r, -w * r, (y - g) * r);
      x.quadraticCurveTo(-w * 0.42 * r, (y - h * 0.4) * r, 0, (y - h) * r);
    };
    x.fillStyle = vertical(x, (y - h) * r, y * r, '#57B08A', '#35896B');
    layer(0);
    x.fill();
    x.save();
    layer(0);
    x.clip();
    x.fillStyle = '#F4F9FF';
    x.beginPath();
    x.moveTo(0, (y - h - 0.1) * r);
    x.lineTo(w * 0.5 * r, (y - h * 0.42) * r);
    x.quadraticCurveTo(w * 0.3 * r, (y - h * 0.38) * r, w * 0.2 * r, (y - h * 0.52) * r);
    x.quadraticCurveTo(0, (y - h * 0.34) * r, -w * 0.18 * r, (y - h * 0.54) * r);
    x.quadraticCurveTo(-w * 0.32 * r, (y - h * 0.34) * r, -w * 0.52 * r, (y - h * 0.42) * r);
    x.fill();
    x.restore();
  }
}

const AURORA = ['110,245,190', '120,205,255', '205,150,255'];

interface Flake {
  x: number;
  y: number;
  z: number;
  ph: number;
}

/** Snow shaken off a branch. */
class Flurry implements Entity {
  dead = false;
  private age = 0;
  private x: number;
  private y: number;
  private bits = Array.from({ length: 18 }, () => ({ x: rand(-1, 1), y: rand(-1, 0.6), v: rand(0.7, 1.6), r: rand(0.4, 1) }));
  private s: number;

  constructor(x: number, y: number, s: number) {
    this.x = x;
    this.y = y;
    this.s = s;
  }

  update(dt: number) {
    this.age += dt;
    if (this.age > 1.5) this.dead = true;
  }

  draw(ctx: Ctx) {
    ctx.fillStyle = `rgba(255,255,255,${clamp(1.5 - this.age)})`;
    for (const b of this.bits) {
      circle(ctx, this.x + b.x * this.s, this.y + (b.y + this.age * this.age * b.v * 0.9) * this.s, this.s * 0.07 * b.r);
      ctx.fill();
    }
  }
}

export class Snow extends WorldScene {
  private bg: HTMLCanvasElement | null = null;
  private front: HTMLCanvasElement | null = null;
  private flakes: Flake[] = [];
  private top = 0;
  private bottom = 0;
  private hu = 0;
  private big = 0; // for the snowman: stays a good size on wide, short screens
  private aurora = 0;
  private ribbons: HTMLCanvasElement[] = [];
  private cabin = { x: 0, y: 0, s: 0, wave: 0 };
  private pine = { x: 0, y: 0, s: 0, shake: 0 };
  private fishing = { x: 0, y: 0, jump: 0 };

  constructor() {
    super();
    this.maxEntities = 20;
  }

  resize(w: number, h: number, env: Env) {
    super.resize(w, h, env);
    const u = (this.hu = Math.min(env.u, env.vis * 0.95));
    this.big = Math.max(u, env.u * 0.66);
    this.top = env.floor - u * 0.2;
    this.bottom = env.floor - u * 0.035;
    const r = seeded(41);
    this.flakes = Array.from({ length: Math.min(90, Math.round((w * env.vis) / 5200)) }, () => ({ x: r() * w, y: r() * env.floor, z: 0.35 + r() * 0.65, ph: r() * TAU }));
    this.cabin = { ...this.cabin, x: w * 0.36, y: this.top - u * 0.055, s: u * 0.115 };
    this.pine = { ...this.pine, x: w * 0.02 + u * 0.05, y: env.floor - u * 0.05, s: u * 0.29 };
    this.fishing = { ...this.fishing, x: w * 0.56, y: this.top + u * 0.055 };
    this.renderStatic(env);
  }

  private renderStatic(env: Env) {
    const { w, h, hu: u } = this;
    const f = env.floor;
    this.bg = paint(w, h, env.dpr, (x) => {
      x.fillStyle = vertical(x, 0, f, '#24366E', '#4A67A8', '#8FA8DA', '#F3C6D3', '#FFE2D2');
      x.fillRect(0, 0, w, h);
      const r = seeded(8);
      x.fillStyle = '#FFFFFF';
      for (let i = 0; i < 60; i++) {
        x.globalAlpha = 0.3 + r() * 0.6;
        circle(x, r() * w, env.top * 0.4 + r() * env.vis * 0.42, 0.6 + r() * 1.2);
        x.fill();
      }
      x.globalAlpha = 1;
      // mountains with snowy caps
      const peak = (cx: number, base: number, wd: number, ht: number, c: string, d: string) => {
        x.fillStyle = c;
        x.beginPath();
        x.moveTo(cx - wd, base);
        x.lineTo(cx, base - ht);
        x.lineTo(cx + wd * 1.1, base);
        x.fill();
        x.fillStyle = d;
        x.beginPath();
        x.moveTo(cx, base - ht);
        x.lineTo(cx + wd * 1.1, base);
        x.lineTo(cx + wd * 0.2, base);
        x.lineTo(cx - wd * 0.06, base - ht * 0.55);
        x.fill();
        x.fillStyle = '#FFFFFF';
        x.beginPath();
        x.moveTo(cx, base - ht);
        x.lineTo(cx + wd * 0.39, base - ht * 0.645);
        x.lineTo(cx + wd * 0.2, base - ht * 0.7);
        x.lineTo(cx + wd * 0.08, base - ht * 0.58);
        x.lineTo(cx - wd * 0.08, base - ht * 0.7);
        x.lineTo(cx - wd * 0.22, base - ht * 0.6);
        x.lineTo(cx - wd * 0.33, base - ht * 0.67);
        x.fill();
      };
      const base = this.top + u * 0.02;
      const n = Math.max(2, Math.round(w / (u * 0.5)));
      for (let i = 0; i <= n; i++) peak((w * (i + 0.15)) / n, base, u * 0.3, u * (0.3 + r() * 0.09), '#A9BCE6', '#94A9DA');
      for (let i = 0; i < n; i++) peak((w * (i + 0.7)) / n, base, u * 0.24, u * (0.19 + r() * 0.07), '#C3D1F0', '#AFC0E8');
      // snowy hills
      ridge(x, w, h, (px) => this.top - u * 0.05 + Math.sin((px / w) * TAU * 0.8 + 1.1) * u * 0.035, vertical(x, this.top - u * 0.1, f, '#E3ECFB', '#CFDDF4'));
      // a stand of far trees
      for (let i = 0; i < Math.round(w / (u * 0.075)); i++) {
        const px = w * 0.5 + r() * w * 0.52;
        const py = this.top - u * 0.038 + Math.sin((px / w) * TAU * 0.8 + 1.1) * u * 0.035;
        const s = u * (0.035 + r() * 0.035);
        x.fillStyle = '#7FA3C4';
        x.beginPath();
        for (let k = 0; k < 3; k++) {
          x.moveTo(px - s * (0.5 - k * 0.12), py - s * k * 0.5);
          x.lineTo(px, py - s * (0.95 + k * 0.5));
          x.lineTo(px + s * (0.5 - k * 0.12), py - s * k * 0.5);
        }
        x.fill();
        x.fillStyle = '#F4F9FF';
        x.beginPath();
        x.moveTo(px - s * 0.13, py - s * 1.58);
        x.lineTo(px, py - s * 1.95);
        x.lineTo(px + s * 0.13, py - s * 1.58);
        x.fill();
      }

      // the cabin
      const c = this.cabin;
      const s = c.s;
      x.fillStyle = '#A5694A';
      x.fillRect(c.x - s * 0.62, c.y - s * 0.62, s * 1.24, s * 0.68);
      x.strokeStyle = 'rgba(90,45,30,0.35)';
      x.lineWidth = s * 0.035;
      for (let i = 1; i < 5; i++) {
        x.beginPath();
        x.moveTo(c.x - s * 0.62, c.y - s * 0.62 + i * s * 0.136);
        x.lineTo(c.x + s * 0.62, c.y - s * 0.62 + i * s * 0.136);
        x.stroke();
      }
      x.fillStyle = '#8A6E78';
      x.fillRect(c.x + s * 0.3, c.y - s * 1.35, s * 0.2, s * 0.6);
      x.fillStyle = '#FFFFFF';
      roundRect2(x, c.x + s * 0.27, c.y - s * 1.4, s * 0.26, s * 0.1, s * 0.05);
      x.beginPath();
      x.moveTo(c.x - s * 0.86, c.y - s * 0.52);
      x.quadraticCurveTo(c.x - s * 0.4, c.y - s * 0.86, c.x, c.y - s * 1.24);
      x.quadraticCurveTo(c.x + s * 0.4, c.y - s * 0.86, c.x + s * 0.86, c.y - s * 0.52);
      x.quadraticCurveTo(c.x + s * 0.7, c.y - s * 0.38, c.x + s * 0.5, c.y - s * 0.5);
      x.quadraticCurveTo(c.x + s * 0.2, c.y - s * 0.4, c.x, c.y - s * 0.52);
      x.quadraticCurveTo(c.x - s * 0.24, c.y - s * 0.38, c.x - s * 0.46, c.y - s * 0.5);
      x.quadraticCurveTo(c.x - s * 0.7, c.y - s * 0.38, c.x - s * 0.86, c.y - s * 0.52);
      x.fill();
      x.fillStyle = '#6E4231';
      roundRect2(x, c.x + s * 0.14, c.y - s * 0.4, s * 0.28, s * 0.46, s * 0.05);

      ridge(x, w, h, (px) => this.top + Math.sin((px / w) * TAU * 1.1 + 3.4) * u * 0.018, vertical(x, this.top - u * 0.02, h, '#FFFFFF', '#EAF1FD', '#C4D4F0'));
      // a frozen pond with a fishing hole
      const p = this.fishing;
      x.fillStyle = '#BBD6F2';
      ellipse(x, p.x, p.y, u * 0.16, u * 0.036);
      x.fill();
      x.fillStyle = '#D5E8FA';
      ellipse(x, p.x - u * 0.02, p.y - u * 0.005, u * 0.13, u * 0.024);
      x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.9)';
      x.lineWidth = u * 0.003;
      for (const [dx, dy, l] of [[-0.09, 0, 0.05], [-0.05, 0.014, 0.04], [0.09, 0.008, 0.04]]) {
        x.beginPath();
        x.moveTo(p.x + dx * u, p.y + dy * u);
        x.lineTo(p.x + (dx + l) * u, p.y + (dy - 0.008) * u);
        x.stroke();
      }
      x.fillStyle = '#3F6FAE';
      ellipse(x, p.x + u * 0.02, p.y, u * 0.036, u * 0.011);
      x.fill();
      // sparkle in the snow
      for (let i = 0; i < 40; i++) {
        x.fillStyle = r() < 0.5 ? '#FFFFFF' : 'rgba(150,180,230,0.5)';
        circle(x, r() * w, this.top + u * 0.05 + r() * u * 0.2, u * 0.0028);
        x.fill();
      }
    });
    const t = this.pine;
    this.front = paint(t.s * 1.7, t.s * 2.5, env.dpr, (x) => {
      x.translate(t.s * 0.85, t.s * 1.3);
      pineArt(x, t.s);
    });
  }

  private man(env: Env) {
    const s = this.big * 0.155;
    const feet = this.top + (this.bottom - this.top) * 0.35;
    return { x: Math.min(env.w * 0.85, env.w - s * 1), y: feet - s * 0.98, s, feet };
  }

  hero(env: Env) {
    const m = this.man(env);
    return { x: m.x, y: m.y, r: m.s * 1.1, mx: m.x, my: m.y - m.s * 0.5 };
  }

  protected thing(x: number, y: number, env: Env): Touched | null {
    const u = this.hu;
    const t = this.pine;
    if (Math.abs(x - t.x) < t.s * 0.6 && y > t.y - t.s * 2.1 && y < t.y) {
      t.shake = 1;
      this.entities.push(new Flurry(t.x, t.y - t.s * 1.1, t.s * 0.75));
      return { kind: 'thing', call: 'robin', tune: [9, 7, 5] };
    }
    const c = this.cabin;
    if (Math.abs(x - c.x) < Math.max(26, c.s * 0.9) && y > c.y - c.s * 1.4 && y < c.y + c.s * 0.1) {
      c.wave = 2.4;
      return { kind: 'thing', call: 'squeak', tune: [0, 2, 4] };
    }
    const p = this.fishing;
    if (Math.abs(x - p.x) < u * 0.13 && Math.abs(y - p.y) < Math.max(20, u * 0.045)) {
      p.jump = 1.1;
      return { kind: 'thing', call: 'bubbles', tune: [4, 7, 9, 7] };
    }
    if (y < env.top + env.vis * 0.42) {
      this.aurora = 1.6;
      this.entities.push(new Sparkles(x, y, '#9FF5D0', env.u * 0.9));
      return { kind: 'thing', tune: [5, 7, 9, 10, 12] };
    }
    return null;
  }

  magic() {
    this.aurora = 3;
    const s = this.hu * 0.095;
    // Downhill all the way, one after another, on their tummies.
    for (let i = 0; i < 5; i++) {
      const lag = i * 0.55;
      this.parade.push(
        new Crossing(6.5 + lag, s * 3, 1, (ctx, e, _x, age) => {
          const p = (age - lag) / 6.5;
          if (p < 0) return;
          const k = easeInOut(p) * 0.6 + p * 0.4;
          const x = -s * 2 + k * (e.w + s * 4);
          const line = (q: number) => this.top - e.vis * 0.1 * (1 - q) + (this.bottom - this.top) * 0.75 * q;
          const jump = Math.max(0, Math.sin(clamp((k - 0.42) / 0.26) * Math.PI)) * e.vis * 0.17;
          const y = line(k) - jump - s * 0.4;
          ctx.fillStyle = 'rgba(90,120,180,0.2)';
          ellipse(ctx, x, line(k) + s * 0.1, s * 0.9, s * 0.12);
          ctx.fill();
          if (!jump) {
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            for (let q = 0; q < 5; q++) {
              circle(ctx, x - s * (0.9 + q * 0.3), y + s * (0.4 - Math.abs(Math.sin(age * 9 + q)) * 0.3), s * (0.16 - q * 0.025));
              ctx.fill();
            }
          }
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(1.28 + (jump ? Math.sin(age * 5) * 0.2 : 0));
          penguin(ctx, s, { t: age, mouth: Math.abs(Math.sin(age * 5 + i)) * 0.8, flap: jump ? Math.sin(age * 26) : 0.9, blink: blink(e.t, i / 5) });
          ctx.restore();
        }),
      );
    }
  }

  drawBack(ctx: Ctx, env: Env) {
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    this.drawAurora(ctx, env);

    const u = this.hu;
    const c = this.cabin;
    c.wave = Math.max(0, c.wave - env.dt);
    const wx = c.x - c.s * 0.24;
    const wy = c.y - c.s * 0.24;
    glow(ctx, wx, wy, c.s * 0.8, '#FFC85A', 0.75);
    ctx.fillStyle = '#FFDD8C';
    ctx.beginPath();
    ctx.roundRect(wx - c.s * 0.19, wy - c.s * 0.16, c.s * 0.38, c.s * 0.32, c.s * 0.05);
    ctx.fill();
    if (c.wave > 0) face(ctx, wx, wy, c.s * 0.32, { mouth: Math.abs(Math.sin(c.wave * 6)) * 0.8 });
    else {
      ctx.fillStyle = '#A5694A';
      ctx.fillRect(wx - c.s * 0.015, wy - c.s * 0.16, c.s * 0.03, c.s * 0.32);
      ctx.fillRect(wx - c.s * 0.19, wy - c.s * 0.015, c.s * 0.38, c.s * 0.03);
    }
    for (let i = 0; i < 4; i++) {
      const p = (env.t * 0.13 + i / 4) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - p)})`;
      circle(ctx, c.x + c.s * 0.4 + Math.sin(p * 5 + i) * u * 0.014 + p * u * 0.04, c.y - c.s * 1.45 - p * u * 0.13, u * (0.008 + p * 0.018));
      ctx.fill();
    }

    // a fish hops out of the hole
    const p = this.fishing;
    p.jump = Math.max(0, p.jump - env.dt);
    if (p.jump > 0) {
      const k = 1 - p.jump / 1.1;
      const fy = p.y - Math.sin(k * Math.PI) * u * 0.14;
      const s = u * 0.026;
      ctx.save();
      ctx.translate(p.x + (k - 0.5) * u * 0.035 + u * 0.02, fy);
      ctx.rotate((k - 0.5) * 2.8);
      ctx.fillStyle = '#FF9F5A';
      ellipse(ctx, 0, 0, s, s * 0.55);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, 0);
      ctx.lineTo(-s * 1.6, -s * 0.6);
      ctx.lineTo(-s * 1.6, s * 0.6);
      ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, s * 0.5, -s * 0.1, s * 0.12);
      ctx.fill();
      ctx.restore();
    }

    const m = this.man(env);
    ctx.fillStyle = 'rgba(90,120,180,0.2)';
    ellipse(ctx, m.x, m.feet + m.s * 0.02, m.s * 0.62, m.s * 0.1);
    ctx.fill();
    ctx.save();
    ctx.translate(m.x, m.feet);
    ctx.scale(1 - env.beat * 0.015, 1 + env.beat * 0.03);
    ctx.translate(0, m.y - m.feet);
    snowman(ctx, m.s, { t: env.t, mouth: env.hero, blink: blink(env.t, 0.45), sleep: env.sleep }, Math.max(env.hero, env.anySing * 0.6) * (0.5 + 0.5 * Math.sin(env.t * 9)));
    ctx.restore();
    drawZzz(ctx, m.x - m.s * 0.3, m.y - m.s * 1.1, u * 0.03, env.t, env.sleep);
  }

  /** Curtains of light that brighten with the playing. */
  private drawAurora(ctx: Ctx, env: Env) {
    this.aurora = Math.max(0, this.aurora - env.dt * 0.22);
    const power = clamp(0.3 + env.energy * 0.3 + Math.min(1, this.aurora) * 0.4) * (1 - env.sleep * 0.5);
    // Narrow strips of one faded ribbon, each a little brighter or taller than
    // its neighbour. Whole device pixels wide, so no seams show between them.
    const step = Math.max(3, Math.round(5 * env.dpr)) / env.dpr;
    ctx.save();
    AURORA.forEach((c, k) => {
      const strip = (this.ribbons[k] ??= paint(1, 128, 1, (x) => {
        const g = x.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, `rgba(${c},0)`);
        g.addColorStop(0.45, `rgba(${c},0.3)`);
        g.addColorStop(0.86, `rgba(${c},0.85)`);
        g.addColorStop(1, `rgba(${c},0)`);
        x.fillStyle = g;
        x.fillRect(0, 0, 1, 128);
      }));
      const y0 = env.top + env.vis * (0.36 - k * 0.075);
      const tall = env.vis * (0.3 - k * 0.03);
      for (let x = 0; x < env.w; x += step) {
        const a = x / (env.u * 0.22) + env.t * (0.13 + k * 0.05) + k * 2.1;
        const fold = 0.5 + 0.5 * Math.sin(a * 5.3 + Math.sin(a * 2.1 + env.t * 0.35) * 2.4);
        const y = y0 + Math.sin(a) * env.vis * 0.04 + Math.sin(a * 2.3 + env.t * 0.2) * env.vis * 0.016;
        const hgt = tall * (0.7 + 0.3 * Math.sin(a * 1.4 + env.t * 0.5) + fold * 0.14 + env.anySing * 0.06);
        ctx.globalAlpha = power * (0.42 + fold * 0.58);
        ctx.drawImage(strip, x, y - hgt, step, hgt);
      }
    });
    ctx.restore();
  }

  drawFront(ctx: Ctx, env: Env) {
    const t = this.pine;
    t.shake *= Math.exp(-env.dt * 3);
    if (this.front) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(Math.sin(env.t * 26) * t.shake * 0.035 + env.lean * 0.05);
      ctx.drawImage(this.front, -t.s * 0.85, -t.s * 2.4, t.s * 1.7, t.s * 2.5);
      ctx.restore();
    }
    ctx.fillStyle = '#FFFFFF';
    const v = env.vis * 0.09 * (1 - env.sleep * 0.5);
    ctx.beginPath();
    for (const f of this.flakes) {
      f.y += v * f.z * env.dt * (1 + env.energy * 0.5);
      f.x += (Math.sin(env.t * 0.7 + f.ph) * 9 + env.lean * 420) * f.z * env.dt;
      if (f.y > env.floor) f.y = -6;
      if (f.x > env.w + 8) f.x = -8;
      else if (f.x < -8) f.x = env.w + 8;
      const r = env.u * 0.0058 * f.z;
      ctx.moveTo(f.x + r, f.y);
      ctx.arc(f.x, f.y, r, 0, TAU);
    }
    ctx.globalAlpha = 0.9;
    ctx.fill();
    ctx.globalAlpha = 1;
    this.dim(ctx, env, '25,30,90', 0.32);
  }

  update(dt: number, env: Env) {
    super.update(dt, env);
    this.entities.sort((a, b) => depth(a) - depth(b));
  }

  spawn(e: NoteEvent, env: Env) {
    const kinds: Kind[] = ['robin', 'fox', 'tree', 'penguin', 'flake'];
    const kind = kinds[e.colorIndex];
    const k = e.scale ?? 1;
    let near = Math.random();
    let s = env.u * { robin: 0.044, fox: 0.062, tree: 0.075, penguin: 0.062, flake: 0.056 }[kind] * (0.86 + (kind === 'flake' ? e.velocity : near) * 0.3) * k;
    const x = clamp(e.pos ? e.pos.x : this.px(e.x) + rand(-1, 1) * env.u * 0.03, s, env.w - s);
    if (kind === 'flake') {
      const lo = env.top + env.vis * 0.1;
      const hi = this.top;
      const y = e.pos ? clamp(e.pos.y, lo, hi) : hi - (0.25 + e.x * 0.7) * (hi - lo);
      this.add(new SnowFriend('flake', x, y, s, e, this.bottom - s));
      return { x, y };
    }
    if (this.crowds(x, s, env)) {
      near = 1; // right at the front, so the snowman looks over the top of it
      s *= 0.92;
    }
    const rest = e.pos ? clamp(e.pos.y + s * 0.9, this.top + env.u * 0.02, this.bottom) : this.top + env.u * 0.02 + near * (this.bottom - this.top - env.u * 0.02);
    const from = kind === 'robin' ? Math.max(env.top, (e.pos?.y ?? rest) - env.vis * 0.22) : rest;
    this.add(new SnowFriend(kind, x, from, s, e, rest));
    return { x, y: rest - s };
  }
}

const depth = (e: Entity) => (e instanceof SnowFriend ? (e.note.colorIndex === 4 ? 1e6 : e.y) : 1e7);

function roundRect2(x: Ctx, l: number, t: number, w: number, h: number, r: number) {
  x.beginPath();
  x.roundRect(l, t, w, h, r);
  x.fill();
}
