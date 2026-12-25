import { primary } from '../../../shared/difficulty.ts';
import { SEATS } from './pads.ts';
import { save } from './store.ts';
/** Who plays: a phone (its place among the phones) or one half of the keyboard. */
export interface Seat { src: 'k0' | 'k1' | `p${number}`; char: number; /** When they joined. */ since: number; gone: number }
export class Seats {
  all: (Seat | null)[] = Array(SEATS).fill(null);
  find(src: string) { return this.all.findIndex(s => s?.src === src); }
  get count() { return this.all.filter(Boolean).length; }
  /** Gives the first free place, with the figure from last time if nobody has it. Returns -1 when all are taken. */
  join(src: Seat['src']): number { let i = this.find(src); if (i >= 0) return i; i = this.all.findIndex(s => !s); if (i < 0) return -1; let char = save.chars[i]; while (this.all.some(s => s?.char === char)) char = (char + 1) % 6; this.all[i] = { src, char, since: performance.now(), gone: 0 }; return i; }
  /** The primary player's seat. */
  get lead() { return primary(this.all); }
  leave(i: number) { this.all[i] = null; }
  /** The next figure that nobody else has. */
  turn(i: number, by: number) { const s = this.all[i]; if (!s) return; do s.char = (s.char + by + 6) % 6; while (this.all.some((o, k) => o && k !== i && o.char === s.char)); save.chars[i] = s.char; }
}
