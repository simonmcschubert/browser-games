import { renderSVG } from 'uqr';
import type { Bild, VomHandy } from './regeln.ts';
import { ATEM_S, FARBEN, FELL, SEE } from './regeln.ts';
import { anHandy, melde, verbinde } from './netz.ts';
import { Welt, type Person } from './welt/welt.ts';
import * as ton from './ton.ts';
/** The TV runs the whole game. Phones only steer. */
const $ = (id: string) => document.getElementById(id)!, frag = new URLSearchParams(location.search), TEST = Number(frag.get('test')) || 0, KENN = 'unterm-schnee-raum'; document.body.classList.add('tor');
let welt: Welt; const los = $('los') as HTMLButtonElement;
try { welt = new Welt($('welt') as HTMLCanvasElement, frag.has('leicht')); } catch (e) { melde('3D auf dem Fernseher', e); $('satz').textContent = 'Dieser Browser kann keine 3D-Bilder zeigen. Bitte in Chrome, Edge oder Firefox auf einem Laptop öffnen.'; los.remove(); throw e; }
const handys = new Map<string, { id: string; nr: number; da: boolean; p: Person; alt: string }>(); let code = '', laden: Promise<void> | null = null, laeuft = false;
const lade = () => (laden ??= welt.lade((k) => los.style.setProperty('--k', String(k)))); lade().catch((e) => { melde('Laden', e); laden = null; $('satz').textContent = 'Das Laden hat nicht geklappt. Bitte die Seite neu laden.'; });

function zeig() { for (const h of handys.values()) { if (!h.da) continue; const b: Bild = welt.phase === 'ende' ? { b: 'dunkel' } : { b: 'laterne', c: FARBEN[h.nr], los: welt.phase === 'lobby', an: true, stern: h.p.sterne }, s = JSON.stringify(b); if (s !== h.alt) { h.alt = s; anHandy(h.id, b); } } $('tun').textContent = [...handys.values()].some((h) => h.da) ? 'Sind alle da? Dann auf einem Handy losgehen.' : 'Mit dem Handy scannen'; }
function kommt(id: string) {
  let h = handys.get(id); if (!h) { const nr = [0, 1, 2, 3, 4, 5, 6, 7].find((n) => ![...handys.values()].some((x) => x.nr === n && x.da)) ?? 0; for (const [k, x] of handys) if (x.nr === nr) { handys.delete(k); welt.weg(k); } h = { id, nr, da: true, p: welt.neu(id, nr), alt: '' }; handys.set(id, h); ton.klang('laterne-an', 0.8); } else if (!h.da) ton.klang('laterne-an', 0.6);
  h.da = h.p.da = true; h.alt = ''; zeig();
}
function geht(id: string) { const h = handys.get(id); if (!h) return; h.da = false; welt.schlaeft(h.p); if (welt.phase === 'lobby') { handys.delete(id); welt.weg(id); } zeig(); }
function vom(id: string, m: VomHandy) { const h = handys.get(id); if (!h) return; if (m.k === 'joy') { h.p.ix = Math.max(-1, Math.min(1, +m.x || 0)); h.p.iz = Math.max(-1, Math.min(1, +m.y || 0)); } else if (m.k === 'los' && welt.phase === 'lobby') { welt.los(); $('lobby').classList.add('weg'); ton.klang('stern-nimm', 0.4); } }

