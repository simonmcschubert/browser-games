/** What a phone shows and sends. No browser features here, so tests can run it. */
export const SEATS = 4;
/** What the phone shows. `v` counts changes: a phone that reports an old number gets the view again. */
export interface View { v: number; /** menu: large buttons. ready: practising. full: no place. wait: joins after this game. */ s: 'menu' | 'ready' | 'play' | 'full' | 'wait'; seat: number; c: string; name: string; /** The primary player, who chooses the game and the difficulty. */ lead?: boolean; title: string; note: string; btns: string[]; /** Practising: what is still missing. */ todo: 'slide' | 'tap' | 'go' | '' }
export type FromPhone = { k: 'i'; n: number; /** When the page was opened: after a reload, counting starts again. */ e: number; /** Everything slid so far, in CSS pixels, so a lost message never costs anything. */ x: number; /** All taps so far. */ t: number; v: number } | { k: 'press'; t: string } | { k: 'pause' } | { k: 'bye' } | { k: 'rtc'; sdp: string };
export type ToPhone = { k: 'view'; view: View } | { k: 'buzz'; ms: number } | { k: 'rtc'; sdp: string } | { k: 'echo'; n: number };
/** A phone sends at least every BEAT ms. After SILENT ms without a word it counts as gone. */
export const BEAT = 500, SILENT = 2600;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export class Slot {
  id: string; on = true; seen: number; n = 0; /** Slid and tapped, not used by the game yet. */ slid = 0; taps = 0; view = ''; v = 0; seenView = -1; sentAt = 0; private e = -1; private x = 0; private t = 0;
  constructor(id: string, now: number) { this.id = id; this.seen = now; }
  release() { this.slid = this.taps = 0; }
  /** Takes a message. Returns true when the phone was gone before. */
  input(m: Extract<FromPhone, { k: 'i' }>, now: number): boolean {
    const back = !this.on, e = num(m.e), x = num(m.x), t = num(m.t); this.on = true; this.seen = now; if (!(m.n > this.n)) return back; // Two lines can overtake each other.
    this.n = m.n; if (e === this.e) { this.slid += Math.max(-600, Math.min(600, x - this.x)); this.taps += Math.max(0, Math.min(4, t - this.t)); } this.e = e; this.x = x; this.t = t; this.seenView = num(m.v); return back;
  }
  take() { const r = { slid: this.slid, taps: this.taps }; this.release(); return r; }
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

/** One finger on the whole screen. Sliding sideways moves, everything else is a tap: a trembling, long or crooked one too. */
export class Finger {
  /** A finger has to travel this far sideways before anything moves. */
  static SLOP = 16; total = 0; taps = 0; x = 0; private down = new Map<number, { x: number; slid: boolean; at: number }>(); private lead: number | null = null;
  get on() { return this.lead !== null; }
  get sliding() { return this.lead !== null && !!this.down.get(this.lead)?.slid; }
  press(id: number, x: number, now: number) { this.down.set(id, { x, slid: false, at: now }); if (this.lead === null) { this.lead = id; this.x = x; } }
  move(id: number, x: number) { const f = this.down.get(id); if (!f || id !== this.lead) return; this.x = x; if (!f.slid) { const d = x - f.x; if (Math.abs(d) < Finger.SLOP) return; f.slid = true; f.x += Math.sign(d) * Finger.SLOP; } this.total += x - f.x; f.x = x; }
  /** Returns true for a tap. A second finger only counts when it is short, so a resting hand turns nothing. */
  lift(id: number, now: number, cancelled = false): boolean { const f = this.down.get(id); if (!f) return false; this.down.delete(id); const first = id === this.lead; if (first) this.lead = null; if (cancelled || f.slid || (!first && now - f.at > 350)) return false; this.taps++; return true; }
  clear() { this.down.clear(); this.lead = null; }
}
