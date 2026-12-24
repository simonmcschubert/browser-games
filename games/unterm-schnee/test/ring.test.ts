import assert from 'node:assert/strict'; import { test } from 'node:test'; import { Color, Object3D } from 'three';
import { Ring } from '../src/welt/ring.ts';
import { Wanderer } from '../src/welt/wanderer.ts';
const wer = new Object3D(), flach = () => 0, neu = () => new Ring(new Color('#3d8bff'));
/** `s` seconds pass, with or without a thumb on the stick. */
const lauf = (r: Ring, s: number, lenkt: boolean, an = true) => { for (let i = 0; i < s * 20; i++) r.schritt(0.05, wer, flach, an, lenkt); };
test('the beam rises when a thumb moves after a long rest, once, and goes away', () => { const r = neu(); lauf(r, 0.5, true); assert.ok(r.strahl.visible); lauf(r, 2, true); assert.ok(!r.strahl.visible); lauf(r, 10, true); assert.ok(!r.strahl.visible, 'not while somebody keeps walking'); });
test('a short stop brings no beam, a long one does', () => { const r = neu(); lauf(r, 3, true); lauf(r, 2, false); lauf(r, 0.5, true); assert.ok(!r.strahl.visible); lauf(r, 5, false); assert.ok(!r.strahl.visible); lauf(r, 0.5, true); assert.ok(r.strahl.visible); });
test('a touch calls the beam without the stick, and tapping on does not start it over', () => { const r = neu(); lauf(r, 1, false); assert.ok(r.o.visible && !r.strahl.visible); r.rufe(); lauf(r, 1, false); r.rufe(); assert.ok(r.ruft && r.strahl.visible); lauf(r, 1, false); assert.ok(!r.ruft && !r.strahl.visible); });
test('no ring and no beam where nobody can walk', () => { const r = neu(); lauf(r, 2, true, false); assert.ok(!r.o.visible && !r.strahl.visible); });
test('the lantern goes up with the staff and comes down again', () => {
  const teil = (name: string, y = 0) => { const o = new Object3D(); o.name = name; o.position.y = y; return o; }, m = new Object3D().add(teil('stiefel_l'), teil('stiefel_r'), teil('koerper'), teil('schal'), teil('stab', 1), teil('haken', 1.7), teil('laterne', 1.7));
  const w = new Wanderer(m, {}, new Color('#3d8bff'), 0), steh = () => { for (let i = 0; i < 40; i++) w.schritt(0.05, 0, 0, 0, 0, 0); return w.licht.y; }, unten = steh(); w.hebt = true; assert.ok(steh() > unten + 0.4); w.hebt = false; assert.ok(Math.abs(steh() - unten) < 0.05);
});
