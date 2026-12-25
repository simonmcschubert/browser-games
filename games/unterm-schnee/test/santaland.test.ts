import test from 'node:test'; import assert from 'node:assert/strict'; import { hin, PASS, WANGE } from '../src/welt/santaland.ts';
test('Whoever stops 5 m before each waypoint still gets from the moustache to the cheek', () => {
  for (let x = -4; x <= 6; x++) for (let z = PASS.z; z >= -9; z--) {
    const p = { x, z }; for (let i = 0; i < 2000; i++) { const q = hin(p, WANGE), l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 5) break; p.x += ((q.x - p.x) / l) * 0.1; p.z += ((q.z - p.z) / l) * 0.1; }
    assert.ok(Math.hypot(WANGE.x - p.x, WANGE.z - p.z) < 9.5, `from ${x}/${z} the group stops at ${p.x.toFixed(1)}/${p.z.toFixed(1)}`);
  }
});
