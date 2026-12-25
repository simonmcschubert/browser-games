import { solid } from './creatures.ts';
import { bounds, random, REST, T, type Input, type Sim } from './sim.ts';

/** A computer player: tries places and turns in its head and takes the flattest. Used by the tests and the pictures on the title page. */
export class Bot {
  private sim: Sim; private i: number; private rnd: () => number; private for = -1; private u = 0; private q = 0; private at = 0; /** How far it misses, in units. */ slack: number;
  constructor(sim: Sim, i: number, seed = 1, slack = 0.12) { this.sim = sim; this.i = i; this.rnd = random(seed * 31 + i); this.slack = slack; }
  think(): Input {
    const p = this.sim.players[this.i], h = p.held; if (!h || h.age < 0.25) return REST; if (this.for !== h.id) { this.for = h.id; this.plan(); this.at = 0; } this.at += T.dt; const per = p.site.radial ? 5.5 : 1, d = (this.u - h.to) * per;
    const turn = h.q !== this.q && this.at > 0.3 ? 1 : 0; if (turn) this.at = 0; return { dx: Math.max(-0.12, Math.min(0.12, d)), turn, fast: h.age > 1.4 && Math.abs(d) < 0.05 && h.q === this.q && h.age > 2 };
  }
  /** The surface below (or above) each place, found by looking from where the animals come from. */
  private plan() {
    const { sim } = this, p = sim.players[this.i], h = p.held!, s = p.site, up = s.way > 0, wide = sim.reach, step = s.radial ? 0.05 : 0.25, n = Math.floor(wide / step), far = s.radial ? 11 : 1, best = { cost: Infinity, u: 0, q: 0 }, seen = new Map<number, number>();
    const look = (k: number) => { let v = seen.get(k); if (v !== undefined) return v; const u = k * step, a = s.radial ? { x: Math.sin(u) * far, y: Math.cos(u) * far } : { x: u, y: up ? -20 : 40 }, b = s.radial ? { x: 0, y: 0 } : { x: u, y: up ? 5 : -8 }; let hit = 1; s.world.rayCast(a, b, (_f, _p, _n, frac) => (hit = frac)); v = hit === 1 ? (up ? 9 : -9) : s.radial ? far * (1 - hit) : a.y + (b.y - a.y) * hit; seen.set(k, v); return v; };
    const tilt = s.mode === 'scale' ? -s.base.getAngle() : 0, side = s.mode === 'scale' ? s.beasts.reduce((m, b) => m + b.body.getMass() * b.body.getPosition().x, 0) : 0;
    for (let q = 0; q < 4; q++) {
      const c = Math.cos((q * Math.PI) / 2), sn = Math.sin((q * Math.PI) / 2), under = new Map<number, number>(); let lo = 9, hi = -9;
      for (const part of h.sp.parts) { const pts = solid(part).map(([x, y]) => [x * c - y * sn, x * sn + y * c]); pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; for (let t = 0; t <= 1; t += 0.1) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, k = Math.round(x / (s.radial ? 0.25 : step)); if (Math.abs(x) > 0.02) under.set(k, up ? Math.max(under.get(k) ?? -9, y) : Math.min(under.get(k) ?? 9, y)); lo = Math.min(lo, y); hi = Math.max(hi, y); } }); }
      for (let k = -n; k <= n; k++) {
        let v = up ? 99 : -99, holes = 0; for (const [o, y] of under) { const g = look(k + o); v = up ? Math.min(v, g - y) : Math.max(v, g - y); } if (up ? v > 7 : v < -7) continue;
        let left = 0, right = 0; for (const [o, y] of under) { const gap = Math.min(1.5, Math.abs(v + y - look(k + o))); holes += gap; if (gap < 0.2) { if (o <= 0) left = 1; if (o >= 0) right = 1; } } holes /= under.size; const u = k * step, end = up ? -(v + lo) : v + hi, firm = left && right ? 0 : 1.2; let cost = holes * 3 + firm * 2;
        if (s.mode === 'tower') { let out = 0; for (const o of under.keys()) out = Math.max(out, Math.abs(u + o * step) - T.tower.half); cost += end * 0.9 + Math.abs(u) * 0.5 + out * 3; } if (s.mode === 'scale') { const m = h.sp.density * 3; cost += end * 0.9 + Math.abs(side + m * u) * 0.055 + (tilt * u > 0 ? Math.abs(tilt * u) : 0) + Math.max(0, Math.abs(u) - 8.5) * 2; for (const o of sim.players) if (o !== p && o.held) cost += Math.max(0, 2.2 - Math.abs(o.held.u - u)) * 2; }
        if (s.mode === 'planet') { cost += -end * 0.75 + Math.abs(u) * 0.8; for (const o of sim.players) if (o !== p && o.held) cost += Math.max(0, 0.5 - Math.abs(o.held.u - u)) * 6; } if (s.mode === 'ceiling') { const want = Math.min(4.2, 1 + s.beasts.length * 0.12); cost += end * (s.beasts.length < 5 + sim.n * 2 ? 1.2 : -0.9) + Math.max(0, Math.abs(u) - want) * 1.5; for (const o of sim.players) if (o !== p && o.held) cost += Math.max(0, 2 - Math.abs(o.held.u - u)) * 2; }
        if (cost < best.cost) Object.assign(best, { cost, u, q });
      }
    }
    this.u = best.u + ((this.rnd() - 0.5) * 2 * this.slack) / (s.radial ? 5.5 : 1); this.q = best.q;
  }
}
/** The lowest and highest point of all animals, for pictures. */
export const extent = (sim: Sim) => sim.sites.map(s => s.beasts.map(b => bounds(b.body).upperBound.y).reduce((a, b) => Math.max(a, b), 0));
