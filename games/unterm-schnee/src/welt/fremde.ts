import * as T from 'three';
import { bunt, form, Schar } from './schar.ts';
import { GOLD, misch, V, type Schein, type Welt } from './welt.ts';
import { stufe } from '../regeln.ts';
/** The guests of places 3 to 5: snowmen and gingerbread people that have dreamt too long. Nobody meets them. Each kind has one small moment far away, and then it is gone. */
const SCHNEE = new T.Color(0.74, 0.82, 0.92), ZWEIG = new T.Color(0.05, 0.02, 0.012), AUF = V(0, 1, 0);

/** What the camera sees right now. */
export class Blickfeld {
  private f = new T.Frustum(); private k = new T.Sphere(); private M = new T.Matrix4();
  schritt(c: T.PerspectiveCamera) { c.updateMatrixWorld(); this.f.setFromProjectionMatrix(this.M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); }
  sieht(x: number, y: number, z: number, r = 2.6) { this.k.center.set(x, y, z); this.k.radius = r; return this.f.intersectsSphere(this.k); }
}

/* ---------- Taking the models apart and putting them together again ---------- */
/** Only those loose parts of a model whose box passes the test. */
function nur(g: T.BufferGeometry, gut: (b: T.Box3) => boolean): T.BufferGeometry {
  const p = g.attributes.position, ix = g.index!, orte = new Map<string, number>(), id: number[] = [], eltern: number[] = [], wurzel = (i: number) => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(4)).join(); if (!orte.has(k)) { orte.set(k, eltern.length); eltern.push(eltern.length); } id.push(orte.get(k)!); }
  for (let i = 0; i < ix.count; i += 3) for (const n of [1, 2]) eltern[wurzel(id[ix.getX(i)])] = wurzel(id[ix.getX(i + n)]);
  const kisten = new Map<number, T.Box3>(), v = V(); for (let i = 0; i < ix.count; i++) { const e = ix.getX(i), w = wurzel(id[e]); (kisten.get(w) ?? kisten.set(w, new T.Box3()).get(w)!).expandByPoint(v.fromBufferAttribute(p, e)); }
  const an = new Map([...kisten].map(([w, b]) => [w, gut(b)])), l: number[] = []; for (let i = 0; i < ix.count; i++) if (an.get(wurzel(id[ix.getX(i)]))) l.push(ix.getX(i)); const o = new T.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(l); return o;
}
interface Teil { g: T.BufferGeometry; ort?: T.Vector3; dreh?: T.Euler; gross?: T.Vector3; farbe?: T.Color }
/** One mesh out of many parts, with the colours on the corners. */
function guss(teile: Teil[]): T.BufferGeometry {
  const po: number[] = [], no: number[] = [], co: number[] = [], ix: number[] = [], v = V(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { g, ort, dreh, gross, farbe } of teile) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, ab = po.length / 3; M.compose(ort ?? V(), new T.Quaternion().setFromEuler(dreh ?? new T.Euler()), gross ?? V(1, 1, 1)); N.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) { po.push(...v.fromBufferAttribute(p, i).applyMatrix4(M).toArray()); no.push(...v.fromBufferAttribute(n, i).applyMatrix3(N).normalize().toArray()); if (farbe) co.push(farbe.r, farbe.g, farbe.b); else co.push(c.getX(i), c.getY(i), c.getZ(i)); }
    for (let i = 0; i < g.index!.count; i++) ix.push(ab + g.index!.getX(i));
  }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(po, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(no, 3)); o.setAttribute('color', new T.Float32BufferAttribute(co, 3)); o.setIndex(ix); return o;
}
/** Named meshes, the way `Schar` expects them from a loaded model. */
const modell = (l: Record<string, T.BufferGeometry>) => { const o = new T.Group(); for (const n in l) { const e = new T.Mesh(l[n]); e.name = n; o.add(e); } return o; };
const kugel = (r: number, n = 14) => new T.SphereGeometry(r, n, Math.round(n * 0.7)), KOPF_Y = 1.22;
/** Head, hat and carrot of a snowman, with the neck at the origin; and what is left of him. */
const kopf = (m: T.Object3D): Teil => ({ g: nur(form(m, 'ruhe'), (b) => b.min.y > KOPF_Y), ort: V(0, -1.3, 0) }), rumpf = (m: T.Object3D, pose: string): Teil => ({ g: nur(form(m, pose), (b) => b.min.y <= KOPF_Y && b.max.y < 1.6) });

