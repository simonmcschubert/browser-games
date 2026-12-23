import assert from 'node:assert/strict'; import { test } from 'node:test';
import { BAUM, EIS_Y, FELL, GRENZE, KREIS, SEE, START, STEINE, STERNE, gehe, hoehe, wald, zug } from '../src/regeln.ts';
const mitte = { x: 0, z: 0 };
test('the lake is below its shore and the ice covers it', () => { for (let a = 0; a < 6.3; a += 0.3) { assert.ok(hoehe(SEE.x + Math.cos(a) * 12, SEE.z + Math.sin(a) * 12) < EIS_Y - 0.2); assert.ok(hoehe(SEE.x + Math.cos(a) * (SEE.r + 8), SEE.z + Math.sin(a) * (SEE.r + 8)) > EIS_Y - 0.4); } });
test('nothing is too steep to walk', () => { for (let x = -100; x < 100; x += 3) for (let z = -100; z < 100; z += 3) if (Math.hypot(x, z) < GRENZE) assert.ok(Math.abs(hoehe(x + 1, z) - hoehe(x, z)) < 1.1, `${x} ${z}`); });
test('breathing is smooth and loops', () => { let m = 0; for (let t = 0; t < 18; t += 0.01) m = Math.max(m, Math.abs(zug(t + 0.01) - zug(t))); assert.ok(m < 0.006); assert.ok(Math.abs(zug(0) - zug(9)) < 1e-9); assert.ok(zug(4) > 0.999); });
test('every star can be reached from the start and brought to the tree, walking straight', () => {
  const hart = [...wald().map((b) => ({ x: b.x, z: b.z, r: 0.9 })), ...STEINE.map((s) => ({ ...s, r: 1.1 })), { x: BAUM.x, z: BAUM.z, r: 5 }];
  for (const s of STERNE) for (const [von, nach, nah] of [[START, s, 1.5], [s, BAUM, 9]] as const) { const p = { x: von.x, z: von.z }; let i = 0; for (; i < 6000; i++) { const dx = nach.x - p.x, dz = nach.z - p.z, d = Math.hypot(dx, dz); if (d < nah) break; gehe(p, dx / d, dz / d, 1 / 30, hart, p, 30); } assert.ok(i < 6000, JSON.stringify({ von, nach, p })); }
});
test('nobody leaves the world or the group', () => { const p = { x: 0, z: 0 }; for (let i = 0; i < 3000; i++) gehe(p, 1, 0, 1 / 30, [], mitte, 20); assert.ok(p.x < 27); const q = { x: 0, z: 0 }; for (let i = 0; i < 3000; i++) gehe(q, 0.7, 0.7, 1 / 30, [], q, 20); assert.ok(Math.hypot(q.x, q.z) <= GRENZE + 0.01); });
test('there are enough trees, and none in the special places', () => { const w = wald(); assert.ok(w.length > 90, String(w.length)); for (const b of w) for (const o of [SEE, KREIS, FELL]) assert.ok(Math.hypot(b.x - o.x, b.z - o.z) > o.r + 3); });
