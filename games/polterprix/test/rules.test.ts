import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noInput, Race, type Mode } from '../src/sim/race.ts';
import { drive } from '../src/sim/ai.ts';
import { parse } from '../src/store.ts';
import { getTrack } from '../src/sim/tracks.ts';
const race = (mode: Mode, humans: number, all: number) => new Race({ track: getTrack('manor'), laps: 3, cls: 0, mode, entries: Array.from({ length: all }, (_, i) => ({ human: i < humans ? i : -1, ghost: i, ride: i })), seed: 5, hexes: false });
test('has no runes in a time trial', () => {
  const r = race('trial', 1, 1); let picked = 0; for (let i = 0; i < 60 * 60; i++) { r.step([drive(r, r.racers[0])]); picked += r.events.filter(e => e.t === 'rune' || e.t === 'cast').length; r.events.length = 0; }
  assert.ok(r.racers[0].dist > 600); assert.equal(picked, 0);
});
test('lets nobody attack after the finish', () => { const r = race('race', 1, 3); r.time = 1; const a = r.racers[0]; a.runes = [1, 2]; a.done = true; r.cast(a); assert.equal(r.events.some(e => e.t === 'cast'), false); });
test('spins out only for a real false start', () => { const r = race('race', 1, 1); while (r.time < 0.2) r.step([noInput()]); assert.equal(r.racers[0].spinT, 0); });
// Drives one racer. `steer` gets the racer and how much steering the bend needs, from -1 to 1.
const ride = (secs: number, steer: (me: ReturnType<typeof race>['racers'][0], bend: number) => number) => { const r = race('race', 1, 1), me = r.racers[0], seen: string[] = []; r.time = 0.01; for (let i = 0; i < 60 * secs; i++) { const bend = r.track.kAt(me.dist) * me.v / 1.3; r.step([{ ...noInput(), gas: true, steer: steer(me, bend) }]); seen.push(...r.events.map(e => e.t + (e.d ?? ''))); r.events.length = 0; } return { r, me, seen }; };
test('hard steering through a bend drifts and straightening out boosts, on a straight it does not', () => {
  const hard = ride(40, (me, bend) => (Math.abs(bend) > 0.3 && me.a * Math.sign(bend) < 0.3 ? Math.sign(bend) : 0)); assert.ok(hard.seen.includes('drift')); assert.ok(hard.seen.some(e => /^boostdrift/.test(e)));
  const soft = ride(40, (_, bend) => Math.max(-0.5, Math.min(0.5, bend))); assert.equal(soft.seen.includes('drift'), false);
  const r = race('race', 1, 1), me = r.racers[0]; r.time = 0.01; me.dist = 1; let on = 0; for (let i = 0; i < 240; i++) { const straight = Math.abs(r.track.kAt(me.dist)) < 1e-3; r.step([{ ...noInput(), gas: true, steer: straight ? (i % 40 < 20 ? 1 : -1) : 0 }]); if (straight && me.driftDir) on++; } assert.equal(on, 0);
});
test('a finger lifted for a moment keeps the drift', () => { const r = race('race', 1, 1), me = r.racers[0]; r.time = 0.01; const go = (steer: number) => r.step([{ ...noInput(), gas: true, steer }]); while (!me.driftDir) go(Math.sign(r.track.kAt(me.dist))); const d = me.driftDir; for (let i = 0; i < 12; i++) go(0); assert.equal(me.driftDir, d); for (let i = 0; i < 12; i++) go(0); assert.equal(me.driftDir, 0); });
test('nobody leaves the ground without a ramp, and every ramp gives a boost', () => { const r = race('race', 1, 1), me = r.racers[0]; r.time = 0.01; let tricks = 0, boosts = 0; for (let i = 0; i < 60 * 60; i++) { const f = me.fromRamp, h = me.h; r.step([{ ...drive(r, me), cast: i % 50 < 5 }]); if (!me.grounded && !me.fallT && h < 0.1) assert.ok(me.fromRamp || f, `in the air at ${me.dist}`); for (const e of r.events) { if (e.t === 'trick') tricks++; if (e.t === 'boost' && e.d === 'trick') boosts++; } r.events.length = 0; } assert.ok(tricks > 2); assert.ok(boosts >= tricks - 1); });
test('a tidal wave warns, and leaves one side of the road free', () => {
  for (const side of [-1, 1]) for (const at of [-1, 1]) { const r = race('race', 1, 2), [me, foe] = r.racers; r.time = 5; me.dist = 60; foe.dist = 30; foe.runes = [1, 1]; r.cast(foe); r.waves[0].side = side; const seen: string[] = []; for (let i = 0; i < 90; i++) { me.x = at * 5; me.v = 25; me.a = 0; r.step([noInput()]); seen.push(...r.events.filter(e => e.r === me.i).map(e => e.t)); r.events.length = 0; } assert.ok(seen.includes('wave')); assert.equal(seen.includes('dodge'), side === at); assert.equal(seen.includes('hit'), side !== at); }
});
test('keeps the own down key of an older save', () => { const s = parse(JSON.stringify({ v: 1, settings: { keys: [{ brake: 'KeyX', left: 5 }, {}] } })); assert.equal(s.settings.keys[0].down, 'KeyX'); assert.equal(s.settings.keys[0].left, 'KeyA'); assert.equal(s.settings.keys[1].down, 'ArrowDown'); assert.equal('brake' in s.settings.keys[0], false); });
test('the hop key of an older save casts now', () => { const s = parse(JSON.stringify({ v: 1, settings: { keys: [{ drift: 'KeyQ', cast: 'KeyE' }, {}] } })); assert.equal(s.settings.keys[0].cast, 'KeyQ'); assert.equal(s.settings.keys[1].cast, 'Slash'); assert.equal('drift' in s.settings.keys[0], false); });
