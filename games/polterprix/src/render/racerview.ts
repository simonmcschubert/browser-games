import * as THREE from 'three';
import { ink } from './ink.ts';
import { ghostModel, rideModel, thing } from './models.ts';
import { GHOSTS, RIDES } from '../sim/data.ts';

const V = (m: THREE.Mesh) => { m.frustumCulled = false; return m; };
/** One haunted piece of furniture with its ghost. Used in races and on the selection screen. */
export class Rider {
  root = new THREE.Group(); tilt = new THREE.Group(); ride = new THREE.Group(); ghost = new THREE.Group(); legs: THREE.Group[] = []; face: THREE.Mesh; spin: THREE.Mesh | null = null; swing = false;
  mats: THREE.ShaderMaterial[] = []; seat = new THREE.Vector3(); color: string; private legMesh: THREE.Mesh[] = [];
  g: number; r: number; constructor(g: number, r: number) { this.g = g; this.r = r;
    const R = rideModel(RIDES[r].id), D = GHOSTS[g], H = ghostModel(D.id, D.color); this.color = D.color;
    const m = ink({ near: 4 }), cloth = ink({ wob: 0.07, near: 4 }); this.mats.push(m, cloth);
    this.ride.add(V(new THREE.Mesh(R.body, m)));
    R.hips.forEach(h => { const p = new THREE.Group(), L = V(new THREE.Mesh(R.leg, m)); p.position.set(...h); p.add(L); this.ride.add(p); this.legs.push(p); this.legMesh.push(L); });
    if (R.spin) { this.spin = V(new THREE.Mesh(R.spin.geo, m)); this.spin.position.set(...R.spin.p); this.swing = !!R.spin.swing; this.ride.add(this.spin); }
    this.face = V(new THREE.Mesh(H.face, m)); this.ghost.add(V(new THREE.Mesh(H.body, cloth)), this.face, V(new THREE.Mesh(H.hat, m)));
    this.seat.set(...R.seat); this.ghost.position.copy(this.seat); this.ghost.scale.setScalar(H.scale * 1.12); this.ride.add(this.ghost); this.tilt.add(this.ride); this.root.add(this.tilt);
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
  flash(k: number, c = '#ffffff') { for (const m of this.mats) { m.uniforms.uFlashK.value = k; m.uniforms.uFlash.value.set(c); } }
  alpha(a: number) { for (const m of this.mats) m.uniforms.uAlpha.value = a; }
  dispose() { this.mats.forEach(m => m.dispose()); this.root.removeFromParent(); }
}
export { thing };
