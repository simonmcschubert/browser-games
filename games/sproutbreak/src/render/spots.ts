import * as THREE from 'three';
import type { Food } from '../sim/data.ts';
import type { Spot, SpotType } from '../sim/kitchen.ts';
import { mesh, model, Sculpt } from './clay.ts';
import { flame } from './cooks.ts';
import { food, plateModel } from './foods.ts';

export interface Style { base: string; top: string; trim: string; felt: number }
/** How high things lie on each kind of station, and how large. */
export const SHELF: Record<SpotType, [number, number]> = { counter: [0.9, 1], board: [0.96, 1], pot: [1.02, 0.85], pan: [1.03, 0.85], oven: [0.86, 0.85], plates: [1.1, 1], hatch: [0.95, 1], bin: [0.9, 1], crate: [0.9, 1] };
const block = (s: Sculpt, k: Style) => s.box(0.95, 0.8, 0.95, { p: [0, 0.4, 0], c: k.base, f: k.felt }, 0.09).box(1.0, 0.11, 1.0, { p: [0, 0.845, 0], c: k.top, f: k.felt * 0.4 }, 0.05).box(0.7, 0.44, 0.03, { p: [0, 0.4, 0.475], c: k.trim, f: k.felt }, 0.03).ball(0.045, { p: [0, 0.4, 0.51], c: '#f3c845', g: 0.7 }, 8);
const stove = (s: Sculpt, c = '#474055') => { s.box(0.96, 0.84, 0.96, { p: [0, 0.42, 0], c, g: 0.25 }, 0.1).box(0.6, 0.36, 0.04, { p: [0, 0.36, 0.475], c: '#2a2333' }, 0.05).cyl(0.37, 0.37, 0.05, { p: [0, 0.86, 0], c: '#241c2c' }).ring(0.3, 0.035, { p: [0, 0.885, 0], r: [1.57, 0, 0], c: '#ff6a22', e: 0.8 }); for (let i = 0; i < 3; i++) s.cyl(0.05, 0.05, 0.06, { p: [-0.25 + i * 0.25, 0.68, 0.48], r: [1.57, 0, 0], c: i === 1 ? '#ff5a4d' : '#f0e6d6', g: 0.6 }, 10); return s; };
const MAKE: Record<Exclude<SpotType, 'crate'>, (k: Style) => Sculpt> = {
  counter: k => block(new Sculpt(), k),
  board: k => block(new Sculpt(), k).box(0.78, 0.07, 0.6, { p: [0, 0.925, 0.03], c: '#d9a463' }, 0.03).ring(0.05, 0.014, { p: [0.33, 0.96, -0.2], r: [1.57, 0, 0], c: '#8a5a2c' }).box(0.05, 0.05, 0.2, { p: [0.36, 0.985, 0.2], r: [0, 0.2, 0], c: '#c9313f' }, 0.02).box(0.09, 0.02, 0.28, { p: [0.31, 0.98, -0.03], r: [0, 0.2, 0], c: '#e4ebf0', g: 0.9 }, 0.008),
  pot: () => stove(new Sculpt()).turn([[0, 0.9], [0.32, 0.9], [0.37, 0.95], [0.37, 1.27], [0.4, 1.29], [0.4, 1.32], [0.34, 1.32], [0.33, 1.0], [0, 0.98]], { c: '#2f6fb3', g: 0.7 }).ring(0.375, 0.022, { p: [0, 1.31, 0], r: [1.57, 0, 0], c: '#f4eee2', g: 0.6 }).ring(0.08, 0.025, { p: [0.42, 1.16, 0], r: [0, 0, 0], c: '#f4eee2', g: 0.5 }).ring(0.08, 0.025, { p: [-0.42, 1.16, 0], c: '#f4eee2', g: 0.5 }),
  pan: () => stove(new Sculpt(), '#5b4038').turn([[0, 0.91], [0.33, 0.91], [0.42, 1.03], [0.43, 1.05], [0.39, 1.04], [0.31, 0.96], [0, 0.96]], { c: '#2b2730', g: 0.5 }).pill(0.035, 0.36, { p: [0.36, 1.06, 0.4], r: [1.45, 0, -0.75], c: '#c9313f', g: 0.3 }),
  oven: () => { const s = new Sculpt({ c: '#b5503c', f: 0 }).box(0.97, 0.66, 0.97, { p: [0, 0.34, 0] }, 0.1).cyl(0.4, 0.42, 0.05, { p: [0, 0.68, 0], c: '#ff7a22', e: 1 }).ring(0.42, 0.115, { p: [0, 0.78, 0], r: [1.57, 0, 0], s: [1, 1, 1.5], c: '#c4604a' }); for (let i = 0; i < 9; i++) s.box(0.26, 0.11, 0.05, { p: [-0.3 + (i % 3) * 0.3, 0.14 + Math.floor(i / 3) * 0.17, 0.47], c: i % 2 ? '#c96a52' : '#9c4030' }, 0.03); for (let i = 0; i < 6; i++) s.ball(0.07, { p: [Math.sin(i) * 0.26, 0.7, Math.cos(i) * 0.26], c: '#ffb13d', e: 1 }, 7); return s.eyes(0.2, 0.6, 0.47, 0.085, [0, 0.7]); },
  plates: k => { const s = block(new Sculpt(), k); for (let i = 0; i < 5; i++) s.turn([[0, 0], [0.24, 0.005], [0.38, 0.05], [0.4, 0.07], [0.3, 0.05], [0, 0.03]], { p: [Math.sin(i * 2) * 0.02, 0.9 + i * 0.042, Math.cos(i * 3) * 0.02], c: i % 2 ? '#c9313f' : '#fbf6ea', g: 0.7 }); return s.ring(0.345, 0.016, { p: [0, 1.135, 0], r: [1.57, 0, 0], c: '#c9313f', g: 0.6 }).ring(0.2, 0.01, { p: [0, 1.105, 0], r: [1.57, 0, 0], c: '#c9313f', g: 0.6 }); },
  hatch: k => { const s = block(new Sculpt(), k).box(0.86, 0.03, 1.04, { p: [0, 0.905, 0], c: '#c92f3f', f: 0.9 }, 0.015).box(0.86, 0.34, 0.03, { p: [0, 0.76, 0.52], c: '#c92f3f', f: 0.9 }, 0.015); for (let i = 0; i < 2; i++) for (const q of [-1, 1]) s.box(0.3, 0.02, 0.09, { p: [0.1 * q, 0.925, 0.12 - i * 0.24], r: [0, 0.7 * q, 0], c: '#ffd34d', e: 0.35 }, 0.01); for (let i = 0; i < 6; i++) s.ball(0.035, { p: [-0.36 + i * 0.145, 0.59, 0.53], c: '#ffd34d', g: 0.7 }, 7); return s; },
  bin: () => { const s = new Sculpt({ c: '#5f7f78', g: 0.4 }).cyl(0.41, 0.34, 0.78, { p: [0, 0.39, 0] }).ring(0.41, 0.04, { p: [0, 0.77, 0], r: [1.57, 0, 0] }).cyl(0.37, 0.37, 0.03, { p: [0, 0.77, 0], c: '#1d1420', g: 0 }).cyl(0.42, 0.44, 0.07, { p: [0, 1.0, -0.22], r: [-0.75, 0, 0] }).ring(0.07, 0.025, { p: [0, 1.1, -0.3], c: '#3e5852' }).ring(0.375, 0.02, { p: [0, 0.28, 0], r: [1.57, 0, 0], c: '#3e5852' }); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; s.cone(0.05, 0.13, { p: [Math.sin(a) * 0.39, 0.85, Math.cos(a) * 0.39], c: '#fffbea', g: 0.6 }, 6); } return s.eyes(0.13, 0.56, 0.36, 0.085, [0, 0.4]); },
};
const crate = () => model('spot:crate', () => { const s = new Sculpt({ c: '#a9713d' }); s.box(0.86, 0.08, 0.86, { p: [0, 0.05, 0], c: '#7a4c28' }).box(0.84, 0.05, 0.84, { p: [0, 0.6, 0], c: '#3b2418' }); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { const y = 0.14 + i * 0.21, c = (i + (q > 0 ? 1 : 0)) % 2 ? '#b98048' : '#9a6434'; s.box(0.96, 0.17, 0.07, { p: [0, y, 0.45 * q], r: [0, 0, 0.02 * (i - 1.5)], c }, 0.02).box(0.07, 0.17, 0.96, { p: [0.45 * q, y, 0], r: [0.02 * (i - 1.5), 0, 0], c }, 0.02); } for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(0.1, 0.92, 0.1, { p: [0.45 * a, 0.46, 0.45 * b], c: '#7a4c28' }, 0.02); return s.build(0.012); });

