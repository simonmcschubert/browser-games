import * as T from 'three';
const FORM = new T.RingGeometry(0.62, 0.78, 48).rotateX(-Math.PI / 2), RUF = 1.1, RUHE = 1.5;
/** A ring of light in the own colour under every traveller. When a thumb moves again after a rest it swells once: this is you. */
export class Ring {
  o: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; private k = 0; private ruhe = 99; private ruf = 9; private n = new T.Vector3(); private q = new T.Quaternion(); private oben = new T.Vector3(0, 1, 0);
  constructor(farbe: T.Color) { this.o = new T.Mesh(FORM, new T.MeshBasicMaterial({ color: farbe.clone().multiplyScalar(0.6), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: T.DoubleSide })); this.o.renderOrder = 3; this.o.frustumCulled = false; }
  schritt(dt: number, wer: T.Object3D, y: (x: number, z: number) => number, an: boolean, lenkt: boolean) {
    if (lenkt) { if (this.ruhe > RUHE && an) this.ruf = 0; this.ruhe = 0; } else this.ruhe += dt; this.ruf += dt; this.k += ((an ? 1 : 0) - this.k) * Math.min(1, dt * 2);
    const r = Math.min(1, this.ruf / RUF), welle = Math.sin(r * Math.PI), { x, z } = wer.position, e = 0.7; this.o.material.opacity = this.k * (0.7 + 0.3 * welle); this.o.visible = this.k > 0.01; if (!this.o.visible) return;
    // Lies flat on the slope, whatever way the traveller looks.
    this.n.set(y(x - e, z) - y(x + e, z), 2 * e, y(x, z - e) - y(x, z + e)).normalize(); this.q.setFromUnitVectors(this.oben, this.n); this.o.quaternion.copy(wer.quaternion).invert().multiply(this.q); this.o.position.set(0, 0.1, 0); this.o.scale.setScalar((1 + 1.1 * welle) / wer.scale.x);
  }
}
