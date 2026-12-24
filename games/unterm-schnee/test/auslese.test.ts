import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as T from 'three';
import { Auslese } from '../src/welt/auslese.ts';
/** A model with one simpler version, and a picture of it from `z` metres away. */
const modell = () => { const g = new T.SphereGeometry(1, 32, 16); g.userData.stufen = [{ index: new T.BufferAttribute(new Uint16Array(g.index!.array.slice(0, 300)), 1), f: 0.05 }]; return new T.Mesh(g); };
const bild = (s: T.Scene, z: number) => { const c = new T.PerspectiveCamera(40, 1.78, 0.1, 900); c.position.z = z; c.updateMatrixWorld(); s.updateMatrixWorld(); (s.onBeforeRender as any)({ getRenderTarget: () => null, domElement: { height: 720 } }, s, c); };
test('a traveller who comes from far away is fine again when near, in the next place too', () => {
  const m = modell(), fein = m.geometry.index!.count, a = new T.Scene(), b = new T.Scene(); a.add(m); new Auslese(a).alle(m); bild(a, 4); assert.equal(m.geometry.index!.count, fein); bild(a, 300); assert.equal(m.geometry.index!.count, 300);
  b.add(m); new Auslese(b).alle(m); bild(b, 4); assert.equal(m.geometry.index!.count, fein); bild(b, 300); assert.equal(m.geometry.index!.count, 300);
});