/** One station: stove, crate, counter and so on. It can shake and jump. */
export class SpotView {
  root = new THREE.Group(); private peek: THREE.Mesh[] = []; private fire: THREE.Mesh[] = []; private soup: THREE.Mesh | null = null; private inner = new THREE.Group(); s: Spot;
  constructor(s: Spot, style: Style, look: string) {
    this.s = s; this.root.add(this.inner); this.inner.add(mesh(s.type === 'crate' ? crate() : model(`spot:${s.type}:${look}`, () => MAKE[s.type as 'counter'](style).build(0.01))));
    if (s.type === 'crate') for (let i = 0; i < 3; i++) { const m = mesh(food(s.food as Food, 'raw'), true); m.scale.setScalar(s.food === 'goose' ? 0.62 : s.food === 'cabbage' ? 0.62 : 0.78); m.position.set([-0.2, 0.2, 0][i], 0.5, [-0.12, -0.12, 0.2][i]); m.rotation.y = [0.3, -0.3, 0][i]; if (s.food === 'goose' && i < 2) continue; if (s.food === 'cabbage' && i === 2) continue; this.peek.push(m); this.inner.add(m); }
    if (s.type === 'pot') { this.soup = mesh(model('soup', () => new Sculpt({ c: '#8fc7d8', g: 0.9 }).cyl(0.335, 0.335, 0.02, {}, 20).build(0)), true, false); this.soup.position.y = 1.2; this.inner.add(this.soup); }
  }
  update(t: number, step: number, ox: number, oz: number) {
    const s = this.s, k = s.hop, e = 1 - k, q = e * e * (3 - 2 * e), x = k ? s.fx + (s.x - s.fx) * q : s.x, z = k ? s.fz + (s.z - s.fz) * q : s.z; this.root.position.set(x - ox, k ? Math.sin(e * 3.14) * 2.6 : 0, z - oz); this.inner.rotation.y = k ? q * 6.283 : 0; if (!step) return;
    this.inner.rotation.z = s.shake ? Math.sin(t * 45) * 0.07 : 0; this.inner.position.y = s.shake ? Math.abs(Math.sin(t * 31)) * 0.07 : 0; const hot = s.item && !s.fire && s.type !== 'counter' && s.type !== 'board', b = hot ? 1 + Math.sin(t * 9 + s.id) * 0.018 : 1; this.inner.scale.set(b, 2 - b, b);
    this.peek.forEach((m, i) => { m.position.y = 0.46 + Math.max(0, Math.sin(t * (1.1 + i * 0.23) + s.id * 1.7 + i * 2)) * 0.2; m.rotation.z = Math.sin(t * 3 + i * 2 + s.id) * 0.08; }); if (this.soup) { this.soup.visible = !!s.item; this.soup.position.y = 1.16 + Math.sin(t * 12) * 0.01; }
    if (s.fire && !this.fire.length) for (let i = 0; i < 5; i++) { const m = mesh(flame(), true, false); m.position.set(Math.sin(i * 1.26) * 0.27, 0.9, Math.cos(i * 1.26) * 0.27); this.fire.push(m); this.root.add(m); } this.fire.forEach((m, i) => { m.visible = !!s.fire; const g = Math.min(1, s.fire) * (1 - s.douse * 0.5); m.scale.set(2.4 * g, (3 + Math.sin(t * 15 + i * 2)) * g, 2.4 * g); });
  }
}
export { plateModel };
