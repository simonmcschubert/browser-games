import { DIFFICULTIES, others, OTHERS, parseDifficulty, type Difficulty, type Other } from '../../../shared/difficulty.ts';
import { LEVELS } from './sim/levels.ts';
export interface Settings { music: number; sfx: number; quality: 'auto' | 'low' | 'high'; calm: boolean }
export interface Scores { stars: Record<string, number>; /** Best score per kitchen and number of cooks. */ best: Record<string, number[]> }
/** The scores right in the save are those of medium. */
export interface Save extends Scores { v: 1; difficulty: Difficulty; other: Record<Other, Scores>; chars: number[]; settings: Settings; ended: boolean; /** Has cooked the first dinner without a clock. */ learned: boolean }
// The keys keep the game's former name, otherwise players would lose their stars.
const KEY = 'silentbite.save.v1';
const none = (): Scores => ({ stars: {}, best: {} });
const fresh = (): Save => ({ v: 1, ...none(), difficulty: 'medium', other: others(none), chars: [0, 1, 2, 3], settings: { music: 0.6, sfx: 0.85, quality: 'auto', calm: false }, ended: false, learned: false });
function read(s: any, d: Scores) { if (!s || typeof s !== 'object') return; for (const { id } of LEVELS) { const n = s.stars?.[id]; if (Number.isInteger(n) && n > 0 && n <= 3) d.stars[id] = n; const b = s.best?.[id]; if (Array.isArray(b)) d.best[id] = [0, 1, 2, 3].map(i => (Number.isFinite(b[i]) && b[i] > 0 ? b[i] : 0)); } }
/** Reads the save. Damaged or partial data falls back field by field. */
export function parseSave(raw: string | null): Save {
  const d = fresh(); if (!raw) return d;
  try {
    const s = JSON.parse(raw); if (!s || typeof s !== 'object') return d; const t = s.settings ?? {}, unit = (v: unknown, o: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : o);
    d.settings = { music: unit(t.music, d.settings.music), sfx: unit(t.sfx, d.settings.sfx), quality: ['auto', 'low', 'high'].includes(t.quality) ? t.quality : 'auto', calm: t.calm === true }; d.ended = s.ended === true; d.learned = s.learned === true;
    d.difficulty = parseDifficulty(s.difficulty); read(s, d); for (const o of OTHERS) read(s.other?.[o], d.other[o]);
    if (Array.isArray(s.chars)) d.chars = d.chars.map((c, i) => (Number.isInteger(s.chars[i]) && s.chars[i] >= 0 && s.chars[i] < 6 ? s.chars[i] : c));
  } catch { return fresh(); }
  return d;
}
export let save: Save = fresh();
export function load() { try { save = parseSave(localStorage.getItem(KEY)); } catch { /* storage blocked: play without saving */ } return save; }
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked */ } }
/** The scores of a difficulty, normally the chosen one. */
export const scores = (d = save.difficulty, s = save): Scores => (d === 'medium' ? s : s.other[d]);
/** A kitchen opens as soon as the one before has a star, on any difficulty. */
export const unlocked = (i: number, s: Save = save) => i === 0 || DIFFICULTIES.some(d => (scores(d, s).stars[LEVELS[i - 1].id] ?? 0) > 0);
