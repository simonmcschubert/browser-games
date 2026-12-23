import { renderSVG } from 'uqr';
import type { Bild, VomHandy } from './regeln.ts';
import { ATEM_S, FARBEN, FELL, SEE } from './regeln.ts';
import { anHandy, melde, verbinde } from './netz.ts';
import { Welt, type Ort, type OrtKlasse, type Person } from './welt/welt.ts';
import { Schneefeld } from './welt/schneefeld.ts';
import { Traum } from './welt/traum.ts';
import { Herz } from './welt/herz.ts';
import { Ohr, OHR_TON } from './welt/ohr.ts';
import { S as S3 } from './welt/ohrweg.ts';
import { Erwachen } from './welt/erwachen.ts';
import * as ton from './ton.ts';
/** The TV runs the whole game. Phones only steer. */
const $ = (id: string) => document.getElementById(id)!, frag = new URLSearchParams(location.search), TEST = Number(frag.get('test')) || 0, KENN = 'unterm-schnee-raum'; document.body.classList.add('tor');
let welt: Welt; const los = $('los') as HTMLButtonElement;
try { welt = new Welt($('welt') as HTMLCanvasElement, frag.has('leicht')); } catch (e) { melde('3D auf dem Fernseher', e); $('satz').textContent = 'Dieser Browser kann keine 3D-Bilder zeigen. Bitte in Chrome, Edge oder Firefox auf einem Laptop öffnen.'; los.remove(); throw e; }
/** The journey in order. ?ort=4 starts at a later place, for tests. */
const REISE: [string, OrtKlasse, RegExp][] = [['1', Schneefeld, /^(m1|a-(wind|eis|fell)|kugel|schnee|schauer|eis-|schritt-[1-9]|schritt-eis|stern)/],
  ['3', Ohr, /^(m3|a3|3-|schritt-[1-9]|schritt-stein)/],
  ['4', Traum, /^(m4|a-(traum|glocken)|wal|wasser|fenster-|auftauchen|drehung)/], ['5', Herz, /^(m5|a-(halle|feuer)|kohle|rohr|fensterglut|herz|zuendung|aufwind|schritt-stein)/],
  ['6', Erwachen, /^(6-|m6-|a6-|a-(wind|fell)|kugel|schnee|schritt-[1-9])/]], IMMER = /^(laterne-an|stern-nimm|atem|stein-klang)$/; let hier = Math.max(0, REISE.findIndex(([n]) => n === frag.get('ort'))), weiter: Promise<Ort> | null = null;
const handys = new Map<string, { id: string; nr: number; da: boolean; p: Person; alt: string; wal?: boolean }>(); let code = '', laden: Promise<void> | null = null, laeuft = false;
const lade = () => (laden ??= welt.bereite(REISE[hier][1], (k) => los.style.setProperty('--k', String(k))).then((o) => welt.betrete(o))); lade().catch((e) => { melde('Laden', e); laden = null; $('satz').textContent = 'Das Laden hat nicht geklappt. Bitte die Seite neu laden.'; });

