import * as T from 'three';
import { stufe } from '../regeln.ts';
import { G } from './glsl.ts';
import { Blickfeld } from './fremde.ts';
import { bunt, form, Schar } from './schar.ts';
import { GOLD, V, type Ort, type Person, type Schein, type Welt } from './welt.ts';
/** Sounds of the creatures: name, loudness, options. */
export const WESEN_TON: [string, number, { rate?: number; echo?: number; abstand?: number }?][] = [['l-schrei-1', 0.26, { echo: 0.3 }], ['l-schrei-2', 0.26, { echo: 0.3 }], ['l-schrei-3', 0.26, { echo: 0.3 }], ['l-schrei-4', 0.26, { echo: 0.3 }], ['l-trappeln', 0.2, { abstand: 2 }], ['l-knack', 0.8], ['l-huepf', 0.4, { abstand: 0.25 }], ['k-rutsch', 0.22, { abstand: 5, echo: 0.3 }], ['k-knirsch', 0.3, { abstand: 6 }]];
const TON = { schrei: 0, trappeln: 4, knack: 5, huepf: 6, rutsch: 7, knirsch: 8 }, KRAM = ['stange_1', 'stange_2', 'geschenk_1', 'geschenk_2', 'geschenk_3', 'geschenk_4', 'keks_1', 'keks_2', 'keks_3', 'keks_4', 'schlitten', 'orange', 'zimt', 'nuss', 'kerze', 'brezel'], POSEN = ['ruhe', 'dreht', 'nah', 'schleicht', 'unschuld'], KRUEMEL = new T.Color('#c98a4a');
/** So many seconds a snowman stays in sight, and then sinks into the snow. */
const BLEIBT = 11, SINKT = 12;
/** Things nobody can walk through, with their radius at size 1. */
const DICK: Record<string, number> = { stange_1: 0.25, stange_2: 0.4, schlitten: 1.1, kerze: 0.35, geschenk_1: 0.55, geschenk_2: 0.55, geschenk_3: 0.55, geschenk_4: 0.55 };
interface Mann { x: number; z: number; r: number; dreh: number; pose: string; /** Seconds in sight, out of sight, and until he comes again. */ sicht: number; weg: number; ruht: number; da: boolean; mal: number }
interface Keksling { x: number; z: number; dreh: number; t: number; z0: 'lugt' | 'rennt' | 'weg' | 'kommt' | 'winkt'; vx: number; vz: number; hat: boolean; s: number }
export interface Punkt { x: number; z: number }
/** Something Christmassy that lies around: kind, place, size, heading, lean, how deep it is sunk in. */
export type Ding = [art: string, x: number, z: number, s?: number, dreh?: number, schief?: number, tief?: number];
export interface Plan {
  dinge?: Ding[]; /** The ground, where `y` of the place also lifts the travellers. */ boden?: (x: number, z: number) => number; /** Things float and bob. */ schwimmt?: boolean; /** The ground never moves here: heights are asked for once. */ fest?: boolean;
  /** A single snowman shows up now and then, far from the way. This says where he may stand. */ mann?: (x: number, z: number) => boolean;
  /** Where gingerbread people peek out, and where the one without a leg looks for it. */ stamm?: Punkt[]; heim?: Punkt; haus?: Punkt & { dreh: number; s: number }; /** Two of them have a slipper for a boat and go round this place. */ boot?: Punkt & { r: number }; /** May a single gingerbread man run off between the hairs right now? */ huscht?: () => boolean;
}
/** The guests of the journey: a snowman who is hardly ever there and never moves while somebody looks, a shy gingerbread family, and what Christmas has lost on the way. */
export class Wesen {
  static modelle = ['schneemann', 'lebkuchen', 'kram']; o = new T.Group(); private w: Welt; private ort: Ort; private p: Plan; private kram: Schar; private mann: Schar; private tuch: T.Mesh; private leb: Schar; private m: Mann | null = null; private volk: Keksling[] = []; private hoch: number[] = []; private feld = new Blickfeld(); private bein: { x: number; z: number; wer: Person | null; t: number; p: T.Vector3; herr: Keksling } | null = null; private schal: Person | null = null; private boot: T.Mesh | null = null; private bootSicht = 0; private verloren = false; private u = 0; private flitzt = 14;
  constructor(w: Welt, ort: Ort, m: Record<string, T.Object3D>, p: Plan) {
    this.w = w; this.ort = ort; this.p = p; const mat = bunt(); this.kram = new Schar(m.kram, KRAM, Math.max(1, ...KRAM.map((k) => (p.dinge ?? []).filter((d) => d[0] === k).length)), bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.13, .11, .10);' })); this.mann = new Schar(m.schneemann, [...POSEN, 'schal'], 1, mat); this.leb = new Schar(m.lebkuchen, ['laeuft_1', 'laeuft_2', 'huepft', 'bein', 'lugt', 'winkt', 'steht'], (p.stamm?.length ?? 0) * 3 + 3, bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.34, .24, .16);' }));
    this.tuch = new T.Mesh(form(m.schneemann, 'schal_tuch'), bunt({}, { color: '#c03028' })); this.tuch.castShadow = true; this.tuch.visible = false; this.tuch.frustumCulled = false; this.o.add(this.kram.o, this.mann.o, this.leb.o, this.tuch); this.kram.o.traverse((q) => { q.castShadow = !w.leicht; });
    if (p.mann) { this.m = { x: 0, z: -900, r: 0.75, dreh: 0, pose: 'ruhe', sicht: 0, weg: 0, ruht: 9, da: false, mal: 0 }; ort.hart.push(this.m); }
    for (const s of p.stamm ?? []) for (let i = 0; i < 3; i++) this.volk.push({ x: s.x + (i - 1) * 0.75, z: s.z + ((i * 7) % 3) * 0.35, dreh: 0, t: i * 0.7, z0: 'lugt', vx: 0, vz: 0, hat: true, s: 1.3 + ((i * 0.37) % 0.4) });
    if (p.haus) { const h = new T.Mesh(form(m.lebkuchen, 'haus'), mat), f = new T.Mesh(form(m.lebkuchen, 'haus_fenster'), new T.MeshBasicMaterial({ color: new T.Color(3.2, 1.7, 0.6) })); for (const q of [h, f]) { q.position.set(p.haus.x, this.y(p.haus.x, p.haus.z) - 0.1, p.haus.z); q.rotation.y = p.haus.dreh; q.scale.setScalar(p.haus.s); } h.castShadow = h.receiveShadow = true; this.o.add(h, f); ort.hart.push({ x: p.haus.x, z: p.haus.z, r: 1.9 * p.haus.s }); }
    if (p.boot) { this.boot = new T.Mesh(form(m.panne, 'pantoffel'), mat); this.boot.castShadow = true; this.o.add(this.boot); }
    for (const [art, x, z, s = 1] of p.dinge ?? []) if (art in DICK) ort.hart.push({ x, z, r: DICK[art] * s }); ort.szene.add(this.o);
  }
  private y(x: number, z: number) { return this.p.boden ? this.p.boden(x, z) : this.ort.y(x, z); }
  private ton(n: number, x: number) { this.w.on('wesen', n, null, x); }
  /** Does the camera see this spot, its mirror image in the water, or the long shadow the moon throws from there? */
  private sieht(x: number, z: number) {
    const y = this.y(x, z) + 1, m = G.uMond.value, k = Math.min(4, 2 / Math.max(0.1, m.y)), da = (a: number, b: number, c: number) => this.feld.sieht(a, b, c);
    return da(x, y, z) || (this.p.schwimmt ? da(x, -y, z) : da(x - m.x * k, y - 1, z - m.z * k) || da(x - m.x * k * 2, y - 1, z - m.z * k * 2));
  }
  schritt(dt: number, wach: Person[]) {
    this.u += dt; const w = this.w; this.feld.schritt(w.cam); const spielt = w.phase === 'reise' || w.phase === 'baum';
    if (spielt && this.m) this.schleiche(this.m, dt); if (spielt && this.p.huscht) this.husche(dt); this.kekse(dt, spielt ? wach : []); this.zeige();
    // After one good look the slipper is gone for good, as soon as nobody sees it.
    if (this.boot) { if (this.sieht(this.boot.position.x, this.boot.position.z)) this.bootSicht += dt; else if (this.bootSicht > 8) { this.boot.removeFromParent(); this.boot = null; } }
  }
  /** He comes and goes only while the camera cannot see him. Usually that is when it turns to the next star: then he stands there, small and far away. When somebody looks for too long, the snow slowly takes him back. */
  private schleiche(q: Mann, dt: number) {
    const w = this.w, M = w.mitte; q.ruht -= dt; if (q.da) { if (this.sieht(q.x, q.z) && q.sicht < BLEIBT + SINKT) { q.sicht += dt; q.weg = 0; return; } q.weg += dt; if (q.weg > (q.sicht ? 1.5 : 20)) { if (q.sicht) q.mal++; Object.assign(q, { da: false, z: -900, ruht: q.sicht ? 18 + Math.random() * 16 : 2, sicht: 0, weg: 0 }); } return; }
    if (q.ruht > 0 || w.phase !== 'reise') return; q.ruht = 0.4; const Z = this.ort.zielOrt(), dx = Z.x - M.x, dz = Z.z - M.z, dl = Math.hypot(dx, dz) || 1, vorn = Math.atan2(dx, dz); for (let k = 0; k < 10; k++) {
      const a = vorn + (Math.random() - 0.5) * 1.1, r = 21 + Math.random() * 13, x = M.x + Math.sin(a) * r, z = M.z + Math.cos(a) * r; if (!this.p.mann!(x, z) || this.sieht(x, z)) continue;
      const t = Math.max(0, Math.min(1, ((x - M.x) * dx + (z - M.z) * dz) / (dl * dl))); if (Math.hypot(x - M.x - dx * t, z - M.z - dz * t) < 7) continue; if (this.ort.hart.some((h) => h !== q && Math.hypot(h.x - x, h.z - z) < h.r + 1.2) || [...w.leute.values()].some((p) => Math.hypot(p.x - x, p.z - z) < 15)) continue;
      Object.assign(q, { x, z, da: true, sicht: 0, weg: 0, dreh: Math.atan2(M.x - x, M.z - z), pose: POSEN[Math.floor(Math.random() * POSEN.length)] });
      // The second time he wears somebody's scarf, and only then.
      if (q.mal === 1) { const l = w.wach(); this.schal ??= l[Math.floor(Math.random() * l.length)] ?? null; if (this.schal) { q.pose = 'schal'; this.schal.w.schal.visible = false; (this.tuch.material as T.MeshStandardMaterial).color.copy(this.schal.farbe); } } return;
    }
  }
  /** One of them breaks cover beside the group and is gone between the hairs. */
  private husche(dt: number) {
    const w = this.w, M = w.mitte, frei = this.p.huscht!(); if (frei) this.flitzt -= dt; if (this.flitzt > 0 || !frei) return; this.flitzt = 1; const g = w.gier, s = Math.random() < 0.5 ? 1 : -1; for (let r = 9; r < 24; r += 1.5) {
      const x = M.x + Math.sin(g) * 12 + Math.cos(g) * s * r, z = M.z - Math.cos(g) * 12 + Math.sin(g) * s * r; if (this.sieht(x, z)) continue; const a = -s * 0.62, v = 6.4; this.volk.push({ x, z, dreh: 0, t: 0, z0: 'rennt', vx: (Math.sin(g) * Math.cos(a) + Math.cos(g) * Math.sin(a)) * v, vz: (-Math.cos(g) * Math.cos(a) + Math.sin(g) * Math.sin(a)) * v, hat: true, s: 1.4 }); this.flitzt = 55 + Math.random() * 30; this.ton(TON.trappeln, x); return;
    }
  }
  /** The tribe peeks. When somebody comes near it runs, and the first who runs loses a leg. It bounces onto the way, right in front of the group. */
  private kekse(dt: number, wach: Person[]) {
    const w = this.w, M = w.mitte; for (const [i, k] of this.volk.entries()) {
      k.t += dt; if (k.z0 === 'lugt') { k.dreh = Math.atan2(M.x - k.x, M.z - k.z); const n = wach.find((p) => Math.hypot(p.x - k.x, p.z - k.z) < 7.5); if (!n) continue; const g = Math.floor(i / 3), a = Math.atan2(k.x - n.x, k.z - n.z) + (g % 2 ? 0.7 : -0.7); for (const q of this.volk.slice(g * 3, g * 3 + 3)) if (q.z0 === 'lugt') { const b = a + (Math.random() - 0.5) * 0.9, v = 5.6 + Math.random() * 1.6; Object.assign(q, { z0: 'rennt', t: -Math.random() * 0.25, vx: Math.sin(b) * v, vz: Math.cos(b) * v }); } this.ton(TON.schrei + (g % 4), k.x); this.ton(TON.trappeln, k.x); }
      else if (k.z0 === 'rennt') { if (k.t < 0) continue; const s = k.hat ? 1 : 0.62; k.x += k.vx * dt * s; k.z += k.vz * dt * s; k.dreh = Math.atan2(k.vx, k.vz) + Math.sin(k.t * 9 + i) * 0.25; if (!this.verloren && this.p.heim && i % 3 === 1 && k.t > 0.6 && i < 3) { k.hat = false; this.verloren = true; const Z = this.ort.zielOrt(), zx = Z.x - M.x, zz = Z.z - M.z, zl = Math.hypot(zx, zz) || 1; this.bein = { x: M.x + (zx / zl) * 5.5, z: M.z + (zz / zl) * 5.5, wer: null, t: 0, p: V(k.x, this.y(k.x, k.z) + 0.3, k.z), herr: k }; this.ton(TON.knack, k.x); this.w.blitz(this.bein.p, 24, KRUEMEL, 2); } if (!k.hat && Math.sin(k.t * 9) > 0.97) this.ton(TON.huepf, k.x); if (k.t > 5 || (k.t > 1.6 && !this.sieht(k.x, k.z))) k.z0 = 'weg'; }
      else if (k.z0 === 'kommt') { const b = this.bein; if (!b?.wer) { k.z0 = 'weg'; continue; } const dx = b.wer.x - k.x, dz = b.wer.z - k.z, d = Math.hypot(dx, dz); k.dreh = Math.atan2(dx, dz); if (d > 1.7) { k.x += (dx / d) * dt * 3.4; k.z += (dz / d) * dt * 3.4; if (Math.sin(k.t * 9) > 0.95) this.ton(TON.huepf, k.x); } else { k.hat = true; k.z0 = 'winkt'; k.t = 0; this.w.blitz(b.p, 40, GOLD, 2.4); this.bein = null; this.w.on('nimm', 0, null, k.x); } }
      else if (k.z0 === 'winkt' && k.t > 3.4) { const a = Math.random() * 6.283; Object.assign(k, { z0: 'rennt', t: 0, vx: Math.sin(a) * 6, vz: Math.cos(a) * 6 }); }
    }
    // The lost leg can be picked up by walking over it. It then follows its finder, until its owner dares to come.
    const b = this.bein, H = this.p.heim; if (!b) return; b.t += dt; if (b.wer && !b.wer.da) { b.x = b.wer.x; b.z = b.wer.z; b.wer = null; } if (!b.wer) { const f = Math.min(1, dt * 2.6); b.p.set(b.p.x + (b.x - b.p.x) * f, this.y(b.p.x, b.p.z) + 0.16 + 0.05 * Math.sin(this.u * 3) + 1.7 * Math.abs(Math.sin(b.t * 4.2)) * Math.max(0, 1 - b.t / 1.5), b.p.z + (b.z - b.p.z) * f); const p = b.t > 1.2 ? wach.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < 1.3) : undefined; if (p) { b.wer = p; this.w.blitz(b.p, 30, GOLD, 1.8); this.w.on('nimm', 0, p, p.x); } return; }
    const p = b.wer, z = V(p.x - Math.sin(p.w.dreh) * 1.1, this.y(p.x, p.z) + 1.25 + 0.12 * Math.sin(this.u * 2.2), p.z - Math.cos(p.w.dreh) * 1.1); b.p.lerp(z, Math.min(1, dt * 3)); if (H && b.herr.z0 === 'weg' && Math.hypot(p.x - H.x, p.z - H.z) < 13) for (let k = 0; k < 10; k++) { const a = Math.random() * 6.283, x = p.x + Math.sin(a) * 13, y = p.z + Math.cos(a) * 13; if (k < 9 && this.sieht(x, y)) continue; Object.assign(b.herr, { x, z: y, z0: 'kommt', t: 0 }); break; }
  }
  private zeige() {
    const y = (x: number, z: number) => this.y(x, z), P = this.p, u = this.u; if (!P.fest || !this.hoch.length) { this.kram.leer(); this.hoch = []; for (const [i, d] of (P.dinge ?? []).entries()) { const [art, x, z, s = 1, dreh = i * 1.7, schief = 0, tief = 0] = d, h = P.schwimmt ? 0.1 * Math.sin(u * 0.9 + i * 1.7) : y(x, z); this.hoch.push(h); this.kram.setze(art, V(x, h - tief, z), dreh, s, schief + (P.schwimmt ? 0.12 * Math.sin(u * 0.7 + i) : 0), schief * 0.6 + (P.schwimmt ? 0.1 * Math.cos(u * 0.8 + i * 2) : 0)); } this.kram.fertig(); if (!this.hoch.length) this.hoch.push(0); }
    this.mann.leer(); const q = this.m?.da ? this.m : null, tief = 0.08 + 2.5 * stufe(BLEIBT, BLEIBT + SINKT, q?.sicht ?? 0), tuch = q?.pose === 'schal' ? q : null; if (q) this.mann.setze(q.pose, V(q.x, y(q.x, q.z) - tief, q.z), q.dreh, 1); this.mann.fertig(); this.tuch.visible = !!tuch; if (tuch) { this.tuch.position.set(tuch.x, y(tuch.x, tuch.z) - tief, tuch.z); this.tuch.rotation.y = tuch.dreh; }
    this.leb.leer(); const f = Math.floor(u * 7), B = P.boot; if (B && this.boot) { const a = u * 0.075 + 2.2, b = this.boot, wippt = 0.05 * Math.sin(u * 1.3); b.position.set(B.x + Math.sin(a) * B.r, 0.18 + 0.1 * Math.sin(u * 1.1), B.z + Math.cos(a) * B.r); b.scale.setScalar(0.42); b.rotation.set(wippt, a + Math.PI / 2, wippt); for (const [i, v] of [-0.9, 0.5].entries()) this.leb.setze(i ? 'winkt' : 'steht', V(b.position.x + Math.cos(a) * v, b.position.y + 0.12, b.position.z - Math.sin(a) * v), a + Math.PI + (i ? 0.3 : -0.4), 1.5, 0, 0.14 * Math.sin(Math.floor(u * 6) * 1.6 + i)); }
    for (const [i, k] of this.volk.entries()) { if (k.z0 === 'weg') continue; const h = y(k.x, k.z), renn = k.z0 === 'rennt' && k.t >= 0, hu = !k.hat && k.z0 !== 'winkt'; if (k.z0 === 'lugt') this.leb.setze('lugt', V(k.x, h - 0.02, k.z), k.dreh, k.s, 0, 0.14 * Math.sin(Math.floor(u * 3 + i) * 1.3)); else if (hu) this.leb.setze('huepft', V(k.x, h + Math.abs(Math.sin(k.t * 9)) * 0.42, k.z), k.dreh, k.s, 0.1); else this.leb.setze(renn ? 'laeuft_' + (((f + i) % 2) + 1) : k.z0 === 'winkt' ? 'winkt' : 'steht', V(k.x, h + (renn ? Math.abs(Math.sin(k.t * 11)) * 0.12 : 0), k.z), k.dreh, k.s, renn ? 0.16 : 0, k.z0 === 'winkt' ? 0.15 * Math.sin(Math.floor(u * 7) * 1.6) : 0); }
    if (this.bein) this.leb.setze('bein', this.bein.p, this.bein.wer ? u * 1.4 : 0.7, 1.15, this.bein.wer ? 0.2 : 1.2); this.leb.fertig();
  }
  lichter(schein: Schein) { const b = this.bein, h = this.p.haus; if (b) schein(b.p, GOLD, 0.35 + 0.1 * Math.sin(this.u * 4), 1.1); if (h) { const y = this.y(h.x, h.z), v = V(Math.sin(h.dreh), 0, Math.cos(h.dreh)); schein(V(h.x + v.x * 1.4, y + 1.1, h.z + v.z * 1.4), GOLD, 0.30, 4.5); } for (const [i, d] of (this.p.dinge ?? []).entries()) if (d[0] === 'kerze') { const s = d[3] ?? 1, p = V(d[1], (this.p.fest ? this.hoch[i] ?? 0 : this.y(d[1], d[2])) + 1.3 * s - (d[6] ?? 0), d[2]); schein(p, GOLD, 0.6 + 0.1 * Math.sin(this.u * 9 + i), 0.9 * s); schein(p, GOLD, 0.09, 5); } }
  /** Whoever lost a scarf gets it back when the group goes on. */
  ende() { if (this.schal) this.schal.w.schal.visible = true; this.schal = null; }
}