/* ---------- Place 3: snowmen who have grown a snail shell and listen at the walls ---------- */
export interface Wandplatz { s: number; p: T.Vector3; /** Away from the wall. */ n: T.Vector3; /** Where he crawls. */ v: T.Vector3; r: number }
interface Schnecke extends Wandplatz { q: T.Quaternion; raus: number; mut: number; duckt: boolean }
/** Asleep they are only shells among others. Once a sound has gone past they put out their heads, one after the other, and every further sound drives them back in. */
export class Lauscher {
  o: T.Group; private schar: Schar; private l: Schnecke[]; private w: Welt; private M = new T.Matrix4(); private K = new T.Matrix4();
  constructor(w: Welt, m: T.Object3D, l: Wandplatz[]) {
    this.w = w; const haus = Lauscher.haus(w.leicht ? 8 : 14), x = V(), z = V(); this.l = l.map((p) => { z.copy(p.v).addScaledVector(p.n, -p.v.dot(p.n)).normalize(); x.crossVectors(p.n, z); return { ...p, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, p.n, z)), raus: 0, mut: 0, duckt: false }; });
    this.schar = new Schar(modell({ haus: guss([{ g: haus, ort: V(0, 1.06, -0.3) }, { g: kugel(1), ort: V(0, 0.1, 0), gross: V(0.36, 0.2, 0.95), farbe: SCHNEE }]), kopf: guss([kopf(m), { g: kugel(1), ort: V(0, -0.22, -0.2), dreh: new T.Euler(0.7, 0, 0), gross: V(0.25, 0.42, 0.25), farbe: SCHNEE }]) }), ['haus', 'kopf'], l.length, bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.11, .09, .11);' }, { roughness: 0.5 }), false); this.o = this.schar.o;
  }
  /** A tube that winds inwards, striped like a peppermint. */
  private static haus(rund: number): T.BufferGeometry {
    const po: number[] = [], co: number[] = [], ix: number[] = [], lang = rund * 6, hell = new T.Color(0.78, 0.72, 0.70), rot = new T.Color(0.42, 0.10, 0.12), c = new T.Color();
    for (let i = 0; i <= lang; i++) { const a = (i / lang) * 5.4 * Math.PI, R = 0.66 * Math.exp(-a * 0.13), r = R * 0.62, seite = 0.17 * (1 - Math.exp(-a * 0.13)); for (let j = 0; j <= rund; j++) { const b = (j / rund) * 2 * Math.PI, k = R + r * Math.cos(b); po.push(seite + r * 1.05 * Math.sin(b), -Math.cos(a + 0.5) * k, Math.sin(a + 0.5) * k); c.copy(hell).lerp(rot, stufe(0.1, 0.5, Math.sin(a * 5 + b))); co.push(c.r, c.g, c.b); } }
    for (let i = 0; i < lang; i++) for (let j = 0; j < rund; j++) { const q = i * (rund + 1) + j; ix.push(q, q + 1, q + rund + 1, q + 1, q + rund + 2, q + rund + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(po, 3)); g.setAttribute('color', new T.Float32BufferAttribute(co, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  /** `wach`: has this part of the passage heard its first sound? `laut`: does a sound run past right now? */
  schritt(dt: number, wach: (s: number) => boolean, laut: (s: number) => boolean) {
    const w = this.w, S = this.schar, eins = V(1, 1, 1); S.leer(); for (const [i, k] of this.l.entries()) {
      const nah = w.wach().some((p) => Math.hypot(p.x - k.p.x, p.z - k.p.z) < 6.5), weg = !wach(k.s) || laut(k.s) || nah; if (weg) { if (!k.duckt && k.raus > 0.5 && Math.random() < 0.6) w.on('wesen', 8, null, k.p.x); k.duckt = true; k.mut = 2.2 + ((i * 0.618) % 1) * 2.6; } else if ((k.mut -= dt) < 0) k.duckt = false;
      k.raus += ((k.duckt ? 0 : 1) - k.raus) * Math.min(1, dt * (k.duckt ? 9 : 1.6)); const u = k.raus, t = w.t * 0.7 + i * 2.1; S.lege('haus', this.M.compose(k.p, k.q, eins.setScalar(k.r))); if (u < 0.03) continue;
      const g = 0.25 + 0.75 * u, zu = w.mitte.clone().sub(k.p).applyQuaternion(k.q.clone().invert()); S.lege('kopf', this.K.compose(V(0, misch(0.72, 0.62, u), misch(0.05, 0.86, u)), new T.Quaternion().setFromEuler(new T.Euler(0.1 * Math.sin(t * 1.3), (Math.max(-1.5, Math.min(1.5, Math.atan2(zu.x, zu.z))) + 0.25 * Math.sin(t)) * u, 0.3 * Math.sin(t * 0.6))), V(g, g, g)).premultiply(this.M));
    } S.fertig();
  }
}

/* ---------- Place 4: snowmen on endlessly long legs, wading along the horizon ---------- */
const BEIN = 25, SCHRITT = 17, GEHT = 6.2;
/** Their mirror image in the water keeps step with them, but it is somebody else: it has turned round and reaches out for whoever looks. */
export class Stelzen {
  o = new T.Group(); private w: Welt; private echt: Schar; private spiegel: Schar; private beine: Schar; private feld = new Blickfeld(); private kam = false; private zug: { von: T.Vector3; dir: T.Vector3; n: number; weg: number; war: boolean; tritt: number[] } | null = null; private tritt: (x: number, z: number) => void;
  /** Layer 1 is seen by the camera only, layer 2 only by the camera of the mirror. */
  static ebenen(cam: T.Camera, spiegel: T.Camera) { cam.layers.enable(1); spiegel.layers.disable(1); spiegel.layers.enable(2); }
  constructor(w: Welt, m: T.Object3D, tritt: (x: number, z: number) => void) {
    this.w = w; this.tritt = tritt; const mat = bunt(), stab = new T.CylinderGeometry(0.72, 1, 1, 7, 1), farbe = ZWEIG; this.echt = new Schar(m, ['ruhe'], 3, mat, false); this.spiegel = new Schar(m, ['nah'], 3, mat, false); this.beine = new Schar(modell({ stab: guss([{ g: stab, farbe }]), knie: guss([{ g: kugel(1), farbe: SCHNEE }]) }), ['stab', 'knie'], 12, mat, false);
    this.echt.o.traverse((q) => q.layers.set(1)); this.spiegel.o.traverse((q) => q.layers.set(2)); this.o.add(this.echt.o, this.spiegel.o, this.beine.o);
  }
  /** Sends n of them across the picture, far behind everything, from the side that is turned away. Only once. */
  ziehe(n: number, fern: number) {
    if (this.kam) return; this.kam = true; const w = this.w, M = w.mitte, vor = V(Math.sin(w.gier), 0, -Math.cos(w.gier)), seit = V(-vor.z, 0, vor.x), s = Math.random() < 0.5 ? 1 : -1; this.feld.schritt(w.cam); let a = fern * 0.7; const ort = () => V(M.x, 0, M.z).addScaledVector(vor, fern).addScaledVector(seit, s * a); while (a < fern * 1.6 && this.feld.sieht(ort().x, BEIN / 2, ort().z, BEIN * 0.7)) a += 4;
    this.zug = { von: ort(), dir: seit.multiplyScalar(-s).addScaledVector(vor, 0.12).normalize(), n, weg: 0, war: false, tritt: Array(n * 2).fill(0) };
  }
  schritt(dt: number) {
    const z = this.zug; this.o.visible = !!z; if (!z) return; z.weg += dt * GEHT; this.feld.schritt(this.w.cam); this.echt.leer(); this.spiegel.leer(); this.beine.leer(); let sicht = false; const M = this.w.mitte, seit = V(-z.dir.z, 0, z.dir.x), O = new T.Matrix4(), q = new T.Quaternion();
    const stab = (a: T.Vector3, b: T.Vector3, r: number) => { const d = b.clone().sub(a), l = d.length(); this.beine.lege('stab', O.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromUnitVectors(AUF, d.divideScalar(l)), V(r, l, r))); };
    for (let i = 0; i < z.n; i++) {
      const g = 2.5 + 0.5 * ((i * 2) % 3), lang = BEIN * (0.84 + 0.16 * ((i * 2) % 3) / 2), weg = z.weg - i * 21, ph = weg / SCHRITT + i * 0.37, p = z.von.clone().addScaledVector(z.dir, weg).addScaledVector(seit, i * 7), h = lang * (0.955 + 0.02 * Math.cos(ph * 4 * Math.PI)), kopf = Math.atan2(z.dir.x, z.dir.z); p.y = h;
      sicht ||= this.feld.sieht(p.x, h / 2, p.z, lang * 0.7) || this.feld.sieht(p.x, -h / 2, p.z, lang * 0.7);
      this.echt.setze('ruhe', p, kopf, g, 0.08, 0.06 * Math.sin(ph * 2 * Math.PI)); this.spiegel.setze('nah', p, Math.atan2(M.x - p.x, M.z - p.z), g * 1.15, 0.12, -0.12 * Math.sin(ph * 2 * Math.PI));
      for (const k of [0, 1]) {
        const u = ph + k / 2, n = Math.floor(u), f = u - n, hebt = stufe(0.62, 1, f), fuss = z.von.clone().addScaledVector(z.dir, (n + 0.31 + hebt - k / 2 - i * 0.37) * SCHRITT).addScaledVector(seit, i * 7 + (k ? 0.9 : -0.9)), huefte = p.clone().addScaledVector(seit, (k ? 0.3 : -0.3) * g).add(V(0, 0.25 * g, 0)); fuss.y = Math.sin(hebt * Math.PI) * 5 - 0.4;
        const d = fuss.clone().sub(huefte), l = Math.min(d.length(), lang * 1.06), knick = Math.sqrt(Math.max(0, (lang * 0.535) ** 2 - (l / 2) ** 2)), knie = huefte.clone().addScaledVector(d, 0.5).addScaledVector(z.dir, knick); stab(knie, huefte, 0.17); stab(fuss, knie, 0.13); this.beine.lege('knie', O.compose(knie, q.identity(), V(0.42, 0.42, 0.42)));
        const nr = i * 2 + k; if (n !== z.tritt[nr]) { if (z.tritt[nr] && sicht) this.tritt(fuss.x, fuss.z); z.tritt[nr] = n; }
      }
    }
    this.echt.fertig(); this.spiegel.fertig(); this.beine.fertig(); z.war ||= sicht; if (!sicht && (z.war || z.weg > 150)) this.zug = null;
  }
}

/* ---------- Place 5: a gingerbread centipede, and a snowman with moons ---------- */
const GLIEDER = 17, ABSTAND = 1.02, DICK = 2.5;
/** Many gingerbread people have become one. Once he crawls over something round, along points in space, and holds on to it. */
export class Tausendfuss {
  o: T.Group; private w: Welt; private schar: Schar; private mitte: T.Vector3; private hebt: (x: number, z: number) => number; private weg: T.CatmullRomCurve3; private lang: number; private s = -1;
  constructor(w: Welt, m: T.Object3D, weg: T.Vector3[], mitte: T.Vector3, hebt: (x: number, z: number) => number) {
    this.w = w; this.mitte = mitte; this.hebt = hebt; this.weg = new T.CatmullRomCurve3(weg, false, 'centripetal'); this.lang = this.weg.getLength(); const g = form(m, 'steht');
    this.schar = new Schar(modell({ kopf: Tausendfuss.liegt(g, true), glied: Tausendfuss.liegt(g, false) }), ['kopf', 'glied'], GLIEDER, bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.20, .15, .11);' }), !w.leicht); this.o = this.schar.o; this.o.visible = false;
  }
  /** Lays one of them on the belly and bends arms and legs to the ground. Only the first keeps his head. */
  private static liegt(g: T.BufferGeometry, ganz: boolean) {
    const o = guss([{ g }]), p = o.attributes.position, n = o.attributes.normal, raus = new Set<number>(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.abs(x); if (!ganz && y > 0.56) raus.add(i); p.setXYZ(i, -x, z + 0.26 - Math.max(0, a - 0.12) * 0.95 - Math.max(0, 0.18 - y) * 0.5, y - 0.3); n.setXYZ(i, -n.getX(i), n.getZ(i), n.getY(i)); }
    const l: number[] = [], ix = o.index!; for (let i = 0; i < ix.count; i += 3) { const d = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!d.every((e) => raus.has(e))) l.push(...d); } o.setIndex(l); return o;
  }
  private ort(s: number) { const p = this.weg.getPointAt(Math.max(0, Math.min(1, s / this.lang))); p.y += this.hebt(p.x, p.z); return p; }
  komm() { if (this.s !== -1) return; this.s = 0; this.w.on('wesen', 4, null, this.ort(0).x); }
  schritt(dt: number) {
    if (this.s < 0) return; this.s += dt * 3.6; const S = this.schar, f = Math.floor(this.w.t * 8), M = new T.Matrix4(), B = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), x = V(), y = V(), z = V(); this.o.visible = true; S.leer(); for (let i = 0; i < GLIEDER; i++) {
      const s = this.s - i * ABSTAND; if (s < 0 || s > this.lang) continue; const p = this.ort(s), vorn = i === 0, wackelt = Math.sin(f * 1.7 + i * 1.9), g = DICK * (vorn ? 1.12 : 1 - 0.4 * stufe(GLIEDER * 0.55, GLIEDER, i)); z.copy(this.ort(s + 0.6)).sub(this.ort(s - 0.6)).normalize(); y.copy(p).sub(this.mitte); y.addScaledVector(z, -y.dot(z)).normalize(); x.crossVectors(y, z);
      p.addScaledVector(y, 0.14 * Math.max(0, Math.sin(this.s * 1.1 - i * 0.8)) + (vorn ? 0.5 : 0)); S.lege(vorn ? 'kopf' : 'glied', M.compose(p, q.setFromRotationMatrix(B.makeBasis(x, y, z)), V(g, g, g)).multiply(B.makeRotationFromEuler(e.set(vorn ? -0.7 : 0, wackelt * (vorn ? 0.1 : 0.22), wackelt * 0.12))));
    } S.fertig(); if (this.s > this.lang + GLIEDER * ABSTAND) { this.s = -2; this.o.visible = false; }
  }
}
const MONDE = [[1.5, 0.62, 1.5, 0.1, 0.25], [2.3, 0.4, -1.05, 2.4, -0.4], [2.9, 0.95, 0.72, 4.4, 0.12], [3.7, 0.33, -0.55, 1.2, 0.5]];
/** How far he goes down behind the horizon. */
const TAUCHT = 58;
/** A snowman on his own little moon. His heads circle round him. He comes up behind the horizon, looks over and goes down again. */
export class Monde {
  o: T.Group; private w: Welt; private schar: Schar; private p: T.Vector3; private t = -1; private hoch = 0; private g: number;
  constructor(w: Welt, m: T.Object3D, p: T.Vector3, g: number) { this.w = w; this.p = p; this.g = g; this.schar = new Schar(modell({ rumpf: guss([rumpf(m, 'schal'), { g: kugel(1.5, 24), ort: V(0, -1.38, 0), gross: V(1, 0.92, 1), farbe: SCHNEE.clone().multiplyScalar(0.7) }]), kopf: guss([{ ...kopf(m), ort: V(0, -1.55, 0) }]) }), ['rumpf', 'kopf'], MONDE.length, bunt({ licht: 'outgoingLight += diffuseColor.rgb * vec3(.10, .11, .16);' }), false); this.o = this.schar.o; this.o.visible = false; }
  komm() { if (this.t === -1) this.t = 0; }
  schritt(dt: number) {
    if (this.t < 0) return; const t = (this.t += dt), S = this.schar, g = this.g, u = this.w.t; this.hoch = stufe(0, 11, t) * (1 - stufe(23, 35, t)); this.o.visible = t < 35; if (t >= 35) { this.t = -2; return; }
    const p = this.p.clone(), zu = Math.atan2(this.w.cam.position.x - p.x, this.w.cam.position.z - p.z); p.y += (this.hoch - 1) * TAUCHT + Math.sin(u * 0.5) * 0.8; p.x += t * 0.35; S.leer(); S.setze('rumpf', p, zu + Math.sin(u * 0.3) * 0.3, g, 0.1 * Math.sin(u * 0.4), 0.12 * Math.sin(u * 0.33));
    for (const [r, s, v, a0, schief] of MONDE) { const a = a0 + u * v, q = V(Math.cos(a) * r, 1.35 + Math.sin(a) * r * schief, Math.sin(a) * r).multiplyScalar(g).add(p); S.setze('kopf', q, zu + 0.5 * Math.sin(u * 0.6 + a0), g * s, 0, 0.4 * Math.sin(u * 0.45 + a0 * 2)); } S.fertig();
  }
  lichter(schein: Schein) { if (this.t >= 0 && this.hoch > 0.02) schein(this.p.clone().add(V(this.t * 0.35, (this.hoch - 1) * TAUCHT + this.g, 0)), GOLD, 0.05 * this.hoch, this.g * 5); }
}
