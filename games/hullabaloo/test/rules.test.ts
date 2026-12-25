import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIFFICULTIES, primary } from '../../../shared/difficulty.ts';
import { Slot, Slots, wheel } from '../src/pads.ts';
import { Brain, route } from '../src/sim/brain.ts';
import { FEET, FOES, HEAD, room, ROOMS, RULES, STATIONS, T, type Station } from '../src/sim/data.ts';
import { Dream, inside, REST, rim, type Input } from '../src/sim/dream.ts';
import { errands, tell } from '../src/sim/guide.ts';
import { DREAM } from '../src/sim/night.ts';
import { parseSave, scores } from '../src/store.ts';

const press = (o: Partial<Input>): Input => ({ ...REST, ...o });
/** A dream in which nobody comes. */
const quiet = (n = 1, helper = false) => new Dream(n, 3, helper, [{ mood: 'dusk', name: '', length: 1e9, wave: [], sheep: [] }]);
const run = (d: Dream, seconds: number, ...input: Input[]) => { for (let i = 0; i < seconds * 60; i++) d.step(input); };
const seat = (d: Dream, s: Station, i = 0) => { Object.assign(d.crew[i], { x: room(s).x, y: room(s).y }); const q: Input[] = []; q[i] = press({ a: true }); d.step(q); assert.equal(d.crew[i].at, s); };

