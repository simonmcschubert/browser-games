import * as T from 'three';
import { G, GLSLV } from './glsl.ts';
/** Falling snow all around the camera, lit by the lanterns, and thin snow blowing over the ground. */
export class Schnee {
  o = new T.Group(); private uC = { value: new T.Vector3() }; dichte = { value: 1 }; private fall = { value: 0 }; private drift = { value: new T.Vector2() };
  constructor(px: { value: number }, n = 5200) {
    const mk = (n: number, box: number, h: number, gr: number, boden: boolean) => { const g = new T.BufferGeometry(), p = new Float32Array(n * 3), d = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); d[i] = Math.random(); } g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('zu', new T.BufferAttribute(d, 1));
      const o = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...G, uC: this.uC, uPx: px, uDicht: this.dichte, uFall: this.fall, uDrift: this.drift }, vertexShader: `attribute float zu; uniform vec3 uC; uniform float uPx, uDicht, uFall; uniform vec2 uDrift; varying vec4 vC; ${GLSLV}
        void main() { vec3 B = vec3(${box.toFixed(1)}, ${h.toFixed(1)}, ${box.toFixed(1)}); vec3 q = position * B; q.y -= uFall * (.75 + zu * .8); q.xz += uDrift * (.7 + zu * .6); q.xz += vec2(sin(uT * (.7 + zu) + zu * 40.), cos(uT * (.6 + zu * .8) + zu * 70.)) * .55; vec3 o = uC - B * vec3(.5, .42, .5); q = o + mod(q - o, B); vec4 v = viewMatrix * vec4(q, 1.); float d = -v.z, r = ${gr.toFixed(3)} * (.6 + zu * .9), px = r * uPx / max(d, .5);
          vec3 c = vec3(.028, .042, .066) * uHell + aurora(vec3(0., .8, -.6)) * .3 + lampen(q, normalize(cameraPosition - q), 1.) * 1.2 + karte(q) * .35 + (abs(uOrt - 5.) < .5 ? vec3(1., .42, .11) * (uGlut * .55 + uSchlag * .02) : vec3(0.)); vC = vec4(c, min(1., px * px / 5.) * smoothstep(.4, 2.2, d) * (1. - smoothstep(${(box * 0.36).toFixed(1)}, ${(box * 0.5).toFixed(1)}, d)) * step(zu, uDicht)); gl_Position = projectionMatrix * v; gl_PointSize = clamp(px, 1.6, 16.); }`,
        fragmentShader: 'varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC.rgb * vC.a * (1. - smoothstep(.1, 1., r)), 1.); }' })); o.frustumCulled = false; o.renderOrder = 8; this.o.add(o); void boden; };
    mk(n, 46, 22, 0.021, false); mk(Math.round(n * 0.5), 18, 9, 0.011, false);
  }
  schritt(dt: number, c: T.Vector3, fall = 0.95) { this.uC.value.copy(c); this.fall.value += dt * fall; this.drift.value.addScaledVector(G.uWind.value, dt * 1.25); }
}
/** A soft column of light above a star, so that it can be found from afar. */
export class Strahl {
  o: T.Mesh; k = { value: 0 };
  constructor() { const g = new T.PlaneGeometry(1, 1, 1, 1); g.translate(0, 0.5, 0); this.o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { ...G, uK: this.k }, vertexShader: 'varying vec2 u; varying float vD; void main() { u = uv; vec4 m = modelMatrix * vec4(0., 0., 0., 1.); vec3 r = cross(vec3(0., 1., 0.), cameraPosition - m.xyz); r /= max(length(r), .001); vD = distance(cameraPosition, m.xyz); vec3 p = m.xyz + r * position.x * (1.6 + vD * .018) + vec3(0., position.y * 85., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying vec2 u; varying float vD; uniform float uK, uT; void main() { float x = abs(u.x - .5) * 2., a = exp(-x * x * 9.) * (1. - smoothstep(0., 1., u.y)) + exp(-x * x * 160.) * .8 * pow(max(1. - u.y, 0.), 2.); a *= (.8 + .2 * sin(uT * 1.7 + u.y * 9.)); gl_FragColor = vec4(vec3(1., .80, .52) * a * uK * .13 * smoothstep(3., 14., vD), 1.); }' })); this.o.frustumCulled = false; this.o.renderOrder = 5; }
}
