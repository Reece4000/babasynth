import type { NoteEvent } from '../core/types';
import type { WorldId } from '../core/worlds';
import type { Ctx } from './draw';
import { FloatingNote, Ripple, Sparkles, WorldScene, type Entity, type Env, type Fx, type Touched } from './scene';
import { LIGHT } from '../core/device';
import { NOTE_COLORS } from '../core/worlds';
import { circle, sparkle as sparklePath } from './draw';
import { TAU, clamp, seeded } from './util';
import { approach, easeInOut } from './util';
import { Garden } from './worlds/garden';
import { Ocean } from './worlds/ocean';
import { Farm } from './worlds/farm';
import { Jungle } from './worlds/jungle';
import { Snow } from './worlds/snow';
import { Night } from './worlds/night';
import { Toybox } from './worlds/toybox';
import { makeVisitor } from './visitors';

/** The lowest the canvas resolution goes when a browser can't keep up. */
const MIN_DPR = 0.75;

function createWorld(id: WorldId): WorldScene {
  switch (id) {
    case 'garden':
      return new Garden();
    case 'ocean':
      return new Ocean();
    case 'farm':
      return new Farm();
    case 'jungle':
      return new Jungle();
    case 'snow':
      return new Snow();
    case 'night':
      return new Night();
    case 'toybox':
      return new Toybox();
  }
}

export class Stage {
  readonly env: Env;
  private canvas: HTMLCanvasElement;
  private ctx: Ctx;
  private world: WorldScene;
  private prev: WorldScene | null = null;
  private trans = 1;
  private origin = { x: 0, y: 0 };
  private fx: Entity[] = [];
  private visitors: Entity[] = [];
  private raf = 0;
  private last = 0;
  private dpr = 1;
  private before: { top: number } | null = null;
  private target = { energy: 0, sleep: 0, mic: 0, wobble: 0, lean: 0 };
  private glitter: { x: number; y: number; ph: number; r: number }[] = [];
  private bokeh: { x: number; y: number; r: number; v: number; c: string; ph: number }[] = [];
  private stars: { x: number; y: number; r: number; ph: number }[] = [];
  private gusts: { x: number; y: number; len: number; v: number }[] = [];
  private bokehSprites = new Map<string, HTMLCanvasElement>();
  private worldT = 0;
  private ro: ResizeObserver;
  // Some browsers can't keep up with a full retina canvas (Firefox on macOS draws it
  // on the CPU, and a 5K screen is 14 million pixels). If frames stay slow, draw fewer.
  private dprCap = Infinity;
  private gov = { t0: 0, frames: 0, slow: 0, skip: 0, checks: 0, best: 0, before: 0, prevCap: Infinity, fails: 0, done: false };

