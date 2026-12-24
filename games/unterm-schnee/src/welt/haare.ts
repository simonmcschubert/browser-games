import * as T from 'three';
import { NUR_SCHATTEN } from './auslese.ts';
import { G, GLSL, GLSLV } from './glsl.ts';
import type { Halm } from './fellland.ts';
import type { Person } from './welt.ts';
/** Levels of detail. The fourth holds near hairs that may hide the group: only they fade, so that the graphics card can skip everything hidden behind the others. The last one is the back half of the first, with fewer joints. */
const B = 256, LAGEN = [{ bis: 48, n: 48, max: 2600, def: { NAH: 1 } }, { bis: 125, n: 12, max: 8000, def: { FERN: 1 } }, { bis: 1e9, n: 6, max: 18000, def: { FERN: 1, FEIN: 1 } }, { bis: 0, n: 48, max: 500, def: { NAH: 1, WEG: 1 } }, { bis: 0, n: 22, max: 2600, def: { NAH: 1 } }] as { bis: number; n: number; max: number; def: Record<string, number> }[], NAH = 36, GANZ_NAH = 17;
/** Uniforms of the coat. uWoge: middle, radius and strength of the shiver that raises every hair. */
export const F = { uHaA: { value: null as T.Texture | null }, uHaB: { value: null as T.Texture | null }, uLand: { value: null as T.Texture | null }, uWoge: { value: new T.Vector4(0, 0, -99, 0) }, uBoe: { value: 1 }, uSchneeda: { value: 1 }, uPuls: { value: 0 }, uDicht: { value: 1 }, uSekF: { value: Array.from({ length: 8 }, () => new T.Color()) }, uSekN: { value: 0 } };
/** One hair as a curve: the same formula as `halmPunkt` in fellland.ts, plus breath, wind, shiver and whoever pushes it aside. */
export const HAAR = /* glsl */ `
uniform highp sampler2D uHaA, uHaB; uniform sampler2D uLand; uniform vec4 uWoge; uniform float uBoe, uSchneeda, uPuls, uSekN, uDicht; uniform vec3 uSekF[8];
struct Haar { vec3 w; float l; vec2 n; float r, art, zu; };
Haar haar(float i) { ivec2 q = ivec2(int(mod(i + .5, ${B}.)), int((i + .5) / ${B}.)); vec4 a = texelFetch(uHaA, q, 0), b = texelFetch(uHaB, q, 0); float art = floor(b.w); return Haar(a.xyz, a.w, b.xy, b.z, art, fract(b.w)); }
float atemF(vec2 p) { return uZug * (.62 + .34 * sin(p.x * .021 + 1.) * cos(p.y * .017)); }
float hinter(vec2 p) { return uWoge.z - length(p - uWoge.xy); }
float erreicht(vec2 p) { return smoothstep(0., 40., hinter(p)); }
/** When the wave, which starts slowly and gets faster and faster, reaches a distance, in seconds. The story in fellwald.ts sets the radius. */
float wann(float d) { return (sqrt(25. + 6.4 * max(d, 0.)) - 5.) / 3.2; }
/** Broad bands of light that wander outwards with the breath. */
float band(vec2 p, float zu) { float l = length(p - uWoge.xy); return (.07 + .5 * exp(-l * .014) + 1.25 * pow(.5 + .5 * sin(l * .044 - uT * .62 + ns(p * .014) * 6.), 3.)) * (.25 + 1.1 * zu * zu); }
/** x: how far the shiver has raised this place, y: the bright front of the wave. */
vec2 woge(vec2 p) { float k = hinter(p); return vec2(smoothstep(-1., 13., k) * mix(1., .42, smoothstep(70., 330., k)) * uWoge.w, exp(-quadrat((k - 7.) / (9. + max(uWoge.z, 0.) * .10))) * step(0., uWoge.z)); }
vec3 richt(vec2 q) { float t = length(q); return t < 1e-4 ? vec3(0., 1., 0.) : vec3(q.x / t * sin(t), cos(t), q.y / t * sin(t)); }
struct Lage { vec2 ruh, wind, stoss; float art; };
Lage lage(Haar h, vec2 stoss) { vec2 g = woge(h.w.xz); float b1 = ns(h.w.xz * .017 - uWind * uT * .16), b2 = ns(h.w.xz * .055 - uWind * uT * .42 + 7.), boe = smoothstep(.35, .95, b1) * .55 + b2 * .20, starr = h.art == 3. ? .35 : 1.;
  vec2 w = uWind * boe * uBoe * .62 * (1. - g.x * .8) + vec2(uWind.y, -uWind.x) * ((uZug - .5) * .16 + sin(uT * (.7 + h.zu * .5) + h.zu * 40.) * .035 * uBoe) + vec2(sin(uT * 23. + h.zu * 60.), cos(uT * 21. + h.zu * 90.)) * g.y * .075;
  return Lage(h.n * (h.art >= 4. ? 1. : 1. - g.x * .93), w * starr, stoss, h.art); }
vec2 bieg(Lage a, float s) { return a.ruh * (a.art >= 4. ? 1. + .35 * s : .12 + .88 * s * (.45 + .55 * s)) + a.wind * s * (a.art >= 4. ? .3 : 1.) + a.stoss * smoothstep(-.02, .20, s) * mix(1., .25, s); }
vec3 punkt(Haar h, Lage a, float s) { return h.w + vec3(0., atemF(h.w.xz), 0.) + h.l * s * (richt(bieg(a, s * .1127)) * 5. + richt(bieg(a, s * .5)) * 8. + richt(bieg(a, s * .8873)) * 5.) / 18.; }
/** The light that travels through all hairs, near the middle in the colours of everybody who stands there. */
vec3 innen(vec2 p) { vec3 c = vec3(1., .60, .26); if (uSekN > .5) { vec2 d = p - uWoge.xy; float a = winkel(d.x, d.y), l = length(d); vec3 s = vec3(0.); float g = 0.; for (int i = 0; i < 8; i++) { if (float(i) >= uSekN) break; float w = pow(.5 + .5 * cos(a - (float(i) + .5) / uSekN * 6.2832 - l * .012), 3. * uSekN); s += uSekF[i] * w; g += w; } c = mix(c, s / max(g, .001), .86 * exp(-pow(l / 110., 2.))); } return c; }
`;
const VERT = /* glsl */ `attribute float idx; varying vec3 vW, vT; varying vec4 vD, vH, vL; varying vec3 vI; uniform float uPx; ${GLSLV} ${HAAR}
#ifdef NAH
attribute vec4 dyn, dyf;
#endif
void main() {
#ifndef NAH
  vec4 dyn = vec4(0., 0., 1., 0.), dyf = vec4(0.);
#endif
  Haar h = haar(idx); Lage a = lage(h, dyn.xy); float s = position.y, u = position.x; vec3 q = punkt(h, a, s), t = richt(bieg(a, s)); vec2 g = woge(h.w.xz);
#ifdef SCHATTEN
  vec3 V = uMond;
#else
  vec3 V = richtung(cameraPosition - q);
#endif
  vec3 S = richtung(cross(t, V)); float e = distance(cameraPosition, q), r = h.r * mix(.72, 1., smoothstep(0., .10, s)) * pow(max(1. - s, 0.), .62);
  // Snow lies on the upper side wherever the hair leans. It is thrown off when the hair is touched or shivers.
  float sn = 0.; vec3 auf = vec3(0.);
  if (h.art < 3.5) { float da = uSchneeda * dyn.z * (1. - smoothstep(0., 6., hinter(h.w.xz)) * step(0., uWoge.z)); auf = normalize(vec3(0., 1., 0.) - t * t.y + 1e-4); sn = da * smoothstep(.22, .55, s) * (1. - smoothstep(.93, 1., s)) * smoothstep(.10, .55, 1. - t.y * t.y) * smoothstep(.34, .62, ns(vec2(s * h.l * .42, h.zu * 91.))) * (.30 + h.r * 1.1); }
  q += auf * sn * .55; r += sn * .62;
#ifndef SCHATTEN
#ifdef FERN
  r *= 1. / sqrt(uDicht);
#endif
  float mind = .62 * e / uPx; vH = vec4(q.y - h.w.y, min(1., r / max(mind, .00001)) * smoothstep(1.4, 3.6, e), sn / max(r, .001), e); r = max(r, mind);
#endif
  q += S * u * r; vW = q; vT = t; vD = vec4(u, s, h.zu, h.art);
  vI = innen(h.w.xz) * (uGlut * erreicht(h.w.xz) * band(h.w.xz, fract(h.zu * 7.7)) * (4.6 * exp(-s * 2.8) + .50 + 3.0 * smoothstep(.70, 1., s)) + g.y * uPuls * 3.2 * (1. - s * .55));
  vL = vec4(dyf.rgb, dyn.w); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`;
