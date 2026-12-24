import * as THREE from 'three';
import { FOODS, T } from '../sim/data.ts';
import type { Step } from '../sim/guide.ts';
import { alive, heats, type Ev, type Kitchen, type SpotType } from '../sim/kitchen.ts';
import { boil, mesh } from './clay.ts';
import { COLORS, CookView } from './cooks.ts';
import { ItemView } from './foods.ts';
import { Bits, Marks } from './fx.ts';
import { Guests, Queen } from './guests.ts';
import { pizza } from './icons.ts';
import { Room } from './rooms.ts';
import { SHELF, SpotView } from './spots.ts';

const FPS = 14;
/** The height at which a frame or a light lies on a station. */
const TOP: Record<SpotType, number> = { counter: 0.92, board: 0.97, pot: 1.33, pan: 1.07, oven: 0.95, plates: 1.15, hatch: 0.95, bin: 1.05, crate: 0.94 };
/** Shows one kitchen. Places move smoothly, poses change 14 times per second like in a stop-motion film. */
export class Stage {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(27, 1.6, 1, 120); root = new THREE.Group(); room: Room; guests: Guests; queen: Queen | null = null; bits = new Bits(); private marks = new Marks(); private spots: SpotView[]; private cooks: CookView[]; private items = new Map<number, ItemView>(); private from = new Map<object, { x: number; y: number; z: number }>(); private k: Kitchen; private ox: number; private oz: number; private t = 0; private stepped = -1; private shake = 0; private base = new THREE.Vector3(); private target = new THREE.Vector3(); private aspect = 0; private colors: string[]; private puddles: THREE.InstancedMesh; private key: THREE.DirectionalLight; private lamps: THREE.PointLight[] = []; private frame = 0; calm = false; private topRoom = 0;
  constructor(k: Kitchen, looks: { char: number; seat: number }[], shadows = 2048) {
    this.colors = looks.map(l => COLORS[l.seat]); this.k = k; this.ox = (k.w - 1) / 2; this.oz = (k.h - 1) / 2; this.room = new Room(k.level); const T0 = this.room.theme; this.guests = new Guests(this.room.hatch, -this.oz - 1.75); this.scene.background = new THREE.Color(T0.sky); this.scene.fog = new THREE.Fog(T0.sky, 34, 75); this.scene.add(this.root);
    this.spots = k.spots.map(s => new SpotView(s, T0.style, k.level.look)); this.cooks = k.cooks.map((_, i) => new CookView(looks[i].char, COLORS[looks[i].seat])); this.root.add(this.room.root, this.guests.root, this.bits.mesh, this.marks.mesh, ...this.spots.map(s => s.root), ...this.cooks.map(c => c.root)); if (k.has('queen')) { this.queen = new Queen(this.room.hatch, -this.oz - 1.75); this.root.add(this.queen.root); }
    this.key = new THREE.DirectionalLight(T0.key, 3.1 * T0.dark); this.key.position.set(-7, 15, 6.5); this.key.castShadow = shadows > 0; this.key.shadow.mapSize.set(shadows || 512, shadows || 512); const c = this.key.shadow.camera, q = Math.max(k.w, k.h) / 2 + 3.2; c.left = -q - 1; c.right = q + 1; c.top = q - 0.5; c.bottom = -q + 0.5; c.near = 1; c.far = 36; this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.035; this.key.shadow.radius = 5; this.scene.add(this.key, this.key.target, new THREE.HemisphereLight(T0.fill, '#5a3040', 1.25 * T0.dark));
    for (const p of this.room.candles.slice(0, 2)) { const l = new THREE.PointLight('#ff9a3d', 14, 9, 1.8); l.position.copy(p).add(new THREE.Vector3(0, 0.3, 1)); this.lamps.push(l); this.root.add(l); }
    this.puddles = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8fd3e6', roughness: 0.08, transparent: true, opacity: 0.6, depthWrite: false }), 14); this.puddles.count = 0; this.puddles.frustumCulled = false; this.root.add(this.puddles);
    this.remember();
  }
  private ground(x: number, z: number) { return this.k.tile(x, z) === '~' ? -0.24 + this.k.tide * 0.12 : 0; }
  /** Call before each step of the rules, so pictures between two steps are smooth. */
  remember() { for (const c of this.k.cooks) this.from.set(c, { x: c.x, y: 0, z: c.z }); for (const i of this.k.items) this.from.set(i, { x: i.x, y: i.y, z: i.z }); }
  private place(o: { x: number; z: number; y?: number }, a: number) { const f = this.from.get(o); if (!f || Math.hypot(f.x - o.x, f.z - o.z) > 1) return { x: o.x - this.ox, y: o.y ?? 0, z: o.z - this.oz }; return { x: f.x + (o.x - f.x) * a - this.ox, y: f.y + ((o.y ?? 0) - f.y) * a, z: f.z + (o.z - f.z) * a - this.oz }; }
  update(a: number, dt: number) {
    const k = this.k; this.t += dt; const n = Math.floor(this.t * FPS), step = n !== this.stepped ? Math.min(0.2, (n - this.stepped) / FPS) : 0; if (step) { this.stepped = n; this.frame++; if (this.frame % 3 === 0) boil.value.set((this.frame * 0.37) % 1, (this.frame * 0.61) % 1, (this.frame * 0.23) % 1); } const t = n / FPS;
    this.room.update(t, dt, k.tide); const mood = [0, 1, 2, 3, 4, 5].map(g => { const o = k.orders.filter(o => o.guest === g).sort((x, y) => x.left - y.left)[0]; return o ? o.left / o.total : null; }); this.guests.update(t, step, mood); this.queen?.update(this.t, dt, step, k.peck && { x: k.peck.x - this.ox, z: k.peck.z - this.oz, t: k.peck.t }, k.fed);
    this.cooks.forEach((v, i) => { const c = k.cooks[i], p = this.place(c, a); this.aim(i); v.update(c, p.x, p.z, t, dt, step, this.ground(c.x, c.z)); if (this.happy && step) { v.pose(t + i * 0.13, step, 0, { cheer: true }); v.root.rotation.y = Math.sin(t * 2 + i) * 0.5; } if (c.dash > 0 && step) this.bits.burst(p.x, 0.1, p.z, { n: 2, col: ['#fff3df'], size: 0.09, speed: 0.7, up: 0.8, g: 0.5, life: 0.35, grow: 1 }); });
    for (const s of this.spots) s.update(t, step, this.ox, this.oz); this.marks.begin(); const seen = this.frame + 1, loot = new Map(k.items.flatMap(i => (i.loot ? [[i.loot, i] as const] : [])));
    for (const i of k.items) {
      let v = this.items.get(i.id); if (!v) { v = new ItemView(i); this.items.set(i.id, v); this.root.add(v.root); } v.seen = seen + 1e6; const p = this.place(i, a); let y = p.y, yaw: number | null = null, sc = 1;
      if (i.at === 'spot') { const s = k.grid[Math.round(i.z)]?.[Math.round(i.x)]; const sv = s && this.spots[s.id]; if (s && sv) { const [h, z] = SHELF[s.type]; p.x = sv.root.position.x; p.z = sv.root.position.z; y = sv.root.position.y + h; sc = z; yaw = i.food === 'dough' && s.type === 'board' ? 0 : 0; } }
      else if (i.at === 'hand') { const c = k.cooks.find(c => c.hold === i), cv = c && this.cooks[c.i]; if (c && cv) { yaw = cv.root.rotation.y; p.x = cv.root.position.x + Math.sin(yaw) * 0.56; p.z = cv.root.position.z + Math.cos(yaw) * 0.56; y = 0.64 + cv.root.position.y; sc = i.kind === 'food' && i.food === 'goose' ? 0.85 : 1; } } else if (i.at === 'floor') y = this.ground(i.x, i.z); const carrier = loot.get(i); if (carrier) { const g = this.items.get(carrier.id); if (g) { yaw = g.root.rotation.y; p.x = g.root.position.x + Math.sin(yaw) * 0.55; p.z = g.root.position.z + Math.cos(yaw) * 0.55; y = 0.75; sc = 0.8; } }
      v.update(i, p.x, y, p.z, t, dt, step, yaw); v.root.scale.setScalar(sc); if (carrier) v.root.visible = true;
      if (alive(i) && i.at === 'hand') { const q = 1 - i.calm / FOODS[i.food].grip; if (q < 0.55 && i.calm > 0) this.marks.put(p.x, 1.75, p.z, 0, q, q < 0.25 ? '#ff4433' : '#ffb42e', 0.5); } if (i.loot) this.marks.put(p.x, 1.75, p.z, 1, 0, '#ff5a4d', 0.6);
    }
    for (const [id, v] of this.items) if (v.seen !== seen + 1e6) { this.root.remove(v.root); this.items.delete(id); }
    for (const s of k.spots) { const i = s.item, x = s.x - this.ox, z = s.z - this.oz; if (s.fire) { if (s.douse) this.marks.put(x, 2.1, z, 0, s.douse / T.douse, '#7fd4ff'); if (step && this.frame % 3 === 0) this.bits.burst(x, 1.3, z, { n: 1, col: ['#4a4048', '#6a5c62'], size: 0.15, speed: 0.4, up: 1.6, g: -0.6, life: 1.3, grow: 2 }); continue; } if (s.hop || !i) { if (s.shake) this.marks.put(x, 1.75, z, 1, 0, '#ffc933'); continue; } if (s.shake) this.marks.put(x, 2.3, z, 1, 0, '#ffc933'); if (i.kind !== 'food') continue;
      if (heats(s.type)) { if (i.stage === 'raw' || i.stage === 'cut') this.marks.put(x, 1.9, z, 0, s.heat / FOODS[i.food].cook, '#ffb42e'); else if (i.stage === 'done') { const late = s.over / T.burn; if (late > 0.5) { if (Math.sin(this.t * (10 + late * 16)) > -0.3) this.marks.put(x, 1.95, z, 1, 0, '#ff4433', 0.62 + late * 0.2); } else this.marks.put(x, 1.95, z, 2, 0, '#8be36b'); } if (step && this.frame % 4 === s.id % 4 && i.stage !== 'burnt') this.bits.burst(x, 1.4, z, { n: 1, col: ['#fff7ec'], size: 0.09, speed: 0.25, up: 1.2, g: -0.3, life: 0.9, grow: 1.6 }); }
      else if (s.type === 'board' && i.stage === 'raw' && i.cut > 0) this.marks.put(x, 1.85, z, 0, i.cut / T.chop, '#8be36b'); }
    k.cooks.forEach((_, i) => this.goal(i)); if (this.happy) this.marks.begin(); this.marks.end(); this.bits.update(dt); const m = new THREE.Matrix4(); this.puddles.count = k.puddles.length; k.puddles.forEach((p, i) => { const s = p.r * Math.min(1, p.t); m.makeScale(s, 1, s * 0.9).setPosition(p.x - this.ox, 0.015, p.z - this.oz); this.puddles.setMatrixAt(i, m); }); this.puddles.instanceMatrix.needsUpdate = true;
    if (this.pie) { const e = Math.abs(Math.sin(t * 4)); this.pie.position.set(this.room.hatch, 1 + e * 0.35, 1.6 - this.oz); this.pie.rotation.set(0.55, Math.sin(t * 2) * 0.35, Math.sin(t * 3) * 0.12); } if (this.happy && step && this.frame % 3 === 0) this.bits.burst((Math.random() - 0.5) * this.k.w, 6, (Math.random() - 0.5) * this.k.h, { n: 3, col: ['#ffd34d', '#ff5a4d', '#8be36b', '#7fd4ff', '#fff'], size: 0.09, speed: 1, up: 0.2, g: 2, life: 2.6 }); this.lamps.forEach((l, i) => (l.intensity = 13 + Math.sin(t * 11 + i * 3) * 2)); this.root.rotation.set(k.lean.z * 0.1, 0, -k.lean.x * 0.11); this.shake = Math.max(0, this.shake - dt * 2.2); const e = this.calm ? 0 : this.shake * this.shake * 0.35; this.cam.position.copy(this.base).add(new THREE.Vector3(Math.sin(this.t * 61) * e, Math.sin(this.t * 53) * e, 0)); this.cam.lookAt(this.target);
  }
  /** Moves the camera so the whole kitchen fits below the orders. `top` and `foot`: how much of the height the menus need. */
  fit(aspect: number, top = 0.16, foot = 0.05, side = 0) {
    const key = top + side * 10; if (Math.abs(aspect - this.aspect) < 1e-4 && this.topRoom === key) return; this.aspect = aspect; this.topRoom = key; const c = this.cam, W = this.k.w / 2 + 0.55, z0 = -this.oz - 1.2, z1 = this.oz + 0.75, pts = [[-W, 2.75, z0], [W, 2.75, z0], [-W, 0, z1], [W, 0, z1]].map(p => new THREE.Vector3(...p as [number, number, number])), dir = new THREE.Vector3(0, Math.sin(0.93), Math.cos(0.93)); let d = 26, tz = 0; c.aspect = aspect; c.updateProjectionMatrix();
    for (let i = 0; i < 40; i++) { this.target.set(0, 0, tz); this.base.copy(dir).multiplyScalar(d).add(this.target); c.position.copy(this.base); c.lookAt(this.target); c.updateMatrixWorld(); const q = pts.map(p => p.clone().project(c)), x = Math.max(...q.map(p => Math.abs(p.x))) / (1 - side), hi = Math.max(...q.map(p => p.y)), lo = Math.min(...q.map(p => p.y)), H = 2 - 2 * top - 2 * foot, need = Math.max(x / 0.97, (hi - lo) / H); d *= 1 + (need - 1) * 0.6; tz -= ((hi + lo) / 2 - (foot - top)) * d * 0.2; }
    // Room for the menu card on the left.
    if (side) { const x = -side * d * Math.tan((c.fov * Math.PI) / 360) * aspect * 1.5; this.target.x = x; this.base.x = x; }
  }
  /** A slow, low camera for the title page and the ending. */
  cine(t: number, aspect: number, close = false) { this.aspect = 0; const a = Math.sin(t * 0.09) * 0.45, c = this.cam; c.aspect = aspect; c.updateProjectionMatrix(); if (close) { this.base.set(Math.sin(a) * 7 + this.room.hatch, 6.6, 9.5); this.target.set(this.room.hatch, 0.9, -this.oz); } else { this.base.set(Math.sin(a) * 9 + 1, 8.4, 12.5 + Math.cos(a) * 2); this.target.set(-1.5, 0.2, 0.6); } c.position.copy(this.base); c.lookAt(this.target); }
  private happy = false;
  cheer(on: boolean) { this.happy = on; }
  /** The pizza arrives. */
  party() { this.pie = mesh(pizza(), true); this.pie.scale.setScalar(1.6); this.root.add(this.pie); this.on({ k: 'serve', x: this.room.hatch + this.ox, z: 1 }); }
  private pie: THREE.Mesh | null = null; private aims: THREE.Mesh[] = []; private glows: THREE.Mesh[] = [];
  /** Where every cook should go next, and whether they are there already. */
  goals: { step: Step; there: boolean }[] = [];
  /** An arrow above the next place in the player's colour, and a light on it. */
  private goal(i: number) {
    let m = this.glows[i]; if (!m) { m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.colors[i], transparent: true, depthWrite: false })); m.renderOrder = 1; this.glows[i] = m; this.root.add(m); }
    const g = this.goals[i], o = g?.step.spot ?? g?.step.item, s = g?.step.spot; m.visible = !!o && !!g.step.b && !this.happy && !(s && s.hop) && !(g.step.item && g.step.item.at !== 'floor'); if (!m.visible || !o) return;
    const x = o.x - this.ox, z = o.z - this.oz, beat = Math.sin(this.t * 6), y = s ? TOP[s.type] : 0.04; m.position.set(x, y + i * 0.004, z); m.scale.setScalar(s ? 0.98 : 0.8); (m.material as THREE.MeshBasicMaterial).opacity = 0.42 + beat * 0.22;
    const same = this.goals.slice(0, i).filter(q => q.step.b && (q.step.spot ?? q.step.item) === o).length; if (!g.there) this.marks.put(x, y + 0.5 + (s && heats(s.type) && s.item ? 1.2 : 0) + same * 0.8 + Math.abs(beat) * 0.25, z, 3, 0, this.colors[i], 0.85);
  }
  /** A frame in the player's colour around whatever the first button would use. */
  private aim(i: number) {
    const c = this.k.cooks[i]; let m = this.aims[i]; if (!m) { const s = new THREE.Shape(), q = (r: number, o: THREE.Path) => { o.moveTo(-r, -r); o.lineTo(r, -r); o.lineTo(r, r); o.lineTo(-r, r); o.closePath(); }; q(0.5, s); const hole = new THREE.Path(); q(0.4, hole); s.holes.push(hole); m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.colors[i], transparent: true, opacity: 0.95, depthWrite: false })); m.renderOrder = 2; this.aims[i] = m; this.root.add(m); }
    const f = c.item && !(c.hold && c.spot) ? c.item : null, s = c.spot; m.visible = !this.happy && c.stun <= 0 && (!!f || (!!s && !s.hop)); if (f) { m.position.set(f.x - this.ox, 0.03, f.z - this.oz); m.scale.setScalar(0.75); m.rotation.y = this.t * 2; } else if (s) { m.position.set(s.x - this.ox, TOP[s.type] + 0.02, s.z - this.oz); m.scale.setScalar(1 + Math.sin(this.t * 7) * 0.02); m.rotation.y = 0; }
  }
  /** Where a place in the kitchen is on the screen, 0 to 1. */
  screen(x: number, y: number, z: number) { const v = new THREE.Vector3(x - this.ox, y, z - this.oz).applyMatrix4(this.root.matrixWorld).project(this.cam); return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 }; }
  /** The place above a cook's head or below the feet on the screen. */
  at(i: number, low: boolean) { const p = this.cooks[i].root.position; return this.screen(p.x + this.ox, low ? 0 : 1.95, p.z + this.oz + (low ? 0.62 : 0)); }
  on(e: Ev) {
    const x = e.x - this.ox, z = e.z - this.oz, f = e.food ? FOODS[e.food].col : '#fff3df', B = (y: number, o: Parameters<Bits['burst']>[3]) => this.bits.burst(x, y, z, o);
    switch (e.k) {
      case 'chop': B(1.1, { n: 4, col: [f, '#fff3df'], size: 0.05, speed: 2, up: 2.6 }); break;
      case 'cut': B(1.1, { n: 14, col: [f, '#fff3df'], size: 0.07, speed: 2.6, up: 3.6 }); break;
      case 'whack': B(0.4, { n: 12, col: ['#ffd34d', '#fff', f], size: 0.08, speed: 4, up: 3 }); this.shake = Math.max(this.shake, 0.35); break;
      case 'escape': case 'pop': B(0.5, { n: 10, col: [f], size: 0.07, speed: 2.6, up: 3 }); break;
      case 'burst': B(1, { n: 18, col: ['#a9713d', f, '#7a4c28'], size: 0.08, speed: 3.4, up: 4.4 }); break;
      case 'order': this.guests.ask(this.k.orders.at(-1)?.guest ?? 0); break;
      case 'dig': B(0.1, { n: 12, col: ['#7a5a40', '#5c4230'], size: 0.09, speed: 1.6, up: 3 }); break;
      case 'bite': case 'ram': B(0.5, { n: 12, col: ['#ff5a4d', '#fff'], size: 0.08, speed: 3.4, up: 3 }); this.shake = Math.max(this.shake, 0.5); break;
      case 'flop': B(0.1, { n: 5, col: ['#8fd3e6', '#dff4f7'], size: 0.06, speed: 1.8, up: 2.4 }); break;
      case 'fire': B(1, { n: 22, col: ['#ff7a22', '#ffd34d', '#4a4048'], size: 0.12, speed: 2.4, up: 4, g: 3, life: 0.9 }); this.shake = Math.max(this.shake, 0.5); break;
      case 'out': B(1, { n: 16, col: ['#e8e4ea', '#bdb4c0'], size: 0.16, speed: 1.4, up: 2, g: -0.5, life: 1, grow: 1.5 }); break;
      case 'done': B(1.4, { n: 8, col: ['#ffe07a', '#fff'], size: 0.06, speed: 1.6, up: 2.6, g: 3 }); break;
      case 'serve': this.guests.joy(this.k.lastGuest); B(1.3, { n: 34, col: ['#ffd34d', '#ff5a4d', '#8be36b', '#7fd4ff', '#fff'], size: 0.09, speed: 3.6, up: 6, life: 1.2 }); break;
      case 'hop': B(0.1, { n: 14, col: ['#d8c6ac', '#fff3df'], size: 0.13, speed: 2.6, up: 1.4, g: 1, life: 0.6, grow: 1 }); this.shake = Math.max(this.shake, 0.5); break;
      case 'peck': B(0.2, { n: 34, col: ['#f4eee2', '#ffd34d', '#d8c6ac'], size: 0.14, speed: 5.5, up: 4 }); this.shake = 1.3; break;
      case 'eat': B(0.5, { n: 14, col: [f, '#fff3df'], size: 0.08, speed: 2.4, up: 3 }); break;
      case 'goose': case 'left': case 'steal': B(0.6, { n: 16, col: ['#fff', '#f4eee2'], size: 0.09, speed: 2.4, up: 2.6, g: 2.4, life: 1.2 }); break;
      case 'plate': case 'catch': B(1, { n: 8, col: ['#ffe07a', f], size: 0.06, speed: 1.8, up: 2.4 }); break;
      case 'land': case 'thud': case 'fall': B(0.1, { n: 7, col: ['#fff3df', f], size: 0.07, speed: 1.8, up: 1.6 }); break;
      case 'bin': B(1, { n: 8, col: ['#5f7f78', '#2a2224'], size: 0.07, speed: 1.6, up: 2.6 }); break;
    }
  }
  dispose() { this.room.dispose(); this.bits.dispose(); this.marks.dispose(); this.queen?.dispose(); this.cooks.forEach(c => c.dispose()); for (const m of [...this.aims, ...this.glows]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.puddles.geometry.dispose(); (this.puddles.material as THREE.Material).dispose(); this.puddles.dispose(); this.key.shadow.map?.dispose(); this.key.dispose(); }
}
