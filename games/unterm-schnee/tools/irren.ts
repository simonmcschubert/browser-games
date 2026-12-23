import { Welt } from '../src/welt/welt.ts'; import { Fellwald } from '../src/welt/fellwald.ts';
/** People who wander off in place 2, with the real rules but without pictures. First everybody strays, then they walk to the next thing (with 8 people one of them never does). Reports how long each part of the story took from there, or where somebody got stuck. */
(window as any).irren = async (n: number, saat: number) => {
  const w = new Welt(document.querySelector('canvas')!) as any, a = (await w.bereite(Fellwald)) as any; let r = saat * 7919 + 1; Math.random = () => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  w.betrete(a); for (let i = 0; i < n; i++) w.neu('p' + i, i); w.los(); const l = [...w.leute.values()] as any[], kopf = l.map(() => ({ t: 0, art: 'irrt', x: 0, z: 0 })), dt = 0.05, dauer: string[] = []; let nr = -1, seit = 0, irrt = 0, t = 0, weit = 0, fest: any = null; const alt = l.map(() => ({ x: 0, z: 0, t: 0 }));
  for (; t < 5400 && !w.fertig; t += dt) {
    if (w.nr !== nr) { if (nr >= 0) dauer.push(`${nr}:${Math.round(Math.max(0, seit - irrt))}s`); nr = w.nr; seit = 0; irrt = [40, 70, 90, 60, 50][nr] * (0.3 + Math.random()) * (saat % 3 ? 1 : 5); alt.forEach((q) => (q.t = t)); } seit += dt; if (a.flug >= 0 && a.flug < 70) seit = Math.min(seit, irrt); const heim = seit > irrt, z = w.ort.zielOrt();
    l.forEach((p, i) => { const k = kopf[i]; if ((k.t -= dt) <= 0) { const q = Math.random(), b = Math.random() * 6.283; k.art = q < 0.45 ? 'irrt' : q < 0.6 ? 'stur' : q < 0.88 ? 'ziel' : 'steht'; k.t = k.art === 'stur' ? 15 + Math.random() * 25 : 1 + Math.random() * 8; k.x = k.art === 'steht' ? 0 : Math.sin(b); k.z = k.art === 'steht' ? 0 : Math.cos(b); }
      const mit = heim && (n < 3 || i < n - 1); let x = k.x, y = k.z; const dx = z.x - p.x, dz = z.z - p.z, d = Math.hypot(dx, dz); if (mit || k.art === 'ziel') { x = d < 1 ? 0 : dx / d; y = d < 1 ? 0 : dz / d; } const c = Math.cos(w.gier), s = Math.sin(w.gier); p.ix = x * c + y * s; p.iz = -x * s + y * c;
      weit = Math.max(weit, Math.hypot(p.x, p.z)); const q = alt[i]; if (!mit || d < 9 || Math.hypot(p.x - q.x, p.z - q.z) > 1.5) { q.x = p.x; q.z = p.z; q.t = t; } else if (t - q.t > 20 && !fest) fest = { wer: i, nr, x: +p.x.toFixed(1), z: +p.z.toFixed(1), ziel: [+z.x.toFixed(1), +z.z.toFixed(1)], s: Math.round(a.s) }; });
    if (heim && seit - irrt > 200) return { n, saat, FEST: 'part ' + nr, dauer, fest, l: l.map((p) => [Math.round(p.x), Math.round(p.z)]), s: Math.round(a.s), z: [z.x, z.z] }; w.schritt(dt);
  }
  return { n, saat, fertig: w.fertig, minuten: +(t / 60).toFixed(1), dauer: dauer.join(' '), weit: Math.round(weit), fest };
};
