import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIFFICULTIES, OTHERS, type Difficulty } from '../../../shared/difficulty.ts';
import { Bot } from '../src/sim/bot.ts';
import { MODES, RULES, Sim, type Mode } from '../src/sim/sim.ts';

/** Computer players play a whole game. */
function game(mode: Mode, n: number, seed: number, difficulty: Difficulty = 'medium') { const s = new Sim(mode, n, seed, difficulty), b = s.players.map((_, i) => new Bot(s, i, seed)); while (!s.over && s.time < 420) { s.step(b.map(q => q.think())); s.events.length = 0; } assert.ok(s.over, `${mode}, ${n} players, seed ${seed}: never ends`); return s; }
for (const mode of MODES) test(`${mode}: every game ends, and careful players can win`, () => {
  for (const n of [1, 2, 4]) { const all = [1, 2, 3, 4, 5].map(seed => game(mode, n, seed)); if (mode === 'tower' && n === 1) { assert.ok(all.some(s => s.progress > 6), 'a solo tower gets high'); for (const s of all) assert.equal(s.chances, 0); } else assert.ok(all.some(s => s.won), `${mode} with ${n} players is too hard`); for (const s of all) if (mode === 'planet') assert.equal(s.stars.filter(Boolean).length, s.progress); }
});
// One test for each difficulty, so they can run one by one: --test-name-pattern="^veryHard:"
for (const d of OTHERS) test(`${d}: every game ends, and careful players can win`, () => {
  for (const mode of MODES) for (const n of [1, 4]) { let won = false; for (let seed = 1; seed <= 30 && !won; seed++) { const s = game(mode, n, seed, d); won = s.solo ? s.progress > 4 : s.won; } assert.ok(won, `${mode} with ${n} players is too hard`); }
});
test('upside down, every grip is known to the physics and none is let go twice', () => {
  for (let seed = 1; seed < 7; seed++) { const s = new Sim('ceiling', 4, seed), b = s.players.map((_, i) => new Bot(s, i, seed)), { world } = s.sites[0]; while (!s.over) { s.step(b.map(q => q.think())); s.events.length = 0; assert.equal(world.getJointCount(), s.sites[0].beasts.reduce((n, q) => n + q.grips.length, 0)); } }
});
test('the same seed gives the same game', () => { for (const mode of MODES) { const [a, b] = [game(mode, 2, 3), game(mode, 2, 3)]; assert.deepEqual([a.time, a.progress, a.winner], [b.time, b.progress, b.winner]); } });
test('nobody has to do anything in a hurry', () => { for (const mode of MODES) { const s = new Sim(mode, 1, 4); while (!s.players[0].held) s.step([]); const t = s.time; while (s.players[0].held) s.step([]); assert.ok(s.time - t > 2.5, `${mode}: ${(s.time - t).toFixed(1)} seconds`); } });
test('each difficulty is harder than the one before', () => { const all = DIFFICULTIES.map(d => RULES[d]); all.slice(1).forEach((r, i) => { const q = all[i]; assert.ok(r.sink > q.sink && r.chances < q.chances && r.goal > q.goal && r.animals < q.animals && r.grip < q.grip); }); for (const d of DIFFICULTIES) for (const mode of MODES) for (const n of [1, 2, 3, 4]) { const s = new Sim(mode, n, 1, d); assert.ok(s.chances >= 1 && s.goal > 0); } });
