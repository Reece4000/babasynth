// More characters, drawn to the same rules as critters.ts: around (0,0) at size
// `s`, facing right, feet roughly at y = s.

import { INK, circle, ellipse, face, sideFace, type Ctx } from './draw';
import type { Pose } from './critters';
import { TAU, lerp, shade } from './util';

const LINE = 'rgba(70,40,80,0.16)';

function edge(ctx: Ctx, s: number) {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
}

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  ctx.fillStyle = fill;
  ellipse(ctx, x, y, rx, ry, rot);
  ctx.fill();
}

/** A small mouth for muzzles: a smile, or an open "o" when singing. */
function muzzleMouth(ctx: Ctx, x: number, y: number, s: number, m: number) {
  if (m > 0.12) blob(ctx, x, y + s * 0.03, s * 0.08, s * (0.03 + m * 0.09), INK);
  else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.035;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x - s * 0.06, y - s * 0.01, s * 0.06, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.arc(x + s * 0.06, y - s * 0.01, s * 0.06, 0.9 * Math.PI, 0.1 * Math.PI, true);
    ctx.stroke();
  }
}

export function penguin(ctx: Ctx, s: number, p: Pose) {
  const flap = p.flap ?? 0;
  const st = Math.sin(p.step ?? 0) * 0.06;
  blob(ctx, -s * 0.22, s * (0.92 - Math.max(0, st)), s * 0.2, s * 0.09, '#FFA53A');
  blob(ctx, s * 0.22, s * (0.92 + Math.min(0, st)), s * 0.2, s * 0.09, '#FFA53A');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * s * 0.52, -s * 0.02);
    ctx.rotate(side * (-0.25 - flap * 0.9));
    blob(ctx, 0, s * 0.28, s * 0.12, s * 0.36, '#3B4C73');
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, '#5A70A0');
  g.addColorStop(1, '#41547F');
  blob(ctx, 0, s * 0.02, s * 0.6, s * 0.9, g);
  edge(ctx, s);
  blob(ctx, 0, s * 0.3, s * 0.43, s * 0.56, '#FFFFFF');
  blob(ctx, -s * 0.2, -s * 0.34, s * 0.27, s * 0.27, '#FFFFFF');
  blob(ctx, s * 0.2, -s * 0.34, s * 0.27, s * 0.27, '#FFFFFF');
  face(ctx, 0, -s * 0.34, s * 0.62, { blink: p.blink, sleep: p.sleep, gap: 0.36, eye: 0.13, noMouth: true });
  const m = p.mouth ?? 0;
  ctx.fillStyle = '#FFA53A';
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, -s * 0.25);
  ctx.quadraticCurveTo(0, -s * 0.34, s * 0.12, -s * 0.25);
  ctx.quadraticCurveTo(0, -s * (0.1 - m * 0.02), -s * 0.12, -s * 0.25);
  ctx.fill();
  if (m > 0.1) {
    ctx.fillStyle = '#E8862A';
    ctx.beginPath();
    ctx.moveTo(-s * 0.09, -s * (0.2 - m * 0.04));
    ctx.quadraticCurveTo(0, -s * (0.02 - m * 0.12), s * 0.09, -s * (0.2 - m * 0.04));
    ctx.closePath();
    ctx.fill();
  }
}

