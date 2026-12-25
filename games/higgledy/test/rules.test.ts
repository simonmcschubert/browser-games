import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Finger, Slot, Slots } from '../src/pads.ts';
import { KINDS, solid, SPECIES } from '../src/sim/creatures.ts';
import { bounds, MODES, REST, Sim, T, type Input, type Mode } from '../src/sim/sim.ts';
import { parseSave, scores } from '../src/store.ts';

const run = (s: Sim, seconds: number, ...input: Input[]) => { for (let i = 0; i < seconds * 60 && !s.over; i++) s.step(input); };
/** A game in which the first animal is on its way. */
const begun = (mode: Mode, n = 1) => { const s = new Sim(mode, n, 2); while (!s.players[0].held) s.step([]); return s; };

test('every animal has parts the physics can use', () => { for (const k of KINDS) for (const p of SPECIES[k].parts) { const pts = solid(p); assert.ok(pts.length >= 3 && pts.length <= 12, k); let area = 0; pts.forEach(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; area += x * v - u * y; }); assert.ok(area > 0, `${k}: corners run the wrong way`); } });
test('sliding moves, a tap turns by a quarter, and nobody leaves the stage', () => {
  for (const mode of MODES) { const s = begun(mode), h = s.players[0].held!; s.step([{ dx: 0.6, turn: 1, fast: false }]); run(s, 0.4, REST); assert.ok(h.u > 0.05, mode); assert.equal(h.q, 1); assert.ok(Math.abs(h.rot - Math.PI / 2) < 0.02); s.step([{ dx: 99, turn: 0, fast: false }]); run(s, 0.6, REST); assert.ok(h.u <= s.reach + 1e-6); }
});
test('without any input, animals land and lie still', () => { for (const mode of ['tower', 'scale', 'planet'] as Mode[]) { const s = begun(mode); while (!s.sites[0].beasts.length) s.step([]); const b = s.sites[0].beasts[0]; run(s, 1.5); assert.ok(!b.falling && b.still > 0.3, mode); } });
test('upside down, an animal grips the ceiling and hangs', () => { const s = begun('ceiling'); while (!s.sites[0].beasts.length) s.step([]); const b = s.sites[0].beasts[0]; run(s, 3); assert.ok(b.grips.length && !b.falling); assert.ok(b.body.getPosition().y > -2.5); });
test('too much weight rips a grip, and the animal falls through the others', () => { const s = begun('ceiling'); while (!s.sites[0].beasts.length) s.step([]); run(s, 1); const b = s.sites[0].beasts[0]; for (const g of b.grips) g.most = 1; run(s, 0.6); assert.ok(b.falling); assert.equal(b.body.getFixtureList()!.getFilterMaskBits(), 0); });
test('Tower: three seconds at the finish win, less does not', () => {
  const s = new Sim('tower', 2, 1), a = s.sites[1]; s.goal = 0.5; while (!a.beasts.length) s.step([]); while (!a.held) s.step([]); run(s, 1); assert.ok(!s.over); run(s, 4); assert.ok(s.over && s.won); assert.ok(s.winner >= 0);
});
test('Tower: every race ends, because the finish comes down', () => { const s = new Sim('tower', 2, 1); s.time = T.tower.patience + 50; s.step([]); assert.ok(s.goal < T.tower.goal); s.time = 200; while (!s.over && s.time < T.tower.end) s.step([]); assert.ok(s.won); });
test('Tower: when everybody only throws animals into the water, the highest tower so far wins at the end', () => {
  for (const [best, winner] of [[2, 1], [0, 0]]) {
    const s = new Sim('tower', 2, 1); s.sites[1].best = best; s.time = T.tower.end - 20;
    while (!s.over && s.time < T.tower.end + 1) { for (const { held } of s.players) if (held) { held.u = held.to = 12; held.v = -2.99; } s.step([]); }
    assert.ok(s.over && s.time > T.tower.end); assert.ok(s.players.every(p => p.lost > 5 && !p.placed)); assert.equal(s.winner, winner);
  }
});
test('everyone gets the same animals in Tower', () => { const s = new Sim('tower', 4, 7), got: string[][] = [[], [], [], []]; for (let i = 0; i < 60 * 40; i++) { s.step([]); for (const e of s.events) if (e.k === 'new') got[e.who].push(e.kind!); s.events = []; } const n = Math.min(...got.map(g => g.length)); assert.ok(n > 3); for (const g of got) assert.deepEqual(g.slice(0, n), got[0].slice(0, n)); });
test('Big scale: the plank tilts to the heavy side', () => { const s = begun('scale'); s.step([{ dx: 7, turn: 0, fast: false }]); run(s, 9, REST); assert.ok(s.sites[0].base.getAngle() < -0.03); });
test('falls shortly after each other cost one chance, later ones another', () => {
  const s = begun('scale'), all = s.chances, miss = () => { while (!s.players[0].held) s.step([]); const h = s.players[0].held; h.u = h.to = 12.5; h.v = -5.9; while (s.players[0].held === h) s.step([]); };
  miss(); assert.equal(s.chances, all - 1); miss(); assert.equal(s.chances, all - 1); run(s, T.group); miss(); assert.equal(s.chances, all - 2);
});
test('Tiny planet: animals fall towards the middle from every side and stay', () => { const s = begun('planet'); s.players[0].held!.u = s.players[0].held!.to = 1.3; while (!s.sites[0].beasts.length) s.step([]); run(s, 4); const p = s.sites[0].beasts[0].body.getPosition(); assert.ok(Math.hypot(p.x, p.y) < T.planet.r + 2.6); });
test('whoever leaves takes the animal along, and comes back later', () => { const s = begun('planet', 2), left = s.left; s.leave(0); assert.equal(s.players[0].held, null); assert.equal(s.left, left + 1); run(s, 3); assert.equal(s.players[0].held, null); s.leave(0, false); run(s, 1); assert.ok(s.players[0].held); });
test('bounds enclose an animal', () => { const s = begun('tower'); while (!s.sites[0].beasts.length) s.step([]); const b = bounds(s.sites[0].beasts[0].body); assert.ok(b.upperBound.y > b.lowerBound.y && b.lowerBound.y > -0.2); });

