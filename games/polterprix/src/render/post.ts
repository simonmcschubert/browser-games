import * as THREE from 'three';
import { G } from './ink.ts';

/** Off-screen buffer (colour + normal and depth) and the final print pass: ink lines, plate shift, paper grain. */
export class Printer {
  rt: THREE.WebGLRenderTarget; private quad: THREE.Mesh; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mat: THREE.ShaderMaterial;
  private r: THREE.WebGLRenderer; samples: number; constructor(r: THREE.WebGLRenderer, samples: number) { this.r = r; this.samples = samples;
    this.rt = this.make(4, 4);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { tC: { value: null }, tN: { value: null }, uRes: { value: new THREE.Vector2() }, uUse: { value: new THREE.Vector2(1, 1) }, uInk: { value: new THREE.Color('#140a33') }, uPx: { value: 1 }, uTime: G.uTime, uSpeed: { value: 0 }, uShift: { value: 1 }, uFade: { value: 0 }, uFadeC: { value: new THREE.Color('#140a33') }, uSeed: { value: 0 } },
      vertexShader: 'out vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
precision highp float; in vec2 v; out vec4 o; uniform sampler2D tC, tN; uniform vec2 uRes, uUse; uniform vec3 uInk, uFadeC; uniform float uPx, uTime, uSpeed, uShift, uFade, uSeed;
float h(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
vec2 K(vec2 p) { return clamp(p, vec2(0.0), vec2(1.0)) * uUse; }
void main() {
  vec2 p = v, px = uPx / uRes; vec2 ctr = p - vec2(0.5, 0.52); float R = length(ctr);
  vec4 n0 = texture(tN, K(p)); vec4 a = texture(tN, K(p + vec2(px.x, 0))), b = texture(tN, K(p - vec2(px.x, 0))), c = texture(tN, K(p + vec2(0, px.y))), d = texture(tN, K(p - vec2(0, px.y)));
  // 1/z is linear across a flat surface on screen, so this finds edges but ignores slopes.
  float iz = max(n0.z, 1e-4), ez = max(abs(a.z + b.z - 2.0 * iz), abs(c.z + d.z - 2.0 * iz)) / iz; float en = max(length(a.xy - b.xy), length(c.xy - d.xy));
  float str = max(max(n0.w, a.w), max(max(b.w, c.w), d.w)); str = str > 1.05 ? 0.0 : str; float near = smoothstep(0.004, 0.02, max(iz, max(a.z, b.z)));
  float e = max(smoothstep(0.035, 0.09, ez), smoothstep(0.35, 0.75, en) * near * 0.9) * str * mix(0.35, 1.0, near);
  // The colour plates sit slightly off, more towards the rim of the picture.
  vec2 sh = (vec2(0.9, 0.35) * uPx * uShift + ctr * uPx * uShift * 2.0 * (1.0 + uSpeed * 5.0)) / uRes;
  vec3 col = vec3(texture(tC, K(p + sh)).r, texture(tC, K(p)).g, texture(tC, K(p - sh)).b);
  col = mix(col, uInk, e);
  // Speed lines
  if (uSpeed > 0.01) { float an = atan(ctr.y, ctr.x), k = floor(an * 26.0), t = floor(uTime * 16.0); float on = step(0.72, h(vec2(k, t))) * smoothstep(0.62 - uSpeed * 0.22, 0.75, R + h(vec2(k, t + 3.0)) * 0.16) * bLine(an); col = mix(col, vec3(1.0, 0.97, 0.88), on * uSpeed); }
  float g = h(floor(v * uRes / max(1.0, uPx)) + uSeed); col *= 0.955 + 0.07 * g; col = mix(col, uInk, smoothstep(0.55, 1.05, R) * 0.28);
  col = mix(col, uFadeC, uFade); o = vec4(col, 1.0);
}`.replace('void main() {', 'float bLine(float an) { float f = abs(fract(an * 26.0) - 0.5); return step(f, 0.32); }\nvoid main() {'),
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  private make(w: number, h: number) {
    const rt = new THREE.WebGLRenderTarget(w, h, { count: 2, samples: this.samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    rt.textures[1].type = THREE.HalfFloatType; rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter; return rt;
  }
  setSamples(n: number) { if (n !== this.samples) { this.samples = n; const { width, height } = this.rt; this.rt.dispose(); this.rt = this.make(width, height); } }
  /** Renders one player's picture into a rectangle of the canvas (CSS pixels, origin top left). */
  draw(scene: THREE.Scene, cam: THREE.Camera, x: number, y: number, w: number, h: number, scale: number, speed: number, fade = 0) {
    const pr = this.r.getPixelRatio(), W = Math.max(8, Math.round(w * pr * scale)), H = Math.max(8, Math.round(h * pr * scale));
    if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    const u = this.mat.uniforms, unit = Math.max(0.75, H / 900);
    G.uDot.value = Math.max(3.2, unit * 5.2); u.tC.value = this.rt.textures[0]; u.tN.value = this.rt.textures[1]; u.uRes.value.set(W, H); u.uPx.value = Math.max(1, unit * 1.25); u.uSpeed.value = speed; u.uFade.value = fade; u.uSeed.value = Math.floor(G.uTime.value * 12) % 50;
    this.r.setRenderTarget(this.rt); this.r.setScissorTest(false); this.r.clear(); this.r.render(scene, cam);
    this.r.setRenderTarget(null); const H0 = this.r.domElement.clientHeight || h;
    this.r.setViewport(x, H0 - y - h, w, h); this.r.setScissor(x, H0 - y - h, w, h); this.r.setScissorTest(true); this.r.render(this.scene, this.cam); this.r.setScissorTest(false);
  }
}
