import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse, SONGS } from '../src/audio/songs.ts';
import { DIFFICULTIES } from '../../../shared/difficulty.ts';
import { Flick, Slot, Slots, Stick } from '../src/pads.ts';
import { DISHES, FOODS, ready, RULES, T, type Food } from '../src/sim/data.ts';
import { Kitchen, REST, type Input, type Item } from '../src/sim/kitchen.ts';
import { CRATES, goals, LEVELS } from '../src/sim/levels.ts';
import { parseSave, scores, unlocked } from '../src/store.ts';

const press = (o: Partial<Input>): Input => ({ ...REST, ...o });
/** A kitchen without surprises, with one cook in front of a chosen kind of station. */
function quiet(id = 'wake', n = 1) { const l = LEVELS.find(l => l.id === id)!; return new Kitchen({ ...l, trouble: [] }, n, 5); }
function face(k: Kitchen, type: string, food?: Food, i = 0) { const s = k.spots.find(s => s.type === type && (!food || s.food === food) && !s.item && k.open(s))!, c = k.cooks[i], [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => !k.solid(s.x + a, s.z + b))!; Object.assign(c, { x: s.x + dx * 0.95, z: s.z + dz * 0.95, vx: 0, vz: 0, fx: -dx, fz: -dz }); k.step([]); assert.equal(c.spot, s); return s; }
const run = (k: Kitchen, seconds: number, input: Input[] = []) => { for (let i = 0; i < seconds * 60; i++) k.step(input); };

