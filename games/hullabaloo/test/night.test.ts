import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OTHERS, type Difficulty } from '../../../shared/difficulty.ts';
import { Brain } from '../src/sim/brain.ts';
import { Dream } from '../src/sim/dream.ts';
import { DREAM } from '../src/sim/night.ts';

/** Computer players dream the whole night. `slack` as in Brain, null: nobody touches anything. */
function night(n: number, seed: number, helper: boolean, slack: number | null, difficulty: Difficulty = 'medium') { const d = new Dream(n, seed, helper, DREAM, difficulty), b = d.crew.map((_, i) => new Brain(d, i, slack ?? 0)); let t = 0; while (!d.over && t++ < 60 * 1100) { d.step(slack === null ? [] : b.map(q => q.think(b))); d.events.length = 0; } assert.ok(d.over, `${n} players, seed ${seed}: morning never comes`); return d; }
for (const n of [1, 2, 3, 4]) test(`${n} attentive players sleep well`, () => { const all = [1, 2, 3, 4].map(s => night(n, s, n < 3, 0.35)); assert.ok(all.some(d => d.stars === 3), 'three stars are possible'); for (const d of all) assert.ok(d.time > 180 && d.time < 420, `${Math.round(d.time)} seconds`); });
// One test for each difficulty, so they can run one by one: --test-name-pattern="^veryHard:"
for (const q of OTHERS) test(`${q}: morning comes, and three stars are possible`, () => { assert.equal(night(1, 1, false, null, q).stars, 1); for (const n of [1, 2, 3, 4]) { let best = 0; for (let seed = 1; seed <= 8 && best < 3; seed++) for (const slack of [0.35, 0.7]) best = Math.max(best, night(n, seed, n < 3, slack, q).stars); assert.equal(best, 3, `${n} players`); } });
test('morning comes even if nobody does anything', () => { for (const n of [1, 4]) assert.equal(night(n, 1, false, null).stars, 1); });
test('the same seed gives the same night', () => { const [a, b] = [night(2, 9, true, 0.5), night(2, 9, true, 0.5)]; assert.deepEqual([a.score, a.sleep, a.time], [b.score, b.sleep, b.time]); });
