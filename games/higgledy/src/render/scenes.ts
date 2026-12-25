import type { Pt } from '../sim/creatures.ts';
import { T, type Mode } from '../sim/sim.ts';
import { burst, canvas, CREAM, curve, cut, dice, grain, INK, oval, path, stroke, type G } from './print.ts';

export const SKY: Record<Mode, string> = { tower: '#f7c8a0', scale: '#a9dcd4', planet: '#2a2450', ceiling: '#f3dc8c' };
/** A hill or cloud bank across the whole width, with marks along its edge. */
function ridge(g: G, w: number, h: number, y: number, up: number, wave: number, c: string, mark: string, seed: number) {
  const r = dice(seed), pts: Pt[] = [[-50, y]]; for (let x = 0; x <= w + wave; x += wave) pts.push([x, y - up * (0.25 + 0.75 * r())]); pts.push([w + 80, y]); curve(g, pts); g.lineTo(w + 80, h + 10); g.lineTo(-50, h + 10); g.closePath(); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.fillStyle = mark; const k = h / 900; for (let i = 0; i < (w / wave) * 26; i++) cut(g, r() * w, y - up + r() * (h - y + up), (26 + r() * 40) * k, 2.6 * k, -0.5 + r() * 0.3, 4 * k); g.restore();
}
function cloud(g: G, x: number, y: number, s: number, c: string, mark: string) { g.fillStyle = c; for (const [dx, dy, r] of [[-1.3, 0, 0.5], [-0.6, -0.35, 0.7], [0.3, -0.5, 0.85], [1.1, -0.1, 0.6]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, 7); g.fill(); } g.fillRect(x - 1.3 * s, y - 0.1 * s, 2.5 * s, 0.6 * s); g.fillStyle = mark; for (let i = 0; i < 6; i++) cut(g, x + (-1 + i * 0.4) * s, y + (0.25 - (i % 2) * 0.2) * s, 0.42 * s, 0.035 * s, 0, 0.05 * s); }
function leaf(g: G, x: number, y: number, len: number, a: number, c: string, vein: string) { g.fillStyle = c; cut(g, x, y, len, len * 0.32, a, len * 0.12); g.fillStyle = vein; cut(g, x, y, len * 0.75, len * 0.018, a, len * 0.12); }

