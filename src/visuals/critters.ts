// Hand-built characters. Each draws around (0,0) at size `s`, facing right,
// with its feet roughly at y = s. Shared look: soft shapes, a faint outline,
// shiny eyes and rosy cheeks.

import { INK, circle, ellipse, face, sideFace, type Ctx } from './draw';
import { TAU, shade } from './util';

export interface Pose {
  t: number;
  mouth?: number;
  blink?: number;
  sleep?: number;
  step?: number; // walking phase, radians
  flap?: number; // -1..1
}

const LINE = 'rgba(70,40,80,0.16)';

function outline(ctx: Ctx, s: number) {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
}

function legs(ctx: Ctx, s: number, step: number, color: string, xs: number[], top: number, len: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.08;
  ctx.lineCap = 'round';
  xs.forEach((lx, i) => {
    const sw = Math.sin(step + i * Math.PI) * s * 0.12;
    ctx.beginPath();
    ctx.moveTo(lx * s, top * s);
    ctx.lineTo(lx * s + sw, (top + len) * s);
    ctx.lineTo(lx * s + sw + s * 0.12, (top + len) * s);
    ctx.stroke();
  });
}

function beak(ctx: Ctx, x: number, y: number, s: number, open: number, color = '#FFA53A') {
  const o = open * 0.45;
  ctx.fillStyle = color;
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(-o);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.09);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.06, s * 0.26, s * 0.01);
  ctx.lineTo(0, s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.rotate(o);
  ctx.fillStyle = shade(color, -0.12);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.01);
  ctx.lineTo(s * 0.22, s * 0.02);
  ctx.quadraticCurveTo(s * 0.12, s * 0.1, 0, s * 0.09);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

export function hen(ctx: Ctx, s: number, p: Pose, sitting = false) {
  if (!sitting) legs(ctx, s, p.step ?? 0, '#F2A23A', [-0.15, 0.18], 0.55, 0.42);
  // tail
  ctx.fillStyle = '#F6EFE6';
  for (let i = 0; i < 3; i++) {
    ellipse(ctx, -s * 0.72, -s * (0.25 + i * 0.16), s * 0.3, s * 0.12, -0.7 + i * 0.35);
    ctx.fill();
    outline(ctx, s);
  }
  // body
  const g = ctx.createLinearGradient(0, -s * 0.7, 0, s * 0.7);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, '#EFE6DA');
  ctx.fillStyle = g;
  ellipse(ctx, 0, 0, s * 0.85, s * 0.66);
  ctx.fill();
  outline(ctx, s);
  // wing
  ctx.fillStyle = '#F3EADF';
  ellipse(ctx, -s * 0.12, s * 0.02, s * 0.42, s * 0.28, 0.25 + (p.flap ?? 0) * 0.5);
  ctx.fill();
  outline(ctx, s);
  // head
  ctx.fillStyle = '#FFFFFF';
  circle(ctx, s * 0.5, -s * 0.55, s * 0.38);
  ctx.fill();
  outline(ctx, s);
  // comb
  ctx.fillStyle = '#FF5D5D';
  [0.32, 0.5, 0.67].forEach((cx, i) => {
    circle(ctx, s * cx, -s * (0.95 - Math.abs(i - 1) * -0.03 + (i === 1 ? 0.06 : 0)), s * 0.12);
    ctx.fill();
  });
  // wattle
  ellipse(ctx, s * 0.8, -s * 0.36, s * 0.07, s * 0.11);
  ctx.fill();
  beak(ctx, s * 0.84, -s * 0.52, s, p.mouth ?? 0);
  sideFace(ctx, s * 0.6, -s * 0.62, s * 0.5, { blink: p.blink, sleep: p.sleep });
}

