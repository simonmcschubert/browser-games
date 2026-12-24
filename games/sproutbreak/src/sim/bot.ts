import { advise, type Step } from './guide.ts';
import type { Cook, Input, Item, Kitchen, Spot } from './kitchen.ts';

/** A computer cook: a pair of legs for the advice in guide.ts. It plays behind the title page, and the tests use it to prove that every kitchen can be beaten. */
export class Bot {
  k: Kitchen; i: number; /** Seconds until the next button press, so it acts about as fast as a person. */ private hand = 0; private pace: number; job = ''; step: Step | null = null; /** All computer cooks of this kitchen. */ mates: Bot[] = []; private stuck = 0; private lx = 0; private lz = 0;
  constructor(k: Kitchen, i: number, pace = 0.28) { this.k = k; this.i = i; this.pace = pace; }
  private to(c: Cook, t: { x: number; z: number }, near: boolean): Input {
    const k = this.k, goal = near ? (x: number, z: number) => Math.abs(x - t.x) + Math.abs(z - t.z) === 1 : (x: number, z: number) => x === Math.round(t.x) && z === Math.round(t.z), risky = (x: number, z: number) => (k.has('tide') && k.tiles[z][x] === '~' && (k.tide > 0.1 || k.gravyWarn)) || (!!k.peck && k.peck.t > 0 && Math.hypot(k.peck.x - x, k.peck.z - z) < 1.5);
    const p = k.next(c.x, c.z, goal, risky) ?? k.next(c.x, c.z, goal); if (!p) return { x: 0, z: 0, a: false, b: false };
    const end = p.n === 0, dx = (end ? t.x : p.x) - c.x, dz = (end ? t.z : p.z) - c.z, d = Math.hypot(dx, dz) || 1; if (end && !near && d < 0.7) return { x: dx / d * 0.2, z: dz / d * 0.2, a: false, b: false }; const s = end && near && d < 1.05 ? 0.3 : 1; return { x: (dx / d) * s, z: (dz / d) * s, a: false, b: false };
  }
  private use(c: Cook, s: Spot, b: 'a' | 'b'): Input { const q = this.to(c, s, true); if (c.spot === s && this.hand <= 0 && !(b === 'a' && !c.hold && c.item)) { q[b] = true; this.hand = this.pace; } return q; }
  think(): Input {
    const k = this.k, c = k.cooks[this.i], rest: Input = { x: 0, z: 0, a: false, b: false }; this.hand -= 1 / 60; if (c.stun > 0 || k.over) return rest; if (c.work) return rest;
    this.stuck += 1 / 60; if (Math.hypot(c.x - this.lx, c.z - this.lz) > 0.8) { this.stuck = 0; this.lx = c.x; this.lz = c.z; }
    if (this.job !== 'wait' && this.stuck > 2.2) { if (this.stuck > 2.9) this.stuck = 0; const a = Math.floor(k.time * 2) * 2.4 + this.i * 2; return { x: Math.cos(a), z: Math.sin(a), a: this.stuck === 0 && !!c.item && !c.hold, b: false }; }
    if (k.peck && k.peck.t > 0 && Math.hypot(k.peck.x - c.x, k.peck.z - c.z) < 1.7) { const p = k.next(c.x, c.z, (x, z) => Math.hypot(k.peck!.x - x, k.peck!.z - z) > 1.9); if (p) { const d = Math.hypot(p.x - c.x, p.z - c.z) || 1; return { x: (p.x - c.x) / d, z: (p.z - c.z) / d, a: false, b: false }; } }
    const s = (this.step = advise(k, c, this.step, this.mates.flatMap(m => (m !== this && m.step ? [m.step] : [])))); this.job = s.do; if (s.do === 'wait' || !s.b) return rest;
    return s.spot ? this.use(c, s.spot, s.b) : s.do === 'whack' ? this.chase(c, s.item!) : this.pick(c, s.item!);
  }
  private pick(c: Cook, i: Item): Input { const q = this.to(c, i, false); if ((c.item === i || (!c.spot && Math.hypot(i.x - c.x, i.z - c.z) < 0.6)) && this.hand <= 0) { q.a = true; this.hand = this.pace; } return q; }
  private chase(c: Cook, i: Item): Input { const q = this.to(c, i, false), dx = i.x - c.x, dz = i.z - c.z, d = Math.hypot(dx, dz) || 1; if (d < 1.2) { q.x = dx / d; q.z = dz / d; if (this.hand <= 0 && c.wait <= 0 && (dx * c.fx + dz * c.fz) / d > 0.4) { q.b = true; this.hand = this.pace; } } return q; }
}
