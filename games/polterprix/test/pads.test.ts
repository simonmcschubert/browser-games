import assert from 'node:assert/strict';
import test from 'node:test';
import { CAST, follow, HOP, SILENT, Slots, startAt } from '../src/pads.ts';
import { parse } from '../src/store.ts';

test('phones take the places in order and keep them', () => {
  const s = new Slots(); assert.equal(s.place('a', 0), 0); assert.equal(s.place('b', 0), 1); assert.equal(s.place('a', 0), 0); assert.equal(s.place('c', 0), -1);
  s.lose(s.slots[0]!); assert.equal(s.place('a', 0), 0, 'a phone that comes back gets its own place'); assert.equal(s.place('c', 0), 0, 'a new phone takes the place of one that is gone');
});
test('a press shorter than one picture still counts, and late messages do not', () => {
  const s = new Slots(); s.place('a', 0); const p = s.slots[0]!; s.input(p, { n: 5, x: 0.5, b: HOP, v: 1 }, 10); s.input(p, { n: 6, x: 0, b: 0, v: 1 }, 12); assert.equal(p.taps, HOP); assert.equal(p.b, 0);
  s.input(p, { n: 5, x: 0.5, b: HOP | CAST, v: 1 }, 14); assert.equal(p.x, 0); assert.equal(p.b, 0);
});
test('nonsense from the network does no harm', () => { const s = new Slots(); s.place('a', 0); const p = s.slots[0]!; s.input(p, { n: 1, x: 99, b: 255, v: 0 }, 1); assert.equal(p.x, 1); assert.equal(p.b, 3); s.input(p, { n: 2, x: 'left' as any, b: 'x' as any, v: 0 }, 1); assert.equal(p.x, 0); assert.equal(p.b, 0); s.input(p, {} as any, 1); assert.equal(p.n, 2); });
test('a silent phone lets go of everything, once', () => {
  const s = new Slots(); s.place('a', 0); const p = s.slots[0]!; s.input(p, { n: 1, x: 1, b: HOP, v: 0 }, 0); assert.deepEqual(s.silent(SILENT), []); assert.deepEqual(s.silent(SILENT + 1), [0]); assert.deepEqual(s.silent(SILENT + 2), []); assert.equal(p.x, 0); assert.equal(p.taps, 0); assert.equal(s.count(), 0); assert.equal(s.input(p, { n: 2, x: 0, b: 0, v: 0 }, 9e3), true);
});
test('a thumb at the side steers at once, in the middle it starts straight, and turning back is instant', () => {
  const steer = (o: number, x: number) => Math.max(-1, Math.min(1, (x - o) / 46)); assert.equal(steer(startAt(20, 0, 300, 46), 20), -1); assert.equal(steer(startAt(280, 0, 300, 46), 280), 1); assert.equal(steer(startAt(150, 0, 300, 46), 150), 0);
  const o = follow(150, 280, 46); assert.equal(steer(o, 280), 1); assert.ok(steer(follow(o, 250, 46), 250) < 0.5);
});
test('the choice of controls is remembered, and a damaged one means keyboard', () => { const at = (c: unknown) => parse(JSON.stringify({ settings: { controls: c } })).settings.controls; assert.equal(at('phones'), 'phones'); assert.equal(at('feet'), 'keys'); assert.equal(at(undefined), 'keys'); });
