import * as T from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { G } from './glsl.ts';
const QUER = new T.Vector2(1, 0), HOCH = new T.Vector2(0, 1);
/** Glow around bright things. It keeps its result to itself; the last pass adds it, which saves going over the big picture twice. */
export class Glanz extends UnrealBloomPass {
  constructor() {
    super(new T.Vector2(4, 4), 0.42, 0.72, 0.85);
    // Reject broken samples before the first downsample. A single infinite
    // texel clamped to 65504 would still flood every level of the bloom.
    this.materialHighPassFilter.fragmentShader = `
      uniform sampler2D tDiffuse;
      uniform float luminosityThreshold, smoothWidth;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        if (any(isnan(c)) || any(isinf(c))) c = vec4(0.);
        c = clamp(c, 0., 256.);
        gl_FragColor = c * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, luminance(c.rgb));
      }`;
  }
  get textur() { return this.renderTargetsHorizontal[0].texture; }
  override render(gl: T.WebGLRenderer, _w: T.WebGLRenderTarget, rt: T.WebGLRenderTarget) {
    const s = this as any, q = s._fsQuad, male = (m: T.Material, ziel: T.WebGLRenderTarget) => { q.material = m; gl.setRenderTarget(ziel); q.render(gl); }, auto = gl.autoClear; gl.autoClear = false;
    s.highPassUniforms.tDiffuse.value = rt.texture; s.highPassUniforms.luminosityThreshold.value = this.threshold; male(this.materialHighPassFilter, this.renderTargetBright); let von = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) { const m = this.separableBlurMaterials[i] as T.ShaderMaterial, u = m.uniforms; u.colorTexture.value = von.texture; u.direction.value = QUER; male(m, this.renderTargetsHorizontal[i]); u.colorTexture.value = this.renderTargetsHorizontal[i].texture; u.direction.value = HOCH; male(m, this.renderTargetsVertical[i]); von = this.renderTargetsVertical[i]; }
    const u = this.compositeMaterial.uniforms; u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; male(this.compositeMaterial, this.renderTargetsHorizontal[0]); gl.autoClear = auto;
  }
}
/** The last pass: enlarges the picture to the size of the TV, adds the glow, colours it, and lets the old picture run down or switches the TV off. */
export function letzter(glanz: T.Texture) { const p = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tGlanz: { value: null }, uS: { value: 1 }, uT: G.uT, uSeite: { value: 1.78 }, tAlt: { value: null }, uZer: { value: 9 }, uBunt: { value: 0 }, uAus: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse, tGlanz, tAlt; uniform float uS, uT, uSeite, uZer, uBunt, uAus; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h(vec2(i, 3.7)), h(vec2(i + 1., 3.7)), f); }
      /** How far the old picture has slid at this column: wide slow curtains with thin fast drips between them. */
      float faellt(float x) { float t = uZer * 1.75 - (.55 * n1(x * 4.) + .3 * n1(x * 13. + 5.) + .15 * n1(x * 41. + 9.)); return t <= 0. ? 0. : t * t * 1.5; }
      vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      /** The picture in a sharp enlargement: weights of Catmull and Rom in five reads, kept within the brightness of the neighbours. */
      vec3 bild(vec2 p) { vec2 g = vec2(textureSize(tDiffuse, 0)), s = p * g, m = floor(s - .5) + .5, f = s - m; vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2, a = (m - 1.) / g, b = (m + w2 / w12) / g, c = (m + 2.) / g;
        vec3 M = texture2D(tDiffuse, b).rgb, o = texture2D(tDiffuse, vec2(b.x, a.y)).rgb, l = texture2D(tDiffuse, vec2(a.x, b.y)).rgb, r = texture2D(tDiffuse, vec2(c.x, b.y)).rgb, v = texture2D(tDiffuse, vec2(b.x, c.y)).rgb; float n = w12.x * w12.y, no = w12.x * w0.y, nl = w0.x * w12.y, nr = w3.x * w12.y, nv = w12.x * w3.y;
        return clamp((M * n + o * no + l * nl + r * nr + v * nv) / (n + no + nl + nr + nv), min(M, min(min(o, v), min(l, r))), max(M, max(max(o, v), max(l, r)))); }
      void main() { vec2 q = u; float blende = 1., glut = 0.;
        if (uAus > 0.) { float a = min(1., uAus * 2.2), b = clamp(uAus * 2.2 - .9, 0., 1.), hoch = mix(1., .003, a * a), breit = mix(1., .002, b * b); q = (u - .5) / vec2(breit, hoch) + .5; vec2 e = abs(u - .5) / vec2(max(breit, .006), max(hoch, .005)); blende = step(abs(q.y - .5), .5) * step(abs(q.x - .5), .5); glut = a * a * exp(-dot(e, e) * 1.2) * (1. - smoothstep(.75, 1., uAus)); q = clamp(q, 0., 1.); }
        vec2 d = q - .5; float r = dot(d, d); vec3 c = bild(q); if (r > .06) { c.r += texture2D(tDiffuse, q - d * r * .006).r - texture2D(tDiffuse, q).r; c.b += texture2D(tDiffuse, q + d * r * .006).b - texture2D(tDiffuse, q).b; } c = max(c, 0.);
        if (any(isnan(c)) || any(isinf(c))) {
          c = textureLod(tDiffuse, q + vec2(2., 0.) / vec2(textureSize(tDiffuse, 0)), 0.).rgb;
          if (any(isnan(c)) || any(isinf(c))) c = vec3(0.);
        }
        c = clamp(c, 0., 256.) + texture2D(tGlanz, q).rgb;
        c *= 1.7 * (1. - r * .85); c = aces(c); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.12); c = pow(max(c, 0.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .16);
        if (uBunt > .001) { float w = uBunt * (2.6 + 1.8 * sin(u.y * 5. + uT * 1.3) + 1.2 * sin(u.x * 4. - uT)), cw = cos(w), sw = sin(w); vec3 k = vec3(.57735); c = clamp(mix(c, c * cw + cross(k, c) * sw + k * dot(k, c) * (1. - cw), min(1., uBunt * 3.)), 0., 1.); }
        if (uZer < 1.5) { float f = faellt(u.x), v = u.y + f, naht = v - 1.; if (naht < 0.) { float zieh = min(1., f * 3.), x = u.x + sin(v * 24. + u.x * 31. + uT * 2.) * .0045 * zieh; vec3 a = texture2D(tAlt, vec2(x, 1. - (1. - v) * (1. - .22 * zieh))).rgb; float rand = smoothstep(-.045 - .02 * n1(u.x * 60.), 0., naht) * zieh, neig = (faellt(u.x + .003) - faellt(u.x - .003)) / .006; a = a * (1. - rand * .45) + vec3(1., .97, .9) * pow(max(0., 1. - abs(naht + .017) / .008), 2.) * .55 * zieh * clamp(.6 - neig * .1, 0., 1.); a += a * .25 * zieh * sin(u.x * 190. + n1(u.x * 30.) * 9.) * .5; c = clamp(a, 0., 1.); } else c *= mix(.45, 1., smoothstep(0., .035, naht)); }
        c = c * blende * (1. + glut * 3.) + vec3(.85, .93, 1.) * glut; c += (h(gl_FragCoord.xy + fract(uT) * 917.) - .5) * .018; gl_FragColor = vec4(c * (1. - uS), 1.); }` }); p.uniforms.tGlanz.value = glanz; return p; }
/** Widths the world is computed in, as shares of 1280. The last pass makes it as sharp as the TV, up to 1920. */
const STUFEN = [0.5, 0.6, 0.72, 0.86, 1, 1.2, 1.5], NORMAL = 4;
/**
 * Finds the width the computer manages. It starts at 1280 and goes down when frames come too late. It goes above that only when the graphics chip itself reports that it has time to spare:
 * the clock alone cannot tell, because the screen never asks for more than its own rate. A change costs a moment, so it is rare, and a step that failed is not tried again soon.
 */
export class Guete {
  i = NORMAL; private zeit: number[] = []; private gut = 0; private sperre = 0; private fragen: WebGLQuery[] = []; private chip: number[] = []; private ext: any; private c: WebGL2RenderingContext; private n = 0; private offen = false;
  constructor(gl: T.WebGLRenderer) { this.c = gl.getContext() as WebGL2RenderingContext; this.ext = this.c.getExtension('EXT_disjoint_timer_query_webgl2'); }
  get q() { return STUFEN[this.i]; }
  /** Around the drawing of one picture, every now and then. */
  vor() { if (!this.ext || ++this.n % 20 || this.fragen.length > 2) return; const f = this.c.createQuery(); if (!f) return; this.c.beginQuery(this.ext.TIME_ELAPSED_EXT, f); this.fragen.push(f); this.offen = true; }
  nach() { if (this.offen) { this.c.endQuery(this.ext.TIME_ELAPSED_EXT); this.offen = false; } const f = this.fragen[0]; if (!f || (this.fragen.length === 1 && this.n % 20 === 0) || !this.c.getQueryParameter(f, this.c.QUERY_RESULT_AVAILABLE)) return; if (!this.c.getParameter(this.ext.GPU_DISJOINT_EXT)) { this.chip.push(this.c.getQueryParameter(f, this.c.QUERY_RESULT) / 1e6); if (this.chip.length > 9) this.chip.shift(); } this.c.deleteQuery(f); this.fragen.shift(); }
  /** Milliseconds since the last picture. Returns true when the width has changed. */
  miss(ms: number) {
    if (this.sperre > 0) this.sperre -= ms; this.zeit.push(ms); if (this.zeit.length < 60) return false; const z = this.zeit.sort((a, b) => a - b)[30], alt = this.i; this.zeit = [];
    if (z > 23 && this.i > 0) { this.i = Math.max(0, this.i - (z > 45 ? 2 : 1)); this.gut = 0; this.sperre = 60000; }
    else if (z < 18.5 && this.i < STUFEN.length - 1 && this.sperre <= 0) { const chip = this.chip.length > 5 ? [...this.chip].sort((a, b) => a - b)[this.chip.length >> 1] : 99, mehr = (STUFEN[this.i + 1] / STUFEN[this.i]) ** 2; if (this.i < NORMAL ? chip === 99 || chip * mehr < 11 : chip * mehr < 6) this.gut++; else this.gut = 0; if (this.gut > (this.i < NORMAL ? 8 : 4)) { this.i++; this.gut = 0; } } else this.gut = 0;
    if (alt !== this.i) this.chip = []; return alt !== this.i;
  }
}
