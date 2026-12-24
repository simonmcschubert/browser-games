import * as T from 'three';
import { hoehe } from '../regeln.ts';
import { G, GLSL } from './glsl.ts';
/** The sky is drawn after everything solid, so that it is only computed where it can be seen. */
export const ZULETZT = 50; const TEILE = 4;
/** Night sky: painted Milky Way, sharp stars, moon, distant mountains, and northern lights that are computed small and then shown large. */
export class Himmel {
  wald = { value: 0 };
  private saum?: T.Mesh;
  o = new T.Group(); private rt: T.WebGLRenderTarget; private szene = new T.Scene(); private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private alt = -1; private am: T.ShaderMaterial;
  constructor(milch: T.Texture, berge: T.Texture, breit = 640, saum?: T.Texture) {
    if (saum) saum.wrapT = T.ClampToEdgeWrapping;
    G.uMilch.value = milch; this.rt = new T.WebGLRenderTarget(breit, breit / 2.5, { type: T.HalfFloatType, wrapS: T.RepeatWrapping }); G.uAurora.value = this.rt.texture;
    // Curtains: thin folded sheets high above, sampled in 40 layers from their sharp lower edge up into violet.
    this.am = new T.ShaderMaterial({ uniforms: { uT: G.uT, uSturm: { value: 0 }, uRausch: G.uRausch }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: /* glsl */ `varying vec2 u; uniform float uT, uSturm; uniform sampler2D uRausch;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return textureLod(uRausch, (i + f + .5) * .00390625, 0.).r; }
      float vorhang(vec2 p, float t) { vec2 q = p + 1.9 * vec2(n(p * .27 + t * .04), n(p * .27 + 19. - t * .03)) + .5 * vec2(n(p * 1.05 - t * .09), n(p * 1.05 + 7. + t * .07)); float w = q.y * .95 + sin(q.x * .38 + t * .05) * 1.25, a = abs(sin(w)), band = pow(max(1. - a, 0.), 15.) + .10 * pow(max(1. - a, 0.), 3.); float da = smoothstep(.30, .68, n(p * .21 + vec2(t * .03, 3.))); float s = q.x * 5. + w * 1.5; return band * (.10 + .90 * da) * (.35 + .65 * n(vec2(s, t * .45)) + .35 * n(vec2(s * 3.1, t * .8))); }
      void main() { float w = (u.x - .5) * 6.2831853, y = u.y * u.y; vec3 d = vec3(cos(w) * sqrt(max(1. - y * y, 0.)), y, sin(w) * sqrt(max(1. - y * y, 0.))); vec3 s = vec3(0.); float t = uT * (1. + uSturm * .8), j = h(gl_FragCoord.xy) * .8;
        for (int i = 0; i < 36; i++) { float k = (float(i) + j) / 36., hoch = 1. + k * .85; vec2 p = d.xz / (d.y + .12) * hoch * 1.25 + vec2(2.3, 1.1); float v = vorhang(p, t); vec3 c = mix(vec3(.16, 1., .60), vec3(.10, .75, .70), smoothstep(.10, .42, k)); c = mix(c, vec3(.52, .23, .95), smoothstep(.32, .75, k)); c = mix(c, vec3(.95, .18, .55), smoothstep(.75, 1., k) * .5); s += c * v * exp(-k * 2.3) * smoothstep(0., .035, k); }
        float nord = .33 + .67 * smoothstep(-.35, .75, -d.z); gl_FragColor = vec4(s * .211 * nord * smoothstep(.02, .22, d.y) * (1. + uSturm * .8), 1.); }` });
    this.szene.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.am));
    // A single oversized triangle has no internal edges or pole to crack under MSAA.
    const sky = new T.BufferGeometry();
    sky.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const kuppel = new T.Mesh(sky, new T.ShaderMaterial({ depthWrite: false, uniforms: { ...G, uBerge: { value: berge } }, vertexShader: `
      varying vec3 vD;
      void main() {
        vec2 ray = position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        vD = vec3(ray, -1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy, 1., 1.);
      }`, fragmentShader: `varying vec3 vD; uniform sampler2D uBerge; ${GLSL}
      void main() { vec3 d = normalize(vD), c = himmel(d); vec3 st = vec3(0.);
        for (int k = 0; k < 2; k++) { float s = k == 0 ? 95. : 210.; vec3 q = d * s, i = floor(q), h = hsh3(i + float(k) * 71.); vec3 f = fract(q) - .5 - (h - .5) * .7; float gross = pow(fract(h.x * 57.3), k == 0 ? 9. : 5.), r = length(f), tw = .7 + .3 * sin(uT * (1.5 + h.y * 4.) + h.z * 40.); st += mix(vec3(.72, .84, 1.), vec3(1., .86, .7), h.y) * (1. - smoothstep(.0, .16 + gross * .12, r)) * step(k == 0 ? .86 : .78, h.z) * (.25 + gross * 2.6) * tw; }
        c += st * smoothstep(.02, .3, d.y) * .85 * (1. - clamp(dot(auroraGenau(d), vec3(.7)), 0., .7)) * uHell;
        float m = dot(d, uMond), R = .99955; float scheibe = smoothstep(R - .00004, R + .00004, m); vec3 a = richtung(cross(uMond, vec3(0., 1., 0.))), b = cross(a, uMond); vec2 mp = vec2(dot(d, a), dot(d, b)) / .03; float fleck = .72;
        if (m > .9994) {
          float tal = fbm(mp * 2.6 + 3.);
          float rand = sqrt(max(1. - dot(mp, mp), 0.));
          fleck = (.50 + .46 * smoothstep(.25, .6, tal) + .28 * fbm(mp * 12. + tal)) * (.65 + rand * .35);
        } c = mix(c, vec3(1.5, 1.46, 1.34) * fleck, scheibe); c += vec3(.55, .62, .74) * (pow(max(m, 0.), 900.) * .16 + pow(max(m, 0.), 90.) * .035) * uHell;
        float hoehe = d.y / .24; vec4 bg = ohneNaht(uBerge, vec2(winkel(d.z, d.x) * .15915494 * 3. + .1, clamp(hoehe * .8 + .2, 0.02, .98))); if (hoehe < 1. && hoehe > -.2) { vec3 dunst = himmelWeich(normalize(vec3(d.x, .03, d.z))); vec3 bf = mix(vec3(dot(bg.rgb, vec3(.33))) * bg.rgb * (.5 + .5 * pow(max(m, 0.), 3.)) * vec3(.40, .46, .62) + aurora(normalize(vec3(d.x, .35, d.z))) * .12 * bg.g, dunst, .38 + .54 * (1. - smoothstep(0., .45, hoehe))); c = mix(c, bf, bg.a * smoothstep(-.15, .05, hoehe)); }
        gl_FragColor = vec4(c, 1.);
      }` })); kuppel.frustumCulled = false; kuppel.renderOrder = ZULETZT; this.o.add(kuppel);
    if (saum) {
      // The tree line follows the hills outside the walkable basin. Moving
      // closer reveals gaps between this ridge and the distant peaks.
      const kamm = new T.CylinderGeometry(1, 1, 1, 256, 1, true);
      const p = kamm.attributes.position, uv = kamm.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const a = uv.getX(i) * Math.PI * 2;
        const radius = 192 + 25 * Math.sin(5 * a + 1) + 10 * Math.cos(9 * a);
        const x = radius * Math.sin(a), z = radius * Math.cos(a);
        const h = 35 + 6 * Math.cos(7 * a) + 5 * Math.sin(3 * a);
        p.setXYZ(i, x, hoehe(x, z) - 5 + uv.getY(i) * h, z);
      }
      const m = new T.ShaderMaterial({
        uniforms: { ...G, uSaum: { value: saum }, uWald: this.wald },
        transparent: true, depthWrite: false, side: T.BackSide,
        vertexShader: `varying vec2 vUv; varying vec3 vW;
          void main() {
            vUv = uv;
            vW = position;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
          }`,
        fragmentShader: `varying vec2 vUv; varying vec3 vW;
          uniform sampler2D uSaum;
          uniform float uWald;
          ${GLSL}
          void main() {
            vec4 zweige = texture2D(uSaum, vec2(vUv.x * 9. + .39, vUv.y));
            vec3 d = richtung(vW - cameraPosition);
            float licht = smoothstep(.05, .95, dot(d, uMond));
            vec3 luft = himmelWeich(d);
            float dunst = ns(vW.xz * .042 + vec2(uT * .007, vUv.y * 3.));
            vec3 fern = zweige.rgb * vec3(.32, .36, .44) * (.58 + licht * .68) + luft * .24;
            float rand = smoothstep(.15, .55, vUv.y + (dunst - .5) * .22);
            vec3 c = nebel(mix(luft * 1.6, fern, rand), vW, cameraPosition);
            gl_FragColor = vec4(c, zweige.a * smoothstep(.09, .27, vUv.y) * uWald * (1. - smoothstep(48., 106., cameraPosition.y)));
          }`
      });
      const wald = new T.Mesh(kamm, m);
      wald.renderOrder = -8;
      this.saum = wald;
      this.o.add(wald);
    }
  }
  /** What is drawn beside the picture itself; its shaders are prepared with those of the place. */
  get nebenher(): [T.Object3D, T.Camera][] { return [[this.szene, this.cam]]; }
  sturm(k: number) { this.am.uniforms.uSturm.value = k; }
  zeichne(gl: T.WebGLRenderer, t: number) {
    if (this.saum) this.saum.visible = this.wald.value > 0;
    if (t === this.alt) return; const ganz = this.alt < 0 || Math.abs(t - this.alt) > 0.3, r = gl.getRenderTarget(), auto = gl.autoClear, b = this.rt.width / TEILE; this.alt = t;
    // One strip per picture: the same work every time, and slow curtains show no seam.
    this.teil = (this.teil + 1) % TEILE; this.rt.scissorTest = !ganz; this.rt.scissor.set(Math.floor(this.teil * b), 0, Math.ceil(b), this.rt.height); gl.autoClear = false; gl.setRenderTarget(this.rt); gl.render(this.szene, this.cam); gl.setRenderTarget(r); gl.autoClear = auto; }
  private teil = 0; dispose() { this.rt.dispose(); }
}