  constructor(canvas: HTMLCanvasElement, world: WorldId) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.env = {
      w: 1,
      h: 1,
      u: 1,
      vis: 1,
      dpr: 1,
      floor: 1,
      top: 0,
      t: 0,
      dt: 0,
      beat: 0,
      beatCount: 0,
      energy: 0,
      sleep: 0,
      mic: 0,
      sing: [0, 0, 0, 0, 0],
      anySing: 0,
      wobble: 0,
      hero: 0,
      lean: 0,
      fx: { sparkle: 0.7, space: 0.5, echo: 0.5, band: 0, speed: 1, sky: 0, echoTime: 0.5 },
    };
    this.world = createWorld(world);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }

  /** Where the on-screen keys start, and where the top controls end, in CSS px. */
  setLayout(floor: number, top: number) {
    if (Math.abs(floor - this.env.floor) < 1 && Math.abs(top - this.env.top) < 1) return;
    this.before = { top: this.env.top };
    this.env.floor = floor;
    this.env.top = top;
    this.resize();
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.dpr = Math.min(LIGHT ? 1.5 : 2, window.devicePixelRatio || 1, this.dprCap);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const env = this.env;
    const was = { w: env.w, top: env.top, vis: env.vis, u: env.u };
    Object.assign(was, this.before);
    this.before = null;
    env.dpr = this.dpr;
    env.w = w;
    env.h = h;
    if (env.floor <= 1 || env.floor > h) env.floor = h * 0.7;
    env.vis = Math.max(80, env.floor - env.top);
    env.u = Math.min(Math.sqrt(w * env.vis) * 1.25, env.vis * 1.9, w * 1.3);
    for (const world of [this.world, this.prev]) {
      world?.resize(w, h, env);
      if (was.w > 1 && (was.w !== w || was.vis !== env.vis || was.top !== env.top)) world?.relayout(was, env);
    }
    const rnd = seeded(31);
    this.glitter = Array.from({ length: 40 }, () => ({ x: rnd() * w, y: rnd() * h * 0.85, ph: rnd() * TAU, r: 3 + rnd() * 6 }));
    this.bokeh = Array.from({ length: 16 }, (_, i) => ({ x: rnd() * w, y: rnd() * h, r: env.u * (0.03 + rnd() * 0.07), v: 6 + rnd() * 14, c: NOTE_COLORS[i % 5], ph: rnd() * TAU }));
    this.stars = Array.from({ length: 90 }, () => ({ x: rnd() * w, y: rnd() * h * 0.6, r: 0.6 + rnd() * 1.6, ph: rnd() * TAU }));
  }

  setFx(fx: Partial<Fx>) {
    Object.assign(this.env.fx, fx);
  }

  setWorld(id: WorldId, origin?: { x: number; y: number }) {
    this.prev = this.world;
    this.world = createWorld(id);
    this.world.resize(this.env.w, this.env.h, this.env);
    this.trans = 0;
    this.origin = origin ?? { x: this.env.w / 2, y: this.env.h / 2 };
  }

  /** What's under a finger, if anything. Touching a creature sets it wobbling. */
  touch(x: number, y: number): Touched | null {
    return this.world.touch(x, y, this.env);
  }

  /** The key that made this note's creature is still down. */
  hold(id: number, on: boolean) {
    this.world.hold(id, on);
  }

  magic() {
    this.world.magic(this.env);
  }

  note(e: NoteEvent) {
    const p = e.again && e.pos ? e.pos : this.world.spawn(e, this.env);
    const u = this.env.u;
    this.fx.push(new Ripple(p.x, p.y, e.color, u * 0.06));
    // Echo knob: the ripple repeats in time with the audio echo.
    const echoes = Math.round(this.env.fx.echo * 4);
    for (let k = 1; k <= echoes; k++) this.fx.push(new Ripple(p.x, p.y, e.color, u * 0.06 * (1 + k * 0.25), k * this.env.fx.echoTime, Math.pow(0.65, k)));
    this.fx.push(new Sparkles(p.x, p.y, e.color, u * 0.05, 6));
    this.env.sing[e.colorIndex] = 1;
    this.env.anySing = 1;
  }

  /** The hero sings a note back (call and response). */
  answer(e: NoteEvent) {
    this.env.hero = 1;
    const p = this.world.hero(this.env);
    this.fx.push(new FloatingNote(p.mx, p.my, e.color, this.env.u * 0.045));
    this.env.sing[e.colorIndex] = Math.max(this.env.sing[e.colorIndex], 0.6);
  }

  beat(n: number) {
    this.env.beat = 1 + this.env.fx.band * 1.8; // Band knob: everyone dances harder
    this.env.beatCount = n;
  }

  visitor(i: number) {
    this.visitors.push(makeVisitor(i, this.env));
    this.env.anySing = 1;
  }

  ambient(what: string) {
    this.world.ambient(what, this.env);
  }

  setState(s: Partial<{ energy: number; sleep: number; mic: number; wobble: number; lean: number }>) {
    Object.assign(this.target, s);
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    // 120 Hz phone screens: draw at most 60 frames a second.
    if (LIGHT && this.last && now - this.last < 14) return;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.govern(now);
    this.last = now;
    const env = this.env;
    const wdt = dt * env.fx.speed;
    this.worldT += wdt;
    env.t = this.worldT;
    env.dt = wdt;
    env.beat *= Math.exp(-dt * 6);
    env.anySing *= Math.exp(-dt * 4);
    for (let i = 0; i < 5; i++) env.sing[i] *= Math.exp(-dt * 3.2);
    env.energy = approach(env.energy, this.target.energy, 2, dt);
    env.sleep = approach(env.sleep, this.target.sleep, 0.8, dt);
    env.mic = approach(env.mic, this.target.mic, 12, dt);
    env.wobble = approach(env.wobble, this.target.wobble, 10, dt);
    env.lean = approach(env.lean, this.target.lean, 6, dt);
    env.hero = Math.max(env.hero * Math.exp(-dt * 3), env.mic > 0.12 ? env.mic : 0);

    this.world.update(wdt, env);
    if (this.prev) this.prev.update(wdt, env);
    for (const f of this.fx) f.update(dt, env);
    this.fx = this.fx.filter((f) => !f.dead);
    for (const v of this.visitors) v.update(dt, env);
    this.visitors = this.visitors.filter((v) => !v.dead);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.prev && this.trans < 1) {
      this.trans = Math.min(1, this.trans + dt / 1.1);
      this.prev.draw(ctx, env);
      const maxR = Math.hypot(Math.max(this.origin.x, env.w - this.origin.x), Math.max(this.origin.y, env.h - this.origin.y));
      const r = easeInOut(this.trans) * maxR;
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.origin.x, this.origin.y, Math.max(0.1, r), 0, Math.PI * 2);
      ctx.clip();
      this.world.draw(ctx, env);
      ctx.restore();
      // a soft ring on the wipe edge
      ctx.save();
      ctx.globalAlpha = 0.5 * (1 - this.trans);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = env.u * 0.02;
      ctx.beginPath();
      ctx.arc(this.origin.x, this.origin.y, Math.max(0.1, r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (this.trans >= 1) this.prev = null;
    } else {
      this.prev = null;
      this.world.draw(ctx, env);
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawKnobFx(ctx, dt);
    for (const v of this.visitors) v.draw(ctx, env);
    for (const f of this.fx) f.draw(ctx, env);
  };

  /** Watch the frame rate and lower the canvas resolution while it stays low. */
  private govern(now: number) {
    const g = this.gov;
    if (g.done) return;
    // Only judge steady frames: not during a world change, in a hidden tab or across a stall.
    if (this.prev || document.hidden || now - this.last > 250) {
      g.t0 = 0;
      return;
    }
    if (!g.t0) {
      g.t0 = now;
      g.frames = 0;
      return;
    }
    g.frames++;
    if (now - g.t0 < 1000) return;
    const fps = (g.frames * 1000) / (now - g.t0);
    g.t0 = 0;
    if (g.skip > 0) {
      g.skip--; // settling after a resize
      return;
    }
    if (g.checks > 0) {
      // Did fewer pixels help? Take the best of a couple of seconds: the scene may be getting busier.
      g.best = Math.max(g.best, fps);
      if (--g.checks > 0) return;
      if (g.best < g.before * 1.1) {
        // No, something else caps the frame rate (a 30 fps power saver, say): undo it, wait, maybe retry.
        this.dprCap = g.prevCap;
        this.resize();
        g.skip = 1;
        g.slow = -10;
        if (++g.fails >= 2) g.done = true;
        return;
      }
    }
    g.slow = fps < 48 ? g.slow + 1 : Math.min(g.slow, 0);
    if (g.slow < 2 || this.dpr <= MIN_DPR) return;
    Object.assign(g, { slow: 0, skip: 1, checks: 2, best: 0, before: fps, prevCap: this.dprCap });
    // Frame time grows with pixel count, so aim straight for about 55 fps.
    const next = this.dpr * clamp(Math.sqrt(fps / 55), 0.5, 0.85);
    // Exactly 1 is a fast path when scaling up to the screen: snap to it when close.
    this.dprCap = Math.max(MIN_DPR, Math.abs(next - 1) < 0.15 ? 1 : next);
    this.resize();
  }

  private bokehSprite(c: string) {
    let s = this.bokehSprites.get(c);
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = 128;
      const x = s.getContext('2d')!;
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, hexA(c, 0.6));
      g.addColorStop(1, hexA(c, 0));
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      this.bokehSprites.set(c, s);
    }
    return s;
  }

  private drawKnobFx(ctx: Ctx, dt: number) {
    const env = this.env;
    const fx = env.fx;
    const { w, h } = env;

    // Sky: day -> golden sunset -> starry night.
    const sunset = clamp(1 - Math.abs(fx.sky - 0.5) * 2);
    const night = clamp((fx.sky - 0.5) * 2);
    if (sunset > 0.01 || night > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      if (sunset > 0.01) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, `rgba(255,150,120,${sunset * 0.55})`);
        g.addColorStop(0.6, `rgba(255,190,140,${sunset * 0.4})`);
        g.addColorStop(1, `rgba(200,140,220,${sunset * 0.35})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      if (night > 0.01) {
        ctx.fillStyle = `rgba(50,55,130,${night * 0.62})`;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      if (night > 0.05) {
        ctx.fillStyle = '#FFFFFF';
        for (const s of this.stars) {
          ctx.globalAlpha = night * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(env.t * 1.7 + s.ph)));
          circle(ctx, s.x, s.y, s.r);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    // Space: drifting, dreamy bokeh and a soft haze.
    const space = clamp((fx.space - 0.3) / 0.7);
    if (space > 0.01) {
      // Near-white haze looks the same blended normally as screened, and is cheaper.
      ctx.save();
      const haze = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, Math.max(w, h));
      haze.addColorStop(0, `rgba(255,250,240,${space * 0.28})`);
      haze.addColorStop(1, 'rgba(255,250,240,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'screen';
      for (const b of this.bokeh) {
        b.y -= b.v * dt * env.fx.speed;
        if (b.y < -b.r) {
          b.y = h + b.r;
          b.x = Math.random() * w;
        }
        const x = b.x + Math.sin(env.t * 0.3 + b.ph) * b.r;
        ctx.globalAlpha = space * 0.32 * (0.6 + 0.4 * Math.sin(env.t + b.ph));
        ctx.drawImage(this.bokehSprite(b.c), x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      ctx.restore();
    }

    // Band: soft coloured spotlights that swing with the beat.
    if (fx.band > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const base = w * (0.2 + i * 0.3);
        const ang = Math.sin(env.t * 0.9 + i * 2.1) * 0.5;
        const len = h * 1.1;
        const spread = 0.22;
        const c = NOTE_COLORS[(i * 2 + env.beatCount) % 5];
        const a = fx.band * (0.16 + 0.12 * Math.min(1, env.beat));
        const g = ctx.createLinearGradient(base, 0, base + Math.sin(ang) * len, Math.cos(ang) * len);
        g.addColorStop(0, hexA(c, a));
        g.addColorStop(1, hexA(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(base, -10);
        ctx.lineTo(base + Math.sin(ang - spread) * len, Math.cos(ang - spread) * len);
        ctx.lineTo(base + Math.sin(ang + spread) * len, Math.cos(ang + spread) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Sparkle: glitter twinkling all over.
    const sp = clamp((fx.sparkle - 0.35) / 0.65);
    const n = Math.round(sp * this.glitter.length);
    if (n > 0) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < n; i++) {
        const g = this.glitter[i];
        const tw = Math.max(0, Math.sin(env.t * 2.4 + g.ph));
        if (tw < 0.05) continue;
        ctx.globalAlpha = tw * (0.5 + sp * 0.5);
        sparklePath(ctx, g.x, g.y, g.r * (0.5 + tw));
        ctx.fill();
      }
      ctx.restore();
    }

    // Whoosh: streaks of wind, blowing the way the stick is pushed.
    const gust = Math.abs(env.lean);
    const dir = Math.sign(env.lean) || 1;
    if (gust > 0.05 && Math.random() < gust * 0.6) {
      this.gusts.push({ x: dir > 0 ? -100 : w + 100, y: Math.random() * env.floor, len: (60 + Math.random() * 120) * dir, v: (900 + Math.random() * 600) * dir });
    }
    if (this.gusts.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      for (const gu of this.gusts) {
        gu.x += gu.v * dt;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(gu.x, gu.y);
        ctx.quadraticCurveTo(gu.x + gu.len * 0.5, gu.y - 8, gu.x + gu.len, gu.y);
        ctx.stroke();
      }
      ctx.restore();
      this.gusts = this.gusts.filter((g) => g.x < w + 300 && g.x > -300);
    }
  }
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}
