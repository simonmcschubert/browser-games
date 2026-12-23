import { add, clamp, cross, dot, len, lerp, mod, mul, norm, sub, type V3 } from './math.ts';

/** Edge behaviour: a rail bounces, a soft edge slows, an open edge drops into the void. */
export type Edge = 'rail' | 'soft' | 'open';
export const EDGE: Record<Edge, number> = { rail: 0, soft: 1, open: 2 };
/** Width of the slow strip outside the road on soft edges. */
export const SHOULDER = 4;

export interface PointOpts { w?: number; edge?: Edge; /** Hangs upside down. */ inv?: boolean }
/** A road is a list of corners joined by straights, with loops and corkscrews in between. */
export type Cmd =
  | { k: 'c'; p: V3; r: number; o: PointOpts }
  | { k: 'loop'; p: V3; dir: [number, number]; r: number; shift: number; o: PointOpts }
  | { k: 'cork'; turns: number; from: number; o: PointOpts };

/** Corner at (x, y, z) with radius r. Radius 0 is a point the road passes straight through. */
export const C = (x: number, y: number, z: number, r = 0, o: PointOpts = {}): Cmd => ({ k: 'c', p: [x, y, z], r, o });
/** Vertical loop starting at (x, y, z), leaving `shift` metres to the right of where it came in. */
export const LOOP = (x: number, y: number, z: number, dir: [number, number], r: number, shift: number, o: PointOpts = {}): Cmd => ({ k: 'loop', p: [x, y, z], dir, r, shift, o });
/** The road rolls around its own axis on the straight between the corners before and after. */
export const CORK = (turns: number, from = 0, o: PointOpts = {}): Cmd => ({ k: 'cork', turns, from, o });

export type HazardKind = 'pendulum' | 'roller' | 'stomper' | 'geyser' | 'pillar' | 'ghost';
export interface Hazard { kind: HazardKind; s: number; x: number; amp: number; period: number; phase: number; r: number; skin?: string }
export interface Ramp { s: number; len: number; h: number; x0: number; x1: number }
export interface Gap { s0: number; s1: number }
export interface Pad { s: number; x: number; w: number; len: number }
export interface RuneSpot { s: number; x: number; type: number }
export interface Portal { s: number; x: number; to: number; toX: number }

export class Features {
  ramps: Ramp[] = []; gaps: Gap[] = []; pads: Pad[] = []; runes: RuneSpot[] = []; portals: Portal[] = []; hazards: Hazard[] = [];
  private n = 0;
  t: Track; constructor(t: Track) { this.t = t;}
  at(i: number, off = 0) { return mod(this.t.cmdS[i] + off, this.t.L); }
  /** A row of runes across the road. The colours rotate so no row repeats the one before. */
  runeRow(i: number, off = 0, count = 5, spread = 0.72) {
    const s = this.at(i, off), hw = this.t.hwAt(s) * spread;
    for (let j = 0; j < count; j++) this.runes.push({ s, x: count === 1 ? 0 : lerp(-hw, hw, j / (count - 1)), type: (this.n + j) % 3 });
    this.n += 1; return this;
  }
  voidRune(i: number, off: number, x: number) { this.runes.push({ s: this.at(i, off), x, type: 3 }); return this; }
  pad(i: number, off: number, x: number, w = 3.4, l = 5) { this.pads.push({ s: this.at(i, off), x, w, len: l }); return this; }
  ramp(i: number, off: number, o: Partial<Ramp> & { gap?: number } = {}) {
    const s = this.at(i, off), hw = this.t.hwAt(s);
    const r = { s, len: o.len ?? 9, h: o.h ?? 2.2, x0: o.x0 ?? -hw, x1: o.x1 ?? hw };
    this.ramps.push(r);
    if (o.gap) this.gaps.push({ s0: mod(s + r.len, this.t.L), s1: mod(s + r.len + o.gap, this.t.L) });
    return this;
  }
  portal(i: number, off: number, x: number, j: number, off2: number, x2 = 0) {
    this.portals.push({ s: this.at(i, off), x, to: this.at(j, off2), toX: x2 }); return this;
  }
  hazard(kind: HazardKind, i: number, off: number, o: Partial<Hazard> = {}) {
    const R: Record<HazardKind, number> = { pendulum: 1.7, roller: 1.5, stomper: 2.1, geyser: 2.2, pillar: 1.1, ghost: 1.4 };
    this.hazards.push({ kind, s: this.at(i, off), x: o.x ?? 0, amp: o.amp ?? 5, period: o.period ?? 3, phase: o.phase ?? 0, r: o.r ?? R[kind], skin: o.skin });
    return this;
  }
}