test('every room lies inside the head and can be reached from every other', () => {
  for (const r of ROOMS) assert.ok(Math.hypot(r.x / HEAD.rx, r.y / HEAD.ry) < 0.95);
  for (const from of ROOMS) for (const s of STATIONS) { const d = quiet(), c = d.crew[0]; c.x = from.x; c.y = from.y; for (let i = 0; i < 300 && d.spot(c) !== s; i++) { d.step([press(route(c, s))]); assert.ok(inside(c.x, c.y).depth > FEET - 1); } assert.equal(d.spot(c), s); }
});
test('nobody leaves the corridors, wherever they push', () => { const d = quiet(), c = d.crew[0]; for (let i = 0; i < 3000; i++) { d.step([press({ x: Math.cos(i / 40), y: Math.sin(i / 23) })]); assert.ok(inside(c.x, c.y).depth > FEET - 1.5); } });
test('a station has one player, but Zed makes room', () => {
  const d = quiet(2); seat(d, 'mouth'); Object.assign(d.crew[1], { x: room('mouth').x, y: room('mouth').y }); d.step([REST, press({ a: true })]); assert.equal(d.crew[1].at, null);
  const z = quiet(1, true); seat(z, 'mouth', 1); seat(z, 'mouth', 0); assert.equal(z.crew[1].at, null);
});
test('the ears steer, the mouth shouts where it aims', () => {
  const d = quiet(); seat(d, 'ears'); run(d, 1, press({ x: 1, y: -1 })); assert.ok(d.y < -80 && d.vx > T.drift);
  const m = quiet(); seat(m, 'mouth'); run(m, 1, press({ y: -1, hb: true })); assert.ok(m.shots.length > 1 && Math.abs(m.mouth + Math.PI / 2) < 0.05 && m.shots.at(-1)!.vy < -800); const f = m.add('brolly', m.x, m.y - 600); run(m, 1, press({ y: -1, hb: true })); assert.ok(f.gone); assert.equal(m.pops, 1);
});
test('the eyelid stops what flies in, a blink throws it back', () => {
  for (const [open, blink] of [[false, false], [true, false], [true, true]]) { const d = quiet(); seat(d, 'lids'); run(d, 1, press({ x: open ? 1 : -1 })); d.shots.push({ id: 1, kind: 'sugar', x: d.x + 400, y: d.y, vx: -300, vy: 0, t: 0, by: -1, gone: false }); let back = false; for (let i = 0; i < 120; i++) { d.step([press({ x: open ? 1 : -1, b: blink && i > 10 && i < 40 })]); back ||= d.shots.some(s => s.kind === 'shout'); } assert.equal(d.sleep < 100, !open); assert.equal(back, blink); }
});
test('tickling fills the nose, and a sneeze clears the picture', () => {
  const d = quiet(); d.charge = 0; seat(d, 'nose'); run(d, 5, REST); const idle = d.charge; d.charge = 0; for (let i = 0; i < 300; i++) d.step([press({ x: i % 2 ? 1 : -1 })]); assert.ok(d.charge > idle * 4); d.charge = 1; const f = [d.add('cup', d.x + 500, d.y), d.add('glove', d.x - 500, d.y)]; d.step([press({ b: true })]); assert.ok(f.every(f => f.gone) && d.charge < 0.1);
});
test('two hits break a station, holding Mend repairs it', () => {
  const d = quiet(); seat(d, 'mouth'); for (let i = 0; i < T.wear; i++) { const p = rim(1.03); d.safe = 0; d.shots.push({ id: i, kind: 'key', x: d.x + p.x, y: d.y + p.y, vx: 0, vy: 0, t: 0, by: -1, gone: false }); d.step([REST]); } assert.ok(d.posts.mouth.broken); assert.equal(d.crew[0].at, null);
  assert.equal(tell(d, d.crew[0], null).a, 'Mend'); run(d, T.mend - 0.3, press({ ha: true })); assert.ok(d.posts.mouth.broken); run(d, 0.5, press({ ha: true })); assert.ok(!d.posts.mouth.broken); assert.equal(d.crew[0].did.mends, 1);
});
test('a glove holds on until somebody gets rid of it', () => { const d = quiet(); d.add('glove', d.x - 500, d.y); run(d, 6); assert.equal(d.grabbed, 1); assert.ok(d.sleep < 100); seat(d, 'lids'); run(d, 1, press({ x: -1 })); assert.equal(d.grabbed, 0); });
test('whoever flaps out of the shadow in time gets the piano stuck, whoever waits gets sat on', () => {
  for (const dodge of [true, false]) { const d = quiet(), f = d.add('piano', d.x, d.y - 520); seat(d, 'ears'); f.s = 2; for (let i = 0; i < 600 && f.s < 4; i++) d.step([dodge && f.st > 1.8 ? press({ x: 1, b: true }) : REST]); assert.equal(f.s, dodge ? 4 : 5); assert.equal(d.sleep < 100, !dodge); }
});
test('the help sends everyone to another place, and to broken ones first', () => {
  const d = quiet(4), e = errands(d); assert.equal(new Set(e).size, 4); assert.ok(!e.includes(null)); d.posts.nose.broken = true; assert.equal(errands(d)[0], 'nose'); for (const c of d.crew) for (const s of STATIONS) assert.ok(tell(d, c, s).note);
});
test('the night is in order', () => { for (const p of DREAM) { assert.deepEqual(p.wave.map(w => w[0]), p.wave.map(w => w[0]).sort((a, b) => a - b)); for (const [at, k] of p.wave) assert.ok(at < p.length && FOES[k]); } });
test('the wheel keeps its angle near the middle', () => { assert.equal(wheel(3, 4), null); assert.deepEqual(wheel(0, -90), { x: 0, y: -1 }); });
test('a phone never loses a tap, and returns to its place', () => { const s = new Slot('a', 0); const m = { k: 'i', x: 0, y: 0, b: 0, tb: 0, v: 0 } as const; s.input({ ...m, n: 1, ta: 4 }, 0); s.input({ ...m, n: 3, ta: 6 }, 1); s.input({ ...m, n: 2, ta: 5 }, 2); assert.deepEqual([s.take().a, s.take().a, s.take().a], [true, true, false]); const l = new Slots(); for (const id of 'abcd') l.place(id, 0); assert.equal(l.place('e', 0), -1); l.lose(l.slots[2]!); assert.equal(l.place('c', 1), 2); });
test('a damaged save does no harm', () => { assert.equal(parseSave('{').best[0], 0); const s = parseSave('{"stars":[3,9],"best":[120,"x"],"settings":{"music":7,"sfx":0}}'); assert.deepEqual([s.stars, s.best, s.settings.music, s.settings.sfx], [[3, 0, 0, 0], [120, 0, 0, 0], 0.6, 0]); });
test('scores of each difficulty stay apart, and those from before count as medium', () => {
  const s = parseSave('{"stars":[3],"best":[120]}'); assert.equal(s.difficulty, 'medium'); assert.equal(scores('medium', s).best[0], 120); assert.equal(scores('hard', s).best[0], 0);
  scores('hard', s).best[0] = 80; s.difficulty = 'hard'; const t = parseSave(JSON.stringify(s)); assert.deepEqual([t.difficulty, scores('hard', t).best[0], scores('medium', t).best[0], t.best[0]], ['hard', 80, 120, 120]); assert.equal(parseSave('{"difficulty":"none"}').difficulty, 'medium');
});
test('each difficulty is harder than the one before', () => { DIFFICULTIES.slice(1).forEach((d, i) => { const r = RULES[d], q = RULES[DIFFICULTIES[i]]; assert.ok(r.crowd > q.crowd && r.tough > q.tough && r.hurt > q.hurt && r.boss > q.boss); }); });
test('whoever joined first is the primary player, until that phone is gone', () => {
  const a = { since: 5, gone: 0 }, b = { since: 2, gone: 0 }; assert.equal(primary([null, a, b]), 2); assert.equal(primary([null, a, { ...b, gone: 0.1 }]), 1); assert.equal(primary([null, null]), -1);
});
test('Zed obeys', () => { const d = quiet(1, true), z = new Brain(d, 1); for (const s of STATIONS) { z.order = s; for (let i = 0; i < 400; i++) d.step([REST, z.think()]); assert.equal(d.crew[1].at, s); } });
test('a phone is lost when it is silent, not when the computer stood still', () => {
  const l = new Slots(); l.place('a', 0); l.silent(0); assert.deepEqual(l.silent(5000), []); let t = 5000; const until = (end: number) => { while (t < end) { t += 16; const gone = l.silent(t); if (gone.length) return gone; } return []; };
  assert.deepEqual(until(7000), []); assert.deepEqual(until(8000), [0]); assert.ok(t > 7550 && t < 7700);
});
