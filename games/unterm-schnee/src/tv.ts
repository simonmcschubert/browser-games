import { renderSVG } from 'uqr';
import type { Bild, VomHandy } from './regeln.ts';
import { ATEM_S, FARBEN, FELL, SEE } from './regeln.ts';
import { anHandy, melde, verbinde } from './netz.ts';
import { Welt, type Ort, type OrtKlasse, type Person } from './welt/welt.ts';
import { Schneefeld } from './welt/schneefeld.ts';
import { Fellwald } from './welt/fellwald.ts';
import { Traum } from './welt/traum.ts';
import { Santa, SANTA_TON } from './welt/santa.ts';
import { Bruch, BRUCH_TON } from './welt/bruch.ts';
import { WESEN_TON } from './welt/wesen.ts';
import { Ohr, OHR_TON } from './welt/ohr.ts';
import { S as S3 } from './welt/ohrweg.ts';
import { Erwachen } from './welt/erwachen.ts';
import * as ton from './ton.ts';
/** The TV runs the whole game. Phones only steer. */
const $ = (id: string) => document.getElementById(id)!, frag = new URLSearchParams(location.search), TEST = Number(frag.get('test')) || 0, KENN = 'unterm-schnee-raum'; document.body.classList.add('tor');
let welt: Welt; const los = $('los') as HTMLButtonElement;
try { welt = new Welt($('welt') as HTMLCanvasElement, frag.has('leicht')); } catch (e) { melde('3D auf dem Fernseher', e); $('satz').textContent = 'This browser cannot show 3D. Please use Chrome, Edge or Firefox on a laptop.'; los.remove(); throw e; }
/** The journey in order. ?ort=4 starts at a later place, for tests. */
const REISE: [string, OrtKlasse, RegExp][] = [['1', Schneefeld, /^(m1|a-(wind|eis|fell)|kugel|schnee|schauer|eis-|schritt-[1-9]|schritt-eis|stern)/],
  ['2', Fellwald, /^(m2|a2|2)-/],
  ['3', Ohr, /^(m3|a3|3-|schritt-[1-9]|schritt-stein)/],
  ['4', Traum, /^(m4|a-(traum|glocken)|wal|wasser|fenster-|auftauchen|drehung)/], ['5', Santa, /^m?s-/],
  ['6', Bruch, /^m?b-|^s-klein-schrei/],
  ['7', Erwachen, /^(6-|m6-|a6-|a-(wind|fell)|kugel|schnee|schritt-[1-9])/]], IMMER = /^(laterne-an|stern-nimm|atem|stein-klang)$|^[lk]-/; let hier = Math.max(0, REISE.findIndex(([n]) => n === frag.get('ort'))), weiter: Promise<Ort> | null = null;
const handys = new Map<string, { id: string; nr: number; da: boolean; p: Person; alt: string; wal?: boolean }>(); let code = '', laden: Promise<void> | null = null, laeuft = false, pausiert = false;
/** The start and every new place wait for players. `offen`: the code is on the TV and a phone can set off. `knopf`: what its button says. */
let offen = true, knopf: 'Set off' | 'Go on' = 'Set off'; const nummern = new Map<string, number>();
const lade = () => (laden ??= welt.bereite(REISE[hier][1], (k) => los.style.setProperty('--k', String(k))).then((o) => welt.betrete(o))); lade().catch((e) => { melde('Laden', e); laden = null; $('satz').textContent = 'Loading did not work. Please reload the page.'; });