export function chick(ctx: Ctx, s: number, p: Pose) {
  legs(ctx, s, p.step ?? 0, '#F2A23A', [-0.18, 0.18], 0.5, 0.35);
  const g = ctx.createRadialGradient(-s * 0.15, -s * 0.25, s * 0.1, 0, 0, s * 0.7);
  g.addColorStop(0, '#FFE98A');
  g.addColorStop(1, '#FFCB3D');
  ctx.fillStyle = g;
  circle(ctx, 0, 0, s * 0.62);
  ctx.fill();
  outline(ctx, s);
  // tuft
  ctx.strokeStyle = '#FFC531';
  ctx.lineWidth = s * 0.07;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s * 0.06, -s * 0.6);
    ctx.quadraticCurveTo(i * s * 0.12, -s * 0.8, i * s * 0.2, -s * 0.78);
    ctx.stroke();
  }
  // wings
  ctx.fillStyle = '#FFC531';
  const f = (p.flap ?? 0) * 0.6;
  ellipse(ctx, -s * 0.56, s * 0.1, s * 0.12, s * 0.22, 0.5 + f);
  ctx.fill();
  ellipse(ctx, s * 0.56, s * 0.1, s * 0.12, s * 0.22, -0.5 - f);
  ctx.fill();
  face(ctx, 0, -s * 0.08, s * 0.5, { blink: p.blink, sleep: p.sleep, gap: 0.42, eye: 0.15, noMouth: true });
  // beak, front-on
  const m = p.mouth ?? 0;
  ctx.fillStyle = '#FF9F2E';
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, s * 0.03);
  ctx.lineTo(s * 0.08, s * 0.03);
  ctx.lineTo(0, s * (0.12 - m * 0.02));
  ctx.closePath();
  ctx.fill();
  if (m > 0.1) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.07, s * (0.07 + m * 0.06));
    ctx.lineTo(s * 0.07, s * (0.07 + m * 0.06));
    ctx.lineTo(0, s * (0.15 + m * 0.08));
    ctx.closePath();
    ctx.fill();
  }
}