/** The part of a stage that never moves, drawn once for each size. */
export function backdrop(mode: Mode, w: number, h: number): HTMLCanvasElement {
  const [c, g] = canvas(w, h), r = dice(mode.length + 3), k = h / 900; g.fillStyle = SKY[mode]; g.fillRect(0, 0, w, h);
  if (mode === 'tower') {
    g.fillStyle = '#fbdcb4'; g.beginPath(); g.arc(w * 0.5, h * 0.62, h * 0.56, 0, 7); g.fill(); g.fillStyle = '#ffecc4'; g.beginPath(); g.arc(w * 0.5, h * 0.62, h * 0.4, 0, 7); g.fill(); g.fillStyle = '#f2ad7c'; for (let i = 0; i < 70; i++) { const a = -Math.PI * r(), d = h * (0.62 + r() * 0.5); cut(g, w * 0.5 + Math.cos(a) * d, h * 0.62 + Math.sin(a) * d, (30 + r() * 60) * k, 3 * k, a); }
    cloud(g, w * 0.14, h * 0.2, 54 * k, '#fff3dc', '#eec39c'); cloud(g, w * 0.83, h * 0.13, 66 * k, '#fff3dc', '#eec39c'); cloud(g, w * 0.62, h * 0.33, 34 * k, '#fff3dc', '#eec39c'); ridge(g, w, h, h * 0.78, h * 0.17, w / 6, '#c98a96', '#b57585', 4); ridge(g, w, h, h * 0.87, h * 0.13, w / 8, '#94587a', '#7f4769', 8);
  } else if (mode === 'scale') {
    g.fillStyle = '#c9ece2'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(w / 2, h * 0.82, w * (0.62 - i * 0.1), h * (0.8 - i * 0.13), 0, 0, 7); g.globalAlpha = 0.35; g.fill(); } g.globalAlpha = 1;
    cloud(g, w * 0.1, h * 0.16, 70 * k, CREAM, '#a9cfc6'); cloud(g, w * 0.88, h * 0.24, 60 * k, CREAM, '#a9cfc6'); cloud(g, w * 0.55, h * 0.1, 44 * k, CREAM, '#a9cfc6'); for (const [x, s] of [[0.06, 1], [0.2, 0.7], [0.8, 0.8], [0.95, 1.2]]) { const y = h * 0.8; path(g, [[w * x - 120 * k * s, y], [w * x - 50 * k * s, y - 130 * k * s], [w * x - 10 * k * s, y - 90 * k * s], [w * x + 40 * k * s, y - 190 * k * s], [w * x + 130 * k * s, y]]); g.fillStyle = '#e9f7f1'; g.fill(); path(g, [[w * x + 40 * k * s, y - 190 * k * s], [w * x + 130 * k * s, y], [w * x + 20 * k * s, y]]); g.fillStyle = '#93c9cb'; g.fill(); }
  } else if (mode === 'planet') {
    for (let i = 0; i < 7; i++) { g.strokeStyle = i % 2 ? '#352d63' : '#3d3470'; g.lineWidth = 26 * k; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, h * (0.62 + i * 0.13), h * (0.56 + i * 0.12), -0.3, 0, 7); g.stroke(); }
    for (let i = 0; i < 170; i++) { const s = (1 + r() * r() * 5) * k; g.fillStyle = r() < 0.7 ? CREAM : '#f6b91d'; g.globalAlpha = 0.5 + r() * 0.5; if (s > 3.6 * k) { burst(g, r() * w, r() * h, s * 2, 4, 0.3); g.fill(); } else { g.beginPath(); g.arc(r() * w, r() * h, s, 0, 7); g.fill(); } } g.globalAlpha = 1;
    const x = w * 0.1, y = h * 0.76, q = 95 * k; oval(g, x, y, q, q, '#e9503a'); g.save(); g.beginPath(); g.arc(x, y, q, 0, 7); g.clip(); g.fillStyle = '#b5333a'; for (let i = 0; i < 9; i++) cut(g, x - q * 0.2 + r() * 40 * k, y - q + i * q * 0.26, q * 1.7, 7 * k, -0.25, 10 * k); g.restore(); g.beginPath(); g.ellipse(x, y, q * 1.65, q * 0.4, -0.3, 0.35, Math.PI - 0.35); stroke(g, 11 * k, '#f6b91d');
  } else {
    g.fillStyle = '#f9ecb6'; for (let i = 0; i < 9; i++) { const x = w * (0.05 + i * 0.12); path(g, [[x, 0], [x + w * 0.05, 0], [x - w * 0.05, h], [x - w * 0.16, h]]); g.globalAlpha = 0.5; g.fill(); } g.globalAlpha = 1; ridge(g, w, h, h * 0.8, h * 0.22, w / 9, '#a9c76a', '#94b356', 2); ridge(g, w, h, h * 0.9, h * 0.16, w / 11, '#6d9f57', '#5a8b4b', 6);
    for (const side of [0, 1]) { const x0 = side ? w : 0, d = side ? -1 : 1; g.fillStyle = '#7b4a35'; path(g, [[x0, h], [x0 + d * 90 * k, h], [x0 + d * 54 * k, h * 0.5], [x0 + d * 80 * k, 0], [x0, 0]]); g.fill(); g.fillStyle = '#5c3428'; for (let i = 0; i < 22; i++) cut(g, x0 + d * (10 + r() * 46) * k, r() * h, (50 + r() * 60) * k, 4 * k, 1.5 + r() * 0.15); for (let i = 0; i < 13; i++) leaf(g, x0 + d * (20 + r() * 120) * k, h * (0.03 + r() * 0.55), (110 + r() * 90) * k, side ? Math.PI - 0.6 + r() : -0.4 + r(), i % 3 ? '#3f8150' : '#6fa84f', '#2b5b3d'); }
  }
  grain(g, w, h, 0.55); return c;
}

