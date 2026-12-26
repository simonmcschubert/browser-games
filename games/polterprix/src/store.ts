import { MAX_PLAYERS } from './sim/data.ts';

export type Act = 'left' | 'right' | 'gas' | 'down' | 'cast';
export const ACTS: Act[] = ['gas', 'down', 'left', 'right', 'cast'];
export type Keys = Record<Act, string>;
/** The keyboard has room for two players. */
export const DEFAULT_KEYS: [Keys, Keys] = [
  { gas: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', cast: 'Space' },
  { gas: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', cast: 'Slash' },
];
export interface Settings { master: number; music: number; sfx: number; /** How two views share the screen. More are always two by two. */ split: 'side' | 'stack'; quality: 'auto' | 'low' | 'medium' | 'high'; motion: 'full' | 'calm'; /** One entry for each player, like `assist` and `pick`. */ auto: boolean[]; assist: boolean[]; keys: [Keys, Keys]; fps: boolean; /** What the players hold: one keyboard for two, or a phone each. */ controls: 'keys' | 'phones' }
export interface Best { time: number; lap: number; ghost?: number; ride?: number; run?: number[] }
export interface Save { v: 1; settings: Settings; best: Record<string, Best>; cups: Record<string, number>; pick: [number, number][]; seen: boolean; feats: string[]; stats: { races: number; wins: [number, number] } }
const KEY = 'polterprix.save.v1';
const fresh = (): Save => ({ v: 1, settings: { master: 0.8, music: 0.65, sfx: 0.9, split: 'side', quality: 'auto', motion: 'full', auto: Array(MAX_PLAYERS).fill(true), assist: Array(MAX_PLAYERS).fill(true), keys: structuredClone(DEFAULT_KEYS), fps: false, controls: 'keys' }, best: {}, cups: {}, pick: [[0, 0], [3, 1], [5, 3], [6, 6]], seen: false, feats: [], stats: { races: 0, wins: [0, 0] } });
/** Reads the save. Damaged or partial data falls back to defaults field by field. */
export function parse(raw: string | null): Save {
  const d = fresh(); if (!raw) return d;
  try {
    const s = JSON.parse(raw); if (!s || typeof s !== 'object') return d; const t = s.settings ?? {};
    for (const k of Object.keys(d.settings) as (keyof Settings)[]) if (typeof t[k] === typeof d.settings[k] && Array.isArray(t[k]) === Array.isArray(d.settings[k])) (d.settings as any)[k] = t[k];
    // Older saves call the down key "brake", and had a key to hop. That one casts now.
    d.settings.keys = [0, 1].map(p => { const k = t.keys?.[p] ?? {}; return Object.fromEntries(ACTS.map(a => { const c = (a === 'cast' ? k.drift : undefined) ?? k[a] ?? (a === 'down' ? k.brake : undefined); return [a, typeof c === 'string' ? c : DEFAULT_KEYS[p][a]]; })); }) as [Keys, Keys];
    // Older saves know two players.
    for (const k of ['auto', 'assist'] as const) d.settings[k] = Array.from({ length: MAX_PLAYERS }, (_, p) => t[k]?.[p] !== false);
    if (d.settings.controls !== 'phones') d.settings.controls = 'keys';
    for (const k of ['master', 'music', 'sfx'] as const) d.settings[k] = Math.min(1, Math.max(0, d.settings[k]));
    const ok = (i: unknown, n: number) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n; if (Array.isArray(s.pick)) s.pick.slice(0, MAX_PLAYERS).forEach((q: any, i: number) => { if (Array.isArray(q) && ok(q[0], 8) && ok(q[1], 8)) d.pick[i] = [q[0], q[1]]; });
    if (s.best && typeof s.best === 'object') for (const [k, b] of Object.entries(s.best as Record<string, any>)) if (b && Number.isFinite(b.time) && b.time > 0 && Number.isFinite(b.lap)) d.best[k] = b;
    if (s.cups && typeof s.cups === 'object') for (const [k, b] of Object.entries(s.cups)) if (ok(b, 9)) d.cups[k] = b as number;
    if (Array.isArray(s.feats)) d.feats = s.feats.filter((f: unknown) => typeof f === 'string'); if (s.stats && Number.isFinite(s.stats.races)) d.stats = { races: s.stats.races, wins: [+s.stats.wins?.[0] || 0, +s.stats.wins?.[1] || 0] }; d.seen = !!s.seen;
  } catch { return fresh(); }
  return d;
}
export let save: Save = fresh();
export function load() { try { save = parse(localStorage.getItem(KEY)); } catch { /* storage blocked: play without saving */ } return save; }
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked */ } }
