import * as THREE from 'three';
import { lod, LODS, type Model } from './geo.ts';

/** What one view can see: the six sides of its field of view, where it stands, and how many pixels a metre covers one metre away. */
export class Eye {
  private f = new THREE.Frustum(); private m = new THREE.Matrix4(); p = new Float32Array(24); x = 0; y = 0; z = 0; k = 0;
  /** height: of the picture, in pixels. */
  aim(cam: THREE.PerspectiveCamera, height: number) {
    this.f.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.f.planes.forEach((q, i) => { this.p.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4); });
    const e = cam.matrixWorld.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; this.k = height * 0.5 * cam.projectionMatrix.elements[5]; return this;
  }
  sees(x: number, y: number, z: number, r: number) { const { p } = this; for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false; return true; }
  /** Level of detail for a ball: 0 to 2, or -1 when it is smaller than a pixel. */
  level(x: number, y: number, z: number, r: number) { const px = (r * this.k) / Math.max(0.1, Math.hypot(x - this.x, y - this.y, z - this.z)); return px > 100 ? 0 : px > 34 ? 1 : px > 0.7 ? 2 : -1; }
}

/** Many copies of one model. Every view draws only the copies it sees, each with as many triangles as its size deserves. */
export class Crowd {
  private at: Float32Array; private ball: Float32Array; private views: THREE.InstancedMesh[][]; private kind: number[];
  g: Model; n: number; constructor(scene: THREE.Scene, g: Model, m: THREE.Material, n: number, views: number) {
    this.g = g; this.n = n; this.at = new Float32Array(n * 16); this.ball = new Float32Array(n * 4);
    const all = Array.from({ length: LODS }, (_, k) => lod(g, k)), kinds = [...new Set(all)]; this.kind = all.map(q => kinds.indexOf(q));
    this.views = Array.from({ length: views }, () => kinds.map((q, k) => { const i = new THREE.InstancedMesh(q, m, n); i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.frustumCulled = i.matrixAutoUpdate = i.visible = false; i.renderOrder = k; scene.add(i); return i; }));
  }
  setMatrixAt(i: number, m: THREE.Matrix4) {
    const e = m.elements, { center: c, radius } = this.g.boundingSphere!, b = this.ball; this.at.set(e, i * 16);
    for (let q = 0; q < 3; q++) b[i * 4 + q] = e[q] * c.x + e[4 + q] * c.y + e[8 + q] * c.z + e[12 + q];
    b[i * 4 + 3] = radius * Math.sqrt(Math.max(e[0] ** 2 + e[1] ** 2 + e[2] ** 2, e[4] ** 2 + e[5] ** 2 + e[6] ** 2, e[8] ** 2 + e[9] ** 2 + e[10] ** 2));
  }
  getMatrixAt(i: number, m: THREE.Matrix4) { m.fromArray(this.at, i * 16); }
  look(view: number, eye: Eye) {
    this.views.forEach((v, i) => { if (i !== view) for (const m of v) m.visible = false; }); const { at, ball: b } = this, ms = this.views[view]; for (const m of ms) m.count = 0;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      // Things that sway in the wind reach a little further.
      if (!eye.sees(b[j], b[j + 1], b[j + 2], b[j + 3] * 1.15)) continue; const k = eye.level(b[j], b[j + 1], b[j + 2], b[j + 3]); if (k < 0) continue;
      const m = ms[this.kind[k]], to = m.instanceMatrix.array, o = m.count++ * 16, from = i * 16; for (let q = 0; q < 16; q++) to[o + q] = at[from + q];
    }
    for (const m of ms) { m.visible = m.count > 0; if (!m.visible) continue; const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, m.count * 16); a.needsUpdate = true; }
  }
}