/** Water along the lower edge, in two bands that drift against each other. `y`: pixels. */
export function water(g: G, w: number, h: number, y: number, px: number, t: number, front: string, back: string) {
  for (const [i, c] of [back, front].entries()) { const top = y + i * px * 0.55, step = px * 1.5, off = (t * px * (i ? 0.35 : -0.25)) % step; g.beginPath(); g.moveTo(-step, h + 9); for (let x = -step * 2 + off; x < w + step * 2; x += step) { g.lineTo(x, top + Math.sin(t * 1.3 + i) * px * 0.06); g.quadraticCurveTo(x + step / 2, top + px * 0.5, x + step, top + Math.sin(t * 1.3 + i) * px * 0.06); } g.lineTo(w + step, h + 9); g.closePath(); g.fillStyle = c; g.fill(); if (i) stroke(g, px * 0.07, CREAM); }
}
/** The rock under a tower. x, y: the middle of its top, in pixels. */
export function rock(g: G, x: number, y: number, px: number, bottom: number, c: string, seed: number) {
  const n = T.tower.half * px, r = dice(seed + 2), low = Math.max(bottom, y + 3 * px), pts: Pt[] = [[x - n, y], [x + n, y], [x + n, y + px * 0.55], [x + n * 0.8, y + px * 0.95], [x + n * 0.86, y + px * 1.9], [x + n * 0.98, low], [x - n * 0.98, low], [x - n * 0.8, y + px * 1.7], [x - n * 0.86, y + px * 0.9], [x - n, y + px * 0.5]];
  path(g, pts); stroke(g, px * 0.18, INK); g.fillStyle = '#5b4668'; g.fill(); g.save(); g.clip(); g.fillStyle = '#80638a'; for (let i = 0; i < 26; i++) cut(g, x - n + r() * n * 2, y + px * (0.7 + r() * 3), px * (0.5 + r() * 0.6), px * 0.05, 1.35 + r() * 0.3); path(g, [[x - n, y], [x + n, y], [x + n, y + px * 0.42], [x + n * 0.6, y + px * 0.6], [x + n * 0.25, y + px * 0.4], [x - n * 0.2, y + px * 0.62], [x - n * 0.62, y + px * 0.42], [x - n, y + px * 0.55]]); g.fillStyle = c; g.fill(); g.restore(); path(g, [[x - n, y], [x + n, y]], false); stroke(g, px * 0.12, INK);
}
/** The walrus who has agreed to balance everything on its nose. x, y: the tip of the nose. */
export function walrus(g: G, x: number, y: number, px: number, t: number, tilt: number, worry: number) {
  g.save(); g.translate(x, y); g.scale(px, px); const b = Math.sin(t * 1.6) * 0.04; g.rotate(tilt * 0.12); const c = '#b7695a', d = '#8c4646';
  curve(g, [[-0.5, 0.5], [-1.4, 1.1], [-2.3, 3 + b], [-3.0, 6.5], [3.0, 6.5], [2.3, 3 + b], [1.4, 1.1], [0.5, 0.5]], true); stroke(g, 0.2, INK); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.fillStyle = d; const r = dice(4); for (let i = 0; i < 34; i++) cut(g, -2.6 + r() * 5.2, 3.2 + r() * 3, 0.5 + r() * 0.4, 0.05, 1.2 + r() * 0.6); g.restore();
  for (const s of [-1, 1]) { path(g, [[s * 0.35, 2.4], [s * 0.85, 2.4], [s * 0.62, 4.1]]); stroke(g, 0.16, INK); g.fillStyle = CREAM; g.fill(); } for (const s of [-1, 1]) { oval(g, s * 0.62, 2.0, 0.92, 0.72, INK); oval(g, s * 0.62, 2.0, 0.83, 0.63, '#e3a58c'); for (let i = 0; i < 6; i++) oval(g, s * (0.35 + (i % 3) * 0.28), 1.85 + Math.floor(i / 3) * 0.26, 0.045, 0.045, d); for (let i = 0; i < 3; i++) { curve(g, [[s * 1.2, 1.9 + i * 0.2], [s * 1.7, 1.95 + i * 0.28], [s * 2.05, 1.8 + i * 0.4]]); stroke(g, 0.05, INK); } }
  oval(g, 0, 0.72, 0.62, 0.52, INK); oval(g, 0, 0.72, 0.53, 0.43, d); oval(g, -0.16, 0.6, 0.12, 0.08, '#d79a8a', -0.4);
  for (const s of [-1, 1]) { const q = 0.24 + worry * 0.08; oval(g, s * 0.98, 1.22, q + 0.07, q + 0.07, INK); oval(g, s * 0.98, 1.22, q, q, '#fffdf4'); oval(g, s * 0.98 - tilt * 0.25, 1.16, q * (0.6 - worry * 0.2), q * (0.6 - worry * 0.2), INK); curve(g, [[s * 0.7, 0.86 - worry * 0.14], [s * 1.0, 0.76 - worry * 0.02], [s * 1.35, 0.95 + worry * 0.1]]); stroke(g, 0.12, INK); }
  g.restore();
}
/** The plank, drawn around its middle. y points down. */
export function plank(g: G) { const n = T.scale.half; g.beginPath(); g.roundRect(-n, -0.25, n * 2, 0.5, 0.12); g.roundRect(-n, -0.7, 0.3, 0.8, 0.1); g.roundRect(n - 0.3, -0.7, 0.3, 0.8, 0.1); stroke(g, 0.18, INK); g.fillStyle = '#e8b04c'; g.fill(); g.fillStyle = '#b97a2a'; for (let i = 0; i < 26; i++) cut(g, -n + 0.8 + i * 0.78, -0.08 + (i % 3) * 0.09, 0.62, 0.03, 0.02); for (let i = -4; i <= 4; i++) if (i) oval(g, i * 2.3, 0, 0.07, 0.07, INK); oval(g, 0, 0, 0.3, 0.3, INK); oval(g, 0, 0, 0.16, 0.16, '#e9503a'); }
/** The planet asleep. y points down; the face turns along. */
export function planet(g: G, t: number, happy: boolean) {
  const n = T.planet.r; oval(g, 0, 0, n + 0.09, n + 0.09, INK); oval(g, 0, 0, n, n, '#58b8a4'); g.save(); g.beginPath(); g.arc(0, 0, n, 0, 7); g.clip(); const r = dice(12); g.fillStyle = '#8ed6b4'; for (const [x, y, a, b] of [[-1.6, -1.5, 1.1, 0.7], [1.7, 1.3, 1.0, 0.8], [1.5, -1.8, 0.7, 0.5], [-1.5, 1.7, 0.9, 0.6]]) { g.beginPath(); g.ellipse(x, y, a, b, x * 0.4, 0, 7); g.fill(); } g.fillStyle = '#2f8478'; for (let i = 0; i < 46; i++) { const a = r() * 7, d = n * (0.72 + r() * 0.26); cut(g, Math.cos(a) * d, Math.sin(a) * d, 0.42, 0.045, a + 1.57, 0.04); } g.restore();
  for (const s of [-1, 1]) { if (happy) { g.beginPath(); g.arc(s * 0.75, 0, 0.34, Math.PI + 0.2, -0.2); } else { g.beginPath(); g.arc(s * 0.75, -0.25, 0.34, 0.25, Math.PI - 0.25); } stroke(g, 0.13, INK); oval(g, s * 1.25, 0.42, 0.3, 0.2, '#f08a7a'); } g.beginPath(); if (happy) { g.arc(0, 0.45, 0.45, 0.2, Math.PI - 0.2); stroke(g, 0.13, INK); } else oval(g, 0, 0.72, 0.17, 0.13 + Math.sin(t * 1.6) * 0.06, INK);
}
/** The giant sloth who hangs above the river. Its belly is the ceiling. Drawn around the middle of the ceiling, y down. */
export function sloth(g: G, t: number, strain: number) {
  const n = T.ceiling.half, c = '#8d7560', d = '#665040', b = Math.sin(t * 1.1) * 0.03; for (const x of [-7.4, -4.6, 5.0, 7.6]) { path(g, [[x - 0.7, -1], [x + 0.7, -1], [x + 0.55, -6], [x - 0.55, -6]]); stroke(g, 0.18, INK); g.fillStyle = d; g.fill(); }
  g.beginPath(); g.moveTo(-n, 0); g.lineTo(n, 0); g.quadraticCurveTo(n + 1.3, -0.5, n + 0.5, -2.2 + b); g.quadraticCurveTo(n - 3, -3.9 + b, 0, -3.7 + b); g.quadraticCurveTo(-n + 2, -3.9 + b, -n - 0.4, -2.2 + b); g.quadraticCurveTo(-n - 1, -0.4, -n, 0); g.closePath(); stroke(g, 0.2, INK); g.fillStyle = c; g.fill(); g.save(); g.clip(); const r = dice(21); for (let i = 0; i < 120; i++) { g.fillStyle = r() < 0.7 ? d : '#b49a7f'; cut(g, -n + r() * n * 2, -3.4 + r() * 3.3, 0.55 + r() * 0.4, 0.045, 1.2 + r() * 0.7, 0.06); } g.restore(); path(g, [[-n, 0], [n, 0]], false); stroke(g, 0.16, INK);
  // The head hangs beside the belly and watches.
  g.save(); g.translate(-n - 1.9, -0.7 + b); g.rotate(-0.15 + Math.sin(t * 0.6) * 0.04); oval(g, 0, 0, 1.75, 1.45, INK); oval(g, 0, 0, 1.62, 1.32, c); oval(g, 0.05, 0.12, 1.24, 0.98, '#e8d3ae'); for (const s of [-1, 1]) { oval(g, 0.05 + s * 0.6, 0.05, 0.42, 0.26, d, s * 0.5); const q = 0.17 + strain * 0.08; oval(g, 0.05 + s * 0.52, 0.02, q, q, '#fffdf4'); oval(g, 0.1 + s * 0.52, 0.05, q * 0.6, q * 0.6, INK); } oval(g, 0.05, 0.42, 0.25, 0.16, INK); g.beginPath(); if (strain > 0.7) oval(g, 0.05, 0.8, 0.16, 0.12, INK); else { g.arc(0.05, 0.5, 0.42, 0.4, Math.PI - 0.4); stroke(g, 0.09, INK); } g.restore();
}
