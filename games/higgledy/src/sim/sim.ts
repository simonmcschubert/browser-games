import { AABB, Body, PolygonShape, RevoluteJoint, Rot, testOverlap, Transform, Vec2, WeldJoint, World, type Fixture, type Joint } from 'planck';
import type { Difficulty } from '../../../../shared/difficulty.ts';
import { KINDS, solid, SPECIES, type Kind, type Pt, type Species } from './creatures.ts';

export type Mode = 'tower' | 'scale' | 'planet' | 'ceiling';
export const MODES: Mode[] = ['tower', 'scale', 'planet', 'ceiling'];
/** What a difficulty changes. `sink`: units per second. `chances`: more or fewer falls. `goal`: how high or how many. Upside down never gets deeper than on medium, that is hard enough. `animals`: how many there are for the planet. `grip`: how much weight a grip bears. */
export interface Rules { sink: number; chances: number; goal: number; animals: number; grip: number }
export const RULES: Record<Difficulty, Rules> = {
  veryEasy: { sink: 1, chances: 2, goal: 0.7, animals: 1.4, grip: 1.5 }, easy: { sink: 1.25, chances: 1, goal: 0.85, animals: 1.2, grip: 1.2 }, medium: { sink: 1.5, chances: 0, goal: 1, animals: 1, grip: 1 },
  hard: { sink: 2.1, chances: -1, goal: 1.1, animals: 0.9, grip: 0.96 }, veryHard: { sink: 2.8, chances: -2, goal: 1.2, animals: 0.8, grip: 0.92 },
};
/** What a player does in one step: slide sideways (in units), quarter turns, and sinking faster. */
export interface Input { dx: number; turn: number; fast: boolean }
export const REST: Input = { dx: 0, turn: 0, fast: false };

/** All sizes and timings. Lengths in units, times in seconds. */
export const T = {
  dt: 1 / 60, gravity: 10, fast: 8, slide: 16, wait: 0.55, hold: 3, chances: [5, 6, 7, 8], solo: 3, /** Falls within this time cost one chance together. */ group: 1.6,
  tower: { goal: 12, half: 2.6, reach: 3.7, /** After this time the finish comes down, so every race ends. */ patience: 120, sinking: 0.06, /** So low that a single animal reaches it. */ least: 0.6, /** When nobody has won by now, the highest tower so far wins. On a tie the first player does. */ end: 330 },
  scale: { half: 10.5, stiff: 2300, damp: 2600, most: 0.5, goal: [14, 18, 22, 25] },
  planet: { r: 2.5, ring: 6.3, stars: 12, reach: 1.35, roll: 0.7, /** It turns in its sleep, so every star comes around. Radians per second. */ turn: 0.11, animals: [28, 34, 39, 44] },
  ceiling: { half: 9, goal: [7, 7.6, 8, 8.4], floor: -15, grip: 190 },
};

export interface Beast { id: number; kind: Kind; sp: Species; body: Body; /** Who placed it. */ by: number; age: number; /** How long it has been lying still. */ still: number; /** 0 to 1: how close its grips are to letting go. */ strain: number; grips: { joint: Joint; /** The weight it bears. */ most: number; over: number }[]; falling: boolean }
export interface Held { id: number; kind: Kind; sp: Species; /** Place along the ground, or the angle around the planet. */ u: number; /** Height, or the distance from the middle of the planet. */ v: number; to: number; /** Quarter turns, and the angle on the way there. */ q: number; rot: number; age: number }
export interface Ev { k: 'turn' | 'land' | 'fall' | 'lost' | 'star' | 'count' | 'grip' | 'rip' | 'new' | 'end'; x: number; y: number; who: number; site: number; n: number; kind?: Kind }
export interface Player { i: number; site: Site; held: Held | null; wait: number; turn: number; away: boolean; lost: number; placed: number }

