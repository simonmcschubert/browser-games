import * as T from 'three';
import { G } from './glsl.ts';
import { bunt, form, Schar } from './schar.ts';
import { GOLD, V, type Ort, type Person, type Schein, type Welt } from './welt.ts';
/** Sounds of the creatures: name, loudness, options. */
export const WESEN_TON: [string, number, { rate?: number; echo?: number; abstand?: number }?][] = [['l-schrei-1', 0.55, { echo: 0.3 }], ['l-schrei-2', 0.55, { echo: 0.3 }], ['l-schrei-3', 0.55, { echo: 0.3 }], ['l-schrei-4', 0.55, { echo: 0.3 }], ['l-trappeln', 0.4, { abstand: 2 }], ['l-knack', 0.8], ['l-huepf', 0.4, { abstand: 0.25 }], ['k-rutsch', 0.22, { abstand: 5, echo: 0.3 }], ['k-knirsch', 0.3, { abstand: 6 }]];
const TON = { schrei: 0, trappeln: 4, knack: 5, huepf: 6, rutsch: 7, knirsch: 8 }, KRAM = ['stange_1', 'stange_2', 'geschenk_1', 'geschenk_2', 'geschenk_3', 'geschenk_4', 'keks_1', 'keks_2', 'keks_3', 'keks_4', 'schlitten', 'orange', 'zimt', 'nuss', 'kerze', 'brezel'], POSEN = ['ruhe', 'dreht', 'nah', 'schleicht', 'unschuld'], KRUEMEL = new T.Color('#c98a4a');
/** Things nobody can walk through, with their radius at size 1. */
const DICK: Record<string, number> = { stange_1: 0.25, stange_2: 0.4, schlitten: 1.1, kerze: 0.35, geschenk_1: 0.55, geschenk_2: 0.55, geschenk_3: 0.55, geschenk_4: 0.55 };
interface Mann { x: number; z: number; r: number; dreh: number; pose: string; weg: number; ruht: number; da: boolean }
interface Keksling { x: number; z: number; dreh: number; t: number; z0: 'lugt' | 'rennt' | 'weg' | 'kommt' | 'winkt'; vx: number; vz: number; hat: boolean; s: number }
export interface Punkt { x: number; z: number }
/** Something Christmassy that lies around: kind, place, size, heading, lean, how deep it is sunk in. */
export type Ding = [art: string, x: number, z: number, s?: number, dreh?: number, schief?: number, tief?: number];
export interface Plan {
  dinge?: Ding[]; /** The ground, where `y` of the place also lifts the travellers. */ boden?: (x: number, z: number) => number; /** Things float and bob. */ schwimmt?: boolean; /** The ground never moves here: heights are asked for once. */ fest?: boolean;
  /** How many snowmen follow the group right now, and where one may stand. */ maenner?: () => number; erlaubt?: (x: number, z: number) => boolean; erster?: Punkt & { dreh: number };
  /** Where gingerbread people peek out, and where the one without a leg looks for it. */ stamm?: Punkt[]; heim?: Punkt; haus?: Punkt & { dreh: number; s: number }; /** Two of them have a slipper for a boat and go round this place. */ boot?: Punkt & { r: number };
}
/** The guests of the journey: snowmen who only move when nobody looks, the shy gingerbread tribe, and what Christmas has lost on the way. */
export class Wesen {
  static modelle = ['schneemann', 'lebkuchen', 'kram']; o = new T.Group(); private w: Welt; private ort: Ort; private p: Plan; private kram: Schar; private mann: Schar; private tuch: T.Mesh; private leb: Schar; private l: Mann[] = []; private volk: Keksling[] = []; private hoch: number[] = []; private bild = new T.Frustum(); private kugel = new T.Sphere(new T.Vector3(), 2.6); private M = new T.Matrix4(); private bein: { x: number; z: number; wer: Person | null; t: number; p: T.Vector3; herr: Keksling } | null = null; private schal: Person | null = null; private boot: T.Mesh | null = null; private verloren = false; private u = 0;
  constructor(w: Welt, ort: Ort, m: Record<string, T.Object3D>, p: Plan) {
    this.w = w; this.ort = ort; this.p = p; const mat = bunt(), n = p.maenner ? 8 : 0; this.kram = new Schar(m.kram, KRAM, Math.max(1, ...KRAM.map((k) => (p.dinge ?? []).filter((d) => d[0] === k).length)), bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.13, .11, .10);' })); this.mann = new Schar(m.schneemann, [...POSEN, 'schal'], 8, mat); this.leb = new Schar(m.lebkuchen, ['laeuft_1', 'laeuft_2', 'huepft', 'bein', 'lugt', 'winkt', 'steht'], 26, bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.34, .24, .16);' }));
    this.tuch = new T.Mesh(form(m.schneemann, 'schal_tuch'), bunt({}, { color: '#c03028' })); this.tuch.castShadow = true; this.tuch.visible = false; this.tuch.frustumCulled = false; this.o.add(this.kram.o, this.mann.o, this.leb.o, this.tuch); this.kram.o.traverse((q) => { q.castShadow = !w.leicht; });
    for (let i = 0; i < n; i++) { const e = i ? null : p.erster; const q: Mann = { x: e?.x ?? 0, z: e?.z ?? -900, r: 0.75, dreh: e?.dreh ?? 0, pose: 'ruhe', weg: 0, ruht: i * 1.3, da: !!e }; this.l.push(q); ort.hart.push(q); }
    for (const s of p.stamm ?? []) for (let i = 0; i < 3; i++) this.volk.push({ x: s.x + (i - 1) * 0.75, z: s.z + ((i * 7) % 3) * 0.35, dreh: 0, t: i * 0.7, z0: 'lugt', vx: 0, vz: 0, hat: true, s: 1.3 + ((i * 0.37) % 0.4) });
    if (p.haus) { const h = new T.Mesh(form(m.lebkuchen, 'haus'), mat), f = new T.Mesh(form(m.lebkuchen, 'haus_fenster'), new T.MeshBasicMaterial({ color: new T.Color(3.2, 1.7, 0.6) })); for (const q of [h, f]) { q.position.set(p.haus.x, this.y(p.haus.x, p.haus.z) - 0.1, p.haus.z); q.rotation.y = p.haus.dreh; q.scale.setScalar(p.haus.s); } h.castShadow = h.receiveShadow = true; this.o.add(h, f); ort.hart.push({ x: p.haus.x, z: p.haus.z, r: 1.9 * p.haus.s }); }
    if (p.boot) { this.boot = new T.Mesh(form(m.panne, 'pantoffel'), mat); this.boot.castShadow = true; this.o.add(this.boot); }
    for (const [art, x, z, s = 1] of p.dinge ?? []) if (art in DICK) ort.hart.push({ x, z, r: DICK[art] * s }); ort.szene.add(this.o);
  }
  private y(x: number, z: number) { return this.p.boden ? this.p.boden(x, z) : this.ort.y(x, z); }
  private ton(n: number, x: number) { this.w.on('wesen', n, null, x); }
  /** Does the camera see this spot, its mirror image in the water, or the long shadow the moon throws from there? */
  private sieht(x: number, z: number) {
    const y = this.y(x, z) + 1, m = G.uMond.value, k = Math.min(4, 2 / Math.max(0.1, m.y)), da = (a: number, b: number, c: number) => { this.kugel.center.set(a, b, c); return this.bild.intersectsSphere(this.kugel); };
    return da(x, y, z) || (this.p.schwimmt ? da(x, -y, z) : da(x - m.x * k, y - 1, z - m.z * k) || da(x - m.x * k * 2, y - 1, z - m.z * k * 2));
  }
  schritt(dt: number, wach: Person[]) {
    this.u += dt; const w = this.w, c = w.cam; c.updateMatrixWorld(); this.bild.setFromProjectionMatrix(this.M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); const spielt = w.phase === 'reise' || w.phase === 'baum';
    if (spielt) for (const q of this.l) this.schleiche(q, dt); this.kekse(dt, spielt ? wach : []); this.zeige();
  }
  /** He may only change his place or his pose while the camera cannot see him. */
  private schleiche(q: Mann, dt: number) {
    const w = this.w, M = w.mitte, i = this.l.indexOf(q); q.ruht -= dt; if (q.da && this.sieht(q.x, q.z)) { q.weg = 0; return; } q.weg += dt; if (i >= this.p.maenner!()) return; if (q.weg < 0.5 || q.ruht > 0) return; q.ruht = 1.2 + Math.random() * 1.5;
    const Z = this.ort.zielOrt(), dx = Z.x - M.x, dz = Z.z - M.z, dl = Math.hypot(dx, dz) || 1; for (let k = 0; k < 14; k++) {
      const amZiel = k % 3 !== 2 && dl > 14, a = Math.random() * 6.283, r = amZiel ? 4.5 + Math.random() * 6 : 9 + Math.random() * 9, x = (amZiel ? Z.x : M.x) + Math.sin(a) * r, z = (amZiel ? Z.z : M.z) + Math.cos(a) * r; if (!(this.p.erlaubt?.(x, z) ?? true) || this.sieht(x, z)) continue;
      const t = Math.max(0, Math.min(1, ((x - M.x) * dx + (z - M.z) * dz) / (dl * dl))); if (Math.hypot(x - M.x - dx * t, z - M.z - dz * t) < 2.6 || Math.hypot(x - c0(w).x, z - c0(w).z) < 5) continue; if (this.ort.hart.some((h) => h !== q && Math.hypot(h.x - x, h.z - z) < h.r + 1.6) || [...w.leute.values()].some((p) => Math.hypot(p.x - x, p.z - z) < 4.5)) continue;
      q.x = x; q.z = z; q.da = true; q.ruht = 7 + Math.random() * 8; q.dreh = Math.atan2(M.x - x, M.z - z); q.pose = POSEN[Math.floor(Math.random() * POSEN.length)]; const d = Math.hypot(x - M.x, z - M.z); if (d < 20) this.ton(Math.random() < 0.5 ? TON.rutsch : TON.knirsch, x);
      // Sooner or later one of them wears somebody's scarf.
      if (i === 2) { q.pose = 'schal'; if (!this.schal) { const l = w.wach(); this.schal = l[Math.floor(Math.random() * l.length)] ?? null; if (this.schal) { this.schal.w.schal.visible = false; (this.tuch.material as T.MeshStandardMaterial).color.copy(this.schal.farbe); } } } return;
    }
    q.dreh = Math.atan2(M.x - q.x, M.z - q.z);
  }
  /** The tribe peeks. When somebody comes near it runs, and the first who runs loses a leg. It bounces onto the way, right in front of the group. */
  private kekse(dt: number, wach: Person[]) {
    const w = this.w, M = w.mitte; for (const [i, k] of this.volk.entries()) {
      k.t += dt; if (k.z0 === 'lugt') { k.dreh = Math.atan2(M.x - k.x, M.z - k.z); const n = wach.find((p) => Math.hypot(p.x - k.x, p.z - k.z) < 7.5); if (!n) continue; const g = Math.floor(i / 3), a = Math.atan2(k.x - n.x, k.z - n.z) + (g % 2 ? 0.7 : -0.7); for (const q of this.volk.slice(g * 3, g * 3 + 3)) if (q.z0 === 'lugt') { const b = a + (Math.random() - 0.5) * 0.9, v = 5.6 + Math.random() * 1.6; Object.assign(q, { z0: 'rennt', t: -Math.random() * 0.25, vx: Math.sin(b) * v, vz: Math.cos(b) * v }); } this.ton(TON.schrei + (g % 4), k.x); this.ton(TON.trappeln, k.x); }
      else if (k.z0 === 'rennt') { if (k.t < 0) continue; const s = k.hat ? 1 : 0.62; k.x += k.vx * dt * s; k.z += k.vz * dt * s; k.dreh = Math.atan2(k.vx, k.vz) + Math.sin(k.t * 9 + i) * 0.25; if (!this.verloren && this.p.heim && i % 3 === 1 && k.t > 0.6) { k.hat = false; this.verloren = true; const Z = this.ort.zielOrt(), zx = Z.x - M.x, zz = Z.z - M.z, zl = Math.hypot(zx, zz) || 1; this.bein = { x: M.x + (zx / zl) * 5.5, z: M.z + (zz / zl) * 5.5, wer: null, t: 0, p: V(k.x, this.y(k.x, k.z) + 0.3, k.z), herr: k }; this.ton(TON.knack, k.x); this.w.blitz(this.bein.p, 24, KRUEMEL, 2); } if (!k.hat && Math.sin(k.t * 9) > 0.97) this.ton(TON.huepf, k.x); if (k.t > 5 || (k.t > 1.6 && !this.sieht(k.x, k.z))) k.z0 = 'weg'; }
      else if (k.z0 === 'kommt') { const b = this.bein; if (!b?.wer) { k.z0 = 'weg'; continue; } const dx = b.wer.x - k.x, dz = b.wer.z - k.z, d = Math.hypot(dx, dz); k.dreh = Math.atan2(dx, dz); if (d > 1.7) { k.x += (dx / d) * dt * 3.4; k.z += (dz / d) * dt * 3.4; if (Math.sin(k.t * 9) > 0.95) this.ton(TON.huepf, k.x); } else { k.hat = true; k.z0 = 'winkt'; k.t = 0; this.w.blitz(b.p, 40, GOLD, 2.4); this.bein = null; this.w.on('nimm', 0, null, k.x); } }
      else if (k.z0 === 'winkt' && k.t > 3.4) { const a = Math.random() * 6.283; Object.assign(k, { z0: 'rennt', t: 0, vx: Math.sin(a) * 6, vz: Math.cos(a) * 6 }); }
    }
    // The lost leg can be picked up by walking over it. It then follows its finder, until its owner dares to come.
    const b = this.bein, H = this.p.heim; if (!b) return; b.t += dt; if (b.wer && !b.wer.da) { b.x = b.wer.x; b.z = b.wer.z; b.wer = null; } if (!b.wer) { const f = Math.min(1, dt * 2.6); b.p.set(b.p.x + (b.x - b.p.x) * f, this.y(b.p.x, b.p.z) + 0.16 + 0.05 * Math.sin(this.u * 3) + 1.7 * Math.abs(Math.sin(b.t * 4.2)) * Math.max(0, 1 - b.t / 1.5), b.p.z + (b.z - b.p.z) * f); const p = b.t > 1.2 ? wach.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < 1.3) : undefined; if (p) { b.wer = p; this.w.blitz(b.p, 30, GOLD, 1.8); this.w.on('nimm', 0, p, p.x); } return; }
    const p = b.wer, z = V(p.x - Math.sin(p.w.dreh) * 1.1, this.y(p.x, p.z) + 1.25 + 0.12 * Math.sin(this.u * 2.2), p.z - Math.cos(p.w.dreh) * 1.1); b.p.lerp(z, Math.min(1, dt * 3)); if (H && b.herr.z0 === 'weg' && Math.hypot(p.x - H.x, p.z - H.z) < 13) for (let k = 0; k < 10; k++) { const a = Math.random() * 6.283, x = p.x + Math.sin(a) * 13, y = p.z + Math.cos(a) * 13; if (k < 9 && this.sieht(x, y)) continue; Object.assign(b.herr, { x, z: y, z0: 'kommt', t: 0 }); break; }
  }
  private zeige() {
    const y = (x: number, z: number) => this.y(x, z), P = this.p, u = this.u; if (!P.fest || !this.hoch.length) { this.kram.leer(); this.hoch = []; for (const [i, d] of (P.dinge ?? []).entries()) { const [art, x, z, s = 1, dreh = i * 1.7, schief = 0, tief = 0] = d, h = P.schwimmt ? 0.1 * Math.sin(u * 0.9 + i * 1.7) : y(x, z); this.hoch.push(h); this.kram.setze(art, V(x, h - tief, z), dreh, s, schief + (P.schwimmt ? 0.12 * Math.sin(u * 0.7 + i) : 0), schief * 0.6 + (P.schwimmt ? 0.1 * Math.cos(u * 0.8 + i * 2) : 0)); } this.kram.fertig(); if (!this.hoch.length) this.hoch.push(0); }
    this.mann.leer(); let tuch: Mann | null = null; for (const q of this.l) if (q.da) { this.mann.setze(q.pose, V(q.x, y(q.x, q.z) - 0.08, q.z), q.dreh, 1); if (q.pose === 'schal') tuch = q; } this.mann.fertig(); this.tuch.visible = !!tuch; if (tuch) { this.tuch.position.set(tuch.x, y(tuch.x, tuch.z) - 0.08, tuch.z); this.tuch.rotation.y = tuch.dreh; }
    this.leb.leer(); const f = Math.floor(u * 7), B = P.boot; if (B && this.boot) { const a = u * 0.045 + 2.2, b = this.boot, wippt = 0.05 * Math.sin(u * 1.3); b.position.set(B.x + Math.sin(a) * B.r, 0.18 + 0.1 * Math.sin(u * 1.1), B.z + Math.cos(a) * B.r); b.scale.setScalar(0.42); b.rotation.set(wippt, a + Math.PI / 2, wippt); for (const [i, v] of [-0.9, 0.5].entries()) this.leb.setze(i ? 'winkt' : 'steht', V(b.position.x + Math.cos(a) * v, b.position.y + 0.12, b.position.z - Math.sin(a) * v), a + Math.PI + (i ? 0.3 : -0.4), 1.5, 0, 0.14 * Math.sin(Math.floor(u * 6) * 1.6 + i)); }
    for (const [i, k] of this.volk.entries()) { if (k.z0 === 'weg') continue; const h = y(k.x, k.z), renn = k.z0 === 'rennt' && k.t >= 0, hu = !k.hat && k.z0 !== 'winkt'; if (k.z0 === 'lugt') this.leb.setze('lugt', V(k.x, h - 0.02, k.z), k.dreh, k.s, 0, 0.14 * Math.sin(Math.floor(u * 3 + i) * 1.3)); else if (hu) this.leb.setze('huepft', V(k.x, h + Math.abs(Math.sin(k.t * 9)) * 0.42, k.z), k.dreh, k.s, 0.1); else this.leb.setze(renn ? 'laeuft_' + (((f + i) % 2) + 1) : k.z0 === 'winkt' ? 'winkt' : 'steht', V(k.x, h + (renn ? Math.abs(Math.sin(k.t * 11)) * 0.12 : 0), k.z), k.dreh, k.s, renn ? 0.16 : 0, k.z0 === 'winkt' ? 0.15 * Math.sin(Math.floor(u * 7) * 1.6) : 0); }
    if (this.bein) this.leb.setze('bein', this.bein.p, this.bein.wer ? u * 1.4 : 0.7, 1.15, this.bein.wer ? 0.2 : 1.2); this.leb.fertig();
  }
  lichter(schein: Schein) { const b = this.bein, h = this.p.haus; if (b) schein(b.p, GOLD, 0.35 + 0.1 * Math.sin(this.u * 4), 1.1); if (h) { const y = this.y(h.x, h.z), v = V(Math.sin(h.dreh), 0, Math.cos(h.dreh)); schein(V(h.x + v.x * 1.4, y + 1.1, h.z + v.z * 1.4), GOLD, 0.30, 4.5); } for (const [i, d] of (this.p.dinge ?? []).entries()) if (d[0] === 'kerze') { const s = d[3] ?? 1, p = V(d[1], (this.p.fest ? this.hoch[i] ?? 0 : this.y(d[1], d[2])) + 1.3 * s - (d[6] ?? 0), d[2]); schein(p, GOLD, 0.6 + 0.1 * Math.sin(this.u * 9 + i), 0.9 * s); schein(p, GOLD, 0.09, 5); } }
  /** Whoever lost a scarf gets it back when the group goes on. */
  ende() { if (this.schal) this.schal.w.schal.visible = true; this.schal = null; }
}
const c0 = (w: Welt) => w.cam.position;
