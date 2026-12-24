import { FOODS, ready, type Food } from './data.ts';
import { alive, heats, type Cook, type Input, type Item, type Kitchen, type Spot } from './kitchen.ts';

/** A computer cook. It plays behind the title page, and the tests use it to prove that every kitchen can be beaten. */
export class Bot {
  k: Kitchen; i: number; /** Seconds until the next button press, so it acts about as fast as a person. */ private hand = 0; private pace: number; job = ''; private stuck = 0; private lx = 0; private lz = 0;
  constructor(k: Kitchen, i: number, pace = 0.28) { this.k = k; this.i = i; this.pace = pace; }
  private to(c: Cook, t: { x: number; z: number }, near: boolean): Input {
    const k = this.k, goal = near ? (x: number, z: number) => Math.abs(x - t.x) + Math.abs(z - t.z) === 1 : (x: number, z: number) => x === Math.round(t.x) && z === Math.round(t.z), risky = (x: number, z: number) => (k.has('tide') && k.tiles[z][x] === '~' && (k.tide > 0.1 || k.gravyWarn)) || (!!k.peck && k.peck.t > 0 && Math.hypot(k.peck.x - x, k.peck.z - z) < 1.5);
    const p = k.next(c.x, c.z, goal, risky) ?? k.next(c.x, c.z, goal); if (!p) return { x: 0, z: 0, a: false, b: false };
    const end = p.n === 0, dx = (end ? t.x : p.x) - c.x, dz = (end ? t.z : p.z) - c.z, d = Math.hypot(dx, dz) || 1; if (end && !near && d < 0.7) return { x: dx / d * 0.2, z: dz / d * 0.2, a: false, b: false }; const s = end && near && d < 1.05 ? 0.3 : 1; return { x: (dx / d) * s, z: (dz / d) * s, a: false, b: false };
  }
  private use(c: Cook, s: Spot | null, b: 'a' | 'b', name: string): Input { this.job = name; if (!s) return { x: 0, z: 0, a: false, b: false }; const q = this.to(c, s, true); if (c.spot === s && this.hand <= 0 && !(b === 'a' && !c.hold && c.item)) { q[b] = true; this.hand = this.pace; } return q; }
  private closest<X extends { x: number; z: number }>(c: Cook, l: X[]): X | null { let best: X | null = null, d = 1e9; for (const s of l) { const q = Math.hypot(s.x - c.x, s.z - c.z); if (q < d) { d = q; best = s; } } return best; }
  think(): Input {
    const k = this.k, c = k.cooks[this.i], rest: Input = { x: 0, z: 0, a: false, b: false }; this.hand -= 1 / 60; if (c.stun > 0 || k.over) return rest; if (c.work) return rest;
    this.stuck += 1 / 60; if (Math.hypot(c.x - this.lx, c.z - this.lz) > 0.8) { this.stuck = 0; this.lx = c.x; this.lz = c.z; }
    if (this.job !== 'wait' && this.stuck > 2.2) { if (this.stuck > 2.9) this.stuck = 0; const a = Math.floor(k.time * 2) * 2.4 + this.i * 2; return { x: Math.cos(a), z: Math.sin(a), a: this.stuck === 0 && !!c.item && !c.hold, b: false }; }
    if (k.peck && k.peck.t > 0 && Math.hypot(k.peck.x - c.x, k.peck.z - c.z) < 1.7) { const p = k.next(c.x, c.z, (x, z) => Math.hypot(k.peck!.x - x, k.peck!.z - z) > 1.9); if (p) { const d = Math.hypot(p.x - c.x, p.z - c.z) || 1; return { x: (p.x - c.x) / d, z: (p.z - c.z) / d, a: false, b: false }; } }
    const others = k.cooks.filter(o => o !== c), spots = k.spots.filter(s => !s.fire && !s.hop && k.open(s)), free = (t: string) => spots.filter(s => s.type === t && !s.item && !others.some(o => o.spot === s && o.hold)), hold = c.hold, orders = [...k.orders].sort((a, b) => a.left - b.left);
    const plates: Item[] = k.items.filter(i => i.kind === 'plate' && i !== hold && i.at !== 'air');
    if (hold?.kind === 'plate') {
      if (k.match(hold)) return this.use(c, this.closest(c, spots.filter(s => s.type === 'hatch')), 'a', 'serve');
      const o = orders.find(o => hold.parts.every(f => o.dish.parts.includes(f)) && hold.parts.length < o.dish.parts.length); if (o) { const s = this.closest(c, spots.filter(s => s.item?.kind === 'food' && !o.dish.parts.every(f => hold.parts.includes(f)) && o.dish.parts.includes(s.item.food) && k.wants(s, hold))); if (s) return this.use(c, s, 'a', 'plate up'); const f = this.closest(c, k.items.filter(i => i.at === 'floor' && o.dish.parts.includes(i.food) && k.fits(hold, i))); if (f && !alive(f)) return this.pick(c, f); }
      if (!o && hold.parts.length) return this.use(c, this.closest(c, spots.filter(s => s.type === 'bin')), 'a', 'empty plate'); const s = this.closest(c, free('counter')); return s ? this.use(c, s, 'a', 'park plate') : rest;
    }
    if (hold) {
      const f = FOODS[hold.food], bin = () => this.use(c, this.closest(c, spots.filter(s => s.type === 'bin')), 'a', 'bin'); if (hold.stage === 'burnt') return bin();
      if (hold.stage === ready(hold.food)) { const p = this.closest(c, spots.filter(s => s.item?.kind === 'plate' && k.fits(s.item, hold) && orders.some(o => [...s.item!.parts, hold.food].every(q => o.dish.parts.includes(q))))); if (p) return this.use(c, p, 'a', 'add to plate'); if (hold.food === 'dough') return bin(); }
      else { const s = this.closest(c, free(hold.stage === 'raw' && f.board ? 'board' : f.heat!)); if (s) return this.use(c, s, 'a', 'next step'); if (alive(hold)) { const crate = spots.find(s => s.type === 'crate' && s.food === hold.food); if (crate) return this.use(c, crate, 'a', 'back'); } }
      const s = this.closest(c, free('counter')); return s ? this.use(c, s, 'a', 'store') : bin();
    }
    const fire = this.closest(c, k.spots.filter(s => s.fire && k.open(s) && !others.some(o => o.work === s))); if (fire) return this.use(c, fire, 'b', 'fire');
    const pest = this.closest(c, k.items.filter(i => i.at === 'floor' && alive(i) && i.stun <= 0 && i.mode !== 'under' && (i.loot || Math.hypot(i.x - c.x, i.z - c.z) < 1.8))); if (pest && Math.hypot(pest.x - c.x, pest.z - c.z) < (pest.loot ? 7 : 1.8)) return this.chase(c, pest);
    // Take burnt things away.
    const coal = this.closest(c, spots.filter(s => s.item?.stage === 'burnt' && s.item.kind === 'food' && !others.some(o => o.spot === s))); if (coal) return this.use(c, coal, 'a', 'coal');
    const raw = this.closest(c, spots.filter(s => s.type === 'board' && s.item?.stage === 'raw' && !others.some(o => o.work === s))); if (raw) return this.use(c, raw, 'b', 'chop');
    // A finished plate that somebody parked.
    const full = this.closest(c, spots.filter(s => s.item?.kind === 'plate' && k.match(s.item) && !others.some(o => o.spot === s))); if (full) return this.use(c, full, 'a', 'fetch dish');
    // What do the open orders need, what is there already?
    const have = new Map<Food, number>(); for (const i of k.items) if (i.kind === 'food' && i.stage !== 'burnt' && !(i.at === 'floor' && alive(i))) have.set(i.food, (have.get(i.food) ?? 0) + 1); for (const p of k.items) if (p.kind === 'plate') for (const f of p.parts) have.set(f, (have.get(f) ?? 0) + 1);
    const done = (f: Food) => spots.some(s => s.item?.kind === 'food' && s.item.food === f && s.item.stage === ready(f)), carried = others.some(o => o.hold?.kind === 'plate');
    // An order whose parts are all ready gets its plate.
    for (const o of orders) { const p = plates.find(p => p.at === 'spot' && p.parts.length && p.parts.every(f => o.dish.parts.includes(f)) && o.dish.parts.every(f => p.parts.includes(f) || done(f))); if (p && !others.some(q => q.spot?.item === p)) { const s = spots.find(s => s.item === p); if (s) return this.use(c, s, 'a', 'complete'); } }
    if (!carried || k.n > 2) for (const o of orders) if (o.dish.parts.every(done) || o.dish.parts.some(f => f === 'dough' && done(f))) { const s = this.closest(c, [...spots.filter(s => s.item?.kind === 'plate' && !s.item.parts.length), ...spots.filter(s => s.type === 'plates')]); if (s && !others.some(q => q.hold?.kind === 'plate' && !q.hold.parts.length)) return this.use(c, s, 'a', 'plate'); }
    // Rescue what is about to burn.
    const hot = this.closest(c, spots.filter(s => heats(s.type) && s.item?.stage === 'done' && s.over > 5 && !others.some(o => o.spot === s))); if (hot && hot.item!.food !== 'dough' && free('counter').length) return this.use(c, hot, 'a', 'rescue');
    // Cut things that wait on a board or counter.
    const cut = this.closest(c, spots.filter(s => s.item?.kind === 'food' && s.item.stage === 'cut' && !heats(s.type) && (s.item.food === 'carrot' ? s.type === 'board' && free('board').length < 1 : free(FOODS[s.item.food].heat!).length > 0) && !others.some(o => o.spot === s))); if (cut) return this.use(c, cut, 'a', 'cut');
    for (const o of orders) for (const f of [...o.dish.parts].sort((a, b) => FOODS[b].cook - FOODS[a].cook)) { const n = have.get(f) ?? 0; if (n > 0) { have.set(f, n - 1); continue; } const info = FOODS[f]; if (!free(info.board ? 'board' : info.heat!).length || (info.heat && !free(info.heat).length)) continue; const loose = this.closest(c, k.items.filter(i => i.at === 'floor' && i.food === f && i.kind === 'food' && alive(i) && i.mode !== 'under' && !i.loot)); if (loose && Math.hypot(loose.x - c.x, loose.z - c.z) < 4) return this.chase(c, loose); const s = this.closest(c, spots.filter(s => s.type === 'crate' && s.food === f)); if (s && !others.some(o => !o.hold && o.spot === s)) return this.use(c, s, 'a', 'fetch ' + f); }
    const lost = this.closest(c, k.items.filter(i => i.at === 'floor' && !alive(i) && i.mode !== 'under')); if (lost) return this.pick(c, lost); this.job = 'wait'; return rest;
  }
  private pick(c: Cook, i: Item): Input { this.job = 'pick up'; const q = this.to(c, i, false); if ((c.item === i || (!c.spot && Math.hypot(i.x - c.x, i.z - c.z) < 0.6)) && this.hand <= 0) { q.a = true; this.hand = this.pace; } return q; }
  private chase(c: Cook, i: Item): Input { this.job = 'chase'; if (i.stun > 0) return this.pick(c, i); const q = this.to(c, i, false), dx = i.x - c.x, dz = i.z - c.z, d = Math.hypot(dx, dz) || 1; if (d < 1.2) { q.x = dx / d; q.z = dz / d; if (this.hand <= 0 && c.wait <= 0 && (dx * c.fx + dz * c.fz) / d > 0.4) { q.b = true; this.hand = this.pace; } } return q; }
}
