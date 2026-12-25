/** How hard a game is. Medium is the game as it was before there was a choice. */
export type Difficulty = 'veryEasy' | 'easy' | 'medium' | 'hard' | 'veryHard';
export const DIFFICULTIES: Difficulty[] = ['veryEasy', 'easy', 'medium', 'hard', 'veryHard'];
export const LABELS: Record<Difficulty, string> = { veryEasy: 'Very easy', easy: 'Easy', medium: 'Medium', hard: 'Hard', veryHard: 'Very hard' };
export const label = (d: Difficulty) => `Difficulty: ${LABELS[d].toLowerCase()}`;
/** Reads a saved difficulty. */
export const parseDifficulty = (v: unknown): Difficulty => (DIFFICULTIES.includes(v as Difficulty) ? (v as Difficulty) : 'medium');
/** Difficulties whose scores have a place of their own. Those of medium stay where all scores used to be. */
export type Other = Exclude<Difficulty, 'medium'>;
export const OTHERS = DIFFICULTIES.filter((d): d is Other => d !== 'medium');
/** One value for each other difficulty. */
export const others = <X>(f: (d: Other) => X) => Object.fromEntries(OTHERS.map(d => [d, f(d)])) as Record<Other, X>;
/** The primary player: whoever joined first and is still there. -1: nobody. */
export function primary(seats: readonly ({ /** When they joined. */ since: number; gone: number } | null)[]): number {
  let best = -1; seats.forEach((s, i) => { if (s && !s.gone && (best < 0 || s.since < seats[best]!.since)) best = i; }); return best;
}
