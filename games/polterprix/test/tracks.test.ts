import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, getTrack } from '../src/sim/tracks.ts';

for (const info of TRACKS) {
  const id = info.id, t = getTrack(id);
  test(`${id} has a sensible length and drivable bends`, () => {
    assert.ok(t.L > 850); assert.ok(t.L < 1700);
    let m = 0; for (let i = 0; i < t.n; i++) m = Math.max(m, Math.abs(t.k[i]) * t.hw[i]);
    // The inside edge of a bend must never fold over itself.
    assert.ok(m < 0.62);
  });
  test(`${id} never runs through itself`, () => {
    let worst = 1e9, at = '';
    for (let i = 0; i < t.n; i += 3) for (let j = i + 30; j < t.n; j += 3) {
      if (t.n - j + i < 30) continue;
      const d = [0, 1, 2].map(c => t.P[j * 3 + c] - t.P[i * 3 + c]), D = Math.hypot(...d); if (D > 40) continue;
      const dot = (a: Float32Array, q: number) => d[0] * a[q * 3] + d[1] * a[q * 3 + 1] + d[2] * a[q * 3 + 2];
      // Free space needed: sideways a full road, above a road 9 m, below it 9 m.
      const need = (q: number, other: number) => { const u = Math.abs(dot(t.U, q)), r = Math.abs(dot(t.R, q)), f = Math.abs(dot(t.T, q)); return Math.max(u / 8.5, r / (t.hw[q] + t.hw[other]), f / (t.hw[other] + 3)); };
      const v = Math.max(need(i, j), need(j, i)); if (v < worst) { worst = v; at = `${i} vs ${j}`; }
    }
    assert.ok(worst > 1, at);
  });
  test(`${id} places features on the road and gaps after ramps`, () => {
    for (const q of [...t.f.boxes, ...t.f.pads]) { assert.ok(Math.abs(q.x) < t.hwAt(q.s)); assert.equal(t.inGap(q.s), false); }
    for (const z of t.f.hazards) if (z.kind !== 'roller') assert.equal(t.inGap(z.s), false);
    for (const p of t.f.portals) assert.ok(t.delta(p.s, p.to) > 15);
    assert.equal(info.laps, 3);
  });
}
