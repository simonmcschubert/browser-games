import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GHOSTS, RIDES } from '../src/sim/data.ts';
import { TRACKS, getTrack } from '../src/sim/tracks.ts';
import { ghostModel, rideModel } from '../src/render/models.ts';
import { World } from '../src/render/world.ts';
import { SONGS } from '../src/audio/songs.ts';
import type * as THREE from 'three';

const finite = (g: THREE.BufferGeometry) => { for (const k of ['position', 'normal', 'color']) { const a = g.attributes[k]?.array ?? []; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; } return true; };
for (const { id } of RIDES) test(`ride ${id}`, () => { const m = rideModel(id); assert.ok(finite(m.body)); assert.equal(m.hips.length, 4); });
for (const { id, color } of GHOSTS) test(`ghost ${id}`, () => { const m = ghostModel(id, color); assert.ok(finite(m.body) && finite(m.hat) && finite(m.face)); });
for (const { id } of TRACKS) test(`${id} builds within its triangle budget`, () => {
  const w = new World(id, getTrack(id), 1); w.update(3, null); let tris = 0, calls = 0;
  w.scene.traverse(o => { const m = o as THREE.InstancedMesh; if (!(m as any).isMesh) return; calls++; assert.ok(finite(m.geometry), m.name); tris += (m.geometry.attributes.position.count / 3) * (m.isInstancedMesh ? m.count : 1); });
  assert.ok(calls < 110, `${calls} draws`); assert.ok(tris < 1_300_000, `${tris} triangles`);
});
for (const [name, s] of Object.entries(SONGS)) test(`song ${name} has eight full bars in both parts`, () => { assert.equal(s.chords.length, 8); for (const m of [s.a, s.b]) { const t = m.split(' '); assert.equal(t.length, 64); for (const n of t) assert.match(n, /^(\.|-|\d+)$/); } });
test('every track has a song', () => { for (const t of TRACKS) assert.ok(SONGS[t.id]); });