const FRAG = /* glsl */ `varying vec3 vW, vT; varying vec4 vD, vH, vL; varying vec3 vI; uniform sampler2D uHaar, uHaarN; ${GLSL}
vec2 straehne(vec3 T, vec3 n, vec3 L, vec3 V, float r) { vec3 H = richtung(L + V), T1 = normalize(T + n * (.07 + r)), T2 = normalize(T - n * (.11 - r)), a = normalize(H - T * dot(H, T) + 1e-4); float az = max(dot(n, a), 0.), x = dot(T1, H), y = dot(T2, H); return vec2(pow(az, 26.) * pow(max(1. - x * x, 0.), 46.), pow(az, 7.) * pow(max(1. - y * y, 0.), 15.)); }
void main() { float u = clamp(vD.x, -1., 1.), s = vD.y, zu = vD.z, art = floor(vD.w + .5), e = vH.w, sicht = clamp(vH.y, 0., 1.);
#ifdef WEG
  if (uFrei.w > 0.) { vec3 a = uFrei.xyz - cameraPosition, b = vW - cameraPosition; float l = max(length(a), .001), t = dot(b, a) / l; if (t < l - .6) { float r = mix(.9, uFrei.w, clamp(t / l, 0., 1.)); sicht *= smoothstep(r * .45, r * 1.25, length(b - a * (t / l))); } }
#endif
  vec3 T = richtung(vT), V = richtung(cameraPosition - vW), S = richtung(cross(T, V)), N = cross(S, T), n = richtung(S * u + N * sqrt(max(0., 1. - u * u)));
  vec2 uv = vec2(asin(u) * .16 + zu * 7.3, s * 5.6 + zu * 3.); float h = texture2D(uHaar, uv).g; vec3 hn = texture2D(uHaarN, uv).xyz * 2. - 1.; n = normalize(n + (S * hn.x + T * hn.y) * .55 * exp(-e * .05));
  #ifdef WEG
  if (sicht < .015) discard;
  #endif
  vec3 wz = vec3(.215, .180, .150), mi = vec3(.120, .066, .034), sp = vec3(.055, .032, .020); if (art == 1.) { wz = vec3(.30, .285, .27); mi = vec3(.225, .230, .250); sp = vec3(.33, .33, .345); } if (art == 2.) { wz = vec3(.38, .32, .245); mi = vec3(.47, .375, .250); sp = vec3(.56, .485, .37); } if (art == 3.) { wz = vec3(.25, .20, .16); mi = vec3(.16, .092, .050); sp = vec3(.42, .36, .28); } if (art >= 4.) { wz = vec3(.24, .16, .11); mi = vec3(.40, .27, .17); sp = vec3(.62, .50, .36); } if (art == 5.) { wz = vec3(.25, .20, .16); mi = vec3(.16, .092, .050); sp = vec3(.42, .36, .28); }
  vec3 f = mix(mix(wz, mi, smoothstep(.02, .30, s)), sp, smoothstep(.45, .95, s)) * (.42 + 1.05 * h) * (.75 + .5 * fract(zu * 17.3));
  float hoch = vH.x, licht = mix(.16, 1., smoothstep(2., 27., hoch)) , fuss = .45 + .55 * smoothstep(0., 1.1, hoch), kante = 1. - sqrt(max(0., 1. - u * u));
  // Moon: two shifted highlights and light that shines through the edges of the hair.
  float tupf = hoch > 30. ? 0. : smoothstep(.38, .72, fbm(vec2(dot(vW, vec3(.9, .2, .1)), vW.y * .35 + zu * 5.) * .55 + uT * .02)); float mond = mix(tupf * .55, 1., smoothstep(9., 30., hoch)) * uHell; vec2 sm = straehne(T, n, uMond, V, h * .12 - .06); float durch = pow(max(dot(-V, uMond), 0.), 5.);
  vec3 M = vec3(.52, .66, .92) * .40 * mond, c = f * (himmelWeich(normalize(vec3(n.x, n.y * .5 + .35, n.z))) * 2.6 * licht + vec3(.050, .026, .012) * exp(-max(hoch, 0.) * .20)) * fuss;
  c += M * (f * max(0., dot(n, uMond) * .75 + .25) + sm.x * .30 + sm.y * f * 1.9 + (f * 1.6 + .05) * durch * (.25 + 1.5 * kante)); c += himmelWeich(reflect(-V, n)) * pow(kante, 1.6) * .75 * licht * (.4 + h);
  float schnee = smoothstep(.05, .30, vH.z) * smoothstep(-.10, .22, n.y + (h - .5) * .7);
  vec3 weiss = vec3(.74, .82, .94), cs = weiss * (himmelWeich(vec3(n.x * .4, .7, n.z * .4)) * 3.2 * licht + M * (max(0., dot(n, uMond) * .7 + .3) + durch * .8)); vec3 la = vec3(0.), lg = vec3(0.);
#ifndef FERN
  for (int i = 0; i < uLN; i++) { if (uL[i].w <= 0.) continue; vec3 v = uL[i].xyz - vW; float d2 = dot(v, v); if (d2 > 520.) continue; float d = sqrt(max(d2, 1e-8)); vec3 L = v / d; float a = uL[i].w / (1. + d2 * .22) * (1. - smoothstep(14., 22.8, d)); vec2 g = straehne(T, n, L, V, h * .12 - .06); float nl = dot(n, L); la += uLC[i] * a * max(0., nl * .70 + .30); lg += uLC[i] * a * (g.x * .9 + (g.y * 2.4 + pow(max(dot(-V, L), 0.), 3.) * (.3 + kante)) * f); }
  c += f * la * 1.25 * fuss + lg; cs += weiss * la;
#endif
  c = mix(c, cs, schnee);
#ifndef FERN
  // Frost crystals grow on the lower part. They lie dark until a lantern passes.
  if (e < 30.) { vec2 q = vec2(asin(u) * 1.15 + zu * 57., vH.x * 4.2), i = floor(q); vec3 z = hsh3(vec3(i, zu * 91.)); vec2 d = fract(q) - .5 - (z.xy - .5) * .45; float w = winkel(d.y, d.x) + z.x * 6.3, l = length(d), arm = pow(abs(cos(w * 3.)), 9.), k = (1. - smoothstep(.02, .40 * (.30 + .70 * arm), l)) * step(.52, z.z) * smoothstep(.42, .62, ns(vec2(zu * 40., vH.x * .5))) * (1. - smoothstep(5., 13., vH.x)) * (1. - smoothstep(9., 30., e)); float blitz = pow(.5 + .5 * sin(dot(V, z * 80.) + z.x * 40. + uT * .4), 14.); c += k * (himmelWeich(n) * 1.6 + la * (1.1 + 7. * blitz) + vL.rgb * (.10 + .9 * blitz)); }
#endif
  // Hairs lead light like glass fibre: from every lantern that touches them, and all together at the end.
  float mitte = .30 + .70 * pow(max(1. - abs(u), 0.), .8), faser = .20 + 1.9 * h * h * h, lauf = exp(-quadrat((s - vL.w) * 7.)) * .55 + (1. - smoothstep(vL.w - .30, vL.w + .04, s)) * (.05 + .13 * pow(.5 + .5 * sin(s * 22. - uT * 2.6 + zu * 20.), 4.)); c += (vL.rgb * (.35 + f * 2.2) * lauf + vI * (.55 + f * 1.4)) * mitte * faser * (1. - schnee * .6);
  // MSAA pixel centres can lie outside these subpixel ribbons.
  gl_FragColor = vec4(max(nebel(c, vW, cameraPosition), 0.),
#ifdef WEG
 sicht
#else
 max(sicht, step(.5, sicht))
#endif
 ); }`;
