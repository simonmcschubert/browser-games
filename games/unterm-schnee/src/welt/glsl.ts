import * as T from 'three';
import { SEE, FELL } from '../regeln.ts';
/** Uniforms shared by everything in the world, so that light, breath and mist are the same everywhere. */
export const LAMPEN = 14;
export const G = {
  uT: { value: 0 }, uZug: { value: 0 }, uL: { value: Array.from({ length: LAMPEN }, () => new T.Vector4(0, -99, 0, 0)) }, uLC: { value: Array.from({ length: LAMPEN }, () => new T.Color()) }, uKap: { value: Array.from({ length: LAMPEN }, () => new T.Vector4(0, -99, 0, 0)) },
  uKarte: { value: null as T.Texture | null }, uSpur: { value: null as T.Texture | null }, uAurora: { value: null as T.Texture | null }, uMilch: { value: null as T.Texture | null }, uHoehe: { value: null as T.Texture | null }, uSchneeN: { value: null as T.Texture | null }, uSchneeH: { value: null as T.Texture | null },
  uMond: { value: new T.Vector3(-0.42, 0.36, -0.83).normalize() }, uAurK: { value: 1 }, uHell: { value: 1 }, uWarm: { value: 0 }, uFell: { value: new T.Vector4(FELL.x, FELL.z, FELL.r, 0) }, uSee: { value: new T.Vector3(SEE.x, SEE.z, SEE.r) }, uWind: { value: new T.Vector2(0.86, 0.5) }, uFrei: { value: new T.Vector4(0, 0, 0, 0) },
  uOrt: { value: 0 }, uGlut: { value: 0 }, uSchlag: { value: 0 }, uDreh: { value: new T.Matrix3() }, uPano: { value: null as T.Texture | null },
  uOhr: { value: new T.Vector4(0, 0, 1, 0) },
  uAkt: { value: 0 }, uMorgen: { value: 0 }, uOsten: { value: new T.Vector2(0, -1) }, uDunst: { value: new T.Vector3(0.0009, 0, 0.1) }, uDaemm: { value: null as T.Texture | null },
};
export const KARTE_M = 240, SPUR_M = 216, HOEHE_M = 1400;
export const GLSL = /* glsl */ `
uniform mat3 uDreh; uniform sampler2D uPano; uniform float uGlut, uSchlag, uOrt, uT, uZug, uAurK, uHell, uWarm; uniform vec4 uFrei, uL[${LAMPEN}], uKap[${LAMPEN}], uFell; uniform vec3 uLC[${LAMPEN}], uMond, uSee; uniform vec2 uWind; uniform sampler2D uKarte, uSpur, uAurora, uMilch, uSchneeN, uSchneeH;
uniform float uAkt, uMorgen; uniform vec2 uOsten; uniform vec3 uDunst; uniform sampler2D uDaemm;
// Signed distances have no domain restriction when multiplied directly.
float quadrat(float x) { return x * x; }
vec3 richtung(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-16)); }
float winkel(float y, float x) { return x == 0. && y == 0. ? 0. : atan(y, x); }
float hsh(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hsh3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * ns(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }
float gauss(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }
float hebt(vec2 p) { return 1.5 * gauss(p, vec2(-20., -30.), vec2(60., 70.)) + 1.1 * gauss(p, vec2(70., 40.), vec2(60.)) + .25; }
float atem(vec2 p) { return uZug * hebt(p); }
vec2 rund(vec3 d) { return vec2(winkel(d.z, d.x) * .15915494 + .5, acos(clamp(d.y, -1., 1.)) * .31830989); }
/** Panorama lookup without the thin line where the angle jumps from one end to the other. */
vec4 ohneNaht(sampler2D t, vec2 u) { vec2 a = dFdx(u), b = dFdy(u); a.x -= floor(a.x + .5); b.x -= floor(b.x + .5); return textureGrad(t, u, a, b); }
/** Place 2, the forest: moonlight in mist, warm ground. uGlut is the light inside the stems, uSchlag clears the air. */
vec3 himmelWeich2(vec3 d) { float h = max(d.y, 0.), m = max(dot(richtung(vec3(d.x, d.y * .5, d.z)), normalize(vec3(uMond.x, uMond.y * .5, uMond.z))), 0.), dicht = 1. - uSchlag * .75; vec3 c = mix(vec3(.0120, .0215, .0430), vec3(.0022, .0048, .0140), pow(h, .45)); c += (vec3(.020, .032, .052) * pow(m, 3.) + vec3(.080, .092, .104) * pow(m, 18.)) * dicht; c += vec3(.030, .0135, .0050) * exp(-max(d.y + .12, 0.) * 7.) * .55 * dicht * dicht; return c * uHell + vec3(.030, .015, .0065) * uGlut * exp(-h * 9.); }
/** Place 3, uOhr: colour of the passage (0 cold, 1 honey, 2 violet), breath, thickness of the mist, how far inside the hall. */
uniform vec4 uOhr; vec3 ohrWeich(vec3 d) { vec3 c = mix(vec3(.012, .021, .044), vec3(.030, .017, .020), min(uOhr.x, 1.)); c = mix(c, vec3(.024, .014, .066), clamp(uOhr.x - 1., 0., 1.)); return c * (.62 + .45 * uOhr.y) * (1. - .35 * d.y); }
vec3 ohrNebel(vec3 c, vec3 p, vec3 v) { float d = length(v), f = 1. - exp(-d * .0092 * uOhr.z - max(0., -5. - p.y) * .075 * step(.5, uOhr.x)); return mix(c, ohrWeich(v / max(d, .001)) * 1.25, f); }
/** The first dawn of place 6: soft colour, and the painted streaks of cloud. uOsten points to where the light comes from. */
vec3 morgenWeich(vec3 d) { float h = max(d.y, 0.), a = dot(normalize(d.xz + 1e-5), uOsten) * .5 + .5; return uMorgen * (vec3(.40, .150, .078) * exp(-h * 9.) * pow(max(a, 0.), 5.) + vec3(.062, .050, .086) * exp(-h * 3.2) * (.35 + .65 * a) + vec3(.010, .022, .045)); }
vec3 morgen(vec3 d) { float w = winkel(d.x * uOsten.y - d.z * uOsten.x, dot(d.xz, uOsten)), h = asin(clamp(d.y, -1., 1.)) / .78; vec3 t = ohneNaht(uDaemm, vec2(w * .15915494 * 2. + .47, clamp(h, .004, .996))).rgb; float s = (1. - smoothstep(.45, 1., h)) * (1. - smoothstep(.7, 1.6, abs(w))); return uMorgen * (t * t * .62 + t * .05) * s * step(-.02, d.y); }
/** The soft colour of the sky in one direction: mist, ambient light. */
vec3 himmelWeich(vec3 d) {
  if (abs(uOrt - 2.) < .5) return himmelWeich2(d);
  if (abs(uOrt - 3.) < .5) return ohrWeich(d);
  if (abs(uOrt - 5.) < .5) return mix(vec3(.0125, .0195, .0360), vec3(.0042, .0068, .0150), clamp(d.y * .6 + .4, 0., 1.)) + vec3(.052, .018, .010) * min(uGlut, 1.) * (.70 - .55 * d.y); if (abs(uOrt - 4.) < .5) { float h = abs((uDreh * d).y); return (vec3(.150, .070, .058) * exp(-h * 15.) + vec3(.040, .026, .092) * exp(-h * 3.6) + vec3(.005, .005, .020)) * uHell; } float h = max(d.y, 0.), m = max(dot(richtung(vec3(d.x, d.y * .6, d.z)), normalize(vec3(uMond.x, uMond.y * .6, uMond.z))), 0.);
  vec3 c = mix(vec3(.0085, .0185, .044), vec3(.0011, .0028, .0100), pow(h, .40)); c += vec3(.020, .031, .052) * pow(m, 5.) + vec3(.045, .056, .072) * pow(m, 40.) * .8;
  if (abs(uOrt - 6.) < .5) return (c + vec3(.003, .022, .016) * uAurK * exp(-h * 2.2) * (.55 + .45 * -d.z)) * uHell + vec3(.035, .019, .007) * uWarm * exp(-h * 3.) * max(0., -d.z) + morgenWeich(d);
  c += vec3(.003, .022, .016) * uAurK * exp(-h * 2.2) * (.55 + .45 * -d.z); return c * uHell + vec3(.035, .019, .007) * uWarm * exp(-h * 3.) * max(0., -d.z); }
/** Everything in the sky except the moon disc and the stars. */
vec3 aurora(vec3 d) { return d.y > .004 ? textureLod(uAurora, vec2(winkel(d.z, d.x) * .15915494 + .5, sqrt(clamp(d.y, 0., 1.))), 0.).rgb * uAurK : vec3(0.); }
vec3 himmel(vec3 d) {
  if (abs(uOrt - 2.) < .5) return himmelWeich2(d) + pow(ohneNaht(uMilch, rund(d)).rgb, vec3(1.5)) * .42 * uSchlag * smoothstep(-.02, .4, d.y);
  if (abs(uOrt - 6.) < .5 && uMorgen > .001) return himmelWeich(d) * .75 + pow(ohneNaht(uMilch, rund(d)).rgb, vec3(1.7)) * .20 * smoothstep(-.02, .5, d.y) * uHell + aurora(d) * mix(1., .35, uMorgen * (1. - smoothstep(.1, .6, d.y))) + morgen(d);
  if (abs(uOrt - 5.) < .5) return himmelWeich(d); if (abs(uOrt - 4.) < .5) { vec3 D = uDreh * d; return ohneNaht(uPano, rund(D)).rgb * uHell; } vec3 c = himmelWeich(d); c += pow(ohneNaht(uMilch, rund(d)).rgb, vec3(1.7)) * .20 * smoothstep(-.02, .5, d.y) * uHell; return c + aurora(d); }
/** Firs between camera and group melt away, so that nobody is ever hidden. */
bool imWeg(vec3 p, vec2 px) { if (uFrei.w <= 0.) return false; vec3 a = uFrei.xyz - cameraPosition; float l = max(length(a), .001), t = dot(p - cameraPosition, a) / l; if (t > l - 1.5) return false; float d = length(p - cameraPosition - a * (t / l)), r = mix(1.2, uFrei.w, clamp(t / l, 0., 1.)); return d < r * (.86 + .22 * hsh(floor(px))); }
/** Light of the great heart and its hearth, only in place 5. */
vec3 herz(vec3 p, vec3 n) { if (abs(uOrt - 5.) > .5) return vec3(0.); vec3 v = vec3(0., 21., 0.) - p, h = vec3(0., 3.5, 0.) - p; float d = max(length(v), .001), e = max(length(h), .001); return vec3(1., .40, .13) * ((dot(n, v / d) * .7 + .3 > 0. ? dot(n, v / d) * .7 + .3 : 0.) * (.035 * uSchlag + uGlut * (.85 + .60 * uSchlag)) / (1. + d * d * .0024) + max(0., dot(n, h / e) * .8 + .2) * uGlut * 1.7 / (1. + e * e * .022)); }
/** Lanterns and stars: wrapped light that also shines a little into snow and cloth. Every lantern throws the soft shadow of the person who carries it. */
// Soften the pool of light immediately under each coat. The calculation
// uses the existing lantern loop and follows slopes, water and moving floors.
float kontakt = 1.;
vec3 lampen(vec3 p, vec3 n, float weich) { vec3 s = vec3(0.); for (int i = 0; i < ${LAMPEN}; i++) { if (uL[i].w <= 0.) continue; vec3 v = uL[i].xyz - p; float d2 = dot(v, v), d = sqrt(max(d2, 1e-8)); if (d > 26.) continue; vec3 l = v / d; float w = max(0., (dot(n, l) + weich) / (1. + weich)), a = uL[i].w / (1. + d2 * .34) * (1. - smoothstep(16., 26., d));
    if (uKap[i].w > 0.) { vec3 ba = vec3(0., 1.35, 0.), pa = p - uKap[i].xyz, r = v; vec3 fuss = pa + vec3(0., .22, 0.);
      fuss.y *= 1.75;
      kontakt = min(kontakt, .18 + .82 * smoothstep(.015, .40, dot(fuss, fuss)));
      float baba = dot(ba, ba), bard = dot(ba, r), rr = dot(r, r), baoa = dot(ba, pa), rdoa = dot(r, pa), k = rr * baba - bard * bard, t = clamp((bard * baoa - baba * rdoa) / max(k, 1e-4), 0., 1.), y = clamp((baoa + t * bard) / baba, 0., 1.); float dd = length(pa + r * t - ba * y), weg = length(pa - ba * clamp(baoa / baba, 0., 1.)); a *= mix(1., smoothstep(.10, .55 + .10 * t * d, dd), smoothstep(.25, .8, weg) * .85); }
    s += uLC[i] * w * a; } return s; }
/** Light of everything that was woken: baubles, stones, the great tree. */
vec3 karte(vec3 p) { vec2 u = p.xz / ${KARTE_M.toFixed(1)} + .5; if (abs(u.x - .5) > .5 || abs(u.y - .5) > .5) return vec3(0.); return textureLod(uKarte, vec2(u.x, 1. - u.y), 0.).rgb; }
/** Mist of place 2: deep between the stems, thick and warm at the ground, whose height near the group is uFrei.y. */
vec3 nebel2(vec3 c, vec3 p, vec3 eye) { vec3 v = p - eye; float d = length(v); vec3 r = v / max(d, .001); float h = max(p.y - uFrei.y + 1.1, 0.), f = 1. - exp(-d * mix(.0135, .0010, uSchlag) - pow(d * mix(.0060, .0014, uSchlag), 2.)), q = fbm(p.xz * .06 - uWind * uT * .10 + p.y * .05), tief = (1. - exp(-d * .036)) * exp(-h * .26) * (.20 + .85 * q) * (1. - uSchlag * .85); vec3 n = himmelWeich2(vec3(r.x, r.y * .75 + .02, r.z)) * 1.15; float lo = length((p - vec3(-4., 3., -99.) - vec3(.35, -.134, -.927) * clamp(dot(p - vec3(-4., 3., -99.), vec3(.35, -.134, -.927)), 0., 110.)) * vec3(1., .8, .75)), loch = (1. - uSchlag) * (1. - smoothstep(12., 27., lo)), weit = smoothstep(36., 58., length(eye - vec3(-4., 3., -90.))); f = mix(f, 1., (1. - uSchlag) * (1. - smoothstep(24., 52., lo)) * weit * .85); loch *= 1. - weit; n = mix(n, mix(vec3(.0085, .0042, .0026), vec3(.0060, .0100, .0190), (1. - smoothstep(-122., -94., p.z))) * (.7 + .8 * uZug), loch * .96); tief *= 1. - loch * .85; vec3 w = n * 1.1 + vec3(.030, .016, .008) * (1. - uSchlag * .5) + vec3(.120, .060, .020) * uGlut * (.15 + q * q * 2.); return mix(mix(c, w, clamp(tief, 0., .8)), n, f); }
/** Mist: thin far away, thicker near the ground, with veils of snow driven by the wind. */
vec3 nebel(vec3 c, vec3 p, vec3 eye) {
  if (abs(uOrt - 2.) < .5) return nebel2(c, p, eye);
  if (abs(uOrt - 3.) < .5) return ohrNebel(c, p, p - eye);
  vec3 v = p - eye; float d = length(v); vec3 r = v / max(d, .001); if (abs(uOrt - 5.) < .5) { vec3 h = vec3(0., 20., 0.) - eye; float t = clamp(dot(h, r), 0., d), a = length(h - r * t), b = length(vec3(0., 3., 0.) - eye - r * clamp(dot(vec3(0., 3., 0.) - eye, r), 0., d)); vec3 g = vec3(1., .33, .085) * ((.010 * uSchlag + uGlut * (.050 + .040 * uSchlag)) * exp(-a * .085) + uGlut * .050 * exp(-b * .20)) * smoothstep(0., 30., d); return mix(c, himmelWeich(r) * 1.15, 1. - exp(-d * .0052 - exp(-max(p.y, 0.) * .10) * d * .0030)) + g; }
  if (abs(uOrt - 6.) < .5 && uAkt > .5) { float t = (1. - exp(-d * uDunst.y)) * exp(-max(p.y, 0.) * uDunst.z); return mix(c, himmelWeich(normalize(vec3(r.x, abs(r.y) * .5 + .02, r.z))) * 1.08, clamp(1. - exp(-d * uDunst.x) * (1. - t), 0., 1.)); }
  if (abs(uOrt - 4.) < .5) return mix(c, himmelWeich(r) * 1.25, 1. - exp(-d * .0014 - pow(d * .0017, 2.))); float h = max(p.y, -2.), f = 1. - exp(-d * .0016 - pow(d * .0028, 2.2)), tief = (1. - exp(-d * .0085)) * exp(-max(h - 1., 0.) * .11) * .55;
  float q = fbm(p.xz * .045 - uWind * uT * .22) , schleier = smoothstep(.42, .8, q) * (1. - exp(-d * .02)) * exp(-max(h - 1., 0.) * .2) * .35; f = clamp(1. - (1. - f) * (1. - tief) * (1. - schleier), 0., 1.);
  vec3 n = himmelWeich(normalize(vec3(r.x, abs(r.y) * .35 + .02, r.z))) * 1.12 + karte(mix(eye, p, .8)) * .05; return mix(c, n, f); }
`;
/** The same for vertex shaders, which know no screen derivatives. */
export const GLSLV = GLSL.replace(/vec2 a = dFdx.*textureGrad\(t, u, a, b\);/, 'return textureLod(t, u, 0.);');
/** Teaches a normal three.js material our breath, lanterns and mist. */
export function stoff<M extends T.Material>(m: M, o: { atem?: boolean; vorn?: string; vertex?: string; lokal?: string; kopf?: string; farbe?: string; normale?: string; rauh?: string; licht?: string; weich?: number; schatten?: boolean; leuchten?: string; uni?: Record<string, { value: any }> } = {}): M {
  const atem = o.atem ? '\n#ifdef USE_INSTANCING\n vec2 wurzel = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xz;\n #else\n vec2 wurzel = modelMatrix[3].xz;\n #endif\n w.y += atem(wurzel);' : '';
  const PV = `${o.lokal ?? ''}\n vec4 w = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n w = modelMatrix * w; ${o.vertex ?? ''}\n${atem}\n vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;`;
  const vs = (s: any) => { Object.assign(s.uniforms, G, o.uni ?? {}); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${GLSLV}\n${o.vorn ?? ''}`).replace('#include <project_vertex>', PV); };
  (m as any).onBeforeCompile = (s: any) => {
    vs(s); s.vertexShader = s.vertexShader.replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(vW, 1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${GLSL}\n${o.kopf ?? ''}`)
      .replace('#include <color_fragment>', `${o.schatten ? 'diffuseColor.rgb *= vColor.r;' : '#include <color_fragment>'}\n${o.farbe ?? ''}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normale ?? ''}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rauh ?? ''}`)
      .replace('#include <opaque_fragment>', `vec3 nW = inverseTransformDirection(normal, viewMatrix);\n outgoingLight += diffuseColor.rgb * (lampen(vW, nW, ${(o.weich ?? 0.35).toFixed(2)}) + herz(vW, nW) + karte(vW) * (.55 + .45 * nW.y) * exp(-max(vW.y - 14., 0.) * .1));\n ${o.licht ?? ''}\n #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', `gl_FragColor.rgb = max(nebel(gl_FragColor.rgb * kontakt, vW, cameraPosition), 0.);\n${o.leuchten ?? ''}\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => JSON.stringify([o.atem, o.vorn, o.lokal, o.vertex, o.kopf, o.farbe, o.normale, o.rauh, o.licht, o.weich, o.leuchten, o.schatten]);
  (m as any).userData.tiefe = () => { const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: (m as any).map, alphaTest: m.alphaTest, side: T.DoubleSide }); d.onBeforeCompile = (s) => vs(s); d.customProgramCacheKey = () => 'tiefe' + JSON.stringify([o.atem, o.vorn, o.vertex]); return d; }; return m;
}
let punkt: T.Texture | null = null;
export function glanz(): T.Texture { if (punkt) return punkt; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, b] of [[0, 1], [0.08, 0.72], [0.2, 0.3], [0.45, 0.08], [0.75, 0.015], [1, 0]]) r.addColorStop(a, `rgba(255,255,255,${b})`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return (punkt = new T.CanvasTexture(c)); }
