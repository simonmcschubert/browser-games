/** What a phone shows and sends. No browser features here, so tests can run it. */
import type { Station } from './sim/data.ts';
export const SEATS = 4;
export type Mode = 'menu' | 'run' | Station | 'full' | 'wait';
/** What the phone shows. `v` counts changes: a phone that reports an old number gets the view again. */
export interface View { v: number; s: Mode; seat: number; c: string; name: string; /** The primary player, who chooses the difficulty. */ lead?: boolean; /** Labels of the two buttons. Empty: nothing to do here. */ a: string; b: string; note: string; /** Which button to press now. */ go: 'a' | 'b' | ''; /** Where Zed is sent, 'auto', or '' without Zed. */ zed: Station | 'auto' | ''; /** How full the nose is, in tenths. */ full: number }
export type FromPhone = { k: 'i'; n: number; x: number; y: number; b: number; /** How often each button went down so far, so a lost message never costs a tap. */ ta: number; tb: number; v: number } | { k: 'zed'; to: string } | { k: 'pause' } | { k: 'bye' } | { k: 'rtc'; sdp: string };
export type ToPhone = { k: 'view'; view: View } | { k: 'buzz'; ms: number } | { k: 'rtc'; sdp: string } | { k: 'echo'; n: number };
/** A phone sends at least every BEAT ms. After SILENT ms without a word it counts as gone. */
export const BEAT = 500, SILENT = 2600;
const unit = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0; };

export class Slot {
  id: string; on = true; seen: number; n = 0; x = 0; y = 0; b = 0; /** Taps that the game has not used yet. */ a1 = 0; b1 = 0; private ta = -1; private tb = -1; view = ''; v = 0; seenView = -1; sentAt = 0;
  constructor(id: string, now: number) { this.id = id; this.seen = now; }
  release() { this.x = this.y = this.b = this.a1 = this.b1 = 0; }
  /** Takes a message. Returns true when the phone was gone before. */
  input(m: Extract<FromPhone, { k: 'i' }>, now: number): boolean {
    const back = !this.on; this.on = true; this.seen = now; if (!(m.n > this.n)) return back; // Two lines can overtake each other.
    this.n = m.n; this.x = unit(m.x); this.y = unit(m.y); this.b = Number(m.b) & 3; const ta = Number(m.ta) || 0, tb = Number(m.tb) || 0; if (this.ta >= 0) { this.a1 += Math.max(0, Math.min(3, ta - this.ta)); this.b1 += Math.max(0, Math.min(3, tb - this.tb)); } this.ta = ta; this.tb = tb; this.seenView = Number(m.v); return back;
  }
  /** Uses one tap of each button. */
  take() { const r = { a: this.a1 > 0, b: this.b1 > 0 }; if (r.a) this.a1--; if (r.b) this.b1--; return r; }
}
export class Slots {
  slots: (Slot | null)[] = Array(SEATS).fill(null); private looked = 0;
  /** Finds the phone's place. Known phones return to theirs, new ones take a free place or that of a phone that is gone. -1: full. */
  place(id: string, now: number, free = true): number { let i = this.slots.findIndex(s => s?.id === id); if (i >= 0) return i; if (!free) return -1; i = this.slots.findIndex(s => !s); if (i < 0) i = this.slots.findIndex(s => !s!.on); if (i >= 0) this.slots[i] = new Slot(id, now); return i; }
  lose(s: Slot) { s.on = false; s.release(); }
  /** Places whose phone went silent just now. Call once per picture: while the computer itself stood still, nobody could be heard. */
  silent(now: number): number[] {
    const stood = now - this.looked; this.looked = now; if (stood > BEAT) this.slots.forEach(s => { if (s) s.seen = Math.min(now, s.seen + stood); });
    return this.slots.flatMap((s, i) => { if (!s?.on || now - s.seen <= SILENT) return []; this.lose(s); return [i]; });
  }
  count() { return this.slots.filter(s => s?.on).length; }
}

/** The left thumb: a stick that appears where it touches down and follows when the thumb slides too far. */
export class Stick {
  static R = 56; private static DEAD = 0.14; id: number | null = null; ox = 0; oy = 0; x = 0; y = 0;
  get down() { return this.id !== null; }
  press(id: number, x: number, y: number) { if (this.down) return false; this.id = id; this.ox = x; this.oy = y; this.x = this.y = 0; return true; }
  move(id: number, x: number, y: number) {
    if (id !== this.id) return; let dx = x - this.ox, dy = y - this.oy; const d = Math.hypot(dx, dy); if (d > Stick.R) { this.ox += dx * (1 - Stick.R / d); this.oy += dy * (1 - Stick.R / d); dx *= Stick.R / d; dy *= Stick.R / d; }
    const l = Math.min(1, d / Stick.R), k = l < Stick.DEAD ? 0 : (l - Stick.DEAD) / (1 - Stick.DEAD), m = Math.min(1, k * 1.25), q = Math.min(d, Stick.R); this.x = d ? (dx / q) * m : 0; this.y = d ? (dy / q) * m : 0;
  }
  lift(id: number) { if (id !== this.id) return false; this.id = null; this.x = this.y = 0; return true; }
}
/** The aiming wheel: where the finger is, seen from the middle of the wheel. Close to the middle nothing changes. */
export function wheel(dx: number, dy: number, dead = 14): { x: number; y: number } | null { const d = Math.hypot(dx, dy); return d < dead ? null : { x: dx / d, y: dy / d }; }
/** Turns a stick into steps through a menu: once when pushed, again while held. */
export class Flick {
  private dir = ''; private at = 0;
  read(x: number, y: number, now: number): 'left' | 'right' | 'up' | 'down' | null { const d = Math.hypot(x, y) < (this.dir ? 0.35 : 0.55) ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'; if (d === this.dir) { if (!d || now < this.at) return null; this.at = now + 180; return d as 'left'; } this.dir = d; this.at = now + 420; return (d || null) as 'left' | null; }
}
