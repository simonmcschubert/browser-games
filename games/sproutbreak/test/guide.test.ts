import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/sim/bot.ts';
import { DISHES } from '../src/sim/data.ts';
import { advise, there, words } from '../src/sim/guide.ts';
import { Kitchen, REST, Rng, type Item } from '../src/sim/kitchen.ts';
import { LEVELS } from '../src/sim/levels.ts';

const crew = (k: Kitchen) => { const b = k.cooks.map((_, i) => new Bot(k, i)); for (const q of b) q.mates = b; return b; };
test('the first dinner: everybody cooks a carrot, then potatoes, without clock, trouble or fire', () => {
  // The second time everybody presses wrong buttons now and then.
  for (const n of [1, 2, 3, 4]) for (const wrong of [0, 0.01]) {
    const k = new Kitchen(LEVELS[0], n, 3), b = crew(k), r = new Rng(n), heard: string[] = []; k.learn(); assert.deepEqual(k.orders.map(o => o.dish.id), Array(n).fill('confetti'));
    for (let i = 0; i < 60 * 180 && !k.over; i++) { k.step(b.map(q => { const w = q.think(); if (r.next() < wrong) w[r.next() < 0.5 ? 'a' : 'b'] = true; return w; })); heard.push(...k.events.map(e => e.k)); k.events = []; }
    assert.equal(k.served, n + Math.min(n, 2)); assert.equal(heard.filter(e => e === 'learned').length, 1); assert.equal(k.left, LEVELS[0].time); for (const e of ['escape', 'burst', 'fire', 'miss', 'end']) assert.ok(!heard.includes(e), e);
  }
});
test('nobody gets stuck in the first dinner by waiting', () => { const k = new Kitchen(LEVELS[0], 1, 3), c = k.cooks[0]; k.learn(['confetti']); k.step([]); const potato = (k as any).make('food', 'potato') as Item; (k as any).toHand(c, potato); for (let i = 0; i < 60 * 40; i++) k.step([]); assert.equal(c.hold, potato); assert.equal(k.orders.length, 1); });
test('the help leads back on track after wrong buttons, in every kitchen and always in words', () => {
  for (const l of LEVELS) { const k = new Kitchen(l, 1, 7), [b] = crew(k), r = new Rng(5), said = new Set<string>(); while (!k.over) { const q = b.think(); if (r.next() < 0.012) q[r.next() < 0.5 ? 'a' : 'b'] = true; if (b.step) { const w = words(b.step, k.cooks[0].hold); for (const t of [w.verb, w.go, w.act]) said.add(t); } k.step([q]); k.events.length = 0; } assert.ok(k.stars >= 1, `${l.id}: ${k.score}`); for (const t of said) assert.ok(t && !/undefined|null/.test(t), t); }
});
test('parts of one order on two plates come together', () => {
  const k = new Kitchen({ ...LEVELS.find(l => l.id === 'goose')!, trouble: [] }, 2, 5), b = crew(k); k.orders = [{ id: 900, dish: DISHES.thief, guest: 0, left: 90, total: 90 }]; (k as any).nextOrder = 99;
  (['goose', 'cabbage'] as const).forEach((f, i) => { const q = (k as any).make('food', f) as Item; q.stage = 'done'; (k as any).toHand(k.cooks[i], q); }); for (let i = 0; i < 60 * 30 && !k.served; i++) k.step(b.map(q => q.think())); assert.equal(k.served, 1);
});
test('the help says whack only where the spoon reaches', () => {
  const k = new Kitchen({ ...LEVELS[1], trouble: [] }, 1, 5), c = k.cooks[0], i = (k as any).make('food', 'sprout') as Item; Object.assign(c, { x: 4, z: 6, fx: 0, fz: 1 }); (k as any).toFloor(i, 4, 5); const s = advise(k, c); assert.equal(s.do, 'whack'); assert.equal(there(c, s), false); c.fz = -1; assert.equal(there(c, s), true);
});
test('chopped food goes straight onto a plate from the pile', () => {
  const k = new Kitchen({ ...LEVELS[0], trouble: [] }, 1, 5), c = k.cooks[0], s = k.spots.find(s => s.type === 'plates')!, i = (k as any).make('food', 'carrot') as Item; k.learn(['confetti']); i.stage = 'cut'; (k as any).toHand(c, i); Object.assign(c, { x: s.x - 0.95, z: s.z, fx: 1, fz: 0 }); k.step([]);
  const step = advise(k, c); assert.equal(step.do, 'plate'); assert.equal(step.spot?.type, 'plates'); assert.ok(there(c, step)); assert.equal(k.hint(c).a, 'Onto a plate'); k.step([{ ...REST, a: true }]); assert.equal(c.hold?.kind, 'plate'); assert.deepEqual(c.hold?.parts, ['carrot']); assert.equal(advise(k, c).do, 'serve');
  c.hold!.kind = 'food'; Object.assign(c.hold!, { stage: 'raw', food: 'potato', parts: [] }); k.step([]); assert.equal(k.dishUp(s, c.hold!), false, 'raw food does not');
});
