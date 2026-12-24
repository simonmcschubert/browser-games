import * as T from 'three';
import { stoff } from './glsl.ts';
/** Cloth, skin, icing: things whose whole colour is painted on the corners of the model. */
export const bunt = (o: Parameters<typeof stoff>[1] = {}, p: T.MeshStandardMaterialParameters = {}) => stoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...p }), { weich: 0.45, ...o, licht: `{ vec3 V = richtung(cameraPosition - vW); float rim = pow(1. - clamp(dot(nW, V), 0., 1.), 3.); outgoingLight += himmelWeich(nW) * diffuseColor.rgb * 2.2 + himmelWeich(reflect(-V, nW)) * rim * .8; } ${o.licht ?? ''}` });
/** Finds a mesh by name, with everything the exporter put above it already applied to its corners. */
export function form(m: T.Object3D, name: string): T.BufferGeometry { const o = m.getObjectByName(name); let e: T.Mesh | undefined; o?.traverse((q) => { if (!e && (q as T.Mesh).isMesh) e = q as T.Mesh; }); if (!e) throw new Error('Model without ' + name); return e.geometry; }
/** Many small figures. Each one is drawn in one of a few still poses, so that they move like puppets in a stop-motion film. */
export class Schar {
  o = new T.Group(); private m = new Map<string, { im: T.InstancedMesh; n: number }>(); private M = new T.Matrix4(); private q = new T.Quaternion(); private e = new T.Euler(0, 0, 0, 'YXZ'); private s = new T.Vector3(); private weiss = new T.Color(1, 1, 1);
  constructor(vorlage: T.Object3D, posen: string[], max: number, mat: T.Material, schatten = true) {
    for (const p of posen) { const im = new T.InstancedMesh(form(vorlage, p), mat, max); im.setColorAt(0, this.weiss); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = schatten; const tiefe = (mat as any).userData.tiefe; if (tiefe) im.customDepthMaterial = tiefe(); this.m.set(p, { im, n: 0 }); this.o.add(im); }
  }
  leer() { for (const k of this.m.values()) k.n = 0; }
  /** Heading around Y, then leaning forward and sideways. */
  setze(pose: string, p: T.Vector3, dreh = 0, gross = 1, neig = 0, roll = 0, f?: T.Color) { const k = this.m.get(pose); if (!k || k.n >= k.im.instanceMatrix.count) return; this.q.setFromEuler(this.e.set(neig, dreh, roll)); k.im.setMatrixAt(k.n, this.M.compose(p, this.q, this.s.setScalar(gross))); k.im.setColorAt(k.n, f ?? this.weiss); k.n++; }
  /** The same with a whole matrix, for figures that sit on walls or are stretched. */
  lege(pose: string, M: T.Matrix4) { const k = this.m.get(pose); if (!k || k.n >= k.im.instanceMatrix.count) return; k.im.setMatrixAt(k.n, M); k.im.setColorAt(k.n, this.weiss); k.n++; }
  fertig() { for (const { im, n } of this.m.values()) { im.count = n; im.visible = n > 0; if (n) { im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true; } } }
}