export function fox(ctx: Ctx, s: number, p: Pose) {
  const c = '#FF9A4A';
  // tail, sweeping up behind
  ctx.save();
  ctx.translate(-s * 0.5, s * 0.3);
  ctx.rotate(-0.55 + Math.sin(p.t * 2.4) * 0.14 + (p.flap ?? 0) * 0.3);
  blob(ctx, -s * 0.42, 0, s * 0.5, s * 0.24, shade(c, -0.06));
  edge(ctx, s);
  blob(ctx, -s * 0.76, 0, s * 0.18, s * 0.15, '#FFF6EA');
  ctx.restore();
  // legs
  ctx.strokeStyle = '#6B4334';
  ctx.lineWidth = s * 0.13;
  ctx.lineCap = 'round';
  [-0.3, -0.08, 0.2, 0.4].forEach((lx, i) => {
    const sw = Math.sin((p.step ?? 0) + i * Math.PI) * s * 0.12;
    ctx.beginPath();
    ctx.moveTo(lx * s, s * 0.5);
    ctx.lineTo(lx * s + sw, s * 0.86);
    ctx.stroke();
  });
  blob(ctx, 0, s * 0.3, s * 0.56, s * 0.36, c);
  edge(ctx, s);
  blob(ctx, s * 0.26, s * 0.42, s * 0.24, s * 0.22, '#FFF6EA');
  // head
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(c, -0.08);
    ctx.beginPath();
    ctx.moveTo(s * 0.34 + side * s * 0.12, -s * 0.5);
    ctx.lineTo(s * 0.34 + side * s * 0.4, -s * 0.98);
    ctx.lineTo(s * 0.34 + side * s * 0.46, -s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6B4334';
    ctx.beginPath();
    ctx.moveTo(s * 0.34 + side * s * 0.33, -s * 0.8);
    ctx.lineTo(s * 0.34 + side * s * 0.4, -s * 0.98);
    ctx.lineTo(s * 0.34 + side * s * 0.425, -s * 0.76);
    ctx.closePath();
    ctx.fill();
  }
  blob(ctx, s * 0.34, -s * 0.24, s * 0.5, s * 0.42, c);
  edge(ctx, s);
  ctx.save();
  ellipse(ctx, s * 0.34, -s * 0.24, s * 0.5, s * 0.42);
  ctx.clip();
  blob(ctx, s * 0.06, s * 0.02, s * 0.27, s * 0.26, '#FFF6EA', 0.4);
  blob(ctx, s * 0.62, s * 0.02, s * 0.27, s * 0.26, '#FFF6EA', -0.4);
  ctx.restore();
  face(ctx, s * 0.34, -s * 0.28, s * 0.58, { blink: p.blink, sleep: p.sleep, noMouth: true });
  blob(ctx, s * 0.34, -s * 0.12, s * 0.07, s * 0.05, INK);
  muzzleMouth(ctx, s * 0.34, -s * 0.03, s * 0.8, p.mouth ?? 0);
}

export function cub(ctx: Ctx, s: number, p: Pose) {
  const c = '#FFB24D';
  const stripe = '#C8702B';
  ctx.strokeStyle = c;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.14;
  ctx.beginPath();
  ctx.moveTo(-s * 0.6, s * 0.2);
  ctx.quadraticCurveTo(-s * 1.05, s * 0.1, -s * 0.95 + Math.sin(p.t * 2.2) * s * 0.1, -s * 0.36);
  ctx.stroke();
  ctx.strokeStyle = shade(c, -0.1);
  ctx.lineWidth = s * 0.2;
  [-0.38, -0.14, 0.18, 0.4].forEach((lx, i) => {
    const sw = Math.sin((p.step ?? 0) + i * Math.PI) * s * 0.12;
    ctx.beginPath();
    ctx.moveTo(lx * s, s * 0.45);
    ctx.lineTo(lx * s + sw, s * 0.82);
    ctx.stroke();
  });
  blob(ctx, 0, s * 0.18, s * 0.68, s * 0.42, c);
  edge(ctx, s);
  ctx.strokeStyle = stripe;
  ctx.lineWidth = s * 0.08;
  for (const x of [-0.42, -0.2, 0.02]) {
    ctx.beginPath();
    ctx.moveTo(x * s, -s * 0.17);
    ctx.quadraticCurveTo((x + 0.05) * s, 0, x * s, s * 0.14);
    ctx.stroke();
  }
  // head
  for (const x of [0.12, 0.76]) {
    blob(ctx, x * s, -s * 0.62, s * 0.17, s * 0.17, c);
    edge(ctx, s);
    blob(ctx, x * s, -s * 0.6, s * 0.09, s * 0.09, '#FFE3C2');
  }
  blob(ctx, s * 0.44, -s * 0.24, s * 0.5, s * 0.46, c);
  edge(ctx, s);
  ctx.strokeStyle = stripe;
  ctx.lineWidth = s * 0.06;
  for (const [x0, y0, x1, y1] of [[0.44, -0.68, 0.44, -0.52], [0.3, -0.66, 0.34, -0.54], [0.58, -0.66, 0.54, -0.54], [-0.03, -0.24, 0.08, -0.22], [0.91, -0.24, 0.8, -0.22]]) {
    ctx.beginPath();
    ctx.moveTo(x0 * s, y0 * s);
    ctx.lineTo(x1 * s, y1 * s);
    ctx.stroke();
  }
  blob(ctx, s * 0.44, -s * 0.06, s * 0.25, s * 0.18, '#FFF6EA');
  face(ctx, s * 0.44, -s * 0.28, s * 0.62, { blink: p.blink, sleep: p.sleep, noMouth: true });
  blob(ctx, s * 0.44, -s * 0.14, s * 0.07, s * 0.05, '#C8576A');
  muzzleMouth(ctx, s * 0.44, -s * 0.05, s * 0.85, p.mouth ?? 0);
}

export function parrot(ctx: Ctx, s: number, p: Pose, color = '#FF6B6B') {
  const flap = p.flap ?? 0;
  // tail
  for (const [c, a] of [['#4CB8F5', 0.16], ['#FFD15C', -0.02], [shade(color, -0.12), -0.2]] as const) {
    ctx.save();
    ctx.translate(-s * 0.12, s * 0.42);
    ctx.rotate(a + 0.2);
    blob(ctx, 0, s * 0.5, s * 0.1, s * 0.52, c);
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, -s * 0.8, 0, s * 0.7);
  g.addColorStop(0, shade(color, 0.12));
  g.addColorStop(1, color);
  blob(ctx, 0, s * 0.08, s * 0.44, s * 0.62, g, 0.12);
  edge(ctx, s);
  // head
  blob(ctx, s * 0.12, -s * 0.48, s * 0.4, s * 0.38, g);
  edge(ctx, s);
  blob(ctx, s * 0.24, -s * 0.46, s * 0.22, s * 0.2, '#FFF6EA');
  sideFace(ctx, s * 0.24, -s * 0.52, s * 0.5, { blink: p.blink, sleep: p.sleep });
  // hooked beak
  const m = p.mouth ?? 0;
  ctx.fillStyle = '#4A3B44';
  ctx.beginPath();
  ctx.moveTo(s * 0.44, -s * (0.42 - m * 0.06));
  ctx.quadraticCurveTo(s * 0.7, -s * (0.36 - m * 0.1), s * 0.5, -s * (0.24 - m * 0.16));
  ctx.lineTo(s * 0.4, -s * 0.32);
  ctx.fill();
  ctx.fillStyle = '#FFC24D';
  ctx.beginPath();
  ctx.moveTo(s * 0.42, -s * 0.62);
  ctx.quadraticCurveTo(s * 0.88, -s * 0.62, s * 0.72, -s * (0.24 + m * 0.04));
  ctx.quadraticCurveTo(s * 0.66, -s * 0.42, s * 0.42, -s * 0.38);
  ctx.closePath();
  ctx.fill();
  edge(ctx, s);
  // wing
  ctx.save();
  ctx.translate(-s * 0.16, -s * 0.12);
  ctx.rotate(0.3 + Math.max(0, flap) * 1.5);
  blob(ctx, 0, s * 0.34, s * 0.24, s * 0.44, '#4CB8F5');
  blob(ctx, 0, s * 0.24, s * 0.22, s * 0.32, '#FFD15C');
  blob(ctx, 0, s * 0.12, s * 0.21, s * 0.24, shade(color, -0.1));
  ctx.restore();
}

/** A monkey on the end of a vine: one arm up, the rest of it enjoying the ride. */
export function monkey(ctx: Ctx, s: number, p: Pose) {
  const fur = '#A9714B';
  const skin = '#F6D3AE';
  ctx.strokeStyle = fur;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.17;
  const kick = Math.sin(p.t * 6) * 0.12;
  for (const [x0, y0, cx, cy, x1, y1] of [
    [0.2, 0.05, 0.38, -0.5, 0.06, -1.12], // the arm that's holding on
    [-0.26, 0.1, -0.7, 0.1, -0.78, -0.2 + kick],
    [-0.14, 0.62, -0.4, 0.9, -0.5 + kick, 1.02],
    [0.16, 0.62, 0.36, 0.92, 0.16 + kick, 1.1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0 * s, y0 * s);
    ctx.quadraticCurveTo(cx * s, cy * s, x1 * s, y1 * s);
    ctx.stroke();
  }
  ctx.lineWidth = s * 0.09;
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, s * 0.6);
  ctx.bezierCurveTo(-s * 0.9, s * 0.9, -s * 1.1, s * 0.3, -s * 0.76, s * (0.34 + kick * 0.5));
  ctx.stroke();
  blob(ctx, 0, s * 0.32, s * 0.34, s * 0.42, fur);
  blob(ctx, 0, s * 0.38, s * 0.2, s * 0.28, skin);
  for (const side of [-1, 1]) {
    blob(ctx, side * s * 0.46, -s * 0.36, s * 0.16, s * 0.17, fur);
    blob(ctx, side * s * 0.46, -s * 0.36, s * 0.09, s * 0.1, skin);
  }
  blob(ctx, 0, -s * 0.38, s * 0.46, s * 0.44, fur);
  edge(ctx, s);
  blob(ctx, -s * 0.16, -s * 0.42, s * 0.21, s * 0.21, skin);
  blob(ctx, s * 0.16, -s * 0.42, s * 0.21, s * 0.21, skin);
  blob(ctx, 0, -s * 0.22, s * 0.31, s * 0.21, skin);
  face(ctx, 0, -s * 0.36, s * 0.58, { blink: p.blink, sleep: p.sleep, mouth: p.mouth, gap: 0.3 });
}

/** The Jungle's hero, sitting face-on. `raise` lifts the trunk: 0 at rest, 1 trumpeting. */
export function elephant(ctx: Ctx, s: number, p: Pose, raise: number) {
  const c = '#A9B7D4';
  const dark = '#8E9DBF';
  const pink = '#F7C3CF';
  // body and feet
  blob(ctx, 0, s * 0.42, s * 0.66, s * 0.56, dark);
  edge(ctx, s);
  for (const side of [-1, 1]) {
    blob(ctx, side * s * 0.42, s * 0.82, s * 0.27, s * 0.2, c);
    edge(ctx, s);
    for (let i = -1; i <= 1; i++) blob(ctx, side * s * 0.42 + i * s * 0.12, s * 0.9, s * 0.05, s * 0.04, '#F2F5FC');
  }
  // ears
  const flap = (p.flap ?? 0) * 0.12 + Math.sin(p.t * 1.6) * 0.04;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * s * 0.4, -s * 0.3);
    ctx.scale(1 + flap, 1);
    ctx.rotate(side * (0.16 + flap * 0.5));
    blob(ctx, side * s * 0.36, 0, s * 0.42, s * 0.5, c);
    edge(ctx, s);
    blob(ctx, side * s * 0.38, s * 0.02, s * 0.28, s * 0.36, pink);
    ctx.restore();
  }
  // head
  const g = ctx.createRadialGradient(-s * 0.15, -s * 0.6, s * 0.1, 0, -s * 0.25, s * 0.75);
  g.addColorStop(0, '#C9D4EA');
  g.addColorStop(1, c);
  blob(ctx, 0, -s * 0.26, s * 0.55, s * 0.54, g);
  edge(ctx, s);
  // a tuft
  ctx.strokeStyle = dark;
  ctx.lineWidth = s * 0.04;
  ctx.lineCap = 'round';
  for (const x of [-0.06, 0, 0.06]) {
    ctx.beginPath();
    ctx.moveTo(x * s, -s * 0.78);
    ctx.quadraticCurveTo(x * 1.6 * s, -s * 0.9, x * 2.6 * s, -s * 0.92);
    ctx.stroke();
  }
  face(ctx, 0, -s * 0.36, s * 0.72, { blink: p.blink, sleep: p.sleep, gap: 0.4, noMouth: true });
  const m = p.mouth ?? 0;
  if (m > 0.1) blob(ctx, s * 0.02, s * 0.12, s * 0.13, s * (0.04 + m * 0.09), INK);
  // trunk
  const sway = Math.sin(p.t * 1.3) * 0.04;
  const pts = [
    [0, -0.16],
    [lerp(-0.02, -0.26, raise), lerp(0.22, 0.16, raise)],
    [lerp(-0.1 + sway, -0.72, raise), lerp(0.62, 0.02, raise)],
    [lerp(-0.34 + sway, -0.66, raise), lerp(0.56, -0.62, raise)],
  ];
  const at = (t: number, k: number) => {
    const u = 1 - t;
    return s * (u * u * u * pts[0][k] + 3 * u * u * t * pts[1][k] + 3 * u * t * t * pts[2][k] + t * t * t * pts[3][k]);
  };
  for (const [grow, fill] of [[0.022, 'rgba(110,125,165,0.5)'], [0, '#B9C6E0']] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const r = s * (0.15 - t * 0.065 + grow);
      const x = at(t, 0);
      const y = at(t, 1);
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(110,125,165,0.45)';
  ctx.lineWidth = s * 0.018;
  for (const t of [0.35, 0.5, 0.65, 0.8]) {
    const x = at(t, 0);
    const y = at(t, 1);
    const a = Math.atan2(at(t + 0.03, 1) - y, at(t + 0.03, 0) - x);
    const r = s * (0.15 - t * 0.065) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * r, y - Math.cos(a) * r);
    ctx.lineTo(x - Math.sin(a) * r, y + Math.cos(a) * r);
    ctx.stroke();
  }
}

export function snowman(ctx: Ctx, s: number, p: Pose, wave: number) {
  const snow = (x: number, y: number, r: number) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.7, '#F1F6FF');
    g.addColorStop(1, '#D3E1F6');
    ctx.fillStyle = g;
    circle(ctx, x, y, r);
    ctx.fill();
  };
  // twig arms
  ctx.strokeStyle = '#8C6A4F';
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * s * 0.4, s * 0.06);
    ctx.rotate(side * (-0.5 - (side < 0 ? wave * 0.9 : wave * 0.3)));
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * s * 0.46, -s * 0.04);
    ctx.moveTo(side * s * 0.34, -s * 0.03);
    ctx.lineTo(side * s * 0.46, -s * 0.16);
    ctx.stroke();
    ctx.restore();
  }
  snow(0, s * 0.55, s * 0.5);
  snow(0, -s * 0.02, s * 0.37);
  for (const y of [0.02, 0.18, 0.46, 0.64]) blob(ctx, 0, y * s, s * 0.035, s * 0.035, '#4A3B5C');
  snow(0, -s * 0.52, s * 0.33);
  // scarf
  ctx.fillStyle = '#FF6B6B';
  ctx.beginPath();
  ctx.roundRect(-s * 0.3, -s * 0.31, s * 0.6, s * 0.13, s * 0.06);
  ctx.fill();
  ctx.save();
  ctx.translate(s * 0.17, -s * 0.22);
  ctx.rotate(-0.12 + Math.sin(p.t * 2) * 0.07);
  ctx.beginPath();
  ctx.roundRect(-s * 0.07, 0, s * 0.14, s * 0.36, s * 0.04);
  ctx.fill();
  ctx.fillStyle = '#FFE3E3';
  ctx.fillRect(-s * 0.07, s * 0.2, s * 0.14, s * 0.05);
  ctx.restore();
  // hat
  ctx.fillStyle = '#4A3B5C';
  ctx.save();
  ctx.translate(0, -s * 0.78);
  ctx.rotate(-0.08);
  ctx.beginPath();
  ctx.roundRect(-s * 0.3, -s * 0.03, s * 0.6, s * 0.08, s * 0.04);
  ctx.roundRect(-s * 0.2, -s * 0.32, s * 0.4, s * 0.32, s * 0.05);
  ctx.fill();
  ctx.fillStyle = '#5AA8E8';
  ctx.fillRect(-s * 0.2, -s * 0.1, s * 0.4, s * 0.07);
  ctx.restore();
  face(ctx, 0, -s * 0.56, s * 0.42, { blink: p.blink, sleep: p.sleep, mouth: p.mouth });
  // carrot
  ctx.fillStyle = '#FF9A3D';
  ctx.beginPath();
  ctx.moveTo(-s * 0.03, -s * 0.58);
  ctx.lineTo(-s * 0.27, -s * 0.5);
  ctx.lineTo(-s * 0.02, -s * 0.49);
  ctx.closePath();
  ctx.fill();
}

export function turtle(ctx: Ctx, s: number, p: Pose, color: string) {
  const skin = '#A8E0A0';
  const row = Math.sin(p.t * 3) * 0.5;
  for (const [x, y, len] of [[0.35, 0.18, 0.5], [-0.4, 0.2, 0.34]]) {
    ctx.save();
    ctx.translate(x * s, y * s);
    ctx.rotate(0.9 + row * (x > 0 ? 1 : -0.7));
    blob(ctx, len * s * 0.5, 0, len * s * 0.6, s * 0.13, shade(skin, -0.08));
    ctx.restore();
  }
  blob(ctx, s * 0.84, -s * 0.12, s * 0.3, s * 0.26, skin);
  edge(ctx, s);
  sideFace(ctx, s * 0.92, -s * 0.18, s * 0.5, { blink: p.blink, sleep: p.sleep });
  const m = p.mouth ?? 0;
  blob(ctx, s * 1.05, -s * 0.02, s * 0.04, s * (0.015 + m * 0.06), INK);
  const g = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.3);
  g.addColorStop(0, shade(color, 0.2));
  g.addColorStop(1, shade(color, -0.12));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-s * 0.75, s * 0.18);
  ctx.bezierCurveTo(-s * 0.7, -s * 0.8, s * 0.7, -s * 0.8, s * 0.72, s * 0.18);
  ctx.quadraticCurveTo(0, s * 0.36, -s * 0.75, s * 0.18);
  ctx.fill();
  edge(ctx, s);
  ctx.fillStyle = shade(color, 0.42);
  for (const [x, y, r] of [[0, -0.24, 0.17], [-0.36, -0.1, 0.13], [0.36, -0.1, 0.13], [-0.18, 0.06, 0.1], [0.18, 0.06, 0.1]]) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo((x + Math.cos((i / 6) * TAU) * r) * s, (y + Math.sin((i / 6) * TAU) * r * 0.85) * s);
    ctx.closePath();
    ctx.fill();
  }
}

/** Big enough to fill the sea. `s` is half its length. */
export function whale(ctx: Ctx, s: number, p: Pose) {
  const c = '#4E7FC4';
  // tail
  ctx.save();
  ctx.translate(-s * 0.82, -s * 0.06);
  ctx.rotate(Math.sin(p.t * 1.6) * 0.18 - 0.2);
  ctx.fillStyle = shade(c, -0.1);
  ctx.beginPath();
  ctx.moveTo(s * 0.14, s * 0.06);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.02, -s * 0.3, -s * 0.26);
  ctx.quadraticCurveTo(-s * 0.16, -s * 0.24, -s * 0.12, -s * 0.12);
  ctx.quadraticCurveTo(-s * 0.02, -s * 0.28, s * 0.06, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.12, -s * 0.1, s * 0.14, s * 0.06);
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(0, -s * 0.45, 0, s * 0.42);
  g.addColorStop(0, '#6E9EDE');
  g.addColorStop(1, c);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-s * 0.95, -s * 0.04);
  ctx.bezierCurveTo(-s * 0.5, -s * 0.5, s * 0.4, -s * 0.56, s * 0.86, -s * 0.2);
  ctx.bezierCurveTo(s * 1.06, s * 0.02, s * 0.9, s * 0.36, s * 0.4, s * 0.38);
  ctx.bezierCurveTo(-s * 0.2, s * 0.42, -s * 0.6, s * 0.16, -s * 0.95, -s * 0.04);
  ctx.fill();
  ctx.save();
  ctx.clip();
  blob(ctx, s * 0.42, s * 0.42, s * 0.76, s * 0.34, '#E8F3FF');
  ctx.strokeStyle = 'rgba(110,150,205,0.4)';
  ctx.lineWidth = s * 0.012;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(s * 0.42, s * 0.42, s * (0.7 - i * 0.02), s * (0.28 - i * 0.04), 0, Math.PI, TAU);
    ctx.stroke();
  }
  for (const [x, y, r] of [[-0.3, -0.2, 0.03], [-0.16, -0.3, 0.02], [0.1, -0.34, 0.03], [-0.46, -0.08, 0.02]]) blob(ctx, x * s, y * s, r * s, r * s, 'rgba(255,255,255,0.35)');
  ctx.restore();
  // flipper
  ctx.save();
  ctx.translate(s * 0.16, s * 0.18);
  ctx.rotate(0.7 + Math.sin(p.t * 1.6 + 1) * 0.25);
  blob(ctx, s * 0.02, s * 0.18, s * 0.1, s * 0.24, shade(c, -0.12), 0.2);
  ctx.restore();
  sideFace(ctx, s * 0.58, -s * 0.08, s * 0.38, { blink: p.blink, sleep: p.sleep });
  const m = p.mouth ?? 0;
  if (m > 0.1) blob(ctx, s * 0.86, s * 0.1, s * 0.05, s * (0.02 + m * 0.05), INK);
  else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.016;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(s * 0.8, s * 0.04, s * 0.1, 0.12 * Math.PI, 0.72 * Math.PI);
    ctx.stroke();
  }
}

export function snail(ctx: Ctx, s: number, p: Pose, tucked: number, color = '#FF9F7A') {
  const out = 1 - tucked;
  ctx.fillStyle = '#F2D3A8';
  ctx.beginPath();
  ctx.moveTo(-s * 0.9, s * 0.95);
  ctx.quadraticCurveTo(-s * 0.4, s * 0.6, s * 0.3 * out, s * 0.62);
  ctx.quadraticCurveTo(s * (0.2 + 0.5 * out), s * 0.6, s * (0.2 + 0.56 * out), s * (0.6 - 0.6 * out));
  ctx.quadraticCurveTo(s * (0.3 + 0.86 * out), s * (0.6 - 0.62 * out), s * (0.3 + 0.8 * out), s * 0.7);
  ctx.quadraticCurveTo(s * (0.3 + 0.6 * out), s * 0.98, 0, s * 0.95);
  ctx.closePath();
  ctx.fill();
  if (out > 0.4) {
    ctx.strokeStyle = '#F2D3A8';
    ctx.lineWidth = s * 0.08;
    ctx.lineCap = 'round';
    for (const x of [0.78, 1]) {
      ctx.beginPath();
      ctx.moveTo(x * s * out, s * 0.1);
      ctx.lineTo((x + 0.06 + Math.sin(p.t * 2 + x * 5) * 0.03) * s * out, -s * 0.22);
      ctx.stroke();
      blob(ctx, (x + 0.06) * s * out, -s * 0.24, s * 0.08, s * 0.08, INK);
    }
    blob(ctx, s * 0.84 * out, s * 0.4, s * 0.09, s * 0.05, 'rgba(255,110,140,0.4)');
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.arc(s * 0.96 * out, s * 0.3, s * 0.09, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(-s * 0.3, -s * 0.1, s * 0.1, -s * 0.1, s * 0.15, s * 0.75);
  g.addColorStop(0, shade(color, 0.3));
  g.addColorStop(1, color);
  blob(ctx, -s * 0.1, s * 0.15, s * 0.64, s * 0.64, g);
  edge(ctx, s);
  ctx.strokeStyle = shade(color, -0.22);
  ctx.lineWidth = s * 0.08;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU * 1.9;
    const r = s * 0.5 * (1 - i / 44);
    ctx.lineTo(-s * 0.1 + Math.cos(a) * r, s * 0.15 + Math.sin(a) * r);
  }
  ctx.stroke();
}

export function bee(ctx: Ctx, s: number, p: Pose) {
  const f = Math.sin(p.t * 60);
  ctx.globalAlpha = 0.75;
  blob(ctx, -s * 0.12, -s * 0.5, s * 0.22, s * (0.3 + f * 0.1), '#FFFFFF', -0.4);
  blob(ctx, s * 0.16, -s * 0.5, s * 0.2, s * (0.28 - f * 0.1), '#FFFFFF', 0.3);
  ctx.globalAlpha = 1;
  blob(ctx, 0, 0, s * 0.56, s * 0.4, '#FFD043');
  ctx.save();
  ellipse(ctx, 0, 0, s * 0.56, s * 0.4);
  ctx.clip();
  ctx.fillStyle = '#4A3B44';
  ctx.fillRect(-s * 0.34, -s, s * 0.15, s * 2);
  ctx.fillRect(-s * 0.04, -s, s * 0.15, s * 2);
  ctx.restore();
  sideFace(ctx, s * 0.32, -s * 0.06, s * 0.5, { blink: p.blink });
}

/** Wings, seen from the front, with a small smiling face. */
export function butterfly(ctx: Ctx, s: number, color: string, flap: number, mouth = 0, sleep = 0) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * (0.3 + flap * 0.7), 1);
    blob(ctx, s * 0.6, -s * 0.34, s * 0.58, s * 0.5, color, -0.4);
    blob(ctx, s * 0.46, s * 0.38, s * 0.4, s * 0.34, shade(color, 0.25), 0.5);
    blob(ctx, s * 0.68, -s * 0.4, s * 0.3, s * 0.24, shade(color, 0.4), -0.4);
    blob(ctx, s * 0.74, -s * 0.44, s * 0.11, s * 0.11, '#FFFFFF');
    ctx.restore();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * s * 0.05, -s * 0.5);
    ctx.quadraticCurveTo(side * s * 0.1, -s * 0.85, side * s * 0.28, -s * 0.9);
  }
  ctx.stroke();
  blob(ctx, 0, s * 0.18, s * 0.13, s * 0.46, '#5B4A6E');
  blob(ctx, 0, -s * 0.34, s * 0.24, s * 0.23, '#FFE6C7');
  face(ctx, 0, -s * 0.34, s * 0.34, { mouth, sleep });
}

export function tractor(ctx: Ctx, s: number, t: number, spin: number) {
  const bounce = Math.sin(t * 22) * s * 0.012;
  ctx.save();
  ctx.translate(0, bounce);
  ctx.fillStyle = '#5B4A52';
  ctx.fillRect(s * 0.62, -s * 0.72, s * 0.07, s * 0.4);
  // cab
  ctx.fillStyle = '#C94A40';
  ctx.beginPath();
  ctx.roundRect(-s * 0.62, -s * 1.02, s * 0.78, s * 0.12, s * 0.05);
  ctx.fill();
  ctx.fillStyle = '#BFE6F5';
  ctx.beginPath();
  ctx.roundRect(-s * 0.52, -s * 0.92, s * 0.58, s * 0.56, s * 0.05);
  ctx.fill();
  ctx.fillStyle = '#E85D4A';
  ctx.beginPath();
  ctx.roundRect(-s * 0.72, -s * 0.42, s * 1.6, s * 0.52, s * 0.14);
  ctx.fill();
  ctx.fillStyle = '#FFF1C9';
  circle(ctx, s * 0.82, -s * 0.2, s * 0.08);
  ctx.fill();
  ctx.restore();
  const wheel = (x: number, y: number, r: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin / r);
    blob(ctx, 0, 0, r, r, '#4A3B44');
    ctx.fillStyle = '#5B4A52';
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      ctx.fillRect(r * 0.82, -r * 0.12, r * 0.24, r * 0.24);
    }
    blob(ctx, 0, 0, r * 0.56, r * 0.56, '#FFD15C');
    blob(ctx, 0, 0, r * 0.2, r * 0.2, '#E0A93C');
    blob(ctx, r * 0.36, 0, r * 0.08, r * 0.08, '#E0A93C');
    ctx.restore();
  };
  wheel(-s * 0.42, s * 0.14, s * 0.46);
  wheel(s * 0.62, s * 0.3, s * 0.3);
}

