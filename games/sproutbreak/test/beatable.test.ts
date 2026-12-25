import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OTHERS } from '../../../shared/difficulty.ts';
import { Bot } from '../src/sim/bot.ts';
import { Kitchen } from '../src/sim/kitchen.ts';
import { LEVELS } from '../src/sim/levels.ts';
// Computer cooks play whole rounds. Two or more must reach three stars, one alone two.
for (const l of LEVELS) test(`${l.id} can be won by one to four cooks`, () => {
  for (const n of [1, 2, 3, 4]) { const goal = n > 1 ? 3 : 2, stars: number[] = []; for (let seed = 1; seed <= 4 && !(stars.at(-1)! >= goal); seed++) { const k = new Kitchen(l, n, seed), b = k.cooks.map((_, i) => new Bot(k, i)); for (const q of b) q.mates = b; while (!k.over && k.stars < goal) { k.step(b.map(b => b.think())); k.events.length = 0; } stars.push(k.stars); } assert.ok(stars.at(-1)! >= goal, `${n} cooks: ${stars}`); }
});
// One test for each difficulty, so they can run one by one: --test-name-pattern="^veryHard:"
for (const d of OTHERS) test(`${d}: every kitchen can be won`, () => {
  for (const l of LEVELS) for (const n of [1, 4]) { const goal = n > 1 ? 3 : 1; let best = 0; for (let seed = 1; seed <= 6 && best < goal; seed++) { const k = new Kitchen(l, n, seed, d), b = k.cooks.map((_, i) => new Bot(k, i)); for (const q of b) q.mates = b; while (!k.over && k.stars < goal) { k.step(b.map(b => b.think())); k.events.length = 0; } best = Math.max(best, k.stars); } assert.ok(best >= goal, `${l.id}, ${n} cooks: ${best}`); }
});
