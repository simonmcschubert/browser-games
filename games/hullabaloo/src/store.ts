import { others, OTHERS, parseDifficulty, type Difficulty, type Other } from '../../../shared/difficulty.ts';
export interface Settings { music: number; sfx: number; calm: boolean; quality: 'auto' | 'low' | 'high' }
/** Best stars and points for one to four players. */
export interface Scores { stars: number[]; best: number[] }
/** The scores right in the save are those of medium. */
export interface Save extends Scores { v: 1; difficulty: Difficulty; other: Record<Other, Scores>; /** Zed also helps two players. */ zed2: boolean; settings: Settings }
const KEY = 'hullabaloo.save.v1';
const none = (): Scores => ({ stars: [0, 0, 0, 0], best: [0, 0, 0, 0] });
const fresh = (): Save => ({ v: 1, ...none(), difficulty: 'medium', other: others(none), zed2: false, settings: { music: 0.6, sfx: 0.85, calm: false, quality: 'auto' } });
function read(s: any, d: Scores) { if (!s || typeof s !== 'object') return; for (let i = 0; i < 4; i++) { const a = s.stars?.[i], b = s.best?.[i]; if (Number.isInteger(a) && a > 0 && a <= 3) d.stars[i] = a; if (Number.isFinite(b) && b > 0) d.best[i] = b; } }
/** Reads the save. Damaged or partial data falls back field by field. */
export function parseSave(raw: string | null): Save {
  const d = fresh(); if (!raw) return d;
  try {
    const s = JSON.parse(raw); if (!s || typeof s !== 'object') return d; const t = s.settings ?? {}, unit = (v: unknown, o: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : o);
    d.settings = { music: unit(t.music, 0.6), sfx: unit(t.sfx, 0.85), calm: t.calm === true, quality: ['low', 'high'].includes(t.quality) ? t.quality : 'auto' }; d.zed2 = s.zed2 === true; d.difficulty = parseDifficulty(s.difficulty); read(s, d); for (const o of OTHERS) read(s.other?.[o], d.other[o]);
  } catch { return fresh(); }
  return d;
}
export let save: Save = fresh();
/** The scores of a difficulty, normally the chosen one. */
export const scores = (d = save.difficulty, s = save): Scores => (d === 'medium' ? s : s.other[d]);
export function load() { try { save = parseSave(localStorage.getItem(KEY)); } catch { /* storage blocked: play without saving */ } return save; }
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked */ } }
