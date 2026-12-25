import type { Difficulty } from '../../../../shared/difficulty.ts';
import { BOSS, CROWD, FEET, FOES, HALL, HALLS, HEAD, room, ROOMS, RULES, SIDE, STARS, STATIONS, T, type Kind, type Rules, type Station } from './data.ts';
import { DREAM, type From, type Mood, type Part } from './night.ts';

export interface Input { x: number; y: number; /** Tapped now. */ a: boolean; b: boolean; /** Held down. */ ha: boolean; hb: boolean }
export const REST: Input = { x: 0, y: 0, a: false, b: false, ha: false, hb: false };
export interface Crew { i: number; /** The dream creature that helps, not a player. */ zed: boolean; x: number; y: number; face: number; walk: number; at: Station | null; mending: Station | null; /** Last stick position, to feel a tickle. */ px: number; py: number; did: { shots: number; pops: number; mends: number; blocks: number; sneezes: number; sheep: number; run: number } }
export interface Post { wear: number; broken: boolean; fixed: number; by: number }
/** `s`: what it is doing, `st`: for how long. `a`: an angle or a height that belongs to it. */
export interface Foe { id: number; kind: Kind; x: number; y: number; vx: number; vy: number; hp: number; t: number; s: number; st: number; a: number; hit: number; gone: boolean }
export interface Shot { id: number; kind: 'shout' | 'sugar' | 'key'; x: number; y: number; vx: number; vy: number; t: number; by: number; gone: boolean }
export interface Sheep { id: number; x: number; y: number; got: boolean }
export interface Moon { id: number; x: number; y: number; r: number; open: number; on: boolean }
export interface Ev { k: 'shout' | 'hit' | 'pop' | 'hurt' | 'break' | 'mend' | 'fixing' | 'on' | 'off' | 'block' | 'blink' | 'flap' | 'sneeze' | 'sheep' | 'moon' | 'part' | 'land' | 'rise' | 'note' | 'grab' | 'boss' | 'fall' | 'full' | 'end'; x: number; y: number; who?: number; kind?: Kind; station?: Station; n?: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The short way from one angle to another. */
export const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** The point on the outline of the head, `out` units further away. */
export const rim = (a: number, out = 0) => ({ x: Math.cos(a) * (HEAD.rx + out), y: Math.sin(a) * (HEAD.ry + out) });
/** Below 1: something with this radius touches the head. */
const near = (dx: number, dy: number, r: number) => Math.hypot(dx / (HEAD.rx + r), dy / (HEAD.ry + r));

/** How far a point is inside the rooms and corridors (positive), and the way to the middle of the nearest one. */
export function inside(x: number, y: number) {
  let best = -1e9, tx = 0, ty = 0; const look = (cx: number, cy: number, r: number) => { const d = r - Math.hypot(x - cx, y - cy); if (d > best) { best = d; tx = cx; ty = cy; } };
  for (const r of ROOMS) look(r.x, r.y, r.r);
  for (const [a, b] of HALLS) { const p = ROOMS[a], q = ROOMS[b], dx = q.x - p.x, dy = q.y - p.y, k = clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy), 0, 1); look(p.x + dx * k, p.y + dy * k, HALL); }
  return { depth: best, tx, ty };
}

