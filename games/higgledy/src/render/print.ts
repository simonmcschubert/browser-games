import type { Pt } from '../sim/creatures.ts';
/** Everything looks like a linocut: flat colours, a thick edge of ink, and marks cut out with a gouge. */
export const INK = '#1d1b30', CREAM = '#fbf0d9';
/** Players: colour, name and sign. The sign helps whoever can't tell the colours apart. */
export const SEATS = [{ c: '#e9503a', name: 'Red', sign: 'circle' }, { c: '#2f8fdd', name: 'Blue', sign: 'square' }, { c: '#f6b91d', name: 'Yellow', sign: 'triangle' }, { c: '#3aa564', name: 'Green', sign: 'star' }] as const;
export type G = CanvasRenderingContext2D;

export function canvas(w: number, h: number): [HTMLCanvasElement, G] { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return [c, c.getContext('2d')!]; }
export function dice(seed: number) { let a = seed * 7919 + 17; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
export function path(g: G, pts: Pt[], close = true) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); }
/** A smooth line through points. */
export function curve(g: G, pts: Pt[], close = false) {
  const n = pts.length, at = (i: number) => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]); g.beginPath(); g.moveTo(...pts[0]);
  for (let i = 0; i < (close ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } if (close) g.closePath();
}
export function oval(g: G, x: number, y: number, rx: number, ry: number, c: string, turn = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); g.fill(); }
export function stroke(g: G, w: number, c: string) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
/** One mark of the gouge: thick in the middle, pointed at both ends, a little bent. */
export function cut(g: G, x: number, y: number, len: number, w: number, a: number, bend = 0) { const c = Math.cos(a), s = Math.sin(a), p = (u: number, v: number): Pt => [x + u * c - v * s, y + u * s + v * c], h = len / 2; g.beginPath(); g.moveTo(...p(-h, 0)); g.quadraticCurveTo(...p(0, bend + w), ...p(h, 0)); g.quadraticCurveTo(...p(0, bend - w), ...p(-h, 0)); g.fill(); }
export function burst(g: G, x: number, y: number, r: number, n = 5, inner = 0.48, turn = 0) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = turn + (i / n) * Math.PI - Math.PI / 2, q = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
export function sign(g: G, seat: number, x: number, y: number, r: number, c: string) { g.fillStyle = c; const k = SEATS[seat].sign; if (k === 'circle') { g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); } else if (k === 'square') { g.beginPath(); g.rect(x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44); } else if (k === 'triangle') path(g, [[x, y - r], [x + r, y + r * 0.75], [x - r, y + r * 0.75]]); else burst(g, x, y, r * 1.1); g.fill(); }
let speck: HTMLCanvasElement | null = null;
/** Tiny spots where the ink did not reach the paper. */
export function grain(g: G, w: number, h: number, strength = 0.5) { if (!speck) { const [c, q] = canvas(320, 320), r = dice(5); for (let i = 0; i < 2600; i++) { q.fillStyle = r() < 0.6 ? 'rgba(255,248,230,.5)' : 'rgba(20,18,40,.35)'; const s = 0.4 + r() * r() * 1.8; q.fillRect(r() * 320, r() * 320, s, s * (0.5 + r())); } speck = c; } g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = strength; g.globalCompositeOperation = 'source-atop'; g.fillStyle = g.createPattern(speck, 'repeat')!; g.fillRect(0, 0, w, h); g.restore(); }
