import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GHOSTS, RIDES } from '../src/sim/data.ts';
import { TRACKS, getTrack } from '../src/sim/tracks.ts';
import { ghostModel, rideModel, thing } from '../src/render/models.ts';
import { World } from '../src/render/world.ts';
import { SONGS } from '../src/audio/songs.ts';
import * as THREE from 'three';
import { Crowd, Eye } from '../src/render/crowd.ts';

const finite = (g: THREE.BufferGeometry) => { for (const k of ['position', 'normal', 'color']) { const a = g.attributes[k]?.array ?? []; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; } return true; };
for (const { id } of RIDES) test(`ride ${id}`, () => { const m = rideModel(id); assert.ok(finite(m.body)); assert.equal(m.hips.length, 4); });
for (const { id, color } of GHOSTS) test(`ghost ${id}`, () => { const m = ghostModel(id, color); assert.ok(finite(m.body) && finite(m.hat) && finite(m.face)); });
const tris = (g: THREE.BufferGeometry) => g.index!.count / 3;
for (const { id } of TRACKS) test(`${id} draws within its budget from everywhere on the road`, () => {
  const t = getTrack(id), w = new World(id, t, 1), cam = new THREE.PerspectiveCamera(66, 960 / 1080, 0.3, 900), eye = new Eye(), f = new THREE.Frustum(), v = (a: number[]) => new THREE.Vector3(...a); w.update(3, null); w.scene.updateMatrixWorld();
  w.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) assert.ok(finite(m.geometry), m.name); });
  let most = 0, calls = 0; for (let s = 0; s < t.L; s += 40) {
    const a = t.frame(s), b = t.frame(s + 14); cam.position.copy(v(a.p)).addScaledVector(v(a.u), 3); cam.up.copy(v(a.u)); cam.lookAt(v(b.p)); cam.updateMatrixWorld(); w.look(0, eye.aim(cam, 1080)); f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let n = 0, c = 0; w.scene.traverseVisible(o => { const m = o as THREE.InstancedMesh; if (!(m as any).isMesh || (m.frustumCulled && !f.intersectsObject(m))) return; c++; n += tris(m.geometry) * (m.isInstancedMesh ? m.count : 1); }); most = Math.max(most, n); calls = Math.max(calls, c);
  }
  assert.ok(calls < 75, `${calls} draws`); assert.ok(most < 130_000, `${most} triangles`);
});
test('models get simpler step by step and keep their size', () => { for (const g of [...RIDES.map(r => rideModel(r.id).body), thing('box'), thing('halo')]) { const l = g.lods!; assert.ok(tris(l[1]) < tris(l[0]) * 0.7 && tris(l[2]) < tris(l[1])); for (const q of l) assert.ok(Math.abs(q.boundingSphere!.radius / g.boundingSphere!.radius - 1) < 0.12, `${q.boundingSphere!.radius} instead of ${g.boundingSphere!.radius}`); } });
test('a view draws only the copies it sees, simpler with distance', () => {
  const scene = new THREE.Scene(), g = thing('box'), c = new Crowd(scene, g, new THREE.Material(), 5, 2), at = [[0, 0, -4], [0, 0, -30], [0, 0, -90], [0, 0, 15], [90, 0, -20]]; at.forEach((p, i) => c.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p as [number, number, number])));
  const cam = new THREE.PerspectiveCamera(66, 1, 0.3, 900), eye = new Eye(), seen = () => scene.children.filter(o => o.visible).map(o => [g.lods!.indexOf((o as THREE.InstancedMesh).geometry), (o as THREE.InstancedMesh).count]); cam.updateMatrixWorld(); c.look(0, eye.aim(cam, 1080)); assert.deepEqual(seen(), [[0, 1], [2, 2]]);
  cam.rotateY(Math.PI); cam.updateMatrixWorld(); c.look(1, eye.aim(cam, 1080)); assert.deepEqual(seen(), [[1, 1]]);
});
for (const [name, s] of Object.entries(SONGS)) test(`song ${name} has eight full bars in both parts`, () => { assert.equal(s.chords.length, 8); for (const m of [s.a, s.b]) { const t = m.split(' '); assert.equal(t.length, 64); for (const n of t) assert.match(n, /^(\.|-|\d+)$/); } });
test('every track has a song', () => { for (const t of TRACKS) assert.ok(SONGS[t.id]); });
