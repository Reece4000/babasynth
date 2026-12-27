import { TAU } from './util';

export type Ctx = CanvasRenderingContext2D;

export const INK = '#3A2B48';
const BLUSH = 'rgba(255,110,140,0.38)';
const TONGUE = '#FF8BA0';

export interface FaceOpts {
  blink?: number; // 0 open .. 1 closed
  mouth?: number; // 0 smile .. 1 wide open (singing)
  sleep?: number; // > 0.5 = happy closed eyes
  lookX?: number;
  lookY?: number;
  blush?: boolean;
  ink?: string;
  gap?: number;
  eye?: number;
  noMouth?: boolean; // the character draws its own (beak, snout, muzzle)
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
}

export function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, r), 0, TAU);
}

/** The house face: two shiny eyes, rosy cheeks, a smile that sings. `s` ~ head radius. */
export function face(ctx: Ctx, x: number, y: number, s: number, o: FaceOpts = {}) {
  const ink = o.ink ?? INK;
  const gap = (o.gap ?? 0.36) * s;
  const er = (o.eye ?? 0.12) * s;
  const lx = (o.lookX ?? 0) * s * 0.07;
  const ly = (o.lookY ?? 0) * s * 0.05;
  const sleep = (o.sleep ?? 0) > 0.5;
  const m = sleep ? 0 : (o.mouth ?? 0);

  if (o.blush !== false) {
    ctx.fillStyle = BLUSH;
    ellipse(ctx, x - gap * 1.32, y + s * 0.17, s * 0.15, s * 0.085);
    ctx.fill();
    ellipse(ctx, x + gap * 1.32, y + s * 0.17, s * 0.15, s * 0.085);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const ex = x + side * gap + lx;
    const ey = y - s * 0.04 + ly;
    if (sleep) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = er * 0.55;
      ctx.beginPath();
      ctx.arc(ex, ey - er * 0.35, er * 0.95, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      continue;
    }
    const open = Math.max(0.1, 1 - (o.blink ?? 0));
    ctx.fillStyle = ink;
    ellipse(ctx, ex, ey, er * 0.9, er * 1.15 * open);
    ctx.fill();
    if (open > 0.6) {
      ctx.fillStyle = '#fff';
      circle(ctx, ex - er * 0.28, ey - er * 0.42, er * 0.34);
      ctx.fill();
      circle(ctx, ex + er * 0.3, ey + er * 0.35, er * 0.14);
      ctx.fill();
    }
  }

  if (o.noMouth) return;
  const my = y + s * 0.2;
  if (m > 0.18) {
    const w = s * (0.11 + 0.05 * m);
    const h = s * (0.04 + 0.13 * m);
    ctx.save();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(x, my + h * 0.3, w, h, 0, 0, TAU);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = TONGUE;
    ellipse(ctx, x, my + h * 1.05, w * 0.75, h * 0.6);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.strokeStyle = ink;
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.arc(x, my - s * 0.07, s * 0.11, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
}

/** One-eyed profile face for fish and birds, facing +x. */
export function sideFace(ctx: Ctx, x: number, y: number, s: number, o: FaceOpts = {}) {
  const ink = o.ink ?? INK;
  const er = s * 0.16;
  const sleep = (o.sleep ?? 0) > 0.5;
  if (o.blush !== false) {
    ctx.fillStyle = BLUSH;
    ellipse(ctx, x - s * 0.08, y + s * 0.3, s * 0.16, s * 0.09);
    ctx.fill();
  }
  if (sleep) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = er * 0.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y - er * 0.3, er * 0.9, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else {
    const open = Math.max(0.1, 1 - (o.blink ?? 0));
    ctx.fillStyle = ink;
    ellipse(ctx, x, y, er * 0.9, er * 1.1 * open);
    ctx.fill();
    if (open > 0.6) {
      ctx.fillStyle = '#fff';
      circle(ctx, x - er * 0.3, y - er * 0.4, er * 0.36);
      ctx.fill();
    }
  }
}

export function star(ctx: Ctx, x: number, y: number, r: number, inner = 0.5, points = 5, rot = -Math.PI / 2) {
  // Rounded star: curve through the outer points.
  ctx.beginPath();
  const n = points * 2;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const rr = i % 2 === 0 ? r : r * inner;
    const a = rot + (i / n) * TAU;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const next = mid(p, pts[(i + 1) % n]);
    if (i % 2 === 0) ctx.quadraticCurveTo(p[0], p[1], next[0], next[1]);
    else ctx.lineTo(next[0], next[1]);
  }
  ctx.closePath();
}

export function sparkle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
}

