import * as T from 'three';
import { G, GLSLV } from './glsl.ts';
/** Many small glowing points: baubles, stars, sparks in the great tree. A point shines when `front` has passed its threshold. */
export class Funken {
  o: T.Points; front = { value: 0 }; private g = new T.BufferGeometry(); private p: T.BufferAttribute; private c: T.BufferAttribute; private s: T.BufferAttribute; private max: number;
  constructor(n: number, px: { value: number }, o: { atem?: boolean; tief?: boolean } = {}) {
    this.max = n; this.p = new T.BufferAttribute(new Float32Array(n * 3), 3); this.c = new T.BufferAttribute(new Float32Array(n * 3), 3); this.s = new T.BufferAttribute(new Float32Array(n * 3), 3); this.g.setAttribute('position', this.p); this.g.setAttribute('farbe', this.c); this.g.setAttribute('daten', this.s); this.g.setDrawRange(0, 0);
    this.o = new T.Points(this.g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.tief !== false, blending: T.AdditiveBlending, uniforms: { ...G, uFront: this.front, uPx: px },
      vertexShader: `attribute vec3 farbe, daten; uniform float uFront, uPx; varying vec3 vC; ${GLSLV}
        void main() { vec3 p = position; ${o.atem === false ? '' : 'p.y += atem(p.xz);'} vec4 q = modelViewMatrix * vec4(p, 1.); float d = -q.z, an = daten.y < 0. ? 1. : smoothstep(daten.y, daten.y + .07, uFront), r = daten.x * (.85 + .15 * sin(uT * (1.1 + daten.z * 2.3) + daten.z * 50.));
          float px = r * uPx / max(d, .3); vC = farbe * an * min(1., px * px / 2.2) * exp(-d * .0028) * (.8 + .2 * sin(uT * (2. + daten.z * 3.) + daten.z * 90.)); gl_Position = projectionMatrix * q; gl_PointSize = an <= 0.001 ? 0. : clamp(px, 1.5, 900.); if (an <= .001) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q), f = max(0., 1. - r); gl_FragColor = vec4(vC * (exp(-r * 90.) * 3. + exp(-r * 14.) * .5 + f * f * f * .10), 1.); }' })); this.o.frustumCulled = false; this.o.renderOrder = 6;
  }
  /** size in metres, threshold below 0 = always on. */
  setze(i: number, x: number, y: number, z: number, c: T.Color, k: number, r: number, schwelle = -1, zufall = (i * 0.618) % 1) { if (i >= this.max) return; this.p.setXYZ(i, x, y, z); this.c.setXYZ(i, c.r * k, c.g * k, c.b * k); this.s.setXYZ(i, r, schwelle, zufall); }
  fertig(n: number) { this.g.setDrawRange(0, Math.min(n, this.max)); this.p.needsUpdate = this.c.needsUpdate = this.s.needsUpdate = true; }
}
