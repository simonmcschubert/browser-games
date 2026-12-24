import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import type { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BILD, MODELL } from '../dateien.ts';
import { gehe, TEMPO, type Stueck, type VomHandy } from '../regeln.ts';
import { G, Himmelsbild, LAMPEN, ortsfest } from './glsl.ts';
import { SPIELER } from './wald.ts';
import { Wanderer } from './wanderer.ts';
import { Funken } from './funken.ts';
import { Schnee } from './effekte.ts';
import { Ring } from './ring.ts';
import { Glanz, Guete, letzter } from './bild.ts';
import { Haeppchen, ladeBild, waerme } from './vorlauf.ts';
import { Auslese, feinheiten } from './auslese.ts';
export type Phase = 'lobby' | 'reise' | 'baum' | 'finale' | 'ende';
export interface Person { id: string; nr: number; x: number; z: number; vx: number; vz: number; ix: number; iz: number; da: boolean; w: Wanderer; ring: Ring; farbe: T.Color; sterne: number; still: number; folgt?: boolean }
interface Staub { p: T.Vector3; v: T.Vector3; c: T.Color; t: number; l: number; r: number; k: number }
export type Setz = (p: T.Vector3, c: T.Color, k: number, kap: Person | null) => void; export type Schein = (p: T.Vector3, c: T.Color, k: number, r: number) => void;
export type Ereignis = 'wesen' | 'kugel' | 'stein' | 'schritt' | 'schnee' | 'faellt' | 'gelandet' | 'nimm' | 'schauer' | 'eislicht' | 'puls' | 'baum' | 'finale' | 'ende' | 'wasser' | 'glocke' | 'walSchlaf' | 'walLicht' | 'walRuf' | 'walHandy' | 'walKommt' | 'fenster' | 'taucht' | 'dreht' | 'tritt' | 'finale5' | 'santa' | 'santaTritt' | 'santaRuf' | 'santaKitzel' | 'santaKichern' | 'santaHo' | 'bruch' | 'bruchTritt' | 'bruchPanne' | 'bruchKurbel' | 'bruchStill'
  | 'schrittF' | 'streif' | 'schneeF' | 'weckt' | 'eisF' | 'glockeF' | 'samen' | 'glasF' | 'sternF' | 'warmF' | 'finaleF' | 'woge'
  | 'ohr' | 'ohrtritt'
  | 'steinFalsch' | 'liedton' | 'dumpf'
  | 'warm' | 'stille' | 'bebt' | 'auge6' | 'lid' | 'atem6' | 'erhebt' | 'lawine' | 'krone' | 'stege' | 'tritt6' | 'zuend6' | 'stern6' | 'finale6' | 'riese' | 'ruf' | 'bleibt';
