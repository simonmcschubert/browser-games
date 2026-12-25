import type { Difficulty } from '../../../../shared/difficulty.ts';
import { DISHES, FOODS, ready, RULES, T, worth, type Dish, type Food, type Heat, type Rules, type Stage } from './data.ts';
import { CRATES, goals, type Level } from './levels.ts';

export class Rng {
  s: number; constructor(seed: number) { this.s = (seed >>> 0) || 1; }
  next() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  to(a: number, b: number) { return a + this.next() * (b - a); }
  pick<X>(l: readonly X[]): X { return l[Math.floor(this.next() * l.length)]; }
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export type SpotType = 'counter' | 'board' | Heat | 'plates' | 'hatch' | 'bin' | 'crate';
const TYPES: Record<string, SpotType> = { '#': 'counter', B: 'board', P: 'pot', F: 'pan', O: 'oven', D: 'plates', S: 'hatch', X: 'bin' };
export interface Spot { id: number; type: SpotType; food: Food | null; x: number; z: number; item: Item | null; /** Cooking progress in seconds, and how long it has been done. */ heat: number; over: number; fire: number; douse: number; shake: number; /** Jump to a new place: 1 → 0. */ hop: number; fx: number; fz: number }
export interface Item {
  id: number; kind: 'food' | 'plate'; food: Food; stage: Stage; parts: Food[]; at: 'hand' | 'spot' | 'floor' | 'air' | 'beak' | 'gone';
  x: number; y: number; z: number; vx: number; vy: number; vz: number; /** Seconds since it was last calmed. */ calm: number; stun: number; cut: number; age: number;
  /** What a loose ingredient is up to. */ mode: 'idle' | 'move' | 'wind' | 'charge' | 'under'; wait: number; dx: number; dz: number; loot: Item | null; by: number;
}
export interface Cook { i: number; x: number; z: number; vx: number; vz: number; fx: number; fz: number; hold: Item | null; stun: number; dash: number; wait: number; swing: number; work: Spot | null; spot: Spot | null; item: Item | null; flat: number; served: number; whacks: number; drops: number; chops: number }
export interface Order { id: number; dish: Dish; guest: number; left: number; total: number }
export interface Input { x: number; z: number; /** Pressed just now. */ a: boolean; b: boolean }
export interface Ev { k: string; x: number; z: number; n?: number; food?: Food; cook?: number; text?: string }
export const REST: Input = { x: 0, z: 0, a: false, b: false };
export const heats = (t: SpotType): t is Heat => t === 'pot' || t === 'pan' || t === 'oven';
/** Alive food runs away. Gingerbread wakes up a second time after baking. */
export const alive = (i: Item) => i.kind === 'food' && (i.stage === 'raw' || (i.food === 'dough' && i.stage === 'done'));

/** Whether the spoon of a cook reaches this. */
export const inFront = (c: Cook, o: { x: number; z: number }) => { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); return d < 0.6 || (d < T.whackR && (dx * c.fx + dz * c.fz) / d > 0.1); };

/** One round in one kitchen. Everything here follows from the seed and the inputs. */
export class Kitchen {
  level: Level; n: number; difficulty: Difficulty; rules: Rules; /** Points for 1, 2, 3 stars. */ goals: number[]; w: number; h: number; rng: Rng; time = 0; left: number; score = 0; served = 0; missed = 0; lastGuest = 0; streak = 0; over = false;
  tiles: string[][]; spots: Spot[] = []; grid: (Spot | null)[][]; items: Item[] = []; cooks: Cook[] = []; orders: Order[] = []; events: Ev[] = []; puddles: { x: number; z: number; r: number; t: number }[] = [];
  /** Height of the gravy, 0 to 1. */ tide = 0; /** How far the house leans. */ lean = { x: 0, z: 0 }; leanTo = { x: 0, z: 0 }; peck: { x: number; z: number; t: number } | null = null; gravyWarn = false; dishes: Dish[];
  /** The first dinner, without clock, trouble or rush: what the guests still order. Null in a real round. */ lesson: string[] | null = null;
  private ids = 1; private nextOrder = 0.6; private nextTrouble = 20; private phase = 0; private gooseWait = 16; private burst = 13; private swap: [Spot, Spot] | null = null; private guest = 0;

