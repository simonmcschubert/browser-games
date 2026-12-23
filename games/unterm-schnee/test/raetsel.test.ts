import assert from 'node:assert/strict'; import { test } from 'node:test';
import { Fenster, Gleichklang, Lied, SteinRaetsel, Verteiler, winkel } from '../src/raetsel.ts';
import { KREIS, STEINE } from '../src/regeln.ts';
const zufall = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647), ids = (n: number) => Array.from({ length: n }, (_, i) => 'p' + i), dt = 0.05;
const leute = (n: number) => ids(n).map((id, i) => ({ id, x: KREIS.x + i * 0.3, z: KREIS.z }));
/** Walks straight to a point at walking speed. */
const lauf = (p: { x: number; z: number }, o: { x: number; z: number }, bis = 2.4) => { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d > bis) { p.x += ((o.x - p.x) / d) * 4.3 * dt; p.z += ((o.z - p.z) / d) * 4.3 * dt; } };
test('pieces: everybody has one, sleepers pass theirs on, latecomers get one', () => {
  const v = new Verteiler(), alle = [0, 1, 2, 3, 4, 5, 6]; v.verteile(ids(3), alle); assert.deepEqual([...v.hat.values()].map((l) => l.length).sort(), [2, 2, 3]); const p0 = v.jetzt('p0');
  v.verteile(ids(8), alle); assert.equal([...v.hat.values()].filter((l) => l.length).length, 7); assert.equal(v.jetzt('p0'), p0, 'the piece in hand stays'); v.verteile(['p1'], alle); assert.deepEqual(v.hat.get('p1'), alle); v.verteile([], alle); v.verteile(['p2'], [4]); assert.deepEqual(v.hat.get('p2'), [4]);
});
test('stones: 1 to 8 people who walk to their own sign wake all in order', () => { for (let n = 1; n <= 8; n++) for (let s = 1; s < 20; s++) {
  const r = new SteinRaetsel(STEINE, zufall(s * 77)), l = leute(n), da: number[] = []; let t = 0; for (; t < 200 && !r.fertig; t += dt) { for (const p of l) { const z = r.zeichen(p.id); if (z) lauf(p, STEINE[z.stein]); } const e = r.schritt(dt, l, true); if (e.wacht !== undefined) da.push(e.wacht); } assert.deepEqual(da, r.folge); assert.ok(t < 75, `${n} people: ${t} s`); } });
