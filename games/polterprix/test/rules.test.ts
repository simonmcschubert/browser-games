import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noInput, Race, type Mode } from '../src/sim/race.ts';
import { drive } from '../src/sim/ai.ts';
import { colorOf, dress, GHOSTS, PLAYER_COLORS, SPELL_IDS } from '../src/sim/data.ts';
import { FEATS } from '../src/feats.ts';
import { parse } from '../src/store.ts';
import { getTrack } from '../src/sim/tracks.ts';
const race = (mode: Mode, humans: number, all: number) => new Race({ track: getTrack('manor'), laps: 3, cls: 0, mode, entries: Array.from({ length: all }, (_, i) => ({ human: i < humans ? i : -1, ghost: i, ride: i })), seed: 5, hexes: false });
test('has no surprise boxes in a time trial', () => {
  const r = race('trial', 1, 1); let picked = 0; for (let i = 0; i < 60 * 60; i++) { r.step([drive(r, r.racers[0])]); picked += r.events.filter(e => e.t === 'box' || e.t === 'cast').length; r.events.length = 0; }
  assert.ok(r.racers[0].dist > 600); assert.equal(picked, 0);
});
test('lets nobody attack after the finish', () => { const r = race('race', 1, 3); r.time = 1; const a = r.racers[0]; a.spell = 'comet'; a.done = true; r.cast(a); assert.equal(r.events.some(e => e.t === 'cast'), false); });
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
/** Lines everybody up so that racer 0 leads, and moves `i` onto the first surprise box. */
const atBox = (r: ReturnType<typeof race>, i = 0) => { const q = r.track.f.boxes[0], me = r.racers[i]; me.dist = q.s; me.x = q.x; me.v = 0; return me; };
test('a box gives one spell, and whoever holds one leaves the box to the others', () => {
  const r = race('race', 2, 2), [a, b] = r.racers; r.time = 5; b.dist = -50; atBox(r); r.step([noInput(), noInput()]); assert.ok(a.spell); assert.ok(r.boxCd[0] > 0); const had = a.spell;
  for (let i = 0; i < 300; i++) { atBox(r); r.step([noInput(), noInput()]); } assert.ok(r.boxCd[0] <= 0, 'the box is back and stays'); assert.equal(a.spell, had); assert.equal(r.events.filter(e => e.t === 'box').length, 1);
  a.dist = 400; atBox(r, 1); r.step([noInput(), noInput()]); assert.ok(b.spell, 'the other player gets it');
  a.spell = 'giant'; a.prevCast = false; r.step([{ ...noInput(), cast: true }, noInput()]); assert.ok(a.giantT > 0, 'one press casts it'); assert.equal(a.spell, null);
});
test('a hit does not take the spell away', () => { for (const k of ['spin', 'tumble', 'squash', 'duck'] as const) { const r = race('race', 1, 2), me = r.racers[0]; me.spell = 'comet'; assert.ok(r.hit(me, k, 1)); assert.equal(me.spell, 'comet'); } });
const draws = (humans: number, all: number, rank: number) => { const r = race('race', humans, all); r.racers.forEach((q, i) => { q.dist = 500 - i * 20; }); r.time = 5; r.step([noInput(), noInput()]); const me = r.order[rank], n = Object.fromEntries(SPELL_IDS.map(s => [s, 0])); for (let i = 0; i < 4000; i++) n[r.draw(me)] += 1 / 4000; return n; };
test('the surprise fits the place in the race', () => {
  for (const all of [2, 8]) { const first = draws(2, all, 0), last = draws(2, all, all - 1); assert.ok(first.tea > 0.5, `${all} racers: mostly tea in front`); assert.ok(last.tea < 0.2); for (const s of ['comet', 'giant', 'moths']) assert.ok(last[s] > first[s] * 1.8, `${all} racers: more ${s} at the back`); assert.equal(first.moths, 0, 'nobody to hunt'); for (const s of SPELL_IDS) assert.ok(last[s] > 0, s); }
  const mid = draws(1, 8, 3); assert.ok(mid.tea > draws(1, 8, 7).tea && mid.tea < draws(1, 8, 0).tea); assert.deepEqual(draws(2, 2, 1), draws(2, 2, 1), 'the same race draws the same');
});
test('no moths either when everybody ahead has finished', () => { const r = race('race', 1, 3); r.racers.forEach((q, i) => { q.dist = 500 - i * 20; q.done = i < 2; q.rank = i; }); for (let i = 0; i < 1000; i++) assert.notEqual(r.draw(r.racers[2]), 'moths'); });
test('Special Delivery brings the boxes back at once, and still one spell each', () => {
  const r = race('race', 1, 2), me = atBox(r); r.time = 5; r.boxCd.fill(3); r.startHex('boxes'); assert.ok(r.boxCd.every(t => t === 0)); let got = 0; for (let i = 0; i < 60 * 5; i++) { atBox(r); me.spell = null; r.step([noInput()]); if (me.spell) got++; } assert.ok(got >= 7, `${got} boxes in 5 s`);
  r.hex = null; r.boxCd.fill(0); got = 0; for (let i = 0; i < 60 * 5; i++) { atBox(r); me.spell = null; r.step([noInput()]); if (me.spell) got++; } assert.equal(got, 2);
});
test('an old save with an achievement that is gone keeps everything', () => { const feats = ['DODGE', 'HOT_POTATO', 'CLEAN'], s = parse(JSON.stringify({ v: 1, feats, cups: { cellar0: 1 }, best: { manor0: { time: 90, lap: 29 } }, stats: { races: 7, wins: [3, 4] } })); assert.deepEqual(s.feats, feats); assert.equal(s.cups.cellar0, 1); assert.equal(s.best.manor0.time, 90); assert.deepEqual(s.stats, { races: 7, wins: [3, 4] }); assert.equal(FEATS.some(f => f.id === 'HOT_POTATO'), false); assert.ok(FEATS.some(f => f.id === 'DODGE')); });
test('a save from before there were four players keeps its choices', () => { const s = parse(JSON.stringify({ v: 1, settings: { auto: [false, true], assist: [true, false] }, pick: [[2, 4], [5, 1]] })); assert.deepEqual(s.settings.auto, [false, true, true, true]); assert.deepEqual(s.settings.assist, [true, false, true, true]); assert.deepEqual(s.pick, [[2, 4], [5, 1], [5, 3], [6, 6]]); assert.equal(parse('{"settings":{"auto":"x"}}').settings.auto.length, 4); });
test('four players race to the end', () => { const r = race('race', 4, 8), all = () => r.racers.map(q => (q.isHuman ? drive(r, q) : noInput())); for (let i = 0; i < 60 * 300 && !r.over; i++) { r.step(all()); r.events.length = 0; } assert.ok(r.over); assert.equal(r.results().filter(q => q.racer.isHuman && !q.dnf).length, 4); });
test('keeps the own down key of an older save', () => { const s = parse(JSON.stringify({ v: 1, settings: { keys: [{ brake: 'KeyX', left: 5 }, {}] } })); assert.equal(s.settings.keys[0].down, 'KeyX'); assert.equal(s.settings.keys[0].left, 'KeyA'); assert.equal(s.settings.keys[1].down, 'ArrowDown'); assert.equal('brake' in s.settings.keys[0], false); });
test('the hop key of an older save casts now', () => { const s = parse(JSON.stringify({ v: 1, settings: { keys: [{ drift: 'KeyQ', cast: 'KeyE' }, {}] } })); assert.equal(s.settings.keys[0].cast, 'KeyQ'); assert.equal(s.settings.keys[1].cast, 'Slash'); assert.equal('drift' in s.settings.keys[0], false); });
test('players wear their own colours and no racer looks like another, whatever ghosts they pick', () => {
  const alike = ['mildew', 'ohm', 'pip', 'crumb'].map(id => GHOSTS.find(g => g.id === id)!.color); let seen = 0;
  const check = (me: number[]) => { const e = dress(GHOSTS.map((_, ghost) => ({ ghost, human: me.indexOf(ghost) }))), rivals = e.filter(q => q.human < 0).map(colorOf); seen++; assert.deepEqual(me.map(g => colorOf(e[g])), PLAYER_COLORS.slice(0, me.length)); assert.equal(new Set(rivals).size, 8 - me.length); for (const c of alike.slice(0, me.length)) assert.ok(!rivals.includes(c)); };
  const pick = (me: number[]) => { if (me.length > 1) check(me); if (me.length < 4) for (let g = 0; g < 8; g++) if (!me.includes(g)) pick([...me, g]); }; pick([]); assert.equal(seen, 56 + 336 + 1680);
  assert.equal(colorOf(dress([{ ghost: 1, human: 0 }, { ghost: 2, human: -1 }])[0]), GHOSTS[1].color);
});