/** The next place is built while everybody is still walking through this one. */
function voraus() { const n = REISE[hier + 1]; if (n && !weiter) { ton.hole(n[2]); weiter = welt.bereite(n[1]); weiter.catch((e) => { melde('Naechster Ort', e); weiter = null; }); } }
async function naechster() { const n = REISE[hier + 1]; if (!n) { (window as any).fertig = true; return; } const w = Date.now(); voraus(); try { const o = await weiter!; await new Promise((r) => setTimeout(r, Math.max(0, (TEST ? 200 : 2600) - (Date.now() - w)))); hier++; weiter = null; welt.betrete(o); ton.vergiss((k) => IMMER.test(k) || REISE[hier][2].test(k)); setTimeout(voraus, TEST ? 0 : 8000); welt.groesse(); vor = performance.now(); welt.schwarz = 0; ton.lautstaerke(1, 1.5); zeig(); klangbild(); } catch (e) { melde('Naechster Ort', e); setTimeout(naechster, 3000); } }
/** The third whale leaves the TV and swims across the phones, one after the other, until somebody touches it. */
let walUhr: ReturnType<typeof setTimeout>[] = [];
function walLos() {
  const l = [...handys.values()].filter((h) => h.da).sort((a, b) => a.nr - b.nr), takt = 2600, runde = Math.max(l.length * takt, 5200) + 900; walUhr.forEach(clearTimeout); walUhr = [];
  for (let r = 0; r < 3; r++) l.forEach((h, i) => { const t = r * runde + i * takt; walUhr.push(setTimeout(() => { if (!h.da) return; h.wal = true; anHandy(h.id, { b: 'wal', hell: false }); ton.klang('wal-ruf-3', 0.25, { rate: 1.25, echo: 0.9 }); }, t), setTimeout(() => { h.wal = false; h.alt = ''; zeig(); }, t + 5300)); });
  walUhr.push(setTimeout(() => walZu(null), 3 * runde + 600));
}
function walZu(h: { id: string; p: Person; wal?: boolean } | null) { const o = welt.ort; if (!(o instanceof Traum) || o.wale[2].z !== 'handy') return; walUhr.forEach(clearTimeout); walUhr = []; for (const x of handys.values()) { x.alt = ''; x.wal = x === h; } if (h) { anHandy(h.id, { b: 'wal', hell: true }); ton.klang('wal-licht', 1); setTimeout(() => { h.wal = false; zeig(); }, 3400); } zeig(); setTimeout(() => o.walZurueck(h?.p ?? null), h ? 1500 : 0); }
function zeig() { for (const h of handys.values()) { if (!h.da || h.wal) continue; const b: Bild = welt.phase === 'ende' ? (welt.ort instanceof Erwachen ? { b: 'stern', c: FARBEN[h.nr] } : { b: 'dunkel' }) : welt.phase === 'finale' && welt.ort instanceof Herz && welt.phaseT < 62 ? { b: 'herz' } : { b: 'laterne', c: FARBEN[h.nr], los: welt.phase === 'lobby', an: true, stern: h.p.sterne }, s = JSON.stringify(b); if (s !== h.alt) { h.alt = s; anHandy(h.id, b); } } $('tun').textContent = [...handys.values()].some((h) => h.da) ? 'Sind alle da? Dann auf einem Handy losgehen.' : 'Mit dem Handy scannen'; }
function kommt(id: string) {
  let h = handys.get(id); if (!h) { const nr = [0, 1, 2, 3, 4, 5, 6, 7].find((n) => ![...handys.values()].some((x) => x.nr === n && x.da)) ?? 0; for (const [k, x] of handys) if (x.nr === nr) { handys.delete(k); welt.weg(k); } h = { id, nr, da: true, p: welt.neu(id, nr), alt: '' }; handys.set(id, h); ton.klang('laterne-an', 0.8); } else if (!h.da) ton.klang('laterne-an', 0.6);
  h.da = h.p.da = true; h.alt = ''; zeig();
}
function geht(id: string) { const h = handys.get(id); if (!h) return; h.da = false; welt.schlaeft(h.p); if (welt.phase === 'lobby') { handys.delete(id); welt.weg(id); } zeig(); }
function vom(id: string, m: VomHandy) { const h = handys.get(id); if (!h) return; if (m.k === 'joy') { h.p.ix = Math.max(-1, Math.min(1, +m.x || 0)); h.p.iz = Math.max(-1, Math.min(1, +m.y || 0)); } else if (m.k === 'wal') walZu(h); else if (m.k === 'los' && welt.phase === 'lobby') { welt.los(); setTimeout(voraus, TEST ? 0 : 6000); $('lobby').classList.add('weg'); ton.klang('stern-nimm', 0.4); } }