/** The next place is built while everybody is still walking through this one. */
function voraus() { const n = REISE[hier + 1]; if (n && !weiter) { ton.hole(n[2]); weiter = welt.bereite(n[1]); weiter.catch((e) => { melde('Naechster Ort', e); weiter = null; }); } }
async function naechster() { const n = REISE[hier + 1]; if (!n) { (window as any).fertig = true; return; } const w = Date.now(); voraus(); try { const o = await weiter!; if (!n[1].schmilzt) await new Promise((r) => setTimeout(r, Math.max(0, (TEST ? 200 : 2600) - (Date.now() - w)))); hier++; adresse(REISE[hier][0]); weiter = null; offen = false; knopf = 'Go on'; raeume(); welt.betrete(o); ton.vergiss((k) => IMMER.test(k) || REISE[hier][2].test(k)); setTimeout(voraus, TEST ? 0 : 8000); welt.groesse(); vor = performance.now(); welt.schwarz = 0; ton.lautstaerke(1, 1.5); zeig(); klangbild(); } catch (e) { melde('Naechster Ort', e); setTimeout(naechster, 3000); } }
/** Whoever has left makes room and can come back later. */
function raeume() { for (const h of [...handys.values()]) if (!h.da) { handys.delete(h.id); welt.weg(h.id); } }
/** The new place is on the TV: now it shows the code and waits. */
function oeffne() { offen = true; raeume(); $('lobby').classList.remove('weg'); zeig(); }
function aufbruch() { welt.los(); setTimeout(voraus, TEST ? 0 : 6000); $('lobby').classList.add('weg'); }
/** The address remembers the place: going back or reloading after an exit by mistake starts there again. */
function adresse(ort: string) { const u = new URL(location.href); u.searchParams.set('ort', ort); history.replaceState(null, '', u); }
/** Timers that wait while the game is paused. */
interface Uhr { ms: number; f: () => void }
const uhren = new Set<Uhr>(), nach = (f: () => void, ms: number) => { const u = { ms, f }; uhren.add(u); return u; };
function pause() { if (!laeuft || (welt.phase === 'lobby' && !pausiert)) return; pausiert = !pausiert; $('pause').hidden = !pausiert; ton.pause(pausiert); for (const h of handys.values()) if (h.da) anHandy(h.id, { b: 'pause', an: pausiert }); }
/** The third whale leaves the TV and swims across the phones, one after the other, until somebody touches it. */
let walUhr: Uhr[] = []; const walStopp = () => { walUhr.forEach((u) => uhren.delete(u)); walUhr = []; };
function walLos() {
  const l = [...handys.values()].filter((h) => h.da).sort((a, b) => a.nr - b.nr), takt = 2600, runde = Math.max(l.length * takt, 5200) + 900; walStopp();
  for (let r = 0; r < 3; r++) l.forEach((h, i) => { const t = r * runde + i * takt; walUhr.push(nach(() => { if (!h.da) return; h.wal = true; anHandy(h.id, { b: 'wal', hell: false }); ton.klang('wal-ruf-3', 0.25, { rate: 1.25, echo: 0.9 }); }, t), nach(() => { h.wal = false; h.alt = ''; zeig(); }, t + 5300)); });
  walUhr.push(nach(() => walZu(null), 3 * runde + 600));
}
function walZu(h: { id: string; p: Person; wal?: boolean } | null) { const o = welt.ort; if (!(o instanceof Traum) || o.wale[2].z !== 'handy') return; walStopp(); for (const x of handys.values()) { x.alt = ''; x.wal = x === h; } if (h) { anHandy(h.id, { b: 'wal', hell: true }); ton.klang('wal-licht', 1); nach(() => { h.wal = false; zeig(); }, 3400); } zeig(); nach(() => o.walZurueck(h?.p ?? null), h ? 1500 : 0); }
/** A phone that holds a piece of the puzzle shows it. A sign keeps the lantern and its stars, bells and rings replace them. */
function stueck(p: Person, b: Bild): Bild { const s = welt.phase === 'lobby' ? null : welt.ort.stueck?.(p); return !s ? b : 'z' in s ? { ...b, ...s } as Bild : s; }
function bildFuer(h: { nr: number; p: Person }): Bild { return welt.phase === 'ende' ? (welt.ort instanceof Erwachen ? { b: 'stern', c: FARBEN[h.nr] } : { b: 'dunkel' }) : stueck(h.p, { b: 'laterne', c: FARBEN[h.nr], los: welt.phase === 'lobby' && offen ? knopf : '', an: true, stern: h.p.sterne }); }
function zeig() { for (const h of handys.values()) { if (!h.da || h.wal) continue; const b = bildFuer(h), s = JSON.stringify(b); if (s !== h.alt) { h.alt = s; anHandy(h.id, b); } } $('tun').textContent = [...handys.values()].some((h) => h.da) ? `Everyone here? Tap “${knopf}” on one phone.` : 'Scan with your phone'; }
function kommt(id: string) {
  let h = handys.get(id); if (!h) { const nr = [nummern.get(id) ?? 0, 0, 1, 2, 3, 4, 5, 6, 7].find((n) => ![...handys.values()].some((x) => x.nr === n && x.da)) ?? 0; for (const [k, x] of handys) if (x.nr === nr) { handys.delete(k); welt.weg(k); } h = { id, nr, da: true, p: welt.neu(id, nr), alt: '' }; handys.set(id, h); nummern.set(id, nr); ton.klang('laterne-an', 0.8); } else if (!h.da) ton.klang('laterne-an', 0.6);
  h.da = h.p.da = true; welt.hier(h.p); h.alt = ''; zeig(); anHandy(id, { b: 'pause', an: pausiert });
}
function geht(id: string) { const h = handys.get(id); if (!h) return; h.da = false; welt.schlaeft(h.p); if (welt.phase === 'lobby') { handys.delete(id); welt.weg(id); } zeig(); }
function vom(id: string, m: VomHandy) { const h = handys.get(id); if (!h) return; if (m.k === 'joy') { h.p.ix = Math.max(-1, Math.min(1, +m.x || 0)); h.p.iz = Math.max(-1, Math.min(1, +m.y || 0)); } else if (m.k === 'hier') { if (!pausiert) welt.hier(h.p); } else if (m.k === 'wal') { if (!pausiert) walZu(h); } else if (m.k === 'laeut' || m.k === 'kitzel') { if (!pausiert && Number.isFinite(m.i) && (m.k === 'laeut' || Number.isFinite(m.w))) welt.ort.vom?.(h.p, m); } else if (m.k === 'hebel') { if (!pausiert) { welt.ort.vom?.(h.p, m); zeig(); } } else if (m.k === 'los' && welt.phase === 'lobby' && offen) { aufbruch(); ton.klang('stern-nimm', 0.4); } }

