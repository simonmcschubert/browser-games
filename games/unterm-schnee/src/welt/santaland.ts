/** Place 5: the way across the sleeping face, where things grow in the beard, and how the ground moves. Pure functions, used by the place and its tests. */
import { stufe } from '../regeln.ts';
/** The head is modelled smaller than it is. */
export const K = 1.6;
export interface Punkt { x: number; z: number }
/** From the landing in the beard past the chin, through the moustache and over the cheek to the nostrils. */
export const LANDUNG: Punkt = { x: 0, z: 88 }, KINN: Punkt = { x: -17.6, z: 48 }, PASS: Punkt = { x: 0, z: 5 }, NASE: Punkt = { x: 0, z: -7 }, WANGE: Punkt = { x: 38.4, z: -32 }, KITZLIG = [KINN, WANGE, NASE];
export const NASE_M = { x: 0, z: -33, r: 17.5 };
const WEG: Punkt[] = [LANDUNG, { x: -8, z: 70 }, KINN, { x: 2, z: 27 }, PASS, NASE], RADIUS = [11, 9, 11, 10, 10, 12];
/** Distance to the side of the way through the beard, 0 on its edge. */
export function amWeg(x: number, z: number): number { let d = 99; for (let i = 1; i < WEG.length; i++) { const a = WEG[i - 1], b = WEG[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - 4.6); } for (let i = 0; i < WEG.length; i++) d = Math.min(d, Math.hypot(x - WEG[i].x, z - WEG[i].z) - RADIUS[i]); return d; }
/** Where to walk next: through the moustache there is only one way. The waypoint before the cheek lies 6 m behind the line that ends its part (z -7): simulated phones stop 5 m before it, and a group that stops in front of the line gets no further. */
export function hin(von: Punkt, nach: Punkt): Punkt { const hier = von.z > 9, dort = nach.z > 9; if (hier && dort && von.z > 76) return { x: -8, z: 70 }; if (hier && !dort) return Math.abs(von.x) < 3 && von.z < 20 ? NASE : von.z > 31 ? { x: 1, z: 27 } : { x: 0, z: 15 }; if (nach === WANGE && von.z > -7 && von.x < 12) return { x: 1, z: -13 }; if (nach === WANGE && von.x < 17 && von.z > -14) return { x: 22, z: -9 }; return nach; }
const hash = (i: number, k: number) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export interface Gewaechs extends Punkt { art: number; s: number; dreh: number }
/** The curls of the beard: a jungle that leaves the way free. */
export function locken(max = 130): Gewaechs[] { const l: Gewaechs[] = []; for (let i = 0; i < 5000 && l.length < max; i++) { const x = (hash(i, 1) - 0.5) * 124, z = 13 + hash(i, 2) * 98, d = amWeg(x, z); if (d < 1.4 || Math.hypot(x / 62, (z - 45) / 66) > 1 || (z < 24 && Math.abs(x) < 24)) continue; if (l.some((q) => Math.hypot(q.x - x, q.z - z) < 4.4 + hash(i, 3) * 2.2)) continue; const gross = stufe(0, 22, d); l.push({ x, z, art: Math.min(4, Math.floor(gross * 3 + hash(i, 4) * 2.4)), s: 0.85 + hash(i, 5) * 0.45, dreh: hash(i, 6) * 6.283 }); } return l; }
/** Tufts at the feet, everywhere in the beard but not in the middle of the way. */
export function bueschel(max = 420): Gewaechs[] { const l: Gewaechs[] = []; for (let i = 0; i < 6000 && l.length < max; i++) { const x = (hash(i, 11) - 0.5) * 112, z = 13 + hash(i, 12) * 96, d = amWeg(x, z); if (d < -2.2 || Math.hypot(x / 58, (z - 45) / 64) > 1 || Math.hypot(x - KINN.x, z - KINN.z) < 11) continue; l.push({ x, z, art: Math.floor(hash(i, 13) * 3), s: (0.7 + hash(i, 14) * 0.9) * (0.7 + 0.5 * stufe(-2, 4, d)), dreh: hash(i, 15) * 6.283 }); } return l; }
/** Things that got lost in the beard over the years, close to the way. */
export function fundstuecke(max = 60): Gewaechs[] { const l: Gewaechs[] = []; for (let i = 0; i < 4000 && l.length < max; i++) { const x = (hash(i, 21) - 0.5) * 70, z = 16 + hash(i, 22) * 80, d = amWeg(x, z); if (d < -0.8 || d > 7 || Math.hypot(x - KINN.x, z - KINN.z) < 12) continue; if (l.some((q) => Math.hypot(q.x - x, q.z - z) < 3.4)) continue; l.push({ x, z, art: Math.floor(hash(i, 23) * 1000), s: 0.8 + hash(i, 24) * 0.6, dreh: hash(i, 25) * 6.283 }); } return l; }

