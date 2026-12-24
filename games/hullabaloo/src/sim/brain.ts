import { FOES, HEAD, ROOMS, HALLS, FEET, room, type Station } from './data.ts';
import { inside, REST, turn, type Crew, type Dream, type Foe, type Input } from './dream.ts';

const D: number[][] = ROOMS.map((_, i) => ROOMS.map((_, j) => (i === j ? 0 : 1e9)));
for (const [a, b] of HALLS) D[a][b] = D[b][a] = Math.hypot(ROOMS[a].x - ROOMS[b].x, ROOMS[a].y - ROOMS[b].y);
for (let k = 0; k < ROOMS.length; k++) for (let i = 0; i < ROOMS.length; i++) for (let j = 0; j < ROOMS.length; j++) D[i][j] = Math.min(D[i][j], D[i][k] + D[k][j]);
const free = (x: number, y: number, tx: number, ty: number) => { for (let i = 1; i < 12; i++) if (inside(x + ((tx - x) * i) / 12, y + ((ty - y) * i) / 12).depth < FEET - 1) return false; return true; };
/** The direction to walk to a station, around the walls. */
export function route(c: Crew, s: Station): { x: number; y: number } {
  const goal = ROOMS.indexOf(room(s)); let best = 1e9, tx = 0, ty = 0; ROOMS.forEach((r, i) => { const d = Math.hypot(r.x - c.x, r.y - c.y); if (i !== goal && d < 6) return; const all = d + D[i][goal]; if (all < best && free(c.x, c.y, r.x, r.y)) { best = all; tx = r.x; ty = r.y; } });
  if (best === 1e9) { const w = inside(c.x, c.y); tx = w.tx; ty = w.ty; } const d = Math.hypot(tx - c.x, ty - c.y) || 1; return { x: (tx - c.x) / d, y: (ty - c.y) / d };
}
const TASTE: Station[] = ['mouth', 'ears', 'lids', 'nose'];

/** Thinks for Zed, and for whole crews in the tests and behind the title. */
export class Brain {
  /** Where the player sent Zed. Without an order Zed chooses. */ order: Station | null = null; private goal: Station | null = null; private rest = 0; private rub = 1; private aim = 0; private wait = 0; private d: Dream; private i: number; private slack: number;
  /** `slack`: 0 plays perfectly, 1 dozes. */
  constructor(d: Dream, i: number, slack = 0.35) { this.d = d; this.i = i; this.slack = slack; }
  private danger(from: { x: number; y: number }) { const d = this.d; let best: Foe | null = null, score = 1e9; for (const f of d.foes) { if (f.kind === 'door' && Math.abs(f.y - d.y) > 330) continue; const l = Math.hypot(f.x - from.x, f.y - from.y); if (l > 980) continue; const s = l - (f.kind === 'glove' && f.s === 2 ? 300 : 0) + (f.kind === 'door' ? 250 : 0) - FOES[f.kind].r; if (s < score) { score = s; best = f; } } return best; }
  /** The station where Zed, or a computer player, is needed most. */
  private choose(mates: Brain[]): Station {
    const d = this.d, me = d.crew[this.i], taken = new Set(mates.filter(b => b !== this).map(b => b.goal)); if (this.order) return this.order; const mine = me.at ?? this.goal, busy = (s: Station) => taken.has(s) || (d.posts[s].by >= 0 && d.posts[s].by !== this.i) || d.crew.some(c => c !== me && c.mending === s);
    const broken = TASTE.filter(s => d.posts[s].broken && !busy(s)); if (broken.length) return mine && broken.includes(mine) ? mine : broken[0]; if (mine && !busy(mine)) return mine; return TASTE.find(s => !busy(s)) ?? mine ?? 'mouth';
  }
  think(mates: Brain[] = []): Input {
    const d = this.d, c = d.crew[this.i]; if ((this.rest -= 1 / 60) <= 0) { this.goal = this.choose(mates); this.rest = 0.4 + this.slack; } const goal = this.goal!;
    if (c.at !== goal) { if (c.at) return { ...REST, a: true }; if (d.spot(c) === goal) { const r = room(goal); if (d.posts[goal].broken) return { ...REST, ha: true }; if (Math.hypot(c.x - r.x, c.y - r.y) < 30) return { ...REST, a: true }; } return { ...REST, ...route(c, goal) }; }
    this.wait -= 1 / 60; const go = (a: number, o: Partial<Input> = {}): Input => ({ ...REST, x: Math.cos(a), y: Math.sin(a), ...o });
    if (goal === 'nose') { this.rub = -this.rub; const crowd = d.foes.filter(f => Math.hypot(f.x - d.x, f.y - d.y) < 900).length + (d.boss ? 3 : 0); return { ...REST, x: this.rub * (1 - this.slack * 0.5), b: d.charge >= 1 && crowd >= 3 }; }
    if (goal === 'mouth') { const from = { x: d.x, y: d.y }, f = this.danger(from); if (!f) return REST; const a = Math.atan2(f.y - d.y, f.x - d.x); if (this.wait <= 0) { this.aim = a + (d.rnd() - 0.5) * this.slack * 0.5; this.wait = 0.05 + this.slack * 0.35; } return go(this.aim, { hb: Math.abs(turn(d.mouth, a)) < 0.3 }); }
    if (goal === 'lids') { let best = 1e9, a = 0; const look = (x: number, y: number, vx: number, vy: number, bias = 0) => { const dx = x - d.x, dy = y - d.y, l = Math.hypot(dx, dy), closing = -((vx - d.vx) * dx + (vy - d.vy) * dy) / l; const t = (l - HEAD.rx) / Math.max(40, closing) + bias; if (t < best) { best = t; a = Math.atan2(dy / HEAD.ry, dx / HEAD.rx); } }; for (const s of d.shots) if (s.kind !== 'shout') look(s.x, s.y, s.vx, s.vy); for (const f of d.foes) if (f.kind !== 'door') look(f.x, f.y, f.vx, f.vy, f.kind === 'cup' ? 4 : f.kind === 'piano' ? (f.s === 3 || f.s === 2 ? 0 : 6) : f.s === 2 ? -2 : 0); if (best > 1e8) return REST; if (this.wait <= 0) { this.aim = a; this.wait = 0.05 + this.slack * 0.4; } return go(this.aim, { b: best < 0.35 && d.rnd() > this.slack }); }
    // Ears: away from doors and the falling boss, towards sheep, onwards.
    let y = -d.y / 500, x = 1; const b = d.boss; if (b) { x = 0; if (b.s === 2 || b.s === 3) return { ...REST, x: 1, b: b.st > 1.5 || b.s === 3 }; } const s = d.sheep.find(s => s.x > d.x + 40 && s.x < d.x + 900); if (s) y = (s.y - d.y) / 120;
    for (const f of d.foes) if ((f.kind === 'door' || f.kind === 'stairs') && f.x > d.x - 150 && f.x < d.x + 800 && Math.abs(f.y - d.y) < HEAD.ry + FOES[f.kind].r + 40) { y = f.y > d.y ? -1 : 1; if (Math.abs(d.y + y * 60) > 390) y = -y; x = f.x - d.x < 460 ? 0 : 0.6; } const l = Math.max(1, Math.hypot(x, y)); return { ...REST, x: x / l, y: Math.max(-1, Math.min(1, y)) / Math.max(1, l * 0.8) };
  }
}