test('every kitchen can cook its dishes and every place can be reached', () => {
  for (const l of LEVELS) {
    assert.equal(new Set(l.map.map(r => r.length)).size, 1, l.id); const k = new Kitchen(l, 4), types = new Set(k.spots.filter(s => k.open(s)).map(s => s.type)); for (const t of ['hatch', 'plates', 'bin', 'counter'] as const) assert.ok(types.has(t), `${l.id}: ${t}`);
    for (const f of new Set(l.dishes.flatMap(d => DISHES[d].parts))) { assert.ok(k.spots.some(s => s.food === f && k.open(s)), `${l.id}: crate ${f}`); if (FOODS[f].board) assert.ok(types.has('board')); if (FOODS[f].heat) assert.ok(types.has(FOODS[f].heat!), `${l.id}: ${FOODS[f].heat}`); }
    const c = k.cooks[0]; for (let z = 0; z < k.h; z++) for (let x = 0; x < k.w; x++) if (!k.solid(x, z)) assert.ok(k.next(c.x, c.z, (a, b) => a === x && b === z), `${l.id}: ${x},${z}`); for (const [a, b, c] of l.stars) assert.ok(a < b && b < c);
  }
  assert.ok(Object.keys(CRATES).length === Object.keys(FOODS).length);
});
test('a potato becomes a dish: crate, board, pot, plate, hatch', () => {
  const k = quiet(), c = k.cooks[0], a = [press({ a: true })], b = [press({ b: true })]; k.orders = [{ id: 1, dish: DISHES.bathers, guest: 0, left: 60, total: 60 }];
  face(k, 'crate', 'potato'); k.step(a); assert.equal(c.hold?.food, 'potato'); face(k, 'board'); k.step(a); assert.equal(c.hold, null); k.step(b); run(k, T.chop + 0.1);
  k.step(a); assert.equal((c.hold as Item | null)?.stage, 'cut'); const pot = face(k, 'pot'); k.step(a); assert.equal(c.hold, null); run(k, 2); k.step(a); assert.equal(c.hold, null, 'unfinished food stays in the pot'); run(k, FOODS.potato.cook - 1.8); assert.equal(pot.item?.stage, 'done');
  face(k, 'plates'); k.step(a); assert.equal((c.hold as Item | null)?.kind, 'plate'); Object.assign(c, { x: pot.x, z: pot.z + 0.95, fx: 0, fz: -1 }); k.step([]); k.step(a); assert.deepEqual((c.hold as Item | null)?.parts, ['potato']); face(k, 'hatch'); k.step(a); assert.equal(c.hold, null); assert.equal(k.served, 1); assert.ok(k.score > 0);
});
test('food left alone wakes up, flees and can be whacked and caught', () => {
  const k = quiet(), c = k.cooks[0]; face(k, 'crate', 'carrot'); k.step([press({ a: true })]); const i = c.hold!; run(k, FOODS.carrot.grip + 0.1); assert.equal(c.hold, null); assert.equal(i.at, 'floor'); run(k, 0.3);
  Object.assign(i, { mode: 'move', wait: 0.2 }); Object.assign(c, { x: i.x - 0.7, z: i.z, fx: 1, fz: 0, vx: 0, vz: 0 }); if (k.solid(Math.round(c.x), Math.round(c.z))) Object.assign(c, { x: i.x + 0.7, fx: -1 }); k.step([press({ b: true })]); assert.ok(i.stun > 0); run(k, 0.4); Object.assign(c, { x: i.x, z: i.z }); k.step([]); k.step([press({ a: true })]); assert.equal(c.hold, i);
});
test('forgotten stoves burn, and the spoon puts the fire out', () => {
  const k = quiet(), s = face(k, 'pot'); const i = (k as any).make('food', 'potato') as Item; i.stage = 'cut'; (k as any).toSpot(s, i); run(k, FOODS.potato.cook + T.burn + 0.2); assert.ok(s.fire > 0); assert.equal(i.stage, 'burnt'); k.step([press({ b: true })]); run(k, T.douse + 0.1); assert.equal(s.fire, 0); k.step([press({ a: true })]); assert.equal(k.cooks[0].hold, i);
});
test('sprouts bite, geese steal, gravy rises, houses lean, furniture swaps, the queen pecks', () => {
  const heard = new Set<string>(); for (const id of ['teeth', 'goose', 'gravy', 'sky', 'parlour', 'queen']) { const k = new Kitchen(LEVELS.find(l => l.id === id)!, 2, 3); for (let i = 0; i < 60 * 90; i++) { if (id === 'goose' && i % 600 === 0) { const s = k.spots.find(s => s.type === 'counter' && !s.item && k.open(s)); if (s) (k as any).toSpot(s, (k as any).make('plate')); } k.step([]); for (const e of k.events) heard.add(id + ':' + e.k); k.events = []; } const seen = new Set(k.spots.map(s => `${s.x},${s.z}`)); assert.equal(seen.size, k.spots.length); for (const s of k.spots) assert.equal(k.grid[s.z][s.x], s); }
  for (const e of ['teeth:bite', 'goose:goose', 'goose:steal', 'gravy:tide', 'sky:lean', 'parlour:hop', 'queen:peck', 'queen:flat']) assert.ok(heard.has(e), e);
});
test('nobody ever stands inside a counter', () => {
  for (const l of LEVELS) { const k = new Kitchen(l, 4, 9); for (let i = 0; i < 60 * 60; i++) { k.step(k.cooks.map((_, c) => { const a = Math.sin(i / 90 + c * 2) * 6; return press({ x: Math.cos(a), z: Math.sin(a), a: i % 47 === c, b: i % 31 === c }); })); for (const o of [...k.cooks, ...k.items.filter(i => i.at === 'floor' && i.mode !== 'under')]) assert.ok(!k.solid(Math.round(o.x), Math.round(o.z)), `${l.id} at ${i}`); } }
});
test('an unknown dish is refused, a missed order costs points', () => {
  const k = quiet(), c = k.cooks[0]; k.orders = [{ id: 1, dish: DISHES.garden, guest: 0, left: 1, total: 60 }]; k.score = 20; face(k, 'plates'); k.step([press({ a: true })]); c.hold!.parts = ['potato']; face(k, 'hatch'); k.step([press({ a: true })]); assert.ok(c.hold); assert.equal(k.served, 0); run(k, 1.1); assert.equal(k.missed, 1); assert.equal(k.score, 12);
  assert.ok(k.fits(c.hold!, { kind: 'food', food: 'carrot', stage: ready('carrot') } as Item)); assert.ok(!k.fits(c.hold!, { kind: 'food', food: 'carrot', stage: 'raw' } as Item));
});
test('phones: places, lost messages, late messages', () => {
  const s = new Slots(); assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map(id => s.place(id, 0)), [0, 1, 2, 3, -1]); assert.equal(s.place('b', 5), 1); s.lose(s.slots[2]!); assert.equal(s.place('e', 9), 2); assert.equal(s.place('x', 9, false), -1);
  const p = new Slot('a', 0), m = (n: number, ta: number, tb = 0) => ({ k: 'i' as const, n, x: 9, y: Number.NaN, b: 0, ta, tb, v: 0 }); p.input(m(1, 4), 0); assert.equal(p.a1, 0, 'taps from before do not count'); p.input(m(3, 6), 1); p.input(m(2, 5), 2); assert.equal(p.a1, 2); assert.equal(p.x, 1); assert.equal(p.y, 0); assert.ok(p.take().a && p.take().a && !p.take().a);
});
test('the stick follows a thumb that slides too far, a flick moves one step', () => {
  const s = new Stick(); s.press(1, 100, 100); s.move(1, 100 + Stick.R * 3, 100); assert.ok(s.x > 0.99); s.move(1, 100 + Stick.R * 2, 100); assert.ok(s.x <= 0); s.lift(1); assert.equal(s.x, 0);
  const f = new Flick(); assert.equal(f.read(0.9, 0, 0), 'right'); assert.equal(f.read(0.9, 0, 100), null); assert.equal(f.read(0.9, 0, 500), 'right'); assert.equal(f.read(0, 0, 510), null); assert.equal(f.read(0, -1, 520), 'up');
});
test('saves survive damage, kitchens open one after the other', () => {
  assert.deepEqual(parseSave('{broken'), parseSave(null)); const s = parseSave(JSON.stringify({ stars: { wake: 2, teeth: 9 }, best: { wake: [5, 'x'] }, chars: [5, 77], settings: { music: 4, quality: 'x' } })); assert.deepEqual(s.stars, { wake: 2 }); assert.deepEqual(s.best.wake, [5, 0, 0, 0]); assert.equal(s.chars[0], 5); assert.equal(s.chars[1], 1); assert.equal(s.settings.music, 1); assert.equal(s.settings.quality, 'auto'); assert.equal(s.learned, false); assert.ok(parseSave('{"learned":true}').learned); assert.ok(unlocked(1, s) && !unlocked(2, s));
});
test('difficulties: each is harder, scores stay apart, a kitchen opened once is open on all', () => {
  DIFFICULTIES.slice(1).forEach((d, i) => { const r = RULES[d], q = RULES[DIFFICULTIES[i]]; assert.ok(r.every < q.every && r.patience < q.patience && r.burn < q.burn && r.grip < q.grip && r.stars > q.stars); });
  for (const l of LEVELS) for (const n of [1, 2, 3, 4]) { assert.deepEqual(goals(l, n, 'medium'), l.stars[n - 1]); for (const d of DIFFICULTIES) { const [a, b, c] = goals(l, n, d); assert.ok(0 < a && a < b && b < c); } }
  const s = parseSave('{"difficulty":"hard","stars":{"wake":2},"other":{"easy":{"stars":{"teeth":1},"best":{"teeth":[90]}}}}'); assert.equal(s.difficulty, 'hard'); assert.deepEqual([scores('medium', s).stars, scores('hard', s).stars, scores('easy', s).best.teeth], [{ wake: 2 }, {}, [90, 0, 0, 0]]); assert.ok(unlocked(1, s) && unlocked(2, s) && !unlocked(3, s));
});
test('every song fills its bars and has a chord for each', () => { for (const [id, s] of Object.entries(SONGS)) { const d = parse(s); assert.equal(d.len % s.bar, 0, id); assert.equal(d.len / s.bar, d.chords.length, id); } });
test('stolen food stays in the beak until somebody whacks the goose', () => {
  for (const food of ['potato', 'cabbage', 'carrot'] as const) {
    const k = quiet(); k.time = 9; const c = k.cooks[0], s = face(k, 'counter'), g = (k as any).make('food', 'goose') as Item, l = (k as any).make('food', food) as Item; (k as any).toFloor(g, c.x, c.z); (k as any).toSpot(s, l); for (let i = 0; i < 600 && !g.loot; i++) k.step([]); assert.equal(g.loot, l, food); assert.equal(s.item, null);
    run(k, 3); assert.equal(l.at, 'beak'); assert.equal(l.x, g.x); assert.notEqual(c.item, l); [c.x, c.z, c.fx, c.fz] = [g.x, g.z - 0.6, 0, 1]; k.step([press({ b: true })]); assert.equal(g.loot, null); assert.equal(l.at, 'floor');
  }
});
