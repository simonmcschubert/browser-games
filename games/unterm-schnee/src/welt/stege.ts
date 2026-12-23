import { stufe } from '../regeln.ts';
const misch = (a: number, b: number, k: number) => a + (b - a) * k;
// The eight antler branches of the last place: where they are and where somebody can walk. Pure functions with tests.
const RAD = Math.PI / 180, KRUMM = [1, -0.6, 0.8, -0.5, 0.5, -0.8, 0.6, -1];
/** How far out on its branch somebody has to go. */
export const STEG_R = 18;
const quer = (i: number, r: number) => { const t = Math.max(0, (r - 5) / 14); return 2.2 * KRUMM[i] * t * t; }, richt = (i: number) => (-77 + 22 * i) * RAD;
/** Middle of a branch at a distance from the crown. */
const punkt = (i: number, r: number) => { const a = richt(i), o = quer(i, r); return { x: Math.sin(a) * r + Math.cos(a) * o, z: -Math.cos(a) * r + Math.sin(a) * o }; };
const naechster = (x: number, z: number, r: number) => { let b = 0, bd = 1e9; for (let i = 0; i < 8; i++) { const p = punkt(i, r), d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; b = i; } } return { i: b, d: bd }; };
/** Keeps somebody on the head or on one of the eight branches. */
export const steg = Object.assign((p: { x: number; z: number }) => {
  const r = Math.hypot(p.x, p.z); if (r < 5.8) return; const s = naechster(p.x, p.z, r), hw = misch(0.62, 0.34, stufe(6, 18, r));
  if (s.d > hw) { if (r < 7 || s.d > 3) { const n = Math.max(5.8, r - 0.12); p.x *= n / r; p.z *= n / r; } const q = punkt(s.i, Math.hypot(p.x, p.z)), d = Math.hypot(p.x - q.x, p.z - q.z); if (d > hw && r > 6.4) { p.x = q.x + ((p.x - q.x) / d) * hw; p.z = q.z + ((p.z - q.z) / d) * hw; } }
  const e = Math.hypot(p.x, p.z), max = STEG_R + 0.5; if (e > max) { p.x *= max / e; p.z *= max / e; }
}, { punkt, naechster });
const kuppe = (r2: number) => -0.012 * r2;
/** Walking height on the crown and on its branches. */
export function stegY(x: number, z: number) { const r = Math.hypot(x, z), k = kuppe(r * r); if (r < 5) return k; const s = naechster(x, z, r), t = Math.max(0, (r - 5) / 14); return misch(k, Math.max(k, -0.3 + 6.5 * t ** 1.7), 1 - stufe(0.9, 1.5, s.d)); }
/** Branches for n people, spread evenly around the middle. */
export const stegWahl = (n: number) => { const s = n > 1 ? Math.min(7 / (n - 1), 2) : 0; return Array.from({ length: n }, (_, i) => Math.max(0, Math.min(7, Math.round(3.5 + (i - (n - 1) / 2) * s)))); };
