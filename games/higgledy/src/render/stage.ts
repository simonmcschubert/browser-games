import type { Kind, Pt } from '../sim/creatures.ts';
import { bounds, T, type Ev, type Held, type Player, type Sim, type Site } from '../sim/sim.ts';
import { Zoo, type Mood } from './animals.ts';
import { burst, CREAM, INK, oval, path, SEATS, sign, stroke, type G } from './print.ts';
import { backdrop, planet, plank, rock, sloth, walrus, water } from './scenes.ts';

interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; c: string; star: boolean }
/** What part of the world each stage shows: lowest and highest y, and how wide it has to be at least. */
const VIEW = { tower: { lo: -3.4, hi: T.tower.goal + 5.6, w: 8.6 }, scale: { lo: -6.6, hi: 12.4, w: 23.5 }, planet: { lo: -9.7, hi: 9.9, w: 20 }, ceiling: { lo: -15.8, hi: 3, w: 23 } };
const zoo = new Zoo();
/** Draws a game into a canvas. Also used for the small pictures on the title page. */
export class Stage {
  sim: Sim; seats: number[]; calm = false; t = 0; /** Small pictures leave out signs and numbers. */ small = false; private g: G; private bits: Bit[] = []; private back: HTMLCanvasElement | null = null; private backKey = ''; private shake = 0; private lift = 0; private px = 1; private glow: number[]; private ox = 0; private oy = 0;
  constructor(g: G, sim: Sim, seats: number[]) { this.g = g; this.sim = sim; this.seats = seats; this.glow = sim.stars.map(() => 0); }
  private seat(p: Player) { return SEATS[this.seats[p.i] ?? p.i]; }
  /** World to screen for a site. */
  at(s: Site, x: number, y: number): Pt { return [this.ox + ((s.i - (this.sim.sites.length - 1) / 2) * this.lane + x) * this.px, this.oy - y * this.px]; }
  private lane = 0;
  private fit(w: number, h: number, dt: number) {
    const v = { ...VIEW[this.sim.mode] }, n = this.sim.sites.length; if (this.sim.mode === 'tower' && !this.sim.solo) v.hi = this.sim.finish + 5.6; this.px = Math.min(h / (v.hi - v.lo), w / (v.w * n)); this.lane = Math.min(w / n / this.px, 10.5); const up = this.sim.solo ? Math.max(0, this.sim.sites[0].top + 6.2 - v.hi) : 0; this.lift += (up - this.lift) * Math.min(1, dt * 1.6); this.ox = w / 2; this.oy = this.sim.mode === 'planet' ? h / 2 : this.sim.mode === 'ceiling' ? v.hi * this.px : h + v.lo * this.px + this.lift * this.px;
    if (!this.calm && this.shake > 0.01) { this.ox += Math.sin(this.t * 71) * this.shake * this.px; this.oy += Math.cos(this.t * 83) * this.shake * this.px; } this.shake *= Math.exp(-dt * 7);
  }
  on(e: Ev) {
    const s = this.sim.sites[e.site], puff = (n: number, c: string, v: number, star = false) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = v * (0.4 + Math.random()), [x, y] = [e.x + (s.i - (this.sim.sites.length - 1) / 2) * this.lane, e.y]; this.bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q + (c === '#dff4f5' ? v : 0), t: 0, life: 0.5 + Math.random() * 0.5, r: star ? 0.28 : 0.1 + Math.random() * 0.14, c, star }); } };
    if (e.k === 'land') { puff(7, CREAM, 2.2); if (e.kind === 'hippo') this.shake = 0.16; } if (e.k === 'lost' && this.sim.mode !== 'planet') { e.y = VIEW[this.sim.mode].lo + 1.4; puff(18, '#dff4f5', 5); } if (e.k === 'star') puff(12, '#f6b91d', 5, true); if (e.k === 'rip') puff(6, '#e9503a', 3); if (e.k === 'grip') puff(3, CREAM, 1.2);
  }
  private animal(s: Site, k: Kind, x: number, y: number, a: number, id: number, mood: Mood, look: Pt, squash = 0) { const g = this.g, [sx, sy] = this.at(s, x, y); g.save(); g.translate(sx, sy); g.scale(this.px * (1 + squash), -this.px * (1 - squash)); g.rotate(a); const c = Math.cos(-a), n = Math.sin(-a); zoo.draw(g, k, this.px, this.t, id, mood, [look[0] * c - look[1] * n, look[0] * n + look[1] * c]); g.restore(); }
  /** The player's parasol, so everyone finds their own animal. Upside down, a jet of water lifts it instead. */
  private carry(s: Site, p: Player, h: Held) {
    const g = this.g, me = this.seat(p), xf = s.pose(h), px = this.px; let size = 0; for (const part of h.sp.parts) for (const [x, y] of part.pts) { const c = Math.cos(h.rot), n = Math.sin(h.rot); size = Math.max(size, s.mode === 'ceiling' ? -(x * n + y * c) : x * n + y * c); }
    const [x, y] = this.at(s, xf.p.x, xf.p.y); g.save(); g.translate(x, y); g.scale(px, px); if (s.radial) g.rotate(h.u);
    if (s.mode === 'ceiling') { const top = size + 0.05, end = h.v - T.ceiling.floor + 2; g.beginPath(); g.moveTo(-0.75, top); g.quadraticCurveTo(-0.32, top + 0.5, -0.36, end); g.lineTo(0.36, end); g.quadraticCurveTo(0.32, top + 0.5, 0.75, top); g.closePath(); stroke(g, 0.16, INK); g.fillStyle = me.c; g.fill(); g.strokeStyle = CREAM; g.lineWidth = 0.08; g.setLineDash([0.5, 0.45]); g.lineDashOffset = this.t * 5; for (const q of [-0.12, 0.14]) { g.beginPath(); g.moveTo(q, top + 0.4); g.lineTo(q, end); g.stroke(); } g.setLineDash([]); oval(g, 0, top + 0.95, 0.42, 0.42, INK); sign(g, this.seats[p.i], 0, top + 0.95, 0.3, CREAM); }
    else { const y0 = -size - 1.15 + Math.sin(this.t * 2.4 + p.i) * 0.05; for (const q of [-0.85, 0, 0.85]) { g.beginPath(); g.moveTo(q, y0); g.lineTo(q * 0.35, -size + 0.1); stroke(g, 0.05, INK); } g.beginPath(); g.moveTo(-1.35, y0); g.quadraticCurveTo(-1.2, y0 - 1.15, 0, y0 - 1.2); g.quadraticCurveTo(1.2, y0 - 1.15, 1.35, y0); for (let i = 0; i < 4; i++) g.quadraticCurveTo(1.35 - (i + 0.5) * 0.675, y0 - 0.28, 1.35 - (i + 1) * 0.675, y0); g.closePath(); stroke(g, 0.17, INK); g.fillStyle = me.c; g.fill(); sign(g, this.seats[p.i], 0, y0 - 0.62, 0.32, CREAM); }
    g.restore();
  }
  /** Shows where the animal will touch down. */
  private aim(s: Site, p: Player, h: Held) { const v = s.target(h); if (v === null) return; const g = this.g, xf = s.pose({ u: h.u, v, rot: (h.q * Math.PI) / 2 }), [x, y] = this.at(s, xf.p.x, xf.p.y); g.save(); g.translate(x, y); g.scale(this.px, -this.px); g.rotate((h.q * Math.PI) / 2 - (s.radial ? h.u : 0)); zoo.ghost(g, h.kind, s.mode === 'planet' ? CREAM : this.seat(p).c); g.restore(); }
  private goalLine(y: number, w: number, label: boolean) { const g = this.g, q = this.px, n = Math.ceil(w / (q * 0.8)); for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? CREAM : '#e9503a'; g.fillRect(i * q * 0.8, y - q * 0.11, q * 0.8 + 1, q * 0.22); } g.fillStyle = INK; g.fillRect(0, y - q * 0.15, w, q * 0.05); g.fillRect(0, y + q * 0.1, w, q * 0.05); if (label && !this.small) this.word('FINISH', q * 0.35, y - q * 0.36, q * 0.62, INK, 'left'); }
  private word(t: string, x: number, y: number, size: number, c: string, align: CanvasTextAlign = 'center', edge = '') { const g = this.g; g.font = `400 ${size}px 'Bowlby One', Impact, sans-serif`; g.textAlign = align; g.textBaseline = 'alphabetic'; if (edge) { g.lineJoin = 'round'; g.strokeStyle = edge; g.lineWidth = size * 0.22; g.strokeText(t, x, y); } g.fillStyle = c; g.fillText(t, x, y); }

  draw(w: number, h: number, dt: number) {
    const g = this.g, { sim } = this, mode = sim.mode; this.t += dt; this.fit(w, h, dt); const px = this.px, key = `${mode}${w}x${h}`; if (key !== this.backKey) { this.back = backdrop(mode, w, h); this.backKey = key; } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.back!, 0, 0); const main = sim.sites[0], worst = Math.max(0, ...main.beasts.map(b => b.strain));
    // The stage itself
    if (mode === 'tower') { sim.sites.forEach((s, i) => { const [x, y] = this.at(s, 0, 0); if (y < h + px) rock(g, x, y, px, h, SEATS[this.seats[i] ?? i].c, i); }); if (!sim.solo) this.goalLine(this.at(main, 0, sim.goal)[1], w, true); else if (main.best > 0.5) { const y = this.at(main, 0, main.best)[1], x = this.at(main, -T.tower.half - 2.2, 0)[0]; g.setLineDash([px * 0.3, px * 0.22]); g.beginPath(); g.moveTo(x, y); g.lineTo(x + px * 9, y); stroke(g, px * 0.08, INK); g.setLineDash([]); if (!this.small) this.word(metres(main.best), x - px * 0.2, y + px * 0.24, px * 0.7, INK, 'right'); } }
    if (mode === 'scale') { const a = main.base.getAngle(), [x, y] = this.at(main, 0, 0); walrus(g, x, y + px * 0.1, px, this.t, -a * 2, Math.min(1, Math.abs(a) * 3.5)); g.save(); g.translate(x, y); g.scale(px, px); g.rotate(-a); plank(g); g.restore(); }
    if (mode === 'planet') { const [x, y] = this.at(main, 0, 0); g.save(); g.translate(x, y); g.scale(px, px); sim.stars.forEach((on, i) => { this.glow[i] += ((on ? 1 : 0) - this.glow[i]) * Math.min(1, dt * 6); const [sx, sy] = sim.star(i), q = 0.5 + this.glow[i] * 0.18 + Math.sin(this.t * 2 + i) * 0.03; burst(g, sx, -sy, q, 5, 0.5, Math.sin(this.t + i) * 0.12); stroke(g, 0.15, on ? INK : '#8f84c9'); g.fillStyle = on ? '#f6b91d' : '#2a2450'; g.fill(); }); g.rotate(-main.base.getAngle()); planet(g, this.t, sim.over && sim.won); g.restore(); }
    if (mode === 'ceiling') { const [x, y] = this.at(main, 0, 0); g.save(); g.translate(x, y); g.scale(px, px); sloth(g, this.t, worst); g.restore(); this.goalLine(this.at(main, 0, -sim.goal)[1], w, false); if (!this.small) this.word('REACH THIS LINE', px * 0.4, this.at(main, 0, -sim.goal)[1] + px * 0.95, px * 0.56, INK, 'left'); }
    if (mode === 'ceiling') for (const p of sim.players) if (p.held) this.carry(p.site, p, p.held);
    for (const p of sim.players) if (p.held && !this.small) this.aim(p.site, p, p.held);
    // Everyone who has been stacked
    for (const s of sim.sites) for (const b of s.beasts) { const p = b.body.getPosition(), v = b.body.getLinearVelocity(), fast = Math.hypot(v.x, v.y) > 2.5, mood: Mood = b.falling || (fast && b.age > 0.3 && !s.radial) ? 'scared' : sim.over && (sim.won && (sim.winner < 0 || sim.winner === s.i)) ? 'happy' : b.strain > 0.6 || (mode === 'scale' && Math.abs(s.base.getAngle()) > 0.24) ? 'worried' : b.sp.habit === 'sleeps' && b.still > 2.5 ? 'asleep' : 'calm'; const q = b.age < 0.3 ? Math.sin((b.age / 0.3) * Math.PI) * 0.09 : 0; let look: Pt = [Math.sin(this.t * 0.5 + b.id * 2) * 0.8, Math.cos(this.t * 0.37 + b.id) * 0.5]; const next = sim.players.find(o => o.site === s && o.held)?.held; if (next && b.id % 3 && !b.falling) { const to = s.pose(next).p; look = [(to.x - p.x) / 6, (to.y - p.y) / 6]; } this.animal(s, b.kind, p.x, p.y, b.body.getAngle(), b.id, mood, look, q); if (b.strain > 0.55 && !this.small) this.sweat(s, p.x, bounds(b.body).upperBound.y, b.strain); }
    for (const p of sim.players) if (p.held) { const h2 = p.held, xf = p.site.pose(h2); if (mode !== 'ceiling') this.carry(p.site, p, h2); this.animal(p.site, h2.kind, xf.p.x, xf.p.y, h2.rot - (p.site.radial ? h2.u : 0), h2.id, 'calm', [Math.max(-1, Math.min(1, (h2.to - h2.u) * 3)), p.site.way]); }
    if (mode === 'tower') water(g, w, h, h - px * 1.7 + this.lift * px, px, this.t, '#3a7f96', '#2c6480'); if (mode === 'scale') water(g, w, h, h - px * 2.6, px, this.t, '#2f8a9b', '#4fa9b0'); if (mode === 'ceiling') water(g, w, h, h - px * 1.7, px, this.t, '#3f93a0', '#2f7787');
    // Droplets, dust and sparks
    for (const b of this.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; if (mode !== 'planet') b.vy -= 9 * dt; const x = this.ox + b.x * px, y = this.oy - b.y * px, r = b.r * px * (1 - b.t / b.life); if (r <= 0) continue; if (b.star) { burst(g, x, y, r * 1.5, 5, 0.5, b.t * 5); g.fillStyle = b.c; g.fill(); } else oval(g, x, y, r, r, b.c); } this.bits = this.bits.filter(b => b.t < b.life);
    if (this.small) return;
    if (mode === 'tower' && !sim.solo) sim.sites.forEach((s, i) => { const [x] = this.at(s, 0, 0), me = SEATS[this.seats[i] ?? i], y = h - px * 1.15; g.beginPath(); g.roundRect(x - px * 1.7, y - px * 0.62, px * 3.4, px * 1.24, px * 0.3); stroke(g, px * 0.14, INK); g.fillStyle = me.c; g.fill(); sign(g, this.seats[i] ?? i, x - px * 1.12, y, px * 0.3, INK); this.word(me.name, x + px * 0.32, y + px * 0.25, px * 0.66, INK); });
    // Three seconds to hold on
    for (const s of sim.sites) if (s.held > 0.05 && !sim.over && !sim.solo) { const duel = mode === 'tower', x = duel ? this.at(s, 0, 0)[0] : w - px * 2.6, y = duel ? Math.max(px * 2.6, this.at(s, 0, s.top)[1] - px * 2.4) : h * 0.4, r = px * (duel ? 1.25 : 1.7); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(x, y, r * 0.86, -Math.PI / 2, -Math.PI / 2 + (s.held / T.hold) * Math.PI * 2); stroke(g, r * 0.2, '#f6b91d'); this.word(String(Math.max(1, Math.ceil(T.hold - s.held))), x, y + r * 0.42, r * 1.15, CREAM); }
  }
  private sweat(s: Site, x: number, y: number, k: number) { const g = this.g, [sx, sy] = this.at(s, x, y); for (const d of [-1, 1]) { const q = ((this.t * 1.6 + (d > 0 ? 0.5 : 0)) % 1) * 0.5; g.globalAlpha = k; const cx = sx + d * (0.55 + q) * this.px, cy = sy - q * this.px; path(g, [[cx, cy - this.px * 0.2], [cx + this.px * 0.12, cy + this.px * 0.08], [cx - this.px * 0.12, cy + this.px * 0.08]]); g.fillStyle = '#7fd0ea'; g.fill(); } g.globalAlpha = 1; }
}
/** One unit counts as half a metre. */
export const metres = (v: number) => `${(v / 2).toFixed(1)} m`;
