import * as T from 'three';
/** Layer of things that only throw a shadow: simple copies that the lamp sees and the camera does not. 1 and 2 belong to `Stelzen`. */
export const NUR_SCHATTEN = 3;
/** So many pixels a simpler model may be off before a finer one is drawn. */
const GENAU = 1.1;
/** One version of a thing. `f` is how far its surface is off the finest one, in metres. `von` and `bis` limit it to a distance from the camera; where two versions overlap, both are drawn and their shaders fade between them. */
export interface Stufe { geo: T.BufferGeometry; mat: T.Material | T.Material[]; f?: number; von?: number; bis?: number }
/** A patch of many small things. `dichte`: share that is drawn at all, for slow computers. */
export interface Stueck { o: T.InstancedMesh | T.Mesh; n: number; st: { geo: T.BufferGeometry; bis: number; anteil: number }[]; rand: number; dichte: number }
interface Feld { von: Float32Array; nach: T.InstancedBufferAttribute[]; breit: number; quelle?: T.InstancedBufferAttribute; stand: number }
interface Viele { o: T.Group; im: T.InstancedMesh[]; st: Stufe[]; n: number; kugel: Float32Array; mass: Float32Array; felder: Feld[]; lampe?: T.DirectionalLight; sortiert: boolean; da: { an: boolean }; k: Int32Array; d: Float32Array }
/** `index`: things that change their shape keep one geometry and swap its index, because each geometry would need its own large picture of all shapes. */
interface Eins { o: T.Mesh; geo: T.BufferGeometry[]; f: number[]; r: T.Sphere; index?: (T.BufferAttribute | null)[] }
/** The simpler versions of a model that tools/stufen.mjs has stored next to it, finest first. Travellers may arrive from the place before with one of them on: `ganz` leads back to the finest. */
export function stufen(g: T.BufferGeometry): { geo: T.BufferGeometry; f: number }[] {
  g = g.userData.ganz ?? g; const l = [{ geo: g, f: 0 }]; for (const s of (g.userData.stufen ?? []) as { index: T.BufferAttribute; f: number }[]) { const q = new T.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.morphAttributes = g.morphAttributes; q.morphTargetsRelative = g.morphTargetsRelative; q.setIndex(s.index); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; q.userData.ganz = g; l.push({ geo: q, f: s.f * (g.userData.mass ?? 1) }); } return l;
}
/** Fetches the simpler versions that come with a model file. */
export async function feinheiten(g: { scene: T.Object3D; parser: { getDependency(t: string, i: number): Promise<unknown> } }) { const l: Promise<void>[] = [], da = new Set<T.BufferGeometry>(); g.scene.traverse((o) => { const e = (o as T.Mesh).geometry, s = e?.userData.stufen as { i: number; f: number }[] | undefined; if (!s || da.has(e)) return; da.add(e); l.push(Promise.all(s.map(async ({ i, f }) => ({ index: (await g.parser.getDependency('accessor', i)) as T.BufferAttribute, f }))).then((q) => { e.userData.stufen = q; })); }); await Promise.all(l); }
/** The smallest box around the corners that a piece really uses, as a sphere. */
function umkreis(g: T.BufferGeometry): T.Sphere { const p = g.attributes.position, ix = g.index; if (!ix || ix.count >= p.count) { if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere!; } const b = new T.Box3(), v = new T.Vector3(); let r = 0; for (let i = 0; i < ix.count; i++) b.expandByPoint(v.fromBufferAttribute(p, ix.getX(i))); const c = b.getCenter(new T.Vector3()); for (let i = 0; i < ix.count; i++) r = Math.max(r, c.distanceToSquared(v.fromBufferAttribute(p, ix.getX(i)))); return (g.boundingSphere = new T.Sphere(c, Math.sqrt(r))); }
/** Draws only what the camera of the moment sees, and far things in simpler versions. Works for the picture, for mirrors and for the shadow alike. */
export class Auslese {
  private viele: Viele[] = []; private stuecke: Stueck[] = []; private einzeln: Eins[] = []; private schwaerme: { o: T.InstancedMesh; geo: T.BufferGeometry[]; f: number[] }[] = []; private F = new T.Frustum(); private M = new T.Matrix4(); private p = new T.Vector3(); private wo = new T.Vector3();
  constructor(szene: T.Scene) { szene.onBeforeRender = (gl, _s, cam) => this.sieh(gl as T.WebGLRenderer, cam); }
  /** Many things of one kind that stand still. `rand`: so far the shader moves them, in metres. `lampe`: they are only drawn into the shadow of this light. */
  stelle(M: T.Matrix4[], st: Stufe[], w: { rand?: number; sortiert?: boolean; lampe?: T.DirectionalLight; schattig?: boolean; felder?: { quelle: T.InstancedBufferAttribute; name: string }[] } = {}): T.Group {
    const n = M.length, o = new T.Group(), g = st[0].geo, b = umkreis(g), kugel = new Float32Array(n * 4), mass = new Float32Array(n), von = new Float32Array(n * 16), v = new T.Vector3();
    M.forEach((m, i) => { m.toArray(von, i * 16); const s = m.getMaxScaleOnAxis(); v.copy(b.center).applyMatrix4(m); kugel.set([v.x, v.y, v.z, b.radius * s + (w.rand ?? 0)], i * 4); mass[i] = s; });
    const im = st.map((s) => { let geo = s.geo; if (w.felder) { geo = new T.BufferGeometry(); for (const k in s.geo.attributes) geo.setAttribute(k, s.geo.attributes[k]); geo.setIndex(s.geo.index); geo.boundingSphere = b; for (const f of w.felder) geo.setAttribute(f.name, new T.InstancedBufferAttribute(new Float32Array(n * f.quelle.itemSize), f.quelle.itemSize).setUsage(T.DynamicDrawUsage)); } const q = new T.InstancedMesh(geo, s.mat as T.Material, n); q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.frustumCulled = false; q.userData.auslese = true; q.receiveShadow = !!w.schattig; q.count = 0; if (w.lampe) { q.castShadow = true; q.layers.set(NUR_SCHATTEN); const t = (s.mat as any).userData.tiefe; if (t) q.customDepthMaterial = t(); } o.add(q); return q; });
    if (w.lampe) w.lampe.shadow.camera.layers.enable(NUR_SCHATTEN);
    const felder: Feld[] = [{ von, nach: im.map((q) => q.instanceMatrix), breit: 16, stand: 0 }, ...(w.felder ?? []).map((f) => ({ von: f.quelle.array as Float32Array, nach: im.map((q) => q.geometry.getAttribute(f.name) as T.InstancedBufferAttribute), breit: f.quelle.itemSize, quelle: f.quelle, stand: f.quelle.version }))];
    this.viele.push({ o, im, st, n, kugel, mass, felder, lampe: w.lampe, sortiert: !!w.sortiert, da: { an: true }, k: new Int32Array(n), d: new Float32Array(n) }); return o;
  }
  /** A patch of many small things, such as grass: fewer and simpler ones, the further away it is. Give every version as many as should stay up to `bis` metres. Wants a bounding sphere, `rand` metres larger than the patch. */
  teppich(o: T.InstancedMesh | T.Mesh, st: { geo: T.BufferGeometry; bis: number; anteil: number }[], rand = 0): Stueck { const im = o as T.InstancedMesh, s = { o, n: im.isInstancedMesh ? im.count : ((o.geometry as T.InstancedBufferGeometry).instanceCount ?? 0), st, rand, dichte: 1 }; o.frustumCulled = o.userData.auslese = true; this.stuecke.push(s); return s; }
  /** A single model with simpler versions. It may move. */
  nimm(o: T.Mesh) { const l = stufen(o.geometry), g = l[0].geo; if (l.length < 2) return; this.einzeln.push({ o, geo: l.map((s) => s.geo), f: l.map((s) => s.f), r: umkreis(g), index: g.morphAttributes.position ? l.map((s) => s.geo.index) : undefined }); }
  /** Takes every single model below o. */
  alle(o: T.Object3D) { o.traverse((q) => { const m = q as T.Mesh; if (m.isMesh && !(m as any).isInstancedMesh) this.nimm(m); }); }
  /** Figures that move, all in one mesh: the nearest one decides how fine they are. */
  schwarm(o: T.InstancedMesh) { const l = stufen(o.geometry); if (l.length > 1) this.schwaerme.push({ o, geo: l.map((s) => s.geo), f: l.map((s) => s.f) }); }
  /**
   * Takes over a finished place: draws only what is in sight, far things in simpler versions. `rand`: so far its shaders move things, in metres.
   * What the place itself moves in an InstancedMesh needs `userData.lebt`; things a shader puts somewhere else entirely are left alone.
   */
  *ordne(szene: T.Object3D, rand = 3): Generator<void> {
    szene.updateMatrixWorld(true); const alle: T.Mesh[] = []; let lampe: T.DirectionalLight | undefined; szene.traverse((q) => { const l = q as T.DirectionalLight; if (l.isDirectionalLight && l.castShadow) lampe = l; if ((q as T.Mesh).isMesh && !q.userData.auslese) alle.push(q as T.Mesh); });
    for (const o of alle) {
      const im = o as T.InstancedMesh, m = [o.material].flat()[0]; if (!m.userData.tiefe) continue; yield;
      if (!im.isInstancedMesh) { if (m.userData.regung < 2 && !o.frustumCulled) { umkreis(o.geometry); huelle(o, rand / Math.max(0.05, o.matrixWorld.getMaxScaleOnAxis())); } if (!this.einzeln.some((e) => e.o === o)) this.nimm(o); continue; }
      if (im.instanceColor || im.userData.lebt || m.userData.regung > 1) { this.schwarm(im); continue; }
      const M = Array.from({ length: im.count }, (_, i) => { const a = new T.Matrix4(); im.getMatrixAt(i, a); return a; }), felder = Object.entries(im.geometry.attributes).filter(([, a]) => (a as T.InstancedBufferAttribute).isInstancedBufferAttribute).map(([name, a]) => ({ name, quelle: a as T.InstancedBufferAttribute })), st = stufen(im.geometry).map((s) => ({ ...s, mat: im.material })), zu = im.parent!, tu = (g: T.Group) => { g.name = im.name; g.renderOrder = im.renderOrder; for (const q of g.children) q.renderOrder = im.renderOrder; g.position.copy(im.position); g.quaternion.copy(im.quaternion); g.scale.copy(im.scale); zu.add(g); };
      tu(this.stelle(M, st, { rand, schattig: im.receiveShadow, felder })); if (im.castShadow && lampe) tu(this.stelle(M, st.length > 1 ? st.slice(1) : st, { rand, lampe, felder })); zu.remove(im); im.dispose();
    }
  }
  private sieh(gl: T.WebGLRenderer, cam: T.Camera) {
    const rt = gl.getRenderTarget(), hoch = rt ? rt.height : gl.domElement.height, P = cam.projectionMatrix.elements[5] * hoch / 2, nah = (cam as T.PerspectiveCamera).isPerspectiveCamera, C = this.wo.setFromMatrixPosition(cam.matrixWorld);
    for (const e of this.einzeln) { const s = e.o.matrixWorld.getMaxScaleOnAxis(), d = Math.max(0.1, this.p.copy(e.r.center).applyMatrix4(e.o.matrixWorld).distanceTo(C) - e.r.radius * s); let i = e.geo.length - 1; if (nah) while (i > 0 && (e.f[i] * s * P) / d > GENAU) i--; if (e.index) e.o.geometry.index = e.index[i]; else e.o.geometry = e.geo[i]; }
    for (const e of this.schwaerme) { const n = e.o.count, a = e.o.instanceMatrix.array, W = e.o.matrixWorld; if (!n || !e.o.visible) continue; let d = 1e9, g = 0; for (let i = 0; i < n; i++) { const j = i * 16; g = Math.max(g, Math.hypot(a[j], a[j + 1], a[j + 2])); d = Math.min(d, this.p.set(a[j + 12], a[j + 13], a[j + 14]).applyMatrix4(W).distanceTo(C)); } g *= W.getMaxScaleOnAxis(); const r = e.geo[0].boundingSphere ?? umkreis(e.geo[0]); d = Math.max(0.1, d - (r.radius + r.center.length()) * g); let i = e.geo.length - 1; while (i > 0 && (e.f[i] * g * P) / d > GENAU) i--; e.o.geometry = e.geo[i]; }
    for (const s of this.stuecke) { const b = (s.o as T.InstancedMesh).boundingSphere ?? s.o.geometry.boundingSphere!, d = this.p.copy(b.center).applyMatrix4(s.o.matrixWorld).distanceTo(C) - (b.radius - s.rand) * s.o.matrixWorld.getMaxScaleOnAxis(); let q = s.st[0]; for (const e of s.st) { q = e; if (d < e.bis) break; } s.o.geometry = q.geo; const n = Math.max(1, Math.round(s.n * q.anteil * s.dichte)); if ((s.o as T.InstancedMesh).isInstancedMesh) (s.o as T.InstancedMesh).count = n; else if (s.n) (q.geo as T.InstancedBufferGeometry).instanceCount = n; }
    for (const v of this.viele) {
      let ob = true, korn = 0; for (let q: T.Object3D | null = v.o; q; q = q.parent) if (!q.visible) ob = false; if (!ob) continue;
      if (v.lampe) { if (!v.lampe.castShadow || !v.lampe.shadow.needsUpdate && !v.lampe.shadow.autoUpdate) continue; v.lampe.shadow.updateMatrices(v.lampe); this.F.copy(v.lampe.shadow.getFrustum()); const c = v.lampe.shadow.camera; korn = (c.right - c.left) / v.lampe.shadow.mapSize.x; } else this.F.setFromProjectionMatrix(this.M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
      this.waehle(v, C, P, korn);
    }
  }
  /** korn: size of a shadow pixel in metres; nothing finer shows in a shadow. */
  private waehle(v: Viele, C: T.Vector3, P: number, korn: number) {
    const W = v.o.matrixWorld, fest = W.equals(EINS), pl = this.F.planes, K = v.kugel, mw = fest ? 1 : W.getMaxScaleOnAxis(); let m = 0;
    for (let i = 0; i < v.n; i++) { let x = K[i * 4], y = K[i * 4 + 1], z = K[i * 4 + 2]; const r = K[i * 4 + 3] * mw; if (!fest) { const p = this.p.set(x, y, z).applyMatrix4(W); x = p.x; y = p.y; z = p.z; } let da = true; for (let j = 0; j < 6; j++) { const n = pl[j].normal; if (n.x * x + n.y * y + n.z * z + pl[j].constant < -r) { da = false; break; } } if (!da) continue; v.k[m++] = i; v.d[i] = Math.hypot(x - C.x, y - C.y, z - C.z); }
    const l = v.k.subarray(0, m); if (v.sortiert) l.sort((a, b) => v.d[a] - v.d[b]); const zahl = v.im.map(() => 0), nah = v.st.map((s) => s.f !== undefined);
    for (const i of l) { const d = v.d[i], fein = Math.max(0.1, d - K[i * 4 + 3] * mw) / (v.mass[i] * mw * P); let genommen = false;
      for (let s = v.st.length - 1; s >= 0; s--) { const q = v.st[s]; if (nah[s] ? genommen || (s > 0 && q.f! > Math.max(GENAU * fein, korn / (v.mass[i] * mw))) : d < (q.von ?? 0) || d >= (q.bis ?? Infinity)) continue; genommen = true; const z = zahl[s]++; for (const f of v.felder) { const a = f.nach[s].array as Float32Array, b = f.breit; for (let e = 0; e < b; e++) a[z * b + e] = f.von[i * b + e]; } } }
    v.im.forEach((q, s) => { q.count = zahl[s]; q.visible = zahl[s] > 0; if (zahl[s]) for (const f of v.felder) { const a = f.nach[s]; a.clearUpdateRanges(); a.addUpdateRange(0, zahl[s] * f.breit); a.needsUpdate = true; } });
  }
}
const EINS = new T.Matrix4();
/** A ribbon that gets narrower in the shader: x from -1 to 1 times `breit`, y from 0 to 1 in `seg` steps. */
export function halm(seg: number, breit = 1): T.BufferGeometry { const p: number[] = [], ix: number[] = [], g = new T.BufferGeometry(); for (let j = 0; j <= seg; j++) { const a = j * 2; p.push(-breit, j / seg, 0, breit, j / seg, 0); if (j < seg) ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }
/** Sorts `n` things into patches by a key. Returns for every patch the numbers of its things, in their old order. */
export function haufen(n: number, zelle: (i: number) => string): number[][] { const m = new Map<string, number[]>(); for (let i = 0; i < n; i++) { const z = zelle(i), l = m.get(z); if (l) l.push(i); else m.set(z, [i]); } return [...m.values()]; }
/** One patch: the blade `g`, once for each number in `l`, with the values of `f` that belong to it. */
export function bueschel(g: T.BufferGeometry, l: number[], f: Record<string, [Float32Array, number]>, wie?: T.InstancedBufferGeometry): T.InstancedBufferGeometry { const o = new T.InstancedBufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); for (const k in f) { if (wie) { o.setAttribute(k, wie.attributes[k]); continue; } const [a, b] = f[k], z = new Float32Array(l.length * b); l.forEach((i, j) => { for (let c = 0; c < b; c++) z[j * b + c] = a[i * b + c]; }); o.setAttribute(k, new T.InstancedBufferAttribute(z, b)); } o.instanceCount = l.length; return o; }
/** Lets the browser skip a thing outside the picture although its shader moves it: `rand` metres at most. */
export function huelle<O extends T.Object3D>(o: O, rand: number): O { const m = o as unknown as T.Mesh & { boundingSphere?: T.Sphere }; m.boundingSphere = umkreis(m.geometry).clone(); m.boundingSphere.radius += rand; m.frustumCulled = true; return o; }
