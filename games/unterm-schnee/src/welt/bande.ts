import * as T from 'three';
import { Schar } from './schar.ts';
import { V, GOLD, type Person, type Welt } from './welt.ts';
export interface Ast { p: T.Vector3 }
interface Klein { p: T.Vector3; von: T.Vector3; nach: T.Vector3; z: 'haengt' | 'sitzt' | 'springt' | 'rennt' | 'wirft' | 'fliegt'; ast: boolean; t: number; dauer: number; dreh: number; s: number; wart: number; art: number; vy: number }
interface Keks { von: T.Vector3; zu: Person; t: number; art: number }
const BROESEL = new T.Color('#c98a4a');
/** The wild tiny Santas of the beard. They hang on the hairs like monkeys, follow the group, stare, throw biscuits, and sit down as soon as there is something to see. */
export class Bande {
  schar: Schar; kekse: Schar; l: Klein[] = []; private w: Welt; private aeste: Ast[]; private y: (x: number, z: number) => number; private wurf = 9; private kn: Keks[] = []; private laut = 0;
  /** While something is being tickled they sit around it. */
  buehne: { x: number; z: number; r: number } | null = null; still = false; ruf: (a: 'schwatz' | 'schrei' | 'treffer', x: number) => void = () => {};
  constructor(w: Welt, klein: T.Object3D, kram: T.Object3D, mat: T.Material, aeste: Ast[], n: number, y: (x: number, z: number) => number) {
    this.w = w; this.aeste = aeste; this.y = y; this.schar = new Schar(klein, ['haengt_1', 'haengt_2', 'sitzt', 'steht', 'wirft_1', 'wirft_2', 'laeuft_1', 'laeuft_2', 'fliegt'], n, mat, !w.leicht); this.kekse = new Schar(kram, ['keks_1', 'keks_2', 'keks_3', 'keks_4'], 6, mat, false);
    for (let i = 0; i < n; i++) { const a = aeste[(i * 7) % aeste.length].p; this.l.push({ p: a.clone(), von: a.clone(), nach: a.clone(), z: 'haengt', ast: true, t: 0, dauer: 1, dreh: i, s: 0.9 + ((i * 0.618) % 1) * 0.5, wart: 1 + ((i * 0.37) % 1) * 5, art: i, vy: 0 }); }
  }
  /** Everybody falls out of the hairs and shrieks. */
  schuettle(kraft = 7) { for (const k of this.l) if (k.z !== 'fliegt') { k.z = 'fliegt'; k.vy = kraft * (0.6 + Math.random() * 0.8); k.von.set((Math.random() - 0.5) * 5, 0, (Math.random() - 0.5) * 5); k.t = 0; } this.ruf('schrei', this.w.mitte.x); }
  private weiter(k: Klein) {
    const M = this.w.mitte, b = this.buehne; k.von.copy(k.p); k.t = 0;
    if (b) { const i = this.l.indexOf(k), a = i * 2.39996 + 0.6, r = b.r + (i % 3) * 1.6, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; if (Math.hypot(k.p.x - x, k.p.z - z) < 0.6) { k.z = 'sitzt'; k.wart = 3 + Math.random() * 5; return; } k.nach.set(x, 0, z); k.z = 'rennt'; k.ast = false; k.dauer = Math.max(0.4, Math.hypot(x - k.p.x, z - k.p.z) / 7.5); return; }
    // Somewhere in sight of the group, but not in arm's reach.
    let best: Ast | null = null, wert = 1e9; for (let i = 0; i < 14; i++) { const a = this.aeste[Math.floor(Math.random() * this.aeste.length)], d = Math.hypot(a.p.x - M.x, a.p.z - M.z), weit = Math.abs(d - 15) + (d < 8 ? 30 : 0) + (a.p.z > M.z + 4 ? 9 : 0) + Math.hypot(a.p.x - k.p.x, a.p.z - k.p.z) * 0.25 + (this.l.some((q) => q !== k && q.nach.distanceToSquared(a.p) < 1.5) ? 40 : 0); if (weit < wert) { wert = weit; best = a; } }
    if (!best) return; k.nach.copy(best.p); k.ast = true; k.z = 'springt'; k.dauer = Math.max(0.5, k.p.distanceTo(best.p) / 12);
  }
  schritt(dt: number, wach: Person[]) {
    const w = this.w, S = this.schar, y = this.y; S.leer(); this.laut -= dt; if (this.laut < 0 && !this.still) { this.laut = 2.5 + Math.random() * 4; const k = this.l[Math.floor(Math.random() * this.l.length)]; if (k && Math.hypot(k.p.x - w.mitte.x, k.p.z - w.mitte.z) < 26) this.ruf('schwatz', k.p.x); }
    if (!this.still && !this.buehne && (this.wurf -= dt) < 0 && wach.length) { this.wurf = 5 + Math.random() * 6; const k = this.l.find((q) => q.z === 'haengt' && Math.abs(Math.hypot(q.p.x - w.mitte.x, q.p.z - w.mitte.z) - 13) < 6); if (k) { k.z = 'wirft'; k.t = 0; } }
    this.l.forEach((k, i) => {
      k.t += dt; const nah = wach.length ? Math.min(...wach.map((p) => Math.hypot(p.x - k.p.x, p.z - k.p.z))) : 99, mx = w.mitte.x - k.p.x, mz = w.mitte.z - k.p.z, zur = Math.atan2(mx, mz); let pose = 'sitzt', neig = 0, roll = 0, dreh = zur;
      if (k.z === 'haengt') { const sw = Math.sin(w.t * 1.7 + i * 1.3); pose = i % 2 ? 'haengt_1' : 'haengt_2'; roll = sw * 0.28; neig = Math.cos(w.t * 1.1 + i) * 0.1; if (!this.still && ((k.wart -= dt) < 0 || nah < 5.5 || this.buehne)) { k.wart = 3 + Math.random() * 7; this.weiter(k); } }
      else if (k.z === 'sitzt') { pose = (i + Math.floor(w.t / 4)) % 4 ? 'sitzt' : 'steht'; k.p.y = y(k.p.x, k.p.z) + (this.buehne ? Math.abs(Math.sin(w.t * 5 + i * 2)) * 0.10 : 0); if (!this.still && (!this.buehne || nah < 1.6)) { if (!this.buehne) this.weiter(k); else if (nah < 1.6) { k.p.x += (k.p.x - w.mitte.x) * dt; k.p.z += (k.p.z - w.mitte.z) * dt; } } }
      else if (k.z === 'springt') { const a = Math.min(1, k.t / k.dauer); k.p.lerpVectors(k.von, k.nach, a); k.p.y += Math.sin(a * Math.PI) * (1.5 + k.dauer * 1.6); pose = a < 0.88 ? 'fliegt' : 'haengt_1'; dreh = Math.atan2(k.nach.x - k.von.x, k.nach.z - k.von.z); neig = (a - 0.5) * 1.1; if (a >= 1) { k.z = 'haengt'; k.p.copy(k.nach); } }
      else if (k.z === 'rennt') { const a = Math.min(1, k.t / k.dauer); k.p.lerpVectors(k.von, k.nach, a); const g = y(k.p.x, k.p.z), oben = Math.max(0, k.von.y - y(k.von.x, k.von.z)) * Math.max(0, 1 - a * 3); k.p.y = g + oben + Math.abs(Math.sin(k.t * 11)) * 0.16; pose = Math.floor(k.t * 7 + i) % 2 ? 'laeuft_1' : 'laeuft_2'; dreh = Math.atan2(k.nach.x - k.von.x, k.nach.z - k.von.z); if (a >= 1) { k.z = 'sitzt'; k.wart = 4; } }
      else if (k.z === 'wirft') { pose = k.t < 0.5 ? 'wirft_1' : 'wirft_2'; k.p.y -= pose && k.t < dt * 1.5 ? 0.95 * k.s : 0; if (k.t >= 0.5 && k.t - dt < 0.5 && wach.length) this.kn.push({ von: k.p.clone().add(V(0, 0.8, 0)), zu: wach[Math.floor(Math.random() * wach.length)], t: 0, art: 1 + (i % 4) }); if (k.t > 1.1) { this.ruf('schwatz', k.p.x); this.weiter(k); } }
      else { k.vy -= 13 * dt; k.p.y += k.vy * dt; k.p.x += k.von.x * dt; k.p.z += k.von.z * dt; pose = 'fliegt'; dreh = k.t * 4 + i; neig = Math.sin(k.t * 5 + i) * 0.8; const g = y(k.p.x, k.p.z); if (k.p.y < g && k.vy < 0) { k.p.y = g; if (this.still) k.vy = -k.vy * 0.4; else this.weiter(k); } }
      let dg = dreh - k.dreh; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); k.dreh += dg * Math.min(1, dt * 9); S.setze(pose, k.p, k.dreh, k.s, neig, roll);
    }); S.fertig();
    this.kekse.leer(); this.kn = this.kn.filter((q) => { q.t += dt / 0.95; const z = V(q.zu.x, y(q.zu.x, q.zu.z) + 1.35, q.zu.z), p = q.von.clone().lerp(z, Math.min(1, q.t)); p.y += Math.sin(Math.min(1, q.t) * Math.PI) * 2.4; if (q.t >= 1) { w.blitz(z, 16, BROESEL, 2.6); w.blitz(z, 5, GOLD, 1.5); const d = Math.hypot(z.x - q.von.x, z.z - q.von.z) || 1; q.zu.vx += ((z.x - q.von.x) / d) * 1.7; q.zu.vz += ((z.z - q.von.z) / d) * 1.7; this.ruf('treffer', z.x); return false; } this.kekse.setze('keks_' + q.art, p, q.t * 9, 0.34, q.t * 11); return true; }); this.kekse.fertig();
  }
}