export function egg(ctx: Ctx, s: number, crack: number, wobble: number) {
  ctx.save();
  ctx.rotate(wobble);
  const g = ctx.createLinearGradient(-s * 0.4, -s * 0.6, s * 0.4, s * 0.6);
  g.addColorStop(0, '#FFFBF2');
  g.addColorStop(1, '#F3E3C8');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.7);
  ctx.bezierCurveTo(s * 0.5, -s * 0.7, s * 0.56, s * 0.55, 0, s * 0.55);
  ctx.bezierCurveTo(-s * 0.56, s * 0.55, -s * 0.5, -s * 0.7, 0, -s * 0.7);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = '#F2D9AE';
  circle(ctx, -s * 0.15, -s * 0.2, s * 0.06);
  ctx.fill();
  circle(ctx, s * 0.18, s * 0.1, s * 0.08);
  ctx.fill();
  circle(ctx, -s * 0.05, s * 0.3, s * 0.05);
  ctx.fill();
  if (crack > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.04;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const n = Math.ceil(crack * 6);
    ctx.moveTo(-s * 0.42, -s * 0.05);
    for (let i = 1; i <= n; i++) ctx.lineTo(-s * 0.42 + i * s * 0.14, -s * 0.05 + (i % 2 ? -1 : 1) * s * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

export function sheep(ctx: Ctx, s: number, p: Pose) {
  legs(ctx, s, p.step ?? 0, '#5B4A52', [-0.35, -0.1, 0.2, 0.42], 0.4, 0.45);
  const puffs: [number, number, number][] = [
    [-0.5, 0, 0.36],
    [-0.2, -0.28, 0.38],
    [0.18, -0.28, 0.38],
    [0.45, 0.02, 0.34],
    [0.15, 0.2, 0.38],
    [-0.25, 0.2, 0.38],
  ];
  const fleece = (grow: number) => {
    ctx.beginPath();
    for (const [x, y, r] of puffs) {
      ctx.moveTo(x * s + (r + grow) * s, y * s);
      ctx.arc(x * s, y * s, (r + grow) * s, 0, TAU);
    }
    ctx.fill();
  };
  ctx.fillStyle = LINE;
  fleece(0.035);
  ctx.fillStyle = '#FFFDF7';
  fleece(0);
  // floppy ears sticking out sideways
  ctx.fillStyle = '#B9A39C';
  ellipse(ctx, s * 0.5, -s * 0.3, s * 0.17, s * 0.075, 0.35);
  ctx.fill();
  ellipse(ctx, s * 1.08, -s * 0.3, s * 0.17, s * 0.075, -0.35);
  ctx.fill();
  ctx.fillStyle = '#F2B7C1';
  ellipse(ctx, s * 0.5, -s * 0.3, s * 0.09, s * 0.035, 0.35);
  ctx.fill();
  ellipse(ctx, s * 1.08, -s * 0.3, s * 0.09, s * 0.035, -0.35);
  ctx.fill();
  // long, soft grey face
  const fg = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.15);
  fg.addColorStop(0, '#E9E2DE');
  fg.addColorStop(1, '#D9CEC9');
  ctx.fillStyle = fg;
  ellipse(ctx, s * 0.79, -s * 0.16, s * 0.25, s * 0.33);
  ctx.fill();
  outline(ctx, s);
  // woolly fringe: a row of curls across the forehead
  const curls: [number, number, number][] = [
    [0.6, -0.4, 0.11],
    [0.72, -0.47, 0.12],
    [0.86, -0.47, 0.12],
    [0.98, -0.4, 0.11],
  ];
  const fringe = (grow: number) => {
    ctx.beginPath();
    for (const [x, y, r] of curls) {
      ctx.moveTo(x * s + (r + grow) * s, y * s);
      ctx.arc(x * s, y * s, (r + grow) * s, 0, TAU);
    }
    ctx.fill();
  };
  ctx.fillStyle = LINE;
  fringe(0.03);
  ctx.fillStyle = '#FFFDF7';
  fringe(0);
  face(ctx, s * 0.79, -s * 0.2, s * 0.3, { blink: p.blink, sleep: p.sleep, gap: 0.42, noMouth: true });
  // little nose and mouth
  ctx.fillStyle = '#9C7E86';
  ellipse(ctx, s * 0.79, -s * 0.04, s * 0.05, s * 0.032);
  ctx.fill();
  const m = p.mouth ?? 0;
  if (m > 0.15) {
    ctx.fillStyle = INK;
    ellipse(ctx, s * 0.79, s * 0.04, s * 0.045, s * (0.015 + m * 0.04));
    ctx.fill();
  } else {
    ctx.strokeStyle = '#9C7E86';
    ctx.lineWidth = s * 0.025;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 0.79, -s * 0.01);
    ctx.lineTo(s * 0.79, s * 0.03);
    ctx.arc(s * 0.75, s * 0.03, s * 0.04, 0, Math.PI * 0.8);
    ctx.moveTo(s * 0.79, s * 0.03);
    ctx.arc(s * 0.83, s * 0.03, s * 0.04, Math.PI, Math.PI * 0.2, true);
    ctx.stroke();
  }
}

