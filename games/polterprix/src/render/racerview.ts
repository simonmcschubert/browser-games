import * as THREE from 'three';
import { ink } from './ink.ts';
import { lod, LODS, type Model } from './geo.ts';
import { ghostModel, rideModel, thing } from './models.ts';
import { GHOSTS, RIDES } from '../sim/data.ts';

/** Joins the parts of a racer into one geometry, so it takes one draw instead of nine. Each corner knows its part, and how much it flutters. */
function join(list: { g: THREE.BufferGeometry; part: number; wob?: number }[]) {
  let n = 0, m = 0; for (const { g } of list) { n += g.attributes.position.count; m += g.index!.count; }
  const p = new Float32Array(n * 3), nr = new Int8Array(n * 4), c = new Uint8Array(n * 4), w = new Uint8Array(n * 4), idx = new Uint32Array(m); let v = 0, i = 0;
  for (const { g, part, wob = 0 } of list) { const k = g.attributes.position.count, I = g.index!.array; p.set(g.attributes.position.array, v * 3); nr.set(g.attributes.normal.array, v * 4); c.set(g.attributes.color.array, v * 4); for (let q = 0; q < k; q++) { w[(v + q) * 4] = part; w[(v + q) * 4 + 1] = wob; } for (let q = 0; q < I.length; q++) idx[i + q] = I[q] + v; v += k; i += I.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('part', new THREE.BufferAttribute(w, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 3.4); return g;
}
/** One haunted piece of furniture with its ghost. Used in races and on the selection screen. */
export class Rider {
  root = new THREE.Group(); tilt = new THREE.Group(); ride = new THREE.Group(); ghost = new THREE.Group(); legs: THREE.Group[] = []; face = new THREE.Group(); spin: THREE.Group | null = null; swing = false;
  mesh: THREE.Mesh; mat: THREE.ShaderMaterial; private lods: THREE.BufferGeometry[]; seat = new THREE.Vector3(); color: string;
  g: number; r: number; constructor(g: number, r: number, color = GHOSTS[g].color) { this.g = g; this.r = r;
    const R = rideModel(RIDES[r].id), D = GHOSTS[g], H = ghostModel(D.id, color); this.color = color;
    // Groups hold the pose, and the one mesh takes its part matrices from them.
    const parts: { g: Model; o: THREE.Object3D; wob?: number }[] = [{ g: R.body, o: this.ride }];
    R.hips.forEach(h => { const p = new THREE.Group(); p.position.set(...h); this.ride.add(p); this.legs.push(p); parts.push({ g: R.leg, o: p }); });
    if (R.spin) { this.spin = new THREE.Group(); this.spin.position.set(...R.spin.p); this.swing = !!R.spin.swing; this.ride.add(this.spin); parts.push({ g: R.spin.geo, o: this.spin }); }
    this.ghost.add(this.face); parts.push({ g: H.body, o: this.ghost, wob: 1 }, { g: H.hat, o: this.ghost }, { g: H.face, o: this.face });
    this.lods = Array.from({ length: LODS }, (_, k) => join(parts.map((p, i) => ({ g: lod(p.g, k), part: i, wob: p.wob }))));
    const at = parts.map(p => p.o.matrixWorld); while (at.length < 9) at.push(at[0]); // Always nine, so all racers share one shader.
    this.mat = ink({ near: 4, wob: 0.07, parts: at }); this.mesh = new THREE.Mesh(this.lods[0], this.mat);
    this.seat.set(...R.seat); this.ghost.position.copy(this.seat); this.ghost.scale.setScalar(H.scale * 1.12); this.ride.add(this.ghost); this.tilt.add(this.ride); this.root.add(this.tilt, this.mesh);
  }
  /** leg: gallop phase, run: 0 standing to 1 flat out. */
  pose(leg: number, run: number, o: { steer?: number; air?: boolean; drift?: number; look?: number; time: number }) {
    const PH = [0, 0.7, Math.PI, Math.PI + 0.7], amp = 0.25 + run * 0.75;
    this.legs.forEach((l, i) => { const a = o.air ? Math.sin(o.time * 22 + PH[i]) * 0.7 : Math.sin(leg + PH[i]) * amp * Math.min(1, run * 5); l.rotation.set(a, 0, (o.drift ?? 0) * -0.35); l.position.y = l.userData.y ??= l.position.y; });
    const bob = Math.abs(Math.sin(leg * 1)) * 0.17 * Math.min(1, run * 3); this.ride.position.y = o.air ? 0.05 : bob; this.ride.rotation.x = o.air ? 0.1 : Math.sin(leg) * 0.075 * Math.min(1, run * 3);
    this.ghost.rotation.set(-0.08 - run * 0.12, (o.look ?? 0), -(o.steer ?? 0) * 0.32); this.ghost.position.y = this.seat.y + (o.air ? 0.16 : Math.max(0, Math.sin(leg + 1.2)) * 0.1 * run) + Math.sin(o.time * 2.4 + this.g) * 0.03;
    const blink = (o.time * 0.7 + this.g * 0.37) % 2.3 < 0.09; this.face.scale.set(1, blink ? 0.15 : 1, 1); this.face.position.y = blink ? 0.78 : 0;
    if (this.spin) this.spin.rotation.z = this.swing ? Math.sin(o.time * 4) * 0.5 : o.time * (3 + run * 9);
  }
  flash(k: number, c = '#ffffff') { this.mat.uniforms.uFlashK.value = k; this.mat.uniforms.uFlash.value.set(c); }
  alpha(a: number) { this.mat.uniforms.uAlpha.value = a; }
  /** Level of detail, 0 is the finest. */
  detail(k: number) { this.mesh.geometry = this.lods[k]; }
  dispose() { this.mat.dispose(); for (const g of this.lods) g.dispose(); this.root.removeFromParent(); }
}
export { thing };
