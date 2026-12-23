import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CANDLE_GOAL, noInput, Race, type Mode } from '../src/sim/race.ts';
import { drive } from '../src/sim/ai.ts';
import { parse } from '../src/store.ts';
import { getTrack } from '../src/sim/tracks.ts';
const race = (mode: Mode, humans: number, all: number) => new Race({ track: getTrack('manor'), laps: 3, cls: 0, mode, entries: Array.from({ length: all }, (_, i) => ({ human: i < humans ? i : -1, ghost: i, ride: i })), seed: 5, hexes: false });
test('has no runes in a time trial', () => {
  const r = race('trial', 1, 1); let picked = 0; for (let i = 0; i < 60 * 60; i++) { r.step([drive(r, r.racers[0])]); picked += r.events.filter(e => e.t === 'rune' || e.t === 'cast').length; r.events.length = 0; }
  assert.ok(r.racers[0].dist > 600); assert.equal(picked, 0);
});
test('keeps the Candle Keeper result after the win', () => {
  const r = race('candle', 2, 2); r.time = 1; const [a, b] = r.racers; a.souls = CANDLE_GOAL - 0.02; b.souls = CANDLE_GOAL - 0.5; r.candle = { holder: 0, s: 0, x: 0, free: false }; a.stealCd = 9;
  for (let i = 0; i < 3; i++) r.step([noInput(), noInput()]); assert.equal(r.over, true); r.candle!.holder = 1; for (let i = 0; i < 120; i++) r.step([noInput(), noInput()]); assert.equal(r.results()[0].racer, a); assert.ok(b.souls < CANDLE_GOAL);
});
test('lets nobody attack after the finish', () => { const r = race('race', 1, 3); r.time = 1; const a = r.racers[0]; a.runes = [1, 2]; a.done = true; r.cast(a); assert.equal(r.events.some(e => e.t === 'cast'), false); });
test('spins out only for a real false start', () => { const r = race('race', 1, 1); while (r.time < 0.2) r.step([noInput()]); assert.equal(r.racers[0].spinT, 0); });
test('does not start a drift from a key that is simply held down', () => { const r = race('race', 1, 1), me = r.racers[0], go = (steer: number, drift: boolean) => r.step([{ ...noInput(), gas: true, steer, drift }]); r.time = 0.01; for (let i = 0; i < 120; i++) go(0, false); for (let i = 0; i < 90; i++) go(0, true); go(1, true); assert.equal(me.driftDir, 0); });
test('starts a drift from a hop while steering', () => { const r = race('race', 1, 1), me = r.racers[0]; r.time = 0.01; for (let i = 0; i < 120; i++) r.step([{ ...noInput(), gas: true }]); for (let i = 0; i < 45; i++) r.step([{ ...noInput(), gas: true, steer: 1, drift: true }]); assert.equal(me.driftDir, 1); });
test('keeps the own down key of an older save', () => { const s = parse(JSON.stringify({ v: 1, settings: { keys: [{ brake: 'KeyX', left: 5 }, {}] } })); assert.equal(s.settings.keys[0].down, 'KeyX'); assert.equal(s.settings.keys[0].left, 'KeyA'); assert.equal(s.settings.keys[1].down, 'ArrowDown'); assert.equal('brake' in s.settings.keys[0], false); });