export function pig(ctx: Ctx, s: number, p: Pose) {
  legs(ctx, s, p.step ?? 0, '#F58FA6', [-0.4, -0.15, 0.2, 0.42], 0.4, 0.4);
  // tail
  ctx.strokeStyle = '#F58FA6';
  ctx.lineWidth = s * 0.06;
  ctx.beginPath();
  ctx.arc(-s * 0.82, -s * 0.12, s * 0.1, 0, Math.PI * 1.6);
  ctx.stroke();
  const g = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.6);
  g.addColorStop(0, '#FFC9D4');
  g.addColorStop(1, '#FFAABE');
  ctx.fillStyle = g;
  ellipse(ctx, 0, 0, s * 0.78, s * 0.55);
  ctx.fill();
  outline(ctx, s);
  // head
  ctx.fillStyle = '#FFBACA';
  circle(ctx, s * 0.62, -s * 0.22, s * 0.42);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = '#FF9FB5';
  ctx.beginPath();
  ctx.moveTo(s * 0.32, -s * 0.5);
  ctx.lineTo(s * 0.3, -s * 0.78);
  ctx.lineTo(s * 0.52, -s * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.78, -s * 0.58);
  ctx.lineTo(s * 0.95, -s * 0.78);
  ctx.lineTo(s * 0.96, -s * 0.48);
  ctx.closePath();
  ctx.fill();
  face(ctx, s * 0.62, -s * 0.36, s * 0.38, { blink: p.blink, sleep: p.sleep, noMouth: true });
  ctx.fillStyle = '#FF93AB';
  ellipse(ctx, s * 0.64, -s * 0.16, s * 0.15, s * 0.1);
  ctx.fill();
  ctx.fillStyle = '#D9607E';
  circle(ctx, s * 0.59, -s * 0.16, s * 0.03);
  ctx.fill();
  circle(ctx, s * 0.69, -s * 0.16, s * 0.03);
  ctx.fill();
  const m = p.mouth ?? 0;
  if (m > 0.15) {
    ctx.fillStyle = INK;
    ellipse(ctx, s * 0.64, 0, s * 0.06, s * (0.02 + m * 0.05));
    ctx.fill();
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.03;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(s * 0.64, -s * 0.05, s * 0.06, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
}

export function duck(ctx: Ctx, s: number, p: Pose, color = '#FFD43B') {
  legs(ctx, s, p.step ?? 0, '#FF9F2E', [-0.1, 0.15], 0.5, 0.35);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s * 0.85, -s * 0.25);
  ctx.quadraticCurveTo(-s * 0.7, s * 0.6, s * 0.2, s * 0.55);
  ctx.quadraticCurveTo(s * 0.8, s * 0.5, s * 0.6, -s * 0.05);
  ctx.quadraticCurveTo(s * 0.1, -s * 0.15, -s * 0.85, -s * 0.25);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = shade(color, -0.08);
  ellipse(ctx, -s * 0.1, s * 0.12, s * 0.38, s * 0.2, 0.15 + (p.flap ?? 0) * 0.4);
  ctx.fill();
  ctx.fillStyle = color;
  circle(ctx, s * 0.45, -s * 0.45, s * 0.36);
  ctx.fill();
  outline(ctx, s);
  // flat bill
  const m = p.mouth ?? 0;
  ctx.fillStyle = '#FF9F2E';
  ellipse(ctx, s * 0.86, -s * 0.42 - m * s * 0.05, s * 0.2, s * 0.08, -m * 0.3);
  ctx.fill();
  ellipse(ctx, s * 0.84, -s * 0.36 + m * s * 0.05, s * 0.17, s * 0.06, m * 0.3);
  ctx.fill();
  sideFace(ctx, s * 0.55, -s * 0.55, s * 0.5, { blink: p.blink, sleep: p.sleep });
}

export function cowHead(ctx: Ctx, s: number, p: Pose) {
  // horns & ears
  ctx.fillStyle = '#F4E3C3';
  ellipse(ctx, -s * 0.38, -s * 0.82, s * 0.08, s * 0.18, -0.4);
  ctx.fill();
  ellipse(ctx, s * 0.38, -s * 0.82, s * 0.08, s * 0.18, 0.4);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ellipse(ctx, -s * 0.78, -s * 0.45, s * 0.28, s * 0.13, 0.4);
  ctx.fill();
  outline(ctx, s);
  ellipse(ctx, s * 0.78, -s * 0.45, s * 0.28, s * 0.13, -0.4);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = '#FFB3C4';
  ellipse(ctx, -s * 0.8, -s * 0.45, s * 0.16, s * 0.06, 0.4);
  ctx.fill();
  ellipse(ctx, s * 0.8, -s * 0.45, s * 0.16, s * 0.06, -0.4);
  ctx.fill();
  // head
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(-s * 0.6, -s * 0.8, s * 1.2, s * 1.35, s * 0.5);
  ctx.fill();
  outline(ctx, s);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#4A3B44';
  ellipse(ctx, -s * 0.45, -s * 0.6, s * 0.32, s * 0.26, 0.4);
  ctx.fill();
  ellipse(ctx, s * 0.5, -s * 0.15, s * 0.2, s * 0.16, -0.3);
  ctx.fill();
  ctx.restore();
  face(ctx, 0, -s * 0.3, s * 0.6, { blink: p.blink, sleep: p.sleep, noMouth: true });
  // muzzle
  const m = p.mouth ?? 0;
  ctx.fillStyle = '#FFC2CF';
  ellipse(ctx, 0, s * 0.3, s * 0.5, s * 0.3);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = '#E58BA0';
  ellipse(ctx, -s * 0.18, s * 0.24, s * 0.07, s * 0.05);
  ctx.fill();
  ellipse(ctx, s * 0.18, s * 0.24, s * 0.07, s * 0.05);
  ctx.fill();
  if (m > 0.05) {
    ctx.fillStyle = INK;
    ellipse(ctx, 0, s * 0.42, s * 0.14 + m * s * 0.06, s * 0.03 + m * s * 0.09);
    ctx.fill();
  }
}

export function bird(ctx: Ctx, s: number, p: Pose, color = '#5AA9E6', belly = '#FFF2E2') {
  const flap = p.flap ?? 0;
  // tail
  ctx.fillStyle = shade(color, -0.15);
  ctx.beginPath();
  ctx.moveTo(-s * 0.6, -s * 0.05);
  ctx.lineTo(-s * 1.05, -s * 0.25);
  ctx.lineTo(-s * 0.98, s * 0.12);
  ctx.closePath();
  ctx.fill();
  // body
  const g = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
  g.addColorStop(0, color);
  g.addColorStop(1, shade(color, 0.25));
  ctx.fillStyle = g;
  ellipse(ctx, 0, 0, s * 0.7, s * 0.52);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = belly;
  ellipse(ctx, s * 0.15, s * 0.2, s * 0.38, s * 0.26);
  ctx.fill();
  // wing
  ctx.save();
  ctx.translate(-s * 0.1, -s * 0.12);
  ctx.rotate(-flap * 0.9);
  ctx.fillStyle = shade(color, -0.1);
  ellipse(ctx, -s * 0.15, -s * 0.15, s * 0.42, s * 0.2, -0.3);
  ctx.fill();
  ctx.restore();
  beak(ctx, s * 0.62, -s * 0.12, s * 0.8, p.mouth ?? 0);
  sideFace(ctx, s * 0.32, -s * 0.18, s * 0.5, { blink: p.blink, sleep: p.sleep });
}

export function frog(ctx: Ctx, s: number, p: Pose, stretch = 0) {
  const c = '#7ED957';
  const d = '#5DBB3F';
  // back legs
  ctx.fillStyle = d;
  ellipse(ctx, -s * 0.5 - stretch * s * 0.3, s * 0.35 + stretch * s * 0.2, s * 0.3, s * (0.16 + stretch * 0.1), 0.3 + stretch);
  ctx.fill();
  ellipse(ctx, s * 0.5 + stretch * s * 0.3, s * 0.35 + stretch * s * 0.2, s * 0.3, s * (0.16 + stretch * 0.1), -0.3 - stretch);
  ctx.fill();
  const g = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.5);
  g.addColorStop(0, '#93E86C');
  g.addColorStop(1, c);
  ctx.fillStyle = g;
  ellipse(ctx, 0, s * 0.05, s * 0.68, s * (0.48 - stretch * 0.06));
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = '#D8F7C2';
  ellipse(ctx, 0, s * 0.25, s * 0.38, s * 0.2);
  ctx.fill();
  // eye bumps
  ctx.fillStyle = '#93E86C';
  circle(ctx, -s * 0.32, -s * 0.38, s * 0.22);
  ctx.fill();
  outline(ctx, s);
  circle(ctx, s * 0.32, -s * 0.38, s * 0.22);
  ctx.fill();
  outline(ctx, s);
  face(ctx, 0, -s * 0.2, s * 0.55, { blink: p.blink, sleep: p.sleep, mouth: p.mouth, gap: 0.58, eye: 0.17 });
}

