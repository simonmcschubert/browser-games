import { MAX_PLAYERS, type SpellId } from './sim/data.ts';
/** What a phone shows and sends, and which phone belongs to which player. No browser features here, so tests can run it. */
export const ACTS = ['left', 'right', 'up', 'down', 'ok', 'back', 'pause'] as const;
export type PadAct = (typeof ACTS)[number];
/** What the phone shows. `watch`: a race runs that this phone has no part in, because more phones are here than players. Its `p` is -1. `many`: several players race. `v` counts changes: a phone that reports an old number gets the view again. */
export interface View { v: number; s: 'menu' | 'race' | 'watch' | 'full'; p: number; many: boolean; c: string; name: string; spell: SpellId | ''; trial: boolean }
export type FromPhone = { k: 'i'; n: number; x: number; b: number; v: number } | { k: 'm'; a: PadAct } | { k: 'bye' } | { k: 'rtc'; sdp: string };
export type ToPhone = { k: 'view'; view: View } | { k: 'buzz'; ms: number } | { k: 'rtc'; sdp: string } | { k: 'echo'; n: number };
export const CAST = 2;
/** A phone sends at least every BEAT ms. After SILENT ms without a word it counts as gone. */
export const BEAT = 500, SILENT = 2600;

export class Slot {
  id: string; on = true; seen: number; n = 0; x = 0; b = 0; taps = 0; view = ''; v = 0; seenView = -1; sentAt = 0;
  constructor(id: string, now: number) { this.id = id; this.seen = now; }
  release() { this.x = this.b = this.taps = 0; }
}
export class Slots {
  slots: (Slot | null)[] = Array(MAX_PLAYERS).fill(null);
  /** Finds the phone's place. Known phones return to theirs, new ones take a free place or that of a phone that is gone, first among the n players. -1: full. */
  place(id: string, now: number, n = this.slots.length): number {
    let i = this.slots.findIndex(s => s?.id === id); if (i >= 0) return i;
    for (const [from, to] of [[0, n], [n, this.slots.length]]) { const at = (f: (s: Slot | null) => boolean) => this.slots.findIndex((s, k) => k >= from && k < to && f(s)); if (i < 0) i = at(s => !s); if (i < 0) i = at(s => !s!.on); } if (i >= 0) this.slots[i] = new Slot(id, now); return i;
  }
  /** Phones beyond the first n places move to places there that nobody uses. Returns true when one moved. */
  pack(n: number) {
    let moved = false; for (let i = n; i < this.slots.length; i++) { if (!this.slots[i]?.on) continue; const j = this.slots.findIndex((s, k) => k < n && !s?.on); if (j < 0) break; [this.slots[i], this.slots[j]] = [this.slots[j], this.slots[i]]; moved = true; } return moved;
  }
  /** Takes a message with the thumb and buttons. Returns true when the phone was gone before. */
  input(s: Slot, m: { n: number; x: number; b: number; v: number }, now: number): boolean {
    const back = !s.on; s.on = true; s.seen = now; if (!(m.n > s.n)) return back; // Two lines can overtake each other.
    s.n = m.n; const x = Number(m.x), b = Number(m.b) & CAST; s.x = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0; s.taps |= b & ~s.b; s.b = b; s.seenView = Number(m.v); return back;
  }
  lose(s: Slot) { s.on = false; s.release(); }
  /** Players whose phone went silent just now. */
  silent(now: number): number[] { return this.slots.flatMap((s, i) => { if (!s?.on || now - s.seen <= SILENT) return []; this.lose(s); return [i]; }); }
  count() { return this.slots.filter(s => s?.on).length; }
}
/** One finger on the whole screen: it steers from where it touches down, and a double tap casts. Times in ms, places in pixels. */
export class Finger {
  /** The way to full lock. */ static R = 64; private static DEAD = 0.08; private static KEEP = 120; private static AGAIN = 300;
  /** Where straight ahead is right now. */ origin = 0; y = 0; private x = 0; private id: number | null = null; private upAt = -1e9; private downs = new Map<number, { x: number; y: number; t: number; still: boolean }>(); private tap = { x: 0, y: 0, t: -1e9 }; private caster: number | null = null;
  get down() { return this.id !== null; }
  get casting() { return this.caster !== null; }
  /** Lifting the finger goes straight, but a moment later, so tapping twice in a bend does not cost the bend. After the first tap it waits for the second. */
  steer(t: number) { return this.down || t - this.upAt < (this.tap.t === this.upAt ? Finger.AGAIN : Finger.KEEP) ? this.x : 0; }
  /** Returns true for the second touch of a double tap. */
  press(id: number, x: number, y: number, t: number) {
    const twice = t - this.tap.t < Finger.AGAIN && Math.hypot(x - this.tap.x, y - this.tap.y) < 90; this.tap.t = -1e9; this.downs.set(id, { x, y, t, still: true });
    if (!this.down) { this.id = id; this.y = y; if (t - this.upAt > Finger.AGAIN) this.x = 0; this.origin = x - (this.x && Math.sign(this.x) * (Math.abs(this.x) * (1 - Finger.DEAD) + Finger.DEAD) * Finger.R); } if (twice) this.caster = id; return twice;
  }
  move(id: number, x: number, y: number) {
    const d = this.downs.get(id); if (!d) return; if (Math.hypot(x - d.x, y - d.y) > 14) d.still = false; if (id !== this.id) return;
    this.y = y; this.origin = follow(this.origin, x, Finger.R); const k = (x - this.origin) / Finger.R; this.x = Math.sign(k) * Math.max(0, Math.abs(k) - Finger.DEAD) / (1 - Finger.DEAD);
  }
  lift(id: number, t: number) {
    const d = this.downs.get(id); if (!d) return; this.downs.delete(id); if (id === this.caster) this.caster = null; else if (d.still && t - d.t < 220) this.tap = { x: d.x, y: d.y, t }; if (id === this.id) { this.id = null; this.upAt = t; }
  }
  release() { this.downs.clear(); this.id = this.caster = null; this.x = 0; this.tap.t = this.upAt = -1e9; }
}
/** The centre follows a finger that goes beyond full lock, so turning back works at once. */
export function follow(origin: number, x: number, r: number) { const d = x - origin; return Math.abs(d) > r ? x - Math.sign(d) * r : origin; }
