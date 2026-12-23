import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../sim/math.ts';
import type { Ev, Race, Racer } from '../sim/race.ts';
import { GHOSTS, RUNES } from '../sim/data.ts';
import { Fx } from './fx.ts';
import { G, ink } from './ink.ts';
import { thing } from './models.ts';
import { Rider } from './racerview.ts';
import { onRoad, World } from './world.ts';

interface Snap { dist: number; x: number; h: number; yaw: number; leg: number }
const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4(), R1 = M(), UP = new THREE.Vector3(0, 1, 0);
const DRIFT_COL = [['#fff3dc'], ['#4cc9f0', '#ffffff'], ['#ffb703', '#ff4d2e'], ['#ff2e88', '#b48cff', '#ffffff']];

class Actor {
  rider: Rider; prev: Snap; cur: Snap; pos = V(); mat = M(); shadow: THREE.Mesh; duck: THREE.Mesh; jar: THREE.Mesh; jarB: THREE.Mesh; cloud = new THREE.Group(); bolt: THREE.Mesh; comet: THREE.Mesh; comet2: THREE.Mesh; flames: THREE.Mesh[]; scale = 1; squash = 0; duckK = 0; look = 0; lookT = 0; flash = 0; foot = 0; tag: THREE.Mesh;
  r: Racer; constructor(r: Racer, scene: THREE.Scene) { this.r = r;
    this.rider = new Rider(r.e.ghost, r.e.ride); this.rider.root.matrixAutoUpdate = false; scene.add(this.rider.root); this.prev = this.snap(); this.cur = this.snap();
    const add = (id: string, m: THREE.Material) => { const o = new THREE.Mesh(thing(id), m); o.matrixAutoUpdate = false; o.frustumCulled = false; o.visible = false; scene.add(o); return o; };
    this.shadow = add('disc', ink({ tint: '#150728', alpha: 0.66, line: 0, glow: 1 })); this.shadow.visible = true;
    this.duck = add('duck', ink()); this.jar = add('jar', ink({ alpha: 0.24, tint: '#c9fff4', glow: 0.8, side: THREE.DoubleSide })); this.jarB = add('jarBase', ink());
    this.comet = add('comet', ink({ tint: '#ff4d2e', glow: 1, alpha: 0.5 })); this.comet2 = add('comet', ink({ tint: '#ffd23f', glow: 1, alpha: 0.35 })); this.tag = add('ring', ink({ tint: GHOSTS[r.e.ghost].color, glow: 1 }));
    this.flames = [0, 1].map(() => add('flame', ink({ line: 0.8 })));
    this.cloud.add(new THREE.Mesh(thing('cloud'), ink())); this.bolt = new THREE.Mesh(thing('bolt'), ink()); this.bolt.position.y = -1.2; this.cloud.add(this.bolt); this.cloud.matrixAutoUpdate = false; this.cloud.visible = false; scene.add(this.cloud);
  }
  snap(): Snap { const r = this.r; return { dist: r.dist, x: r.x, h: r.h, yaw: r.a, leg: r.leg }; }
  tick() { this.prev = this.cur; this.cur = this.snap(); if (this.r.warp) this.prev = this.cur; }
}

export interface Cam { cam: THREE.PerspectiveCamera; yaw: number; h: number; x: number; shake: number; speed: number; roll: number; tiny: number; fov: number; cut: number; back: number }
export class RaceView {
  world: World; actors: Actor[]; fx: Fx; cams: Cam[] = []; time = 0; motion = 1; ghostRun: { rider: Rider; at: (t: number) => number[] | null } | null = null;
  private puddles: THREE.InstancedMesh; private moths: { b: THREE.InstancedMesh; w: THREE.InstancedMesh }; private waves: THREE.Mesh[] = []; private drops: THREE.InstancedMesh[]; private dropShadow: THREE.InstancedMesh; private candle: THREE.Mesh; private rings: { m: THREE.Mesh; t: number; max: number; size: number }[] = []; private dark = 0; private bolts: { m: THREE.Mesh; t: number }[] = [];

