import * as T from 'three';
import { stufe } from '../regeln.ts';
/** The way through place 3 as pure geometry, so that tests can walk it. */
export const PI = Math.PI, klemm = (a: number, b: number, x: number) => Math.max(a, Math.min(b, x));
const V = () => new T.Vector3(), misch = (a: number, b: number, k: number) => a + (b - a) * k;

/* ---------- The way: one line through the whole place. s is the distance walked on it, d the distance to its side. ---------- */
export const HALLE = { x: 30, z: -50, r: 53, h: 58, oben: 9 };
export const R0 = 42, STEIG = 29, PSI0 = PI * 1.25, PHI_ENDE = 0.93 * 2 * PI, WINDEN = 4.2, MOND_R = 12.5, SCHRITT = 0.5;
export const spirale = (phi: number) => R0 - (STEIG * phi) / (2 * PI), bogen = (u: number) => 2 * PI * (R0 * u - (STEIG * u * u) / 2), aufRad = (phi: number) => { const r = spirale(phi), p = PSI0 + phi; return new T.Vector3(HALLE.x + r * Math.cos(p), 0, HALLE.z + r * Math.sin(p)); };
export function baueWeg() {
  const knoten = [[60, 95], [44, 74], [27, 63], [13, 45], [-6, 34], [-26, 44], [-40, 62], [-55, 61], [-61.3, 46], [-60.64, 34], [-60, 26], [-59.2, 16], [-58.4, 6], [-57.6, -4], [-56.8, -14], [-56, -24], [-55.2, -34], [-54.4, -43], [-48.5, -57], [-33, -70], [-14, -74]].map(([x, z]) => new T.Vector3(x, 0, z)); knoten.push(aufRad(0), aufRad(0.12), aufRad(0.25));
  const k = new T.CatmullRomCurve3(knoten, false, 'centripetal'), roh: T.Vector3[] = [], teile = knoten.length - 1; for (let i = 0; i <= (teile - 2) * 80; i++) roh.push(k.getPoint(i / 80 / teile)); for (let i = 1; i <= 700; i++) roh.push(aufRad((i / 700) * PHI_ENDE));
  const P: T.Vector3[] = [roh[0].clone()]; let rest = SCHRITT; for (let i = 1; i < roh.length; i++) { let a = roh[i - 1]; const b = roh[i]; let l = a.distanceTo(b); while (l >= rest) { a = a.clone().lerp(b, rest / l); P.push(a); l = a.distanceTo(b); rest = SCHRITT; } rest -= l; } return P;
}
export const P = baueWeg(), N = P.length, TA = P.map((_, i) => P[Math.min(N - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
export const sBei = (x: number, z: number) => { let b = 0, m = 1e9; for (let i = 0; i < N; i++) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < m) { m = d; b = i; } } return b * SCHRITT; };
/** The stations on the way. */
export const S = (() => { const start = 20, rim = sBei(-60, 22), spiral = sBei(aufRad(0).x, aufRad(0).z), ende = (N - 1) * SCHRITT; let tor = spiral; while (Math.hypot(P[Math.round(tor / SCHRITT)].x - HALLE.x, P[Math.round(tor / SCHRITT)].z - HALLE.z) < 50.5) tor -= SCHRITT; return { start, wind: sBei(16, 49), glocken: sBei(-28, 46), iris: sBei(-57, 58), rim, drueben: rim + 57.6, tor, spiral, ende }; })();
export const KNOCHEN = [0, 1, 2].map((i) => S.rim + 9.6 + i * 19.2);
export const KIPP = 0.21, HEB = 9 * Math.sin(KIPP);
export const bei = (s: number, o = V()) => { const f = klemm(0, N - 1.001, s / SCHRITT), i = Math.floor(f); return o.copy(P[i]).lerp(P[i + 1], f - i); }, richtung = (s: number, o = V()) => o.copy(TA[Math.round(klemm(0, N - 1, s / SCHRITT))]);
export const glocke = (s: number, m: number, b: number) => Math.exp(-(((s - m) / b) ** 2));
/** Half the width of the passage, its height, how deep its floor lies, and half the width that can be walked on. */
export const weite = (s: number) => { const ab = stufe(S.rim - 13, S.rim + 6, s) * (1 - stufe(S.drueben - 6, S.drueben + 13, s)); return 8.3 + 4 * glocke(s, 4, 22) + 3.2 * glocke(s, S.wind, 13) + 5.4 * glocke(s, S.glocken, 15) - 1.2 * glocke(s, S.iris, 7) + 16 * ab; };
export const tief = (s: number) => 30 * stufe(S.rim, S.rim + 3.5, s) * (1 - stufe(S.drueben - 3.5, S.drueben, s)), hochBei = (s: number) => weite(s) * 1.78 - 9 * stufe(S.rim - 8, S.rim + 8, s) * (1 - stufe(S.drueben - 8, S.drueben + 8, s));
export const breite = (s: number) => (s > S.rim && s < S.drueben ? 1.75 : misch(Math.min(8, weite(s) * 0.6), 3.3, stufe(S.tor, S.spiral + 8, s)) * (1 - 0.5 * glocke(s, S.rim, 3) - 0.5 * glocke(s, S.drueben, 3)));
/** The floor is flatter than a circle, and level where it meets the hall. */
export const flach = (th: number, s: number) => misch(0.36 * (1 - stufe(S.tor - 16, S.tor - 3, s) * (1 - stufe(0.7, 1.3, Math.abs(th)))), 1, stufe(0.0, 1.3, Math.abs(th)) * (1 - stufe(S.tor - 16, S.tor - 3, s) * (1 - stufe(0.7, 1.3, Math.abs(th)))));
export const mulde = (s: number, d: number) => { const th = Math.asin(klemm(-0.98, 0.98, d / weite(s))); return hochBei(s) * 0.5 * (1 - Math.cos(th)) * flach(th, s); };
/** Nearest point on the way. */
export function suche(x: number, z: number, um = -1) { let b = 0, m = 1e9; const a = um < 0 ? 0 : Math.max(0, Math.floor((um - 14) / SCHRITT)), e = um < 0 ? N : Math.min(N, Math.ceil((um + 14) / SCHRITT)); for (let i = a; i < e; i++) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < m) { m = d; b = i; } } const t = TA[b], dx = x - P[b].x, dz = z - P[b].z; return { s: klemm(0, S.ende, b * SCHRITT + dx * t.x + dz * t.z), d: -dx * t.z + dz * t.x }; }
/** Ground of the hall: a hill with a spiral path, every turn higher than the one before. Also returns where on the way this ground belongs. */
export function huegel(x: number, z: number) {
  const dx = x - HALLE.x, dz = z - HALLE.z, r = Math.hypot(dx, dz), a = (((Math.atan2(dz, dx) - PSI0) % (2 * PI)) + 2 * PI) % (2 * PI), hy = (p: number) => HALLE.oben * klemm(0, 1, p / PHI_ENDE), sy = (p: number) => S.spiral + (p < 0 ? p * R0 : bogen(Math.min(p, PHI_ENDE) / (2 * PI)));
  let p = a - 2 * PI; while (spirale(p + 2 * PI) >= r) p += 2 * PI; const r1 = spirale(p), r2 = spirale(p + 2 * PI); let y: number, s: number;
  if (r > r1) { y = hy(p); s = sy(p); } else { const w = 4 / STEIG, t = (r1 - r) / (r1 - r2), k = stufe(w, 1 - w, t); y = misch(hy(p), hy(p + 2 * PI), k); s = misch(sy(p), sy(p + 2 * PI), k); y += Math.sin(t * PI) ** 2 * (Math.sin(r * 2.1 + a * 3) * 0.16 + Math.sin(a * 23 + r * 0.4) * 0.12) * (r > 14 ? 1 : 0); }
  const frei = Math.min(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), 1); if (r > 46) y += 0.02 * (r - 46) ** 2 * stufe(0.35, 0.7, frei); y -= 4.6 * (1 - stufe(3, 13, r)); return { y, s, r };
}
export const MOND = new T.Vector3(HALLE.x, HALLE.oben + 8.4, HALLE.z);
