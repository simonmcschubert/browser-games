import { Vector3 } from 'three'; import { Welt } from '../src/welt/welt.ts'; import { Schneefeld } from '../src/welt/schneefeld.ts'; import { Traum } from '../src/welt/traum.ts'; import { Santa } from '../src/welt/santa.ts'; import { Bruch } from '../src/welt/bruch.ts'; import { KITZLIG } from '../src/welt/santaland.ts'; import { Kitzel } from '../src/raetsel.ts';
import { Fellwald } from '../src/welt/fellwald.ts'; import { fell } from './fell.ts';
import { Ohr } from '../src/welt/ohr.ts'; import { S as S3 } from '../src/welt/ohrweg.ts';
import { Erwachen } from '../src/welt/erwachen.ts';
import { pruefe, messe } from './messen.ts';
/** Test pictures without phones, server or real time. */
(window as any).still = async (o: any) => {
  if (o.pruefen || o.messen) {
    let seed = 42;
    Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  }
  const w = new Welt(document.querySelector('canvas')!) as any, a = (await w.bereite(o.fell ? Fellwald : o.erw ? Erwachen : o.ohr ? Ohr : o.santa ? Santa : o.bruch ? Bruch : o.traum ? Traum : Schneefeld)) as any; (window as any).w = w; w.betrete(a); w.schwarz = w.schwarzIst = o.schwarz ?? 0; const n = o.n ?? 4; if (o.t0) w.t = o.t0; if (o.los) w.los(); for (let i = 0; i < n; i++) w.neu('p' + i, i); const l = [...w.leute.values()];
  if (o.los && !o.traum && !o.santa && !o.bruch && !o.erw && !o.ohr && !o.fell) { w.nr = o.nr ?? 0; for (let i = 0; i < w.nr; i++) { const s = a.sterne[i]; s.z = 'getragen'; s.k = 1; s.wer = w.leute.get('p' + (i % n)); s.wer.sterne++; } if (o.phase) w.phase = o.phase; if (o.flog) { a.flog = o.flog; a.wald.baum.front.value = o.front ?? o.flog * 0.13; for (const s of a.sterne) s.z = 'baum'; } if (o.pt) w.phaseT = o.pt; }
  if (o.bei) { l.forEach((p: any, i) => { p.x = o.bei[0] + Math.sin(i * 2.4) * (1.2 + i * 0.35); p.z = o.bei[1] + Math.cos(i * 2.4) * (1.2 + i * 0.35); }); w.mitte.set(o.bei[0], 0, o.bei[1]); }
  if (o.liegt !== undefined) { const s = a.sterne[o.liegt]; s.z = 'liegt'; s.k = 1; s.huepf = 9; } if (o.eis) a.eisT = o.eis; if (o.steine) { a.raetsel.dran = o.steine; a.raetsel.folge.forEach((k: number, i: number) => { if (i < o.steine) a.wald.steine[k].ziel = 1; }); } if (o.nr === 2 && o.ruhe) a.raetsel.ruhe = o.ruhe; if (o.kam) w.kamera = { von: new Vector3(...o.kam.slice(0, 3)), auf: new Vector3(...o.kam.slice(3)) };
  if (o.wach) for (let i = 0; i < o.wach; i++) { const q = a.wale[i]; q.z = 'fliegt'; q.w.front.value = 1.3; q.w.feuer.value = 1; q.w.farbe.value.set('#5fe6e0').lerp(l[i % n].farbe, 0.45); const b = q.a + w.t * 0.16; q.w.o.position.set(Math.sin(b) * 74, 42 + i * 6, -178 + Math.cos(b) * 74); a.stadt.value.setComponent(i, o.stadt ?? 1.05); } if (o.flug !== undefined && !o.ohr) { a.abheben(); for (let i = 0; i < o.flug / 0.04; i++) { a.flug = i * 0.04; a.fliege(0.04); } }
  if (o.gier !== undefined) w.gier = o.gier;
  // Place 5: `spot` is the ticklish spot the group looks for, `lust` how much it has been tickled, `rea` seconds into his answer, `lacht` seconds into the finale.
  if (o.santa && o.los) { a.hub = 0; a.z = 'geht'; a.zt = 9; a.st = o.spot ?? 0; if (!o.bei || o.lust !== undefined) { const q = o.bei ? { x: o.bei[0], z: o.bei[1] } : o.spot === undefined ? { x: 0, z: 86 } : KITZLIG[o.spot]; l.forEach((p: any, i) => { const u = i * 2.4; p.x = q.x + Math.sin(u) * (1 + i * 0.4); p.z = q.z + 2 + Math.cos(u) * (1 + i * 0.3); }); w.mitte.set(q.x, 0, q.z + 2); } if (o.lust !== undefined) { a.kitzel = new Kitzel(); a.kitzel.lust = o.lust; a.z = 'kitzelt'; a.bande.buehne = { ...KITZLIG[a.st], r: 9.5 }; } if (o.rea !== undefined) { a.kitzel = new Kitzel(); a.kitzel.lust = 1; a.z = 'kitzelt'; w.schritt(0.04); for (let i = 0; i < o.rea / 0.05; i++) w.schritt(0.05); } if (o.lacht !== undefined) { a.st = 2; a.kitzel = new Kitzel(); a.kitzel.lust = 1; a.z = 'kitzelt'; w.schritt(0.04); for (let i = 0; i < o.lacht / 0.05; i++) w.schritt(0.05); } }
  // Place 6: `sek` seconds after the picture has melted, `pannen` things already broken, `ende` seconds after the last lever, `zer` how far the picture before has melted.
  if (o.bruch && o.los) { const lauf = (s: number) => { for (let i = 0; i < s / 0.05; i++) w.schritt(0.05); }; if (o.sek !== undefined) { a.zt = 5.4; lauf(o.sek); } if (o.pannen !== undefined) { a.hub = 0; a.z = 'panik'; a.zt = 2; a.elf.o.position.set(4, 0, -1.9); for (let i = 0; i < o.pannen; i++) { a.panne(5); a.ruht = 1; lauf(o.pannen > 8 ? 0.7 : 1.4); } lauf(1.2); } if (o.ende !== undefined) { a.z = 'letzter'; a.zt = 0; lauf(1.5); a.letzter(); lauf(1.2 + o.ende); } }
  // Place 3: `s` is the distance on the way, `da` how much of the story is over (1 wind, 2 bells, 3 to 5 sculptures, 6 owl).
  if (o.ohr && o.los) { const da = o.da ?? 0, s = o.s ?? S3.start, frei = da > 0 ? a.klaenge[0] : null; if (frei) frei.wach = true; if (da > 1) { a.klaenge[1].wach = a.offen = true; a.irisZu = 1; for (const g of a.glocken) g.z = 'da'; } a.beine.forEach((b: any, i: number) => { if (da > i + 2) { b.z = 'ruht'; b.a = -0.21; b.t = 20; } }); if (da > 5) a.klaenge[2].wach = true; l.forEach((p: any, i) => { const q = a.punkt(s - Math.floor(i / 2) * 1.5, (i % 2 ? 1 : -1) * (0.9 + (i % 3) * 0.3)); p.x = q.x; p.z = q.z; a.wo.set(p, s); }); a.sg = s; w.mitte.copy(a.punkt(s, 0)); a.front.value = s + 9; for (const k of a.klaenge) if (k.wach) k.versetze(a.punkt(Math.min(S3.ende, s + 9), 0).setY(w.mitte.y + 4)); a.fernT = 99; if (o.welle !== undefined) a.welle(o.welle, s - 8, 1.5, 9, 120); if (o.kippt !== undefined) { const b = a.beine[o.kippt]; b.z = 'kippt'; b.v = b.a; b.t = o.kt ?? 3; } if (o.flug !== undefined) { w.phase = 'finale'; a.flug = Math.max(0, o.flug - (o.t ?? 2)); } }
  // Puzzles: `lied` [whale, notes played], everybody below a bell; `ringt` how often all bells have sounded together.
  if (o.lied) { const [i, n] = o.lied, c = a.lieder[i]; c.an = true; c.l.n = n; w.schritt(0.01); a.stationen.forEach((s: any) => { s.wer.x = s.x; s.wer.z = s.z; }); w.mitte.copy(a.zielOrt()); }
  if (o.ringt !== undefined) { a.klaenge[1].wach = true; for (const g of a.glocken) g.z = 'da'; a.offenT = 0.01; a.gleich.mal = o.ringt; a.gleich.zeit = 13; a.irisZu = o.ringt * 0.2; a.klaenge[1].versetze(a.punkt(S3.iris - 5, 0).setY(w.mitte.y + 4)); }
  if (o.q) w.q = o.q;
  if (o.schmilzt) { const alt = w.ort; w.groesse(); for (let i = 0; i < 20; i++) w.schritt(0.04); const b = (await w.bereite(Bruch)) as any; w.betrete(b); void alt; for (let i = 0; i < o.schmilzt / 0.04; i++) w.schritt(0.04); w.male(); w.gl.getContext().finish(); return { zer: w.zer }; }
  if (o.erw) { const lauf = (s: number) => { for (let i = 0; i < s / 0.05; i++) w.schritt(0.05); }; if (o.auge !== undefined) { w.phaseT = 30; a.augeT = Math.max(0, o.auge - 6); lauf(Math.min(6, o.auge)); } if (o.krone !== undefined) { a.aufKrone(); a.kroneT = o.krone; lauf(3); a.plaetze.slice(0, o.an ?? 0).forEach((s: any) => { s.wer.x = s.x; s.wer.z = s.z; }); lauf(o.an ? 4 : 1); if (o.fin !== undefined) { a.finT = Math.min(o.fin, 38.5); w.phase = 'finale'; if (o.fin > 38.5) { lauf(0.4); a.finT = o.fin; } } } }
  if (o.fell) fell(w, a, l, o);
  // Guests: `mann` puts the snowman there, `stelzen` sends so many of them along the horizon, `kommt` calls the centipede or the snowman with moons. `t` says how long ago.
  if (o.mann) Object.assign(a.gast.m, { x: o.mann[0], z: o.mann[1], da: true, dreh: Math.atan2(w.mitte.x - o.mann[0], w.mitte.z - o.mann[1]), pose: o.pose ?? 'ruhe' }); if (o.stelzen) { w.schritt(0.04); a.stelzen.ziehe(o.stelzen, o.fern ?? 128); } if (o.kommt) a[o.kommt].komm();
  // `ruft` [seconds ago, traveller, traveller, …]: these have just touched their phone.
  w.groesse(); const T = o.t ?? 2; for (let i = 0; i < T / 0.04; i++) { if (o.ruft && i === Math.round((T - o.ruft[0]) / 0.04)) for (const j of o.ruft.slice(1)) (l[j] as any).ring.rufe(); if (o.vor) l.forEach((p: any) => { const g = w.gier, z = a.zielOrt(), dx = z.x - p.x, dz = z.z - p.z, q = Math.hypot(dx, dz) || 1; p.ix = ((dx * Math.cos(g) + dz * Math.sin(g)) / q) * o.vor; p.iz = ((-dx * Math.sin(g) + dz * Math.cos(g)) / q) * o.vor; }); if (o.geh) l.forEach((p: any, j) => { p.ix = o.geh[0] + Math.sin(j * 3) * 0.1; p.iz = o.geh[1]; }); w.schritt(0.04); if (i % 10 === 9 && !o.ohr && !o.pruefen) a.vorher(w.gl); }
  if (o.messen) return messe(w.gl, () => w.male(), o.messen);
  if (o.pruefen) {
    // A mirror can outsize a small test picture by two orders of magnitude.
    a.szene.traverse((q: any) => {
      const target = q.getRenderTarget?.();
      if (q.isReflector && target.width > innerWidth) target.setSize(innerWidth, innerHeight);
    });
    // Observe the real pass chain without changing bloom or the screen image.
    const draw = w.pass.render.bind(w.pass);
    let result: ReturnType<typeof pruefe> | undefined;
    w.pass.render = (...args: any[]) => {
      draw(...args);
      result = pruefe(w.gl, w.comp.readBuffer);
    };
    w.male();
    w.pass.render = draw;
    if (!result) throw new Error('No scene pass');
    return result;
  }
  const t = performance.now(); w.male(); w.gl.getContext().finish(); return { ruf: w.gl.info.render.calls, ms: Math.round(performance.now() - t), nr: w.nr, phase: w.phase, m: w.mitte.toArray().map((x: number) => +x.toFixed(1)) };
};
