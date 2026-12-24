import * as T from 'three';
import { Wesen, type Ding } from './wesen.ts';
import { BAUM, FELL, KREIS, SEE, START, STEINE, STERNE, stufe, zug } from '../regeln.ts';
import { SteinRaetsel } from '../raetsel.ts';
import { SteinZeichen } from './stueckwerk.ts';
import { G } from './glsl.ts';
import { Auslese } from './auslese.ts';
import { Himmel } from './himmel.ts';
import { Boden } from './boden.ts';
import { Wald } from './wald.ts';
import { boden } from './wanderer.ts';
import { Strahl } from './effekte.ts';
import { GOLD, WARM, V, misch, type Ort, type Person, type Setz, type Welt } from './welt.ts';
interface Stern { i: number; z: 'oben' | 'faellt' | 'liegt' | 'huepft' | 'getragen' | 'fliegt' | 'baum'; p: T.Vector3; v: T.Vector3; n: T.Vector3; t: number; wer: Person | null; huepf: number; k: number }
/** Presents that have fallen off somewhere, and where they came from. */
const SCHNEEKRAM: Ding[] = [['stange_1', -3.5, 44, 1.2, 0.4, 0.12, 0.15], ['geschenk_1', 9.5, 38, 1, 0.7, 0.3, 0.3], ['schlitten', 17, 25, 1.5, 2.2, 0.12, 0.2], ['geschenk_3', 19.5, 27.5, 0.9, 1.9, 0.5, 0.25], ['geschenk_2', 14.2, 22.6, 0.8, 0.3, -0.35, 0.2], ['stange_2', 36, 33, 0.6, 2, 0.08, 0.2], ['geschenk_3', 47.5, -3.5, 1.1, 0.5, 0.2, 0.2], ['kerze', 41, -22, 1.3, 0, 0, 0.1], ['kerze', 56, -7, 1.6, 0, 0, 0.1], ['stange_2', -24, 22, 0.75, 0.6, -0.1, 0.2], ['geschenk_4', -27, -36, 1.3, 1, 0.2, 0.3],
  ...Array.from({ length: 11 }, (_, i): Ding => { const a = i * 2.4 + 0.5, r = 9.5 + ((i * 5) % 7); return ['geschenk_' + (1 + (i % 4)), BAUM.x + Math.sin(a) * r, BAUM.z + Math.cos(a) * r, 0.9 + ((i * 3) % 5) * 0.22, i * 1.3, 0.05 * ((i % 3) - 1), 0.08]; })];
