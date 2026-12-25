import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/sim/bot.ts';
import { MODES, Sim, T, type Mode } from '../src/sim/sim.ts';

/** Computer players play a whole game. */
function game(mode: Mode, n: number, seed: number) { const s = new Sim(mode, n, seed), b = s.players.map((_, i) => new Bot(s, i, seed)); while (!s.over && s.time < 420) { s.step(b.map(q => q.think())); s.events.length = 0; } assert.ok(s.over, `${mode}, ${n} players, seed ${seed}: never ends`); return s; }
for (const mode of MODES) test(`${mode}: every game ends, and careful players can win`, () => {
  for (const n of [1, 2, 4]) { const all = [1, 2, 3, 4, 5].map(seed => game(mode, n, seed)); if (mode === 'tower' && n === 1) { assert.ok(all.some(s => s.progress > 6), 'a solo tower gets high'); for (const s of all) assert.equal(s.chances, 0); } else assert.ok(all.some(s => s.won), `${mode} with ${n} players is too hard`); for (const s of all) if (mode === 'planet') assert.equal(s.stars.filter(Boolean).length, s.progress); }
});
test('upside down, every grip is known to the physics and none is let go twice', () => {
  for (let seed = 1; seed < 7; seed++) { const s = new Sim('ceiling', 4, seed), b = s.players.map((_, i) => new Bot(s, i, seed)), { world } = s.sites[0]; while (!s.over) { s.step(b.map(q => q.think())); s.events.length = 0; assert.equal(world.getJointCount(), s.sites[0].beasts.reduce((n, q) => n + q.grips.length, 0)); } }
});
test('the same seed gives the same game', () => { for (const mode of MODES) { const [a, b] = [game(mode, 2, 3), game(mode, 2, 3)]; assert.deepEqual([a.time, a.progress, a.winner], [b.time, b.progress, b.winner]); } });
test('nobody has to do anything in a hurry', () => { for (const mode of MODES) { const s = new Sim(mode, 1, 4); while (!s.players[0].held) s.step([]); const t = s.time; while (s.players[0].held) s.step([]); assert.ok(s.time - t > 2.5, `${mode}: ${(s.time - t).toFixed(1)} seconds`); assert.ok(T.sink.calm < T.sink.brisk); } });