export interface TrackShape { width: number; edge: Edge; bank?: number; cmds: Cmd[]; build: (f: Features) => void }

const smoothT = (t: number) => t * t * (3 - 2 * t) * 0.6 + t * 0.4;
interface Ctl { p: V3; u: V3; auto: number; w: number; e: number; b: number }

/** A closed racing road. Everything in the simulation lives in road space: distance s, sideways x, height h. */
export class Track {
  L = 0; n = 0; ds = 1;
  P: Float32Array; T: Float32Array; U: Float32Array; R: Float32Array;
  k: Float32Array; hw: Float32Array; edge: Uint8Array; line: Float32Array;
  cmdS: number[] = [];
  f: Features;

  constructor(shape: TrackShape) {
    const { ctl, cmdAt } = this.layout(shape);

    // Closed uniform B-spline: smooth curvature, so steering never jerks.
    const M = ctl.length, SUB = 40, raw: { p: V3; u: V3; auto: number; w: number; e: number; b: number }[] = [];
    for (let i = 0; i < M; i++) for (let j = 0; j < SUB; j++) {
      const t = j / SUB, a = ctl[(i + M - 1) % M], b = ctl[i], c = ctl[(i + 1) % M], d = ctl[(i + 2) % M];
      const w0 = (1 - t) ** 3 / 6, w1 = (3 * t ** 3 - 6 * t * t + 4) / 6, w2 = (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, w3 = t ** 3 / 6;
      const v = (f: (q: Ctl) => V3): V3 => add(add(mul(f(a), w0), mul(f(b), w1)), add(mul(f(c), w2), mul(f(d), w3)));
      const sc = (f: (q: Ctl) => number) => f(a) * w0 + f(b) * w1 + f(c) * w2 + f(d) * w3;
      raw.push({ p: v(q => q.p), u: v(q => q.u), auto: sc(q => q.auto), w: sc(q => q.w), e: b.e, b: sc(q => q.b) });
    }
    const cum = [0];
    for (let i = 0; i < raw.length; i++) cum.push(cum[i] + len(sub(raw[(i + 1) % raw.length].p, raw[i].p)));
    this.L = cum[raw.length];
    const n = (this.n = Math.round(this.L)); this.ds = this.L / n;
    this.cmdS = cmdAt.map(i => cum[Math.max(0, i) * SUB]);
    this.P = new Float32Array(n * 3); this.T = new Float32Array(n * 3); this.U = new Float32Array(n * 3); this.R = new Float32Array(n * 3);
    this.k = new Float32Array(n); this.hw = new Float32Array(n); this.edge = new Uint8Array(n); this.line = new Float32Array(n);
    const pos: V3[] = [], up: V3[] = [], auto: number[] = [], man: number[] = [];
    for (let i = 0, j = 0; i < n; i++) {
      const s = i * this.ds; while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = raw[j], b = raw[(j + 1) % raw.length];
      const mix = (q: V3, r: V3) => add(mul(q, 1 - t), mul(r, t));
      pos.push(mix(a.p, b.p)); up.push(mix(a.u, b.u)); auto.push(lerp(a.auto, b.auto, t)); man.push(lerp(a.b, b.b, t));
      this.hw[i] = lerp(a.w, b.w, t); this.edge[i] = a.e;
    }
    const T: V3[] = pos.map((_, i) => norm(sub(pos[(i + 1) % n], pos[(i + n - 1) % n])));
    const flat = T.map((t, i) => {
      const u = up[i], r = norm(cross(t, u)), d = sub(T[(i + 1) % n], T[(i + n - 1) % n]);
      return dot(d, r) / (2 * this.ds);
    });
    const blur = (a: ArrayLike<number>, w0: number, w1: number) => Array.from(a, (_, i) => { let v = 0; for (let j = w0; j <= w1; j++) v += a[mod(i + j, n)]; return v / (w1 - w0 + 1); });
    const bk = blur(blur(flat, -9, 9), -5, 5);
    for (let i = 0; i < n; i++) {
      const t = T[i]; let r = norm(cross(t, up[i])), u = cross(r, t);
      const b = clamp(bk[i] * 11 * (shape.bank ?? 1), -0.5, 0.5) * auto[i] + man[i], c = Math.cos(b), sn = Math.sin(b);
      const u2 = add(mul(u, c), mul(r, sn)); r = add(mul(r, c), mul(u, -sn)); u = u2;
      this.P.set(pos[i], i * 3); this.T.set(t, i * 3); this.U.set(u, i * 3); this.R.set(r, i * 3);
    }
    for (let i = 0; i < n; i++) {
      const a = this.vec(this.T, i + 1), b = this.vec(this.T, i - 1);
      this.k[i] = dot(sub(a, b), this.vec(this.R, i)) / (2 * this.ds);
    }
    const lb = blur(blur(this.k, -10, 22), -6, 6);
    for (let i = 0; i < n; i++) this.line[i] = clamp(lb[i] * 24, -0.62, 0.62) * this.hw[i];
    this.f = new Features(this);
    shape.build(this.f);
  }

  private layout(shape: TrackShape) {
    const cmds = shape.cmds, N = cmds.length, ctl: Ctl[] = [], cmdAt: number[] = [], up: V3 = [0, 1, 0];
    const mk = (p: V3, u: V3, auto: number, o: PointOpts): Ctl => ({ p, u, auto, w: (o.w ?? shape.width) / 2, e: EDGE[o.edge ?? shape.edge], b: 0 });
    const flat = (v: V3): V3 => [v[0], 0, v[2]];
    const ends = (c: Cmd): [V3, V3] => {
      if (c.k === 'loop') { const f: V3 = [c.dir[0], 0, c.dir[1]], r = cross(f, up); return [add(c.p, mul(f, -c.r)), add(add(c.p, mul(f, c.r)), mul(r, c.shift))]; }
      const p = (c as { p: V3 }).p; return [p, p];
    };
    const step = (i: number, d: number) => { let j = mod(i + d, N); while (cmds[j].k === 'cork') j = mod(j + d, N); return cmds[j]; };
    // Where each corner's arc begins and ends
    const arcs = cmds.map((c, i) => {
      if (c.k !== 'c') return null;
      const a = norm(flat(sub(c.p, ends(step(i, -1))[1]))), b = norm(flat(sub(ends(step(i, 1))[0], c.p)));
      const turn = Math.acos(clamp(dot(a, b), -1, 1)); if (turn < 0.03 || !c.r) return { a: c.p, b: c.p, pts: [c.p] };
      const t = c.r * Math.tan(turn / 2), s = Math.sign(dot(b, cross(a, up))) || 1, p0 = sub(c.p, mul(a, t)), ctr = add(p0, mul(cross(a, up), s * c.r));
      const m = Math.max(3, Math.round(turn / 0.36)), pts: V3[] = [];
      for (let j = 0; j <= m; j++) { const q = (j / m) * turn; pts.push(add(ctr, add(mul(cross(a, up), -s * c.r * Math.cos(q)), mul(a, c.r * Math.sin(q))))); }
      return { a: p0, b: add(c.p, mul(b, t)), pts };
    });
    const exit = (i: number): V3 => { const c = cmds[i]; return c.k === 'c' ? arcs[i]!.b : ends(c)[1]; };
    const entry = (i: number): V3 => { const c = cmds[i]; return c.k === 'c' ? arcs[i]!.a : ends(c)[0]; };
    for (let i = 0; i < N; i++) {
      const c = cmds[i]; if (c.k === 'cork') { cmdAt.push(-1); continue; }
      cmdAt.push(ctl.length);
      if (c.k === 'c') for (const p of arcs[i]!.pts) ctl.push(c.o.inv ? mk(p, [0, -1, 0], 0, c.o) : mk(p, up, 1, c.o));
      else {
        const f: V3 = [c.dir[0], 0, c.dir[1]], r = cross(f, up), m = 14;
        ctl.push(mk(sub(c.p, mul(f, c.r)), up, 0, c.o));
        for (let j = 0; j <= m; j++) { const a = (j / m) * Math.PI * 2; ctl.push(mk(add(add(c.p, mul(f, Math.sin(a) * c.r)), add(mul(up, (1 - Math.cos(a)) * c.r), mul(r, (j / m) * c.shift))), add(mul(f, -Math.sin(a)), mul(up, Math.cos(a))), 0, c.o)); }
        ctl.push(mk(ends(c)[1], up, 0, c.o));
      }
      // The straight to the next corner
      let j = (i + 1) % N; const cork = cmds[j].k === 'cork' ? (cmds[j] as Extract<Cmd, { k: 'cork' }>) : null, corkI = j; if (cork) j = (j + 1) % N;
      const A = exit(i), B = entry(j), D = len(flat(sub(B, A))), f = norm(flat(sub(B, A))), r = cross(f, up), q = cmds[j].o, inv = c.o.inv && q.inv;
      const m = cork ? Math.max(8, Math.round(Math.abs(cork.turns) * 14)) : Math.max(1, Math.round(D / 26));
      if (cork) cmdAt[corkI] = ctl.length;
      for (let z = 1; z < m; z++) {
        const t = z / m, p = add(mul(A, 1 - t), mul(B, t));
        if (cork) { const a = (cork.from + smoothT(t) * cork.turns) * Math.PI * 2; ctl.push(mk(p, add(mul(up, Math.cos(a)), mul(r, Math.sin(a))), 0, { ...c.o, ...cork.o })); }
        else ctl.push(inv ? mk(p, [0, -1, 0], 0, c.o) : mk(p, up, 1, c.o));
      }
    }
    for (let i = 0; i < N; i++) if (cmdAt[i] < 0) cmdAt[i] = cmdAt[i + 1];
    // Arcs are level, so ease the climbs over their neighbours.
    for (let k = 0; k < 2; k++) { const y = ctl.map(q => q.p[1]); ctl.forEach((q, i) => { const a = ctl[mod(i - 1, ctl.length)], b = ctl[(i + 1) % ctl.length]; if (q.auto && a.auto && b.auto) q.p = [q.p[0], (y[mod(i - 1, y.length)] + 2 * y[i] + y[(i + 1) % y.length]) / 4, q.p[2]]; }); }
    return { ctl, cmdAt };
  }

  private vec(a: Float32Array, i: number): V3 { i = mod(i, this.n) * 3; return [a[i], a[i + 1], a[i + 2]]; }
  private lin(a: Float32Array, s: number) { const q = mod(s, this.L) / this.ds, i = Math.floor(q) % this.n; return lerp(a[i], a[(i + 1) % this.n], q - Math.floor(q)); }
  private lin3(a: Float32Array, s: number): V3 {
    const q = mod(s, this.L) / this.ds, i = Math.floor(q) % this.n, j = (i + 1) % this.n, t = q - Math.floor(q);
    return [lerp(a[i * 3], a[j * 3], t), lerp(a[i * 3 + 1], a[j * 3 + 1], t), lerp(a[i * 3 + 2], a[j * 3 + 2], t)];
  }
  kAt(s: number) { return this.lin(this.k, s); }
  hwAt(s: number) { return this.lin(this.hw, s); }
  lineAt(s: number) { return this.lin(this.line, s); }
  edgeAt(s: number) { return this.edge[Math.floor(mod(s, this.L) / this.ds) % this.n]; }
  frame(s: number) { return { p: this.lin3(this.P, s), t: norm(this.lin3(this.T, s)), u: norm(this.lin3(this.U, s)), r: norm(this.lin3(this.R, s)) }; }
  /** Shortest signed distance from a to b around the lap. */
  delta(a: number, b: number) { let d = mod(b - a, this.L); if (d > this.L / 2) d -= this.L; return d; }
  inGap(s: number) { s = mod(s, this.L); return this.f.gaps.some(g => mod(s - g.s0, this.L) < mod(g.s1 - g.s0, this.L)); }
  /** Height of the riding surface above the road (ramps). */
  surface(s: number, x: number) {
    for (const r of this.f.ramps) { const d = mod(s - r.s, this.L); if (d <= r.len && x >= r.x0 && x <= r.x1) return (d / r.len) * r.h; }
    return 0;
  }
}

export interface HazardPose { s: number; x: number; h: number; on: boolean; rot: number }
export function hazardPose(z: Hazard, time: number, L: number): HazardPose {
  const p = time / z.period + z.phase, f = p - Math.floor(p);
  switch (z.kind) {
    case 'pendulum': return { s: z.s, x: z.x + Math.sin(p * Math.PI * 2) * z.amp, h: 0, on: true, rot: Math.sin(p * Math.PI * 2) };
    // Rolls towards the racers over amp metres, then starts again.
    case 'roller': return { s: mod(z.s - f * z.amp, L), x: z.x + Math.sin(p * 5) * 0.6, h: 0, on: f > 0.04 && f < 0.96, rot: -f * z.amp / z.r };
    case 'stomper': { const h = f < 0.55 ? 7 : f < 0.62 ? 7 * (1 - (f - 0.55) / 0.07) : f < 0.8 ? 0 : 7 * ((f - 0.8) / 0.2); return { s: z.s, x: z.x, h, on: h < 1.4, rot: 0 }; }
    case 'geyser': { const on = f > 0.6; return { s: z.s, x: z.x, h: 0, on, rot: on ? Math.sin(((f - 0.6) / 0.4) * Math.PI) : f > 0.45 ? 0.08 : 0 }; }
    case 'ghost': return { s: z.s, x: z.x + Math.cos(p * Math.PI * 2) * z.amp, h: 0.4 + Math.sin(p * 9) * 0.3, on: true, rot: Math.cos(p * Math.PI * 2) };
    default: return { s: z.s, x: z.x, h: 0, on: true, rot: 0 };
  }
}
