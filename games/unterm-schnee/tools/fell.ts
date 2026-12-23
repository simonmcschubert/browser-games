import { S, BLUETEN, amWeg, hoeheF, zumWeg } from '../src/welt/fellland.ts';
/** Sets place 2 to a moment. fell: how far the story is, s: metres along the way, woge: seconds of the great moment. */
export function fell(w: any, a: any, l: any[], o: any) {
  w.nr = o.nr ?? 0; const W = a.falter.weck.value, p = o.bei ? { x: o.bei[0], z: o.bei[1] } : amWeg(o.s ?? 3); l.forEach((q, i) => { q.x = p.x + Math.sin(i * 2.4) * (0.9 + i * 0.35); q.z = p.z + Math.cos(i * 2.4) * (0.9 + i * 0.35); }); w.mitte.set(p.x, hoeheF(p.x, p.z), p.z); a.s = zumWeg(p.x, p.z).s; a.falter.fluss.value.y = [S.schlaf, S.glocke, S.mulde, S.lichtung, S.tor + 14][w.nr]; a.falter.fluss.value.w = o.woge ? 0.13 : [1, 0.5, 0.36, 0.22, 0.24][w.nr];
  if (w.nr > 0) W.x = o.weck ?? 20; if (w.nr > 1) { W.y = 20; a.glocke.taut.value = 1; a.glocke.lauter = true; a.glocke.eis.visible = false; } if (w.nr > 2) { W.z = W.w = 20; BLUETEN.forEach((_, i) => (a.blueten.mitten.value[i].w = 30)); }
  if (o.taut) a.glocke.taut.value = o.taut; if (o.blueten) o.blueten.forEach((t: number, i: number) => { a.blueten.mitten.value[i].w = t; }); if (o.stern) { a.stern.an = true; a.stern.k.value = 1; } if (o.gier !== undefined) w.gier = o.gier;
  if (o.woge !== undefined) { w.phase = 'finale'; a.flug = 0; a.geschichte(0.01, l); for (let t = 0; t < o.woge; t += 0.05) { w.t += 0.05; a.schauer(0.05); a.kamera(0.05); } }
}