export function owl(ctx: Ctx, s: number, p: Pose) {
  const body = '#B07A55';
  ctx.fillStyle = shade(body, -0.1);
  ctx.beginPath();
  ctx.moveTo(-s * 0.5, -s * 0.62);
  ctx.lineTo(-s * 0.42, -s * 0.95);
  ctx.lineTo(-s * 0.22, -s * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.5, -s * 0.62);
  ctx.lineTo(s * 0.42, -s * 0.95);
  ctx.lineTo(s * 0.22, -s * 0.7);
  ctx.closePath();
  ctx.fill();
  const g = ctx.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, '#C08D66');
  g.addColorStop(1, body);
  ctx.fillStyle = g;
  ellipse(ctx, 0, 0, s * 0.62, s * 0.8);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = '#EED3AE';
  ellipse(ctx, 0, s * 0.25, s * 0.38, s * 0.45);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,100,70,0.5)';
  ctx.lineWidth = s * 0.03;
  for (let r = 0; r < 3; r++) {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * s * 0.14 + (r % 2) * s * 0.07, s * (0.1 + r * 0.14), s * 0.05, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }
  }
  // wings
  ctx.fillStyle = shade(body, -0.12);
  ellipse(ctx, -s * 0.58, s * 0.1, s * 0.16, s * 0.42, 0.15 - (p.flap ?? 0) * 0.5);
  ctx.fill();
  ellipse(ctx, s * 0.58, s * 0.1, s * 0.16, s * 0.42, -0.15 + (p.flap ?? 0) * 0.5);
  ctx.fill();
  // eye discs
  ctx.fillStyle = '#FFF6E5';
  circle(ctx, -s * 0.24, -s * 0.35, s * 0.24);
  ctx.fill();
  circle(ctx, s * 0.24, -s * 0.35, s * 0.24);
  ctx.fill();
  face(ctx, 0, -s * 0.3, s * 0.68, { blink: p.blink, sleep: p.sleep, gap: 0.35, eye: 0.2, blush: false, noMouth: true });
  beak(ctx, -s * 0.02, -s * 0.18, s * 0.5, p.mouth ?? 0);
}

export function octopus(ctx: Ctx, s: number, p: Pose, energy: number) {
  const c = '#B48CF2';
  ctx.strokeStyle = c;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const bx = -s * 0.55 + i * s * 0.22;
    const ph = p.t * (1.4 + energy) + i * 0.9;
    const dir = i < 3 ? -1 : 1;
    ctx.lineWidth = s * 0.16;
    ctx.beginPath();
    ctx.moveTo(bx, s * 0.2);
    const cx = bx + dir * s * (0.25 + Math.sin(ph) * 0.15);
    const ex = bx + dir * s * (0.45 + Math.sin(ph + 1) * 0.2);
    ctx.quadraticCurveTo(cx, s * 0.6, ex, s * (0.75 + Math.cos(ph) * 0.08));
    ctx.stroke();
    ctx.lineWidth = s * 0.09;
    ctx.beginPath();
    ctx.arc(ex + dir * s * 0.06, s * (0.7 + Math.cos(ph) * 0.08), s * 0.07, 0, Math.PI * 1.4);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(-s * 0.2, -s * 0.5, s * 0.1, 0, -s * 0.2, s * 0.9);
  g.addColorStop(0, '#D7BEFF');
  g.addColorStop(1, c);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.15, s * 0.72, s * 0.7, 0, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(s * 0.7, s * 0.35, 0, s * 0.32);
  ctx.quadraticCurveTo(-s * 0.7, s * 0.35, -s * 0.71, -s * 0.05);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  circle(ctx, -s * 0.35, -s * 0.5, s * 0.08);
  ctx.fill();
  circle(ctx, -s * 0.2, -s * 0.65, s * 0.05);
  ctx.fill();
  circle(ctx, s * 0.38, -s * 0.45, s * 0.06);
  ctx.fill();
  face(ctx, 0, -s * 0.05, s * 0.55, { blink: p.blink, sleep: p.sleep, mouth: p.mouth });
}