  race: Race; constructor(race: Race, id: string, detail: number, views: number) { this.race = race;
    this.world = new World(id, race.track, detail); const sc = this.world.scene;
    this.actors = race.racers.map(r => new Actor(r, sc)); this.fx = new Fx(sc);
    for (let i = 0; i < views; i++) this.cams.push({ cam: new THREE.PerspectiveCamera(70, 1, 0.3, 900), yaw: 0, h: 0, x: 0, shake: 0, speed: 0, roll: 0, tiny: 0, fov: 70, cut: 0, back: 6.6 });
    this.puddles = this.pool('puddle', 40); this.moths = { b: this.pool('mothBody', 24), w: this.pool('wing', 48) }; this.moths.w.material = ink({ side: THREE.DoubleSide });
    this.drops = [0, 1, 2, 3].map(i => this.pool('drop' + i, 30)); this.dropShadow = this.pool('disc', 60); this.dropShadow.material = ink({ tint: '#ff2e2e', alpha: 0.6, line: 0, glow: 1 });
    this.candle = new THREE.Mesh(thing('candle'), ink()); this.candle.matrixAutoUpdate = false; this.candle.visible = false; sc.add(this.candle);
    const wg = this.waveGeo(); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(wg, ink({ side: THREE.DoubleSide })); m.matrixAutoUpdate = false; m.visible = false; m.frustumCulled = false; sc.add(m); this.waves.push(m); }
  }
  private pool(id: string, n: number) { const m = this.world.inst(thing(id), ink(), n); m.count = 0; return m; }
  private waveGeo() {
    const prof = [[1.6, 0], [0.9, 0.6], [0.4, 1.5], [0.3, 2.3], [-0.1, 2.9], [-0.8, 3.1], [-1.3, 2.7], [-1.3, 2.3], [-0.8, 2.5], [-0.5, 2.1], [-0.6, 1.2], [-1.2, 0]], p: number[] = [], c: number[] = [], N = 16; const A = new THREE.Color('#19b5fe'), B = new THREE.Color('#ffffff'), D = new THREE.Color('#0b63c9');
    for (let i = 0; i < N; i++) for (let j = 0; j < prof.length - 1; j++) { const q = (u: number, k: number) => { const x = (u / N - 0.5) * 2, h = 0.82 + 0.18 * Math.sin(u * 1.7); return [x, prof[k][1] * h, prof[k][0] + Math.sin(u * 2.1) * 0.25]; }; const k = j >= 4 && j <= 8 ? B : (i + j) % 3 ? A : D; for (const [u, v] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { p.push(...q(u, v)); c.push(k.r, k.g, k.b, 0.35); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.computeVertexNormals(); return g;
  }

  tick() { for (const a of this.actors) a.tick(); }

  ring(at: THREE.Vector3, size: number, color: string, max = 0.6) { const m = new THREE.Mesh(thing('ring'), ink({ tint: color, glow: 1 })); m.position.copy(at); m.position.y += 0.4; m.scale.setScalar(0.1); this.world.scene.add(m); this.rings.push({ m, t: 0, max, size }); }
  private shake(i: number, k: number) { const h = this.race.racers[i]?.e.human ?? -1; if (h >= 0 && this.cams[h]) this.cams[h].shake = Math.max(this.cams[h].shake, k); }

  /** Turns simulation events into particles, shakes and flashes. */
  onEvent(e: Ev) {
    const a = this.actors[e.r], p = a?.pos.clone(); if (p) p.y += 0.6;
    switch (e.t) {
      case 'hit': if (e.d.k === 'duck') { this.fx.burst(p, { n: 26, col: ['#ffd60a', '#a4e02a', '#19b5fe'], size: 0.4, speed: 9, up: 4 }); this.ring(a.pos, 4, '#ffd60a'); } else { this.fx.burst(p, { n: 22, col: ['#ffe14d', '#ff4d2e', '#ffffff'], shape: 1, size: 0.5, speed: 11, up: 4 }); } a.flash = 1; this.shake(e.r, e.d.k === 'duck' ? 0.4 : 1); break;
      case 'boost': { const c = e.d === 'drift3' ? DRIFT_COL[3] : e.d === 'drift1' ? DRIFT_COL[1] : DRIFT_COL[2]; this.fx.burst(p, { n: 12, col: c, shape: 1, size: 0.32, speed: 8, up: 2 }); break; }
      case 'rune': this.fx.burst(p, { n: 12, col: [RUNES[e.d].color, '#ffffff'], shape: 1, size: 0.34, speed: 7, up: 4 }); break;
      case 'cast': if (e.d.sp === 'quack') { this.ring(a.pos, 26, '#a4e02a', 0.8); this.ring(a.pos, 18, '#19b5fe', 0.8); } else if (e.d.sp === 'switch') { for (const q of [a, this.actors[e.d.to]]) { this.ring(q.pos, 6, '#c63bff'); this.fx.burst(q.pos, { n: 24, col: ['#c63bff', '#ff2e88', '#ffffff'], shape: 1, size: 0.5, speed: 10, up: 4 }); } } else this.ring(a.pos, 5, '#ffffff', 0.4); break;
      case 'jarBreak': this.fx.burst(p, { n: 30, col: ['#c9fff4', '#ffffff', '#7ae7ff'], shape: 1, size: 0.45, speed: 12, up: 5 }); this.shake(e.r, 0.5); break;
      case 'zap': { const m = new THREE.Mesh(thing('bolt'), ink({ glow: 1 })); m.position.copy(a.pos); m.position.y += 6; m.scale.set(4, 7, 4); this.world.scene.add(m); this.bolts.push({ m, t: 0.35 }); this.shake(e.r, 1.2); break; }
      case 'land': this.fx.burst(a.pos, { n: 10, col: [this.world.pal.rim, this.world.pal.accent], size: 0.4, speed: 6, up: 1 }); break;
      case 'thud': this.shake(e.r, 0.5); break;
      case 'wall': if (e.d > 4) { this.fx.burst(p, { n: 8, col: ['#ffe14d', '#ffffff'], shape: 1, size: 0.35, speed: 8, up: 3 }); this.shake(e.r, clamp(e.d / 22, 0.15, 0.7)); } break;
      case 'bump': this.fx.burst(p, { n: 6, col: ['#ffffff', '#ffe14d'], shape: 1, size: 0.3, speed: 7 }); this.shake(e.r, 0.22); this.shake(e.d, 0.22); break;
      case 'smash': this.fx.burst(p, { n: 26, col: ['#c98b4e', '#ffb35c', '#ffffff'], shape: 1, size: 0.6, speed: 14, up: 6 }); this.shake(e.r, 0.5); break;
      case 'crash': { const q = V().setFromMatrixPosition(onRoad(this.race.track, e.d.s, e.d.x, 0.5, 0, R1)); this.fx.burst(q, { n: 14, col: ['#ffffff', this.world.pal.accent], size: 0.7, speed: 10, up: 3 }); break; }
      case 'portal': this.fx.burst(p, { n: 20, col: ['#ff2e88', '#7a1fd6', '#ffffff'], shape: 1, size: 0.5, speed: 9 }); { const h = this.race.racers[e.r].e.human; if (h >= 0 && this.cams[h]) this.cams[h].cut = 1; } break;
      case 'swapped': { const h = this.race.racers[e.r].e.human; if (h >= 0 && this.cams[h]) this.cams[h].cut = 1; break; }
      case 'rankUp': a.lookT = 0.9; break;
      case 'trick': this.fx.burst(p, { n: 14, col: ['#ffe14d', '#ff2e88', '#00d9ff'], shape: 1, size: 0.34, speed: 8, up: 3 }); break;
      case 'candle': this.ring(a.pos, 5, '#ffd23f'); this.fx.burst(p, { n: 20, col: ['#ffd23f', '#ff9f1c'], shape: 1, size: 0.45, speed: 9, up: 5 }); break;
      case 'finish': this.fx.burst(p, { n: 40, col: ['#ff2e88', '#ffe14d', '#00d9ff', '#a4e02a', '#ffffff'], shape: 1, size: 0.45, speed: 15, up: 9, life: 1.4 }); break;
    }
  }

  /** alpha: how far the picture is between two simulation steps. */
  update(alpha: number, dt: number) {
    const race = this.race, t = race.track; this.time += dt; G.uTime.value = this.time; const hex = race.hex?.id;
    this.world.update(this.time, race, race.cfg.mode === 'trial');
    this.dark = damp(this.dark, hex === 'dark' ? 1 : 0, 3, dt); G.uDark.value = this.dark;
    for (const a of this.actors) this.actor(a, alpha, dt, hex === 'tiny');
    if (this.ghostRun) { const q = this.ghostRun.at(race.time), r = this.ghostRun.rider; r.root.visible = !!q; if (q) { onRoad(t, q[0], q[1], q[2], q[3], r.root.matrix); r.root.matrixWorldNeedsUpdate = true; r.pose(q[0] * 0.75, 1, { time: this.time }); } }

    let n = 0; for (const p of race.puddles) if (n < 40) this.puddles.setMatrixAt(n++, onRoad(t, p.s, p.x, 0.02, p.id, R1, Math.min(1, p.age * 4) * Math.min(1, p.ttl * 2))); this.set(this.puddles, n);
    n = 0; race.moths.forEach(m => { if (n >= 24) return; const h = m.h + Math.sin(m.wob) * 0.25, d = m.dist + alpha * 0.78; this.moths.b.setMatrixAt(n, onRoad(t, d, m.x, h, 0, R1, 1.5)); for (const s of [0, 1]) this.moths.w.setMatrixAt(n * 2 + s, onRoad(t, d, m.x, h, 0, R1, 1.5).multiply(new THREE.Matrix4().makeRotationZ(s ? Math.PI - Math.sin(m.wob * 4) * 0.8 : Math.sin(m.wob * 4) * 0.8)).multiply(s ? new THREE.Matrix4().makeRotationX(Math.PI) : new THREE.Matrix4())); n++; if (Math.random() < 0.5) this.fx.burst(V().setFromMatrixPosition(R1), { n: 1, col: ['#ff7a1a', '#ffd23f'], size: 0.28, speed: 1.5, up: 1, life: 0.4 }); }); this.set(this.moths.b, n); this.set(this.moths.w, n * 2);
    this.waves.forEach((m, i) => { const w = race.waves[i]; m.visible = !!w; if (!w) return; const d = w.dist + alpha * 0.83, k = Math.min(1, w.ttl * 2, (5 - w.ttl) * 4 + 0.2); onRoad(t, d, 0, 0, Math.PI, m.matrix, new THREE.Vector3(t.hwAt(d) + 0.4, k, 1)); m.matrixWorldNeedsUpdate = true; if (Math.random() < 0.8) this.fx.burst(V().setFromMatrixPosition(onRoad(t, d, (Math.random() - 0.5) * t.hwAt(d) * 2, 2.6, 0, R1)), { n: 2, col: ['#ffffff', '#7ae7ff'], size: 0.4, speed: 4, up: 3, life: 0.5 }); });
    const dn = [0, 0, 0, 0]; n = 0; for (const d of race.drops) { const h = d.t < 0 ? d.t * d.t * 26 : 0, sq = d.t > 0 && d.t < 0.25 ? 1 - Math.sin(d.t * 12.5) * 0.3 : 1, out = d.t > 2.5 ? (3 - d.t) * 2 : 1; if (n < 60 && d.t < 0) this.dropShadow.setMatrixAt(n++, onRoad(t, d.s, d.x, 0.05, 0, R1, 0.6 + (1.5 + d.t))); if (dn[d.kind] < 30) this.drops[d.kind].setMatrixAt(dn[d.kind]++, onRoad(t, d.s, d.x, h, d.id * 1.7 + (d.t < 0 ? d.t * 2 : 0), R1, new THREE.Vector3(out, sq * out, out))); } this.drops.forEach((m, i) => this.set(m, dn[i])); this.set(this.dropShadow, n);
    if (race.candle) { const c = race.candle; this.candle.visible = true; if (c.free) onRoad(t, c.s, c.x, 1 + Math.sin(this.time * 3) * 0.2, this.time * 2, this.candle.matrix, 2); else { const a = this.actors[c.holder]; this.candle.matrix.copy(a.mat).multiply(R1.makeTranslation(0, 3.7 + Math.sin(this.time * 4) * 0.12, 0)).multiply(M().makeRotationY(this.time * 2)).multiply(M().makeScale(1.4, 1.4, 1.4)); if (Math.random() < 0.4) this.fx.burst(V().setFromMatrixPosition(this.candle.matrix), { n: 1, col: ['#ffd23f', '#ff9f1c'], size: 0.25, speed: 2, up: 3, life: 0.6 }); } this.candle.matrixWorldNeedsUpdate = true; }
    this.rings = this.rings.filter(r => { r.t += dt; const k = r.t / r.max; r.m.scale.setScalar(Math.max(0.01, r.size * (1 - (1 - k) ** 2))); (r.m.material as THREE.ShaderMaterial).uniforms.uAlpha.value = 1 - k * 0.85; if (k >= 1) { r.m.removeFromParent(); (r.m.material as THREE.Material).dispose(); return false; } return true; });
    this.bolts = this.bolts.filter(b => { b.t -= dt; b.m.visible = Math.floor(b.t * 30) % 2 === 0; b.m.rotation.y += 0.7; if (b.t <= 0) { b.m.removeFromParent(); return false; } return true; });
    this.fx.update(dt);
  }
  private set(m: THREE.InstancedMesh, n: number) { m.count = n; m.instanceMatrix.needsUpdate = true; }

  private actor(a: Actor, al: number, dt: number, tiny: boolean) {
    const r = a.r, t = this.race.track, s = lerp(a.prev.dist, a.cur.dist, al), x = lerp(a.prev.x, a.cur.x, al), h = lerp(a.prev.h, a.cur.h, al), leg = lerp(a.prev.leg, a.cur.leg, al);
    let yaw = lerp(a.prev.yaw, a.cur.yaw, al) + r.driftVis, pitch = 0, roll = -r.steer * 0.07 - r.driftVis * 0.16, drop = 0;
    if (r.spinT > 0) yaw += (r.spinT / 0.95) ** 1.5 * Math.PI * 4;
    if (r.tumbleT > 0) { const k = 1 - r.tumbleT / 1.25; pitch = -Math.PI * 4 * smooth(0, 0.85, k); }
    if (r.trickT > 0) { const k = smooth(0, 1, 1 - r.trickT / 0.6) * Math.PI * 2; if (r.i % 2) roll += k; else yaw += k; }
    if (r.fallT > 0) { const k = 1.35 - r.fallT; drop = k * k * 16 + k * 3; pitch += k * 4; }
    a.scale = damp(a.scale, (r.giantT > 0 ? 2.3 : 1) * (tiny ? 0.5 : 1), 9, dt); a.squash = damp(a.squash, r.squashT > 0.2 ? 1 : 0, 16, dt); a.duckK = damp(a.duckK, r.duckT > 0.1 ? 1 : 0, 14, dt);
    const sx = a.scale * (1 + a.squash * 0.45), sy = a.scale * (1 - a.squash * 0.78);
    onRoad(t, s, x, h + 0.02, yaw, a.mat); a.pos.setFromMatrixPosition(a.mat); const root = a.rider.root;
    root.matrix.copy(a.mat); if (drop) root.matrix.premultiply(R1.makeTranslation(0, -drop, 0));
    if (pitch) root.matrix.multiply(R1.makeTranslation(0, 1, 0)).multiply(R1.makeRotationX(pitch)).multiply(R1.makeTranslation(0, -1, 0)); if (roll) root.matrix.multiply(R1.makeRotationZ(roll)); root.matrix.multiply(R1.makeScale(sx, sy, sx)); root.matrixWorldNeedsUpdate = true;
    root.visible = a.duckK < 0.5; a.duck.visible = a.duckK >= 0.5; if (a.duck.visible) { a.duck.matrix.copy(a.mat).multiply(R1.makeRotationZ(Math.sin(this.time * 11) * 0.16)).multiply(R1.makeRotationY(Math.sin(this.time * 7) * 0.25)).multiply(R1.makeScale(a.scale * a.duckK * 1.15, a.scale * a.duckK * (1.1 + Math.sin(this.time * 14) * 0.08), a.scale * a.duckK * 1.15)); a.duck.matrixWorldNeedsUpdate = true; }
    a.lookT -= dt; a.look = damp(a.look, a.lookT > 0 ? Math.PI * 0.86 : 0, 10, dt);
    const run = clamp(r.v / 30, 0, 1.2); a.rider.pose(leg, this.race.time < 0 ? 0.35 : run, { steer: r.steer, air: !r.grounded && r.h > 0.3, drift: r.driftDir, look: a.look, time: this.time });
    a.flash = Math.max(0, a.flash - dt * 5); a.rider.flash(r.boostT > 0 && r.cometT <= 0 ? Math.max(a.flash, 0.12 + 0.1 * Math.sin(this.time * 40)) : a.flash, r.boostT > 0 ? '#ffe14d' : '#ffffff'); a.rider.alpha(r.invT > 0 && r.fallT <= 0 && !r.helpless && Math.floor(this.time * 14) % 2 ? 0.45 : 1);
    const surf = t.surface(s, x), gap = t.inGap(s) && surf <= 0; a.shadow.visible = !gap && r.fallT <= 0; if (a.shadow.visible) { onRoad(t, s, x, surf + 0.06, yaw, a.shadow.matrix, new THREE.Vector3(1.15, 1, 1.5).multiplyScalar(sx * clamp(1.05 - (h - surf) * 0.09, 0.35, 1.1))); a.shadow.matrixWorldNeedsUpdate = true; }
    // Attached magic
    const at = (m: THREE.Object3D, y: number, sc: number) => { m.matrix.copy(a.mat).multiply(R1.makeTranslation(0, y, 0)).multiply(R1.makeScale(sc, sc, sc)); m.matrixWorldNeedsUpdate = true; };
    a.jar.visible = a.jarB.visible = r.jarT > 0 && (r.jarT > 1.5 || Math.floor(r.jarT * 8) % 2 === 0); if (a.jar.visible) { at(a.jar, 0, a.scale); at(a.jarB, 0, a.scale); }
    a.cloud.visible = r.cloudT > 0; if (a.cloud.visible) { at(a.cloud, 4.4 * a.scale + Math.sin(this.time * 6) * 0.15, 1.15); a.bolt.visible = r.cloudT < 1.6 ? Math.floor(this.time * 16) % 2 === 0 : Math.floor(this.time * 4) % 3 === 0; if (Math.random() < 0.5) this.fx.burst(V().setFromMatrixPosition(a.cloud.matrix), { n: 1, col: ['#7ae7ff'], size: 0.16, speed: 3, up: -8, g: 14, life: 0.5, spread: 1.2 }); }
    a.comet.visible = a.comet2.visible = r.cometT > 0; if (r.cometT > 0) { const k = a.scale * Math.min(1, r.cometT * 3) * (1 + Math.sin(this.time * 38) * 0.06); at(a.comet, 1.2, k * 1.1); at(a.comet2, 1.2, k * 0.86); this.fx.burst(a.pos.clone().addScaledVector(UP, 1), { n: 2, col: ['#ff4d2e', '#ffd23f', '#ffffff'], size: 0.7, speed: 5, up: 1, life: 0.55 }); }
    // The ring under a player shows whose furniture it is.
    a.tag.visible = r.isHuman && r.fallT <= 0 && this.race.time < 4 && !gap; if (a.tag.visible) { at(a.tag, 0.1 - h, 1.9 + Math.sin(this.time * 6) * 0.12); }
    a.flames.forEach((f, i) => { f.visible = r.boostT > 0 && r.cometT <= 0 && r.duckT <= 0; if (!f.visible) return; const k = Math.min(1, r.boostT * 4) * (0.75 + 0.35 * Math.sin(this.time * 47 + i * 2)) * (0.7 + r.boostP); f.matrix.copy(a.mat).multiply(R1.makeTranslation((i ? 0.5 : -0.5) * a.scale, 0.62 * a.scale, 1.25 * a.scale)).multiply(R1.makeScale(a.scale * 0.95, a.scale * 0.95, a.scale * k)); f.matrixWorldNeedsUpdate = true; });
    // Trails
    if (this.race.time < 0 || r.fallT > 0) return; const back = V().set(0, 0.15, 1.25 * a.scale).applyMatrix4(a.mat), f = t.frame(s), dir = V().set(-f.t[0], -f.t[1], -f.t[2]);
    if (r.driftDir && r.grounded) { const lv = r.driftLevel; for (const sd of [-0.7, 0.7]) this.fx.burst(V().set(sd * a.scale, 0.12, 1.1 * a.scale).applyMatrix4(a.mat), { n: (lv ? 0.9 : 0.45) * (r.isHuman ? 1 : 0.4), col: DRIFT_COL[lv], shape: lv ? 1 : 0, size: 0.2 + lv * 0.07, speed: 3 + lv, up: 2.5, life: 0.4, vel: dir.clone().multiplyScalar(3) }); }
    if (r.boostT > 0) this.fx.burst(back.addScaledVector(UP, 0.4), { n: r.isHuman ? 0.7 : 0.25, col: ['#ffe14d', '#ff4d2e', '#ffffff'], shape: 1, size: 0.2, speed: 3, up: 1.5, life: 0.35, g: 4, vel: dir.clone().multiplyScalar(-6) });
    const ph = Math.floor(leg / Math.PI); if (ph !== a.foot) { a.foot = ph; if (r.grounded && r.v > 8 && r.isHuman) { const off = Math.abs(r.x) > t.hwAt(s); this.fx.burst(back, { n: off ? 4 : 1, col: off ? this.world.pal.soft : [this.world.pal.rim], size: off ? 0.26 : 0.15, speed: 2, up: 1.4, life: 0.35 }); } }
    if (r.tumbleT > 0 || r.spinT > 0) this.fx.burst(a.pos.clone().addScaledVector(UP, 2.2), { n: 0.35, col: ['#ffe14d', '#ffffff'], shape: 1, size: 0.3, speed: 3, up: 2, life: 0.6 });
  }

  /** Chase camera, computed on the road itself so it survives loops and ceilings. */
  chase(i: number, a: Actor, al: number, dt: number, aspect: number) {
    const c = this.cams[i], r = a.r, t = this.race.track, hex = this.race.hex?.id, s = lerp(a.prev.dist, a.cur.dist, al), x = lerp(a.prev.x, a.cur.x, al), h = lerp(a.prev.h, a.cur.h, al);
    if (r.warp) { c.yaw = r.a; c.h = h; c.x = x; }
    c.yaw = damp(c.yaw, r.a * 0.62 + r.driftVis * 0.32, 5.5, dt); c.h = damp(c.h, h * 0.75, 9, dt); c.x = damp(c.x, x, 14, dt); if (Math.abs(c.x - x) > 4) c.x = x;
    c.tiny = damp(c.tiny, hex === 'tiny' ? 1 : 0, 4, dt); const big = Math.max(0, a.scale - 1), k = (1 - c.tiny * 0.34) * (1 + big * 0.42);
    const boost = r.cometT > 0 ? 1 : r.boostT > 0 ? 0.65 : 0; c.speed = damp(c.speed, boost, 6, dt); c.back = damp(c.back, 6.4 + c.speed * 0.9, 4, dt);
    const back = c.back * k, up = (3.05 + (aspect < 1 ? 0.5 : 0)) * k, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), A = t.frame(s - back * cs), B = t.frame(s + 8 * cs), U = V().set(...A.u).lerp(V().set(...t.frame(s + 2).u), 0.5).normalize();
    const lim = t.hwAt(s) + (t.edgeAt(s) === 1 ? 4 : 0), cx = clamp(c.x - sn * back, -lim, lim), pos = V().set(...A.p).addScaledVector(V().set(...A.r), cx).addScaledVector(V().set(...A.u), up + c.h), look = V().set(...B.p).addScaledVector(V().set(...B.r), c.x * 0.9 + sn * 8).addScaledVector(V().set(...B.u), 1.0 + c.h * 0.7);
    if (r.fallT > 0) look.lerp(a.pos.clone().addScaledVector(UP, -6), clamp((1.35 - r.fallT) * 1.5, 0, 0.7));
    // Finished: circle around the racer.
    if (r.done) { const q = this.time * 0.5; pos.copy(a.pos).add(V().set(Math.cos(q) * 7, 3.4, Math.sin(q) * 7)); look.copy(a.pos).addScaledVector(UP, 1.2); U.copy(UP); }
    c.shake = Math.max(0, c.shake - dt * 2.4); const sh = c.shake * c.shake * 0.5 * this.motion; pos.x += (Math.random() - 0.5) * sh; pos.y += (Math.random() - 0.5) * sh; pos.z += (Math.random() - 0.5) * sh;
    c.roll = damp(c.roll, hex === 'topsy' && !r.done ? Math.PI : 0, 3.2, dt);
    const base = aspect < 1 ? 74 : aspect > 2.2 ? 52 : 62; c.fov = damp(c.fov, base + (c.speed * 15 + clamp(r.v / 40, 0, 1) * 4) * (0.35 + 0.65 * this.motion), 6, dt);
    const cam = c.cam; cam.up.copy(U); cam.position.copy(pos); cam.lookAt(look); cam.rotateZ(c.roll * (this.motion > 0.5 ? 1 : 0) + (r.steer * 0.025 + r.driftVis * 0.05) * this.motion); cam.fov = c.fov; cam.aspect = aspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); G.uLamp.value.copy(a.pos); c.cut = Math.max(0, c.cut - dt * 3.5); return c;
  }
  /** Hides glass and fire shells the camera sits inside, so they never cover a whole view. Returns a function that shows them again. */
  clearLens(cam: THREE.Camera) {
    const off: THREE.Object3D[] = []; for (const a of this.actors) for (const m of [a.jar, a.comet, a.comet2]) if (m.visible && V().setFromMatrixPosition(a.mat).distanceTo(cam.position) < 3.9 * a.scale) { m.visible = false; off.push(m); }
    return () => { for (const m of off) m.visible = true; };
  }
  /** Sweeping shots of the track for the intro and the title screen. */
  cinema(i: number, time: number, aspect: number, follow = false) {
    const c = this.cams[i], t = this.race.track, cam = c.cam, U = V();
    if (follow) {
      const k = Math.floor(time / 6) % 4, u = (time % 6) / 6, a = this.actors[this.race.order[k % 2].i], f = t.frame(a.cur.dist), F = V().set(...f.t), R = V().set(...f.r); U.set(...f.u);
      const o = [V().addScaledVector(F, 9 - u * 3).addScaledVector(R, 5 - u * 8).addScaledVector(U, 1.6), V().addScaledVector(F, -7).addScaledVector(R, -4 + u * 8).addScaledVector(U, 3.4), V().addScaledVector(F, 5 - u * 12).addScaledVector(R, t.hwAt(a.cur.dist) - 1.5).addScaledVector(U, 1.2 + u * 3), V().addScaledVector(F, 13).addScaledVector(R, Math.sin(u * 3) * 4).addScaledVector(U, 5 - u * 3)][k];
      cam.up.copy(U); cam.position.copy(a.pos).add(o); cam.lookAt(a.pos.clone().addScaledVector(U, 1.2)); cam.fov = 62; G.uLamp.value.copy(a.pos);
    } else {
      const S = [0.02, 0.36, 0.72], k = Math.min(2, Math.floor(time / 1.7)), u = (time - k * 1.7) / 1.7, s = t.L * S[k] + 20 - u * 34, f = t.frame(s), g = t.frame(s + 26); U.set(...f.u);
      cam.up.copy(U); cam.position.set(...f.p).addScaledVector(V().set(...f.r), (k % 2 ? -1 : 1) * (t.hwAt(s) * 0.6)).addScaledVector(U, 9 - u * 3.5); cam.lookAt(V().set(...g.p).addScaledVector(V().set(...g.u), 2.5)); cam.fov = 66; G.uLamp.value.set(...f.p);
    }
    cam.aspect = aspect; if (aspect < 1) cam.fov += 12; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); c.speed = 0; c.cut = 0; return c;
  }
  /** Where a racer stands, for start grid shots. */
  at(i: number) { return this.actors[i]; }
  dispose() { this.world.dispose(); G.uDark.value = 0; }
}
