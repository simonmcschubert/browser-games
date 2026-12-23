import { rausch, stufe, type Ort as Kreis } from '../regeln.ts';
/** Landscape of place 2: the way, the ground, and where every stem grows. Pure functions, used by the place and by tests. */
export const RAND = 74, LICHTUNG: Kreis = { x: 34, z: -48, r: 14 }, MULDE: Kreis = { x: 38, z: 8, r: 17 }, GLOCKE: Kreis = { x: -34, z: -4, r: 4.5 }, SCHLAF: Kreis = { x: -26, z: 47, r: 4 }, TOR = { x: -4, z: -90, boden: -5 };
/** The three crystal flowers in the hollow. */
export const BLUETEN: Kreis[] = [{ x: 27, z: 13, r: 2.2 }, { x: 44, z: 19, r: 2.2 }, { x: 47, z: 0, r: 2.2 }];
const P = [[0, 92], [-4, 74], [-24, 50], [-42, 24], [-36, 0], [-10, -6], [14, 6], [37, 9], [56, -8], [52, -30], [34, -48], [12, -64], [-2, -80], [-4, -96], [-4, -112]];
/** The way as a smooth line, one point per metre. */
export const WEG: { x: number; z: number }[] = (() => {
  const roh: { x: number; z: number }[] = [], q = (i: number) => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 60; k++) { const t = k / 60, [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)], f = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); roh.push({ x: f(0), z: f(1) }); }
  const l = [roh[0]]; for (const p of roh) { const e = l[l.length - 1]; if (Math.hypot(p.x - e.x, p.z - e.z) >= 1) l.push(p); } return l;
})();
export const amWeg = (s: number) => { const k = Math.max(0, Math.min(WEG.length - 1.001, s)), i = Math.floor(k), a = WEG[i], b = WEG[i + 1]; return { x: a.x + (b.x - a.x) * (k - i), z: a.z + (b.z - a.z) * (k - i) }; };
/** Metres along the way of the closest point, and the distance to it. */
export function zumWeg(x: number, z: number, von = 0, bis = WEG.length - 1) { let s = von, d = 1e9; for (let i = Math.max(0, Math.floor(von)); i <= Math.min(WEG.length - 1, bis); i++) { const e = (WEG[i].x - x) ** 2 + (WEG[i].z - z) ** 2; if (e < d) { d = e; s = i; } } return { s, d: Math.sqrt(d) }; }
export const S = { schlaf: zumWeg(SCHLAF.x, SCHLAF.z).s, glocke: zumWeg(GLOCKE.x, GLOCKE.z).s, mulde: zumWeg(37, 9).s, stern: zumWeg(55, -20).s, lichtung: zumWeg(LICHTUNG.x, LICHTUNG.z).s, tor: zumWeg(TOR.x, TOR.z).s };