/** How the ground sways: a slow wave with every snore, and the shaking when he giggles. The same formula is in the shader. */
export const wiege = (x: number, z: number, t: number, welle: number, beben: number, beule = { x: 0, z: 0, r: 1, h: 0 }) => beule.h * Math.exp(-((x - beule.x) ** 2 + (z - beule.z) ** 2) / beule.r ** 2) + (welle * Math.sin(z * 0.09 + t * 1.7) + beben * Math.sin(x * 0.17 + t * 10) * Math.sin(z * 0.14 - t * 8.3)) * (1 - stufe(95, 140, Math.hypot(x, z - 20)));
export const WIEGE = /* glsl */ `uniform vec4 uWieg, uBeul; float wiege(vec2 p) { vec2 b = (p - uBeul.xy) / uBeul.z; return uBeul.w * exp(-dot(b, b)) + (uWieg.x * sin(p.y * .09 + uT * 1.7) + uWieg.y * sin(p.x * .17 + uT * 10.) * sin(p.y * .14 - uT * 8.3)) * (1. - smoothstep(95., 140., length(p - vec2(0., 20.)))); }`;

/** Height of the face from above, read from the model. */
export class Relief {
  private h: Float32Array; private nx: number; private nz: number; static X = -72; static Z = -78; static B = 0.6;
  constructor(ecken: Float32Array[]) {
    const B = Relief.B, nx = (this.nx = Math.round(144 / B)), nz = (this.nz = Math.round(200 / B)), h = (this.h = new Float32Array(nx * nz).fill(-999));
    for (const e of ecken) for (let i = 0; i < e.length; i += 9) {
      const ax = (e[i] - Relief.X) / B, az = (e[i + 2] - Relief.Z) / B, bx = (e[i + 3] - Relief.X) / B, bz = (e[i + 5] - Relief.Z) / B, cx = (e[i + 6] - Relief.X) / B, cz = (e[i + 8] - Relief.Z) / B, D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(nz - 1, Math.ceil(Math.max(az, bz, cz)));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const y = u * e[i + 1] + v * e[i + 4] + w * e[i + 7]; if (y > h[z * nx + x]) h[z * nx + x] = y; }
    }
    // Small holes between the parts of the model take the height of their neighbours.
    for (let r = 0; r < 6; r++) { const a = h.slice(); for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) { const i = z * nx + x; if (a[i] > -900) continue; let s = 0, n = 0; for (const k of [-1, 1, -nx, nx]) if (a[i + k] > -900) { s += a[i + k]; n++; } if (n) h[i] = s / n; } }
  }
  y(x: number, z: number): number { const { nx, nz, h } = this, a = Math.max(0, Math.min(nx - 1.001, (x - Relief.X) / Relief.B)), b = Math.max(0, Math.min(nz - 1.001, (z - Relief.Z) / Relief.B)), i = Math.floor(a), k = Math.floor(b), u = a - i, v = b - k, p = (q: number, r: number) => Math.max(-60, h[r * nx + q]); return (p(i, k) * (1 - u) + p(i + 1, k) * u) * (1 - v) + (p(i, k + 1) * (1 - u) + p(i + 1, k + 1) * u) * v; }
}
