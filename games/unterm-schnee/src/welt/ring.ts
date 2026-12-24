import * as T from 'three';
const FORM = new T.RingGeometry(0.62, 0.78, 48).rotateX(-Math.PI / 2), RUF = 1.1, RUHE = 1.5;
/** The beam: seconds it lasts, and seconds without steering before it comes again. */
const STRAHL = 1.9, LANGE = 4, SAEULE = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
/** A ring of light in the own colour under every traveller. When a thumb moves again after a rest it swells once, and after a longer one a beam rises above the head: this is you. */
export class Ring {
  o: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; /** Rises above everything that stands in the way. */ strahl: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private k = 0; private ruhe = 99; private ruf = 9; private auf = 9; private n = new T.Vector3(); private q = new T.Quaternion(); private oben = new T.Vector3(0, 1, 0);
  constructor(farbe: T.Color) {
    this.o = new T.Mesh(FORM, new T.MeshBasicMaterial({ color: farbe.clone().multiplyScalar(0.6), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: T.DoubleSide })); this.o.renderOrder = 3; this.o.frustumCulled = false;
    // Always upright and turned to the camera, however the traveller is bent. It covers what is behind it, so its colour also shows on snow.
    this.strahl = new T.Mesh(SAEULE, new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uF: { value: farbe }, uZeit: { value: 0 }, uK: { value: 0 } },
      vertexShader: 'varying vec2 u; void main() { u = vec2(uv.x * 2. - 1., uv.y); vec3 w = modelMatrix[3].xyz, r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); w += r * position.x * .9; w.y += 1.75 * length(modelMatrix[1].xyz) + position.y * 5.5; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
      fragmentShader: 'uniform vec3 uF; uniform float uZeit, uK; varying vec2 u; void main() { float x = abs(u.x), y = u.y, steigt = 1. - smoothstep(uZeit * 3.2 - .35, uZeit * 3.2, y), a = steigt * smoothstep(0., .06, y) * (1. - y * y) * uK, kern = 1. - smoothstep(.12, .34, x), hof = pow(1. - x, 2.) * .4; gl_FragColor = vec4((uF * (kern * .95 + hof * .7) + vec3(.25) * (1. - smoothstep(.0, .1, x))) * a, clamp((kern + hof * 1.4) * a, 0., 1.)); }' }));
    this.strahl.renderOrder = 7; this.strahl.frustumCulled = false; this.strahl.visible = false;
  }
  /** Shows once more who this is. A call that is still to be seen goes on. */
  rufe() { if (this.auf >= STRAHL) this.ruf = this.auf = 0; }
  /** Somebody can see the answer to a call right now. */
  get ruft() { return this.auf < STRAHL; }
  schritt(dt: number, wer: T.Object3D, y: (x: number, z: number) => number, an: boolean, lenkt: boolean) {
    if (lenkt) { if (an) { if (this.ruhe > RUHE) this.ruf = 0; if (this.ruhe > LANGE) this.rufe(); } this.ruhe = 0; } else this.ruhe += dt; this.ruf += dt; this.auf += dt; this.k += ((an ? 1 : 0) - this.k) * Math.min(1, dt * 2);
    const s = this.auf / STRAHL, u = this.strahl.material.uniforms; this.strahl.visible = s < 1 && this.k > 0.01; u.uZeit.value = s; u.uK.value = Math.min(1, this.k * 3) * (1 - T.MathUtils.smoothstep(s, 0.6, 1));
    const r = Math.min(1, this.ruf / RUF), welle = Math.sin(r * Math.PI), { x, z } = wer.position, e = 0.7; this.o.material.opacity = this.k * (0.7 + 0.3 * welle); this.o.visible = this.k > 0.01; if (!this.o.visible) return;
    // Lies flat on the slope, whatever way the traveller looks.
    this.n.set(y(x - e, z) - y(x + e, z), 2 * e, y(x, z - e) - y(x, z + e)).normalize(); this.q.setFromUnitVectors(this.oben, this.n); this.o.quaternion.copy(wer.quaternion).invert().multiply(this.q); this.o.position.set(0, 0.1, 0); this.o.scale.setScalar((1 + 1.1 * welle) / wer.scale.x);
  }
}