test('a trembling, long or crooked touch is still a tap', () => { const f = new Finger(); f.press(1, 100, 0); for (const x of [104, 95, 110, 90, 101]) f.move(1, x); assert.equal(f.lift(1, 2500), true); assert.equal(f.total, 0); assert.equal(f.taps, 1); });
test('a slide moves without a jump and never turns', () => { const f = new Finger(); f.press(1, 100, 0); f.move(1, 117); assert.equal(f.total, 1); f.move(1, 150); assert.equal(f.total, 34); assert.equal(f.lift(1, 300), false); assert.equal(f.taps, 0); });
test('a resting second finger does nothing, a short one taps', () => { const f = new Finger(); f.press(1, 100, 0); f.move(1, 140); f.press(2, 300, 10); assert.equal(f.lift(2, 900), false); f.press(3, 300, 1000); assert.equal(f.lift(3, 1100), true); f.move(1, 150); assert.equal(f.total, 34); });
test('an interrupted touch is not a tap', () => { const f = new Finger(); f.press(1, 100, 0); assert.equal(f.lift(1, 50, true), false); assert.ok(!f.on); });
test('the game never loses a slide or a tap, also after a reload of the phone', () => {
  const s = new Slot('a', 0), m = { k: 'i', v: 0 } as const; s.input({ ...m, n: 1, e: 5, x: 40, t: 2 }, 0); assert.deepEqual(s.take(), { slid: 0, taps: 0 }); s.input({ ...m, n: 4, e: 5, x: 90, t: 4 }, 1); s.input({ ...m, n: 3, e: 5, x: 60, t: 3 }, 2); assert.deepEqual(s.take(), { slid: 50, taps: 2 }); s.input({ ...m, n: 9, e: 6, x: 0, t: 0 }, 3); assert.deepEqual(s.take(), { slid: 0, taps: 0 });
});
test('a phone returns to its place', () => { const l = new Slots(); for (const id of 'abcd') l.place(id, 0); assert.equal(l.place('e', 0), -1); l.silent(0); l.lose(l.slots[2]!); assert.equal(l.place('c', 1), 2); assert.equal(l.place('e', 1), 2); });
test('a damaged save does no harm', () => { assert.equal(parseSave('{').height, 0); const s = parseSave('{"stars":{"scale":[3,9,1]},"height":7.5,"settings":{"music":7,"sfx":0},"difficulty":"x","other":{"hard":{"stars":{"scale":[2,7]},"height":3}}}'); assert.deepEqual([s.stars.scale, s.height, s.settings.music, s.settings.sfx, s.difficulty], [[3, 0, 1, 0], 7.5, 0.6, 0, 'medium']); assert.deepEqual([scores('medium', s).height, scores('hard', s).height, scores('hard', s).stars.scale, scores('easy', s).height], [7.5, 3, [2, 0, 0, 0], 0]); });
