/** What a phone shows and sends, and which phone belongs to which player. No browser features here, so tests can run it. */
export const ACTS = ['left', 'right', 'up', 'down', 'ok', 'back', 'pause'] as const;
export type PadAct = (typeof ACTS)[number];
/** What the phone shows. `v` counts changes: a phone that reports an old number gets the view again. */
export interface View { v: number; s: 'menu' | 'race' | 'full'; p: number; two: boolean; c: string; name: string; spell: string; runes: number[]; trial: boolean }
export type FromPhone = { k: 'i'; n: number; x: number; b: number; v: number } | { k: 'm'; a: PadAct } | { k: 'bye' } | { k: 'rtc'; sdp: string };
export type ToPhone = { k: 'view'; view: View } | { k: 'buzz'; ms: number } | { k: 'rtc'; sdp: string } | { k: 'echo'; n: number };
export const HOP = 1, CAST = 2;
/** A phone sends at least every BEAT ms. After SILENT ms without a word it counts as gone. */
export const BEAT = 500, SILENT = 2600;

export class Slot {
  id: string; on = true; seen: number; n = 0; x = 0; b = 0; taps = 0; view = ''; v = 0; seenView = -1; sentAt = 0;
  constructor(id: string, now: number) { this.id = id; this.seen = now; }
  release() { this.x = this.b = this.taps = 0; }
}
export class Slots {
  slots: (Slot | null)[] = [null, null];
  /** Finds the phone's place. Known phones return to theirs, new ones take a free place or that of a phone that is gone. -1: full. */
  place(id: string, now: number): number {
    let i = this.slots.findIndex(s => s?.id === id); if (i >= 0) return i;
    i = this.slots.findIndex(s => !s); if (i < 0) i = this.slots.findIndex(s => !s!.on); if (i >= 0) this.slots[i] = new Slot(id, now); return i;
  }
  /** Takes a message with the thumb and buttons. Returns true when the phone was gone before. */
  input(s: Slot, m: { n: number; x: number; b: number; v: number }, now: number): boolean {
    const back = !s.on; s.on = true; s.seen = now; if (!(m.n > s.n)) return back; // Two lines can overtake each other.
    s.n = m.n; const x = Number(m.x), b = Number(m.b) & 3; s.x = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0; s.taps |= b & ~s.b; s.b = b; s.seenView = Number(m.v); return back;
  }
  lose(s: Slot) { s.on = false; s.release(); }
  /** Players whose phone went silent just now. */
  silent(now: number): number[] { return this.slots.flatMap((s, i) => { if (!s?.on || now - s.seen <= SILENT) return []; this.lose(s); return [i]; }); }
  count() { return this.slots.filter(s => s?.on).length; }
}
/** Thumb to steering: a touch at the side steers at once, a touch in the middle starts straight. `r` is the way to full lock. */
export function startAt(x: number, left: number, width: number, r: number) { const t = (x - left) / width - 0.5, side = Math.abs(t) < 0.17 ? 0 : Math.sign(t) * Math.min(1, (Math.abs(t) - 0.17) / 0.15); return x - side * r; }
/** The centre follows a thumb that goes beyond full lock, so turning back works at once. */
export function follow(origin: number, x: number, r: number) { const d = x - origin; return Math.abs(d) > r ? x - Math.sign(d) * r : origin; }