export function trainEngine(ctx: Ctx, s: number, t: number, spin: number, mouth: number) {
  ctx.save();
  ctx.translate(0, Math.abs(Math.sin(t * 9)) * -s * 0.02);
  ctx.fillStyle = '#4A3B5C';
  ctx.beginPath();
  ctx.roundRect(s * 0.46, -s * 0.86, s * 0.2, s * 0.36, s * 0.04);
  ctx.roundRect(s * 0.4, -s * 0.94, s * 0.32, s * 0.12, s * 0.05);
  ctx.fill();
  ctx.fillStyle = '#FFB547';
  ctx.beginPath();
  ctx.roundRect(-s * 0.06, -s * 0.64, s * 0.2, s * 0.2, s * 0.08);
  ctx.fill();
  ctx.fillStyle = '#4CB8F5';
  ctx.beginPath();
  ctx.roundRect(-s * 0.8, -s * 0.92, s * 0.62, s * 1, s * 0.09);
  ctx.fill();
  ctx.fillStyle = '#FF6B6B';
  ctx.beginPath();
  ctx.roundRect(-s * 0.86, -s * 1.02, s * 0.74, s * 0.15, s * 0.07);
  ctx.fill();
  ctx.fillStyle = '#E8F7FF';
  ctx.beginPath();
  ctx.roundRect(-s * 0.68, -s * 0.76, s * 0.38, s * 0.36, s * 0.06);
  ctx.fill();
  ctx.fillStyle = '#5FD3A0';
  ctx.beginPath();
  ctx.roundRect(-s * 0.22, -s * 0.52, s * 1, s * 0.6, s * 0.22);
  ctx.fill();
  blob(ctx, s * 0.76, -s * 0.22, s * 0.3, s * 0.31, '#FFF3DD');
  ctx.strokeStyle = '#FFB547';
  ctx.lineWidth = s * 0.05;
  ctx.stroke();
  face(ctx, s * 0.76, -s * 0.24, s * 0.4, { mouth, blink: 0 });
  ctx.fillStyle = '#4A3B5C';
  ctx.beginPath();
  ctx.roundRect(-s * 0.84, s * 0.04, s * 1.72, s * 0.13, s * 0.05);
  ctx.fill();
  ctx.restore();
  for (const [x, r, c] of [[-0.5, 0.27, '#FF6B6B'], [0.12, 0.2, '#FFB547'], [0.58, 0.2, '#FFB547']] as const) toyWheel(ctx, x * s, s * (0.42 - r) + s * 0.02, r * s, c, spin);
}

export function toyWheel(ctx: Ctx, x: number, y: number, r: number, color: string, spin: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin / r);
  blob(ctx, 0, 0, r, r, shade(color, -0.15));
  blob(ctx, 0, 0, r * 0.78, r * 0.78, color);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
    ctx.lineTo(-Math.cos(a) * r * 0.6, -Math.sin(a) * r * 0.6);
  }
  ctx.stroke();
  blob(ctx, 0, 0, r * 0.22, r * 0.22, '#FFFFFF');
  ctx.restore();
}

/** Points along +x, with a face in the porthole. */
export function rocket(ctx: Ctx, s: number, t: number, mouth: number) {
  const flame = 0.8 + Math.sin(t * 40) * 0.16;
  for (const [len, w, c] of [[0.95, 0.24, '#FF8A3D'], [0.62, 0.15, '#FFE07A']] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-s * 0.6, -w * s);
    ctx.quadraticCurveTo(-s * (0.7 + len * flame * 0.5), -w * s * 0.8, -s * (0.6 + len * flame), 0);
    ctx.quadraticCurveTo(-s * (0.7 + len * flame * 0.5), w * s * 0.8, -s * 0.6, w * s);
    ctx.fill();
  }
  ctx.fillStyle = '#FF6B6B';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, side * s * 0.26);
    ctx.quadraticCurveTo(-s * 0.5, side * s * 0.6, -s * 0.82, side * s * 0.56);
    ctx.lineTo(-s * 0.6, side * s * 0.18);
    ctx.fill();
  }
  const g = ctx.createLinearGradient(0, -s * 0.36, 0, s * 0.36);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, '#D5DCF2');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-s * 0.64, -s * 0.24);
  ctx.quadraticCurveTo(s * 0.4, -s * 0.52, s * 1, 0);
  ctx.quadraticCurveTo(s * 0.4, s * 0.52, -s * 0.64, s * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#FF6B6B';
  ctx.fillRect(s * 0.6, -s, s, s * 2);
  ctx.fillRect(-s * 0.62, -s, s * 0.14, s * 2);
  ctx.restore();
  blob(ctx, s * 0.14, 0, s * 0.25, s * 0.25, '#4CB8F5');
  blob(ctx, s * 0.14, 0, s * 0.2, s * 0.2, '#FFE9B8');
  face(ctx, s * 0.14, 0, s * 0.26, { mouth });
}