export function cloud(ctx: Ctx, x: number, y: number, s: number, fill: string, shadow: string) {
  ctx.fillStyle = shadow;
  cloudPath(ctx, x, y + s * 0.08, s);
  ctx.fill();
  ctx.fillStyle = fill;
  cloudPath(ctx, x, y, s);
  ctx.fill();
}

function cloudPath(ctx: Ctx, x: number, y: number, s: number) {
  // A union of puffs on a flat, rounded base.
  ctx.beginPath();
  const puffs: [number, number, number][] = [
    [-0.55, 0.08, 0.3],
    [-0.2, -0.14, 0.4],
    [0.25, -0.08, 0.45],
    [0.62, 0.1, 0.3],
  ];
  for (const [px, py, pr] of puffs) {
    ctx.moveTo(x + px * s + pr * s, y + py * s);
    ctx.arc(x + px * s, y + py * s, pr * s, 0, TAU);
  }
  ctx.roundRect(x - s * 0.85, y, s * 1.75, s * 0.4, s * 0.2);
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

export function musicNote(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ellipse(ctx, x, y, s * 0.32, s * 0.24, -0.4);
  ctx.fill();
  ctx.lineWidth = s * 0.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + s * 0.28, y - s * 0.05);
  ctx.lineTo(x + s * 0.28, y - s * 0.95);
  ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.7, x + s * 0.62, y - s * 0.45);
  ctx.stroke();
}

/** Paint something once onto its own canvas, at the screen's sharpness. */
export function paint(w: number, h: number, dpr: number, fn: (x: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  fn(x);
  return c;
}

const sprites = new Map<string, HTMLCanvasElement>();

/**
 * A drawing centred on (0,0) that reaches `r` in every direction, painted once
 * and stamped from then on. Lets a petal have gradients without costing a frame.
 */
export function stamp(ctx: Ctx, key: string, r: number, dpr: number, fn: (x: Ctx) => void) {
  const size = Math.ceil(r);
  const k = `${key}|${size}|${dpr}`;
  let c = sprites.get(k);
  if (!c) {
    if (sprites.size > 160) sprites.delete(sprites.keys().next().value!);
    c = paint(size * 2, size * 2, dpr, (x) => {
      x.translate(size, size);
      fn(x);
    });
    sprites.set(k, c);
  }
  ctx.drawImage(c, -size, -size, size * 2, size * 2);
}

/** A filled landscape ridge: two sines added together, from `base` down to `bottom`. */
export function ridge(ctx: Ctx, w: number, bottom: number, y: (x: number) => number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, bottom);
  for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, y(x));
  ctx.lineTo(w + 12, bottom);
  ctx.closePath();
  ctx.fill();
}

export function vertical(ctx: Ctx, y0: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

const glowSprites = new Map<string, HTMLCanvasElement>();

/** A soft round glow. Drawn from a cached sprite: a fresh gradient every frame is slow on CPU canvases. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 0.5) {
  if (alpha <= 0.002 || r <= 0) return;
  let s = glowSprites.get(color);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 128;
    const sx = s.getContext('2d')!;
    const g = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, color.startsWith('#') ? hexA(color, 1) : color);
    g.addColorStop(1, color.startsWith('#') ? hexA(color, 0) : 'rgba(255,255,255,0)');
    sx.fillStyle = g;
    sx.fillRect(0, 0, 128, 128);
    glowSprites.set(color, s);
  }
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = a;
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function leaf(ctx: Ctx, x: number, y: number, len: number, angle: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
  ctx.fill();
  ctx.restore();
}
