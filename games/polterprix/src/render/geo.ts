import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

THREE.ColorManagement.enabled = false;
type N3 = [number, number, number];
export interface At { p?: N3; r?: N3; s?: N3 | number; c?: string; g?: number }

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

/** Collects coloured primitives and merges them into one geometry. Vertex colour alpha stores glow. */
export class Geo {
  /** Scenery uses simpler bevels than the racers. */
  static lite = false;
  parts: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [];
  add(g: THREE.BufferGeometry, a: At = {}) {
    if (g.index) g = g.toNonIndexed();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    const s = a.s ?? 1; sc.set(...(typeof s === 'number' ? [s, s, s] as N3 : s));
    m4.compose(v.set(...(a.p ?? [0, 0, 0])), q.setFromEuler(e.set(...(a.r ?? [0, 0, 0]))), sc);
    g.applyMatrix4(m4); for (const m of this.stack) g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new Float32Array(n * 4); col.set(a.c ?? '#ffffff');
    for (let i = 0; i < n; i++) { c[i * 4] = col.r; c[i * 4 + 1] = col.g; c[i * 4 + 2] = col.b; c[i * 4 + 3] = a.g ?? 0; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 4)); this.parts.push(g); return this;
  }
  /** Everything built inside fn is moved, turned and scaled together. */
  group(a: At, fn: (g: Geo) => void) {
    const s = a.s ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(...(a.p ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(a.r ?? [0, 0, 0]))), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] as N3 : s)));
    this.stack.unshift(m); fn(this); this.stack.shift(); return this;
  }
  box(w: number, h: number, d: number, a: At = {}, r = 0.06) { return this.add(r > 0 && !(Geo.lite && r < 0.11) ? new RoundedBoxGeometry(w, h, d, Geo.lite ? 1 : 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), a); }
  cyl(rt: number, rb: number, h: number, a: At = {}, seg = 16) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), a); }
  cone(r: number, h: number, a: At = {}, seg = 16) { return this.add(new THREE.ConeGeometry(r, h, seg), a); }
  sph(r: number, a: At = {}, seg = 16) { if (Geo.lite && seg > 10) seg = Math.max(8, Math.round(seg * 0.72)); return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), a); }
  dome(r: number, a: At = {}, part = 0.5, seg = 18) { return this.add(new THREE.SphereGeometry(r, seg, 10, 0, Math.PI * 2, 0, Math.PI * part), a); }
  torus(r: number, t: number, a: At = {}, arc = Math.PI * 2, seg = 24) { return this.add(new THREE.TorusGeometry(r, t, 8, seg, arc), a); }
  ico(r: number, a: At = {}, d = 0) { return this.add(new THREE.IcosahedronGeometry(r, d), a); }
  lathe(pts: [number, number][], a: At = {}, seg = 20) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg); return this.add(g, a); }
  tube(pts: N3[], r: number, a: At = {}, seg = 20, closed = false) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), seg, r, 7, closed), a); }
  ext(shape: THREE.Shape, d: number, a: At = {}, bevel = 0.04) { const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -d / 2); return this.add(g, a); }
  build(flat = false) {
    if (!this.parts.length) this.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(9, 3)));
    const g = mergeGeometries(this.parts); this.parts = [];
    if (flat) g.computeVertexNormals();
    return g;
  }
}
export function poly(pts: [number, number][]) { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); s.closePath(); return s; }
export function star(n: number, r1: number, r2: number) { const p: [number, number][] = []; for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI + Math.PI / 2, r = i % 2 ? r2 : r1; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return poly(p); }
