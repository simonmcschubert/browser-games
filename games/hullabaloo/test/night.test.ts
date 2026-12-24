import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain } from '../src/sim/brain.ts';
import { Dream } from '../src/sim/dream.ts';

/** Computer players dream the whole night. `slack` as in Brain, null: nobody touches anything. */
function night(n: number, seed: number, helper: boolean, slack: number | null) { const d = new Dream(n, seed, helper), b = d.crew.map((_, i) => new Brain(d, i, slack ?? 0)); let t = 0; while (!d.over && t++ < 60 * 1100) { d.step(slack === null ? [] : b.map(q => q.think(b))); d.events.length = 0; } assert.ok(d.over, `${n} players, seed ${seed}: morning never comes`); return d; }
for (const n of [1, 2, 3, 4]) test(`${n} attentive players sleep well`, () => { const all = [1, 2, 3, 4].map(s => night(n, s, n < 3, 0.35)); assert.ok(all.some(d => d.stars === 3), 'three stars are possible'); for (const d of all) assert.ok(d.time > 180 && d.time < 420, `${Math.round(d.time)} seconds`); });
test('morning comes even if nobody does anything', () => { for (const n of [1, 4]) assert.equal(night(n, 1, false, null).stars, 1); });
test('the same seed gives the same night', () => { const [a, b] = [night(2, 9, true, 0.5), night(2, 9, true, 0.5)]; assert.deepEqual([a.score, a.sleep, a.time], [b.score, b.sleep, b.time]); });
