import { STATIONS, type Station } from './data.ts';
import type { Crew, Dream } from './dream.ts';
import type { Mode } from '../pads.ts';

const PLACE: Record<Station, string> = { ears: 'the ears on the left', mouth: 'the mouth below', lids: 'the eyelid above', nose: 'the nose on the right' };
const NAME: Record<Station, string> = { ears: 'ears', mouth: 'mouth', lids: 'eyelid', nose: 'nose' };
const USE: Record<Station, string> = { ears: 'Steer the head. Catch sheep, dodge doors.', mouth: 'Turn the wheel to aim, hold Shout.', lids: 'Turn the eyelid towards the danger.', nose: 'Rub to tickle the nose until it is full.' };
export interface Tip { s: Mode; a: string; b: string; note: string; go: 'a' | 'b' | '' }
/** Where each player should go next: first what is broken, then what nobody runs. Two players never get the same place. */
export function errands(d: Dream): (Station | null)[] {
  const taken = new Set<Station>(d.crew.flatMap(c => (c.at ?? c.mending ? [(c.at ?? c.mending)!] : []))), out: (Station | null)[] = d.crew.map(() => null), calm = d.mood === 'calm' || d.mood === 'morning';
  for (const c of d.crew) { if (c.zed || c.at || c.mending) continue; const s = STATIONS.find(s => d.posts[s].broken && !taken.has(s)) ?? (calm ? null : STATIONS.find(s => !d.posts[s].broken && !taken.has(s))) ?? null; if (s) taken.add(s); out[c.i] = s; } return out;
}
/** What the phone of this player shows now. */
export function tell(d: Dream, c: Crew, goal: Station | null): Tip {
  if (c.at) { const s = c.at, full = d.charge >= 1; return { s, a: 'Get off', b: { ears: 'Flap', mouth: 'Shout', lids: 'Blink', nose: 'Sneeze' }[s], note: s === 'nose' && full ? 'Full! Sneeze when many are close.' : s === 'ears' && d.boss ? 'Flap forward, out of its shadow!' : s === 'lids' && d.time > 60 ? 'Blink throws things back.' : USE[s], go: s === 'nose' && full ? 'b' : '' }; }
  const here = d.spot(c); if (here) { const p = d.posts[here]; if (p.broken) return { s: 'run', a: 'Mend', b: '', note: `Hold to mend the ${NAME[here]}`, go: 'a' }; if (p.by < 0 || d.crew[p.by].zed) return { s: 'run', a: `Take the ${NAME[here]}`, b: '', note: USE[here], go: 'a' }; }
  return { s: 'run', a: '', b: '', note: goal ? `${d.posts[goal].broken ? 'Broken! Mend' : 'Run to'} ${PLACE[goal]}` : d.mood === 'calm' ? 'Breathe. Look at the moons.' : d.mood === 'morning' ? 'Good morning!' : 'Help wherever something breaks', go: '' };
}
