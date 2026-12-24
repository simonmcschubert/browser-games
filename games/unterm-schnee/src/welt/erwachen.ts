import * as T from 'three';
import { SEE, START, hoehe, stufe, wald, zug } from '../regeln.ts';
import { G, GLSL, stoff } from './glsl.ts';
import { Auslese } from './auslese.ts';
import { Himmel } from './himmel.ts';
import { Boden } from './boden.ts';
import { Wald } from './wald.ts';
import { Auge, KOPF } from './auge.ts';
import { Krone } from './krone.ts';
import { STEG_R, steg, stegWahl, stegY } from './stege.ts';
import { Weite } from './weite.ts';
import { boden } from './wanderer.ts';
import { GOLD, V, WARM, misch, type Ort, type Person, type Schein, type Setz, type Welt } from './welt.ts';
/** Where the group meets the eye. */
const VOR = { x: SEE.x, z: SEE.z + 29 };
interface Station { wer: Person; x: number; z: number; i: number; z6: 'dunkel' | 'steigt' | 'brennt'; t: number; nah: number }
/** Place 6: the lake is an eye, the hills stand up, the antlers carry the stars, and the giant walks into the morning. */
export class Erwachen implements Ort {
  static nr = 6; static bilder = [...new Set(['berge', 'eis', 'fell', 'milchstrasse', 'rinde', 'rinde-normal', 'schnee-hoehe', 'schnee-normal', 'stein', 'stein-normal', 'tanne-ast', '6-iris', '6-lid', '6-lid-normal', '6-pelz', '6-pelz-normal', '6-geweih', '6-geweih-normal', '6-morgen', '6-wolkenmeer'])]; static modelle = ['baum', 'steine', 'tanne-1', 'tanne-2', 'tanne-3', '6-krone', '6-tier'];
  szene = new T.Scene(); auslese = new Auslese(this.szene); hart: { x: number; z: number; r: number }[] = []; schneefall = 0.9; auge!: Auge; krone!: Krone; weite!: Weite; plaetze: Station[] = []; akt: 'feld' | 'krone' | 'weite' = 'feld'; augeT = -1; kroneT = 0; finT = -1;
  private w: Welt; private feld = new T.Group(); private himmel!: Himmel; private boden!: Boden; private wald!: Wald; private mond = new T.DirectionalLight('#a4bfff', 0.42); private karten!: (T.Texture | null)[]; private weich = new T.DirectionalLight('#86b4d8', 0.16); private halb = new T.HemisphereLight('#5f86c8', '#141c2c', 0.13); private weiss = { k: { value: 0 }, f: { value: new T.Color('#9fb6d8') }, r: { value: 0 } }; private still = 0; private guete = 1; private ziel = new T.Vector2(); private ruck = 0; private beben = 0; private gesagt = new Set<string>(); private wartet = 0;
  constructor(w: Welt) { this.w = w; }
  *baue(m: Record<string, T.Object3D>): Generator<void> {
    const w = this.w, x = w.tex; for (const n of ['6-pelz', '6-pelz-normal', '6-geweih', '6-geweih-normal', '6-lid', '6-lid-normal']) x[n].wrapS = x[n].wrapT = T.RepeatWrapping; for (const n of ['6-morgen', '6-wolkenmeer']) { x[n].wrapS = T.RepeatWrapping; x[n].wrapT = T.ClampToEdgeWrapping; x[n].needsUpdate = true; }
    const kopf = (a: number, b: number) => Math.hypot((a - SEE.x) * 0.92, SEE.z - b - 5) < 63 && b < SEE.z + 12, frei = (a: number, b: number) => Math.abs(a - SEE.x) < 17 && b > SEE.z && b < SEE.z + 70, weg = (a: number, b: number) => { const k = Math.max(0, Math.min(1, (START.x - a) / (START.x - VOR.x))); return Math.abs(b - misch(START.z, VOR.z, k)) < 6 && a < START.x + 3; }, alle = wald(), hang = alle.filter((b) => kopf(b.x, b.z));
    for (let i = 0; i < 70; i++) { const a = i * 2.39996, r = 30 + 34 * Math.sqrt(i / 70), b = { x: SEE.x + Math.cos(a) * r, z: SEE.z - 5 + Math.sin(a) * r }; if (kopf(b.x, b.z) && b.z < SEE.z - 4 && !hang.some((h) => Math.hypot(h.x - b.x, h.z - b.z) < 4.5)) hang.push({ ...b, art: (i % 3) as 0 | 1 | 2, s: 0.7 + ((i * 0.618) % 1) * 0.6, dreh: a, kugeln: false }); }
    this.himmel = new Himmel(x.milchstrasse, x.berge, w.leicht ? 256 : 768); this.boden = new Boden({ sn: x['schnee-normal'], sh: x['schnee-hoehe'], eis: x.eis, fell: x.fell }, this.auslese, START); yield* this.boden.baue(); this.karten = [G.uKarte.value, G.uSpur.value, G.uAurora.value];
    this.mond.castShadow = !w.leicht; { const s = this.mond.shadow, b = 46; s.mapSize.set(2048, 2048); s.camera.near = 10; s.camera.far = 260; s.camera.left = s.camera.bottom = -b; s.camera.right = s.camera.top = b; s.bias = -0.0006; s.normalBias = 0.08; s.radius = 3; s.camera.updateProjectionMatrix(); }
    // The warm wind has melted a wide patch where everybody comes out: again the long brown grass, see `Boden`.
    yield; this.wald = new Wald(); yield* this.wald.baue(m, x, w.px, w.gl, this.auslese, this.mond, alle.filter((b) => !kopf(b.x, b.z) && !frei(b.x, b.z) && !weg(b.x, b.z)));
    yield; this.auge = new Auge(); yield* this.auge.baue(x, w.px, w.leicht); yield; this.krone = new Krone(); yield* this.krone.baue(w, m, this.auslese); yield; this.weite = new Weite(w, m); yield; this.hart = [{ x: SEE.x, z: SEE.z, r: SEE.r + 1.5 }, ...this.wald.hart];
    this.mond.position.copy(G.uMond.value).multiplyScalar(120);
    this.weich.position.set(-0.3, 0.8, 1); this.feld.add(this.boden.o, this.wald.o, this.auge.o); this.pflanze(m, x, hang); this.szene.add(this.himmel.o, this.feld, this.krone.o, this.weite.o, this.mond, this.mond.target, this.weich, this.halb); this.baueWeiss(); this.wald.baum.front.value = 1.15; this.wald.onKugel = (nr, kx, kz) => { if (Math.hypot(kx - w.mitte.x, kz - w.mitte.z) < 40) w.on('kugel', nr, null, kx); };
  }
  /** Firs that grow on the head: they lean with it, tip over and go down with the snow. */
  private pflanze(m: Record<string, T.Object3D>, tex: Record<string, T.Texture>, l: ReturnType<typeof wald>) {
    const vertex = `{ vec3 r0 = instanceMatrix[3].xyz; vec2 q = vec2(r0.x - uKopfE.x, uKopfE.z - r0.z); float z = hsh(q), f = smoothstep(z * .55 + .12, z * .55 + .42, uKopf.z), k = kt(q).z; vec3 P = kopfP(q - vec2(0., f * f * 20.)), d = w.xyz - r0; float a = uKopf.x * k * .42 + f * f * 1.9, c = cos(a), s = sin(a); d = vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c) * (1. - smoothstep(.55, 1., f)); w.xyz = P + d; }`, vorn = KOPF;
    const nadel = stoff(new T.MeshStandardMaterial({ map: tex['tanne-ast'], alphaTest: 0.42, side: T.DoubleSide, roughness: 0.82, vertexColors: true }), { weich: 0.7, uni: this.auge.uni, vorn, vertex, farbe: '{ float l = dot(diffuseColor.rgb, vec3(.33)), weiss = smoothstep(.42, .7, min(diffuseColor.r, diffuseColor.b)); vec3 gr = mix(vec3(l), diffuseColor.rgb, .5) * vec3(.55, .80, .86); float auf = smoothstep(.38, .62, fbm(vW.xz * 1.7 + vW.y * .9)) * .55; diffuseColor.rgb = mix(gr, vec3(.74, .82, .94), clamp(weiss + auf * (1. - weiss) * smoothstep(.1, .3, l), 0., 1.)); }', licht: 'outgoingLight += diffuseColor.rgb * (aurora(vec3(0., .75, -.66)) * .3 + vec3(.020, .032, .055) * (.5 + .5 * nW.y)) * vColor.r;' }), stamm = stoff(new T.MeshStandardMaterial({ map: tex.rinde, normalMap: tex['rinde-normal'], roughness: 0.92, vertexColors: true }), { uni: this.auge.uni, vorn, vertex, farbe: 'diffuseColor.rgb *= vec3(.42, .40, .42);' });
    for (let a = 0; a < 3; a++) { const t = m['tanne-' + (a + 1)], b = l.filter((q) => q.art === a); t.updateWorldMatrix(true, true); for (const n of ['stamm', 'zweige']) { const e = t.getObjectByName(n) as T.Mesh, g = e.geometry.clone().applyMatrix4(e.matrixWorld), mat = n === 'stamm' ? stamm : nadel, im = new T.InstancedMesh(g, mat, b.length); b.forEach((q, i) => im.setMatrixAt(i, new T.Matrix4().compose(V(q.x, hoehe(q.x, q.z) - 0.12, q.z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), q.dreh), V(q.s, q.s, q.s)))); im.frustumCulled = false; im.castShadow = true; im.customDepthMaterial = (mat as any).userData.tiefe(); this.feld.add(im); } }
  }
  /** Light, powder or cloud that fills the picture between two views. */
  private baueWeiss() { const o = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ...G, uK: this.weiss.k, uF: this.weiss.f, uR: this.weiss.r }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 u; uniform float uK, uR; uniform vec3 uF; ${GLSL} void main() { vec2 p = (u - .5) * vec2(1.78, 1.) * 2.2 + vec2(uT * .10, uR); float n = fbm(p + fbm(p * 1.7 - uR * .4) * 1.4), a = smoothstep(1. - uK * 1.25, 1.25 - uK * 1.25 + .15, n * .75 + .30 - (1. - uK) * .25 * length(u - .5)); gl_FragColor = vec4(uF * (.62 + .62 * n), clamp(a * min(1., uK * 3.), 0., 1.)); }` })); o.frustumCulled = false; o.renderOrder = 60; this.szene.add(o); }
  start() { const w = this.w; w.gl.setClearColor('#0b1626'); w.mitte.set(START.x, 0, START.z); w.tiefe = 2.1; G.uOrt.value = 6; G.uAkt.value = 0; G.uDreh.value.identity(); G.uGlut.value = G.uSchlag.value = G.uWarm.value = 0; G.uHell.value = 1; G.uAurK.value = 1; G.uMorgen.value = 0; G.uDaemm.value = w.tex['6-morgen']; G.uMilch.value = w.tex.milchstrasse; G.uFell.value.set(START.x, START.z, 14, 0); [G.uKarte.value, G.uSpur.value, G.uAurora.value] = this.karten; this.zeige('feld'); this.auge.setze(); }
  private zeige(a: Erwachen['akt']) { this.akt = a; this.feld.visible = a === 'feld'; this.krone.o.visible = a === 'krone'; this.weite.o.visible = a === 'weite'; G.uAkt.value = a === 'feld' ? 0 : a === 'krone' ? 1 : 2; this.w.camOk = false; this.mond.shadow.autoUpdate = a !== 'weite'; }
  platz(nr: number) { const a = [0, -1.5, 1.4, -2.8, 2.7, -0.8, 0.7, 2][nr], b = [0, 0.5, 0.2, 1, 0.9, -1.6, -1.8, -1.2][nr]; if (this.akt === 'krone') return { x: a, z: 1 + b }; if (this.akt === 'weite') return { x: a, z: b }; return this.w.phaseT < 5 || this.w.phase === 'lobby' ? { x: START.x + a, z: START.z + b } : { x: this.w.mitte.x + Math.sin(nr * 2.4) * 2, z: this.w.mitte.z + Math.cos(nr * 2.4) * 2 }; }
  y(x: number, z: number) { return this.akt === 'feld' ? boden(x, z) : this.akt === 'krone' ? stegY(x, z) + this.krone.wiege(x, z) : -900; }
  frei() { const f = this.w.phase; return f !== 'lobby' && f !== 'ende' && this.akt !== 'weite' && !(this.akt === 'feld' && this.augeT > ERHEBT + 5) && !(this.akt === 'krone' && (this.kroneT < 5 || this.finT > 30)); }
  begrenze(p: Person) {
    if (this.akt === 'krone') { steg(p); return; } if (this.akt !== 'feld') { p.x = Math.max(-3, Math.min(3, p.x)); p.z = Math.max(-3, Math.min(3, p.z)); return; }
    if (this.augeT >= 0) { const s = 0.08, z0 = SEE.z + 23; if (p.z < z0) p.z += Math.min(0.16, (z0 - p.z) * s); if (p.z > z0 + 19) p.z -= Math.min(0.16, (p.z - z0 - 19) * s); const x = p.x - SEE.x; if (Math.abs(x) > 17) p.x -= Math.sign(x) * Math.min(0.16, (Math.abs(x) - 17) * s); }
  }
  tritt(p: Person, x: number, z: number, r: number) { if (this.akt === 'feld') { this.boden.stapfe(x, z, r); this.w.on('schritt', 0, p, x); } else if (this.akt === 'krone') this.w.on(Math.hypot(x, z) > 6 ? 'tritt6' : 'schritt', 0, p, x); }
  schlaeft() { /* nothing is carried here */ }
  get nebenher() { return [...this.himmel.nebenher, ...this.boden.nebenher]; }
  vorher(gl: T.WebGLRenderer) { this.himmel.zeichne(gl, this.w.t); if (this.akt === 'feld') this.boden.zeichne(gl); }
  /** For the simulated phones: something to print, and how far the story is. */
  get sterne() { return this.plaetze.map((s) => ({ z: s.z6 })); }
  /** For the simulated phones: the next point on the way to everybody's branch, back over the head when on a wrong one. */
  /** Who stands on a point of the crown stays there. */
  harrt() { return this.plaetze.length > 0; }
  get stationen() { return this.plaetze.map((s) => { const r = Math.hypot(s.wer.x, s.wer.z), j = r > 5.8 ? steg.naechster(s.wer.x, s.wer.z, r).i : s.i, q = j !== s.i ? steg.punkt(j, Math.max(4, r - 3)) : steg.punkt(s.i, r < 4.5 ? 5.5 : Math.min(STEG_R, r + 2)); return { wer: s.wer, x: q.x, z: q.z }; }); }
  get flog() { return this.akt === 'feld' ? Math.max(0, Math.floor(this.augeT / 12) + 1) : this.akt === 'krone' ? 10 + (this.finT < 0 ? 0 : 1 + Math.floor(this.finT / 12)) : 20 + Math.floor(this.finT / 15); }
  zielOrt() { return this.akt === 'feld' ? V(VOR.x, 0, VOR.z) : V(0, 0, 0); }
  /** Says something only once. */
  private einmal(n: string, f: () => void) { if (!this.gesagt.has(n)) { this.gesagt.add(n); f(); } }

  schritt(dt: number, wach: Person[]) {
    const w = this.w; G.uOrt.value = 6; const ruhig = this.augeT > 0 && this.akt === 'feld' ? 1 : 0; this.still += (ruhig - this.still) * Math.min(1, dt * 0.7); G.uZug.value = zug(w.t) * w.tiefe * (1 - this.still * 0.94) * (this.akt === 'feld' ? 1 : 0); this.beben *= Math.exp(-dt * 0.9);
    // The automatic quality also thins out the hair, and never brings it back: that would be seen.
    const g = Math.max(0, Math.min(1, (w.q - 0.45) / 0.45)); if (g < this.guete) { this.guete = g; this.auge.fein(g); this.krone.fein(g); this.weite.fein(g); }
    for (const p of w.leute.values()) p.w.o.visible = this.akt !== 'weite';
    if (this.akt === 'feld') this.feldSchritt(dt, wach); else if (this.akt === 'krone') this.kroneSchritt(dt, wach); if (this.finT >= 0) this.finale(dt); if (this.akt === 'weite') { for (const p of w.leute.values()) p.w.hell = 0; }
  }
  private feldSchritt(dt: number, wach: Person[]) {
    const w = this.w, a = this.auge, lampen = [...w.leute.values()], t0 = w.phaseT; this.wald.schritt(dt, w.t, w.phase === 'lobby' ? [] : wach.map((p) => ({ x: p.x, z: p.z, c: p.farbe }))); this.boden.leute(lampen); this.boden.leuchte(this.wald.lichter()); this.boden.fellAn.value *= Math.exp(-dt * 1.1);
    if (w.phase === 'lobby') { a.setze(); return; } this.einmal('warm', () => w.on('warm')); if (this.augeT < 0) { this.weiss.k.value = 0; }
    if (t0 < 16 && Math.random() < dt * 55 * (1 - t0 / 16)) { const q = Math.random() * 6.28, r = Math.random() * 6; w.funke(V(START.x + Math.cos(q) * r, boden(START.x, START.z) + 0.1, START.z + Math.sin(q) * r), V(0, 2 + Math.random() * 3.5, 0), Math.random() < 0.5 ? GOLD : WARM, 4.5, 0.12, 1.2); }
    if (this.augeT < 0) { const da = wach.filter((p) => Math.hypot(p.x - VOR.x, p.z - VOR.z) < 13).length, genug = w.phaseT > 100 ? 1 : Math.ceil(wach.length * 0.6); if (wach.length && da >= genug) { this.wartet += dt; if (this.wartet > 2) { this.augeT = 0; w.ruhe = 0; w.on('stille'); } } else this.wartet = 0; w.weise(V(VOR.x, 0, VOR.z), stufe(3, 16, w.ruhe) * stufe(8, 18, Math.hypot(VOR.x - w.mitte.x, VOR.z - w.mitte.z)), dt); a.setze(); return; }
    this.augeSchritt(dt, wach);
  }
  /** Silence, the head turns, the snow slides, the lid opens, the eye finds everybody. The music has the same clock, four seconds later. */
  private augeSchritt(dt: number, wach: Person[]) {
    const w = this.w, a = this.auge, t = (this.augeT += dt); this.schneefall = 0.9 - 0.55 * stufe(0, 8, t); if (t > 1.5) this.einmal('bebt', () => { w.on('bebt'); }); if (t > 4) this.einmal('musik', () => w.on('auge6'));
    if (t > 1.5 && t < 12) { this.beben = Math.max(this.beben, 0.5 * Math.sin((t - 1.5) / 10.5 * Math.PI)); if (Math.random() < dt * 30) { const q = a.punkt(Math.random() * 60 - 30, Math.random() * 40 - 10); w.funke(q, V(Math.random() - 0.5, 0.6, 1), new T.Color('#9db8e0'), 2.4, 0.12, 0.35); } }
    a.hebt = stufe(1.5, 11, t); a.kipp = 1.38 * stufe(2.5, 12.5, t); if (t > 4.5) { a.rutscht.value = t - 4.5; this.einmal('schnee', () => w.on('lawine', 0)); } a.fort = stufe(4.5, 15.5, t) ;
    // First a slit, a rest, then wide open; later slow blinks, as animals do that trust somebody.
    const zu = (m: number, l: number) => 1 - Math.exp(-(((t - m) / l) ** 2)) * 1.0; let o = 0.13 * stufe(13.5, 15.5, t) * (1 - stufe(16.4, 17.4, t) * 0.75); o = Math.max(o, 0.66 * stufe(18.5, 24, t) + 0.25 * stufe(25.5, 29, t)); if (t > 30) o *= Math.min(zu(46.5, 0.85), zu(62.5, 1.25)); if (t > ERHEBT) o *= 0.62 + 0.38 * (1 - stufe(ERHEBT, ERHEBT + 3, t)); a.auf = o; if (t > 13.2) this.einmal('lid', () => w.on('lid')); if (t > 26) this.einmal('atem', () => w.on('atem6'));
    a.glut = stufe(13, 27, t) * (0.88 + 0.12 * Math.sin(w.t * 0.698)) ;
    // Gaze: first it looks for something, then it jumps from one person to the next and rests on the whole group.
    const M = w.mitte; this.ruck -= dt; if (this.ruck < 0) { const wen = t > 30 && wach.length && Math.random() < 0.6 ? wach[Math.floor(Math.random() * wach.length)] : null, x = wen ? wen.x : M.x, z = wen ? wen.z : M.z; if (t < 22) this.ziel.set(-0.32, 0.22); else if (t < 24.6) this.ziel.set(0.30, 0.10); else this.ziel.set((x - SEE.x) * 0.021, -0.05 - Math.max(-0.06, Math.min(0.08, (SEE.z + 36 - z) * 0.008))); this.ruck = t < 25 ? 0.4 : 0.9 + Math.random() * 1.6; }
    const s = this.ziel.clone().add(new T.Vector2(Math.sin(w.t * 1.9) * 0.004, Math.cos(w.t * 1.45) * 0.003)); a.blick.lerp(s, 1 - Math.exp(-dt * (t > 24 && t < 26 ? 3.2 : 9)));
    const nah = wach.length ? wach.reduce((q, p) => q + stufe(SEE.z + 36, SEE.z + 23, p.z), 0) / wach.length : 0, soll = t < 20 ? 1.45 : 1.16 + 0.28 * stufe(24.5, 28, t) * (1 - stufe(31, 36, t)) - 0.20 * nah + 0.05 * Math.sin(w.t * 0.8); a.pupille += (soll - a.pupille) * Math.min(1, dt * 1.6);
    if (t > ERHEBT) { const e = t - ERHEBT; this.einmal('hoch', () => w.on('erhebt')); this.beben = Math.max(this.beben, stufe(0, 5, e) * 1.5); if (e > 3.2) this.einmal('lawine', () => w.on('lawine', 1)); this.weiss.f.value.set('#4f6690'); this.weiss.k.value = stufe(4.4, 8.2, e); this.weiss.r.value += dt * (0.25 + e * 0.05); if (Math.random() < dt * 120) { const u = Math.random() * 90 - 45, q = a.punkt(u, 20 + Math.random() * 30); w.funke(q, V(Math.random() * 4 - 2, 1, 5 + Math.random() * 7), new T.Color('#9db8e0'), 3, 0.5, 0.3); } if (e > 8.3) this.aufKrone(); }
    a.setze();
  }
  private aufKrone() { const w = this.w; this.zeige('krone'); this.kroneT = 0; w.tiefe = 1; w.gier = 0; w.mitte.set(0, 0, 1); w.weit = 3; this.beben = 1; for (const p of w.leute.values()) { Object.assign(p, this.platz(p.nr), { vx: 0, vz: 0 }); p.w.dreh = Math.PI; } this.hart = []; w.phaseT = 0; w.ruhe = 0; w.on('krone'); }

  private kroneSchritt(dt: number, wach: Person[]) {
    const w = this.w, k = this.krone, t = (this.kroneT += dt); if (this.finT < 0) { this.weiss.k.value = 1 - stufe(0.1, 4.6, t); this.weiss.r.value += dt * 0.8 * (1 - stufe(2, 9, t)); } if (t < 9) this.beben = Math.max(this.beben, 0.9 * (1 - stufe(3, 9, t))); this.schneefall = misch(-7, 0.35, stufe(1, 12, t)); k.schritt(dt, t, this.finT); this.himmel.sturm(stufe(4, 30, this.finT)); if (t < 7.5 || !wach.length || this.finT > 0) { this.leuchteStege(); return; }
    if (this.plaetze.length !== wach.length || wach.some((p) => !this.plaetze.some((s) => s.wer === p))) {
      // Who stays keeps the branch; newcomers get a free one.
      const alt = this.plaetze.filter((s) => wach.includes(s.wer)), neu = wach.filter((p) => !alt.some((s) => s.wer === p)).sort((a, b) => a.nr - b.nr), frei = (alt.length ? stegWahl(8) : stegWahl(wach.length)).filter((i) => !alt.some((s) => s.i === i)); neu.forEach((wer, j) => { const i = frei[j] ?? 0, z = steg.punkt(i, STEG_R); alt.push({ wer, i, x: z.x, z: z.z, z6: 'dunkel', t: 0, nah: 0 }); }); this.plaetze = alt; w.phaseT = 0; this.einmal('stege', () => w.on('stege'));
    }
    // Every free branch will do: whoever reaches the end of another one gets it, and its owner takes the one left behind.
    for (const s of this.plaetze) { const r = Math.hypot(s.wer.x, s.wer.z); if (s.z6 !== 'dunkel' || r < STEG_R - 3.2) continue; const j = steg.naechster(s.wer.x, s.wer.z, r).i, da = this.plaetze.find((q) => q.i === j); if (j === s.i || (da && da.z6 !== 'dunkel')) continue; if (da) this.setze(da, s.i); this.setze(s, j); }
    for (const s of this.plaetze) { s.t += dt; const r = Math.hypot(s.wer.x, s.wer.z), d = Math.hypot(s.wer.x - s.x, s.wer.z - s.z); s.nah = stufe(16, 2.5, d); if (s.z6 === 'dunkel') { if (d < 2.6 && r > STEG_R - 2.8) this.zuende(s); else if (Math.random() < dt * 5) { const q = steg.punkt(s.i, 6 + Math.random() * 12); w.funke(V(q.x, this.y(q.x, q.z) + 0.2, q.z), V(0, 0.35, 0), s.wer.farbe, 2, 0.07, 0.9); } } else if (s.z6 === 'steigt' && s.t > 2.6) { s.z6 = 'brennt'; s.t = 0; const p = k.spitze(s.i); w.blitz(p, 90, s.wer.farbe, 6); w.on('stern6', this.plaetze.filter((q) => q.z6 === 'brennt').length - 1, s.wer, s.x); } }
    const an = this.plaetze.filter((s) => s.z6 !== 'dunkel').length; if (w.phaseT > 45 && (an >= Math.ceil(this.plaetze.length / 2) || w.phaseT > 90) && an < this.plaetze.length && w.phaseT % 3 < dt) { const s = this.plaetze.find((q) => q.z6 === 'dunkel'); if (s) this.zuende(s); } if (an && this.plaetze.every((s) => s.z6 === 'brennt')) { this.wartet += dt; if (this.wartet > 2.2) { this.finT = 0; w.phase = 'finale'; w.phaseT = 0; w.on('finale6'); } } else this.wartet = 0; this.leuchteStege();
  }
  private setze(s: Station, i: number) { const z = steg.punkt(i, STEG_R); s.i = i; s.x = z.x; s.z = z.z; }
  private zuende(s: Station) { s.z6 = 'steigt'; s.t = 0; this.w.on('zuend6', 0, s.wer, s.x); }
  private leuchteStege() { const k = this.krone; for (let i = 0; i < 8; i++) { const s = this.plaetze.find((q) => q.i === i), v = k.steg.value[i], f = k.stegF.value[i]; if (!s) { v.x *= 0.97; v.y *= 0.97; continue; } if (v.x < 0.01) f.copy(s.wer.farbe); f.lerp(s.wer.farbe, 0.06); v.x += ((s.z6 === 'dunkel' ? 0.30 : 1.2) - v.x) * 0.02; v.y += ((s.z6 === 'brennt' ? 1 : 0) - v.y) * 0.03; v.z = s.z6 === 'steigt' ? s.t / 2.6 : s.z6 === 'brennt' ? 1.4 : 0; } }
  /** Clock of the finale music: 0 the last star, 34 clouds, 44 the whole giant, 104 it stands. */
  private finale(dt: number) {
    const w = this.w, a = this.finT, t = (this.finT += dt), bei = (s: number) => a < s && t >= s; if (this.akt === 'krone') { G.uWarm.value = stufe(3, 20, t) * 0.5; if (t > 24) this.beben = Math.max(this.beben, 0.10); if (t > 26) this.krone.gang += dt * stufe(26, 30, t); if (bei(28) || bei(32)) w.on('riese', 0); this.weiss.f.value.set('#5f789f'); this.weiss.k.value = stufe(35.2, 38.4, t); this.weiss.r.value -= dt * 0.22; if (t > 38.6) { this.zeige('weite'); this.weite.start([...w.leute.values()]); G.uWarm.value = 0; this.plaetze = []; } }
    if (this.akt === 'weite') { this.weiss.k.value = 1 - stufe(38.7, 42.8, t); this.weiss.r.value -= dt * 0.12; this.schneefall = 0.12; this.himmel.sturm(1 - stufe(60, 110, t) * 0.6); this.weite.schritt(dt, t, [...w.leute.values()], (e, n) => w.on(e, n)); if (bei(103)) { w.phase = 'ende'; w.on('bleibt'); } }
  }
  lichter(setz: Setz, schein: Schein) {
    const w = this.w; if (this.akt === 'feld') { const k = w.phase === 'lobby' ? 0 : 1 - stufe(2, 18, w.phaseT); if (k > 0.01) { const p = V(START.x, boden(START.x, START.z) + 1.2, START.z + 0.5); setz(p, WARM, k * 7, null); schein(p, WARM, k * 0.35, 16); } if (this.auge.auf > 0.05) { const q = this.auge.punkt(0, -2, 6); setz(q, WARM, this.auge.glut * this.auge.auf * 2.6, null); } }
    if (this.akt === 'krone') for (const s of this.plaetze) { const p = this.krone.spitze(s.i), f = s.wer.farbe; if (s.z6 === 'dunkel') schein(p, f, 0.35 + 0.25 * Math.sin(w.t * 2 + s.i) + s.nah * 0.4, 1.8); else if (s.z6 === 'steigt') { const e = stufe(0, 2.6, s.t), q = this.krone.steigt(s.i, e); setz(q, f, 3, null); schein(q, f, 1.6, 2.6); if (Math.random() < 0.5) w.funke(q, V(Math.random() - 0.5, -0.3, Math.random() - 0.5), f, 1.6, 0.14, 1); } else { const pu = 0.9 + 0.1 * Math.sin(w.t * 2.3 + s.i * 2); setz(p, f, 5.5 * pu, null); schein(p, f, 2.2 * pu, 5); schein(p, f, 0.22 * pu, 20); schein(p, GOLD, 1.2 * pu, 1.6); } }
    if (this.akt === 'weite') this.weite.lichter(setz, schein);
  }
  kamera(dt: number) {
    const w = this.w, M = w.mitte, von = V(), auf = V(), c = w.cam; let fov = 44, tempo = 1.9; if (w.phase === 'lobby') { von.set(M.x + 1.9, M.y + 1.75, M.z + 11.5); auf.set(M.x + 3.2, M.y + 4.3, M.z - 12); w.gier = 0; }
    else if (this.akt === 'feld') {
      const t = this.augeT, dx = SEE.x - M.x, dz = SEE.z - M.z, d = Math.hypot(VOR.x - M.x, VOR.z - M.z), soll = t >= 0 ? 0 : Math.atan2(dx, -dz) * stufe(5, 26, d); let dg = soll - w.gier; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); w.gier += Math.max(-0.42, Math.min(0.42, dg * 0.75)) * dt; if (!w.camOk) w.gier = 0; const fx = Math.sin(w.gier), fz = -Math.cos(w.gier);
      const wd = t < 0 ? Math.max(11.5, Math.min(26, 9 + w.weit * 1.5)) : 19 + 6 * stufe(1, 9, t) - 4 * stufe(27, 46, t) + 5 * stufe(56, 66, t) + 9 * stufe(ERHEBT, ERHEBT + 9, t); w.dist += (wd - w.dist) * Math.min(1, dt * 0.8); const nah = stufe(0, 6, t), X = misch(M.x, misch(M.x, SEE.x, 0.55), nah);
      von.set(X - fx * w.dist, M.y + misch(2.6 + w.dist * 0.14, 6.6 + w.dist * 0.10, nah) + 10 * stufe(ERHEBT, ERHEBT + 9, t), M.z - fz * w.dist); von.y = Math.max(von.y, boden(von.x, von.z) + 1.5); const n = Math.atan2(M.y + 0.9 - von.y, w.dist) + 0.16; auf.set(von.x + fx * 20, von.y + Math.tan(n) * 20, von.z + fz * 20); if (nah > 0) { const z = V(misch(X, SEE.x, 0.6), 7.4 + 2.6 * stufe(3, 12, t) - 1.3 * stufe(27, 44, t) + 6 * stufe(ERHEBT, ERHEBT + 7, t), SEE.z + 6); auf.lerp(z, nah); } fov = misch(44, 48, nah); tempo = t > 0 ? 1.1 : 1.9;
    } else if (this.akt === 'krone') { w.gier += (0 - w.gier) * Math.min(1, dt); fov = this.krone.kamera(von, auf, M, w.weit, this.kroneT, this.finT); tempo = this.finT > 0 ? 0.9 : 1.5; } else { fov = this.weite.kamera(von, auf, this.finT); tempo = 30; }
    if (this.beben > 0.01 && this.akt !== 'weite') { const b = this.beben * 0.16, t = w.t; auf.x += (Math.sin(t * 23) + Math.sin(t * 31.7)) * b; auf.y += (Math.sin(t * 27.1) + Math.sin(t * 19.3)) * b; }
    if (Math.abs(c.fov - fov) > 12 || !w.camOk) { c.fov = fov; c.updateProjectionMatrix(); } w.stelle(dt, von, auf, tempo, fov); w.px.value = w.hoch / (2 * Math.tan((c.fov / 2) * Math.PI / 180));
    G.uFrei.value.set(M.x, M.y + 1.1, M.z, this.akt === 'feld' ? Math.min(9, 2.6 + w.weit) : 0); if (this.akt === 'feld') { const s = 68 / 2048 * 4, fx = Math.sin(w.gier), fz = -Math.cos(w.gier); this.mond.target.position.set(Math.round((M.x + fx * 12) / s) * s, M.y, Math.round((M.z + fz * 12) / s) * s); } else this.mond.target.position.set(0, 20, 0); this.mond.position.copy(this.mond.target.position).addScaledVector(G.uMond.value, 120);
  }
  weiter() {
    const w = this.w, l = w.wach(), hin = (x: number, z: number) => { l.forEach((p, i) => { p.x = x + (i - l.length / 2) * 1.4; p.z = z + (i % 2); }); w.mitte.set(x, 0, z); };
    if (this.akt === 'feld') { if (this.augeT < 0) hin(VOR.x, VOR.z); else this.augeT = Math.max(this.augeT, this.augeT < 17 ? 17 : this.augeT < 26 ? 26 : ERHEBT); } else if (this.akt === 'krone') { if (this.finT >= 0) this.finT = Math.max(this.finT, 31); else { this.kroneT = Math.max(this.kroneT, 8); for (const s of this.plaetze) { s.wer.x = s.x; s.wer.z = s.z; } } }
  }
}
/** Second in which the giant begins to stand up, counted from the silence. */
const ERHEBT = 71;
