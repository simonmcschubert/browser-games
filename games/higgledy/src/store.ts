import { MODES, type Mode, type Pace } from './sim/sim.ts';
export interface Settings { music: number; sfx: number; calm: boolean; pace: Pace; quality: 'auto' | 'low' | 'high' }
export interface Save { v: 1; /** Best stars for one to four players. Tower has none. */ stars: Record<Mode, number[]>; /** The highest tower of a single player, in units. */ height: number; settings: Settings }
const KEY = 'higgledy.save.v1';
const fresh = (): Save => ({ v: 1, stars: { tower: [0, 0, 0, 0], scale: [0, 0, 0, 0], planet: [0, 0, 0, 0], ceiling: [0, 0, 0, 0] }, height: 0, settings: { music: 0.6, sfx: 0.85, calm: false, pace: 'calm', quality: 'auto' } });
/** Reads the save. Damaged or partial data falls back field by field. */
export function parseSave(raw: string | null): Save {
  const d = fresh(); if (!raw) return d;
  try {
    const s = JSON.parse(raw); if (!s || typeof s !== 'object') return d; const t = s.settings ?? {}, unit = (v: unknown, o: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : o);
    d.settings = { music: unit(t.music, 0.6), sfx: unit(t.sfx, 0.85), calm: t.calm === true, pace: t.pace === 'brisk' ? 'brisk' : 'calm', quality: ['low', 'high'].includes(t.quality) ? t.quality : 'auto' }; if (Number.isFinite(s.height) && s.height > 0) d.height = s.height;
    for (const m of MODES) for (let i = 0; i < 4; i++) { const a = s.stars?.[m]?.[i]; if (Number.isInteger(a) && a > 0 && a <= 3) d.stars[m][i] = a; }
  } catch { return fresh(); }
  return d;
}
export let save: Save = fresh();
export function load() { try { save = parseSave(localStorage.getItem(KEY)); } catch { /* storage blocked: play without saving */ } return save; }
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked */ } }
