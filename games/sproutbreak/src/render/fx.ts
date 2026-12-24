import * as THREE from 'three';
import { clay, Sculpt } from './clay.ts';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; g: number; grow: number }
export interface Burst { n?: number; col: string[]; size?: number; speed?: number; up?: number; g?: number; life?: number; spread?: number; grow?: number }
const MAX = 420;
/** Small flying bits of clay: crumbs, steam, splashes. One draw for all. */
export class Bits {
  mesh: THREE.InstancedMesh; private bits: Bit[] = []; private m = new THREE.Matrix4(); private c = new THREE.Color(); private next = 0;
  constructor() { this.mesh = new THREE.InstancedMesh(new Sculpt().ball(1, {}, 6).build(0.05), clay(), MAX); this.mesh.frustumCulled = false; this.mesh.castShadow = false; for (let i = 0; i < MAX; i++) { this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 1, s: 0, g: 0, grow: 0 }); this.mesh.setColorAt(i, this.c.set('#fff')); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } }
  burst(x: number, y: number, z: number, o: Burst) {
    for (let k = 0; k < (o.n ?? 10); k++) { const i = this.next++ % MAX, a = Math.random() * 6.28, v = (o.speed ?? 3) * (0.35 + Math.random() * 0.65), r = (o.spread ?? 0.1) * Math.random(); Object.assign(this.bits[i], { x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up ?? 3) * (0.5 + Math.random() * 0.7), t: 0, life: (o.life ?? 0.7) * (0.7 + Math.random() * 0.6), s: (o.size ?? 0.07) * (0.6 + Math.random() * 0.8), g: o.g ?? 9, grow: o.grow ?? 0 }); this.mesh.setColorAt(i, this.c.set(o.col[k % o.col.length])); } this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    this.bits.forEach((b, i) => { if (b.t >= b.life) { if (b.s) { b.s = 0; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } return; } b.t += dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.03 && b.g > 0) { b.y = 0.03; b.vy *= -0.35; b.vx *= 0.7; b.vz *= 0.7; } const q = b.t / b.life, s = b.t >= b.life ? 0 : b.s * (1 + b.grow * q) * Math.min(1, (1 - q) * 3) * Math.min(1, q * 12 + 0.3); this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(b.x, b.y, b.z)); }); this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

const MARKS = 48;
/** Signs above stations: 0 a ring that fills up, 1 an exclamation mark, 2 a tick, 3 an arrow. They always face the camera. */
export class Marks {
  mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private pos = new Float32Array(MARKS * 3); private val = new Float32Array(MARKS * 3); private col = new Float32Array(MARKS * 3); private n = 0; private c = new THREE.Color(); private m: THREE.ShaderMaterial;
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1); this.g.index = q.index; this.g.setAttribute('position', q.getAttribute('position')); this.g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pos, 3)); this.g.setAttribute('iVal', new THREE.InstancedBufferAttribute(this.val, 3)); this.g.setAttribute('iCol', new THREE.InstancedBufferAttribute(this.col, 3));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, vertexShader: 'attribute vec3 iPos, iVal, iCol; varying vec2 p; varying vec3 v, c; void main() { p = position.xy * 2.; v = iVal; c = iCol; vec4 q = viewMatrix * vec4(iPos, 1.); q.xy += position.xy * iVal.z; gl_Position = projectionMatrix * q; }',
      fragmentShader: `varying vec2 p; varying vec3 v, c; float line(vec2 q, vec2 a, vec2 b) { q -= a; b -= a; return length(q - b * clamp(dot(q, b) / dot(b, b), 0., 1.)); } float box(vec2 q, vec2 b, float r) { q = abs(q) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
        void main() { float d = length(p), e = fwidth(d) * 1.2, a = 1. - smoothstep(.96 - e, .96, d); vec3 o = vec3(.02, .008, .03); if (v.x < .5) { float w = atan(p.x, p.y) / 6.2831853; w = w < 0. ? w + 1. : w; float r = smoothstep(.82, .82 - e, d) * smoothstep(.48 - e, .48, d); o = mix(o, w < v.y ? c : vec3(.16, .12, .2), r); if (d < .48) o = mix(vec3(.02, .008, .03), c * .5, 0.); }
          else { o = mix(o, c, smoothstep(.84, .84 - e, d)); float s; if (v.x < 1.5) s = min(box(p - vec2(0., .16), vec2(.045, .3), .07), length(p + vec2(0., .48)) - .13); else if (v.x < 2.5) s = min(line(p, vec2(-.4, .02), vec2(-.1, -.3)), line(p, vec2(-.1, -.3), vec2(.42, .34))) - .1; else s = max(abs(p.x) - (p.y + .5) * .7, p.y - .35); o = mix(vec3(.02, .008, .03), o, smoothstep(0., e, s)); }
          gl_FragColor = vec4(o * 1.1, a * .96); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }
  begin() { this.n = 0; }
  put(x: number, y: number, z: number, kind: number, value: number, col: string, size = 0.62) { const i = this.n; if (i >= MARKS) return; this.n++; this.pos.set([x, y, z], i * 3); this.val.set([kind, value, size], i * 3); this.c.set(col); this.col.set([this.c.r, this.c.g, this.c.b], i * 3); }
  end() { this.g.instanceCount = this.n; for (const k of ['iPos', 'iVal', 'iCol']) this.g.getAttribute(k).needsUpdate = true; }
  dispose() { this.g.dispose(); this.m.dispose(); }
}
