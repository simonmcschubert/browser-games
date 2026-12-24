/** Rules and landscape of the first place. Pure functions, used by TV, phone and tests. */
/** The colours of the travellers. They must stay apart on the TV too, in the light of a warm lantern. */
export const FARBEN = ['#ff7a1f', '#3d8bff', '#ff4f9a', '#6fdc3c', '#c07cff', '#ffe034', '#2fe6d0', '#f4f7ff'];
export const TEMPO = 4.3, GRENZE = 104, ATEM_S = 9;
export interface Ort { x: number; z: number; r: number }
export const START: Ort = { x: 2, z: 52, r: 8 }, SEE: Ort = { x: -45, z: 8, r: 19 }, KREIS: Ort = { x: 48, z: -14, r: 9 }, FELL: Ort = { x: -37, z: -47, r: 14 }, BAUM: Ort = { x: 0, z: -72, r: 8 }, HAIN: Ort = { x: 30, z: 27, r: 12 };
/** Where the five stars land, one kind of place each. The way leads through all of them and ends at the great tree. */
export const STERNE: Ort[] = [{ x: 6, z: 27, r: 2 }, { x: HAIN.x, z: HAIN.z, r: 2 }, { x: KREIS.x, z: KREIS.z, r: 2 }, { x: SEE.x, z: SEE.z, r: 2 }, { x: FELL.x, z: FELL.z, r: 2 }];

const hash = (x: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function rausch(x: number, z: number) { const X = Math.floor(x), Z = Math.floor(z), f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), u = f(x - X), v = f(z - Z), a = hash(X, Z), b = hash(X + 1, Z), c = hash(X, Z + 1), d = hash(X + 1, Z + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
export const stufe = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const weg = (x: number, z: number, o: Ort) => Math.hypot(x - o.x, z - o.z), huegel = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
/** Height of the snow in metres. Far away the hills become long, soft and strangely regular. */
export function hoehe(x: number, z: number): number {
  const r = Math.hypot(x, z), fern = stufe(105, 330, r);
  let h = rausch(x / 46, z / 46) * 3.4 + rausch(x / 19 + 7, z / 19) * 0.95 + rausch(x / 7.3, z / 7.3 + 3) * 0.16;
  h += huegel(x, z, 0, -78, 30, 26) * 11 + huegel(x, z, 78, 30, 30, 50) * 9 + huegel(x, z, -88, -30, 26, 60) * 12;
  h += fern * (17 + 9 * Math.sin(Math.atan2(z, x) * 3 + 0.6) + rausch(x / 210, z / 210) * 26 + rausch(x / 85, z / 85) * 7);
  const s = weg(x, z, SEE), tief = -1.4, flach = (o: Ort, y: number, k: number) => { const m = 1 - stufe(o.r * 0.75, o.r * k, weg(x, z, o)); h = h * (1 - m) + y * m; };
  h = tief + (h - tief) * stufe(SEE.r - 1, SEE.r + 15, s) - (1 - stufe(SEE.r - 6, SEE.r + 1.5, s)) * 0.6;
  flach(KREIS, 1.6, 2.4); flach(FELL, 0.8, 1.9); flach(START, 1.2, 2.6); return h;
}
export const EIS_Y = -1.45;
/** 0 to 1: four seconds in, five seconds out. */
export function zug(t: number) { const p = ((t % ATEM_S) + ATEM_S) % ATEM_S; return p < 4 ? 0.5 - 0.5 * Math.cos((p / 4) * Math.PI) : 0.5 + 0.5 * Math.cos(((p - 4) / 5) * Math.PI); }
/** How much a point rises with every breath, in metres. The same formula is in the shaders. */
export const hebt = (x: number, z: number) => 1.5 * huegel(x, z, -20, -30, 60, 70) + 1.1 * huegel(x, z, 70, 40, 60, 60) + 0.25;

export interface Baeumchen { x: number; z: number; art: 0 | 1 | 2; s: number; dreh: number; kugeln: boolean }
/** Firs grow in loose groups and leave the special places free. */
export function wald(): Baeumchen[] {
  const l: Baeumchen[] = []; let n = 0; const frei = (x: number, z: number) => weg(x, z, SEE) > SEE.r + 5 && weg(x, z, KREIS) > 15 && weg(x, z, FELL) > 18 && weg(x, z, BAUM) > 26 && weg(x, z, START) > 11 && weg(x, z, STERNE[0]) > 7 && Math.abs(x - (z - 52) * 0.02) > 3.2;
  for (let i = 0; i < 4200 && l.length < 150; i++) {
    const a = hash(i, 11) * 6.2832, r = Math.sqrt(hash(i, 23)) * 135, x = Math.cos(a) * r, z = Math.sin(a) * r, hain = Math.exp(-((weg(x, z, HAIN) / 17) ** 2)), dicht = rausch(x / 27 + 40, z / 27) * 0.5 + 0.22 + hain * 0.9 + stufe(88, 112, r) * 0.35; if (!frei(x, z) || hash(i, 5) > dicht) continue; if (weg(x, z, HAIN) < 4.5) continue;
    if (l.some((b) => Math.hypot(b.x - x, b.z - z) < 3.4 + hash(i, 9) * 2.6)) continue; l.push({ x, z, art: (n++ % 3) as 0 | 1 | 2, s: 0.75 + hash(i, 31) * 0.55, dreh: hash(i, 37) * 6.28, kugeln: r < 100 });
  } return l;
}
export const STEINE = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * 6.2832 + 0.35; return { x: KREIS.x + Math.sin(a) * 7.6, z: KREIS.z + Math.cos(a) * 7.6, dreh: a + Math.PI }; });

