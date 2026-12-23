import * as THREE from 'three';
import { Geo, poly, star } from './geo.ts';
import { G, ink, ROADS } from './ink.ts';
import { type Palette, PALETTES } from './palette.ts';
import { thing } from './models.ts';
import { hazardPose, SHOULDER, Track } from '../sim/track.ts';
import { mod, Rng } from '../sim/math.ts';
import { scenery } from './scenery.ts';

const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), YAW = new THREE.Matrix4();
/** World matrix for something standing on the road. yaw turns right. */
export function onRoad(t: Track, s: number, x: number, h: number, yaw = 0, out = M, scale: number | THREE.Vector3 = 1) {
  const f = t.frame(s); X.set(...f.r); Y.set(...f.u); Z.set(-f.t[0], -f.t[1], -f.t[2]); O.set(...f.p).addScaledVector(X, x).addScaledVector(Y, h);
  out.makeBasis(X, Y, Z); if (yaw) out.multiply(YAW.makeRotationY(-yaw)); out.scale(typeof scale === 'number' ? S.setScalar(scale) : scale); return out.setPosition(O);
}

/** Collects quads that follow the road. */
class Ribbon {
  p: number[] = []; n: number[] = []; c: number[] = []; r: number[] = []; private col = new THREE.Color();
  private t: Track; constructor(t: Track) { this.t = t;}
  strip(i: number, j: number, a: [number, number], b: [number, number], a2: [number, number], b2: [number, number], color: string, glow = 0, sLift = 0) {
    const { t } = this, N = t.n, I = mod(i, N) * 3, J = mod(j, N) * 3; this.col.set(color);
    const pt = (k: number, q: [number, number]) => [t.P[k] + t.R[k] * q[0] + t.U[k] * q[1], t.P[k + 1] + t.R[k + 1] * q[0] + t.U[k + 1] * q[1], t.P[k + 2] + t.R[k + 2] * q[0] + t.U[k + 2] * q[1]];
    const nr = (k: number, q: [number, number], w: [number, number]) => { const dx = w[0] - q[0], dh = w[1] - q[1], l = Math.hypot(dx, dh) || 1; return [0, 1, 2].map(z => (-t.R[k + z] * dh + t.U[k + z] * dx) / l); };
    const v = [[I, a, a, b, i], [I, b, a, b, i], [J, b2, a2, b2, j], [I, a, a, b, i], [J, b2, a2, b2, j], [J, a2, a2, b2, j]] as [number, [number, number], [number, number], [number, number], number][];
    for (const [k, q, q0, q1, s] of v) { this.p.push(...pt(k, q)); this.n.push(...nr(k, q0, q1)); this.c.push(this.col.r, this.col.g, this.col.b, glow); this.r.push(s * t.ds + sLift, q[0], t.hw[k / 3]); }
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('road', new THREE.Float32BufferAttribute(this.r, 3));
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  }
}

