import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

THREE.ColorManagement.enabled = false;
type N3 = [number, number, number];
export interface At { p?: N3; r?: N3; s?: N3 | number; c?: string; g?: number }

/** Builds one shape. k is the level of detail: 0 for close up, 1 for the middle distance, 2 for far away. */
type Make = (k: number) => THREE.BufferGeometry;
interface Part { make: Make; at: THREE.Matrix4; c: number[]; r: number }
/** A geometry that knows its simpler versions. */
export type Model = THREE.BufferGeometry & { lods?: THREE.BufferGeometry[] };
export const LODS = 3;
/** The version of a model for a level of detail. */
export const lod = (g: Model, k: number): THREE.BufferGeometry => g.lods?.[k] ?? g;
export function free(g: Model) { for (const q of g.lods ?? [g]) q.dispose(); }

const mat = (a: At) => { const s = a.s ?? 1; return new THREE.Matrix4().compose(new THREE.Vector3(...(a.p ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(a.r ?? [0, 0, 0]))), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] as N3 : s))); };
const col = new THREE.Color(), SEG = [1, 0.56, 0.35];
/** Fewer segments for round shapes that are far away, but never so few that they stop being round. */
const less = (n: number, k: number, min = 5) => Math.min(n, Math.max(min, Math.round(n * SEG[k])));

/** Joins triangles into one indexed geometry. Corners with the same place, direction and colour are stored once, in 20 bytes. */
export class Weld {
  private p: Float32Array; private nc: Int32Array; private road: Float32Array | null; private q: Int32Array; private table: Int32Array; private mask: number; private idx: number[] = []; n = 0;
  constructor(max: number, road = false) { let t = 16; while (t < max * 2) t *= 2; this.mask = t - 1; this.table = new Int32Array(t); this.p = new Float32Array(max * 3); this.q = new Int32Array(max * 3); this.nc = new Int32Array(max * 2); this.road = road ? new Float32Array(max * 3) : null; }
  static rgba(r: number, g: number, b: number, a: number) { return Math.round(r * 255) | (Math.round(g * 255) << 8) | (Math.round(b * 255) << 16) | (Math.round(a * 255) << 24); }
  /** Returns the number of the corner. */
  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number, r0 = 0, r1 = 0, r2 = 0) {
    const l = 127 / (Math.hypot(nx, ny, nz) || 1), n = (Math.round(nx * l) & 255) | ((Math.round(ny * l) & 255) << 8) | ((Math.round(nz * l) & 255) << 16), X = Math.round(x * 8192), Y = Math.round(y * 8192), Z = Math.round(z * 8192), { q, nc, road } = this;
    let h = Math.imul(X, 73856093) ^ Math.imul(Y, 19349663) ^ Math.imul(Z, 83492791) ^ Math.imul(n, 2654435761 | 0) ^ c; h = Math.imul(h ^ (h >>> 15), 2246822519 | 0); h ^= h >>> 13;
    for (let i = h & this.mask; ; i = (i + 1) & this.mask) {
      const v = this.table[i] - 1;
      if (v < 0) { const k = this.n++; this.table[i] = k + 1; q[k * 3] = X; q[k * 3 + 1] = Y; q[k * 3 + 2] = Z; this.p[k * 3] = x; this.p[k * 3 + 1] = y; this.p[k * 3 + 2] = z; nc[k * 2] = n; nc[k * 2 + 1] = c; if (road) { road[k * 3] = r0; road[k * 3 + 1] = r1; road[k * 3 + 2] = r2; } return k; }
      if (q[v * 3] === X && q[v * 3 + 1] === Y && q[v * 3 + 2] === Z && nc[v * 2] === n && nc[v * 2 + 1] === c && (!road || (Math.abs(road[v * 3] - r0) < 1e-3 && Math.abs(road[v * 3 + 1] - r1) < 1e-3))) return v;
    }
  }
  tri(a: number, b: number, c: number) { if (a !== b && b !== c && a !== c) this.idx.push(a, b, c); }
  build() {
    const g = new THREE.BufferGeometry(), n = this.n, N = new Int32Array(n), C = new Int32Array(n); for (let i = 0; i < n; i++) { N[i] = this.nc[i * 2]; C[i] = this.nc[i * 2 + 1]; }
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(N.buffer), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C.buffer), 4, true)); if (this.road) g.setAttribute('road', new THREE.BufferAttribute(this.road.slice(0, n * 3), 3));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), 1)); g.computeBoundingSphere(); return g;
  }
}

/** Collects coloured primitives and merges them into one geometry with simpler versions for the distance. Vertex colour alpha stores glow. */
export class Geo {
  /** Scenery uses simpler bevels than the racers. */
  static lite = false;
  parts: Part[] = [];
  private stack: THREE.Matrix4[] = [];
  add(g: THREE.BufferGeometry | Make, a: At = {}) { const at = mat(a); for (const m of this.stack) at.premultiply(m); col.set(a.c ?? '#ffffff'); this.parts.push({ make: typeof g === 'function' ? g : () => g, at, c: [col.r, col.g, col.b, a.g ?? 0], r: 0 }); return this; }
  /** Everything built inside fn is moved, turned and scaled together. */
  group(a: At, fn: (g: Geo) => void) { this.stack.unshift(mat(a)); fn(this); this.stack.shift(); return this; }
  box(w: number, h: number, d: number, a: At = {}, r = 0.06) {
    const lite = Geo.lite, round = r > 0 && !(lite && r < 0.11), R = Math.min(r, w / 2.01, h / 2.01, d / 2.01), soft = r > 0.12 * Math.min(w, h, d);
    return this.add(k => (round && (k === 0 || (k === 1 && soft)) ? new RoundedBoxGeometry(w, h, d, lite || k ? 1 : 2, R) : new THREE.BoxGeometry(w, h, d)), a);
  }
  cyl(rt: number, rb: number, h: number, a: At = {}, seg = 16) { return this.add(k => new THREE.CylinderGeometry(rt, rb, h, less(seg, k)), a); }
  cone(r: number, h: number, a: At = {}, seg = 16) { return this.add(k => new THREE.ConeGeometry(r, h, less(seg, k)), a); }
  sph(r: number, a: At = {}, seg = 16) { if (Geo.lite && seg > 10) seg = Math.max(8, Math.round(seg * 0.72)); return this.add(k => { const n = less(seg, k, 6 - (k >> 1)); return new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)); }, a); }
  dome(r: number, a: At = {}, part = 0.5, seg = 18) { return this.add(k => new THREE.SphereGeometry(r, less(seg, k), less(10, k, 4), 0, Math.PI * 2, 0, Math.PI * part), a); }
  torus(r: number, t: number, a: At = {}, arc = Math.PI * 2, seg = 24) { const n = Geo.lite ? [6, 5, 4] : [8, 6, 4]; if (Geo.lite && seg < 40) seg = Math.round(seg * 0.8); return this.add(k => new THREE.TorusGeometry(r, t, n[k], less(seg, k, 8), arc), a); }
  ico(r: number, a: At = {}, d = 0) { return this.add(k => new THREE.IcosahedronGeometry(r, Math.max(0, d - (r < 1 ? Math.min(k, 1) : k >> 1))), a); }
  lathe(pts: [number, number][], a: At = {}, seg = 20) { return this.add(k => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), less(seg, k)), a); }
  tube(pts: N3[], r: number, a: At = {}, seg = 20, closed = false) { const n = Geo.lite ? [6, 4, 3] : [7, 5, 4]; return this.add(k => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), less(seg, k, 4), r, n[k], closed), a); }
  ext(shape: THREE.Shape, d: number, a: At = {}, bevel = 0.04) { return this.add(k => { const b = k < 2 ? bevel : 0, g = new THREE.ExtrudeGeometry(shape, { depth: d + (bevel - b) * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2 - k, curveSegments: [10, 6, 4][k] }); g.translate(0, 0, -d / 2 - (bevel - b)); return g; }, a); }
  /** flat: every triangle faces one way, for paper and stone. */
  build(flat = false): Model {
    const { parts } = this; this.parts = []; if (!parts.length) return new Weld(1).build();
    const full = this.weld(parts, 0, flat, 0) as Model, R = full.boundingSphere!.radius, out = [full as THREE.BufferGeometry];
    // Details smaller than a pixel stay out of the far versions.
    for (let k = 1; k < LODS; k++) { const last = out[k - 1], g = last.index!.count > 90 ? this.weld(parts, k, flat, R * [0, 0.02, 0.05][k]) : last; out.push(g.index!.count < last.index!.count * 0.85 ? g : last); }
    full.lods = out; return full;
  }
  private weld(parts: Part[], k: number, flat: boolean, tiny: number) {
    const use = parts.filter(p => k === 0 || p.r >= tiny).map(p => ({ p, g: p.make(k) })), v = new THREE.Vector3(), nm = new THREE.Matrix3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), w = new Weld(use.reduce((s, { g }) => s + (flat ? (g.index ?? g.attributes.position).count : g.attributes.position.count), 0));
    for (const { p, g } of use) {
      const P = g.attributes.position, N = g.attributes.normal, n = P.count, I = g.index, m = I ? I.count : n, c = Weld.rgba(...(p.c as [number, number, number, number])), xyz = new Float32Array(n * 3); nm.getNormalMatrix(p.at);
      for (let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(p.at).toArray(xyz, i * 3);
      if (k === 0) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], xyz[i]); hi[i % 3] = Math.max(hi[i % 3], xyz[i]); } p.r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; }
      if (flat) for (let i = 0; i < m; i += 3) { const t = [0, 1, 2].map(j => (I ? I.getX(i + j) : i + j) * 3); A.fromArray(xyz, t[0]); B.fromArray(xyz, t[1]).sub(A); C.fromArray(xyz, t[2]).sub(A); B.cross(C).normalize(); w.tri(...(t.map(q => w.corner(xyz[q], xyz[q + 1], xyz[q + 2], B.x, B.y, B.z, c)) as N3)); }
      else { const to = new Int32Array(n); for (let i = 0; i < n; i++) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); to[i] = w.corner(xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2], v.x, v.y, v.z, c); } for (let i = 0; i < m; i += 3) I ? w.tri(to[I.getX(i)], to[I.getX(i + 1)], to[I.getX(i + 2)]) : w.tri(to[i], to[i + 1], to[i + 2]); }
    }
    return w.build();
  }
}
export function poly(pts: [number, number][]) { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); s.closePath(); return s; }
export function star(n: number, r1: number, r2: number) { const p: [number, number][] = []; for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI + Math.PI / 2, r = i % 2 ? r2 : r1; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return poly(p); }
