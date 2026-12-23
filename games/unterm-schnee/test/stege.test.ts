import test from 'node:test';
import assert from 'node:assert/strict';
import { STEG_R, steg, stegWahl, stegY } from '../src/welt/stege.ts';

test('everybody gets an own branch', () => { for (let n = 1; n <= 8; n++) { const w = stegWahl(n); assert.equal(new Set(w).size, n); assert.ok(w.every((i) => i >= 0 && i < 8)); } });

test('walking along a branch reaches its end, from any place on the head', () => {
  for (let i = 0; i < 8; i++) for (const start of [{ x: 0, z: 0 }, { x: 4, z: 3 }, { x: -4, z: 3 }]) {
    const p = { ...start }; for (let k = 0; k < 900; k++) { const r = Math.hypot(p.x, p.z), q = steg.punkt(i, r < 4.5 ? 5.5 : Math.min(STEG_R, r + 2)), d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 0.05) { p.x += ((q.x - p.x) / d) * 0.05; p.z += ((q.z - p.z) / d) * 0.05; } steg(p); }
    const z = steg.punkt(i, STEG_R); assert.ok(Math.hypot(p.x - z.x, p.z - z.z) < 1, `branch ${i}`);
  }
});

test('nobody falls off and nobody leaves the ground', () => {
  const p = { x: 0, z: 0 }; let a = 0; for (let k = 0; k < 20000; k++) { a += Math.sin(k * 0.37) * 0.5; const y = stegY(p.x, p.z); p.x += Math.cos(a) * 0.08; p.z += Math.sin(a) * 0.08; steg(p); assert.ok(Math.hypot(p.x, p.z) <= STEG_R + 0.51); assert.ok(Math.abs(stegY(p.x, p.z) - y) < 0.35, `step of ${stegY(p.x, p.z) - y} at ${p.x}, ${p.z}`); }
});
