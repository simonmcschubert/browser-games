import * as THREE from 'three';
import { ink } from './ink.ts';
import { lod } from './geo.ts';
import { thing } from './models.ts';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; g: number; rot: number; vr: number; col: THREE.Color; shape: number }
export interface Burst { n: number; col: string[]; size?: number; speed?: number; up?: number; life?: number; g?: number; shape?: 0 | 1 | 2; grow?: number; spread?: number; vel?: THREE.Vector3 }
const SHAPES: [string, number][] = [['puff', 0], ['shard', 2], ['note', 1]]; // and their level of detail: they are small and many
const o = new THREE.Object3D(), colors = new Map<string, THREE.Color>();
const col = (c: string) => { let v = colors.get(c); if (!v) colors.set(c, (v = new THREE.Color(c))); return v; };

/** Shows the first n copies and sends only those to the graphics card. */
export function fill(m: THREE.InstancedMesh, n: number) {
  m.count = n; m.visible = n > 0; if (!n) return;
  for (const a of [m.instanceMatrix, m.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
}
/** Solid cut-out particles: they shrink instead of fading, like paper confetti. */
export class Fx {
  list: P[] = []; meshes: THREE.InstancedMesh[]; density = 1;
  private max: number; constructor(scene: THREE.Scene, max = 420) { this.max = max;
    this.meshes = SHAPES.map(([s, k]) => { const m = new THREE.InstancedMesh(lod(thing(s), k), ink({ glow: 0.75, line: 0.7, near: 4.6 }), max); m.setColorAt(0, new THREE.Color()); m.count = 0; m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
  }
  burst(at: THREE.Vector3, b: Burst) {
    const n = b.n * this.density, k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0), sp = b.speed ?? 5, sr = b.spread ?? 0.3;
    for (let i = 0; i < k && this.list.length < this.max; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, c = Math.sqrt(1 - u * u), v = sp * (0.4 + Math.random() * 0.8);
      const max = (b.life ?? 0.6) * (0.6 + Math.random() * 0.7);
      this.list.push({ x: at.x + (Math.random() - 0.5) * sr * 2, y: at.y + (Math.random() - 0.5) * sr, z: at.z + (Math.random() - 0.5) * sr * 2, vx: Math.cos(a) * c * v + (b.vel?.x ?? 0), vy: u * v * 0.7 + (b.up ?? 2) + (b.vel?.y ?? 0), vz: Math.sin(a) * c * v + (b.vel?.z ?? 0), life: max, max, size: (b.size ?? 0.3) * (0.6 + Math.random() * 0.8), grow: b.grow ?? 0, g: b.g ?? 9, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, col: col(b.col[Math.floor(Math.random() * b.col.length)]), shape: b.shape ?? 0 });
    }
  }
  update(dt: number) {
    const n = [0, 0, 0]; let w = 0;
    for (const p of this.list) {
      p.life -= dt; if (p.life <= 0) continue;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const dr = Math.exp(-1.6 * dt); p.vx *= dr; p.vz *= dr; p.rot += p.vr * dt;
      const t = p.life / p.max, s = p.size * (1 + p.grow * (1 - t)) * Math.min(1, t * 2.2); o.position.set(p.x, p.y, p.z); o.rotation.set(p.rot, p.rot * 0.7, p.rot * 1.3); o.scale.setScalar(s); o.updateMatrix();
      const m = this.meshes[p.shape], i = n[p.shape]++; m.setMatrixAt(i, o.matrix); m.setColorAt(i, p.col); this.list[w++] = p;
    }
    this.list.length = w;
    this.meshes.forEach((m, i) => { fill(m, n[i]); });
  }
}
