/** Everything on the picture is cut from paper: a shape, engraved lines, grain, a pale cut edge. */
export type G = CanvasRenderingContext2D;
export interface Cut { c: HTMLCanvasElement; w: number; h: number }
export const INK = '#2b1f3a', CREAM = '#f8ead0';
export const TAU = Math.PI * 2;
/** Pixels per unit in the cut-outs. */
const FINE = 1.5;
export const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
/** Always the same chance for the same seed, so a cut-out looks the same every time. */
export function dice(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let grainTile: HTMLCanvasElement | null = null;
/** Fibres and specks. */
export function grain() {
  if (grainTile) return grainTile; const c = (grainTile = canvas(320, 320)), g = c.getContext('2d')!, r = dice(7), d = g.createImageData(320, 320); for (let i = 0; i < d.data.length; i += 4) { const v = r(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v < 0.5 ? 40 : 255; d.data[i + 3] = Math.abs(v - 0.5) * 34; } g.putImageData(d, 0, 0);
  for (let i = 0; i < 150; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(60,30,40,.12)' : 'rgba(255,250,235,.16)'; g.lineWidth = 0.5 + r(); const x = r() * 320, y = r() * 320, a = r() * TAU; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9, x + Math.cos(a + 0.7) * 20, y + Math.sin(a + 0.7) * 20); g.stroke(); } return c;
}
/** Cuts a figure out of paper. `draw` works around the middle; w and h are its whole size in units. */
export function cut(w: number, h: number, draw: (g: G) => void, o: { edge?: number; tint?: string; shadow?: number; fine?: number } = {}): Cut {
  const edge = o.edge ?? 5, fine = o.fine ?? FINE, pad = edge + 12, W = (w + pad * 2) * fine, H = (h + pad * 2) * fine, art = canvas(W, H), a = art.getContext('2d')!; a.scale(fine, fine); a.translate(w / 2 + pad, h / 2 + pad); a.lineJoin = a.lineCap = 'round'; draw(a);
  a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-atop'; a.fillStyle = a.createPattern(grain(), 'repeat')!; a.fillRect(0, 0, W, H); const light = a.createLinearGradient(0, 0, W * 0.5, H); light.addColorStop(0, 'rgba(255,246,220,.16)'); light.addColorStop(1, 'rgba(40,10,60,.18)'); a.fillStyle = light; a.fillRect(0, 0, W, H);
  if (!edge) return { c: art, w: w + pad * 2, h: h + pad * 2 };
  const flat = canvas(W, H), f = flat.getContext('2d')!; f.drawImage(art, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = o.tint ?? CREAM; f.fillRect(0, 0, W, H);
  const whole = canvas(W, H), b = whole.getContext('2d')!, r = dice(Math.round(w * 31 + h)); for (let i = 0; i < 20; i++) { const q = (i / 20) * TAU, l = edge * fine * (0.72 + r() * 0.4); b.drawImage(flat, Math.cos(q) * l, Math.sin(q) * l); } b.drawImage(art, 0, 0);
  const out = canvas(W, H), g = out.getContext('2d')!; g.shadowColor = `rgba(20,6,34,${o.shadow ?? 0.5})`; g.shadowBlur = 7 * fine; g.shadowOffsetX = 3 * fine; g.shadowOffsetY = 5 * fine; g.drawImage(whole, 0, 0); return { c: out, w: w + pad * 2, h: h + pad * 2 };
}
/** Puts a cut-out down with its middle at 0, 0. */
export const put = (g: G, k: Cut, sx = 1, sy = sx) => g.drawImage(k.c, (-k.w / 2) * sx, (-k.h / 2) * sy, k.w * sx, k.h * sy);
export function at(g: G, x: number, y: number, turn: number, draw: () => void, sx = 1, sy = sx) { g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (sx !== 1 || sy !== 1) g.scale(sx, sy); draw(); g.restore(); }

// --- Drawing helpers for the figures
export const fill = (g: G, color: string | CanvasGradient, path: (g: G) => void) => { g.beginPath(); path(g); g.fillStyle = color; g.fill(); };
export const line = (g: G, color: string, width: number, path: (g: G) => void) => { g.beginPath(); path(g); g.strokeStyle = color; g.lineWidth = width; g.stroke(); };
export const oval = (x: number, y: number, rx: number, ry = rx, turn = 0) => (g: G) => { g.moveTo(x + Math.cos(turn) * rx, y + Math.sin(turn) * rx); g.ellipse(x, y, rx, ry, turn, 0, TAU); };
export const poly = (...p: number[]) => (g: G) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
/** Shading as in old prints: fine lines that follow one direction, thicker towards one side. */
export function hatch(g: G, path: (g: G) => void, box: [number, number, number, number], o: { turn?: number; gap?: number; color?: string; from?: number; width?: number; bend?: number } = {}) {
  const [x, y, w, h] = box, gap = o.gap ?? 6, t = o.turn ?? 0.7, L = Math.hypot(w, h) / 2, from = o.from ?? 0.35; g.save(); g.beginPath(); path(g); g.clip(); g.translate(x + w / 2, y + h / 2); g.rotate(t); g.strokeStyle = o.color ?? 'rgba(43,31,58,.55)';
  for (let v = -L; v < L; v += gap) { const k = (v + L) / (2 * L); if (k < from) continue; g.lineWidth = (o.width ?? 2.2) * ((k - from) / (1 - from)) ** 0.8 + 0.25; g.beginPath(); g.moveTo(-L, v); g.quadraticCurveTo(0, v + (o.bend ?? 14), L, v); g.stroke(); } g.restore();
}
/** Lines of print, without words. */
export function print(g: G, path: (g: G) => void, box: [number, number, number, number], seed = 1, color = 'rgba(43,31,58,.5)') { const [x, y, w, h] = box, r = dice(seed); g.save(); g.beginPath(); path(g); g.clip(); g.fillStyle = color; for (let v = y; v < y + h; v += 6) for (let u = x + r() * 3; u < x + w; ) { const l = 4 + r() * 13; g.fillRect(u, v, l, 2.1); u += l + 3; } g.restore(); }
export function shade(hex: string, by: number) { const n = parseInt(hex.slice(1), 16), k = (v: number) => Math.max(0, Math.min(255, Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by))); return `rgb(${k(n >> 16)},${k((n >> 8) & 255)},${k(n & 255)})`; }
/** An old glass eye. */
export function eye(g: G, x: number, y: number, r: number, color = '#2f8f8b', lx = 0, ly = 0) { fill(g, '#fff8e8', oval(x, y, r)); fill(g, color, oval(x + lx * r * 0.3, y + ly * r * 0.3, r * 0.6)); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; line(g, 'rgba(20,10,30,.35)', r * 0.04, g => { g.moveTo(x + lx * r * 0.3 + Math.cos(a) * r * 0.3, y + ly * r * 0.3 + Math.sin(a) * r * 0.3); g.lineTo(x + lx * r * 0.3 + Math.cos(a) * r * 0.56, y + ly * r * 0.3 + Math.sin(a) * r * 0.56); }); } fill(g, INK, oval(x + lx * r * 0.36, y + ly * r * 0.36, r * 0.3)); fill(g, '#fff', oval(x + lx * r * 0.3 - r * 0.16, y + ly * r * 0.3 - r * 0.2, r * 0.13)); line(g, INK, r * 0.09, oval(x, y, r)); }