  constructor(level: Level, cooks: number, seed = 1, difficulty: Difficulty = 'medium') {
    this.level = level; this.n = cooks; this.difficulty = difficulty; this.rules = RULES[difficulty]; this.goals = goals(level, cooks, difficulty); this.rng = new Rng(seed); this.left = level.time; this.tiles = level.map.map(r => [...r]); this.h = this.tiles.length; this.w = this.tiles[0].length; this.dishes = level.dishes.map(d => DISHES[d]);
    this.grid = this.tiles.map((row, z) => row.map((t, x) => { const food = CRATES[t] ?? null, type = food ? 'crate' : TYPES[t]; if (!type) return null; const s: Spot = { id: this.spots.length, type, food, x, z, item: null, heat: 0, over: 0, fire: 0, douse: 0, shake: 0, hop: 0, fx: x, fz: z }; this.spots.push(s); return s; }));
    for (let i = 0; i < cooks; i++) { const z = this.tiles.findIndex(r => r.includes(String(i + 1))), x = this.tiles[z].indexOf(String(i + 1)); this.cooks.push({ i, x, z, vx: 0, vz: 0, fx: 0, fz: 1, hold: null, stun: 0, dash: 0, wait: 0, swing: 0, work: null, spot: null, item: null, flat: 0, served: 0, whacks: 0, drops: 0, chops: 0 }); }
  }
  has(t: string) { return (this.level.trouble as string[]).includes(t); }
  say(k: string, x: number, z: number, more: Partial<Ev> = {}) { this.events.push({ k, x, z, ...more }); }
  tile(x: number, z: number) { return this.tiles[Math.round(z)]?.[Math.round(x)] ?? '_'; }
  solid(c: number, r: number) { return c < 0 || r < 0 || c >= this.w || r >= this.h || !!this.grid[r][c] || this.tiles[r][c] === '_'; }
  flooded(x: number, z: number) { return this.tide > 0.5 && this.tile(x, z) === '~'; }
  wet(x: number, z: number) { return this.tile(x, z) === 'w' || this.puddles.some(p => Math.hypot(p.x - x, p.z - z) < p.r); }
  /** Whether somebody on the floor can reach this place. */
  open(s: Spot) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.solid(s.x + a, s.z + b)); }

  // --- Things
  private make(kind: Item['kind'], food: Food = 'carrot'): Item { const i: Item = { id: this.ids++, kind, food, stage: 'raw', parts: [], at: 'floor', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, calm: 0, stun: 0, cut: 0, age: 0, mode: 'idle', wait: 0, dx: 0, dz: 1, loot: null, by: -1 }; this.items.push(i); return i; }
  private toHand(c: Cook, i: Item) { i.at = 'hand'; i.calm = i.stun > 0 ? -i.stun : 0; i.stun = 0; i.mode = 'idle'; c.hold = i; }
  private toSpot(s: Spot, i: Item) { i.at = 'spot'; i.x = s.x; i.z = s.z; i.y = 0; i.calm = 0; i.stun = 0; s.item = i; s.heat = s.over = 0; }
  private toFloor(i: Item, x: number, z: number, vx = 0, vz = 0) { i.at = 'floor'; i.y = 0; i.vx = vx; i.vz = vz; i.mode = 'idle'; i.wait = 0.35; i.age = 0; const p = this.free(x, z); i.x = p.x; i.z = p.z; }
  private gone(i: Item) { i.at = 'gone'; if (i.loot) this.gone(i.loot); }
  /** The nearest place on the floor. */
  free(x: number, z: number) {
    if (!this.solid(Math.round(x), Math.round(z))) return { x, z }; let best = { x: this.cooks[0].x, z: this.cooks[0].z }, d = 1e9;
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) if (!this.solid(c, r)) { const q = Math.hypot(c - x, r - z); if (q < d) { d = q; best = { x: clamp(x, c - 0.3, c + 0.3), z: clamp(z, r - 0.3, r + 0.3) }; } } return best;
  }
  /** Whether a food, or what lies on another plate, may join a plate: some dish of this kitchen must still be possible. */
  fits(p: Item, i: Item) { const add = i.kind === 'plate' ? i.parts : i.stage === ready(i.food) ? [i.food] : []; return add.length > 0 && !add.some(f => p.parts.includes(f)) && this.dishes.some(d => [...p.parts, ...add].every(f => d.parts.includes(f))); }
  private plate(p: Item, i: Item) { p.parts.push(...(i.kind === 'plate' ? i.parts : [i.food])); this.gone(i); this.say('plate', p.x, p.z, { food: i.food }); }
  /** Ready food goes straight onto a fresh plate from the pile. */
  dishUp(s: Spot, i: Item) { return s.type === 'plates' && i.kind === 'food' && !s.fire && !s.hop && this.fits({ ...i, parts: [] }, i); }
  /** Whether a spot has a use for this thing, apart from just storing it. */
  wants(s: Spot, i: Item): boolean {
    if (s.fire || s.hop) return false; if (s.type === 'bin') return i.kind === 'food' || i.parts.length > 0; if (s.type === 'plates') return i.kind === 'plate' && !i.parts.length;
    if (i.kind === 'plate') return s.type === 'hatch' ? !!this.match(i) : !!s.item && this.fits(i, s.item) && !(heats(s.type) && s.item.stage !== 'done');
    if (s.item) return s.item.kind === 'plate' && this.fits(s.item, i); if (s.type === 'board') return i.stage === 'raw' && FOODS[i.food].board; if (heats(s.type)) return FOODS[i.food].heat === s.type && (i.stage === 'cut' || (i.stage === 'raw' && !FOODS[i.food].board)); return s.type === 'crate' && s.food === i.food && i.stage === 'raw';
  }
  match(p: Item) { return this.orders.filter(o => o.dish.parts.length === p.parts.length && o.dish.parts.every(f => p.parts.includes(f))).sort((a, b) => a.left - b.left)[0]; }
  /** Puts a thing down. Returns false when the spot refuses it. The hand must be emptied by the caller. */
  private put(s: Spot, i: Item, c: Cook | null): boolean {
    if (!this.wants(s, i)) { if (s.type !== 'counter' || s.item || s.fire || s.hop) return false; this.toSpot(s, i); this.say('put', s.x, s.z); return true; }
    if (s.type === 'bin') { this.say('bin', s.x, s.z); if (i.kind === 'plate') { i.parts = []; return false; } this.gone(i); return true; }
    if (s.type === 'plates' || s.type === 'crate') { this.gone(i); this.say('put', s.x, s.z); return true; }
    if (s.type === 'hatch') { this.serve(s, i, c); return true; }
    if (i.kind === 'plate') { const f = s.item!; s.item = null; s.heat = s.over = 0; this.plate(i, f); return false; } // The plate stays in the hand.
    if (s.item) { this.plate(s.item, i); return true; }
    this.toSpot(s, i); this.say(heats(s.type) ? 'sizzle' : 'put', s.x, s.z, { food: i.food }); return true;
  }
  private serve(s: Spot, p: Item, c: Cook | null) {
    const o = this.match(p)!; this.orders.splice(this.orders.indexOf(o), 1); this.streak++; this.lastGuest = o.guest; const tip = Math.ceil((10 * o.left) / o.total) * Math.min(3, this.streak), n = worth(o.dish) + tip;
    this.score += n; this.served++; if (c) c.served++; this.gone(p); this.say('serve', s.x, s.z, { n, text: o.dish.name, cook: c?.i }); if (!this.orders.length) this.nextOrder = Math.min(this.nextOrder, 1.5);
  }

  // --- One step
  step(inputs: Input[]) {
    if (this.over) return; const dt = T.dt; this.time += dt; if (!this.lesson) this.left -= dt; if (this.left <= 0) { this.left = 0; this.over = true; this.say('end', this.w / 2, this.h / 2); return; }
    if (this.lesson) this.teach(this.lesson); else { this.order(dt); this.trouble(dt); } this.cooks.forEach((c, i) => this.cook(c, inputs[i] ?? REST, dt)); this.push(); for (const s of this.spots) this.spot(s, dt); for (const i of this.items) this.thing(i, dt);
    if (this.items.some(i => i.at === 'gone')) this.items = this.items.filter(i => i.at !== 'gone'); this.puddles = this.puddles.filter(p => (p.t -= dt) > 0);
  }
  /** Starts the first dinner with these dishes. */
  learn(dishes = ['confetti', 'bathers']) { this.lesson = [...dishes]; this.teach(this.lesson); }
  /** One dish after the other. Everybody gets their own as long as there are stoves. */
  private teach(next: string[]) {
    if (this.orders.length || this.over) return; const id = next.shift(); if (!id) { this.over = true; this.say('learned', this.w / 2, this.h / 2); return; }
    const dish = DISHES[id], stoves = dish.parts.map(f => FOODS[f].heat).filter(Boolean).map(t => this.spots.filter(s => s.type === t).length); for (let i = 0; i < Math.min(this.n, ...stoves); i++) this.orders.push({ id: this.ids++, dish, guest: this.guest++ % 6, left: 60, total: 60 }); this.say('order', this.w / 2, 0, { text: dish.name });
  }
  private order(dt: number) {
    for (const o of this.orders) o.left -= dt; const late = this.orders.filter(o => o.left <= 0); for (const o of late) { this.orders.splice(this.orders.indexOf(o), 1); this.missed++; this.streak = 0; this.score = Math.max(0, this.score - 8); this.say('miss', this.w / 2, 0, { text: o.dish.name, n: -8 }); }
    this.nextOrder -= dt; if (this.nextOrder > 0 || this.orders.length >= 3 + Math.ceil(this.n / 2) || this.left < 15) return;
    const L = this.level, first = this.time < 2, last = this.orders.at(-1)?.dish, dish = first ? this.dishes[0] : this.rng.pick(this.dishes.filter(d => d !== last || this.dishes.length < 2)), total = L.patience * this.rules.patience * (0.75 + dish.parts.length * 0.15) * (this.n === 1 ? 1.25 : 1);
    this.orders.push({ id: this.ids++, dish, guest: this.guest++ % 6, left: total, total }); this.nextOrder = ((L.every * this.rules.every) / this.n ** 0.62) * this.rng.to(0.85, 1.15) * (first ? 0.45 : 1); this.say('order', this.w / 2, 0, { text: dish.name });
  }

  /** Seconds until ready food burns, and until a living one wriggles out of the hand. */
  get burn() { return T.burn * this.rules.burn; }
  grip(f: Food) { return FOODS[f].grip * this.rules.grip; }
  private cook(c: Cook, q: Input, dt: number) {
    for (const k of ['stun', 'dash', 'wait', 'swing', 'flat'] as const) c[k] = Math.max(0, c[k] - dt);
    let ix = q.x, iz = q.z; const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } if (l < 0.12) ix = iz = 0;
    const gravy = this.flooded(c.x, c.z), slick = this.wet(c.x, c.z);
    if (c.stun > 0) { ix = iz = 0; c.work = null; } else if (ix || iz) { const m = Math.hypot(ix, iz), k = 1 - Math.exp(-18 * dt); c.fx += (ix / m - c.fx) * k; c.fz += (iz / m - c.fz) * k; const f = Math.hypot(c.fx, c.fz) || 1; c.fx /= f; c.fz /= f; if (m > 0.35) c.work = null; }
    if (c.dash > 0) { c.vx = c.fx * T.dash * (gravy ? 0.5 : 1); c.vz = c.fz * T.dash * (gravy ? 0.5 : 1); this.hit(c); }
    else { const v = T.speed * (gravy ? 0.45 : 1), k = 1 - Math.exp(-(slick ? 1.9 : 16) * dt); c.vx += (ix * v - c.vx) * k; c.vz += (iz * v - c.vz) * k; }
    c.x += (c.vx + this.lean.x * 1.5 + (gravy ? 1.5 : 0)) * dt; c.z += (c.vz + this.lean.z * 1.5) * dt; this.collide(c, T.cookR);
    if (c.hold) { const i = c.hold; i.x = c.x + c.fx * 0.45; i.z = c.z + c.fz * 0.45; if (alive(i) && !this.lesson) { i.calm += dt; if (i.calm > this.grip(i.food)) { c.hold = null; const a = this.rng.to(0, 6.28); this.toFloor(i, c.x + c.fx * 0.5, c.z + c.fz * 0.5, Math.cos(a) * 4, Math.sin(a) * 4); this.say('escape', i.x, i.z, { food: i.food, cook: c.i }); } } }
    this.aim(c); if (c.stun > 0) return; if (q.a) this.grab(c); if (q.b) this.whack(c); this.aim(c);
    const s = c.work; if (!s) return; if (s.hop || Math.hypot(s.x - c.x, s.z - c.z) > 1.7) { c.work = null; return; }
    if (s.fire) { s.douse += dt; if (s.douse >= T.douse) { s.fire = s.douse = 0; if (s.item) s.item.stage = 'burnt'; this.say('out', s.x, s.z); c.work = null; } return; }
    const i = s.item; if (s.type !== 'board' || !i || i.stage !== 'raw' || c.hold) { c.work = null; return; } const old = i.cut; i.cut += dt; i.calm = 0; if (Math.floor(old / 0.24) !== Math.floor(i.cut / 0.24)) this.say('chop', s.x, s.z, { food: i.food });
    if (i.cut >= T.chop) { i.stage = 'cut'; c.chops++; c.work = null; this.say('cut', s.x, s.z, { food: i.food }); }
  }
  /** Keeps a round thing out of walls and counters. */
  private collide(o: { x: number; z: number; vx: number; vz: number }, r: number) {
    let hit = false; const cx = Math.round(o.x), cz = Math.round(o.z);
    for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) { if (!this.solid(x, z)) continue; const px = clamp(o.x, x - 0.5, x + 0.5), pz = clamp(o.z, z - 0.5, z + 0.5), dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz); if (d >= r) continue; hit = true; if (d < 1e-6) { const p = this.free(o.x, o.z); o.x = p.x; o.z = p.z; continue; } o.x = px + (dx / d) * r; o.z = pz + (dz / d) * r; const v = (o.vx * dx + o.vz * dz) / d; if (v < 0) { o.vx -= (v * dx) / d; o.vz -= (v * dz) / d; } }
    return hit;
  }
  private push() { for (const a of this.cooks) for (const b of this.cooks) { if (b.i <= a.i) continue; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 0.01, o = T.cookR * 2 - d; if (o <= 0) continue; dx /= d; dz /= d; a.x -= (dx * o) / 2; a.z -= (dz * o) / 2; b.x += (dx * o) / 2; b.z += (dz * o) / 2; this.collide(a, T.cookR); this.collide(b, T.cookR); } }
  /** What the cook looks at: a spot, or something on the floor. */
  private aim(c: Cook) {
    const px = c.x + c.fx * 0.75, pz = c.z + c.fz * 0.75; let best = 0.62, spot: Spot | null = null;
    for (const s of this.spots) { if (Math.abs(s.x - c.x) > 2 || Math.abs(s.z - c.z) > 2) continue; const ex = clamp(px, s.x - 0.5, s.x + 0.5) - px, ez = clamp(pz, s.z - 0.5, s.z + 0.5) - pz, near = Math.hypot(clamp(c.x, s.x - 0.5, s.x + 0.5) - c.x, clamp(c.z, s.z - 0.5, s.z + 0.5) - c.z); if (near > T.reach) continue; const d = Math.hypot(ex, ez) + Math.hypot(s.x - px, s.z - pz) * 0.12 + near * 0.15; if (d < best) { best = d; spot = s; } }
    let item: Item | null = null, d = 1.05; for (const i of this.items) { if (i.at !== 'floor' || i.mode === 'under') continue; const q = Math.min(Math.hypot(i.x - px, i.z - pz), Math.hypot(i.x - c.x, i.z - c.z) + 0.1); if (q < d) { d = q; item = i; } } const f = item as Item | null, s = spot as Spot | null;
    // The better aimed one counts. Something lying right in front comes first.
    if (f && s && !(alive(f) && f.stun <= 0 && f.food === 'sprout')) { const cos = (o: { x: number; z: number }) => ((o.x - c.x) * c.fx + (o.z - c.z) * c.fz) / (Math.hypot(o.x - c.x, o.z - c.z) || 1); if (Math.hypot(f.x - c.x, f.z - c.z) > 0.45 && cos(f) < cos(s) - 0.12) item = null; }
    c.spot = spot; c.item = item;
  }
  private grab(c: Cook) {
    const s = c.spot, f = c.item; c.work = null;
    if (!c.hold) {
      if (f) { if (alive(f) && f.stun <= 0 && f.food === 'goose') { this.say('honk', f.x, f.z, { food: 'goose' }); return; } if (f.loot) { const l = f.loot; f.loot = null; this.toFloor(l, f.x, f.z); } this.toHand(c, f); this.say('grab', f.x, f.z, { food: f.food }); return; }
      if (!s || s.hop || s.fire) return this.say('no', c.x, c.z, { cook: c.i });
      if (s.item) { const i = s.item; if (heats(s.type) && i.stage !== 'done' && i.stage !== 'burnt') return this.say('no', s.x, s.z, { cook: c.i }); s.item = null; s.heat = s.over = 0; this.toHand(c, i); return this.say('grab', s.x, s.z, { food: i.food }); }
      if (s.type === 'crate' && s.food) { this.toHand(c, this.make('food', s.food)); return this.say('wake', s.x, s.z, { food: s.food }); } if (s.type === 'plates') { this.toHand(c, this.make('plate')); return this.say('dish', s.x, s.z); } return this.say('no', s.x, s.z, { cook: c.i });
    }
    const i = c.hold;
    if (f && i.kind === 'plate' && this.fits(i, f)) return this.plate(i, f); if (f && f.kind === 'plate' && this.fits(f, i)) { c.hold = null; return this.plate(f, i); }
    if (s && this.dishUp(s, i)) { const p = this.make('plate'); p.x = i.x; p.z = i.z; c.hold = null; this.plate(p, i); return this.toHand(c, p); }
    if (s) { const stay = i.kind === 'plate' && s.type !== 'hatch' && s.type !== 'counter' && s.type !== 'plates', wants = this.wants(s, i); if (this.put(s, i, c)) { c.hold = null; return; } if (wants && (stay || i.kind === 'plate')) return; return this.say(s.type === 'hatch' && i.kind === 'plate' && i.parts.length ? 'wrong' : 'no', s.x, s.z, { cook: c.i }); }
    c.hold = null; this.toFloor(i, c.x + c.fx * 0.6, c.z + c.fz * 0.6); this.say('put', i.x, i.z);
  }
  /** The second button: throw, chop, put out a fire, or swing the spoon. */
  private whack(c: Cook) {
    const i = c.hold;
    if (i?.kind === 'food') { c.hold = null; i.at = 'air'; i.by = c.i; i.calm = -1; i.x = c.x + c.fx * 0.4; i.z = c.z + c.fz * 0.4; i.y = 1; i.vy = 3.2; i.vx = c.fx * T.throwV; i.vz = c.fz * T.throwV; c.swing = 0.25; return this.say('throw', c.x, c.z, { food: i.food }); }
    if (!i && c.spot?.fire) { c.work = c.spot; return; } const prey = !i && this.items.some(q => q.at === 'floor' && alive(q) && q.stun <= 0 && q.mode !== 'under' && inFront(c, q)), s = c.spot; if (!i && !prey && s && !s.hop && s.type === 'board' && s.item?.stage === 'raw') { c.work = s; return; }
    if (c.wait > 0) return; c.wait = T.dashWait; c.dash = T.dashTime; if (!i) { c.swing = 0.3; c.whacks++; } this.say('swing', c.x, c.z, { cook: c.i }); this.hit(c);
  }
  private hit(c: Cook) {
    if (!c.hold) for (const i of this.items) { if (i.at !== 'floor' || !alive(i) || i.stun > T.stun - 0.4 || i.mode === 'under' || !inFront(c, i)) continue; i.stun = T.stun; i.mode = 'idle'; i.vx = c.fx * 3; i.vz = c.fz * 3; this.say('whack', i.x, i.z, { food: i.food, cook: c.i }); if (i.loot) { const l = i.loot; i.loot = null; this.toFloor(l, i.x - c.fx * 0.3, i.z - c.fz * 0.3, -c.fx, -c.fz); } }
    for (const o of this.cooks) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 0.85 && inFront(c, o) && Math.hypot(o.vx, o.vz) < 6) { o.vx += c.fx * 7; o.vz += c.fz * 7; this.say('bump', o.x, o.z, { cook: o.i }); }
  }
  private drop(c: Cook) { const i = c.hold; if (!i) return; c.hold = null; c.drops++; this.toFloor(i, c.x + c.fx * 0.5, c.z + c.fz * 0.5, this.rng.to(-2, 2), this.rng.to(-2, 2)); }

  private spot(s: Spot, dt: number) {
    if (s.hop > 0) s.hop = Math.max(0, s.hop - dt / 0.8); const i = s.item;
    if (s.fire) { s.fire += dt; if (i) i.stage = 'burnt'; if (!i && s.fire > 14) { s.fire = s.douse = 0; return; } if (s.fire - dt <= T.spread && s.fire > T.spread && this.spots.filter(o => o.fire).length < 6) { const near = this.spots.filter(o => !o.fire && this.open(o) && o.type !== 'hatch' && o.type !== 'plates' && Math.abs(o.x - s.x) + Math.abs(o.z - s.z) === 1); if (near.length) { const o = this.rng.pick(near); o.fire = 0.01; o.douse = 0; this.say('fire', o.x, o.z); } } return; }
    if (!i) return; i.x = s.x; i.z = s.z;
    if (heats(s.type)) {
      if (i.stage === 'cut' || i.stage === 'raw') { s.heat += dt; if (s.heat >= FOODS[i.food].cook) { i.stage = 'done'; s.over = 0; this.say('done', s.x, s.z, { food: i.food }); } }
      else if (i.stage === 'done' && !this.lesson) { const old = s.over; s.over += dt; if (s.over > this.burn * 0.55 && Math.floor(s.over * 2) !== Math.floor(old * 2)) this.say('beep', s.x, s.z); if (s.over > this.burn) { i.stage = 'burnt'; s.fire = 0.01; this.say('fire', s.x, s.z); } } return;
    }
    if (!alive(i) || this.lesson) return; i.calm += dt; const wait = (s.type === 'board' ? T.boardWait : T.counterWait) * this.rules.grip; if (i.calm <= wait) return;
    s.item = null; const p = this.free(s.x, s.z); this.toFloor(i, p.x, p.z, (p.x - s.x) * 3, (p.z - s.z) * 3); this.say('escape', i.x, i.z, { food: i.food });
  }

  // --- Loose ingredients
  private near(i: { x: number; z: number }) { let best = this.cooks[0], d = 1e9; for (const c of this.cooks) { const q = Math.hypot(c.x - i.x, c.z - i.z); if (q < d) { d = q; best = c; } } return { c: best, d }; }
  private thing(i: Item, dt: number) {
    if (i.at === 'air') return this.fly(i, dt); if (i.at !== 'floor') return; const wet = this.wet(i.x, i.z), gravy = this.flooded(i.x, i.z), drag = Math.exp(-(wet || gravy ? 1.2 : 5) * dt);
    if (!alive(i) || this.lesson || i.stun > 0 || (i.wait > 0 && i.mode === 'idle')) { i.stun = Math.max(0, i.stun - dt); i.wait -= dt; i.vx *= drag; i.vz *= drag; } else this.live(i, dt);
    if (i.mode !== 'under') { i.x += (i.vx + this.lean.x * (alive(i) ? 1.5 : 2.6) + (gravy ? 1.5 : 0)) * dt; i.z += (i.vz + this.lean.z * (alive(i) ? 1.5 : 2.6)) * dt; if (this.collide(i, 0.26) && alive(i) && i.stun <= 0) this.turn(i); }
    if (i.loot) { i.loot.x = i.x; i.loot.z = i.z; }
  }
  /** Away from the wall and on. */
  private turn(i: Item) { if (i.food === 'potato') { const a = this.rng.to(0, 6.28); i.dx = Math.cos(a); i.dz = Math.sin(a); } else if (i.mode === 'charge') { i.mode = 'idle'; i.wait = 0.9; this.say('thud', i.x, i.z); } else { const s = this.rng.next() < 0.5 ? 1 : -1; [i.dx, i.dz] = [-i.dz * s, i.dx * s]; i.wait = 0.4; } }
  private live(i: Item, dt: number) {
    const f = FOODS[i.food], { c, d } = this.near(i), ax = (i.x - c.x) / (d || 1), az = (i.z - c.z) / (d || 1); let v = f.speed; i.wait -= dt; i.age += dt;
    // Nobody wants it: it leaves through a mouse hole.
    if (i.age > 45 && d > 2.5) { this.say('left', i.x, i.z, { food: i.food }); return this.gone(i); }
    const roam = () => { if (i.wait <= 0) { const a = this.rng.to(0, 6.28); i.dx = Math.cos(a); i.dz = Math.sin(a); i.wait = this.rng.to(0.5, 1.4); } }, flee = (r: number) => { if (d < r && i.wait < 0.9) { const s = Math.sin(this.time * 3 + i.id) * 0.6; i.dx = ax - az * s; i.dz = az + ax * s; return true; } roam(); return false; };
    switch (f.nature) {
      case 'run': if (i.mode === 'under') { if (i.wait <= 0) { i.mode = 'move'; i.wait = 0.3; i.stun = 0; this.say('pop', i.x, i.z, { food: i.food }); } return; } if (!flee(3)) v *= 0.45; if (i.age % 6 > 5.95 && d < 4) { const p = this.free(clamp(i.x + this.rng.to(-3.5, 3.5), 1, this.w - 2), clamp(i.z + this.rng.to(-3, 3), 1, this.h - 2)); this.say('dig', i.x, i.z, { food: i.food }); i.x = p.x; i.z = p.z; i.mode = 'under'; i.wait = 1.1; return; } break;
      case 'roll': if (i.mode !== 'move') { i.mode = 'move'; i.dx = ax; i.dz = az; } v *= 0.45 + 0.55 * Math.max(0, Math.sin(i.age * 1.7)); if (d < 1.6) { i.dx += ax * dt * 6; i.dz += az * dt * 6; } break;
      case 'bite': if (i.mode === 'charge') { flee(9); if (i.wait <= -1.6) i.mode = 'move'; break; } if (d > 6 || c.stun > 0) { roam(); v *= 0.6; break; } i.dx = -ax; i.dz = -az; this.steer(i, c.x, c.z); if (d < 0.62) { c.stun = 0.75; this.drop(c); i.mode = 'charge'; i.wait = 0.8; this.say('bite', c.x, c.z, { cook: c.i, food: i.food }); } break;
      case 'ram': if (i.mode === 'charge') { v *= 1.15; if (d < 0.7 && c.stun <= 0) { c.stun = 0.55; c.vx = i.dx * 10; c.vz = i.dz * 10; this.say('ram', c.x, c.z, { cook: c.i, food: i.food }); i.mode = 'idle'; i.wait = 1.4; return; } if (i.wait <= 0) { i.mode = 'idle'; i.wait = 1.2; return; } } else if (i.mode === 'wind') { i.vx = i.vz = 0; if (i.wait <= 0) { i.mode = 'charge'; i.wait = 1; } return; } else { i.mode = 'wind'; i.wait = 0.9; i.dx = -ax; i.dz = -az; this.say('growl', i.x, i.z, { food: i.food }); return; } break;
      case 'flop': i.vx *= Math.exp(-1.6 * dt); i.vz *= Math.exp(-1.6 * dt); if (i.wait <= 0) { const a = this.rng.to(-1, 1), k = d < 3.5 ? 1 : this.rng.to(-1, 1); i.dx = ax * k - az * a; i.dz = az * k + ax * a; const q = Math.hypot(i.dx, i.dz) || 1; i.vx = (i.dx / q) * v * 1.5; i.vz = (i.dz / q) * v * 1.5; i.wait = this.rng.to(0.45, 0.8); this.say('flop', i.x, i.z); if (this.puddles.length < 14) this.puddles.push({ x: i.x, z: i.z, r: 0.5, t: 9 }); } return;
      case 'dance': flee(2.6); { const s = Math.sin(this.time * 7 + i.id); i.vx = i.dx * v * (0.5 + 0.5 * s) + -i.dz * s * 1.6; i.vz = i.dz * v * (0.5 + 0.5 * s) + i.dx * s * 1.6; } return;
      case 'steal': return this.steal(i, dt, c, d);
    }
    const q = Math.hypot(i.dx, i.dz) || 1, k = 1 - Math.exp(-9 * dt); i.vx += ((i.dx / q) * v - i.vx) * k; i.vz += ((i.dz / q) * v - i.vz) * k;
  }
  private steer(i: Item, x: number, z: number) { const p = this.next(i.x, i.z, (c, r) => c === Math.round(x) && r === Math.round(z)); if (p) { i.dx = p.x - i.x; i.dz = p.z - i.z; } }
  private steal(i: Item, dt: number, c: Cook, d: number) {
    let v = FOODS.goose.speed; const go = (x: number, z: number) => { const q = Math.hypot(x, z) || 1, k = 1 - Math.exp(-7 * dt); i.dx = x / q; i.dz = z / q; i.vx += (i.dx * v - i.vx) * k; i.vz += (i.dz * v - i.vz) * k; };
    if (i.loot) { i.calm += dt; if (i.calm > 9) { this.say('eat', i.x, i.z, { food: i.loot.food }); this.gone(i.loot); i.loot = null; i.calm = 0; i.wait = 3; i.mode = 'move'; return; } if (i.wait <= 0) { const far = this.floor().map(p => ({ p, q: Math.hypot(p.x - c.x, p.z - c.z) + this.rng.to(0, 3) })).sort((a, b) => b.q - a.q)[0].p; i.dx = far.x; i.dz = far.z; i.wait = 1.4; (i as any).goal = far; } const g = (i as any).goal, p = g && this.next(i.x, i.z, (x, z) => x === g.x && z === g.z); if (p) go(p.x - i.x, p.z - i.z); else go(i.x - c.x, i.z - c.z); return; }
    const things = this.time < 8 ? [] : this.spots.filter(s => s.type === 'counter' && s.item && !s.fire && this.open(s)); let best: Spot | null = null, q = 1e9; for (const s of things) { const e = Math.hypot(s.x - i.x, s.z - i.z); if (e < q) { q = e; best = s; } }
    if (best && i.wait <= 0) { const b = best; if (q < 1.25) { const l = b.item!; b.item = null; l.at = 'beak'; i.loot = l; i.calm = 0; i.wait = 0; l.x = i.x; l.z = i.z; this.say('steal', i.x, i.z, { food: l.food }); return; } const p = this.next(i.x, i.z, (x, z) => Math.abs(x - b.x) + Math.abs(z - b.z) === 1); if (p) return go(p.x - i.x, p.z - i.z); }
    v *= d < 2.2 ? 1 : 0.45; if (d < 2.2) return go(i.x - c.x + Math.sin(this.time * 2) * 1.2, i.z - c.z + Math.cos(this.time * 2) * 1.2); const a = Math.sin(this.time * 0.6 + i.id) * 3; go(Math.cos(a), Math.sin(a));
  }
  private floor() { const l: { x: number; z: number }[] = []; for (let z = 0; z < this.h; z++) for (let x = 0; x < this.w; x++) if (!this.solid(x, z)) l.push({ x, z }); return l; }
  /** The next step on the shortest way to a floor tile that fits, or null. */
  next(x: number, z: number, goal: (c: number, r: number) => boolean, avoid?: (c: number, r: number) => boolean): { x: number; z: number; n: number } | null {
    const p = this.free(x, z), sx = Math.round(p.x), sz = Math.round(p.z); if (goal(sx, sz)) return { x: sx, z: sz, n: 0 }; const from = new Int16Array(this.w * this.h).fill(-1), q = [sz * this.w + sx]; from[q[0]] = q[0];
    for (let k = 0; k < q.length; k++) { const c = q[k] % this.w, r = (q[k] / this.w) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cc = c + a, rr = r + b, j = rr * this.w + cc; if (this.solid(cc, rr) || from[j] >= 0 || avoid?.(cc, rr)) continue; from[j] = q[k]; if (goal(cc, rr)) { let e = j, n = 1; while (from[e] !== q[0]) { e = from[e]; n++; } return { x: e % this.w, z: (e / this.w) | 0, n }; } q.push(j); } } return null;
  }
  private fly(i: Item, dt: number) {
    i.vy -= 12 * dt; i.x += i.vx * dt; i.y += i.vy * dt; i.z += i.vz * dt; if (i.x < 0.4 || i.x > this.w - 1.4) { i.vx *= -0.4; i.x = clamp(i.x, 0.4, this.w - 1.4); } if (i.z < 0.4 || i.z > this.h - 1.4) { i.vz *= -0.4; i.z = clamp(i.z, 0.4, this.h - 1.4); }
    for (const c of this.cooks) if (c.i !== i.by && c.stun <= 0 && Math.hypot(c.x - i.x, c.z - i.z) < 0.6) { if (!c.hold) { this.toHand(c, i); return this.say('catch', c.x, c.z, { food: i.food, cook: c.i }); } if (c.hold.kind === 'plate' && this.fits(c.hold, i)) return this.plate(c.hold, i); }
    const s = this.grid[Math.round(i.z)]?.[Math.round(i.x)] ?? null; if (s && s.type !== 'bin' && s.type !== 'crate' && this.wants(s, i) && this.put(s, i, null)) return; if (i.y > 0.85 || (i.y > 0.05 && !s)) return; if (s && (s.type === 'counter' || s.type === 'bin') && this.put(s, i, null)) return;
    this.toFloor(i, i.x, i.z, i.vx * 0.3, i.vz * 0.3); i.stun = alive(i) ? 0.8 : 0; this.say('land', i.x, i.z, { food: i.food });
  }

  // --- What goes wrong in each kitchen
  private trouble(dt: number) {
    // Now and then something jumps out of its crate by itself.
    this.burst -= dt; if (this.burst <= 0) { this.burst = this.rng.to(11, 17) / (1 + (this.n - 1) * 0.22); const l = this.spots.filter(s => s.type === 'crate' && s.food !== 'goose' && !s.hop && this.open(s)); if (l.length && this.items.filter(i => i.at === 'floor' && alive(i)).length < 2 + this.n) { const s = this.rng.pick(l), i = this.make('food', s.food!), p = this.free(s.x, s.z); this.toFloor(i, p.x, p.z, (p.x - s.x) * 5, (p.z - s.z) * 5); this.say('burst', s.x, s.z, { food: s.food! }); } }
    if (this.has('thief') && !this.items.some(i => i.food === 'goose' && i.kind === 'food' && i.at === 'floor' && i.stage === 'raw')) { this.gooseWait -= dt; if (this.gooseWait <= 0) { this.gooseWait = 24; const l = this.floor().filter(p => this.near(p).d > 4), p = this.rng.pick(l.length ? l : this.floor()), g = this.make('food', 'goose'); this.toFloor(g, p.x, p.z); this.say('goose', p.x, p.z, { food: 'goose' }); } }
    if (this.has('tide')) { const p = (this.time - 22) % 26, old = this.gravyWarn, up = this.time > 22; this.gravyWarn = up && p < 2.2; if (this.gravyWarn && !old) this.say('tide', this.w / 2, this.h / 2); const to = up && p > 2 && p < 11 ? 1 : 0; this.tide += clamp(to - this.tide, -dt / 1.6, dt / 1.6); }
    if (this.has('tilt')) { const p = (this.time - 18) % 13, k = Math.floor((this.time - 18) / 13); if (this.time > 18) { if (this.phase !== k + 1) { this.phase = k + 1; const a = this.rng.pick([[1, 0], [-1, 0], [1, 0.5], [-1, -0.5], [0, 1], [0, -1]]); this.leanTo = { x: a[0], z: a[1] }; this.say('lean', this.w / 2, this.h / 2, { n: a[0] }); } const on = p > 1.6 && p < 7, was = Math.hypot(this.lean.x, this.lean.z), e = 1 - Math.exp(-2.4 * dt); this.lean.x += ((on ? this.leanTo.x : 0) - this.lean.x) * e; this.lean.z += ((on ? this.leanTo.z : 0) - this.lean.z) * e; if (was < 0.6 && Math.hypot(this.lean.x, this.lean.z) >= 0.6 && on) this.spill(); } }
    if (this.has('swap')) this.shuffle(dt); if (this.has('queen')) this.queen(dt);
  }
  /** Things on counters fall off on the lower side. */
  private spill() { const dx = Math.abs(this.leanTo.x) >= Math.abs(this.leanTo.z) ? Math.sign(this.leanTo.x) : 0, dz = dx ? 0 : Math.sign(this.leanTo.z); for (const s of this.spots) if (s.type === 'counter' && s.item && !this.solid(s.x + dx, s.z + dz)) { const i = s.item; s.item = null; this.toFloor(i, s.x + dx * 0.8, s.z + dz * 0.8, dx * 2, dz * 2); this.say('fall', i.x, i.z); } }
  private shuffle(dt: number) {
    if (this.swap) { const [a, b] = this.swap; a.shake = b.shake = Math.max(0, a.shake - dt); if (a.shake > 0) return; this.swap = null; if (a.fire || b.fire) return; for (const c of this.cooks) if (c.work === a || c.work === b) c.work = null; [a.fx, a.fz, b.fx, b.fz] = [a.x, a.z, b.x, b.z]; [a.x, a.z, b.x, b.z] = [b.x, b.z, a.x, a.z]; this.grid[a.z][a.x] = a; this.grid[b.z][b.x] = b; a.hop = b.hop = 1; this.say('hop', a.x, a.z); this.say('hop', b.x, b.z); return; }
    this.nextTrouble -= dt; if (this.nextTrouble > 0) return; this.nextTrouble = this.has('queen') ? 24 : 15; const l = this.spots.filter(s => s.type !== 'hatch' && !s.fire && this.open(s)), hot = l.filter(s => s.type !== 'counter' && s.type !== 'plates'); if (!hot.length) return; const a = this.rng.pick(hot), far = l.filter(s => s.type !== a.type && Math.hypot(s.x - a.x, s.z - a.z) > 3.5); if (!far.length) return; const b = this.rng.pick(far); a.shake = b.shake = 1.9; this.swap = [a, b]; this.say('shake', a.x, a.z); this.say('shake', b.x, b.z);
  }
  /** How full the Goose Queen is, 0 to 1. She pecks less often then. */
  get fed() { return clamp(this.score / this.goals[2], 0, 1); }
  private beak = 18;
  private queen(dt: number) {
    if (!this.peck) { this.beak -= dt; if (this.beak > 0) return; this.beak = 10 + 6 * this.fed; const spots = this.spots.filter(s => s.type === 'counter' && s.item && this.open(s)), c = this.rng.pick(this.cooks), s = spots.length && this.rng.next() < 0.35 ? this.rng.pick(spots) : null; this.peck = { x: s ? s.x : c.x, z: s ? s.z : c.z, t: 1.9 }; this.say('shadow', this.peck.x, this.peck.z); return; }
    const p = this.peck; p.t -= dt; if (p.t <= 0 && p.t + dt > 0) { const R = 1.3; this.say('peck', p.x, p.z);
      for (const c of this.cooks) if (Math.hypot(c.x - p.x, c.z - p.z) < R) { c.stun = 1.5; c.flat = 1.5; this.drop(c); this.say('flat', c.x, c.z, { cook: c.i }); } for (const i of this.items) if (i.at === 'floor' && i.kind === 'food' && Math.hypot(i.x - p.x, i.z - p.z) < R && !this.cooks.some(c => c.flat > 1.4 && Math.hypot(i.x - c.x, i.z - c.z) < 1)) { this.say('eat', i.x, i.z, { food: i.food }); this.gone(i); }
      for (const s of this.spots) if (s.type === 'counter' && s.item && Math.hypot(s.x - p.x, s.z - p.z) < R) { this.say('eat', s.x, s.z, { food: s.item.food }); this.gone(s.item); s.item = null; } } if (p.t < -0.7) this.peck = null;
  }

  // --- For the players
  get stars() { return this.goals.filter(s => this.score >= s).length; }
  /** What both buttons would do now. */
  hint(c: Cook): { a: string; b: string } {
    const i = c.hold, s = c.spot, f = c.item, name = (q: Item) => (q.kind === 'plate' ? 'plate' : FOODS[q.food].name.toLowerCase()); let a = '', b = 'Whack';
    if (!i) { if (f) a = `Grab ${name(f)}`; else if (s?.fire) a = ''; else if (s?.item) a = heats(s.type) && s.item.stage !== 'done' && s.item.stage !== 'burnt' ? '' : `Take ${name(s.item)}`; else if (s?.type === 'crate') a = `Take ${FOODS[s.food!].name.toLowerCase()}`; else if (s?.type === 'plates') a = 'Take plate'; if (s?.fire) b = 'Put out'; else if (s?.type === 'board' && s.item?.stage === 'raw') b = 'Chop'; }
    else { b = i.kind === 'food' ? 'Throw' : 'Dash'; if (s && this.dishUp(s, i)) a = 'Onto a plate'; else if (s && this.wants(s, i)) a = s.type === 'hatch' ? 'Serve' : s.type === 'bin' ? 'Throw away' : i.kind === 'plate' && s.item ? (s.item.kind === 'plate' ? 'Put together' : `Plate ${name(s.item)}`) : s.item ? 'Onto the plate' : s.type === 'crate' || s.type === 'plates' ? 'Put back' : s.type === 'board' ? 'Onto the board' : `Into the ${s.type}`; else if (!s || (s.type === 'counter' && !s.item)) a = 'Put down'; } return { a, b };
  }
}
