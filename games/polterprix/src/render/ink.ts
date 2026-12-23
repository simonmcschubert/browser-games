import * as THREE from 'three';

/** Values shared by every material. Set once per frame or per viewport. */
export const G = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() }, uShade: { value: new THREE.Color('#6655cc') }, uFog: { value: new THREE.Color('#ff8866') },
  uFogR: { value: new THREE.Vector2(60, 340) }, uDot: { value: 5 }, uRim: { value: new THREE.Color('#ffffff') }, uDark: { value: 0 }, uLamp: { value: new THREE.Vector3() },
};

const VERT = /* glsl */ `
in vec4 color;
#ifdef ROAD
in vec3 road; out vec3 vRoad;
#endif
#ifdef PARTS
in vec2 part; uniform mat4 uParts[PARTS];
#endif
uniform float uTime, uWob, uSway;
out vec3 vN, vNv, vW; out vec4 vC; out float vZ;
void main() {
  vec3 p = position; vec3 n = normal; vC = color;
  // Cloth: the hem of ghosts flutters more than their head.
  float hem = clamp(0.9 - p.y, 0.0, 1.0);
  #ifdef PARTS
  hem *= part.y;
  #endif
  p.x += sin(uTime * 7.0 + p.y * 4.0 + p.z * 3.0) * uWob * hem; p.z += cos(uTime * 6.0 + p.y * 5.0 + p.x * 3.0) * uWob * hem;
  mat4 m = modelMatrix;
  #ifdef PARTS
  m = uParts[int(part.x + 0.5)];
  #endif
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  if (uSway > 0.0) { float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21; p.x += sin(uTime * 1.6 + ph) * uSway * p.y; p.y += abs(sin(uTime * 2.1 + ph)) * uSway * p.y * 0.5; }
  #endif
  #ifdef USE_INSTANCING_COLOR
  vC.rgb *= instanceColor;
  #endif
  #ifdef ROAD
  vRoad = road;
  #endif
  vec4 w = m * vec4(p, 1.0); vW = w.xyz; vN = mat3(m) * n;
  // Non-uniform scale: good enough for toy shapes after normalising.
  vNv = mat3(viewMatrix) * vN; vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v;
}`;