export const GOLD = new T.Color('#ffcf8a'), WARM = new T.Color('#ffa24a'), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), misch = (a: number, b: number, k: number) => a + (b - a) * k;
/** One place of the journey. It owns its scene, its story and its camera. */
export interface Ort {
  szene: T.Scene; hart: { x: number; z: number; r: number }[]; schneefall: number;
  start(): void; platz(nr: number): { x: number; z: number }; y(x: number, z: number): number; frei(): boolean; tritt(p: Person, x: number, z: number, r: number): void; schlaeft(p: Person): void; /** Before every picture. `lebt`: the game runs, more pictures follow. */ vorher(gl: T.WebGLRenderer, lebt?: boolean): void;
  /** Decides what is drawn how finely. Without one, `bereite` makes it. */ auslese?: Auslese;
  schritt(dt: number, wach: Person[]): void; lichter(setz: Setz, schein: Schein): void; kamera(dt: number): void; weiter(): void; zielOrt(): T.Vector3; begrenze?(p: Person): void; /** This traveller stands still for a reason. */ harrt?(p: Person): boolean;
  /** Builds what takes long, piece by piece: every `yield` lets the game breathe. */ baue?(m: Record<string, T.Object3D>): Generator<void>; /** Small scenes of its own that `vorher` draws. */ readonly nebenher?: [T.Object3D, T.Camera][];
  /** The group leaves this place. */ verlasse?(): void; /** Frees what does not hang in the scene. */ entsorge?(): void;
  /** The piece of a puzzle this traveller's phone shows right now, and what comes back from there. */
  stueck?(p: Person): Stueck | { z: [number, number] } | null; vom?(p: Person, m: VomHandy): void;
  /** The place turns the camera itself, along its own way. */ schwenkt?: boolean;
}
export interface OrtKlasse { new (w: Welt, m: Record<string, T.Object3D>): Ort; /** Its number in the shaders, `uOrt`. */ nr: number; /** So far the shaders of this place move things, in metres. */ regt?: number; bilder: string[]; modelle: string[]; /** The picture before runs down the TV instead of fading. */ schmilzt?: boolean; /** The group falls into this place. The wait for players starts when it has landed: the place then sets the phase 'lobby'. */ faellt?: boolean }
/** Fastest turn of the camera while people walk, in radians per second. */
export const DREHT = 0.2;
/** So many seconds without touching the stick count as a rest. */
const RASTET = 12;
/** How close two travellers can stand, in metres. */
const ABSTAND = 1.25;
const IMMER = ['1-strick', 'mantel', 'mantel-normal', 'rinde', 'schnee-normal', 'schnee-hoehe'];
/** What all places share: travellers, lanterns, sparks, snow, camera, picture. */
export class Welt {
  gl: T.WebGLRenderer; cam = new T.PerspectiveCamera(42, 16 / 9, 0.1, 3000); ort!: Ort; t = 20; phase: Phase = 'lobby'; phaseT = 0; nr = 0; ruhe = 0; leute = new Map<string, Person>(); on: (e: Ereignis, a?: number, wer?: Person | null, x?: number) => void = () => {};
  private warDunkel = false; schwarz = 1; schwarzIst = 1; tiefe = 1; fertig = false; q = 1; kamera: { von: T.Vector3; auf: T.Vector3 } | null = null; mitte = V(); weit = 3; dist = 14; camOk = false; px = { value: 900 }; tex: Record<string, T.Texture> = {}; leicht: boolean; schnee!: Schnee;
  private ziel = V(); private blick = V(); private canvas: HTMLCanvasElement; private comp!: EffectComposer; private pass!: RenderPass; private bloom!: Glanz; private guete: Guete; private himmelsbild = new Himmelsbild(); private ende!: ShaderPass; private staub: Staub[] = []; private staubF!: Funken; private scheinF!: Funken; private vorlage!: T.Object3D; private glimm = 0; private modelle: Record<string, Promise<T.Object3D>> = {}; private bilder: Record<string, Promise<void>> = {};
  /** 0 to 1: how far the old picture has run down (above 1: gone), how wrong the colours are, how far the TV is switched off. */ zer = 9; bunt = 0; aus = 0; private foto: T.FramebufferTexture | null = null;
  private g = 0; private gv = 0; private dt = 0;
  /** Where the camera looks, as an angle. While people steer it only turns slowly and starts and stops softly, so that a thumb held still keeps its meaning. */
  get gier() { return this.g; }
  set gier(v: number) {
    if (!this.camOk || !this.dt || this.ort.schwenkt || (this.phase !== 'reise' && this.phase !== 'baum')) { this.g = v; this.gv = 0; return; }
    const d = Math.atan2(Math.sin(v - this.g), Math.cos(v - this.g)) / this.dt; this.gv += (Math.max(-DREHT, Math.min(DREHT, d)) - this.gv) * Math.min(1, this.dt * 2.2); this.g += this.gv * this.dt;
  }
  constructor(canvas: HTMLCanvasElement, leicht = false) {
    this.canvas = canvas; this.leicht = leicht; this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.gl.toneMapping = T.NoToneMapping; this.gl.shadowMap.enabled = !leicht; this.gl.shadowMap.type = T.PCFShadowMap; this.q = leicht ? 0.5 : 1;
    this.schnee = new Schnee(this.px, leicht ? 900 : 5200); this.staubF = new Funken(900, this.px, { atem: false }); this.scheinF = new Funken(96, this.px, { atem: false });
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: leicht ? 0 : 4 }); this.comp = new EffectComposer(this.gl, rt); this.pass = new RenderPass(new T.Scene(), this.cam); this.comp.addPass(this.pass); this.bloom = new Glanz();
    this.comp.addPass(this.bloom);
    this.ende = letzter(this.bloom.textur); this.comp.addPass(this.ende); this.guete = new Guete(this.gl);
  }
  /** Loads a place and builds it; the picture on the TV keeps running meanwhile, so every step is a small one. */
  async bereite(K: OrtKlasse, fort: (k: number) => void = () => {}): Promise<Ort> {
    const gl = new GLTFLoader(), b = [...new Set([...IMMER, ...K.bilder])], mo = [...new Set(['wanderer', ...K.modelle])], alle = b.length + mo.length, m: Record<string, T.Object3D> = {}, h = new Haeppchen(() => !this.ort || this.dunkel); let n = 0; const eins = () => fort(++n / alle * 0.8);
    await Promise.all([...b.map((n) => (this.bilder[n] ??= ladeBild(BILD[n]).then((t) => { t.anisotropy = this.leicht ? 1 : 4; if (!/normal|hoehe|milch|licht$/.test(n)) t.colorSpace = T.SRGBColorSpace; const klemm = /tanne|wolke|fenster/.test(n); t.wrapS = klemm ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.wrapT = klemm || /berge|himmel/.test(n) ? T.ClampToEdgeWrapping : T.RepeatWrapping; if (/^mantel/.test(n)) t.repeat.set(1.6, 1.6); this.tex[n] = t; })).then(eins)), ...mo.map((k) => (this.modelle[k] ??= gl.loadAsync(MODELL[k]).then(async (g) => { await feinheiten(g); return Object.assign(g.scene, { animations: g.animations }); })).then((o) => { m[k] = o; eins(); }))]);
    this.vorlage = m.wanderer; G.uSchneeN.value = this.tex['schnee-normal']; G.uSchneeH.value = this.tex['schnee-hoehe']; await h.luft(true); const o = new K(this, m); if (o.baue) for (const _ of o.baue(m)) await h.luft(); for (const _ of (o.auslese ??= new Auslese(o.szene)).ordne(o.szene, K.regt)) await h.luft(); await h.luft(true); ortsfest(o.szene, K.nr); fort(0.85);
    const wir = this.leute.size ? [...this.leute.values()].map((p) => p.w.o) : [new Wanderer(this.vorlage, this.tex, SPIELER[0], 0).o.add(new Ring(SPIELER[0]).o, new Ring(SPIELER[0]).strahl)]; await waerme(this.gl, o.szene, this.cam, this.comp.renderTarget1, [this.schnee.o, this.staubF.o, this.scheinF.o, ...wir.slice(0, 1)], h, b.map((n) => this.tex[n]), o.nebenher); fort(1); return o;
  }
  /** Steps into a place, with everybody. The story waits there until somebody sets off (`los`), like at the start. */
  betrete(o: Ort) { this.ort?.verlasse?.();
    const alt = this.ort as Ort | undefined; if (alt && (o.constructor as OrtKlasse).schmilzt) this.fange(); this.ort = o; this.pass.scene = o.szene; this.nr = 0; this.tiefe = 1; this.phaseT = this.ruhe = 0; this.fertig = false; this.staub = []; this.camOk = false; this.gier = 0; if (alt && (o.constructor as OrtKlasse).faellt) this.phase = 'reise'; else { this.phase = 'lobby'; this.dist = 14; } o.szene.add(this.schnee.o, this.staubF.o, this.scheinF.o); o.start(); for (const p of this.leute.values()) { Object.assign(p, o.platz(p.nr), { vx: 0, vz: 0, sterne: 0 }); p.w.dreh = Math.PI; o.szene.add(p.w.o); o.auslese?.alle(p.w.o); }
    if (alt && alt !== o) this.raeumeAuf(alt, o);
  }
  /** Keeps the picture on the screen, so that it can melt off the next place. */
  private fange() { const s = this.gl.getDrawingBufferSize(new T.Vector2()); this.foto?.dispose(); this.foto = new T.FramebufferTexture(s.x, s.y); this.foto.minFilter = this.foto.magFilter = T.LinearFilter; this.schwarzIst = this.schwarz = 0; this.male(); this.gl.setRenderTarget(null); this.gl.copyFramebufferToTexture(this.foto); this.ende.uniforms.tAlt.value = this.foto; this.zer = 0; }
  /** Frees the graphics memory of the place the group has left. Whatever is needed again is loaded or uploaded again by itself. */
  private raeumeAuf(alt: Ort, neu: Ort) {
    const teile = (s: T.Object3D) => { const l = new Set<{ dispose(): void }>(), bild = (x: unknown) => { if (x instanceof T.Texture) l.add(x); }; s.traverse((q) => { const o = q as T.Mesh & { shadow?: T.LightShadow; getRenderTarget?: () => T.WebGLRenderTarget }; if (o.geometry) l.add(o.geometry); if ((o as unknown as T.InstancedMesh).isInstancedMesh) l.add(o as unknown as T.InstancedMesh); if (o.shadow?.dispose) l.add(o.shadow); if (o.getRenderTarget) l.add(o.getRenderTarget()); for (const m of [o.material, o.customDepthMaterial].flat()) if (m) { l.add(m); for (const x of Object.values(m)) bild(x); for (const u of Object.values((m as T.ShaderMaterial).uniforms ?? {})) bild(u?.value); } }); return l; };
    const A = alt.constructor as OrtKlasse, N = neu.constructor as OrtKlasse, weg = teile(alt.szene); for (const n of A.bilder) if (!IMMER.includes(n) && !N.bilder.includes(n) && this.tex[n]) { weg.add(this.tex[n]); delete this.tex[n]; delete this.bilder[n]; } for (const n of A.modelle) if (n !== 'wanderer' && !N.modelle.includes(n)) delete this.modelle[n];
    for (const x of [...teile(neu.szene), ...teile(this.vorlage), ...Object.values(this.tex)]) weg.delete(x); for (const u of Object.values(G) as { value: unknown }[]) if (weg.has(u.value as T.Texture)) u.value = null; for (const x of weg) x.dispose(); alt.entsorge?.();
  }
  neu(id: string, nr: number): Person { const p: Person = { id, nr, ...this.ort.platz(nr), vx: 0, vz: 0, ix: 0, iz: 0, da: true, farbe: SPIELER[nr], w: new Wanderer(this.vorlage, this.tex, SPIELER[nr], nr), ring: new Ring(SPIELER[nr]), sterne: 0, still: 0 }; p.w.o.add(p.ring.o, p.ring.strahl); p.w.onSchritt = (x, z, r) => this.ort.tritt(p, x, z, r); this.leute.set(id, p); this.ort.szene.add(p.w.o); this.ort.auslese?.alle(p.w.o); return p; }
  weg(id: string) { const p = this.leute.get(id); if (!p) return; this.ort.szene.remove(p.w.o); this.ort.schlaeft(p); this.leute.delete(id); }
  /** Somebody's phone is gone: the lantern goes out. */
  schlaeft(p: Person) { p.da = false; p.ix = p.iz = 0; this.ort.schlaeft(p); }
  /** Somebody touches the phone while the group waits: their traveller answers. */
  hier(p: Person) { if (this.phase === 'lobby') p.ring.rufe(); }
  los() { if (this.phase === 'lobby') { this.phase = 'reise'; this.phaseT = 0; this.ruhe = 0; } }
  weiter() { if (this.phase === 'lobby') this.los(); else this.ort.weiter(); }
  wach() { return [...this.leute.values()].filter((p) => p.da); }
  funke(p: T.Vector3, v: T.Vector3, c: T.Color, l: number, r: number, k = 1) { if (this.staub.length < 900) this.staub.push({ p: p.clone(), v, c, t: 0, l, r, k }); }
  blitz(p: T.Vector3, n: number, c = GOLD, kraft = 3) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, h = Math.random(); this.funke(p, V(Math.cos(a) * kraft * h, Math.random() * kraft * 0.9, Math.sin(a) * kraft * h), c, 0.8 + Math.random() * 1.8, 0.10 + Math.random() * 0.14, 1.2); } }
  /** Glimmer drifting towards the goal. */
  weise(z: T.Vector3, stark: number, dt: number) { const M = this.mitte, dx = z.x - M.x, dz = z.z - M.z, d = Math.hypot(dx, dz) || 1; this.glimm += dt * stark * 9.5; while (this.glimm > 1) { this.glimm--; const v = 3 + Math.random() * 9, q = (Math.random() - 0.5) * 3, nx = dx / d, nz = dz / d, x = M.x + nx * v - nz * q, zz = M.z + nz * v + nx * q; this.funke(V(x, this.ort.y(x, zz) + 0.4 + Math.random() * 1.3, zz), V(nx * 3.4, 0.35, nz * 3.4), GOLD, 2.6, 0.085, 0.9); } }

  schritt(dt: number) {
    if (this.zer < 1.5) { this.zer += dt / 5; if (this.zer >= 1.5) { this.zer = 9; this.ende.uniforms.tAlt.value = null; this.foto?.dispose(); this.foto = null; } } this.dt = dt; this.t += dt; this.phaseT += dt; G.uT.value = this.t; const wach = this.wach(), lampen = [...this.leute.values()]; this.laufe(dt); this.ort.schritt(dt, wach);
    let n = 0, f = 0; const schein: Schein = (p, c, k, r) => this.scheinF.setze(f++, p.x, p.y, p.z, c, k, r), setz: Setz = (p, c, k, kap) => { if (n >= LAMPEN) return; G.uL.value[n].set(p.x, p.y, p.z, k); G.uLC.value[n].copy(c); if (kap) G.uKap.value[n].set(kap.x, kap.w.o.position.y + 0.25, kap.z, 1); else G.uKap.value[n].w = 0; n++; };
    const c = new T.Color(), viele = Math.min(1, Math.sqrt(3 / Math.max(1, wach.length))); for (const p of lampen) { p.w.an = p.da; c.copy(p.farbe).lerp(WARM, 0.2); const fl = 0.94 + 0.06 * Math.sin(this.t * 9 + p.nr * 3) * Math.sin(this.t * 5.3); setz(p.w.licht, c, p.w.hell * (1.15 + p.w.hoch) * fl * viele, p); schein(p.w.licht, c, p.w.hell * (0.5 + p.w.hoch * 0.7), 1.5 + p.w.hoch * 1.5); schein(p.w.licht, WARM, p.w.hell * 0.09 * viele * viele, 6); }
    this.ort.lichter(setz, schein); this.scheinF.fertig(f); G.uLN.value = n; for (; n < LAMPEN; n++) { G.uL.value[n].w = 0; G.uKap.value[n].w = 0; }
    this.staub = this.staub.filter((s) => (s.t += dt) < s.l); this.staub.forEach((s, i) => { s.p.addScaledVector(s.v, dt); s.v.multiplyScalar(Math.exp(-dt * 0.9)); s.v.y -= dt * 0.35; const a = s.t / s.l; this.staubF.setze(i, s.p.x, s.p.y, s.p.z, s.c, s.k * Math.min(1, a * 8) * (1 - a), s.r * 2.2, -1, (i * 0.618) % 1); }); this.staubF.fertig(this.staub.length);
    this.ort.kamera(dt); this.schnee.schritt(dt, this.cam.position, this.ort.schneefall); this.schwarzIst += Math.sign(this.schwarz - this.schwarzIst) * Math.min(Math.abs(this.schwarz - this.schwarzIst), dt / 1.8);
  }
  /** Who has put the phone aside does not hold the others back: the group is where people still walk, and the sleepers stroll after it. */
  private laufe(dt: number) {
    const da = this.wach(), alle = [...this.leute.values()], o = this.ort, y = o.y.bind(o), rastet = (p: Person) => p.still > RASTET && !o.harrt?.(p), wach = da.filter((p) => !rastet(p)), zieht = wach.length > 0 && wach.length < da.length, w = zieht ? wach : da; if (w.length) { let x = 0, z = 0; for (const p of w) { x += p.x; z += p.z; } x /= w.length; z /= w.length; let r = 0; for (const p of w) r = Math.max(r, Math.hypot(p.x - x, p.z - z)); const k = 1 - Math.exp(-dt * 1.7); this.mitte.x += (x - this.mitte.x) * k; this.mitte.z += (z - this.mitte.z) * k; this.weit += (r - this.weit) * k; } this.mitte.y += (y(this.mitte.x, this.mitte.z) - this.mitte.y) * Math.min(1, dt * 3);
    // The stick follows what the picture shows, not where the camera is still turning to.
    const bx = this.blick.x - this.ziel.x, bz = this.blick.z - this.ziel.z, bl = Math.hypot(bx, bz), sieht = this.camOk && bl > 1 ? Math.atan2(bx, -bz) : this.gier, cs = Math.cos(sieht), sn = Math.sin(sieht), frei = o.frei(), geht = frei && (this.phase === 'reise' || this.phase === 'baum');
    for (const p of alle) { const l = Math.hypot(p.ix, p.iz); p.still = l > 0.12 ? 0 : p.still + dt; const m = l > 1 ? 1 / l : 1, jx = frei && l > 0.12 ? p.ix * m : 0, jz = frei && l > 0.12 ? p.iz * m : 0, zx = this.mitte.x - p.x, zz = this.mitte.z - p.z, weg = Math.hypot(zx, zz); p.folgt = geht && zieht && p.da && rastet(p) && weg > (p.folgt ? 5 : 13); const wx = p.folgt ? (zx / weg) * 0.9 : jx * cs - jz * sn, wz = p.folgt ? (zz / weg) * 0.9 : jx * sn + jz * cs, k = 1 - Math.exp(-dt * 6); p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k; const ax = p.x, az = p.z; gehe(p, p.vx, p.vz, dt, o.hart, this.mitte, p.da ? 17 : 6); for (const q of alle) if (q !== p) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d < ABSTAND && d > 0.001) { p.x += (dx / d) * (ABSTAND - d) * 0.5; p.z += (dz / d) * (ABSTAND - d) * 0.5; } } o.begrenze?.(p); const e = Math.max(dt, 0.001); let gx = (p.x - ax) / e, gz = (p.z - az) / e; const g = Math.hypot(gx, gz); if (g > TEMPO * 1.4) { gx *= (TEMPO * 1.4) / g; gz *= (TEMPO * 1.4) / g; } const wartet = this.phase === 'lobby' && p.da; p.w.hebt = wartet && (p.ring.ruft || l > 0.12); p.w.schritt(dt, p.x, y(p.x, p.z), p.z, gx, gz, y); p.ring.schritt(dt, p.w.o, y, (geht && p.da) || wartet, l > 0.12); }
    if (frei) this.ruhe += dt; if (this.phase === 'lobby') for (const p of alle) p.w.dreh = Math.PI + Math.sin(p.nr * 2.1) * 0.25;
  }
  /** Moves the camera softly to where the place wants it. */
  stelle(dt: number, von: T.Vector3, auf: T.Vector3, tempo: number, fov: number) { const c = this.cam; if (this.kamera) { von.copy(this.kamera.von); auf.copy(this.kamera.auf); } const k = this.camOk ? 1 - Math.exp(-dt * tempo) : 1; this.ziel.lerp(von, k); this.blick.lerp(auf, k); this.camOk = true; c.position.copy(this.ziel); c.position.x += Math.sin(this.t * 0.31) * 0.12; c.position.y += Math.sin(this.t * 0.43) * 0.07; c.lookAt(this.blick); if (Math.abs(c.fov - fov) > 0.01) { c.fov += (fov - c.fov) * Math.min(1, dt * 1.5); c.updateProjectionMatrix(); } }
  /** The world is computed at most 1280 wide (`q` = 1), the last pass enlarges it to the canvas, which has at most 1920. */
  groesse() { const b = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, k = Math.min(devicePixelRatio, 2, 1920 / b), i = Math.min(k, (1280 * this.q) / b), so = [b, h, k, i].join(); this.cam.aspect = b / h; this.cam.updateProjectionMatrix(); if (so === this.masse) return; this.masse = so; this.gl.setPixelRatio(k); this.gl.setSize(b, h, false); this.comp.setPixelRatio(i); this.comp.setSize(b, h); this.bloom.setSize((b * k) / 2, (h * k) / 2); this.hoch = Math.floor(h * i); this.px.value = this.hoch / (2 * Math.tan(((this.cam.fov / 2) * Math.PI) / 180)); this.ende.uniforms.uSeite.value = b / h; }
  /** Rows of the computed picture. */ hoch = 540; private masse = '';
  /** The place is over and the picture black, until the next place is ready. */
  private get dunkel() { return this.phase === 'ende' && this.schwarz === 1 && this.schwarzIst === 1; }
  male(ms = 0) { if (ms > 0 && this.dunkel) { if (this.warDunkel) return; this.warDunkel = true; } else this.warDunkel = false; if (ms > 0 && !this.leicht && this.guete.miss(ms)) { this.q = this.guete.q; this.groesse(); } this.guete.vor(); this.himmelsbild.zeichne(this.gl); this.ort.vorher(this.gl, ms > 0); { const e = this.ende.uniforms; e.uS.value = this.schwarzIst; e.uZer.value = this.zer; e.uBunt.value = this.bunt; e.uAus.value = this.aus; } this.comp.render(); this.guete.nach(); }
}