export class Dream {
  /** The middle of the head in the world. */ x = 0; y = 0; vx = T.drift; vy = 0; time = 0; sleep = 100; score = 0; pops = 0; counted = 0; safe = 0; over = false;
  crew: Crew[] = []; posts = Object.fromEntries(STATIONS.map(s => [s, { wear: 0, broken: false, fixed: 0, by: -1 }])) as Record<Station, Post>;
  foes: Foe[] = []; shots: Shot[] = []; sheep: Sheep[] = []; moons: Moon[] = []; events: Ev[] = [];
  /** Angles where the mouth and the eyelid sit now, and where they should go. */ mouth = 0.9; lid = -0.6; private mouthTo = 0.9; private lidTo = -0.6; charge = 0.35; blink = 0; private blinkRest = 0; flapRest = 0; private load = 0; private talked = 0;
  part = 0; /** Where the part began, and how long it runs. */ from = 0; partTime = 0; private wave = 0; private flock = 0; private id = 1; private seed: number; readonly n: number; readonly parts: Part[]; readonly difficulty: Difficulty; private rules: Rules;
  /** `helper`: Zed comes along. Zed is the last one of the crew. */
  constructor(n: number, seed = 1, helper = false, parts = DREAM, difficulty: Difficulty = 'medium') {
    this.n = n; this.difficulty = difficulty; this.rules = RULES[difficulty]; this.parts = parts; this.seed = seed >>> 0 || 1; const spots = [[-14, -14], [16, -10], [-14, 18], [18, 20]];
    for (let i = 0; i < n + (helper ? 1 : 0); i++) { const zed = i === n, [x, y] = zed ? [-86, -136] : spots[i]; this.crew.push({ i, zed, x, y, face: 1, walk: 0, at: null, mending: null, px: 0, py: 0, did: { shots: 0, pops: 0, mends: 0, blocks: 0, sneezes: 0, sheep: 0, run: 0 } }); } this.begin(0);
  }
  rnd() { let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  private between(a: number, b: number) { return a + this.rnd() * (b - a); }
  get mood(): Mood { return this.parts[this.part].mood; }
  get boss() { return this.foes.find(f => f.kind === 'piano'); }
  get stars() { return 1 + STARS.filter(s => this.sleep >= s).length; }
  get broken() { return STATIONS.filter(s => this.posts[s].broken).length; }
  get grabbed() { return this.foes.filter(f => f.kind === 'glove' && f.s === 2).length; }
  /** 0 to 1 through the whole night. */
  get way() { let all = 0, done = 0; this.parts.forEach((p, i) => { const l = p.length || (p.mood === 'theatre' ? 5000 : 0); all += l; if (i < this.part) done += l; else if (i === this.part) { const b = this.boss; done += p.length ? Math.min(l, this.x - this.from) : p.mood === 'theatre' && b ? l * (1 - b.hp / this.full('piano')) : 0; } }); return done / all; }
  full(k: Kind) { return k === 'piano' ? Math.round(FOES.piano.hp * BOSS[this.n - 1] * this.rules.boss) : Math.max(1, Math.round(FOES[k].hp * this.rules.tough)); }
  private say(k: Ev['k'], x = this.x, y = this.y, o: Partial<Ev> = {}) { this.events.push({ k, x, y, ...o }); }

  private begin(i: number) {
    this.part = i; this.from = this.x; this.partTime = 0; this.wave = this.flock = 0; const { mood } = this.parts[i]; this.say('part', this.x, this.y, { n: i });
    if (mood === 'calm') { this.clear(); for (let k = 0; k < 34; k++) { const x = this.x + 500 + k * 88 + this.between(-30, 30); this.moons.push({ id: this.id++, x, y: (k % 2 ? 1 : -1) * this.between(290, 480) + this.between(-40, 40), r: this.between(44, 92), open: 0, on: false }); } }
    if (mood === 'theatre') { this.clear(); this.add('piano', this.x + 1500, this.y - 80); this.say('boss'); }
    if (mood === 'morning') this.clear();
  }
  /** Whatever is still around bursts, and nobody gets hurt or points. */
  private clear() { for (const f of this.foes) if (!f.gone) { f.gone = true; if (f.kind !== 'piano') this.say('pop', f.x, f.y, { kind: f.kind }); } for (const s of this.shots) s.gone = true; }
  add(kind: Kind, x: number, y: number): Foe { const f: Foe = { id: this.id++, kind, x, y, vx: 0, vy: 0, hp: this.full(kind), t: this.between(0, 6), s: 0, st: 0, a: 0, hit: 0, gone: false }; this.foes.push(f); return f; }
  private arrive(kind: Kind, count: number, from: From) {
    const want = count * (kind === 'stairs' || kind === 'door' ? 1 : CROWD[this.n - 1] * this.rules.crowd), n = Math.max(1, Math.floor(want + this.rnd()));
    for (let i = 0; i < n; i++) {
      const side = kind === 'door' || kind === 'stairs' ? 'r' : from === 'a' ? (['r', 't', 'l', 'b'] as const)[Math.floor(this.rnd() * 4)] : from, k = i * 95 + this.between(0, 40), w = this.between(-330, 330);
      const [x, y] = side === 'r' ? [1250 + k, w] : side === 'l' ? [-950 - k, w] : side === 't' ? [w * 2, -760 - k] : [w * 2, 760 + k];
      const f = this.add(kind, this.x + x, kind === 'door' ? clamp(this.y + this.between(-300, 300), -520, 520) : this.y + y); f.a = kind === 'cup' ? Math.atan2(y, x) + this.between(-0.4, 0.4) : this.between(0, 6.28); f.st = -i * 0.35;
    }
  }

  // --- The crew
  /** The station whose room this one stands in. */
  spot(c: Crew): Station | null { return STATIONS.find(s => { const r = room(s); return Math.hypot(c.x - r.x, c.y - r.y) < r.r - 4; }) ?? null; }
  leave(c: Crew) { if (!c.at) return; this.posts[c.at].by = -1; this.say('off', this.x + c.x, this.y + c.y, { who: c.i, station: c.at }); c.at = null; }
  private act(c: Crew, q: Input) {
    c.mending = null;
    if (c.at) { if (q.a) this.leave(c); else return this.operate(c, c.at, q); }
    else {
      const s = this.spot(c); if (s) {
        const p = this.posts[s]; if (p.broken) { if (q.ha) { c.mending = s; const old = p.fixed; p.fixed += T.dt / T.mend; if (Math.floor(p.fixed * 5) !== Math.floor(old * 5)) this.say('fixing', this.x + c.x, this.y + c.y, { who: c.i, station: s }); if (p.fixed >= 1) { p.broken = false; p.wear = p.fixed = 0; c.did.mends++; this.say('mend', this.x + c.x, this.y + c.y, { who: c.i, station: s }); } } }
        else if (q.a && (p.by < 0 || (this.crew[p.by].zed && !c.zed))) { if (p.by >= 0) this.leave(this.crew[p.by]); p.by = c.i; c.at = s; const r = room(s); c.x = r.x; c.y = r.y; this.load = 0; this.say('on', this.x + c.x, this.y + c.y, { who: c.i, station: s }); return; }
      }
    }
    if (c.mending) return; const l = Math.hypot(q.x, q.y); if (l < 0.05) { c.walk = 0; return; } const k = (T.walk * T.dt) / Math.max(1, l); c.x += q.x * k; c.y += q.y * k; c.did.run += Math.min(1, l) * T.walk * T.dt; c.walk += T.dt; if (Math.abs(q.x) > 0.1) c.face = Math.sign(q.x);
    // Walls push back, so everyone slides along them.
    for (let i = 0; i < 3; i++) { const w = inside(c.x, c.y), miss = FEET - w.depth; if (miss <= 0) break; const d = Math.hypot(w.tx - c.x, w.ty - c.y) || 1; c.x += ((w.tx - c.x) / d) * miss; c.y += ((w.ty - c.y) / d) * miss; }
  }
  private operate(c: Crew, s: Station, q: Input) {
    const l = Math.hypot(q.x, q.y), a = Math.atan2(q.y, q.x);
    if (s === 'ears') { this.vx += (T.drift + q.x * T.fly - this.vx) * 0.05; this.vy += (q.y * T.climb - this.vy) * 0.055; if (q.b && this.flapRest <= 0) { this.flapRest = T.flapRest; const k = l > 0.2 ? 1 / l : 0; this.vx += (k ? q.x * k : 1) * T.flap; this.vy += q.y * k * T.flap; this.say('flap'); } }
    if (s === 'mouth') { if (l > 0.3) this.mouthTo = a; if ((q.hb || q.b) && this.load <= 0) { this.load = T.shout; this.shout(c); } }
    if (s === 'lids') { if (l > 0.3) this.lidTo = a; if (q.b && this.blinkRest <= 0) { this.blink = T.blink; this.blinkRest = T.blinkRest; this.say('blink', this.x, this.y, { who: c.i }); } }
    if (s === 'nose') { const was = this.charge; this.charge = Math.min(1, this.charge + Math.min(T.tickleMost * T.dt, Math.hypot(q.x - c.px, q.y - c.py) * T.tickle)); if (was < 1 && this.charge >= 1) this.say('full'); if (q.b && this.charge >= 1) this.sneeze(c); }
    c.px = q.x; c.py = q.y;
  }
  private shout(c: Crew) {
    const from = rim(this.mouth, 34), x = this.x + from.x, y = this.y + from.y; let a = this.mouth, best = T.assist;
    // A thumb on glass is not a mouse: a shout bends a little towards the closest target.
    for (const f of this.foes) { const d = Math.hypot(f.x - x, f.y - y); if (d > 1000 || f.gone) continue; const lead = d / T.shoutSpeed, off = turn(this.mouth, Math.atan2(f.y + f.vy * lead - y, f.x + f.vx * lead - x)); if (Math.abs(off) < best) { best = Math.abs(off); a = this.mouth + off; } }
    this.shots.push({ id: this.id++, kind: 'shout', x, y, vx: Math.cos(a) * T.shoutSpeed + this.vx * 0.5, vy: Math.sin(a) * T.shoutSpeed + this.vy * 0.5, t: 0, by: c.i, gone: false }); c.did.shots++; this.talked = 0.15; this.say('shout', x, y, { who: c.i, n: a });
  }
  get talking() { return this.talked > 0; }
  private sneeze(c: Crew) {
    this.charge = 0; c.did.sneezes++; this.vx -= 260; this.say('sneeze', this.x + 250, this.y, { who: c.i }); for (const s of this.shots) if (s.kind !== 'shout') s.gone = true;
    for (const f of [...this.foes]) if (!f.gone && Math.hypot(f.x - this.x, f.y - this.y) < 1150) this.wound(f, f.kind === 'piano' ? T.sneezeBoss : T.sneeze, c.i);
  }
  private wound(f: Foe, d: number, by: number) {
    if (f.gone) return; if (f.kind === 'piano') { if (f.s === 0 || f.s === 9) return; if (f.s === 4) d *= 2; } f.hp -= d; f.hit = 0.12;
    if (f.hp > 0) return this.say('hit', f.x, f.y, { kind: f.kind }); if (f.kind === 'piano') return this.fall(f);
    f.gone = true; this.pops++; this.score += FOES[f.kind].points; if (by >= 0) this.crew[by].did.pops++; this.say('pop', f.x, f.y, { kind: f.kind, who: by });
  }
  /** The boss is done, by force or because it got tired. */
  private fall(f: Foe) { f.hp = 0; f.s = 9; f.st = 0; this.score += FOES.piano.points; this.say('fall', f.x, f.y, { kind: 'piano' }); for (const o of this.foes) if (o !== f && !o.gone) { o.gone = true; this.say('pop', o.x, o.y, { kind: o.kind }); } for (const s of this.shots) if (s.kind !== 'shout') s.gone = true; }
  /** Something hit the head at this angle. */
  private hurt(d: number, a: number) {
    if (this.safe > 0) return; d *= this.rules.hurt; this.safe = T.safe; this.sleep = Math.max(0, this.sleep - d); const p = rim(a); this.say('hurt', this.x + p.x, this.y + p.y, { n: d }); const s = [...STATIONS].sort((p, q) => Math.abs(turn(SIDE[p], a)) - Math.abs(turn(SIDE[q], a)))[0], post = this.posts[s];
    // Few hands: never more than two (alone or in pairs) broken at once.
    if (post.broken || ++post.wear < T.wear || this.broken >= (this.n < 3 ? 2 : 3)) return; post.broken = true; post.fixed = 0; const r = room(s); if (post.by >= 0) this.leave(this.crew[post.by]); this.say('break', this.x + r.x, this.y + r.y, { station: s });
  }
  /** Does the eyelid stop something here? */
  private guarded(dx: number, dy: number, r: number) { const e = near(dx, dy, r + T.lidGap), wide = T.lid + (this.blink > 0 ? 0.35 : 0) + (r / HEAD.rx) * 0.5; return e < 1 && e > 0.72 && Math.abs(turn(this.lid, Math.atan2(dy / HEAD.ry, dx / HEAD.rx))) < wide; }

  // --- The attackers
  private move(f: Foe) {
    const dt = T.dt, dx = this.x - f.x, dy = this.y - f.y, d = Math.hypot(dx, dy) || 1, to = (v: number, k: number) => { f.vx += ((dx / d) * v - f.vx) * k; f.vy += ((dy / d) * v - f.vy) * k; }; f.t += dt; f.st += dt; f.hit = Math.max(0, f.hit - dt); const r = FOES[f.kind].r;
    if (f.kind === 'piano') return this.play(f);
    if (f.kind === 'brolly') { if (!f.s) { to(210, 0.03); f.vx += this.vx * 0.02; f.y += Math.sin(f.t * 3.1) * 1.6; if (d < 610 && f.st > 0.9) { f.s = 1; f.st = 0; } } else if (f.st < 0.45) { f.vx *= 0.9; f.vy *= 0.9; f.vx += this.vx * 0.1; } else to(400, 0.05); }
    if (f.kind === 'shoe') to(235, 0.04);
    if (f.kind === 'cup') { const a = f.a + Math.sin(f.t * 0.5) * 0.35, gx = this.x + Math.cos(a) * 640, gy = this.y + clamp(Math.sin(a) * 440, -440, 440); f.vx += (this.vx + clamp((gx - f.x) * 1.2, -330, 330) - f.vx) * 0.06; f.vy += (clamp((gy - f.y) * 1.2, -330, 330) - f.vy) * 0.06; if (f.st > 2.9 && d < 860) { f.st = this.between(-0.5, 0.3); this.throwAt('sugar', f.x, f.y, 330, Math.atan2(dy, dx) + this.between(-0.12, 0.12)); this.say('note', f.x, f.y, { kind: 'cup' }); } }
    if (f.kind === 'stairs') { f.vx += (this.vx - 95 - f.vx) * 0.05; f.vy += (clamp(dy * 0.25, -60, 60) + Math.sin(f.t) * 22 - f.vy) * 0.04; if (f.st > 2 && Math.abs(dx) < 900) { f.st = 0; const s = this.add('shoe', f.x - 60, f.y + 40); s.vx = -90; s.vy = 130; } if (dx > 1250) f.gone = true; }
    if (f.kind === 'door') { f.vy = Math.sin(f.t * 0.8) * 26; f.vx = -20; if (dx > 1250) f.gone = true; }
    if (f.kind === 'glove') {
      if (f.s === 2) { const p = rim(f.a, 6); f.x = this.x + p.x; f.y = this.y + p.y; f.vx = this.vx; f.vy = this.vy; if (this.blink > 0 && Math.abs(turn(this.lid, f.a)) < T.lid + 0.35 || Math.abs(turn(this.lid, f.a)) < T.lid * 0.8) { this.say('block', f.x, f.y); this.wound(f, 9, this.posts.lids.by); } else if (f.st > 2.6) { f.st = 0; this.hurt(FOES.glove.hurt, f.a); } return; }
      to(250, 0.035); f.vx += this.vx * 0.025; f.y += Math.sin(f.t * 5) * 1.1;
    }
    f.x += f.vx * dt; f.y += f.vy * dt; const ex = f.x - this.x, ey = f.y - this.y, a = Math.atan2(ey / HEAD.ry, ex / HEAD.rx);
    if (this.guarded(ex, ey, r)) { const l = Math.hypot(ex, ey) || 1; f.vx = this.vx + (ex / l) * 430; f.vy = (ey / l) * 430; f.x += (ex / l) * 14; f.y += (ey / l) * 14; if (f.kind === 'brolly') { f.s = 0; f.st = -0.4; } if (f.hit <= 0) { if (this.posts.lids.by >= 0) this.crew[this.posts.lids.by].did.blocks++; this.say('block', f.x, f.y); this.wound(f, this.blink > 0 ? 3 : 1, this.posts.lids.by); } return; }
    if (near(ex, ey, r * 0.7) >= 1) return;
    if (f.kind === 'glove') { f.s = 2; f.st = 0; f.a = a; this.say('grab', f.x, f.y); return; }
    this.hurt(FOES[f.kind].hurt, a); if (f.kind === 'door' || f.kind === 'stairs') { const l = Math.hypot(ex, ey) || 1; this.vx -= (ex / l) * 190; this.vy -= (ey / l) * 230; f.x += (ex / l) * 26; f.y += (ey / l) * 26; if (f.kind === 'door') this.wound(f, 2, -1); } else { f.gone = true; this.say('pop', f.x, f.y, { kind: f.kind }); }
  }
  private throwAt(kind: 'sugar' | 'key', x: number, y: number, v: number, a: number) { this.shots.push({ id: this.id++, kind, x, y, vx: Math.cos(a) * v + this.vx, vy: Math.sin(a) * v, t: 0, by: -1, gone: false }); }
  /** The Upright. 0 comes in, 1 plays keys, 2 rises over the head and then stays above that place, 3 sits down there, 4 is stuck with its lid open, 5 gets up, 9 falls apart. */
  private play(f: Foe) {
    const dt = T.dt, go = (x: number, y: number, k: number) => { const ox = f.x, oy = f.y; f.x += (this.x + x - f.x) * k; f.y += (y - f.y) * k; f.vx = (f.x - ox) / dt; f.vy = (f.y - oy) / dt; }, to = (s: number) => { f.s = s; f.st = 0; }, angry = f.hp < this.full('piano') * 0.5; f.x += this.vx * dt;
    if (f.s === 9) { f.y += f.st * 90 * dt; if (f.st > 3.2) { f.gone = true; this.begin(this.part + 1); } return; }
    if (this.partTime > 100) return this.fall(f);
    if (f.s === 0) { go(600, this.y - 40, 0.02); if (f.st > 3.2) { to(1); f.a = 0; } }
    else if (f.s === 1) { go(600 + Math.sin(f.t * 0.7) * 60, clamp(this.y + Math.sin(f.t * 0.9) * 170, -420, 420), 0.03); const every = angry ? 1.15 : 1.5; if (f.st > (f.a + 1) * every) { f.a++; const n = angry ? 5 : 3, a = Math.atan2(this.y - f.y, this.x - f.x); for (let i = 0; i < n; i++) this.throwAt('key', f.x - 120, f.y, 345, a + (i - (n - 1) / 2) * 0.3); this.say('note', f.x, f.y, { kind: 'piano' }); if (angry && f.a === 2) for (let i = 0; i < 2; i++) this.add('shoe', f.x - 40 + i * 80, f.y + 130); } if (f.a >= 4) { to(2); this.say('rise', f.x, f.y); } }
    else if (f.s === 2) { if (f.st < 1.5) { go(0, this.y - 520, 0.06); f.a = this.x - f.x; } else { f.x -= this.vx * dt; f.y -= 40 * dt; } if (f.st > 2.6) { to(3); f.a = this.y + 330; f.vy = 300; } }
    else if (f.s === 3) { f.x -= this.vx * dt; f.vy += 5200 * dt; f.y += f.vy * dt; if (near(f.x - this.x, f.y - this.y, 55) < 1) { this.hurt(FOES.piano.hurt, -Math.PI / 2 + clamp((f.x - this.x) / 300, -1, 1)); this.vy += 260; f.y = Math.min(f.y, this.y - 250); to(5); this.say('land', f.x, f.y); } else if (f.y >= f.a) { f.y = f.a; f.vy = 0; to(4); this.say('land', f.x, f.y); } }
    else if (f.s === 4) { if (f.st > 4) to(5); }
    else if (f.s === 5) { go(600, this.y - 60, 0.035); if (f.st > 1.6) { to(1); f.a = 0; } }
  }

  // --- One step
  step(input: Input[]) {
    if (this.over) return; const dt = T.dt, part = this.parts[this.part]; this.time += dt; this.partTime += dt; this.safe = Math.max(0, this.safe - dt); this.blink = Math.max(0, this.blink - dt); this.blinkRest -= dt; this.flapRest -= dt; this.load -= dt; this.talked -= dt; const was = this.charge; this.charge = Math.min(1, this.charge + T.itch * dt); if (was < 1 && this.charge >= 1) this.say('full');
    this.crew.forEach((c, i) => this.act(c, input[i] ?? REST)); const swing = (a: number, to: number) => a + clamp(turn(a, to), -T.turn * dt, T.turn * dt); this.mouth = swing(this.mouth, this.mouthTo); this.lid = swing(this.lid, this.lidTo);
    // Without anyone at the ears, the head drifts on.
    if (this.posts.ears.by < 0) { this.vx += (T.drift * 0.8 - this.vx) * 0.03; this.vy *= 0.97; } const slow = Math.max(0.45, 1 - this.broken * 0.13 - this.grabbed * 0.08), still = part.mood === 'calm' || part.mood === 'morning' ? 1.05 : slow; this.x += this.vx * still * dt; this.y += this.vy * still * dt; if (Math.abs(this.y) > T.top) { this.y = clamp(this.y, -T.top, T.top); this.vy *= 0.6; }
    const gone = this.x - this.from; while (this.wave < part.wave.length && part.wave[this.wave][0] <= gone) { const [, k, n, side] = part.wave[this.wave++]; this.arrive(k, n, side); }
    while (this.flock < part.sheep.length && part.sheep[this.flock][0] <= gone) { const [, y, n] = part.sheep[this.flock++]; for (let i = 0; i < n; i++) this.sheep.push({ id: this.id++, x: this.x + 1250 + i * 105, y: clamp(y + Math.sin(i * 0.9) * 70, -480, 480), got: false }); }
    for (const f of this.foes) if (!f.gone) this.move(f);
    for (const s of this.shots) {
      if (s.gone) continue; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; const dx = s.x - this.x, dy = s.y - this.y;
      if (s.kind === 'shout') {
        if (s.t > T.shoutLife) { s.gone = true; continue; } const f = this.foes.find(f => !f.gone && f.s !== 9 && Math.hypot(f.x - s.x, f.y - s.y) < FOES[f.kind].r + 24); if (f) { s.gone = true; this.wound(f, 1, s.by); }
        else for (const m of this.moons) if (!m.on && Math.hypot(m.x - s.x, m.y - s.y) < m.r + 30) this.bloom(m);
      } else if (s.t > 7) s.gone = true;
      else if (this.guarded(dx, dy, 14)) { if (this.posts.lids.by >= 0) this.crew[this.posts.lids.by].did.blocks++; this.say('block', s.x, s.y); if (this.blink > 0) { const l = Math.hypot(dx, dy) || 1; s.kind = 'shout'; s.t = 0; s.by = this.posts.lids.by; s.vx = (dx / l) * 800; s.vy = (dy / l) * 800; } else s.gone = true; }
      else if (near(dx, dy, 8) < 1) { s.gone = true; this.hurt(3, Math.atan2(dy / HEAD.ry, dx / HEAD.rx)); }
    }
    for (const s of this.sheep) if (!s.got && near(s.x - this.x, s.y - this.y, 40) < 1) { s.got = true; this.counted++; this.score += 25; this.sleep = Math.min(100, this.sleep + T.sheep); const e = this.posts.ears.by; if (e >= 0) this.crew[e].did.sheep++; this.say('sheep', s.x, s.y, { n: this.counted }); }
    for (const m of this.moons) { if (!m.on && Math.hypot(m.x - this.x, m.y - this.y) < 440) this.bloom(m); if (m.on) m.open = Math.min(1, m.open + dt / 1.6); }
    this.foes = this.foes.filter(f => !f.gone); this.shots = this.shots.filter(s => !s.gone); this.sheep = this.sheep.filter(s => !s.got && s.x > this.x - 1500); this.moons = this.moons.filter(m => m.x > this.x - 1700);
    if (part.length && this.x - this.from >= part.length) this.begin(this.part + 1); if (this.mood === 'morning' && this.partTime > T.end) { this.over = true; this.score += Math.round(this.sleep) * 10; this.say('end'); }
  }
  private bloom(m: Moon) { m.on = true; this.sleep = Math.min(100, this.sleep + T.moon); this.score += 5; this.say('moon', m.x, m.y, { n: m.id }); }
}