/** Moves somebody, keeps them inside the world, out of trunks and near the group. */
export function gehe(p: { x: number; z: number }, ix: number, iz: number, dt: number, hart: { x: number; z: number; r: number }[], mitte: { x: number; z: number }, leine: number) {
  let x = p.x + ix * TEMPO * dt, z = p.z + iz * TEMPO * dt; const d = Math.hypot(x - mitte.x, z - mitte.z);
  if (d > leine) { const k = Math.min(1, (d - leine) * 0.9 * dt); x += (mitte.x - x) * k; z += (mitte.z - z) * k; const e = Math.hypot(x - mitte.x, z - mitte.z), max = leine + 6; if (e > max) { x = mitte.x + ((x - mitte.x) / e) * max; z = mitte.z + ((z - mitte.z) / e) * max; } }
  for (const h of hart) { const ax = x - h.x, az = z - h.z, e = Math.hypot(ax, az); if (e < h.r) { const nx = e > 0.01 ? ax / e : 1, nz = e > 0.01 ? az / e : 0, tx = -nz, tz = nx, s = tx * ix + tz * iz < 0 ? -1 : 1, k = TEMPO * 0.7 * dt * Math.hypot(ix, iz); x = h.x + nx * h.r + tx * s * k; z = h.z + nz * h.r + tz * s * k; } }
  const r = Math.hypot(x, z); if (r > GRENZE) { x *= GRENZE / r; z *= GRENZE / r; } p.x = x; p.z = z;
}

/** What the TV can show on a phone, and what a phone sends. */
export type Bild = { b: 'laterne'; c: string; /** The button that starts the game or the next place. */ los: '' | 'Set off' | 'Go on'; an: boolean; stern: number; z?: [zeichen: number, nr: number] } | Stueck | { b: 'dunkel' } | { b: 'wal'; hell: boolean }
  | { b: 'stern'; c: string } | { b: 'pause'; an: boolean };
/** A piece of a puzzle: some bells (color, size, and whether they call), or a patch of ticklish skin: `i` is the number of the itch and x, y where it sits (0 to 1), 0 means that nothing itches here. Or a lever: `i` is how much is broken already, `r` the last, red one. */
export type Stueck = { b: 'glocke'; c: string; g: { i: number; c: string; s: number; ruft?: boolean }[] } | { b: 'haut'; c: string; i: number; x: number; y: number }
  | { b: 'hebel'; c: string; i: number; r: boolean };
export type VomHandy = { k: 'joy'; x: number; y: number } | { k: 'los' } | /** A finger touches the phone: here I am. */ { k: 'hier' } | { k: 'wal' } | { k: 'laeut'; i: number } | { k: 'kitzel'; i: number; w: number } | { k: 'hebel' };
