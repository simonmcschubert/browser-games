import assert from 'node:assert/strict';
import test from 'node:test';
import { keySets } from '../src/input.ts';
import { CAST, Finger, SILENT, Slots } from '../src/pads.ts';
import { parse } from '../src/store.ts';

test('phones take the places in order and keep them', () => {
  const s = new Slots(); assert.equal(s.place('a', 0), 0); assert.equal(s.place('b', 0), 1); assert.equal(s.place('a', 0), 0); for (const [i, id] of ['c', 'd'].entries()) assert.equal(s.place(id, 0), i + 2); assert.equal(s.place('e', 0), -1);
  s.lose(s.slots[0]!); assert.equal(s.place('a', 0), 0, 'a phone that comes back gets its own place'); assert.equal(s.place('c', 0), 2); s.lose(s.slots[0]!); assert.equal(s.place('e', 0), 0, 'a new phone takes the place of one that is gone');
});
test('a new phone replaces the lost one of a player before it becomes a spare one', () => { const s = new Slots(); s.place('a', 0, 2); s.place('b', 0, 2); s.lose(s.slots[1]!); assert.equal(s.place('c', 0, 2), 1); assert.equal(s.place('d', 0, 2), 2); });
test('with fewer players, phones move up to free places and nobody who plays moves', () => {
  const s = new Slots(), ids = () => s.slots.map(q => (q?.on ? q.id : '-')).join(''); for (const id of 'abcd') s.place(id, 0); assert.equal(s.pack(4), false); assert.equal(s.pack(2), false); s.lose(s.slots[1]!); assert.equal(s.pack(3), true); assert.equal(ids(), 'adc-'); assert.equal(s.pack(3), false); assert.equal(s.place('b', 0), 3, 'the lost phone still knows its place');
});
test('the keyboard goes to whoever has neither phone nor gamepad', () => {
  const at = (n: number, ...has: number[]) => keySets(n, p => has.includes(p)).join(); assert.equal(at(1), '0,0'); assert.equal(at(2), '0,1'); assert.equal(at(2, 0), '0,1'); assert.equal(at(2, 0, 1), '0,1');
  assert.equal(at(3, 2), '0,1'); assert.equal(at(3, 0), '2,1'); assert.equal(at(3, 1), '0,2'); assert.equal(at(4, 0, 1), '2,3'); assert.equal(at(4, 0, 3), '2,1'); assert.equal(at(4, 0, 1, 2), '3,1'); assert.equal(at(4, 0, 1, 2, 3), '0,1');
});
test('a press shorter than one picture still counts, and late messages do not', () => {
  const s = new Slots(); s.place('a', 0); const p = s.slots[0]!; s.input(p, { n: 5, x: 0.5, b: CAST, v: 1 }, 10); s.input(p, { n: 6, x: 0, b: 0, v: 1 }, 12); assert.equal(p.taps, CAST); assert.equal(p.b, 0);
  s.input(p, { n: 5, x: 0.5, b: CAST, v: 1 }, 14); assert.equal(p.x, 0); assert.equal(p.b, 0);
});
test('nonsense from the network does no harm', () => { const s = new Slots(); s.place('a', 0); const p = s.slots[0]!; s.input(p, { n: 1, x: 99, b: 255, v: 0 }, 1); assert.equal(p.x, 1); assert.equal(p.b, CAST); s.input(p, { n: 2, x: 'left' as any, b: 'x' as any, v: 0 }, 1); assert.equal(p.x, 0); assert.equal(p.b, 0); s.input(p, {} as any, 1); assert.equal(p.n, 2); });
test('a silent phone lets go of everything, once', () => {
  const s = new Slots(); s.place('a', 0); const p = s.slots[0]!; s.input(p, { n: 1, x: 1, b: CAST, v: 0 }, 0); assert.deepEqual(s.silent(SILENT), []); assert.deepEqual(s.silent(SILENT + 1), [0]); assert.deepEqual(s.silent(SILENT + 2), []); assert.equal(p.x, 0); assert.equal(p.taps, 0); assert.equal(s.count(), 0); assert.equal(s.input(p, { n: 2, x: 0, b: 0, v: 0 }, 9e3), true);
});
test('a finger starts straight anywhere, the way it slides sets the turn, and turning back is instant', () => {
  for (const x of [5, 180, 380]) { const f = new Finger(); f.press(1, x, 300, 0); assert.equal(f.steer(0), 0); f.move(1, x + 34, 300); assert.ok(Math.abs(f.steer(9) - 0.49) < 0.03); f.move(1, x + 200, 300); assert.equal(f.steer(9), 1); f.move(1, x + 160, 300); assert.ok(f.steer(9) < 0.4); f.move(1, x + 60, 300); assert.equal(f.steer(9), -1); }
  const f = new Finger(); f.press(1, 100, 300, 0); f.move(1, 20, 300); f.lift(1, 500); assert.equal(f.steer(800), 0); f.press(2, 300, 300, 900); assert.equal(f.steer(900), 0);
});
test('a double tap casts once and holds the steering, also with a second finger', () => {
  const f = new Finger(); f.press(1, 100, 300, 0); f.move(1, 200, 300); f.lift(1, 1000); assert.equal(f.steer(1080), 1); assert.equal(f.press(1, 210, 310, 1090), false); assert.equal(f.steer(1100), 1); f.lift(1, 1150); assert.equal(f.press(1, 205, 300, 1240), true); assert.equal(f.casting, true); assert.equal(f.steer(1250), 1); f.lift(1, 1300); assert.equal(f.casting, false); assert.equal(f.steer(1310), 1); assert.equal(f.steer(1450), 0); assert.equal(f.press(1, 205, 300, 1460), false);
  const g = new Finger(); g.press(1, 100, 300, 0); g.move(1, 20, 300); g.press(2, 300, 200, 500); g.lift(2, 560); assert.equal(g.press(2, 305, 200, 650), true); assert.equal(g.steer(650), -1); g.lift(2, 700); assert.equal(g.steer(5000), -1);
});
test('a slow double tap holds the steering between the taps, a plain lift does not', () => {
  const f = new Finger(); f.press(1, 100, 300, 0); f.move(1, 200, 300); f.lift(1, 1000); f.press(1, 200, 300, 1100); f.lift(1, 1160); assert.equal(f.steer(1400), 1); assert.equal(f.press(1, 200, 300, 1400), true); f.lift(1, 1450); assert.equal(f.steer(1600), 0);
});
test('sliding twice or tapping slowly or far apart casts nothing', () => {
  const f = new Finger(); f.press(1, 100, 300, 0); f.move(1, 130, 300); f.lift(1, 80); assert.equal(f.press(1, 100, 300, 160), false); f.lift(1, 200); assert.equal(f.press(1, 100, 300, 700), false); f.lift(1, 750); assert.equal(f.press(1, 300, 300, 820), false);
});
test('the choice of controls is remembered, and a damaged one means keyboard', () => { const at = (c: unknown) => parse(JSON.stringify({ settings: { controls: c } })).settings.controls; assert.equal(at('phones'), 'phones'); assert.equal(at('feet'), 'keys'); assert.equal(at(undefined), 'keys'); });