const seite = (x?: number) => (x === undefined ? 0 : Math.max(-0.7, Math.min(0.7, (x - welt.mitte.x) / 16))); let kn = 0, letzte = 0;
welt.on = (e, a = 0, _wer, x) => {
  const s = { seite: seite(x) };
  if (e === 'kugel') ton.klang('kugel-' + (a + 1), 0.34, { ...s, echo: 0.8 }); else if (e === 'schritt') { const n = performance.now(); if (n - letzte < 60) return; letzte = n; if (a) ton.klang('schritt-eis-' + (1 + (kn++ % 3)), 0.35, { ...s, rate: 0.92 + Math.random() * 0.16 }); else ton.klang('schritt-' + (1 + (kn++ % 6)), 0.26, { ...s, rate: 0.9 + Math.random() * 0.2, echo: 0.05 }); }
  else if (e === 'stein') ton.klang('stein-klang', 0.7, { rate: [1, 1.1225, 1.1892, 1.3348, 1.4983, 1.7818, 2][a % 7] * 0.75 }); else if (e === 'schnee') ton.klang('schnee-faellt', 0.35, { ...s, abstand: 0.4 }); else if (e === 'faellt') ton.klang('stern-faellt', 0.9, s); else if (e === 'nimm') { ton.klang('stern-nimm', 0.8, s); zeig(); } else if (e === 'puls') ton.klang('stern-baum', 0.32, { rate: 0.6 }); else if (e === 'schauer') ton.klang('schauer', 1, s); else if (e === 'eislicht') { ton.klang('eis-licht', 1); setTimeout(() => ton.klang('eis-licht', 0.7, { rate: 0.8 }), 6500); } else if (e === 'baum') { ton.klang('stern-baum', 0.9); zeig(); }
  else if (e === 'finale') ton.klang('m1-baum', 1, { echo: 0 }); else if (e === 'ende') { zeig(); ton.lautstaerke(0, 3); const p = $('schluss'); p.textContent = 'Bald geht es weiter.'; p.classList.remove('weg'); (window as any).fertig = true; }
};
/** Which layers of music and wind are heard depends on place and progress. */
function klangbild() {
  const m = welt.mitte, f = welt.phase, fin = f === 'finale' || f === 'ende', nah = (o: { x: number; z: number; r: number }) => Math.max(0, 1 - Math.max(0, Math.hypot(m.x - o.x, m.z - o.z) - o.r) / 14); ton.schleife('m1-weite', fin ? 0.0 : f === 'lobby' ? 0.34 : 0.42, 3); ton.schleife('m1-licht', !fin && welt.nr >= 1 ? 0.34 : 0, 4); ton.schleife('m1-chor', !fin && welt.nr >= 3 ? 0.3 : 0, 5);
  ton.schleife('a-wind', fin ? 0.1 : 0.22); ton.schleife('a-eis', Math.round(nah(SEE) * 6) * 0.08); ton.schleife('a-fell', Math.round(nah(FELL) * 6) * 0.08);
}
let atem = -1, vor = 0, uhr = 0;
function bild(jetzt: number) {
  requestAnimationFrame(bild); const ms = jetzt - vor; vor = jetzt; if (ms <= 0 || !laeuft) return; let dt = Math.min(0.1, ms / 1000) * (TEST || 1); while (dt > 0.0005) { const d = Math.min(0.05, dt); welt.schritt(d); dt -= d; }
  const a = Math.floor(welt.t / ATEM_S); if (a !== atem) { atem = a; ton.klang('atem', 0.75 + Math.min(1, welt.tiefe - 1) * 0.5, { echo: 0 }); } if ((uhr += ms) > 400) { uhr = 0; klangbild(); } welt.male(document.hidden ? 0 : ms);
}
los.addEventListener('click', async () => {
  if (los.disabled) return; los.disabled = true; ton.start(); if (!TEST) document.documentElement.requestFullscreen?.().catch(() => {}); try { void (navigator as any).wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ }
  try { await lade(); code = sessionStorage.getItem(KENN) ?? ''; if (!code) { const r = await fetch('/api/schnee/raum', { method: 'POST' }); if (!r.ok) throw new Error('Raum ' + r.status); code = ((await r.json()) as any).code; sessionStorage.setItem(KENN, code); } } catch (e) { melde('Raum', e); los.disabled = false; $('satz').textContent = 'Keine Verbindung zum Spiel. Bitte noch einmal versuchen.'; return; }
  const link = new URL('handy#' + code, location.href.split('?')[0]).href, svg = renderSVG(link, { border: 1 }); $('qr').innerHTML = $('mini').innerHTML = svg; welt.groesse(); addEventListener('resize', () => welt.groesse()); vor = performance.now(); laeuft = true; welt.schwarz = 0; requestAnimationFrame(bild); $('tor').classList.add('weg'); document.body.classList.remove('tor'); setTimeout(() => $('lobby').classList.remove('weg'), TEST ? 0 : 2600);
  verbinde(code, 'tv=1', (m) => { if (m.t === 'alle') m.ids.forEach(kommt); else if (m.t === 'da') kommt(m.id); else if (m.t === 'weg') geht(m.id); else if (m.t === 'h') vom(m.id, m.m); }, (s) => { $('netz').hidden = s === 'ok'; if (s === 'kein-raum') { sessionStorage.removeItem(KENN); location.reload(); } });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && laeuft) try { void (navigator as any).wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ } });
addEventListener('keydown', (e) => { if (!laeuft || e.repeat) return; if (e.key === 'n') { if (welt.phase === 'lobby') $('lobby').classList.add('weg'); welt.weiter(); zeig(); } if (e.key === 'q') $('mini').hidden = !$('mini').hidden; if (e.key === 'R') { sessionStorage.removeItem(KENN); location.reload(); } });
addEventListener('error', (e) => melde('Fernseher', e.message)); setInterval(() => { if (laeuft) zeig(); }, 1500);
(window as any).spiel = { welt, handys, get code() { return code; } };
