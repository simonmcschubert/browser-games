import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../sim/kitchen.ts';

type N3 = [number, number, number];
/** Place, rotation, size, colour, and what it is made of: f felt, g gloss, e glow, each 0 to 1. */
export interface At { p?: N3; r?: N3; s?: N3 | number; c?: string; f?: number; g?: number; e?: number }

/** Joins clay shapes to one model. Everything gets slightly dented, as if made by hand. */
export class Sculpt {
  private parts: THREE.BufferGeometry[] = []; private base: At;
  constructor(base: At = {}) { this.base = base; }
  add(g: THREE.BufferGeometry, at: At = {}) {
    const a = { ...this.base, ...at }, s = a.s ?? 1; if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(a.p ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(a.r ?? [0, 0, 0]))), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] as N3 : s))));
    const n = g.getAttribute('position').count, c = new THREE.Color(a.c ?? '#fff'), col = new Float32Array(n * 3), mat = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); mat.set([a.f ?? 0, a.g ?? 0, a.e ?? 0], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 3)); this.parts.push(g); return this;
  }
  ball(r: number, at?: At, d = 11) { return this.add(new THREE.SphereGeometry(r, d + 4, d), at); }
  box(w: number, h: number, d: number, at?: At, r = 0.06) { return this.add(new RoundedBoxGeometry(w, h, d, r > 0.055 ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), at); }
  cyl(top: number, bottom: number, h: number, at?: At, n = 18) { return this.add(new THREE.CylinderGeometry(top, bottom, h, n, 1), at); }
  cone(r: number, h: number, at?: At, n = 14) { return this.add(new THREE.ConeGeometry(r, h, n, 3), at); }
  pill(r: number, l: number, at?: At) { return this.add(new THREE.CapsuleGeometry(r, l, 4, 11), at); }
  ring(r: number, t: number, at?: At, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(r, t, 6, 20, arc), at); }
  /** Turned on a wheel: points from the bottom to the top. */
  turn(p: [number, number][], at?: At, n = 22) { return this.add(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n), at); }
  /** Two glued-on eyes that look a bit past you. */
  eyes(x: number, y: number, z: number, r: number, look: [number, number] = [0, 0], mid = 0) { for (const k of [-1, 1]) this.ball(r, { p: [mid + x * k, y, z], c: '#fffdf4', g: 0.8, f: 0 }, 10).ball(r * 0.52, { p: [mid + x * k + look[0] * r * 0.4 - k * r * 0.12, y + look[1] * r * 0.4, z + r * 0.66], c: '#1b1220', g: 1, f: 0 }, 8); return this; }
  build(dent = 0.012): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)!; this.parts.forEach(p => p.dispose()); const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + dent * Math.sin(y * 9 + z * 7 + 1), y + dent * 0.6 * Math.sin(x * 8 + z * 9 + 2), z + dent * Math.sin(x * 7 + y * 10 + 4)); }
    g.computeBoundingSphere(); return g;
  }
}

/** Red: finger marks in clay. Green: felt fibres. Blue: uneven colour. Repeats without a seam. */
function texture() {
  const N = 256, rng = new Rng(7), data = new Uint8Array(N * N * 4), grid = (n: number) => { const v = Array.from({ length: n * n }, () => rng.next()); return (x: number, y: number) => { x *= n / N; y *= n / N; const a = Math.floor(x), b = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), fx = s(x - a), fy = s(y - b), at = (i: number, j: number) => v[(((j % n) + n) % n) * n + (((i % n) + n) % n)]; return (at(a, b) * (1 - fx) + at(a + 1, b) * fx) * (1 - fy) + (at(a, b + 1) * (1 - fx) + at(a + 1, b + 1) * fx) * fy; }; };
  const n4 = grid(4), n9 = grid(9), n20 = grid(20), n60 = grid(60), felt = new Float32Array(N * N).fill(0.35);
  for (let i = 0; i < 3400; i++) { let x = rng.to(0, N), y = rng.to(0, N), a = rng.to(0, 6.28); const v = rng.to(0.2, 1), bend = rng.to(-0.12, 0.12); for (let k = rng.to(10, 26); k > 0; k--) { x += Math.cos(a); y += Math.sin(a); a += bend; const j = ((Math.round(y) + N * 4) % N) * N + ((Math.round(x) + N * 4) % N); felt[j] = felt[j] * 0.35 + v * 0.65; } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, w = n4(x, y), print = Math.sin((n9(x, y) * 5 + w * 6) * 6.28) * 0.5 + 0.5, clay = 0.5 + (n20(x, y) - 0.5) * 0.7 + (n60(x, y) - 0.5) * 0.2 + (print - 0.5) * 0.16 * (w > 0.5 ? 1 : 0.2); data.set([Math.max(0, Math.min(255, clay * 255)), felt[i] * 255, (w * 0.6 + n9(x, y) * 0.4) * 255, 255], i * 4); }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
let tex: THREE.DataTexture | null = null;
/** Moves the marks on living things a few times per second, like a figure that is touched for every picture. */
export const boil = { value: new THREE.Vector3() };
function material(live: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }); tex ??= texture();
  m.onBeforeCompile = s => {
    s.uniforms.uTex = { value: tex }; s.uniforms.uBoil = live ? boil : { value: new THREE.Vector3() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat, vObj, vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vObj = position; vObjN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTex; uniform vec3 uBoil; varying vec3 vMat, vObj, vObjN; float hand;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 tw = pow(abs(vObjN), vec3(4.)); tw /= tw.x + tw.y + tw.z; vec3 tp = vObj * .85 + uBoil;
        vec3 tt = texture2D(uTex, tp.zy).rgb * tw.x + texture2D(uTex, tp.xz).rgb * tw.y + texture2D(uTex, tp.xy).rgb * tw.z;
        hand = mix(tt.r, tt.g, vMat.x); diffuseColor.rgb *= 1. + (tt.b - .5) * .3 + (hand - .45) * mix(.1, .42, vMat.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.66, .98, vMat.x), .2, vMat.y);')
      .replace('#include <normal_fragment_maps>', `vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition); float bump = mix(.017, .022, vMat.x) * (1. - vMat.y * .8); vec2 dh = vec2(dFdx(hand), dFdy(hand)) * bump;
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));`)
      .replace('#include <emissivemap_fragment>', 'float rim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 3.); totalEmissiveRadiance += diffuseColor.rgb * (vMat.z * 2.4 + rim * vMat.x * .22);');
  };
  m.customProgramCacheKey = () => 'clay'; return m;
}
let still: THREE.MeshStandardMaterial | null = null, live: THREE.MeshStandardMaterial | null = null;
export const clay = () => (still ??= material(false)), liveClay = () => (live ??= material(true));

const cache = new Map<string, THREE.BufferGeometry>();
/** Every model is made once and shared. */
export function model(key: string, make: () => THREE.BufferGeometry) { let g = cache.get(key); if (!g) cache.set(key, (g = make())); return g; }
export function mesh(g: THREE.BufferGeometry, alive = false, cast = true) { const m = new THREE.Mesh(g, alive ? liveClay() : clay()); m.castShadow = cast; m.receiveShadow = true; return m; }