const g2 = (x: number, z: number, o: { x: number; z: number }, r: number) => Math.exp(-((x - o.x) ** 2 + (z - o.z) ** 2) / (r * r));
/** Height of the land where people walk. With huegel: as it is seen, a hill that covers the passage behind the opening. */
export function hoeheF(x: number, z: number, huegel = false): number {
  const r = Math.hypot(x, z), fern = stufe(120, 420, r); let h = rausch(x / 34 + 3, z / 34) * 1.7 + rausch(x / 12, z / 12 + 5) * 0.4;
  h += -4.5 * g2(x, z, MULDE, 20) + 13.5 * g2(x, z, LICHTUNG, 42) + fern * (20 + rausch(x / 190 + 5, z / 190) * 46 + rausch(x / 80, z / 80 + 2) * 12);
  { const d = Math.hypot(x - LICHTUNG.x, z - LICHTUNG.z), m = 1 - stufe(11, 24, d); h += (12 + d * d * 0.003 - h) * m; }
  // A steep bank behind the opening, and a trench that leads into it.
  h += 38 * stufe(TOR.z + 3, TOR.z - 11, z) * Math.exp(-(((x - TOR.x) / 62) ** 2)); const mx = TOR.x + 18 * stufe(-90, -56, z), breit = 5 * stufe(TOR.z + 10, TOR.z - 3, z), t = (1 - stufe(8 + breit, 15 + breit + 9 * stufe(-88, -66, z), Math.abs(x - mx))) * stufe(-54, -92, z) * (huegel ? stufe(TOR.z - 14.5, TOR.z - 6.6, z) : stufe(TOR.z - 34, TOR.z - 20, z)); return h + (TOR.boden - h) * t;
}
/** One hair: root, length, lean of its tip in radians, radius. art 0 to 2 colours, 3 rigid and thick, 4 grows out of a surface and starts in its lean, 5 is thick and starts in its lean. */
export interface Halm { x: number; y: number; z: number; l: number; nx: number; nz: number; r: number; art: number; zu: number }
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** The direction in which the coat is combed. */
export const strich = (x: number, z: number) => { const a = 2.5 + rausch(x / 90, z / 90 + 9) * 1.1 + rausch(x / 21, z / 21) * 0.5; return { x: Math.sin(a), z: Math.cos(a) }; };
export function halme(leicht = false): Halm[] {
  const l: Halm[] = []; let n = 0;
  const setze = (x: number, z: number, k: number, o: Partial<Halm> = {}) => { const a = hash(n), b = hash(n + 0.37), c = hash(n + 0.71), q = strich(x, z), nei = 0.55 + b * 0.55, f = rausch(x / 26, z / 26 + 40) * 0.5 + (c - 0.5) * 1.1, art = f < -0.12 ? 0 : f < 0.24 ? 1 : 2; n++; l.push({ x, z, y: hoeheF(x, z, true) - 0.3, l: 24 + a * 17 + (k > 1.5 ? 4 : 0), nx: (q.x + (b - 0.5) * 0.7) * nei, nz: (q.z + (c - 0.5) * 0.7) * nei, r: (0.13 + a * a * 0.17) * k, art, zu: a, ...o }); };
  const ringe = leicht ? [[0, 108, 4.4, 1.1], [108, 230, 11, 2.2], [230, 620, 27, 4.5]] : [[0, 108, 2.55, 1], [108, 235, 4.7, 1.25], [235, 760, 11, 2.4]];
  for (const [von, bis, m, dick] of ringe) for (let i = -Math.ceil(bis / m); i <= bis / m; i++) for (let j = -Math.ceil(bis / m); j <= bis / m; j++) {
    const h = i * 7.13 + j * 131.7, x = (i + (hash(h) - 0.5) * 0.95) * m, z = (j + (hash(h + 0.5) - 0.5) * 0.95) * m, r = Math.hypot(x, z); if (r < von || r >= bis) continue; const kante = RAND - 4 + rausch(x / 15, 3) * 6; if (z > kante || (z < TOR.z + 2 && z > TOR.z - 13 && Math.abs(x - TOR.x) < 21)) continue;
    if (von > 0) { setze(x, z, dick * (0.8 + hash(h + 0.2) * 0.4)); continue; }
    const w = zumWeg(x, z), dl = Math.hypot(x - LICHTUNG.x, z - LICHTUNG.z); if (dl < LICHTUNG.r + 0.8 || hash(h + 0.9) > 0.05 + stufe(1.6, 5.6, w.d)) continue; if (Math.hypot(x - GLOCKE.x, z - GLOCKE.z) < GLOCKE.r + 1.2 || BLUETEN.some((b) => Math.hypot(x - b.x, z - b.z) < 6.2) || Math.hypot(x - SCHLAF.x, z - SCHLAF.z) < 2.6) continue;
    if (Math.hypot(x - MULDE.x, z - MULDE.z) < 13 && hash(h + 0.3) > 0.22) continue; if (z < TOR.z + 16 && z > TOR.z - 13 && Math.abs(x - TOR.x) < 13 + stufe(TOR.z + 16, TOR.z, z) * 9) continue; const lichter = 1 - stufe(TOR.z + 40, TOR.z + 14, z) * 0.45; if (hash(h + 0.13) > lichter) continue;
    if (dl < LICHTUNG.r + 9) { const k = 1 - (dl - LICHTUNG.r) / 9, dx = (x - LICHTUNG.x) / dl, dz = (z - LICHTUNG.z) / dl; setze(x, z, 0.9, { nx: dx * (0.35 + k * 0.5), nz: dz * (0.35 + k * 0.5), l: 20 + hash(h + 0.4) * 12 }); continue; }
    setze(x, z, 1, hash(h + 0.77) < 0.04 && w.d > 4.6 && w.d < 26 ? { nx: (hash(h + 0.41) - 0.5) * 0.5, nz: (hash(h + 0.43) - 0.5) * 0.5, r: 0.42 + hash(h + 0.6) * 0.22, art: 3, l: 40 } : {});
  }
  return l;
}
/** Where a point on a resting hair is; the same curve as in the shader. */
export function halmPunkt(h: Halm, s: number) { const t = (u: number) => { const k = h.art >= 4 ? 1 + 0.35 * u : 0.12 + 0.88 * u * (0.45 + 0.55 * u), x = h.nx * k, z = h.nz * k, w = Math.hypot(x, z) || 1e-6, m = Math.sin(w) / w; return [x * m, Math.cos(w), z * m]; }, a = t(s * 0.1127), b = t(s * 0.5), c = t(s * 0.8873), f = h.l * s, q = (i: number) => (a[i] * 5 + b[i] * 8 + c[i] * 5) / 18; return { x: h.x + q(0) * f, y: h.y + q(1) * f, z: h.z + q(2) * f }; }
/** The group never falls back behind what it has already done: the first point of the way that counts for each part of the story. */
export const abS = (nr: number) => [0, S.schlaf, S.glocke, S.mulde, S.lichtung][nr] - (nr ? 12 : 0);
/** And the last one: the way passes close to its own later parts, and whoever strays there must be able to turn back. */
export const bisS = (nr: number) => [S.glocke, S.mulde, S.lichtung, S.tor, WEG.length - 1][nr];
/** Where the group is on the way, looked for near its last place s. */
export const wegS = (p: { x: number; z: number }, s: number, nr: number, weit = 30) => { const v = abS(nr), b = bisS(nr), m = Math.max(v, Math.min(b, s)); return zumWeg(p.x, p.z, Math.max(v, m - weit), Math.min(b, m + weit)); };
/** Keeps a person near the way. The middle of the forest is free, so one can also cut straight across. */
export function bleibe(p: { x: number; z: number }, s: number, nr: number, weit: number) {
  const q = wegS(p, s, nr, 45), eng = (p.z < TOR.z + 12 ? 15 - 9.5 * stufe(TOR.z + 12, TOR.z, p.z) : weit) + 34 * stufe(62, 38, Math.hypot(p.x, p.z)); if (q.d > eng) { const m = WEG[q.s], k = 1 - (q.d - eng) / q.d; p.x = m.x + (p.x - m.x) * k; p.z = m.z + (p.z - m.z) * k; }
}
/** The next thing that waits for the group. offen: the flowers that are still whole. */
export function ziel(nr: number, s: number, offen: number[], m: { x: number; z: number }): { x: number; z: number } {
  if (nr === 0) return SCHLAF; if (nr === 1) return { x: GLOCKE.x + 2.6, z: GLOCKE.z + 2.2 }; if (nr === 2 && offen.length) return offen.map((i) => BLUETEN[i]).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
  return nr <= 3 && s >= S.lichtung - 14 ? LICHTUNG : amWeg(nr <= 3 ? s + 9 : Math.min(WEG.length - 3, s + 9));
}
