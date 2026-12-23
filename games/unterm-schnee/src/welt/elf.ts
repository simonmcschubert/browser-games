import * as T from 'three';
import { bunt } from './schar.ts';
import { V } from './welt.ts';
const GELENKE = ['becken', 'rumpf', 'hals_kopf', 'kiefer', 'auge_l', 'auge_r', 'lid_l', 'lid_r', 'braue_l', 'braue_r', 'ohr_l', 'ohr_r', 'arm_l', 'arm_r', 'unterarm_l', 'unterarm_r', 'hand_l', 'hand_r', 'bein_l', 'bein_r', 'unterschenkel_l', 'unterschenkel_r', 'fuss_l', 'fuss_r'];
type Haltung = Record<string, [number, number, number]>;
/** The elf who turns the world by hand. 3.2 m tall, jointed like a puppet. */
export class Elf {
  o = new T.Group(); tempo = 9; private j: Record<string, T.Object3D> = {}; private ruhe: Record<string, T.Vector3> = {}; private ist: Record<string, T.Vector3> = {}; private soll: Haltung = {}; private griff: Record<'l' | 'r', { p: T.Vector3 | null; k: number; war: T.Vector3 }> = { l: { p: null, k: 0, war: V() }, r: { p: null, k: 0, war: V() } }; private hand = 0.55;
  constructor(m: T.Object3D) {
    const k = m.clone(true), haut = bunt(), auge = bunt({ licht: '{ vec3 V2 = richtung(cameraPosition - vW); outgoingLight += vec3(1., .9, .7) * pow(max(dot(reflect(-V2, nW), normalize(vec3(.2, .7, .7))), 0.), 60.) * 1.6; }' }, { roughness: 0.15 });
    k.traverse((q) => { const e = q as T.Mesh; if (!e.isMesh) return; e.material = (e.material as T.Material).name === 'auge' ? auge : haut; e.castShadow = e.receiveShadow = true; e.frustumCulled = false; });
    for (const n of GELENKE) { const g = k.getObjectByName(n); if (!g) throw new Error('Elf without ' + n); this.j[n] = g; this.ruhe[n] = g.position.clone(); this.ist[n] = V(); } this.o.add(k);
  }
  /** What the next pose should be; joints that are not named go back to rest. */
  pose(h: Haltung) { this.soll = h; }
  greif(s: 'l' | 'r', p: T.Vector3 | null) { this.griff[s].p = p; }
  /** Where the head is, for lamps and cameras. */
  kopf() { return this.j.hals_kopf.getWorldPosition(V()).add(V(0, 0.4, 0)); }
  schritt(dt: number) {
    const k = 1 - Math.exp(-dt * this.tempo); for (const n of GELENKE) { const z = this.soll[n], i = this.ist[n], g = this.j[n]; i.x += ((z?.[0] ?? 0) - i.x) * k; i.y += ((z?.[1] ?? 0) - i.y) * k; i.z += ((z?.[2] ?? 0) - i.z) * k; if (n === 'braue_l' || n === 'braue_r') { g.position.copy(this.ruhe[n]).add(V(0, i.y, 0)); g.rotation.z = i.z; } else g.rotation.set(i.x, i.y, i.z, 'YXZ'); }
    this.o.updateMatrixWorld(true); for (const s of ['l', 'r'] as const) { const g = this.griff[s]; g.k += ((g.p ? 1 : 0) - g.k) * Math.min(1, dt * 12); if (g.p) g.war.copy(g.p); if (g.k > 0.02) this.reiche(s, g.war, g.k); }
  }
  /** Bends shoulder and elbow so that the hand lies on a point of the world. */
  private reiche(s: 'l' | 'r', ziel: T.Vector3, k: number) {
    const arm = this.j['arm_' + s], u = this.j['unterarm_' + s], h = this.j['hand_' + s], a = u.position.length(), b = h.position.length() + (this.hand - 0.45), p = this.j.rumpf.worldToLocal(ziel.clone()).sub(arm.position), d = Math.max(0.12, Math.min(a + b - 0.005, p.length())), r = p.clone().normalize();
    const pol = V(s === 'l' ? 0.7 : -0.7, -0.8, -0.35); pol.addScaledVector(r, -pol.dot(r)).normalize(); const c = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))), ell = r.clone().multiplyScalar(a * c).addScaledVector(pol, a * Math.sqrt(1 - c * c)), q = new T.Quaternion().setFromUnitVectors(u.position.clone().normalize(), ell.clone().normalize());
    const w = r.multiplyScalar(d).sub(ell).applyQuaternion(q.clone().invert()).normalize(); arm.quaternion.slerp(q, k); u.quaternion.slerp(new T.Quaternion().setFromUnitVectors(h.position.clone().normalize(), w), k); h.quaternion.slerp(new T.Quaternion(), k); arm.updateMatrixWorld(true);
  }
}
