import * as THREE from 'three';
import type { Food, Stage } from '../sim/data.ts';
import type { SpotType } from '../sim/kitchen.ts';
import { mesh, model, Sculpt } from './clay.ts';
import { COLORS, CookView } from './cooks.ts';
import { food, plateModel } from './foods.ts';
import { guestModel } from './guests.ts';
import { THEMES } from './rooms.ts';
import { SpotView } from './spots.ts';

const N = 144;
/** The late guest at the end of the evening. */
export const pizza = () => model('pizza', () => { const s = new Sculpt().cyl(0.95, 0.95, 0.1, { p: [0, 0.05, 0], c: '#f2c14e', f: 0.1 }, 28).ring(0.95, 0.12, { p: [0, 0.08, 0], r: [1.57, 0, 0], c: '#c98a45' }); for (let i = 0; i < 9; i++) s.cyl(0.14, 0.14, 0.05, { p: [Math.sin(i * 2.4) * 0.24 * Math.sqrt(i + 0.6), 0.12, Math.cos(i * 2.4) * 0.24 * Math.sqrt(i + 0.6)], c: i % 3 ? '#b8302e' : '#4f9d3a', g: 0.4 }, 12); return s.ball(0.2, { p: [-0.28, 0.24, 0.1], c: '#fffdf4', g: 0.9 }).ball(0.2, { p: [0.28, 0.24, 0.1], c: '#fffdf4', g: 0.9 }).ball(0.1, { p: [-0.25, 0.38, 0.2], c: '#1b1220', g: 1 }).ball(0.1, { p: [0.25, 0.38, 0.2], c: '#1b1220', g: 1 }).ring(0.25, 0.05, { p: [0, 0.14, 0.42], r: [1.57, 0, 0], c: '#7a1c26' }, 3.14).build(0.01); });
/** Small pictures for the menus, taken of the real models. */
export class Icons {
  private r: THREE.WebGLRenderer; private rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, samples: 4 }); private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); private cache = new Map<string, string>(); private canvas = document.createElement('canvas');
  constructor(r: THREE.WebGLRenderer) { this.r = r; this.canvas.width = this.canvas.height = N; const k = new THREE.DirectionalLight('#fff0d8', 3.2); k.position.set(-3, 5, 5); this.scene.add(k, new THREE.HemisphereLight('#dfe6ff', '#7a4a58', 1.9)); }
  private shot(key: string, make: () => THREE.Object3D, tilt = 0.32, turn = 0.25) {
    const had = this.cache.get(key); if (had) return had; const o = make(); this.scene.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), R = Math.max(s.x, s.y, s.z * 0.8) * 0.62, d = R / Math.tan(0.2094); this.cam.position.set(c.x + Math.sin(turn) * d, c.y + Math.sin(tilt) * d, c.z + Math.cos(turn) * Math.cos(tilt) * d); this.cam.lookAt(c);
    const old = this.r.getRenderTarget(), clear = this.r.getClearAlpha(), col = this.r.getClearColor(new THREE.Color()); this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.scene, this.cam); const px = new Uint16Array(N * N * 4); this.r.readRenderTargetPixels(this.rt, 0, 0, N, N, px); this.r.setRenderTarget(old); this.r.setClearColor(col, clear); this.scene.remove(o);
    const g = this.canvas.getContext('2d')!, img = g.createImageData(N, N), f = THREE.DataUtils.fromHalfFloat; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = ((N - 1 - y) * N + x) * 4, j = (y * N + x) * 4, a = Math.min(1, f(px[i + 3])); if (a <= 0) continue; for (let q = 0; q < 3; q++) { const v = f(px[i + q]) / a, t = Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)); img.data[j + q] = t ** (1 / 2.2) * 255; } img.data[j + 3] = a * 255; } g.putImageData(img, 0, 0); const u = this.canvas.toDataURL(); this.cache.set(key, u); return u;
  }
  food(f: Food, stage: Stage = 'raw') { return this.shot(f + stage, () => mesh(food(f, stage)), stage === 'raw' ? 0.3 : 0.8); }
  plate() { return this.shot('plate', () => mesh(plateModel()), 0.9); }
  guest(i: number) { return this.shot('guest' + i, () => { const m = mesh(guestModel(i)); return m; }, 0.1, 0); }
  spot(t: Exclude<SpotType, 'crate' | 'plates'>) { return this.shot(t, () => new SpotView({ id: 0, type: t, food: null, x: 0, z: 0, item: null, heat: 0, over: 0, fire: 0, douse: 0, shake: 0, hop: 0, fx: 0, fz: 0 }, THEMES.home.style, 'icon').root, 0.95, 0.35); }
  cook(char: number, seat: number) { return this.shot(`cook${char}.${seat}`, () => { const c = new CookView(char, COLORS[seat], false); c.pose(0.3, 0, 0); return c.root; }, 0.12, 0.2); }
}