test('stones: a wrong turn only makes the stone flare, and help comes', () => {
  const r = new SteinRaetsel(STEINE, zufall(5)), l = leute(1), falsch = r.folge[3]; Object.assign(l[0], STEINE[falsch]); let f = 0; for (let t = 0; t < 10; t += dt) { const e = r.schritt(dt, l, true); if (e.falsch !== undefined) { assert.equal(e.falsch, falsch); f++; } assert.equal(e.wacht, undefined); } assert.equal(f, 2); assert.equal(r.dran, 0);
  let t = 0; const q = new SteinRaetsel(STEINE, zufall(9)); for (; t < 900 && !q.fertig; t += dt) q.schritt(dt, leute(3), true); assert.ok(q.fertig && t > 600, 'by itself, but slowly'); const h = new SteinRaetsel(STEINE); for (let i = 0; i < 9000; i++) h.schritt(dt, leute(3), false); assert.equal(h.dran, 0, 'nothing happens while the group is elsewhere');
});
test('stones: the signs of somebody who has put the phone down move on, and come back', () => {
  for (let s = 1; s < 20; s++) { const r = new SteinRaetsel(STEINE, zufall(s * 31)), l = leute(3).map((p) => ({ ...p, still: 0 })); let t = 0; for (; t < 200 && !r.fertig; t += dt) { l[0].still += dt; for (const p of l.slice(1)) { const z = r.zeichen(p.id); if (z) lauf(p, STEINE[z.stein]); } r.schritt(dt, l, true); } assert.ok(t < 65, String(t)); }
  const r = new SteinRaetsel(STEINE, zufall(3)), l = leute(2).map((p) => ({ ...p, still: 0 })); r.schritt(dt, l, true); l[0].still = 99; r.ruhe = 25; r.schritt(dt, l, true); assert.equal(r.zeichen('p0'), null); l[0].still = 0; r.schritt(dt, l, true); assert.ok(r.zeichen('p0'));
});
test('bells: three moments together open the way, hammering does not', () => {
  for (const n of [1, 3, 8]) { const g = new Gleichklang(), l = ids(n); let t = 0; for (let i = 0; !g.fertig && i < 3000; i++, t += dt) { if (i % 60 === 40) l.forEach((id) => assert.equal(g.laeute(id), 'klingt')); g.schritt(dt, l); } assert.ok(g.fertig && t < 12, String(t)); }
  const g = new Gleichklang(), l = ids(3); for (let i = 0; i < 380; i++) { if (i % 6 === 0) l.forEach((id) => g.laeute(id)); g.schritt(dt, l); } assert.ok(g.mal <= 1, 'hammering'); const h = new Gleichklang(); let i = 0; for (; !h.fertig && i < 6000; i++) { if (i % 60 === 0) h.laeute('p0'); if (i % 60 === 30) h.laeute('p1'); h.schritt(dt, l); } assert.ok(h.fertig && i * dt < 100, 'two who never meet are helped');
});
test('bells: a sleeping player is not waited for, and nobody at all still gets through', () => {
  const g = new Gleichklang(); let i = 0; for (; !g.fertig && i < 2000; i++) { if (i % 60 === 0) ['p0', 'p1'].forEach((id) => g.laeute(id)); g.schritt(dt, ids(3)); } assert.ok(g.fertig && i * dt < 30, String(i * dt)); const h = new Gleichklang(); for (i = 0; !h.fertig && i < 4000; i++) h.schritt(dt, ids(4)); assert.ok(h.fertig && i * dt < 100);
});
const RINGE = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 0, z: 6 }, { x: 6, z: 6 }];
test('carol: every bell is in somebody\'s hand, with 1 to 8 people', () => { for (let n = 1; n <= 8; n++) { const l = new Lied([1, 2, 1, 0, 3], RINGE), w = ids(n).map((id, i) => ({ id, ...RINGE[i % 4] })); l.schritt(dt, w); assert.deepEqual([...new Set([...l.hat.values()].flat())].sort(), [0, 1, 2, 3]); for (const g of l.noten) assert.equal(l.laeute([...l.hat].find(([, q]) => q.includes(g))![0], g), 'gut'); assert.ok(l.fertig); } });
test('carol: wrong notes do no harm, strangers cannot ring, waiting plays by itself', () => {
  const l = new Lied([1, 2], RINGE), w = [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 50, z: 0 }]; l.schritt(dt, w); assert.equal(l.laeute('a', 0), 'neben'); assert.equal(l.laeute('b', 1), null); assert.equal(l.n, 0); assert.deepEqual(l.hat.get('a'), [0, 1, 2], 'one bell is left for the one who still walks'); for (let t = 0; t < 19; t += dt) l.schritt(dt, w); assert.deepEqual(l.hat.get('a'), [0, 1, 2, 3]); assert.ok(l.n >= 1);
  const m = new Lied([0, 1, 2, 1, 0, 1, 2, 1], RINGE); let t = 0; for (; !m.fertig && t < 200; t += dt) m.schritt(dt, []); assert.ok(m.fertig && t < 75, String(t));
});
test('window: turning every ring to the right place finishes it, with 1 to 8 people', () => { for (let n = 1; n <= 8; n++) {
  const f = new Fenster(n, zufall(n)), l = ids(n); assert.equal(f.ringe.length, Math.max(3, n)); for (const r of f.ringe) assert.ok(Math.abs(winkel(r.w)) > 0.8); const hand = f.ringe.map((r) => r.soll); let t = 0; for (; !f.fertig && t < 60; t += dt) { f.schritt(dt, l); for (const id of l) { const i = f.ring(id); if (i !== undefined) f.dreh(id, (hand[i] *= 0.97)); } } assert.ok(f.fertig && t < 30, `${n}: ${t}`); for (let i = 0; i < 100; i++) f.schritt(dt, l); for (const r of f.ringe) assert.ok(Math.abs(r.w) < 0.001); } });
test('window: a finger that only rests on the phone does not hold it up', () => { const f = new Fenster(3, zufall(4)), l = ids(3), w = new Map<number, number>(); let t = 0; for (; !f.fertig && t < 200; t += dt) { f.schritt(dt, l); for (const id of l) { const i = f.ring(id); if (i === undefined) continue; if (!w.has(i)) w.set(i, f.ringe[i].soll); f.dreh(id, w.get(i)!); } } assert.ok(f.fertig && t < 85, String(t)); });
test('window: idle and missing people do not hold it up', () => { for (const n of [0, 1, 3, 8]) { const f = new Fenster(n, zufall(3)); let t = 0; for (; !f.fertig && t < 200; t += dt) f.schritt(dt, ids(n)); assert.ok(f.fertig && t < 85, `${n}: ${t}`); } });