function sky(p: Palette) {
  const c = (h: string) => ({ value: new THREE.Color(h) });
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false,
    uniforms: { ...G, a: c(p.top), b: c(p.mid), c: c(p.hor), mo: c(p.moon), uVoid: { value: p.ground ? 0 : 1 }, uMoon: { value: new THREE.Vector3(Math.cos(p.moonAt[0]) * Math.cos(p.moonAt[1]), Math.sin(p.moonAt[1]), Math.sin(p.moonAt[0]) * Math.cos(p.moonAt[1])) }, uP: { value: new THREE.Vector4(p.moonSize, p.rays, p.stars, p.clouds) } },
    vertexShader: 'out vec3 d; void main() { d = position; vec4 v = viewMatrix * vec4(position * 600.0 + cameraPosition, 1.0); gl_Position = projectionMatrix * v; gl_Position.z = gl_Position.w * 0.9999; }',
    fragmentShader: /* glsl */ `precision highp float; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; in vec3 d; uniform vec3 a, b, c, mo, uMoon; uniform vec4 uP; uniform float uTime, uDot, uDark, uVoid;
float h(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
void main() { vec3 n = normalize(d); vec2 fp = mat2(0.866, -0.5, 0.5, 0.866) * gl_FragCoord.xy / uDot; float dt = length(fract(fp) - 0.5);
  float y = n.y, hz = (1.0 - smoothstep(-0.02, 0.42, y)) * (1.0 - uVoid * smoothstep(0.04, 0.5, -y)), md = 1.0 - smoothstep(0.2, 0.95, y);
  float q = (0.5 - dt) * 0.3; vec3 col = mix(a, b, clamp(floor((md + q) * 5.0) / 5.0, 0.0, 1.0)); col = mix(col, c, clamp(floor((hz + q) * 5.0) / 5.0, 0.0, 1.0));
  float an = acos(clamp(dot(n, uMoon), -1.0, 1.0)); vec3 rt = normalize(cross(uMoon, vec3(0.0, 1.0, 0.01))), up = cross(rt, uMoon); float ph = atan(dot(n, up), dot(n, rt));
  float ray = step(0.5, fract(ph * 14.0 / 6.2832 + uTime * 0.012)); col = mix(col, mix(col, mo, 0.42), ray * uP.y * (1.0 - smoothstep(0.2, 1.7, an)) * step(dt, 0.62 - an * 0.22));
  if (uP.z > 0.0) { vec2 g = vec2(atan(n.z, n.x) * 14.0, y * 22.0); vec2 id = floor(g), f = fract(g) - 0.5; float on = step(1.0 - 0.12 * uP.z, h(id)); float tw = 0.75 + 0.25 * sin(uTime * 3.0 + h(id + 3.0) * 30.0); vec2 k = abs(f - (vec2(h(id + 1.0), h(id + 2.0)) - 0.5) * 0.5); float s = k.x * 0.8 + k.y + 6.0 * k.x * k.y; col = mix(col, mo, on * (1.0 - smoothstep(0.11 * tw, 0.14 * tw, s)) * smoothstep(0.02, 0.2, y)); }
  float r = uP.x; float moon = 1.0 - smoothstep(r - 0.004, r + 0.004, an); float ring = 1.0 - smoothstep(0.006, 0.012, abs(an - r * 1.14)); vec2 mp = vec2(dot(n, rt), dot(n, up)) / r; float cr = 0.0; cr = max(cr, 1.0 - step(0.2, length(mp - vec2(0.35, 0.3)))); cr = max(cr, 1.0 - step(0.13, length(mp - vec2(-0.3, -0.35)))); cr = max(cr, 1.0 - step(0.1, length(mp - vec2(-0.1, 0.5)))); cr = max(cr, 1.0 - step(0.08, length(mp - vec2(0.5, -0.25))));
  float ms = smoothstep(0.1, 0.9, length(mp + vec2(0.35, -0.3)) * 0.75); vec3 mc = mix(mo, mix(mo, b, 0.4), max(cr * 0.7, 1.0 - step(ms * 0.62, dt) )); col = mix(col, mc, moon); col = mix(col, mo, ring * 0.8);
  if (uP.w > 0.0) { float w = atan(n.z, n.x); float cl = 0.0; for (int i = 0; i < 3; i++) { float fi = float(i); float yy = 0.08 + fi * 0.13; float bump = sin(w * (5.0 + fi * 2.0) + fi * 2.0 + uTime * 0.02 * (1.0 + fi)) * 0.5 + sin(w * (13.0 + fi * 3.0) + fi) * 0.28; float th = (bump - 0.25) * 0.075; cl = max(cl, step(abs(y - yy - th * 0.4), th) * step(0.0, th)); } vec3 cc = mix(c, vec3(1.0, 0.98, 0.94), 0.35); col = mix(col, cc, cl * uP.w * step(dt, 0.6)); }
  col = mix(col, col * vec3(0.14, 0.12, 0.3), uDark); o0 = vec4(col, 1.0); o1 = vec4(0.5, 0.5, 0.0, 0.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

export interface Mover { m: THREE.Object3D; f: (t: number, m: THREE.Object3D) => void }
export class World {
  scene = new THREE.Scene(); pal: Palette; movers: Mover[] = []; runeMeshes: THREE.InstancedMesh[] = []; halo: THREE.InstancedMesh; private hz: { m: THREE.Object3D; parts?: THREE.Object3D[] }[] = [];
  groundY = -9;
  id: string; t: Track; detail: number; constructor(id: string, t: Track, detail: number) { this.id = id; this.t = t; this.detail = detail;
    const p = (this.pal = PALETTES[id]);
    G.uShade.value.set(p.shade); G.uFog.value.set(p.hor); G.uFogR.value.set(...p.fog); G.uRim.value.set(p.rim); G.uSun.value.set(...p.sun).normalize();
    this.scene.add(sky(p)); this.road(); this.features();
    if (p.ground) this.ground(p.ground);
    scenery(this, new Rng(7));
    this.halo = this.inst(thing('halo'), ink({ line: 0.6 }), t.f.runes.length);
    for (const k of ['ember', 'tide', 'bloom', 'void']) this.runeMeshes.push(this.inst(thing(k), ink(), Math.max(1, t.f.runes.length)));
  }
  inst(g: THREE.BufferGeometry, m: THREE.Material, n: number) { const i = new THREE.InstancedMesh(g, m, Math.max(1, n)); i.frustumCulled = false; i.count = n; this.scene.add(i); return i; }

  private road() {
    const { t, pal: p } = this, n = t.n, top = new Ribbon(t), slab = new Ribbon(t), soft = new Ribbon(t), posts: THREE.Matrix4[] = [];
    const gap = Array.from({ length: n }, (_, i) => t.inGap((i + 0.5) * t.ds)), isSoft = t.edge[0] === 1, ext = isSoft ? SHOULDER : 0;
    const prof = (w: number): [number, number][] => [[-w - 0.55, -0.12], [-w - 0.5, 0.2], [-w - 0.08, 0.2], [-w, 0.01], [w, 0.01], [w + 0.08, 0.2], [w + 0.5, 0.2], [w + 0.55, -0.12], [w + 0.25, -1.25], [-w - 0.25, -1.25], [-w - 0.55, -0.12]];
    for (let i = 0; i < n; i++) {
      if (gap[i]) continue;
      const j = (i + 1) % n, a = t.hw[i], b = t.hw[j], pa = prof(a + ext), pb = prof(b + ext), open = t.edge[i] === 2;
      top.strip(i, i + 1, [-a, 0.01], [a, 0.01], [-b, 0.01], [b, 0.01], '#fff');
      if (isSoft) { soft.strip(i, i + 1, [-a - ext, 0], [-a, 0], [-b - ext, 0], [-b, 0], '#fff'); soft.strip(i, i + 1, [a, 0], [a + ext, 0], [b, 0], [b + ext, 0], '#fff'); }
      const cc = open ? (Math.floor(i / 2) % 2 ? '#ff2e2e' : '#ffffff') : p.curb[Math.floor(i / 3) % 2];
      for (let q = 0; q < pa.length - 1; q++) if (q !== 3) slab.strip(i, i + 1, pa[q], pa[q + 1], pb[q], pb[q + 1], q < 7 ? cc : p.slab, q < 7 && open ? 0.5 : 0);
      for (const k of [gap[mod(i - 1, n)] ? i : -1, gap[j] ? j : -1]) if (k >= 0) { const w = t.hw[k] + ext, f = k === i ? 1 : -1; slab.strip(k, k, [-w * f, -1.25], [w * f, -1.25], [-w * f, 0], [w * f, 0], p.slab); }
      if (!open) {
        const x = a + ext + 0.3, x2 = b + ext + 0.3;
        for (const s of [-1, 1]) { const R: [number, number][] = [[-0.16, 0.86], [-0.16, 1.06], [0.16, 1.06], [0.16, 0.86], [-0.16, 0.86]]; for (let q = 0; q < 4; q++) slab.strip(i, i + 1, [s * x + R[q][0], R[q][1]], [s * x + R[q + 1][0], R[q + 1][1]], [s * x2 + R[q][0], R[q][1]], [s * x2 + R[q + 1][0], R[q + 1][1]], p.rail); }
        if (i % 3 === 0) for (const s of [-1, 1]) posts.push(onRoad(t, i * t.ds, s * x, 0.15, 0, new THREE.Matrix4()));
      }
    }
    this.scene.add(top.mesh(ink({ pattern: ROADS[this.id], colors: p.road, rim: 0 })), slab.mesh(ink({ side: THREE.DoubleSide })));
    if (isSoft) this.scene.add(soft.mesh(ink({ pattern: ROADS.soft, colors: [p.soft[0], p.soft[1], '#fff'], rim: 0 })));
    const post = new Geo().lathe([[0.13, 0], [0.13, 0.08], [0.06, 0.14], [0.13, 0.36], [0.05, 0.6], [0.12, 0.74]], { c: p.post }, 8).build(), im = this.inst(post, ink(), posts.length); posts.forEach((m, i) => im.setMatrixAt(i, m));
    // Arrow boards on the outside of sharp bends
    const boards: THREE.Matrix4[] = []; let last = -99;
    for (let i = 0; i < n; i++) { const k = t.k[i]; if (Math.abs(k) < 0.024 || i - last < 8 || gap[i]) continue; last = i; const sd = -Math.sign(k), m = onRoad(t, i * t.ds, sd * (t.hw[i] + ext + 1.3), 1.2, sd * 0.35, new THREE.Matrix4()); if (k < 0) m.multiply(new THREE.Matrix4().makeRotationZ(Math.PI)); boards.push(m); }
    if (boards.length) { const g = new Geo().box(2.3, 1.5, 0.12, { c: p.ink }, 0.05).ext(poly([[-0.6, 0.5], [-0.1, 0.5], [0.5, 0], [-0.1, -0.5], [-0.6, -0.5], [0, 0]]), 0.18, { c: p.accent, g: 0.8 }, 0.01).build(), b = this.inst(g, ink(), boards.length); boards.forEach((m, i) => b.setMatrixAt(i, m)); }
    // Supports
    if (p.ground) {
      const col: THREE.Matrix4[] = [];
      for (let i = 12; i < n; i += 30) { if (t.U[i * 3 + 1] < 0.8 || gap[i]) continue; const x = t.P[i * 3], y = t.P[i * 3 + 1], z = t.P[i * 3 + 2]; let ok = true; for (let j = 0; j < n; j += 3) if (t.P[j * 3 + 1] < y - 3 && Math.hypot(t.P[j * 3] - x, t.P[j * 3 + 2] - z) < t.hw[j] + 3.5) { ok = false; break; } if (ok) { const h = y - 1.2 - this.groundY; col.push(new THREE.Matrix4().makeTranslation(x, this.groundY, z).scale(new THREE.Vector3(1.5, h, 1.5))); } }
      const c = this.inst(new Geo().lathe([[1.5, 0], [1.4, 0.06], [0.75, 0.12], [0.7, 0.85], [1.3, 0.95], [1.6, 1]], { c: p.slab }, 12).build(), ink(), col.length); col.forEach((m, i) => c.setMatrixAt(i, m));
    }
    // Start gate
    const w = t.hw[0] + ext + 1.1, g = new Geo(); for (const s of [-1, 1]) { g.lathe([[0.75, -1.2], [0.75, 0.3], [0.42, 0.6], [0.55, 2.4], [0.36, 4.4], [0.6, 5.2], [0.6, 5.5], [0.2, 5.9]], { p: [s * w, 0, 0], c: p.rail }, 14).sph(0.5, { p: [s * w, 6.3, 0], c: p.accent, g: 0.8 }, 12); }
    g.box(w * 2 + 0.6, 1.5, 0.4, { p: [0, 5.3, 0], c: p.ink }, 0.12); const m = Math.floor(w * 2 / 0.62); for (let i = 0; i < m; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) g.box(0.6, 0.5, 0.46, { p: [(i - (m - 1) / 2) * 0.62, 5.05 + j * 0.5, 0], c: '#fff3dc' }, 0); for (let i = 0; i < 13; i++) g.sph(0.17, { p: [(i - 6) * (w / 6.6), 6.15, 0], c: i % 2 ? '#ffe14d' : '#ffffff', g: 1 }, 8);
    const gate = new THREE.Mesh(g.build(), ink()); gate.applyMatrix4(onRoad(t, 0, 0, 0)); this.scene.add(gate);
  }

  private features() {
    const { t, pal: p } = this, pads = new Ribbon(t), ramps = new Ribbon(t);
    for (const q of t.f.pads) for (let d = 0; d < q.len; d++) { const i = Math.round(q.s / t.ds) + d, w = q.w / 2; pads.strip(i, i + 1, [q.x - w, 0.05], [q.x + w, 0.05], [q.x - w, 0.05], [q.x + w, 0.05], '#fff'); }
    // Pads measure their pattern from their own centre.
    { let k = 0; for (const q of t.f.pads) for (let d = 0; d < q.len; d++) for (let v = 0; v < 6; v++, k++) { pads.r[k * 3 + 1] -= q.x; pads.r[k * 3 + 2] = q.w / 2; } }
    if (pads.p.length) this.scene.add(pads.mesh(ink({ pattern: ROADS.pad, colors: ['#ff2e88', '#ffe14d', '#ffffff'], rim: 0 })));
    for (const q of t.f.ramps) { const i0 = Math.round(q.s / t.ds), h = (d: number) => (d / q.len) * q.h + 0.03; for (let d = 0; d < q.len; d++) { const i = i0 + d, a = h(d), b = h(d + 1); ramps.strip(i, i + 1, [q.x0, a], [q.x1, a], [q.x0, b], [q.x1, b], '#fff'); ramps.strip(i, i + 1, [q.x0 - 0.02, 0], [q.x0, a], [q.x0 - 0.02, 0], [q.x0, b], '#fff'); ramps.strip(i, i + 1, [q.x1, a], [q.x1 + 0.02, 0], [q.x1, b], [q.x1 + 0.02, 0], '#fff'); } const e = i0 + q.len; ramps.strip(e, e, [q.x1, 0], [q.x0, 0], [q.x1, h(q.len)], [q.x0, h(q.len)], '#fff'); }
    if (ramps.p.length) { const c: [string, string, string] = [p.accent, p.ink, '#fff']; this.scene.add(ramps.mesh(ink({ pattern: ROADS.ramp, colors: c, side: THREE.DoubleSide, rim: 0 }))); }
    for (const q of t.f.portals) for (const [s, x, c] of [[q.s, q.x, ['#ff2e88', '#7a1fd6', '#ffffff']], [q.to, q.toX, ['#19b5fe', '#2a0fb8', '#ffffff']]] as [number, number, [string, string, string]][]) {
      const g = new THREE.Group(), f = new THREE.Mesh(thing('frame'), ink({ near: 9 })), d = new THREE.CircleGeometry(1.9, 28), n = d.attributes.position.count; d.scale(1, 1.18, 1); d.setAttribute('road', d.attributes.position.clone()); d.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
      g.add(f, new THREE.Mesh(d, ink({ pattern: ROADS.mirror, colors: c, side: THREE.DoubleSide, rim: 0, near: 9 }))); g.applyMatrix4(onRoad(t, s, x, 2.35)); this.scene.add(g);
    }
    for (const z of t.f.hazards) {
      const k = z.kind === 'stomper' ? 'stomper-' + (['kitchen', 'library', 'clockwork', 'attic'].includes(this.id) ? this.id : 'clockwork') : z.kind === 'roller' ? 'roller-' + z.skin : z.kind === 'ghost' ? 'ghostie' : z.kind;
      const m = new THREE.Mesh(thing(k), ink({ wob: z.kind === 'ghost' ? 0.12 : 0, near: 5 })), o: { m: THREE.Object3D; parts?: THREE.Object3D[] } = { m }; m.matrixAutoUpdate = false; this.scene.add(m);
      if (z.kind === 'geyser') { const j = new THREE.Mesh(thing('jet'), ink({ glow: 0.6, tint: '#9df7ff' })); j.matrixAutoUpdate = false; this.scene.add(j); o.parts = [j]; }
      if (z.kind === 'stomper') { const r = new THREE.Mesh(thing('disc'), ink({ tint: p.ink, alpha: 0.7, line: 0, glow: 1 })); r.matrixAutoUpdate = false; this.scene.add(r); o.parts = [r]; }
      this.hz.push(o);
    }
  }

  private ground(c: [string, string]) {
    const g = new THREE.PlaneGeometry(1600, 1600, 1, 1); g.rotateX(-Math.PI / 2); const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(0), 4));
    const r = new Float32Array(n * 3), P = g.attributes.position; for (let i = 0; i < n; i++) { r[i * 3] = P.getX(i); r[i * 3 + 1] = P.getZ(i); r[i * 3 + 2] = 1e6; } g.setAttribute('road', new THREE.BufferAttribute(r, 3));
    const PAT: Record<string, string> = {
      manor: 'float v = sin(r.x * 0.05 + sin(r.y * 0.03) * 3.0) + sin(r.y * 0.06); return mix(cA, cB, step(0.4, v));', kitchen: 'vec2 q = r.xy / 26.0; float s = step(0.5, fract(q.x)) + step(0.5, fract(q.y)); return mix(cA, mix(cB, vec3(1.0, 0.36, 0.22), 0.55), s * 0.5);',
      library: 'float v = step(0.93, fract(r.x / 14.0)); float o = fract(r.y / 60.0 + floor(r.x / 14.0) * 0.37); return mix(mix(cA, cB, step(0.5, fract(r.x / 28.0))), cA * 0.7, max(v, step(0.98, o)));', carnival: 'float a = atan(r.y, r.x) / 6.2832; float d = length(r.xy); return mix(cA, cB, step(0.5, fract(a * 24.0)) * step(60.0, d));',
      clockwork: 'float d = length(r.xy - vec2(80.0, -90.0)); return mix(cA, cB, step(0.5, fract(d / 26.0)));', freezer: 'float v = sin(r.x * 0.06 + sin(r.y * 0.05) * 2.0) + sin(r.y * 0.08 + r.x * 0.02); return mix(cB, cA, step(0.0, v));',
    };
    const src = ROADS.soft.replace(/vec3 body\(vec3 r, float far\) \{[^\n]*/, `vec3 body(vec3 r, float far) { ${PAT[this.id]} }`);
    const m = new THREE.Mesh(g, ink({ pattern: src, colors: [c[0], c[1], '#fff'], rim: 0, line: 0.4 })); m.position.y = this.groundY; m.frustumCulled = false; this.scene.add(m);
  }

  /** Moves everything that belongs to the place itself. */
  update(time: number, race: { runeCd: number[]; time: number; hex: { id: string } | null } | null, trial = false) {
    const t = this.t, T = Math.max(0, race?.time ?? time), n = [0, 0, 0, 0]; let hl = 0;
    for (const m of this.movers) m.f(time, m.m);
    t.f.runes.forEach((r, i) => { const cd = race?.runeCd[i] ?? 0; if (cd > 0.35 || trial) return; const k = 1 - Math.max(0, cd) / 0.35, sc = (r.type === 3 ? 0.95 : 0.82) * k; onRoad(t, r.s, r.x, 1.35 + Math.sin(time * 3 + r.s + r.x) * 0.14, time * 2.2 + r.x, M, sc); this.runeMeshes[r.type].setMatrixAt(n[r.type]++, M); onRoad(t, r.s, r.x, 0.1, 0, M, 0.9 + Math.sin(time * 5 + r.x) * 0.08); this.halo.setMatrixAt(hl++, M); });
    this.runeMeshes.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; }); this.halo.count = hl; this.halo.instanceMatrix.needsUpdate = true;
    t.f.hazards.forEach((z, i) => {
      const p = hazardPose(z, T, t.L), o = this.hz[i], m = o.m.matrix; o.m.visible = true;
      if (z.kind === 'pendulum') { onRoad(t, z.s, z.x, 14.5, 0, m); m.multiply(YAW.makeRotationZ(Math.asin(Math.max(-0.95, Math.min(0.95, (p.x - z.x) / 13))))); m.multiply(YAW.makeTranslation(0, -14.3, 0)); }
      else if (z.kind === 'roller') { o.m.visible = p.on; onRoad(t, p.s, p.x, z.r, 0, m); m.multiply(YAW.makeRotationX(-p.rot)); }
      else if (z.kind === 'stomper') { onRoad(t, p.s, p.x, p.h + 0.02, 0, m); onRoad(t, p.s, p.x, 0.06, 0, o.parts![0].matrix, S.set(1, 1, 1).multiplyScalar(2.3 - p.h * 0.17).clone()); }
      else if (z.kind === 'geyser') { onRoad(t, p.s, p.x, 0, 0, m); o.parts![0].visible = p.rot > 0; onRoad(t, p.s, p.x, 0.1, 0, o.parts![0].matrix, new THREE.Vector3(1.6, 0.2 + p.rot * 7, 1.6)); }
      else if (z.kind === 'ghost') { onRoad(t, p.s, p.x, p.h, Math.PI + p.rot * 0.6, m, 2.1); }
      else onRoad(t, p.s, p.x, 0, 0, m);
      o.m.matrixWorldNeedsUpdate = true; o.parts?.forEach(q => (q.matrixWorldNeedsUpdate = true));
    });
  }
  dispose() { this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { (m.material as THREE.Material).dispose(); if (!(m.geometry as any).shared) m.geometry.dispose(); } if ((o as any).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); }); }
}
export { Q, star };