const seite = (x?: number) => (x === undefined ? 0 : Math.max(-0.7, Math.min(0.7, (x - welt.mitte.x) / 16))); let kn = 0, letzte = 0;
welt.on = (e, a = 0, _wer, x) => {
  const s = { seite: seite(x) };
  if (e === 'ohr') { const [n, v, o] = OHR_TON[a]; ton.klang(n, v, { ...s, ...o }); } else if (e === 'ohrtritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang((a ? 'schritt-stein-' : 'schritt-') + (1 + (kn++ % 6)), a ? 0.15 : 0.24, { ...s, rate: 0.94 + Math.random() * 0.14, echo: a ? 0.55 : 0.2 }); }
  if (e === 'wesen') { const [n, v, o] = WESEN_TON[a]; ton.klang(n, v, { ...s, ...o }); }
  if (e === 'kugel') ton.klang('kugel-' + (a + 1), 0.34, { ...s, echo: 0.8 }); else if (e === 'schritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; if (a) ton.klang('schritt-eis-' + (1 + (kn++ % 3)), 0.35, { ...s, rate: 0.92 + Math.random() * 0.16 }); else ton.klang('schritt-' + (1 + (kn++ % 6)), 0.26, { ...s, rate: 0.9 + Math.random() * 0.2, echo: 0.05 }); }
  else if (e === 'stein') ton.klang('stein-klang', 0.7, { rate: [1, 1.1225, 1.1892, 1.3348, 1.4983, 1.7818, 2][a % 7] * 0.75 }); else if (e === 'steinFalsch') { ton.klang('stein-klang', 0.35, { ...s, rate: 0.3, echo: 0.2 }); ton.klang('schnee-faellt', 0.3, s); } else if (e === 'schnee') ton.klang('schnee-faellt', 0.35, { ...s, abstand: 0.4 }); else if (e === 'faellt') ton.klang('stern-faellt', 0.9, s); else if (e === 'nimm') { ton.klang('stern-nimm', 0.8, s); zeig(); } else if (e === 'puls') ton.klang('stern-baum', 0.32, { rate: 0.6 }); else if (e === 'schauer') ton.klang('schauer', 1, s); else if (e === 'eislicht') { ton.klang('eis-licht', 1); nach(() => ton.klang('eis-licht', 0.7, { rate: 0.8 }), 6500); } else if (e === 'baum') { ton.klang('stern-baum', 0.9); zeig(); }
  else if (e === 'finale') ton.klang('m1-baum', 1, { echo: 0 }); else if (e === 'ende') { zeig(); if (!REISE[hier + 1]?.[1].schmilzt) ton.lautstaerke(0, 1.2); void naechster(); }
  else if (e === 'wasser') { const n = performance.now(); if (n - letzte < 70) return; letzte = n; ton.klang('wasser-' + (1 + (kn++ % 6)), 0.2, { ...s, rate: 0.82 + Math.random() * 0.16, echo: 0.5 }); } else if (e === 'glocke') ton.klang('stein-klang', 0.8, { ...s, rate: [1, 1.1225, 1.2599, 1.4983, 1.6818, 2, 2.2449][a % 7] * 0.42, echo: 0.9 });
  else if (e === 'liedton') ton.klang('stein-klang', x === undefined ? 0.5 : 0.9, { ...s, rate: 2 ** (a / 12) * 0.75, echo: 0.8 }); else if (e === 'dumpf') ton.klang('3-glocke-' + (1 + (a % 5)), 0.12, { ...s, rate: 0.5, echo: 0.1 });
  else if (e === 'walSchlaf') ton.klang('wal-schlaf', 0.55, { ...s, echo: 0.5 }); else if (e === 'walLicht') { ton.klang('wal-licht', 1, s); ton.klang('laterne-an', 0.8, s); } else if (e === 'walRuf') ton.klang('wal-ruf-' + (a + 1), 0.85, { ...s, echo: 0.7 }); else if (e === 'walHandy') { ton.klang('wal-taucht', 0.8, { seite: 0.7 }); walLos(); } else if (e === 'walKommt') ton.klang('wal-ruf-3', 1, { seite: -0.6, echo: 0.8 });
  else if (e === 'fenster') ton.klang('fenster-' + (a + 1), 0.3, { echo: 0.8, seite: Math.random() - 0.5 }); else if (e === 'taucht') { ton.klang('auftauchen', 1); ton.klang('m4-flug', 1, { echo: 0 }); } else if (e === 'dreht') ton.klang('drehung', 0.8);
  else if (e === 'tritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang('schritt-stein-' + (1 + (kn++ % 6)), 0.26, { ...s, rate: 0.92 + Math.random() * 0.16, echo: 0.6 }); }
  // Place 5, Santa
  else if (e === 'santa') { const [n, v, o] = SANTA_TON[a]; ton.klang(n, v, { ...s, ...o }); } else if (e === 'santaTritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang('s-schritt-' + (1 + (kn++ % 6)), 0.3, { ...s, rate: 0.9 + Math.random() * 0.2, echo: 0.05 }); } else if (e === 'santaRuf') { if (a === 0) ton.klang('s-klein-' + (1 + Math.floor(Math.random() * 6)), 0.3, { ...s, rate: 0.95 + Math.random() * 0.25, echo: 0.4 }); else if (a === 1) ton.klang('s-klein-schrei', 0.5, { ...s, abstand: 1.5 }); else ton.klang('s-klein-' + (1 + (kn++ % 6)), 0.45, { ...s, rate: 1.3 }); }
  else if (e === 'santaKitzel') { ton.klang('s-kitzel-' + (1 + (kn++ % 4)), a ? 0.7 : 0.4, { ...s, rate: a ? 1.35 : 0.9 + Math.random() * 0.25, abstand: a ? 0 : 0.12 }); if (a || Math.random() < 0.15) ton.klang('s-kichern-' + (1 + Math.floor(Math.random() * 4)), 0.3, { abstand: 1.2, echo: 0.4 }); } else if (e === 'santaKichern') ton.klang('s-kichern-' + (1 + a * 2), 0.95, { echo: 0.5 }); else if (e === 'santaHo') ton.klang('s-ho-' + (a + 1), 0.95, { echo: 0.6 }); else if (e === 'finale5') zeig();
  // Place 6, the game breaks
  else if (e === 'bruch') { const [n, v, o] = BRUCH_TON[a]; ton.klang(n, v, { ...s, ...o }); } else if (e === 'bruchTritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang('b-schritt-' + (1 + (kn++ % 6)), 0.35, { ...s, rate: 0.9 + Math.random() * 0.2, echo: 0.25 }); } else if (e === 'bruchKurbel') ton.klang('b-kurbel', 0.35, { ...s, abstand: 1.6 }); else if (e === 'bruchPanne') zeig(); else if (e === 'bruchStill') { ton.nur(/^$/); klangbild(); zeig(); }
  // Place 2, the forest
  else if (e === 'schrittF') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang('2-schritt-' + (1 + (kn++ % 6)), 0.24, { ...s, rate: 0.9 + Math.random() * 0.2, echo: 0.05 }); } else if (e === 'streif') ton.klang('2-streif-' + (1 + (kn++ % 4)), 0.10 + a * 0.16, { ...s, rate: 0.85 + Math.random() * 0.3, abstand: 0.9 }); else if (e === 'schneeF') ton.klang('2-schnee', 0.22, { ...s, abstand: 2.5, rate: 0.9 + Math.random() * 0.2 }); else if (e === 'weckt') ton.klang('2-weckt', a ? 0.6 : 0.9, s);
  else if (e === 'eisF') ton.klang('2-eis', 0.8, s); else if (e === 'glockeF') { ton.klang('2-glocke', 1, { echo: 0.5 }); ton.klang('2-schnee', 0.6); nach(() => ton.klang('2-weckt', 0.6), 900); } else if (e === 'samen') { ton.klang('2-samen-' + (1 + (a % 3)), 0.85, { ...s, echo: 0.6 }); nach(() => ton.klang('2-glocke', 0.13, { ...s, rate: [1.5, 1.682, 2][a % 3], echo: 0.9 }), 700); } else if (e === 'glasF') ton.klang('2-kugel-' + (1 + (a % 4)), 0.4, { ...s, echo: 0.8 }); else if (e === 'sternF') ton.klang('2-stern', 0.8, s); else if (e === 'warmF') ton.klang('2-samen-1', 0.35, { rate: 0.5, echo: 0.9 }); else if (e === 'finaleF') ton.klang('m2-schauer', 1, { echo: 0 }); else if (e === 'woge') ton.klang('2-woge', 0.75, { echo: 0.3 });
  else erwacht(e, a, s);
};
/** Sounds of the last place. When it is over nothing goes dark: picture and music stay as long as the group wants. */
function erwacht(e: string, a: number, s: { seite: number }) {
  if (e === 'warm') ton.klang('6-atem', 0.5, { echo: 0.6 }); else if (e === 'bebt') ton.klang('6-erhebt', 0.5, { rate: 0.8 }); else if (e === 'auge6') ton.klang('m6-auge', 1, { echo: 0 }); else if (e === 'lawine') ton.klang('6-lawine', a ? 1 : 0.6); else if (e === 'lid') ton.klang('6-lid', 0.9); else if (e === 'atem6') ton.klang('6-atem', 0.8, { echo: 0.5 });
  else if (e === 'erhebt') ton.klang('6-erhebt', 1); else if (e === 'stege') ton.klang('stein-klang', 0.6, { rate: 0.5, echo: 0.9 }); else if (e === 'zuend6') ton.klang('laterne-an', 0.8, s); else if (e === 'stern6') ton.klang('6-stern', 0.6, { ...s, rate: [1, 1.1225, 1.2599, 1.4983, 1.6818, 2, 2.2449, 2.5198][a % 8] * 0.75, echo: 0.8 });
  else if (e === 'tritt6') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang('6-tritt-' + (1 + (kn++ % 5)), 0.3, { ...s, rate: 0.92 + Math.random() * 0.16, echo: 0.3 }); } else if (e === 'finale6') { zeig(); ton.klang('m6-finale', 1, { echo: 0 }); } else if (e === 'riese') ton.klang('6-riese-' + (a + 1), 0.8, { echo: 0.5 }); else if (e === 'ruf') ton.klang('6-ruf', 0.7, { echo: 0.6 }); else if (e === 'bleibt') { zeig(); (window as any).fertig = true; }
}
/** Which layers of music and wind are heard depends on place and progress. */
function klangbild() {
  if (welt.ort instanceof Fellwald) { const o = welt.ort, z = o.laut(); ton.nur(/^(m2|a2)-/); ton.schleife('m2-wald', z.fin ? 0 : 0.44, z.fin ? 1 : 3); ton.schleife('m2-schwarm', !z.fin && welt.nr > 0 ? 0.34 : 0, z.fin ? 1 : 4); ton.schleife('m2-tiefe', !z.fin && welt.nr > 1 ? 0.34 : 0, z.fin ? 1 : 4); ton.schleife('a2-halme', z.fin ? 0.05 : 0.26); ton.schleife('a2-falter', z.fin || !welt.nr ? 0.04 : 0.16); ton.schleife('a2-summen', z.tor * 0.09, 2); return; }
  if (welt.ort instanceof Ohr) { const o = welt.ort, fin = welt.phase === 'finale' || welt.phase === 'ende', da = o.klaenge.filter((k) => k.wach).length, s = fin ? 0.8 : 3; ton.nur(/^(m3|a3)-/); ton.schleife('m3-raum', fin ? 0 : 0.42, s); ton.schleife('m3-licht', !fin && da > 0 ? 0.34 : 0, s); ton.schleife('m3-chor', !fin && da > 1 ? 0.30 : 0, s); ton.schleife('a3-gang', fin ? 0 : 0.24, s); ton.schleife('a3-halle', !fin && o.sg > S3.tor ? 0.24 : 0, s); return; }
  if (welt.ort instanceof Traum) { const o = welt.ort, flug = welt.phase === 'finale' || welt.phase === 'ende', an = o.wale.filter((q) => q.z !== 'schlaeft').length, hell = o.hell(); ton.nur(/^(m4|a)-/); const singt = o.singt !== null; ton.schleife('m4-wasser', flug ? 0 : singt ? 0.14 : 0.42, singt ? 1.2 : 3); ton.schleife('m4-lied', !flug && an > 0 ? (singt ? 0.08 : 0.36) : 0, singt ? 1.2 : 4); ton.schleife('m4-stadt', flug ? 0 : Math.round(hell * 6) * 0.06, 4); ton.schleife('a-traum', flug ? 0.12 : 0.24); ton.schleife('a-glocken', flug ? 0 : hell > 0.3 ? 0.2 : 0.07, 3); return; }
  if (welt.ort instanceof Santa) { const o = welt.ort, fin = o.f >= 0, s = fin ? 0.5 : 3; ton.nur(/^ms-/); ton.schleife('ms-schlaf', fin ? 0 : 0.42, s); ton.schleife('ms-urwald', fin || o.z === 'faellt' ? 0 : o.st < 2 ? 0.4 : 0.16, s); ton.schleife('ms-kitzel', !fin && (o.z === 'kitzelt' || o.z === 'reagiert') ? 0.46 : 0, fin ? 0.5 : 1.2); return; }
  if (welt.ort instanceof Bruch) { const o = welt.ort, wild = o.z === 'panik' || o.z === 'letzter'; ton.nur(/^mb-/); ton.schleife('mb-kurbel', o.z === 'kurbelt' || o.z === 'faellt' ? 0.45 : 0, o.z === 'merkt' ? 0.15 : 1.5); ton.schleife('mb-chaos', wild ? 0.5 : 0, wild ? 0.4 : 0.05); return; }
  if (welt.ort instanceof Erwachen) { const o = welt.ort, auge = o.akt === 'feld' && o.augeT > 1, fin = o.finT >= 0; ton.nur(/^(m6|a6?)-/); ton.schleife('m6-nacht', o.akt === 'feld' && !auge ? 0.4 : 0, auge ? 1.2 : 3); ton.schleife('m6-krone', o.akt === 'krone' && !fin ? 0.4 : 0, fin ? 0.6 : 2); ton.schleife('m6-morgen', o.finT > 114 ? 0.42 : 0, 3); ton.schleife('a-wind', o.akt === 'krone' ? 0 : auge ? 0.06 : fin ? 0.09 : 0.2); ton.schleife('a-fell', o.akt === 'feld' && !auge && welt.phaseT < 25 ? 0.3 : 0); ton.schleife('a6-hoehe', o.akt === 'krone' ? (fin ? 0.16 : 0.34) : 0, 2); return; }
  ton.nur(/^(m1|a)-/); const m = welt.mitte, f = welt.phase, fin = f === 'finale' || f === 'ende', nah = (o: { x: number; z: number; r: number }) => Math.max(0, 1 - Math.max(0, Math.hypot(m.x - o.x, m.z - o.z) - o.r) / 14); ton.schleife('m1-weite', fin ? 0.0 : f === 'lobby' ? 0.34 : 0.42, 3); ton.schleife('m1-licht', !fin && welt.nr >= 1 ? 0.34 : 0, 4); ton.schleife('m1-chor', !fin && welt.nr >= 3 ? 0.3 : 0, 5);
  ton.schleife('a-wind', fin ? 0.1 : 0.22); ton.schleife('a-eis', Math.round(nah(SEE) * 6) * 0.08); ton.schleife('a-fell', Math.round(nah(FELL) * 6) * 0.08);
}
let atem = -1, vor = 0, uhr = 0, bote = 0;
function bild(jetzt: number) {
  requestAnimationFrame(bild); const ms = jetzt - vor; vor = jetzt; if (ms <= 0 || !laeuft || pausiert) return; for (const u of uhren) if ((u.ms -= ms) <= 0) { uhren.delete(u); u.f(); } let dt = Math.min(0.1, ms / 1000) * (TEST || 1); while (dt > 0.0005) { const d = Math.min(0.05, dt); welt.schritt(d); dt -= d; } if (!offen && welt.phase === 'lobby' && welt.zer > 1.5 && welt.schwarzIst === 0) oeffne(); if ((bote += ms) > 120) { bote = 0; zeig(); }
  const a = Math.floor(welt.t / ATEM_S); if (a !== atem) { atem = a; if (!(welt.ort instanceof Santa) && !(welt.ort instanceof Bruch) && !(welt.ort instanceof Erwachen && (welt.ort.augeT > 0 || welt.ort.akt !== 'feld'))) ton.klang('atem', welt.ort instanceof Traum ? 0.22 : 0.75 + Math.min(1, welt.tiefe - 1) * 0.5, { echo: 0 }); } if ((uhr += ms) > 400) { uhr = 0; klangbild(); } welt.male(document.hidden ? 0 : ms);
}
los.addEventListener('click', async () => {
  if (los.disabled) return; los.disabled = true; ton.start(); ton.hole(IMMER); ton.hole(REISE[hier][2]); if (!TEST) document.documentElement.requestFullscreen?.().then(() => (navigator as any).keyboard?.lock?.(['Escape'])).catch(() => {}); // Without the lock, the first Esc only leaves full screen.
  try { void (navigator as any).wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ }
  try { await lade(); code = sessionStorage.getItem(KENN) ?? ''; if (!code) { const r = await fetch('/api/schnee/raum', { method: 'POST' }); if (!r.ok) throw new Error('Raum ' + r.status); code = ((await r.json()) as any).code; sessionStorage.setItem(KENN, code); } } catch (e) { melde('Raum', e); los.disabled = false; $('satz').textContent = 'No connection to the game. Please try again.'; return; }
  const link = new URL('handy#' + code, location.href.split('?')[0]).href, svg = renderSVG(link, { border: 1 }); $('qr').innerHTML = $('mini').innerHTML = svg; welt.groesse(); addEventListener('resize', () => { welt.groesse(); if (pausiert) welt.male(); }); vor = performance.now(); laeuft = true; welt.schwarz = 0; requestAnimationFrame(bild); $('tor').classList.add('weg'); document.body.classList.remove('tor'); setTimeout(() => $('lobby').classList.remove('weg'), TEST ? 0 : 2600);
  verbinde(code, 'tv=1', (m) => { if (m.t === 'alle') m.ids.forEach(kommt); else if (m.t === 'da') kommt(m.id); else if (m.t === 'weg') geht(m.id); else if (m.t === 'h') vom(m.id, m.m); }, (s) => { $('netz').hidden = s === 'ok'; if (s === 'kein-raum') { sessionStorage.removeItem(KENN); location.reload(); } });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && laeuft) try { void (navigator as any).wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ } });
addEventListener('keydown', (e) => { if (e.repeat) return; if (e.key === 'Escape') { location.href = laeuft ? location.pathname : '../'; return; } if (!laeuft) return; if (e.key === ' ') { e.preventDefault(); pause(); } if (pausiert) return; if (e.key === 'n') { if (welt.phase === 'lobby') aufbruch(); else welt.weiter(); zeig(); } if (e.key === 'q') $('mini').hidden = !$('mini').hidden; if (e.key === 'R') { adresse('1'); sessionStorage.removeItem(KENN); location.reload(); } });
addEventListener('error', (e) => melde('Fernseher', e.message)); setInterval(() => { if (laeuft) zeig(); }, 1500);
(window as any).spiel = { welt, handys, get code() { return code; } };
