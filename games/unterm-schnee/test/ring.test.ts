import assert from 'node:assert/strict'; import { test } from 'node:test'; import { Color, Object3D } from 'three';
import { Ring } from '../src/welt/ring.ts';
const wer = new Object3D(), flach = () => 0, neu = () => new Ring(new Color('#3d8bff'));
/** `s` seconds pass, with or without a thumb on the stick. */
const lauf = (r: Ring, s: number, lenkt: boolean, an = true) => { for (let i = 0; i < s * 20; i++) r.schritt(0.05, wer, flach, an, lenkt); };
test('the beam rises when a thumb moves after a long rest, once, and goes away', () => { const r = neu(); lauf(r, 0.5, true); assert.ok(r.strahl.visible); lauf(r, 2, true); assert.ok(!r.strahl.visible); lauf(r, 10, true); assert.ok(!r.strahl.visible, 'not while somebody keeps walking'); });
test('a short stop brings no beam, a long one does', () => { const r = neu(); lauf(r, 3, true); lauf(r, 2, false); lauf(r, 0.5, true); assert.ok(!r.strahl.visible); lauf(r, 5, false); assert.ok(!r.strahl.visible); lauf(r, 0.5, true); assert.ok(r.strahl.visible); });
test('a touch calls the beam without the stick, and tapping on does not start it over', () => { const r = neu(); lauf(r, 1, false); assert.ok(r.o.visible && !r.strahl.visible); r.rufe(); lauf(r, 1, false); r.rufe(); assert.ok(r.ruft && r.strahl.visible); lauf(r, 1, false); assert.ok(!r.ruft && !r.strahl.visible); });
test('no ring and no beam where nobody can walk', () => { const r = neu(); lauf(r, 2, true, false); assert.ok(!r.o.visible && !r.strahl.visible); });
