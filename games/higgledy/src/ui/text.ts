import type { Mode, Sim } from '../sim/sim.ts';
import { metres } from '../render/stage.ts';
export const NAMES: Record<Mode, string> = { tower: 'Tower', scale: 'Big scale', planet: 'Tiny planet', ceiling: 'Upside down' };
export const mode = (name: string): Mode | undefined => (Object.keys(NAMES) as Mode[]).find(m => NAMES[m] === name);
export const SHORT: Record<Mode, string> = { tower: 'Everyone for themselves', scale: 'All together', planet: 'All together', ceiling: 'All together' };
/** One sentence that explains the whole game. */
export function goal(m: Mode, n: number, want: number, chances: number): string {
  if (m === 'tower') return n === 1 ? `Build the highest tower you can. The ${['first', 'second', 'third', 'fourth', 'fifth'][chances - 1]} animal that falls ends the game.` : 'Build a tower up to the finish. Stay there for three seconds to win.';
  return { scale: `Get ${want} animals onto the plank together. Keep it level.`, planet: 'Pile animals around the planet until they have touched all twelve stars.', ceiling: 'Hang animals from the sloth until they reach the line.' }[m];
}
export function count(s: Sim): string { return s.mode === 'scale' ? `${Math.min(s.progress, s.goal)} of ${s.goal} animals` : s.mode === 'planet' ? `${s.progress} of ${s.goal} stars` : s.mode === 'ceiling' ? `${metres(Math.min(s.progress, s.goal))} of ${metres(s.goal)}` : metres(s.sites[0].top); }
