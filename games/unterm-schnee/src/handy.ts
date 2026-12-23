import type { Bild } from './regeln.ts';
import { melde, verbinde, vomHandy } from './netz.ts';
import { StueckBild } from './stueck.ts';
/** The phone is a lantern and a touch pad. It must never need 3D, sound, web fonts or WebAssembly: some family iPhones block them. */
addEventListener('error', (e) => { $('info').textContent = 'Something went wrong: ' + e.message; melde('Handy', e.message); });
const $ = (id: string) => document.getElementById(id)!, code = location.hash.slice(1).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), knopf = $('rein') as HTMLButtonElement;
let id = ''; try { id = localStorage.getItem('unterm-schnee-id') ?? ''; } catch { /* private mode */ }
if (!/^[a-z0-9]{12}$/.test(id)) { id = ''; for (let i = 0; i < 12; i++) id += '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 36)]; try { localStorage.setItem('unterm-schnee-id', id); } catch { /* private mode */ } }
if (code.length !== 4) { $('info').textContent = 'Please scan the code on the TV.'; knopf.hidden = true; }
let drin = false, bild: Bild | null = null;
const wach = async () => { try { await (navigator as any).wakeLock.request('screen'); } catch { /* not offered */ } };
document.addEventListener('visibilitychange', () => { if (!document.hidden && drin) void wach(); });
knopf.addEventListener('click', () => {
  if (bild?.b === 'laterne' && bild.los) { vomHandy({ k: 'los' }); return; } if (drin) return; drin = true; $('info').textContent = 'One moment …'; void wach();
  const spaet = setTimeout(() => { $('info').textContent = 'No answer. Is this phone online?'; }, 7000);
  verbinde(code, 'id=' + id, (m) => { if (m.t === 'b') { clearTimeout(spaet); zeige(m.m); } else if (m.t === 'tv') { $('tv').hidden = m.an; $('tv').textContent = 'The TV is gone. Please open the game there.'; } }, (s) => {
    const w = { ok: '', weg: 'Connection lost, trying again …', 'kein-raum': 'This room is closed. Please scan the code again.', voll: '8 phones have joined already.', ersetzt: 'The game is open in another window.' }[s];
    if (bild) { $('tv').hidden = !w; $('tv').textContent = w; } else { if (w) $('info').textContent = w; }
  });
});
const stueck = new StueckBild($('stueck') as HTMLCanvasElement, vomHandy); (window as any).stueck = stueck; let puls: ReturnType<typeof setInterval> | undefined;
function zeige(b: Bild) {
  if (b.b === 'pause') { document.body.classList.toggle('pause', b.an); if (b.an) stueck.pausiere(); return; }
  if (b.b === 'wal') { const k = document.body.classList; if (b.hell) { if (k.contains('wal')) k.add('hell'); } else { k.remove('wal', 'hell'); void document.body.offsetWidth; k.add('wal'); } return; } document.body.classList.remove('wal', 'hell'); const herz = b.b === 'herz'; if (herz !== !!puls) { document.body.classList.toggle('herz', herz); if (puls) clearInterval(puls); puls = herz ? setInterval(() => { if (!document.body.classList.contains('pause')) try { navigator.vibrate?.([40, 90, 25]); } catch { /* not offered */ } }, 1000) : undefined; } if (b.b === 'herz') { bild = b; stueck.zeige(b); return; } document.body.classList.toggle('morgen', b.b === 'stern'); if (b.b === 'stern') document.body.style.setProperty('--c', b.c);
  bild = b; document.body.classList.add('drin'); if (b.b === 'ring') lass(); stueck.zeige(b); if (b.b === 'glocke' || b.b === 'ring') { document.body.style.setProperty('--c', b.c); document.body.classList.add('an'); knopf.hidden = true; return; } if (b.b !== 'laterne') { document.body.classList.remove('an'); knopf.hidden = true; return; }
  document.body.style.setProperty('--c', b.c); document.body.classList.toggle('an', b.an); knopf.hidden = !b.los; knopf.textContent = 'Everyone here? Set off'; const s = $('sterne'); while (s.children.length > b.stern) s.lastChild!.remove(); while (s.children.length < b.stern) { const i = document.createElement('i'); i.style.animationDelay = -s.children.length * 1.7 + 's'; s.appendChild(i); }
}
$('wal').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (document.body.classList.contains('hell')) return; document.body.classList.add('hell'); vomHandy({ k: 'wal' }); try { navigator.vibrate?.(60); } catch { /* not offered */ } });
let finger: number | null = null, sx = 0, sy = 0, jx = 0, jy = 0, alt = '', zuletzt = 0; const stick = $('stick'), punkt = $('punkt'), R = 62;
function sende(ganz = false) { const x = Math.round(jx * 20) / 20, y = Math.round(jy * 20) / 20, s = x + ',' + y, n = Date.now(); if ((s === alt && n - zuletzt < 900) || (!ganz && n - zuletzt < 45)) return; alt = s; zuletzt = n; vomHandy({ k: 'joy', x, y }); }
/** The finger lets go of the stick. */
function lass() { if (finger === null) return; finger = null; jx = jy = 0; stick.hidden = punkt.hidden = true; sende(true); }
setInterval(() => { if (finger !== null && !document.body.classList.contains('pause')) sende(); }, 50);
const ort = () => { stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; punkt.style.left = sx + jx * R + 'px'; punkt.style.top = sy + jy * R + 'px'; };
document.addEventListener('pointerdown', (e) => { if (!bild || document.body.classList.contains('pause') || (e.target as Element).closest('button') || stueck.unten(e) || finger !== null) return; finger = e.pointerId; sx = e.clientX; sy = e.clientY; jx = jy = 0; stick.hidden = punkt.hidden = stueck.art === 'glocke'; ort(); });
addEventListener('pointermove', (e) => { stueck.bewegt(e); if (e.pointerId !== finger) return; let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy); if (l > R) { sx += dx * (1 - R / l); sy += dy * (1 - R / l); dx *= R / l; dy *= R / l; } jx = dx / R; jy = dy / R; if (stick.hidden && l > 14) stick.hidden = punkt.hidden = false; ort(); sende(); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { stueck.oben(e as PointerEvent); if ((e as PointerEvent).pointerId === finger) lass(); });
document.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); document.addEventListener('contextmenu', (e) => e.preventDefault());
