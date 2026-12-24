import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** The last steps of every picture: soft focus above and below as in a photo of a miniature, glowing candles, colours, a little grain. */
export class Film {
  private main: THREE.WebGLRenderTarget; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh; private blur: THREE.ShaderMaterial; private out: THREE.ShaderMaterial; private r: THREE.WebGLRenderer; private size = new THREE.Vector2();
  constructor(r: THREE.WebGLRenderer) {
    this.r = r; const small = { type: THREE.HalfFloatType, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.a = new THREE.WebGLRenderTarget(4, 4, small); this.b = new THREE.WebGLRenderTarget(4, 4, small);
    this.blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: `uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main() { vec3 c = min(texture2D(t, vUv).rgb, 6.) * .204; c += min(texture2D(t, vUv + d * 1.41).rgb, 6.) * .304 + min(texture2D(t, vUv - d * 1.41).rgb, 6.) * .304 + min(texture2D(t, vUv + d * 3.29).rgb, 6.) * .094 + min(texture2D(t, vUv - d * 3.29).rgb, 6.) * .094; gl_FragColor = vec4(c, 1.); }`, depthTest: false, depthWrite: false });
    this.out = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, s: { value: null }, time: { value: 0 }, dark: { value: 0 }, gray: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERT, fragmentShader: `uniform sampler2D t, s; uniform float time, dark, gray; uniform vec2 res; varying vec2 vUv;
      vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main() { vec3 c = texture2D(t, vUv).rgb, q = texture2D(s, vUv).rgb; float f = smoothstep(.16, 0., vUv.y) * .85 + smoothstep(.84, 1., vUv.y) * .7; c = mix(c, q, f); c += max(q - .85, 0.) * .55;
        vec2 p = (vUv - .5) * vec2(1., .85); c *= 1. - dot(p, p) * .75; c = aces(c * .92); c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(.62, .6, .85), gray * .55); c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .22);
        float g = fract(sin(dot(floor(vUv * res * .5) + time * 7.3, vec2(12.9898, 78.233))) * 43758.5453); c += (g - .5) * .022; gl_FragColor = vec4(c * (1. - dark), 1.); }`, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  quality(samples: number) { if (this.main.samples === samples) return; this.main.dispose(); this.main.samples = samples; }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  draw(scene: THREE.Scene, cam: THREE.Camera, time: number, dark: number, gray: number) {
    this.r.getDrawingBufferSize(this.size); const w = Math.max(1, this.size.x), h = Math.max(1, this.size.y); if (this.main.width !== w || this.main.height !== h) { this.main.setSize(w, h); this.a.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); this.b.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); }
    this.r.setRenderTarget(this.main); this.r.render(scene, cam); const u = this.blur.uniforms, k = h / 1000; u.t.value = this.main.texture; u.d.value.set(5 * k / w, 0); this.pass(this.blur, this.a); u.t.value = this.a.texture; u.d.value.set(0, 5 * k / h); this.pass(this.blur, this.b); u.t.value = this.b.texture; u.d.value.set(9 * k / w, 0); this.pass(this.blur, this.a); u.t.value = this.a.texture; u.d.value.set(0, 9 * k / h); this.pass(this.blur, this.b);
    const o = this.out.uniforms; o.t.value = this.main.texture; o.s.value = this.b.texture; o.time.value = Math.floor(time * 14) % 97; o.dark.value = dark; o.gray.value = gray; o.res.value.set(w, h); this.pass(this.out, null);
  }
}