export function random(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shapes = new Map<Kind, PolygonShape[]>(); const shapesOf = (k: Kind) => { let s = shapes.get(k); if (!s) shapes.set(k, (s = SPECIES[k].parts.map(p => new PolygonShape(solid(p).map(([x, y]) => new Vec2(x, y)))))); return s; };
const block = (x: number, y: number, w: number, h: number) => new PolygonShape([new Vec2(x - w, y - h), new Vec2(x + w, y - h), new Vec2(x + w, y + h), new Vec2(x - w, y + h)]);

/** One place where animals are stacked. In Tower everyone has one, in the other modes all share one. */
export class Site {
  i: number; mode: Mode; world: World; ground: Body; /** The balance or the planet. */ base: Body; beasts: Beast[] = []; /** Height of what lies still, or the depth of what hangs. */ top = 0; best = 0; held = 0; /** The last number called out while the goal is held. */ bell = 0;
  constructor(i: number, mode: Mode) {
    this.i = i; this.mode = mode; const w = (this.world = new World({ gravity: new Vec2(0, mode === 'planet' ? 0 : -T.gravity), allowSleep: mode === 'tower' })); this.ground = this.base = w.createBody();
    if (mode === 'tower') this.ground.createFixture({ shape: block(0, -1.5, T.tower.half, 1.5), friction: 0.9 });
    if (mode === 'ceiling') this.ground.createFixture({ shape: block(0, 1, T.ceiling.half, 1), friction: 0.9 });
    if (mode === 'scale') {
      const b = (this.base = w.createBody({ type: 'dynamic', angularDamping: 0.6 })), n = T.scale.half; b.createFixture({ shape: block(0, 0, n, 0.25), density: 1.4, friction: 0.3 }); for (const s of [-1, 1]) b.createFixture({ shape: block(s * (n - 0.15), 0.45, 0.15, 0.25), density: 1, friction: 0.3 });
      w.createJoint(new RevoluteJoint({ enableLimit: true, lowerAngle: -T.scale.most, upperAngle: T.scale.most }, this.ground, b, new Vec2(0, 0)));
    }
    if (mode === 'planet') { const b = (this.base = w.createBody({ type: 'dynamic' })), pts = (k: number) => Array.from({ length: 9 }, (_, i) => { const a = ((k * 8 + i) / 32) * Math.PI * 2; return new Vec2(Math.cos(a) * T.planet.r, Math.sin(a) * T.planet.r); }); for (let k = 0; k < 4; k++) b.createFixture({ shape: new PolygonShape([new Vec2(0, 0), ...pts(k)]), density: 3, friction: 0.95 }); w.createJoint(new RevoluteJoint({}, this.ground, b, new Vec2(0, 0))); }
  }
  get radial() { return this.mode === 'planet'; }
  /** The direction in which a held animal travels: down, up, or towards the planet. */
  get way() { return this.mode === 'ceiling' ? 1 : -1; }
  pose(h: { u: number; v: number; rot: number }, out = new Transform()) { return this.radial ? place(out, Math.sin(h.u) * h.v, Math.cos(h.u) * h.v, h.rot - h.u) : place(out, h.u, h.v, h.rot); }
  /** Whether an animal in this pose would touch anything. */
  touches(kind: Kind, xf: Transform): boolean {
    let hit = false; for (const s of shapesOf(kind)) { const box = new AABB(); s.computeAABB(box, xf, 0); this.world.queryAABB(box, (f: Fixture) => { if (!f.getFilterMaskBits()) return true; if (testOverlap(f.getShape(), 0, s, 0, f.getBody().getTransform(), xf)) hit = true; return !hit; }); if (hit) break; } return hit;
  }
  /** Where a held animal would touch down if it went straight on now. null: nowhere. */
  target(h: Held): number | null { const end = this.mode === 'tower' ? -3 : this.mode === 'scale' ? -6 : this.radial ? 0 : 0.5, xf = new Transform(); for (let v = h.v; this.way < 0 ? v > end : v < end; v += this.way * 0.12) if (this.touches(h.kind, this.pose({ u: h.u, v, rot: (h.q * Math.PI) / 2 }, xf))) return v; return null; }
}
function place(xf: Transform, x: number, y: number, a: number) { xf.p.x = x; xf.p.y = y; xf.q = Rot.neo(a); return xf; }

/** The whole game without pictures. The same seed and input give the same game. */
export class Sim {
  mode: Mode; n: number; difficulty: Difficulty; rules: Rules; sites: Site[]; players: Player[]; events: Ev[] = []; time = 0; over = false; won = false; /** Tower: who won. */ winner = -1; /** Tower with one player has no finish. */ solo: boolean; goal: number; /** Tower: where the finish is before it comes down. */ finish: number; chances: number; most: number; /** Planet: which stars shine. */ stars: boolean[] = []; /** Planet: animals that are left. */ left = 0; count = 0;
  /** How far the group is: animals on board, stars, or depth. */ progress = 0; private ids = 0; private kinds: Kind[] = []; private rnd: () => number; private lastFall = -9;
  constructor(mode: Mode, n: number, seed: number, difficulty: Difficulty = 'medium') {
    this.mode = mode; this.n = n; this.difficulty = difficulty; const r = (this.rules = RULES[difficulty]); this.finish = T.tower.goal * r.goal; this.rnd = random(seed); this.solo = mode === 'tower' && n === 1; const k = Math.max(0, Math.min(3, n - 1)); this.goal = mode === 'tower' ? this.finish : mode === 'scale' ? Math.round(T.scale.goal[k] * r.goal) : mode === 'planet' ? T.planet.stars : T.ceiling.goal[k] * Math.min(1, r.goal);
    this.most = this.chances = (this.solo ? T.solo : mode === 'tower' || mode === 'planet' ? Infinity : T.chances[k]) + r.chances; if (mode === 'planet') { this.stars = Array(T.planet.stars).fill(false); this.left = Math.round(T.planet.animals[k] * r.animals); }
    this.sites = Array.from({ length: mode === 'tower' ? n : 1 }, (_, i) => new Site(i, mode)); this.players = Array.from({ length: n }, (_, i) => ({ i, site: this.sites[mode === 'tower' ? i : 0], held: null, wait: 0.4 + (mode === 'tower' ? 0 : i * 0.9), turn: 0, away: false, lost: 0, placed: 0 }));
  }
  /** Everyone gets the same animals in the same order. Each kind comes once before any comes again. */
  private kind(turn: number): Kind { while (this.kinds.length <= turn) { const bag = this.kinds.length ? [...KINDS] : KINDS.filter(k => k !== 'snail' && k !== 'giraffe'); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } this.kinds.push(...bag); } return this.kinds[turn]; }
  /** How far to the side a player can go. */
  get reach() { return { tower: T.tower.reach, scale: T.scale.half + 0.6, planet: T.planet.reach, ceiling: T.ceiling.half - 0.8 }[this.mode]; }
  private say(k: Ev['k'], x = 0, y = 0, who = -1, site = 0, n = 0, kind?: Kind) { this.events.push({ k, x, y, who, site, n, kind }); }
  private start(site: Site) { let far = site.top; for (const b of site.beasts) if (!b.falling) { const box = bounds(b.body); far = site.mode === 'ceiling' ? Math.max(far, -box.lowerBound.y) : site.radial ? 0 : Math.max(far, box.upperBound.y); } return { tower: far + 6, scale: Math.max(7.5, Math.min(11, far + 5)), planet: 9.2, ceiling: Math.max(T.ceiling.floor + 0.8, -far - 6.5) }[site.mode]; }
  private deal(p: Player) {
    if (this.mode === 'planet') { if (this.left < 1) return; this.left--; } const kind = this.kind(p.turn + (this.mode === 'tower' ? 0 : p.i * 7)); p.turn++;
    // Partners start next to each other, so nobody covers anybody.
    const u = this.mode === 'tower' || this.n === 1 ? 0 : ((p.i - (this.n - 1) / 2) / this.n) * this.reach * 1.4; p.held = { id: ++this.ids, kind, sp: SPECIES[kind], u, to: u, v: this.start(p.site), q: 0, rot: 0, age: 0 }; this.say('new', 0, 0, p.i, p.site.i, 0, kind);
  }
  /** A player who has gone. The animal in the air goes with them. */
  leave(i: number, away = true) { const p = this.players[i]; p.away = away; if (away) { if (p.held && this.mode === 'planet') this.left++; p.held = null; } }

  private move(p: Player, q: Input) {
    const h = p.held!, s = p.site, per = s.radial ? 1 / 5.5 : 1, dt = T.dt; h.age += dt; if (q.turn) { h.q += q.turn; this.say('turn', 0, 0, p.i, s.i); }
    h.to = Math.max(-this.reach, Math.min(this.reach, h.to + q.dx * per)); const xf = new Transform(), goal = (h.q * Math.PI) / 2, was = h.rot; h.rot += (goal - h.rot) * 0.24; if (Math.abs(goal - h.rot) < 0.01) h.rot = goal;
    // A turn that would hit something first makes room.
    if (h.rot !== was && s.touches(h.kind, s.pose(h, xf))) { let free = false; for (const d of [0.25, 0.5, 0.8, 1.2]) { if (!s.touches(h.kind, s.pose({ ...h, v: h.v - s.way * d }, xf))) { h.v -= s.way * d; free = true; break; } } if (!free) { h.rot = was; h.q = Math.round(was / (Math.PI / 2)); } }
    const du = Math.max(-T.slide * dt * per, Math.min(T.slide * dt * per, (h.to - h.u) * 0.35)); if (Math.abs(du) > 1e-4) { if (s.touches(h.kind, s.pose({ ...h, u: h.u + du }, xf))) h.to = h.u; else h.u += du; }
    const dv = s.way * (q.fast ? T.fast : this.rules.sink * (h.age < 0.5 ? 2 : 1)) * dt; if (s.touches(h.kind, s.pose({ ...h, v: h.v + dv }, xf))) return this.drop(p); h.v += dv;
    if (this.mode === 'tower' ? h.v < -3 : this.mode === 'scale' ? h.v < -6 : false) { this.say('fall', h.u, h.v, p.i, s.i, 0, h.kind); this.say('lost', h.u, h.v, p.i, s.i, 0, h.kind); p.held = null; p.wait = T.wait; this.lose(p.i); }
  }
  private drop(p: Player) {
    const h = p.held!, s = p.site, xf = s.pose(h); // Something may have swung into the animal meanwhile: then it gets out of the way first.
    if (s.touches(h.kind, xf)) for (const d of [0.05, 0.12, 0.25, 0.45, 0.7]) { s.pose({ ...h, v: h.v - s.way * d }, xf); if (!s.touches(h.kind, xf)) break; }
    const dir = s.radial ? new Vec2(-Math.sin(h.u), -Math.cos(h.u)) : new Vec2(0, s.way), body = s.world.createBody({ type: 'dynamic', position: new Vec2(xf.p.x, xf.p.y), angle: s.radial ? h.rot - h.u : h.rot, linearVelocity: new Vec2(dir.x * 1.2, dir.y * 1.2), linearDamping: 0.05, angularDamping: 1.6, bullet: false });
    for (const f of shapesOf(h.kind)) body.createFixture({ shape: f, density: h.sp.density, friction: 0.88, restitution: h.sp.bounce }); if (this.mode === 'ceiling') body.setGravityScale(0);
    s.beasts.push({ id: h.id, kind: h.kind, sp: h.sp, body, by: p.i, age: 0, still: 0, strain: 0, grips: [], falling: false }); this.say('land', xf.p.x, xf.p.y, p.i, s.i, 0, h.kind); p.held = null; p.wait = T.wait; p.placed++;
  }
  private lose(who: number) { if (who >= 0) this.players[who].lost++; if (this.chances === Infinity || this.time - this.lastFall < T.group) return; this.lastFall = this.time; this.chances--; if (this.chances < 1) this.end(false); }
  private end(won: boolean, winner = -1) { if (this.over) return; this.over = true; this.won = won; this.winner = winner; this.say('end', 0, 0, winner, 0, won ? 1 : 0); }

  /** Grips everything the animal touches: one springy grip for each neighbour. The two no longer push each other, otherwise the push of the landing stays in the grip. A wide touch holds more than a corner. */
  private hold(s: Site, b: Beast) {
    const found = new Map<Body, Vec2[]>(); for (let e = b.body.getContactList(); e; e = e.next) { const c = e.contact, o = e.other; if (!o || !c.isTouching() || s.beasts.some(q => q.body === o && q.falling)) continue; const m = c.getWorldManifold(null); for (const q of m?.points.slice(0, m.pointCount) ?? []) found.set(o, [...(found.get(o) ?? []), new Vec2(q.x, q.y)]); }
    for (const [other, at] of [...found].slice(0, 3)) {
      const mid = new Vec2(0, 0); for (const q of at) mid.add(q); mid.mul(1 / at.length); const wide = Math.min(1, Math.max(...at.map(q => Vec2.distance(q, mid))) / 0.5), joint = s.world.createJoint(new WeldJoint({ collideConnected: false, frequencyHz: 1.5 + wide * 2.5, dampingRatio: 0.6 }, other, b.body, mid));
      if (joint) b.grips.push({ joint, most: T.ceiling.grip * this.rules.grip * (0.6 + 0.4 * wide) * (b.sp.habit === 'sticks' ? 1.6 : 1), over: 0 }); this.say('grip', mid.x, mid.y, b.by, s.i, 0, b.kind);
    }
  }
  private physics(s: Site) {
    if (s.mode === 'scale') { const a = s.base.getAngle(); s.base.applyTorque(-T.scale.stiff * a - T.scale.damp * s.base.getAngularVelocity(), true); }
    if (s.radial) for (const b of s.beasts) { const p = b.body.getPosition(), r = Math.max(0.5, Math.hypot(p.x, p.y)), m = b.body.getMass(); b.body.applyForceToCenter(new Vec2((-p.x / r) * T.gravity * m, (-p.y / r) * T.gravity * m - T.planet.roll * m), true); }
    if (s.radial) s.base.applyTorque((T.planet.turn - s.base.getAngularVelocity()) * s.base.getInertia() * 1.6, true);
    s.world.step(T.dt, 10, 8);
    for (const b of s.beasts) {
      b.age += T.dt; const v = b.body.getLinearVelocity(), w = s.radial ? s.base.getAngularVelocity() : 0, p = b.body.getPosition(), slow = Math.hypot(v.x + p.y * w, v.y - p.x * w) < 0.4 && Math.abs(b.body.getAngularVelocity() - w) < 0.4; b.still = slow ? b.still + T.dt : 0;
      if (s.mode === 'ceiling') this.hang(s, b); else if (b.sp.habit === 'sticks' && !b.grips.length && b.age < 2 && b.age > 0.05) this.hold(s, b);
      if (b.sp.habit === 'sleeps' && b.still > 2.5 && b.body.getAngularDamping() < 2 && s.mode !== 'ceiling') { b.body.setAngularDamping(4); b.body.setLinearDamping(0.6); }
      const gone = s.mode === 'tower' ? p.y < -3.2 : s.mode === 'scale' ? p.y < -6 : s.mode === 'ceiling' ? p.y < T.ceiling.floor : Math.hypot(p.x, p.y) > 13; if (!b.falling && (s.mode === 'tower' ? p.y < -0.6 : s.mode === 'scale' ? p.y < -4.6 : false)) { b.falling = true; this.say('fall', p.x, p.y, b.by, s.i, 0, b.kind); }
      if (gone) { this.say('lost', p.x, p.y, b.by, s.i, 0, b.kind); this.lose(b.by); b.falling = true; b.id = -1; /* The physics removes the joints of a body together with it. */ for (const o of s.beasts) o.grips = o.grips.filter(g => g.joint.getBodyA() !== b.body && g.joint.getBodyB() !== b.body); s.world.destroyBody(b.body); }
    }
    s.beasts = s.beasts.filter(b => b.id >= 0);
  }
  /** Upside down: grips form on touching and rip under too much weight. */
  private hang(s: Site, b: Beast) {
    if (b.falling) return; if (b.age < 0.3) { if (!b.grips.length) { b.body.setLinearVelocity(new Vec2(0, 1.2)); b.body.setAngularVelocity(0); } if (b.age > 0.1 && !b.grips.length) this.hold(s, b); if (b.grips.length) b.body.setGravityScale(Math.min(1, b.age / 0.3)); return; }
    b.body.setGravityScale(1); let worst = 0;
    // Joints vanish together with the body they held on to.
    b.grips = b.grips.filter(g => { const held = g.joint.getBodyA(); if (held !== s.ground && !s.beasts.some(q => q.body === held && !q.falling)) { s.world.destroyJoint(g.joint); return false; } const f = g.joint.getReactionForce(60).length(); worst = Math.max(worst, f / g.most); g.over = f > g.most ? g.over + T.dt : 0; if (g.over < 0.25) return true; const at = g.joint.getAnchorB(); this.say('rip', at.x, at.y, b.by, s.i, 0, b.kind); s.world.destroyJoint(g.joint); return false; });
    b.strain += (Math.min(1, worst) - b.strain) * 0.1; if (!b.grips.length) this.plunge(s, b);
  }

  /** Whoever falls takes nobody along and hits nobody. */
  private plunge(s: Site, b: Beast) { b.falling = true; b.strain = 0; for (let f = b.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0 }); const p = b.body.getPosition(); this.say('fall', p.x, p.y, b.by, s.i, 0, b.kind); }
  /** How long the goal has been reached, with a number every second. */
  private wait(s: Site, good: boolean, winner: number) { if (!good) { s.held = Math.max(0, s.held - T.dt * 3); if (!s.held) s.bell = 0; return; } s.held += T.dt; const k = Math.ceil(s.held); if (k > s.bell && k <= T.hold) { s.bell = k; this.say('count', 0, 0, winner, s.i, T.hold + 1 - k); } }
  private judge() {
    this.look(); const there = this.sites.filter(s => s.held >= T.hold).sort((a, b) => b.top - a.top); if (there.length) this.end(true, this.mode === 'tower' ? there[0].i : -1); else if (this.mode === 'tower' && !this.solo && this.time > T.tower.end) this.end(true, [...this.sites].sort((a, b) => b.best - a.best)[0].i);
  }
  private look() {
    for (const s of this.sites) {
      if (this.mode === 'tower') { s.top = s.beasts.reduce((m, b) => (b.still > 0.35 && !b.falling ? Math.max(m, bounds(b.body).upperBound.y) : m), 0); s.best = Math.max(s.best, s.top); if (!this.solo) { if (this.time > T.tower.patience) this.goal = Math.max(T.tower.least, this.finish - (this.time - T.tower.patience) * T.tower.sinking); this.wait(s, s.top >= this.goal, s.i); } else this.progress = s.best; }
      if (this.mode === 'scale') { this.progress = s.beasts.filter(b => !b.falling && b.age > 0.6).length; this.wait(s, this.progress >= this.goal, -1); }
      if (this.mode === 'ceiling') { s.top = s.beasts.reduce((m, b) => (b.falling || b.age < 0.6 ? m : Math.max(m, -bounds(b.body).lowerBound.y)), 0); s.best = Math.max(s.best, s.top); this.progress = s.top; this.wait(s, s.top >= this.goal, -1); }
      if (this.mode === 'planet') {
        this.stars.forEach((on, i) => { if (on) return; const at = this.star(i), xf = place(new Transform(), at[0], at[1], 0); for (const b of s.beasts) if (b.age > 0.5) for (let f = b.body.getFixtureList(); f; f = f.getNext()) if (testOverlap(f.getShape(), 0, SPARK, 0, b.body.getTransform(), xf)) { this.stars[i] = true; this.progress++; this.say('star', at[0], at[1], b.by, 0, this.progress); return; } });
        if (this.progress >= this.goal) this.end(true); else if (this.left < 1 && this.players.every(p => !p.held) && s.beasts.every(b => b.age > 5) && s.beasts.at(-1)!.age > 9) this.end(false);
      }
    }
  }
  star(i: number): Pt { const a = ((i + 0.5) / T.planet.stars) * Math.PI * 2; return [Math.sin(a) * T.planet.ring, Math.cos(a) * T.planet.ring]; }
  /** One to three for a success of the group, none for a brave attempt. */
  get rating() { if (!this.won || this.mode === 'tower') return 0; const lost = this.mode === 'planet' ? (this.left >= 8 * this.rules.animals ? 0 : this.left >= 3 * this.rules.animals ? 2 : 9) : this.most - this.chances; return lost < 2 ? 3 : lost < 4 ? 2 : 1; }
  step(input: Input[]) {
    if (this.over) return; this.time += T.dt; for (const p of this.players) { if (p.away) continue; if (p.held) this.move(p, input[p.i] ?? REST); else if ((p.wait -= T.dt) <= 0) this.deal(p); if (this.over) return; } for (const s of this.sites) { this.physics(s); if (this.over) return; } this.judge();
  }
}
const SPARK = new PolygonShape([[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]].map(([x, y]) => new Vec2(x, y)));
export function bounds(b: Body): AABB { let all: AABB | null = null; for (let f = b.getFixtureList(); f; f = f.getNext()) { const q = new AABB(); f.getShape().computeAABB(q, b.getTransform(), 0); all = all ? combine(all, q) : q; } return all!; }
function combine(a: AABB, b: AABB) { const c = new AABB(); c.combine(a, b); return c; }