const seite = (x?: number) => (x === undefined ? 0 : Math.max(-0.7, Math.min(0.7, (x - welt.mitte.x) / 16))); let kn = 0, letzte = 0;
welt.on = (e, a = 0, _wer, x) => {
  const s = { seite: seite(x) };
  if (e === 'ohr') { const [n, v, o] = OHR_TON[a]; ton.klang(n, v, { ...s, ...o }); } else if (e === 'ohrtritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang((a ? 'schritt-stein-' : 'schritt-') + (1 + (kn++ % 6)), a ? 0.15 : 0.24, { ...s, rate: 0.94 + Math.random() * 0.14, echo: a ? 0.55 : 0.2 }); }
  if (e === 'kugel') ton.klang('kugel-' + (a + 1), 0.34, { ...s, echo: 0.8 }); else if (e === 'schritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; if (a) ton.klang('schritt-eis-' + (1 + (kn++ % 3)), 0.35, { ...s, rate: 0.92 + Math.random() * 0.16 }); else ton.klang('schritt-' + (1 + (kn++ % 6)), 0.26, { ...s, rate: 0.9 + Math.random() * 0.2, echo: 0.05 }); }
  else if (e === 'stein') ton.klang('stein-klang', 0.7, { rate: [1, 1.1225, 1.1892, 1.3348, 1.4983, 1.7818, 2][a % 7] * 0.75 }); else if (e === 'schnee') ton.klang('schnee-faellt', 0.35, { ...s, abstand: 0.4 }); else if (e === 'faellt') ton.klang('stern-faellt', 0.9, s); else if (e === 'nimm') { ton.klang('stern-nimm', 0.8, s); zeig(); } else if (e === 'puls') ton.klang('stern-baum', 0.32, { rate: 0.6 }); else if (e === 'schauer') ton.klang('schauer', 1, s); else if (e === 'eislicht') { ton.klang('eis-licht', 1); setTimeout(() => ton.klang('eis-licht', 0.7, { rate: 0.8 }), 6500); } else if (e === 'baum') { ton.klang('stern-baum', 0.9); zeig(); }
  else if (e === 'finale') ton.klang('m1-baum', 1, { echo: 0 }); else if (e === 'ende') { zeig(); ton.lautstaerke(0, 1.2); void naechster(); }
  else if (e === 'wasser') { const n = performance.now(); if (n - letzte < 70) return; letzte = n; ton.klang('wasser-' + (1 + (kn++ % 6)), 0.2, { ...s, rate: 0.82 + Math.random() * 0.16, echo: 0.5 }); } else if (e === 'glocke') ton.klang('stein-klang', 0.8, { ...s, rate: [1, 1.1225, 1.2599, 1.4983, 1.6818, 2, 2.2449][a % 7] * 0.42, echo: 0.9 });
  else if (e === 'walSchlaf') ton.klang('wal-schlaf', 0.55, { ...s, echo: 0.5 }); else if (e === 'walLicht') { ton.klang('wal-licht', 1, s); ton.klang('laterne-an', 0.8, s); } else if (e === 'walRuf') ton.klang('wal-ruf-' + (a + 1), 0.85, { ...s, echo: 0.7 }); else if (e === 'walHandy') { ton.klang('wal-taucht', 0.8, { seite: 0.7 }); walLos(); } else if (e === 'walKommt') ton.klang('wal-ruf-3', 1, { seite: -0.6, echo: 0.8 });
  else if (e === 'fenster') ton.klang('fenster-' + (a + 1), 0.3, { echo: 0.8, seite: Math.random() - 0.5 }); else if (e === 'taucht') { ton.klang('auftauchen', 1); ton.klang('m4-flug', 1, { echo: 0 }); } else if (e === 'dreht') ton.klang('drehung', 0.8);
  else if (e === 'tritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; ton.klang('schritt-stein-' + (1 + (kn++ % 6)), 0.26, { ...s, rate: 0.92 + Math.random() * 0.16, echo: 0.6 }); } else if (e === 'taut') ton.klang('kohle-taut', 0.9, s); else if (e === 'gluht') ton.klang('laterne-an', 1, { ...s, rate: 0.6 }); else if (e === 'faelltRein') ton.klang('kohle-faellt', 1); else if (e === 'rohr') ton.klang('rohr-' + (a + 1), 0.9); else if (e === 'glas') ton.klang('fensterglut', 0.6, { ...s, rate: [1, 1.1225, 1.3348][a % 3], echo: 0.7 });
  else if (e === 'kreise') ton.klang('stein-klang', 0.7, { rate: 0.5, echo: 0.9 }); else if (e === 'steht') ton.klang('stein-klang', 0.8, { ...s, rate: [1, 1.1225, 1.2599, 1.4983, 1.6818, 2, 2.2449, 2.5198][a % 8] * 0.6, echo: 0.8 }); else if (e === 'schlag') ton.klang('herz-schlag', 0.25 + a * 0.6, { echo: 0.4 }); else if (e === 'finale5') { zeig(); ton.klang('m5-herz', 1, { echo: 0 }); } else if (e === 'zuendet') ton.klang('zuendung', 0.8); else if (e === 'hebt') { zeig(); ton.klang('aufwind', 0.7); }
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
  if (welt.ort instanceof Ohr) { const o = welt.ort, fin = welt.phase === 'finale' || welt.phase === 'ende', da = o.klaenge.filter((k) => k.wach).length, s = fin ? 0.8 : 3; ton.nur(/^(m3|a3)-/); ton.schleife('m3-raum', fin ? 0 : 0.42, s); ton.schleife('m3-licht', !fin && da > 0 ? 0.34 : 0, s); ton.schleife('m3-chor', !fin && da > 1 ? 0.30 : 0, s); ton.schleife('a3-gang', fin ? 0 : 0.24, s); ton.schleife('a3-halle', !fin && o.sg > S3.tor ? 0.24 : 0, s); return; }
  if (welt.ort instanceof Traum) { const o = welt.ort, flug = welt.phase === 'finale' || welt.phase === 'ende', an = o.wale.filter((q) => q.z !== 'schlaeft').length, hell = o.hell(); ton.nur(/^(m4|a)-/); ton.schleife('m4-wasser', flug ? 0 : 0.42, 3); ton.schleife('m4-lied', !flug && an > 0 ? 0.36 : 0, 4); ton.schleife('m4-stadt', flug ? 0 : Math.round(hell * 6) * 0.06, 4); ton.schleife('a-traum', flug ? 0.12 : 0.24); ton.schleife('a-glocken', flug ? 0 : hell > 0.3 ? 0.2 : 0.07, 3); return; }
  if (welt.ort instanceof Herz) { const o = welt.ort, fin = welt.phase === 'finale' || welt.phase === 'ende', da = o.kohlen.filter((k) => k.z === 'weg').length; ton.nur(/^(m5|a|kohle)-/); ton.schleife('m5-raum', fin ? 0 : 0.42, fin ? 0.8 : 3); ton.schleife('m5-glut', !fin && da > 0 ? 0.38 : 0, fin ? 0.8 : 4); ton.schleife('m5-orgel', !fin && da > 1 ? 0.32 : 0, fin ? 0.8 : 4); ton.schleife('a-halle', fin ? 0 : 0.26); ton.schleife('a-feuer', Math.round(o.hell() * 8) * (fin ? 0.02 : 0.05)); ton.schleife('kohle-rollt', fin ? 0 : Math.round(o.rollt * 5) * 0.11, 0.25); return; }
  if (welt.ort instanceof Erwachen) { const o = welt.ort, auge = o.akt === 'feld' && o.augeT > 1, fin = o.finT >= 0; ton.nur(/^(m6|a6?)-/); ton.schleife('m6-nacht', o.akt === 'feld' && !auge ? 0.4 : 0, auge ? 1.2 : 3); ton.schleife('m6-krone', o.akt === 'krone' && !fin ? 0.4 : 0, fin ? 0.6 : 2); ton.schleife('m6-morgen', o.finT > 114 ? 0.42 : 0, 3); ton.schleife('a-wind', o.akt === 'krone' ? 0 : auge ? 0.06 : fin ? 0.09 : 0.2); ton.schleife('a-fell', o.akt === 'feld' && !auge && welt.phaseT < 25 ? 0.3 : 0); ton.schleife('a6-hoehe', o.akt === 'krone' ? (fin ? 0.16 : 0.34) : 0, 2); return; }
  ton.nur(/^(m1|a)-/); const m = welt.mitte, f = welt.phase, fin = f === 'finale' || f === 'ende', nah = (o: { x: number; z: number; r: number }) => Math.max(0, 1 - Math.max(0, Math.hypot(m.x - o.x, m.z - o.z) - o.r) / 14); ton.schleife('m1-weite', fin ? 0.0 : f === 'lobby' ? 0.34 : 0.42, 3); ton.schleife('m1-licht', !fin && welt.nr >= 1 ? 0.34 : 0, 4); ton.schleife('m1-chor', !fin && welt.nr >= 3 ? 0.3 : 0, 5);
  ton.schleife('a-wind', fin ? 0.1 : 0.22); ton.schleife('a-eis', Math.round(nah(SEE) * 6) * 0.08); ton.schleife('a-fell', Math.round(nah(FELL) * 6) * 0.08);
}
let atem = -1, vor = 0, uhr = 0;
function bild(jetzt: number) {
  requestAnimationFrame(bild); const ms = jetzt - vor; vor = jetzt; if (ms <= 0 || !laeuft) return; let dt = Math.min(0.1, ms / 1000) * (TEST || 1); while (dt > 0.0005) { const d = Math.min(0.05, dt); welt.schritt(d); dt -= d; }
  const a = Math.floor(welt.t / ATEM_S); if (a !== atem) { atem = a; if (!(welt.ort instanceof Herz) && !(welt.ort instanceof Erwachen && (welt.ort.augeT > 0 || welt.ort.akt !== 'feld'))) ton.klang('atem', welt.ort instanceof Traum ? 0.22 : 0.75 + Math.min(1, welt.tiefe - 1) * 0.5, { echo: 0 }); } if ((uhr += ms) > 400) { uhr = 0; klangbild(); } welt.male(document.hidden ? 0 : ms);
}
los.addEventListener('click', async () => {
  if (los.disabled) return; los.disabled = true; ton.start(); ton.hole(IMMER); ton.hole(REISE[hier][2]); if (!TEST) document.documentElement.requestFullscreen?.().catch(() => {}); try { void (navigator as any).wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ }
  try { await lade(); code = sessionStorage.getItem(KENN) ?? ''; if (!code) { const r = await fetch('/api/schnee/raum', { method: 'POST' }); if (!r.ok) throw new Error('Raum ' + r.status); code = ((await r.json()) as any).code; sessionStorage.setItem(KENN, code); } } catch (e) { melde('Raum', e); los.disabled = false; $('satz').textContent = 'Keine Verbindung zum Spiel. Bitte noch einmal versuchen.'; return; }
  const link = new URL('handy#' + code, location.href.split('?')[0]).href, svg = renderSVG(link, { border: 1 }); $('qr').innerHTML = $('mini').innerHTML = svg; welt.groesse(); addEventListener('resize', () => welt.groesse()); vor = performance.now(); laeuft = true; welt.schwarz = 0; requestAnimationFrame(bild); $('tor').classList.add('weg'); document.body.classList.remove('tor'); setTimeout(() => $('lobby').classList.remove('weg'), TEST ? 0 : 2600);
  verbinde(code, 'tv=1', (m) => { if (m.t === 'alle') m.ids.forEach(kommt); else if (m.t === 'da') kommt(m.id); else if (m.t === 'weg') geht(m.id); else if (m.t === 'h') vom(m.id, m.m); }, (s) => { $('netz').hidden = s === 'ok'; if (s === 'kein-raum') { sessionStorage.removeItem(KENN); location.reload(); } });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && laeuft) try { void (navigator as any).wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ } });
addEventListener('keydown', (e) => { if (!laeuft || e.repeat) return; if (e.key === 'n') { if (welt.phase === 'lobby') $('lobby').classList.add('weg'); welt.weiter(); zeig(); } if (e.key === 'q') $('mini').hidden = !$('mini').hidden; if (e.key === 'R') { sessionStorage.removeItem(KENN); location.reload(); } });
addEventListener('error', (e) => melde('Fernseher', e.message)); setInterval(() => { if (laeuft) zeig(); }, 1500);
(window as any).spiel = { welt, handys, get code() { return code; } };