export function teddy(ctx: Ctx, s: number, p: Pose, wave: number) {
  const fur = '#C98B5E';
  const light = '#EFCBA2';
  // legs
  ctx.fillStyle = fur;
  ellipse(ctx, -s * 0.38, s * 0.72, s * 0.26, s * 0.2);
  ctx.fill();
  ellipse(ctx, s * 0.38, s * 0.72, s * 0.26, s * 0.2);
  ctx.fill();
  ctx.fillStyle = light;
  circle(ctx, -s * 0.42, s * 0.74, s * 0.12);
  ctx.fill();
  circle(ctx, s * 0.42, s * 0.74, s * 0.12);
  ctx.fill();
  // body
  ctx.fillStyle = fur;
  ellipse(ctx, 0, s * 0.35, s * 0.48, s * 0.48);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = light;
  ellipse(ctx, 0, s * 0.42, s * 0.28, s * 0.3);
  ctx.fill();
  // arms
  ctx.fillStyle = fur;
  ellipse(ctx, -s * 0.5, s * 0.3, s * 0.14, s * 0.28, 0.5);
  ctx.fill();
  ctx.save();
  ctx.translate(s * 0.42, s * 0.12);
  ctx.rotate(-0.4 - wave * 1.8);
  ellipse(ctx, s * 0.05, s * 0.2, s * 0.14, s * 0.28, -0.2);
  ctx.fill();
  ctx.restore();
  // bow
  ctx.fillStyle = '#FF6B8B';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.08);
  ctx.lineTo(-s * 0.2, -s * 0.18);
  ctx.lineTo(-s * 0.2, s * 0.02);
  ctx.closePath();
  ctx.moveTo(0, -s * 0.08);
  ctx.lineTo(s * 0.2, -s * 0.18);
  ctx.lineTo(s * 0.2, s * 0.02);
  ctx.closePath();
  ctx.fill();
  circle(ctx, 0, -s * 0.08, s * 0.05);
  ctx.fill();
  // head
  ctx.fillStyle = fur;
  circle(ctx, -s * 0.36, -s * 0.78, s * 0.17);
  ctx.fill();
  circle(ctx, s * 0.36, -s * 0.78, s * 0.17);
  ctx.fill();
  ctx.fillStyle = light;
  circle(ctx, -s * 0.36, -s * 0.78, s * 0.09);
  ctx.fill();
  circle(ctx, s * 0.36, -s * 0.78, s * 0.09);
  ctx.fill();
  ctx.fillStyle = fur;
  circle(ctx, 0, -s * 0.48, s * 0.44);
  ctx.fill();
  outline(ctx, s);
  ctx.fillStyle = light;
  ellipse(ctx, 0, -s * 0.34, s * 0.2, s * 0.15);
  ctx.fill();
  face(ctx, 0, -s * 0.5, s * 0.45, { blink: p.blink, sleep: p.sleep, gap: 0.5, noMouth: true });
  ctx.fillStyle = INK;
  ellipse(ctx, 0, -s * 0.4, s * 0.07, s * 0.05);
  ctx.fill();
  const m = p.mouth ?? 0;
  if (m > 0.06) {
    ellipse(ctx, 0, -s * 0.29, s * 0.06, s * 0.02 + m * s * 0.06);
    ctx.fill();
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.025;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.36);
    ctx.lineTo(0, -s * 0.31);
    ctx.arc(-s * 0.05, -s * 0.31, s * 0.05, 0, Math.PI * 0.8);
    ctx.moveTo(0, -s * 0.31);
    ctx.arc(s * 0.05, -s * 0.31, s * 0.05, Math.PI, Math.PI * 0.2, true);
    ctx.stroke();
  }
}