const FRAG = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
in vec3 vN, vNv, vW; in vec4 vC; in float vZ;
#ifdef ROAD
in vec3 vRoad;
#endif
uniform vec3 uSun, uShade, uFog, uRim, uTint, uFlash, uLamp; uniform vec2 uFogR; uniform float uDot, uAlpha, uGlow, uLine, uTime, uDark, uFlashK, uNear; uniform vec3 cA, cB, cC;
float dots(vec2 f, float size) { vec2 p = mat2(0.866, -0.5, 0.5, 0.866) * f / size; return length(fract(p) - 0.5); }
PATTERN
void main() {
  vec3 N = normalize(gl_FrontFacing ? vN : -vN), Nv = normalize(gl_FrontFacing ? vNv : -vNv);
  float d = dots(gl_FragCoord.xy, uDot);
  bool cut = false;
  // Only materials that need holes may have them: without "discard" the graphics card skips hidden pixels before it colours them.
  #ifdef CUT
  if (uAlpha < 1.0 && dots(gl_FragCoord.xy, uDot * 1.3) > sqrt(uAlpha) * 0.7) discard;
  // Whatever blocks the camera dissolves into dots.
  bool nearCut = vZ < uNear; if (nearCut && d > max(0.0, vZ / uNear - 0.35) * 1.1) discard;
  cut = uAlpha < 1.0 || nearCut;
  #endif
  vec4 c = vC; c.rgb *= uTint;
  #ifdef ROAD
  c = pattern(vRoad, c);
  #endif
  float glow = max(c.a, uGlow);
  float l = dot(N, uSun) * 0.5 + 0.5, t = smoothstep(0.28, 0.72, l), rad = sqrt(1.0 - t) * 0.74, aa = clamp(1.2 / uDot, 0.06, 0.3);
  float sh = 1.0 - smoothstep(rad - aa, rad + aa, d); if (t > 0.995) sh = 0.0;
  vec3 col = mix(c.rgb, c.rgb * uShade, sh * (1.0 - glow));
  #ifdef RIM
  vec3 V = normalize(cameraPosition - vW); float rim = 1.0 - max(dot(N, V), 0.0);
  col = mix(col, uRim, smoothstep(0.72, 0.8, rim) * 0.45 * (1.0 - glow) * step(0.35, l));
  #endif
  col = mix(col, uFlash, uFlashK);
  // Lights out: only what is close to a racer or glows stays visible.
  if (uDark > 0.0) { float lamp = 1.0 - smoothstep(8.0, 34.0, distance(vW, uLamp) + (d - 0.4) * 7.0); col = mix(col, col * vec3(0.10, 0.08, 0.22), uDark * (1.0 - lamp) * (1.0 - glow * 0.9)); }
  float f = clamp((vZ - uFogR.x) / (uFogR.y - uFogR.x), 0.0, 1.0); f = clamp((floor(f * 6.0 + (0.5 - d) * 1.5 + 0.35)) / 6.0, 0.0, 1.0);
  col = mix(col, uFog * mix(1.0, 0.16, uDark), f * (1.0 - glow * 0.55));
  o0 = vec4(col, 1.0); o1 = vec4(Nv.xy * 0.5 + 0.5, 0.0, cut ? 1.0 : uLine * 0.5); // 1 stands for "no lines around here"
}`;

export interface InkOpts { wob?: number; sway?: number; glow?: number; alpha?: number; line?: number; tint?: string; pattern?: string; colors?: [string, string, string]; side?: THREE.Side; rim?: number; near?: number; /** Alpha changes later on. */ cut?: boolean; /** Moves the parts of one mesh separately. */ parts?: THREE.Matrix4[] }
export function ink(o: InkOpts = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG.replace('PATTERN', o.pattern ?? ''), defines: { ...(o.rim !== 0 && { RIM: 1 }), ...(o.pattern && { ROAD: 1 }), ...((o.near || o.cut || (o.alpha ?? 1) < 1) && { CUT: 1 }), ...(o.parts && { PARTS: o.parts.length }) }, side: o.side ?? THREE.FrontSide,
    uniforms: {
      ...G, uWob: { value: o.wob ?? 0 }, uSway: { value: o.sway ?? 0 }, uGlow: { value: o.glow ?? 0 }, uAlpha: { value: o.alpha ?? 1 }, uLine: { value: o.line ?? 1 }, uTint: { value: new THREE.Color(o.tint ?? '#ffffff') },
      uFlash: { value: new THREE.Color('#ffffff') }, uFlashK: { value: 0 }, uNear: { value: o.near ?? 0 },
      ...(o.parts && { uParts: { value: o.parts } }),
      cA: { value: new THREE.Color(o.colors?.[0] ?? '#fff') }, cB: { value: new THREE.Color(o.colors?.[1] ?? '#fff') }, cC: { value: new THREE.Color(o.colors?.[2] ?? '#fff') },
    },
  });
}

/** Road surfaces, drawn from distance along the road (r.x), sideways position (r.y) and half width (r.z). */
const COMMON = /* glsl */ `
float bx(float v, float w) { float f = fwidth(v); return 1.0 - smoothstep(w - f, w + f, abs(v)); }
float saw(float v) { return abs(fract(v) - 0.5) * 2.0; }
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
vec3 startLine(vec3 col, vec3 r) { float on = step(abs(r.x), 1.6); float ch = mod(floor(r.x / 0.8) + floor(r.y / 0.8), 2.0); return mix(col, mix(vec3(0.08,0.04,0.12), vec3(1.0,0.96,0.86), ch), on); }
vec4 pattern(vec3 r, vec4 c) { float far = clamp(fwidth(r.x) * 0.8, 0.0, 1.0); vec3 col = body(r, far); return vec4(startLine(col, r), glowOf(r)); }`;
const NOGLOW = 'float glowOf(vec3 r) { return 0.0; }';
const W = (body: string, glow = NOGLOW) => /* glsl */ `
float bx(float v, float w); float saw(float v); float h21(vec2 p);
vec3 body(vec3 r, float far) { float e = r.z - abs(r.y); ${body} }
${glow}
${COMMON}`;
export const ROADS: Record<string, string> = {
  // Hallway carpet with a gold border and medallions
  manor: W(`vec3 col = cA; float b = bx(e - 1.5, 0.16) + bx(e - 2.1, 0.07); float zig = bx(e - 0.7 - saw(r.x * 0.5) * 0.5, 0.12);
    vec2 m = vec2((fract(r.x / 9.0) - 0.5) * 9.0, r.y); float dia = abs(m.x) * 0.8 + abs(m.y); b += bx(dia - 2.8, 0.13) + bx(dia - 1.2, 0.9); vec3 c2 = mix(col, cC, bx(dia - 1.7, 1.0)); c2 = mix(c2, cB, clamp(b + zig, 0.0, 1.0)); return mix(c2, mix(cA, cB, 0.25), far * 0.7);`),
  // Checkerboard kitchen tiles
  kitchen: W(`vec2 q = r.xy / 2.5; float ch = mod(floor(q.x) + floor(q.y), 2.0); vec2 g = abs(fract(q) - 0.5); float gr = smoothstep(0.47, 0.485, max(g.x, g.y)); vec3 col = mix(cA, cB, ch); col = mix(col, cC, gr * (1.0 - far)); return mix(col, mix(cA, cB, 0.5), far * 0.75);`),
  // Pages of a very long book
  library: W(`float ln = fract(r.x / 1.1); float row = floor(r.x / 1.1); float col1 = step(0.8, abs(r.y)); float word = step(0.22, h21(vec2(floor(r.y * 1.3 + row * 3.7), row))); float txt = step(0.62, ln) * col1 * word * step(1.6, e) * step(0.12, h21(vec2(floor(row / 7.0), 3.0)) + step(0.6, fract(row / 7.0)));
    vec3 col = mix(cA, cB, txt * 0.8 * (1.0 - far)); col = mix(col, cC, bx(e - 1.1, 0.09)); col = mix(col, cA * 0.86, bx(r.y, 0.28)); return col;`),
  // Circus stripes with arrows
  carnival: W(`float ar = fract((r.x - abs(r.y) * 0.9) / 11.0); vec3 col = mix(cA, cA * 1.55, step(0.5, ar) * (1.0 - far)); float lamp = length(vec2((fract(r.x / 2.2) - 0.5) * 2.2, e - 0.8)); col = mix(col, cB, 1.0 - smoothstep(0.32, 0.4, lamp)); col = mix(col, cC, bx(e - 1.6, 0.1)); return col;`,
    'float glowOf(vec3 r) { float e = r.z - abs(r.y); float on = step(0.5, fract(floor(r.x / 2.2) * 0.5 + uTime * 1.5)); return (1.0 - smoothstep(0.3, 0.42, length(vec2((fract(r.x / 2.2) - 0.5) * 2.2, e - 0.8)))) * on; }'),
  // Copper plates with rivets and minute marks
  clockwork: W(`vec2 q = vec2(r.x / 6.0, r.y / 4.0 + 0.5); vec2 f = fract(q), id = floor(q); vec3 col = mix(cA, cB, step(0.5, h21(id)) * 0.55); vec2 g = min(f, 1.0 - f) * vec2(6.0, 4.0); col = mix(col, cB * 0.6, (1.0 - smoothstep(0.05, 0.1, min(g.x, g.y))) * (1.0 - far)); col = mix(col, cC, (1.0 - smoothstep(0.1, 0.16, length(g - 0.4))) * (1.0 - far));
    float tick = bx((fract(r.x / 1.5) - 0.5) * 1.5, 0.09) * step(e, 1.3) * step(0.4, e); float big = bx((fract(r.x / 7.5) - 0.5) * 7.5, 0.22) * step(e, 2.0) * step(0.4, e); return mix(col, cC, clamp(tick + big, 0.0, 1.0) * (1.0 - far * 0.7));`),
  // Herringbone dance floor
  ballroom: W(`float side = step(0.0, sin(r.y * 1.5708)); float v = r.x + (fract(r.y / 2.0) * 2.0 - 1.0) * (side > 0.5 ? 1.0 : -1.0) * 1.0; vec2 id = vec2(floor(v / 0.8), floor(r.y / 2.0)); float h = h21(id); vec3 col = mix(cA, cB, h); float seam = 1.0 - smoothstep(0.0, 0.09, min(fract(v / 0.8), 1.0 - fract(v / 0.8)) * 0.8); col = mix(col, cB * 0.72, seam * (1.0 - far)); col = mix(col, cC, bx(e - 1.0, 0.12) + bx(e - 1.4, 0.05)); return mix(col, mix(cA, cB, 0.5), far * 0.5);`),
  // Freezer ice with cracks
  freezer: W(`vec2 q = r.xy * 0.16; vec2 i = floor(q), f = fract(q); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(h21(i + g), h21(i + g + 7.7)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    vec3 col = mix(cA, cB, smoothstep(0.35, 0.8, a) * 0.75); col = mix(col, vec3(1.0), (1.0 - smoothstep(0.02, 0.05, b - a)) * (1.0 - far)); float gl = step(0.93, fract((r.x + r.y * 2.0) * 0.045)); col = mix(col, vec3(1.0), gl * 0.6); return mix(col, cC, bx(e - 0.9, 0.16) * step(0.4, fract(r.x / 3.0)));`),
  // Constellations under glass
  attic: W(`vec2 q = r.xy / 3.2, i = floor(q), f = fract(q) - 0.5; vec2 o = (vec2(h21(i), h21(i + 3.1)) - 0.5) * 0.6; float s = length(f - o), sz = 0.05 + 0.09 * h21(i + 9.0); vec3 col = mix(cA, cC, 0.16 * step(0.5, fract(r.x / 16.0))); col = mix(col, cB, 1.0 - smoothstep(sz, sz + 0.03 + far * 0.1, s)); vec2 o2 = (vec2(h21(i + vec2(1, 0)), h21(i + vec2(4.1, 3.1))) - 0.5) * 0.6 + vec2(1, 0); vec2 pa = f - o, ba = o2 - o; float ln = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); col = mix(col, cC, (1.0 - smoothstep(0.012, 0.03, ln)) * step(0.45, h21(i + 5.0)) * (1.0 - far)); return mix(col, cB, bx(e - 0.7, 0.2));`,
    'float glowOf(vec3 r) { return 0.75 * (1.0 - smoothstep(0.8, 1.1, r.z - abs(r.y))) + 0.35; }'),
  // Boost pad: running arrows
  pad: W(`float a = fract((r.x + abs(r.y) * 0.8) / 1.7 - uTime * 2.6); vec3 col = mix(cA, cB, step(0.5, a)); return mix(col, cC, step(e, 0.22));`, 'float glowOf(vec3 r) { return 1.0; }').replace('return vec4(startLine(col, r)', 'return vec4(col'),
  // Ramp: hazard stripes
  ramp: W(`float a = fract((r.x + abs(r.y) * 0.7) / 3.2); return mix(cA, cB, step(0.5, a));`).replace('return vec4(startLine(col, r)', 'return vec4(col'),
  // Slow strip beside the road
  soft: W(`float n = h21(floor(r.xy * vec2(1.2, 1.6))); return mix(cA, cB, step(0.72, n) * (1.0 - far));`).replace('return vec4(startLine(col, r)', 'return vec4(col'),
  // Water in a mirror
  mirror: W(`float a = atan(r.y, r.x), d = length(r.xy); float s = sin(a * 3.0 + d * 5.0 - uTime * 5.0); vec3 col = mix(cA, cB, step(0.0, s)); return mix(col, cC, step(0.75, sin(a * 5.0 - d * 7.0 + uTime * 3.0)));`, 'float glowOf(vec3 r) { return 1.0; }').replace('return vec4(startLine(col, r)', 'return vec4(col'),
};