/** All stems. Near ones know who pushes them aside; the farther away, the fewer joints they have. */
export class Haare {
  o = new T.Group(); l: Halm[]; private lagen: { m: T.Mesh; g: T.InstancedBufferGeometry; /** The same hairs for the shadow. */ s?: T.InstancedBufferGeometry; idx: T.InstancedBufferAttribute; dyn?: T.InstancedBufferAttribute; dyf?: T.InstancedBufferAttribute; n: number }[] = []; private stoss: Float32Array; private v: Float32Array; private farbe: Float32Array; private zeit = 9; private nah: number[] = []; private war: Uint8Array;
  onStreif: (x: number, z: number, tempo: number) => void = () => {}; onSchnee: (h: Halm) => void = () => {};
  constructor(l: Halm[], tex: Record<string, T.Texture>, px: { value: number }, leicht: boolean) {
    this.l = l; const n = l.length, H = Math.ceil(n / B), a = new Float32Array(B * H * 4), b = new Float32Array(B * H * 4); l.forEach((h, i) => { a.set([h.x, h.y, h.z, h.l], i * 4); b.set([h.nx, h.nz, h.r, h.art + Math.min(0.999, h.zu)], i * 4); });
    const t = (d: Float32Array) => { const x = new T.DataTexture(d as any, B, H, T.RGBAFormat, T.FloatType); x.minFilter = x.magFilter = T.NearestFilter; x.needsUpdate = true; return x; }; F.uHaA.value = t(a); F.uHaB.value = t(b); this.texA = F.uHaA.value; this.texB = F.uHaB.value;
    this.stoss = new Float32Array(n * 4); this.farbe = new Float32Array(n * 4); this.v = new Float32Array(n * 2); this.war = new Uint8Array(n); for (let i = 0; i < n; i++) { this.stoss[i * 4 + 2] = 1; this.stoss[i * 4 + 3] = 2; }
    const uni = { ...G, ...F, uPx: px, uHaar: { value: tex['2-haar'] }, uHaarN: { value: tex['2-haar-normal'] } };
    const streifen = (n: number) => { const g = new T.InstancedBufferGeometry(), p: number[] = [], ix: number[] = []; for (let j = 0; j <= n; j++) { const s = (j / n) ** 0.9; p.push(-1, s, 0, 1, s, 0); if (j < n) { const w = j * 2; ix.push(w, w + 1, w + 2, w + 1, w + 3, w + 2); } } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = 0; return g; }, tiefe = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: uni, defines: { NAH: 1, SCHATTEN: 1 }, vertexShader: VERT, fragmentShader: '#include <packing>\nvoid main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }' });
    LAGEN.forEach((q, k) => { const g = streifen(q.n), idx = new T.InstancedBufferAttribute(new Float32Array(q.max), 1); idx.setUsage(T.DynamicDrawUsage); g.setAttribute('idx', idx); const lage: any = { g, idx, n: 0 }, nah = !!q.def.NAH;
      if (nah) for (const w of ['dyn', 'dyf']) { lage[w] = new T.InstancedBufferAttribute(new Float32Array(q.max * 4), 4); lage[w].setUsage(T.DynamicDrawUsage); g.setAttribute(w, lage[w]); }
      const m = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, alphaToCoverage: !leicht && !!q.def.FEIN, transparent: !!q.def.WEG, uniforms: uni, defines: q.def, vertexShader: VERT, fragmentShader: FRAG })); m.frustumCulled = false; if (q.def.WEG) m.renderOrder = 1; if (nah) { const h = (lage.s = streifen(14)); for (const w of ['idx', 'dyn', 'dyf']) h.setAttribute(w, g.attributes[w]); const c = new T.Mesh(h, tiefe); c.castShadow = true; c.customDepthMaterial = tiefe; c.frustumCulled = false; c.layers.set(NUR_SCHATTEN); this.o.add(c); } lage.m = m; this.o.add(m); this.lagen.push(lage); });
    this.baueSpitzen(px, leicht);
  }
  private texA: T.Texture; private texB: T.Texture;
  start() { F.uHaA.value = this.texA; F.uHaB.value = this.texB; this.zeit = 9; }
  /** Glowing tips, and the snow that flies up from every crown. */
  private baueSpitzen(px: { value: number }, leicht: boolean) {
    const n = this.l.length, mk = (z: number[], vs: string, fs: string) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(z.length * 3), 3)); g.setAttribute('idx', new T.BufferAttribute(new Float32Array(z), 1)); const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...G, ...F, uPx: px }, vertexShader: `attribute float idx; uniform float uPx; varying vec4 vC; ${GLSLV} ${HAAR} void main() { ${vs} }`, fragmentShader: fs })); m.frustumCulled = false; m.renderOrder = 6; this.o.add(m); return m; };
    this.spitzen = mk([...Array(n).keys()].filter((i) => this.l[i].art < 4), `vec4 p = vec4(2., 2., 2., 1.); gl_PointSize = 0.; if (uGlut > .001 && fract(idx * .7548) <= uDicht) { Haar h = haar(idx); Lage a = lage(h, vec2(0.)); vec2 g = woge(h.w.xz); vec3 q = punkt(h, a, .985); vec4 v = viewMatrix * vec4(q, 1.); float e = -v.z, r = .26 + h.r * .5, s = r * uPx / max(e, 1.), fl = .55 + .45 * sin(uT * (.9 + h.zu * 1.7) + h.zu * 60.); vC = vec4(mix(innen(h.w.xz), vec3(1., .86, .62), .35) * uGlut * erreicht(h.w.xz) * (.20 + .80 * band(h.w.xz, h.zu)) * fl * 4.2 * min(1., s * s / 3.) * exp(-e * .0016), 1.); p = projectionMatrix * v; gl_PointSize = clamp(s * 2.6, 1.8, 60.); } gl_Position = p;`, 'varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2., f = max(0., 1. - r); gl_FragColor = vec4(vC.rgb * (exp(-r * r * 26.) * 2.2 + f * f * .35), 1.); }');
    const z: number[] = []; for (let i = 0; i < n; i++) if (Math.hypot(this.l[i].x, this.l[i].z) < 235) for (let k = 0; k < (leicht ? 1 : 5); k++) z.push(i + k * 0.13);
    this.pulver = mk(z, `vec4 p = vec4(2., 2., 2., 1.); gl_PointSize = 0.; float i = floor(idx), k = idx - i; if (uWoge.z > 0. && fract(i * .7548) <= uDicht) { Haar h = haar(i); float t = wann(uWoge.z) - wann(length(h.w.xz - uWoge.xy)) - k * .5; if (t > 0. && t < 24.) { vec3 z = hsh3(vec3(i, k * 77., 3.)); Lage a = lage(h, vec2(0.)); vec3 q = punkt(h, a, .45 + .5 * z.x); float st = 1. - exp(-t * .9); q += vec3((z.y - .5) * 9., 4. + z.x * 17., (z.z - .5) * 9.) * st; q.xz += uWind * t * .9 + vec2(sin(t * .9 + z.x * 20.), cos(t * .8 + z.y * 20.)) * st * 1.4; q.y -= t * t * .030; vec4 v = viewMatrix * vec4(q, 1.); float e = -v.z, r = .06 + z.z * .13, s = r * uPx / max(e, 1.); vec3 c = vec3(.30, .40, .60) * .42 * (.45 + .8 * pow(max(dot(normalize(q - cameraPosition), uMond), 0.), 4.)) + innen(h.w.xz) * (uGlut * .10 + exp(-t * .8) * uPuls * .6); vC = vec4(c * smoothstep(0., .15, t) * (1. - smoothstep(9., 24., t)) * min(1., s * s / 3.) * exp(-e * .003) * smoothstep(1., 5., e), 1.); p = projectionMatrix * v; gl_PointSize = clamp(s * 2., 1.6, 22.); } } gl_Position = p;`, 'varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC.rgb * (1. - smoothstep(.1, 1., r)), 1.); }');
  }
  spitzen!: T.Points; pulver!: T.Points;
  private nahBis = LAGEN[0].bis;
  /** For slow computers: 1 draws everything, 0 the fewest hairs. Distant ones thin out and get a little thicker, near ones stay. */
  fein(g: number) { F.uDicht.value = 0.45 + 0.55 * g; this.nahBis = 32 + 16 * g; this.zeit = 9; }
  /** Chooses which hairs are drawn how finely, the nearest first. */
  private sortiere(c: T.Vector3, blick: T.Vector3, m: { x: number; z: number }) {
    const f = Math.hypot(blick.x, blick.z) || 1, fx = blick.x / f, fz = blick.z / f, weit = Math.abs(blick.y) > 0.55, K = 40, lx = m.x - c.x, lz = m.z - c.z, ll = lx * lx + lz * lz || 1, dicht = F.uDicht.value, faecher: number[][][] = LAGEN.map(() => Array.from({ length: K }, () => [])); this.nah.length = 0;
    for (let i = 0; i < this.l.length; i++) { const h = this.l[i], dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz), e = Math.hypot(h.x - m.x, h.z - m.z); if (e < NAH) this.nah.push(i); if (d > 34 && !weit && dx * fx + dz * fz < d * 0.5) continue; let k = d < this.nahBis ? 0 : d < LAGEN[1].bis ? 1 : 2; if (k && (i * 0.7548) % 1 > dicht) continue; let von = k === 2 ? LAGEN[1].bis : k ? this.nahBis : 0, bis = k === 2 ? 800 : k ? LAGEN[1].bis : this.nahBis; if (!k) { const t = Math.max(0, Math.min(1, (dx * lx + dz * lz) / ll)); if (d < 9 || (t < 0.95 && Math.hypot(dx - lx * t, dz - lz * t) < 8)) k = 3; else if (d > GANZ_NAH) { k = 4; von = GANZ_NAH; } else bis = GANZ_NAH; } faecher[k][Math.min(K - 1, Math.floor(((d - von) / (bis - von)) * K))].push(i); }
    faecher.forEach((q, k) => { const g = this.lagen[k], a = g.idx.array as Float32Array; let n = 0; if (LAGEN[k].def.WEG) { q.reverse(); q.forEach((b) => b.sort((i, j) => Math.hypot(this.l[j].x - c.x, this.l[j].z - c.z) - Math.hypot(this.l[i].x - c.x, this.l[i].z - c.z))); } for (const b of q) for (const i of b) if (n < LAGEN[k].max) a[n++] = i; g.n = n; g.g.instanceCount = n; if (g.s) g.s.instanceCount = n; g.idx.clearUpdateRanges(); g.idx.addUpdateRange(0, n); g.idx.needsUpdate = true; });
  }
  schritt(dt: number, leute: Person[], cam: T.PerspectiveCamera, mitte: T.Vector3, vor: { x: number; z: number }, frei: number) {
    const c = cam.position; if ((this.zeit += dt) > 0.16) { this.zeit = 0; this.sortiere(c, cam.getWorldDirection(new T.Vector3()), mitte); }
    // Whoever walks here, the line between camera and group, and a little of the way ahead push the hairs aside.
    const ax = c.x, az = c.z, bx = mitte.x + vor.x * 7, bz = mitte.z + vor.z * 7, lx = bx - ax, lz = bz - az, ll = lx * lx + lz * lz || 1, S = this.stoss, C = this.farbe, st = 3.7;
    for (const i of this.nah) {
      const h = this.l[i], j = i * 4; let x = 0, z = 0, bei: Person | null = null, bd = 9;
      for (const p of leute) { const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz); if (p.da && d < bd) { bd = d; bei = p; } if (d < 3.1) { const k = (1.35 * (1 - d / 3.1) ** 0.6) / Math.max(d, 0.05); x += dx * k; z += dz * k; } }
      if (frei > 0) { const t = Math.max(0, Math.min(1, ((h.x - ax) * lx + (h.z - az) * lz) / ll)); let dx = h.x - ax - lx * t, dz = h.z - az - lz * t, d = Math.hypot(dx, dz); const R = (2.6 + 1.6 * (1 - Math.abs(t - 0.45) * 1.4)) * frei; if (d < 0.05) { dx = h.zu - 0.5; dz = 0.3; d = 0.6; } if (d < R) { const k = (1.4 * (1 - d / R) ** 0.55) / d; x += dx * k; z += dz * k; } }
      const m = Math.hypot(x, z); if (m > 1.42) { x *= 1.42 / m; z *= 1.42 / m; } if (h.art >= 3) x = z = 0;
      const vx = (this.v[i * 2] += ((x - S[j]) * st * st - this.v[i * 2] * st * 1.05) * dt), vz = (this.v[i * 2 + 1] += ((z - S[j + 1]) * st * st - this.v[i * 2 + 1] * st * 1.05) * dt); S[j] += vx * dt; S[j + 1] += vz * dt;
      if (m > 0.5 && !this.war[i]) { this.war[i] = 1; if (h.art < 3 && bd < 4) this.onStreif(h.x, h.z, Math.hypot(vx, vz)); if (S[j + 2] > 0.6 && bd < 7) this.onSchnee(h); } else if (m < 0.1 && this.war[i]) this.war[i] = 0; S[j + 2] += ((this.war[i] ? 0 : 1) - S[j + 2]) * Math.min(1, dt * (this.war[i] ? 1.6 : 0.03));
      const an = bei && bd < 3.3 && bei.w.hell > 0.3; let k = C[j + 3]; if (an) { if (k < 0.08) S[j + 3] = -0.08; k = Math.min(1, k + dt * 2.2); const f = bei!.farbe, g = Math.min(1, dt * 3); if (k < 0.2) { C[j] = f.r; C[j + 1] = f.g; C[j + 2] = f.b; } else { C[j] += (f.r - C[j]) * g; C[j + 1] += (f.g - C[j + 1]) * g; C[j + 2] += (f.b - C[j + 2]) * g; } } else k *= Math.exp(-dt * 0.42); C[j + 3] = k; if (S[j + 3] < 2) S[j + 3] += dt * (0.20 + 0.10 * h.zu);
    }
    for (const g of [this.lagen[0], this.lagen[3], this.lagen[4]]) { const a = g.idx.array as Float32Array, d = g.dyn!.array as Float32Array, f = g.dyf!.array as Float32Array; for (let n = 0; n < g.n; n++) { const i = a[n] * 4, k = C[i + 3]; d[n * 4] = S[i]; d[n * 4 + 1] = S[i + 1]; d[n * 4 + 2] = S[i + 2]; d[n * 4 + 3] = S[i + 3]; f[n * 4] = C[i] * k; f[n * 4 + 1] = C[i + 1] * k; f[n * 4 + 2] = C[i + 2] * k; } for (const q of [g.dyn!, g.dyf!]) { q.clearUpdateRanges(); q.addUpdateRange(0, g.n * 4); q.needsUpdate = true; } }
  }
  /** Lights a hair from outside, for example where a seed of light lands. */
  leuchte(i: number, c: T.Color, k = 1) { const j = i * 4; this.farbe[j] = c.r; this.farbe[j + 1] = c.g; this.farbe[j + 2] = c.b; this.farbe[j + 3] = k; this.stoss[j + 3] = -0.05; }
  /** The snow falls off. */
  schuettle(i: number) { this.stoss[i * 4 + 2] = 0; }
  naechste(x: number, z: number, r: number) { const l: number[] = []; this.l.forEach((h, i) => { if (Math.hypot(h.x - x, h.z - z) < r) l.push(i); }); return l; }
}