/** Place 1: the snowfield. Five stars, seven stones, one great tree. */
export class Schneefeld implements Ort {
  static nr = 0; static bilder = ['1-waldsaum', 'berge', 'eis', 'fell', 'milchstrasse', 'rinde', 'rinde-normal', 'schnee-hoehe', 'schnee-normal', 'stein', 'stein-normal', 'tanne-ast']; static modelle = ['baum', 'steine', 'tanne-1', 'tanne-2', 'tanne-3', ...Wesen.modelle];
  private gast!: Wesen; szene = new T.Scene(); auslese = new Auslese(this.szene); himmel!: Himmel; boden!: Boden; wald!: Wald; sterne!: Stern[]; hart!: { x: number; z: number; r: number }[]; flog = 0; private w: Welt; private strahl = new Strahl(); private mond = new T.DirectionalLight('#a4bfff', 0.42); private eisT = -1; private glimm = 0; raetsel = new SteinRaetsel(STEINE); private zeichen!: SteinZeichen; schneefall = 0.95;
  constructor(w: Welt) { this.w = w; }
  *baue(m: Record<string, T.Object3D>): Generator<void> {
    const w = this.w, x = w.tex; this.himmel = new Himmel(x.milchstrasse, x.berge, w.leicht ? 256 : 768, w.leicht ? undefined : x['1-waldsaum']); this.boden = new Boden({ sn: x['schnee-normal'], sh: x['schnee-hoehe'], eis: x.eis, fell: x.fell }, this.auslese); yield* this.boden.baue(); this.hart = [];
    this.mond.position.copy(G.uMond.value).multiplyScalar(120); this.mond.castShadow = !w.leicht; const s = this.mond.shadow; s.mapSize.set(2048, 2048); s.camera.near = 10; s.camera.far = 260; const b = 46; s.camera.left = s.camera.bottom = -b; s.camera.right = s.camera.top = b; s.bias = -0.0006; s.normalBias = 0.08; s.radius = 3; s.camera.updateProjectionMatrix(); yield; this.wald = new Wald(); yield* this.wald.baue(m, x, w.px, w.gl, this.auslese, this.mond); yield; this.hart = this.wald.hart;
    this.zeichen = new SteinZeichen(this.wald.steine); this.szene.add(this.zeichen.o, this.himmel.o, this.boden.o, this.wald.o, this.strahl.o, this.mond, this.mond.target, new T.HemisphereLight('#5f86c8', '#141c2c', 0.13));
    this.wald.onKugel = (nr, kx, kz) => { if (Math.hypot(kx - w.mitte.x, kz - w.mitte.z) < 40) w.on('kugel', nr, null, kx); }; this.wald.onStein = (i) => w.on('stein', i); this.wald.onSchnee = (a, c) => this.rieseln(a, c);
    yield; this.sterne = STERNE.map((o, i) => ({ i, z: 'oben', p: V(o.x, 60, o.z), v: V(), n: V(o.x, 0, o.z), t: 0, wer: null, huepf: 0, k: 0 }));
    this.gast = new Wesen(w, this, m, { dinge: SCHNEEKRAM, erster: { x: 6.5, z: 41, dreh: -0.35 }, maenner: () => (w.phase === 'baum' ? 7 : [1, 1, 3, 4, 5][w.nr] ?? 5), erlaubt: (x, z) => Math.hypot(x - SEE.x, z - SEE.z) > SEE.r + 2 && Math.hypot(x - BAUM.x, z - BAUM.z) > 8 && Math.hypot(x, z) < 95 });
  }
  start() { this.w.gl.setClearColor('#0b1626'); this.w.mitte.set(START.x, 0, START.z); }
  platz(nr: number) { return this.w.phase === 'lobby' ? { x: START.x + [0, -1.5, 1.4, -2.8, 2.7, -0.8, 0.7, 2][nr], z: START.z + [0, 0.5, 0.2, 1, 0.9, -1.6, -1.8, -1.2][nr] } : { x: this.w.mitte.x + Math.sin(nr * 2.4) * 2, z: this.w.mitte.z + Math.cos(nr * 2.4) * 2 }; }
  y(x: number, z: number) { return boden(x, z); }
  frei() { return this.w.phase !== 'lobby' && this.w.phase !== 'ende'; }
  tritt(p: Person, x: number, z: number, r: number) { const eis = Math.hypot(x - SEE.x, z - SEE.z) < SEE.r - 0.5; if (!eis) this.boden.stapfe(x, z, r); this.w.on('schritt', eis ? 1 : 0, p, x); }
  /** Somebody's phone is gone: their stars fall into the snow. */
  schlaeft(p: Person) { for (const s of this.sterne) if (s.wer === p && s.z === 'getragen') this.falleRunter(s); }
  get nebenher() { return [...this.himmel.nebenher, ...this.boden.nebenher]; }
  vorher(gl: T.WebGLRenderer) { this.himmel.zeichne(gl, this.w.t); this.boden.zeichne(gl); }
  schritt(dt: number, wach: Person[]) {
    const saum = this.himmel.wald, ziel = this.w.leicht ? 0 : stufe(.55, .91, this.w.q);
    saum.value = Math.abs(ziel - saum.value) < .002 ? ziel : misch(saum.value, ziel, 1 - Math.exp(-dt * 3));
    G.uOrt.value = 0; G.uZug.value = zug(this.w.t) * this.w.tiefe; if (this.w.phase !== 'lobby') this.geschichte(dt, wach); const lampen = [...this.w.leute.values()]; this.wald.schritt(dt, this.w.t, this.w.phase === 'lobby' ? [] : wach.map((p) => ({ x: p.x, z: p.z, c: p.farbe }))); this.steinkreis(dt, wach); this.gast.schritt(dt, wach); this.boden.leute(lampen); this.boden.leuchte(this.wald.lichter()); this.boden.fellAn.value *= Math.exp(-dt * 1.1);
    // The light under the ice: something huge swims below, first far, then right under the group.
    const e = this.boden.eisLicht; if (this.eisT >= 0) { this.eisT += dt; const k = this.eisT / 15, a = k * 5.2 + 0.6, r = 15 * (1 - k * 0.75); e.set(SEE.x + Math.cos(a) * r, SEE.z + Math.sin(a) * r, 5.4, Math.sin(Math.min(1, k) * Math.PI) * 1.5); if (k >= 1) { this.eisT = -1; e.w = 0; } }
  }
  verlasse() { this.gast.ende(); }
  /** Who stands in the stone circle may be waiting for the turn of a stone. */
  harrt(p: Person) { return this.w.nr === 2 && this.w.phase === 'reise' && Math.hypot(p.x - KREIS.x, p.z - KREIS.z) < KREIS.r + 4; }
  /** The stone circle: every phone knows one sign, the stones wake in their order. */
  private steinkreis(dt: number, wach: Person[]) {
    const w = this.w, offen = w.nr === 2 && w.phase === 'reise', r = this.raetsel; if (offen) { const e = r.schritt(dt, wach, wach.some((p) => Math.hypot(p.x - KREIS.x, p.z - KREIS.z) < KREIS.r + 5)); if (e.wacht !== undefined) { const q = this.wald.steine[e.wacht]; this.wald.weckeStein(e.wacht); w.blitz(V(q.x, q.y + 1.8, q.z), 40, GOLD, 2.5); w.ruhe = 0; } if (e.falsch !== undefined) { const q = this.wald.steine[e.falsch]; this.zeichen.flacker(e.falsch); w.on('steinFalsch', e.falsch, null, q.x); } } this.zeichen.schritt(dt, w, r, offen, wach);
  }
  stueck(p: Person) { const w = this.w, z = w.nr === 2 && w.phase === 'reise' && Math.hypot(w.mitte.x - KREIS.x, w.mitte.z - KREIS.z) < KREIS.r + 16 ? this.raetsel.zeichen(p.id) : null; return z ? { z: [z.stein, z.nr] as [number, number] } : null; }
  lichter(setz: Setz, schein: (p: T.Vector3, c: T.Color, k: number, r: number) => void) {
    this.gast.lichter(schein);
    const st = Math.min(1, 1.6 / Math.max(1, this.sterne.filter((s) => s.z === 'getragen').length));
    for (const s of this.sterne) { if (s.z === 'oben' || s.z === 'baum') continue; const pu = 0.88 + 0.12 * Math.sin(this.w.t * 3 + s.i); setz(s.p, GOLD, s.k * pu * (s.z === 'getragen' ? 0.6 * st : 2.4), null); schein(s.p, GOLD, s.k * pu * 1.6, s.z === 'faellt' || s.z === 'fliegt' ? 5 : s.z === 'getragen' ? 1.1 : 2.4); if (s.z !== 'getragen') schein(s.p, WARM, s.k * 0.16, 16); }
  }
  private rieseln(x: number, z: number) { this.w.on('schnee', 0, null, x); const y = boden(x, z), c = new T.Color('#9db8e0'); for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, h = Math.random(), r = (1 - h) * 2.4 * Math.random(); this.w.funke(V(x + Math.cos(a) * r, y + 1 + h * 6, z + Math.sin(a) * r), V(Math.random() * 0.5, -0.8 - Math.random(), Math.random() * 0.4), c, 1.6 + Math.random() * 1.6, 0.07 + Math.random() * 0.08, 0.35); } }
  private falleRunter(s: Stern) { if (s.wer) s.wer.sterne = Math.max(0, s.wer.sterne - 1); s.wer = null; s.z = 'liegt'; s.t = 0; s.n.set(this.w.mitte.x + 1.5, 0, this.w.mitte.z); s.huepf = 9; }
  /** Where the group should be drawn to right now. */
  zielOrt(): T.Vector3 { if (this.w.phase === 'baum' || this.w.phase === 'finale') return V(BAUM.x, 0, BAUM.z); const s = this.sterne[this.w.nr]; if (!s) return V(BAUM.x, 0, BAUM.z); const f = this.sterne.find((q) => q.z === 'liegt' && q.i < this.w.nr); return f ? f.p : s.z === 'oben' ? s.n : s.p; }
  private geschichte(dt: number, wach: Person[]) {
    const s = this.sterne[this.w.nr], M = this.w.mitte;
    if (s && s.z === 'oben') { s.t += dt; const reif = this.w.nr === 0 ? s.t > 4 : this.w.nr === 2 ? this.wald.steine.every((q) => q.ziel) && s.t > 1 : s.t > 6; if (this.w.nr === 2 && !this.wald.steine.every((q) => q.ziel)) s.t = 0; if (reif) { s.z = 'faellt'; s.t = 0; s.k = 1; this.w.on('faellt', s.i, null, s.n.x); this.blickHin(6.2); } }
    for (const q of this.sterne) {
      if (q.z === 'faellt') { q.t += dt; const k = Math.min(1, q.t / 4.5), y0 = boden(q.n.x, q.n.z) + 0.55, e = k * k * (3 - 2 * k) * 0.55 + k * 0.45; q.p.set(q.n.x + (1 - e) * 34 + Math.sin(k * 7) * 2 * (1 - k), y0 + (1 - e) ** 1.25 * 92, q.n.z - (1 - e) * 30); if (Math.random() < dt * 60) this.w.funke(q.p, V((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8), GOLD, 1.5 + Math.random() * 2, 0.16, 0.9); if (k >= 1) { q.z = 'liegt'; q.t = 0; this.w.blitz(q.p, 90); this.w.on('gelandet', q.i, null, q.p.x); if (q.i === 3) { this.eisT = 0; this.w.on('eislicht'); } this.w.ruhe = 0; } }
      else if (q.z === 'liegt') { q.t += dt; q.p.set(q.n.x, boden(q.n.x, q.n.z) + 0.55 + Math.sin(this.w.t * 1.6) * 0.09, q.n.z); if (Math.random() < dt * 9) this.w.funke(q.p, V((Math.random() - 0.5) * 0.7, 0.5 + Math.random(), (Math.random() - 0.5) * 0.7), GOLD, 1.2 + Math.random() * 1.4, 0.07, 0.8); const nah = wach.map((p) => ({ p, d: Math.hypot(p.x - q.p.x, p.z - q.p.z) })).sort((a, b) => a.d - b.d)[0]; if (!nah) continue;
        // The star in the grass is shy: it hops away twice while the ground shivers.
        if (q.i === 4 && q.huepf < 2 && nah.d < 3.6 && q.t > 0.8) { q.huepf++; q.z = 'huepft'; q.t = 0; q.v.copy(q.p); let a = Math.atan2(q.p.x - nah.p.x, q.p.z - nah.p.z) + (Math.random() - 0.5); for (let i = 0; i < 12; i++, a += 0.55) { q.n.set(q.v.x + Math.sin(a) * 8, 0, q.v.z + Math.cos(a) * 8); if (Math.hypot(q.n.x - FELL.x, q.n.z - FELL.z) < FELL.r * 0.72) break; } this.boden.fellAn.value = 1; this.w.on('schauer', q.huepf); continue; }
        if (nah.d < 1.7) { q.z = 'getragen'; q.wer = nah.p; q.t = 0; nah.p.sterne++; this.w.blitz(q.p, 60, GOLD, 2); this.wald.baum.puls.value = 1.6; this.w.on('nimm', q.i, nah.p, q.p.x); setTimeout(() => this.w.on('puls'), 900); if (q === s) { this.w.nr++; this.w.ruhe = 0; const nx = this.sterne[this.w.nr]; if (nx) nx.t = 0; else { this.w.phase = 'baum'; this.w.phaseT = 0; this.blickHin(4); } } } }
      else if (q.z === 'huepft') { q.t += dt; const k = Math.min(1, q.t / 1.1); q.p.set(misch(q.v.x, q.n.x, k), boden(q.p.x, q.p.z) + 0.5 + Math.sin(k * Math.PI) * 2.6, misch(q.v.z, q.n.z, k)); if (Math.random() < dt * 40) this.w.funke(q.p, V(0, 0.4, 0), GOLD, 1.2, 0.12); if (k >= 1) { q.z = 'liegt'; q.t = 0; } }
      else if (q.z === 'getragen' && q.wer) { q.t += dt; const p = q.wer, reihe = this.sterne.filter((x) => x.wer === p && x.z === 'getragen').indexOf(q), a = this.w.t * 1.5 + reihe * 2.1, zi = V(p.x + Math.cos(a) * (0.62 + reihe * 0.12), p.w.o.position.y + 1.95 + Math.sin(this.w.t * 2.1 + reihe) * 0.18 + reihe * 0.16, p.z + Math.sin(a) * (0.62 + reihe * 0.12)); q.p.lerp(zi, 1 - Math.exp(-dt * (2 + q.t * 3))); if (Math.random() < dt * 7) this.w.funke(q.p, V(0, -0.1, 0), GOLD, 1.3, 0.05, 0.7); }
      else if (q.z === 'fliegt') { q.t += dt; const k = Math.min(1, q.t / 3), e = k * k * (3 - 2 * k), a = e * 9 + q.i * 1.3, r = (1 - e) * 5 + Math.sin(e * Math.PI) * 9, by = this.wald.baumY(); q.p.set(misch(q.v.x, BAUM.x, e) + Math.cos(a) * r * Math.min(1, k * 3), misch(q.v.y, by + 13, e) + Math.sin(e * Math.PI) * 7, misch(q.v.z, BAUM.z, e) + Math.sin(a) * r * Math.min(1, k * 3)); if (Math.random() < dt * 90) this.w.funke(q.p, V((Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.6), GOLD, 2.2, 0.2, 1); if (k >= 1) { q.z = 'baum'; this.flog++; this.w.blitz(q.p, 140, GOLD, 7); this.w.on('baum', this.flog); } }
    }
    const f = this.wald.baum.front, soll = this.w.phase === 'finale' ? 1.15 : this.flog * 0.13; f.value += Math.sign(soll - f.value) * Math.min(Math.abs(soll - f.value), dt * (this.w.phase === 'finale' ? 0.085 : 0.11));
    if (this.w.phase === 'baum') { if (this.wald.baum.puls.value < 0.25) { this.wald.baum.puls.value = 1.5; this.w.on('puls'); } const am = wach.filter((p) => Math.hypot(p.x - BAUM.x, p.z - BAUM.z) < 17); if (am.length >= Math.ceil(wach.length * 0.6) && wach.length) { const g = this.sterne.filter((q) => q.z === 'getragen'); if (g.length && this.w.phaseT > 1.3) { this.w.phaseT = 0; const q = g[0]; q.z = 'fliegt'; q.t = 0; q.v.copy(q.p); if (q.wer) q.wer.sterne--; this.w.on('nimm', q.i, q.wer, q.p.x); } } if (this.flog >= 5) { this.w.phase = 'finale'; this.w.phaseT = 0; this.w.on('finale'); } }
    if (this.w.phase === 'finale') { const k = this.w.phaseT; this.himmel.sturm(stufe(5, 16, k)); G.uWarm.value = stufe(2, 12, k) * 0.6; this.w.tiefe = 1 + stufe(9, 22, k) * 2.6; if (Math.random() < dt * 40) { const a = Math.random() * 6.28, r = 4 + Math.random() * 14; this.w.funke(V(BAUM.x + Math.cos(a) * r, this.wald.baumY() + 10 + Math.random() * 24, BAUM.z + Math.sin(a) * r), V(1.2, -0.6, 0.8), WARM, 5, 0.16, 0.9); } if (k > 36) this.w.schwarz = 1; if (k > 39 && !this.w.fertig) { this.w.fertig = true; this.w.phase = 'ende'; this.w.on('ende'); } }
    // Glimmer drifting towards the goal, stronger the longer nothing happens.
    const zo = this.zielOrt(), dx = zo.x - M.x, dz = zo.z - M.z, d = Math.hypot(dx, dz), stark = this.w.phase === 'finale' ? 0 : stufe(5, 24, this.w.ruhe) * stufe(9, 20, d); this.glimm += dt * (0.5 + stark * 9) * (stark > 0 ? 1 : 0); while (this.glimm > 1) { this.glimm--; const v = 3 + Math.random() * 9, q = (Math.random() - 0.5) * 3, nx = dx / d, nz = dz / d, x = M.x + nx * v - nz * q, z = M.z + nz * v + nx * q; this.w.funke(V(x, boden(x, z) + 0.4 + Math.random() * 1.3, z), V(nx * 3.4, 0.35, nz * 3.4), GOLD, 2.6, 0.085, 0.9); }
    const st = this.sterne.find((q) => q.z === 'liegt' || q.z === 'huepft'); this.strahl.k.value += ((st ? 1 : 0) - this.strahl.k.value) * Math.min(1, dt * 1.5); if (st) this.strahl.o.position.copy(st.p);
  }
  private hinT = 0; private hin = 0; blickHin(s: number) { this.hinT = s; }
  kamera(dt: number) {
    const M = this.w.mitte, c = this.w.cam; this.hinT -= dt; this.hin += ((this.hinT > 0 ? 1 : 0) - this.hin) * Math.min(1, dt * 1.5); let dreh = this.w.gier;
    if (this.w.phase === 'lobby') { dreh = Math.sin(this.w.t * 0.07) * 0.10 + 0.02; } else if (this.w.phase !== 'finale') { const z = this.zielOrt(), n = V(z.x - M.x, 0, z.z - M.z), d = n.length(), b = V(BAUM.x - M.x, 0, BAUM.z - M.z).normalize(); if (d > 9) { n.normalize().multiplyScalar(0.75).addScaledVector(b, 0.4 + this.hin * -0.2); dreh = Math.atan2(n.x, -n.z); } }
    let dg = dreh - this.w.gier; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); this.w.gier += Math.max(-0.42, Math.min(0.42, dg * 0.75)) * dt; if (!this.w.camOk) this.w.gier = dreh; const fx = Math.sin(this.w.gier), fz = -Math.cos(this.w.gier), amBaum = 1 - stufe(16, 42, Math.hypot(M.x - BAUM.x, M.z - BAUM.z));
    const wd = this.w.phase === 'lobby' ? 9.5 + this.w.weit * 0.7 : Math.max(10.5, Math.min(30, 8.5 + this.w.weit * 1.55)) + amBaum * 19; this.w.dist += (wd - this.w.dist) * Math.min(1, dt * 0.9); const h = this.w.phase === 'lobby' ? 1.75 : 2.5 + this.w.dist * 0.15 - amBaum * 2.2;
    const von = V(M.x - fx * this.w.dist, M.y + h, M.z - fz * this.w.dist), auf = V();
    if (this.w.phase === 'lobby') von.x += 1.9; if (this.w.phase === 'finale') { const k = stufe(0, 34, this.w.phaseT), a = this.w.gier + k * 0.9, r = 30 + k * 92; von.set(BAUM.x - Math.sin(a) * r, this.wald.baumY() + 4 + k * k * 30, BAUM.z + Math.cos(a) * r); auf.set(BAUM.x, this.wald.baumY() + 16 + k * 7, BAUM.z); }
    von.y = Math.max(von.y, boden(von.x, von.z) + 1.5);
    // The group always stays in the lower third, also on slopes.
    if (this.w.phase !== 'finale') { const w = Math.atan2(M.y + 0.9 - von.y, this.w.dist) + (this.w.phase === 'lobby' ? 0.13 : 0.155 - Math.min(0.06, this.w.weit * 0.005)) + this.hin * 0.06 + amBaum * 0.09; auf.set(von.x + fx * 20, von.y + Math.tan(w) * 20, von.z + fz * 20); if (this.w.phase === 'lobby') { auf.x += 2.3; } }
    this.w.stelle(dt, von, auf, this.w.phase === 'finale' ? 0.7 : 1.9, this.w.phase === 'finale' ? 46 : 42);
    for (const s of this.wald.steine) { const ax = M.x - c.position.x, az = M.z - c.position.z, l = Math.hypot(ax, az), bx = s.x - c.position.x, bz = s.z - c.position.z, t = (bx * ax + bz * az) / l, q = Math.abs(bx * az - bz * ax) / l, weg = t > 0.5 && t < l + 1 && q < this.w.weit + 2.2 && this.w.phase !== 'finale'; s.da.value += ((weg ? 0.22 : 1) - s.da.value) * Math.min(1, dt * 3); }
    G.uFrei.value.set(M.x, M.y + 1.1, M.z, this.w.phase === 'finale' ? 0 : Math.min(9, 2.6 + this.w.weit)); const s = 68 / 2048 * 4, tx = Math.round((M.x + fx * 12) / s) * s, tz = Math.round((M.z + fz * 12) / s) * s; this.mond.target.position.set(tx, M.y, tz); this.mond.position.copy(this.mond.target.position).addScaledVector(G.uMond.value, 120);
  }
  /** Skips to the next thing, for testing. */
  weiter() { if (this.w.phase === 'lobby') { this.w.los(); return; } const s = this.sterne[this.w.nr], w = this.w.wach(); if (this.w.phase === 'reise' && s) { if (this.w.nr === 2) { this.raetsel.dran = 7; this.wald.steine.forEach((_, i) => this.wald.weckeStein(i)); }; s.huepf = 9; if (s.z === 'oben') { s.z = 'liegt'; s.k = 1; } w.forEach((p, i) => { p.x = s.n.x + Math.sin(i * 1.3) * 1.2; p.z = s.n.z + 1 + i * 0.4; }); } else if (this.w.phase === 'baum') w.forEach((p, i) => { p.x = BAUM.x + (i - w.length / 2) * 1.6; p.z = BAUM.z + 13; }); this.w.mitte.set(w[0]?.x ?? 0, 0, w[0]?.z ?? 0); }
}
