import { describe, Link, peer } from '../../../shared/link.ts';
import { BEAT, Finger, type FromPhone, type ToPhone, type View } from './pads.ts';
/** The phone is only a controller. It must never need sound, web fonts or a direct line: some iPhones block them. */
const $ = (id: string) => document.getElementById(id)!, body = document.body, clean = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const note = (t: string, form = false) => { body.dataset.s = 'note'; $('text').textContent = t; $('form').hidden = !form; finger.clear(); };
const finger = new Finger(), born = Date.now();
let id = ''; try { id = localStorage.getItem('higgledy.phone') ?? ''; } catch { /* private mode */ }
if (!/^[a-z0-9]{12}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), v => (v % 36).toString(36)).join(''); try { localStorage.setItem('higgledy.phone', id); } catch { /* private mode */ } }

let link: Link | null = null, view: View | null = null, here = false, linked = false;
function join(code: string) {
  link?.close(); pc?.close(); pc = dc = null; echo = -1e9; view = null; here = false; note('Connecting …');
  link = new Link(code, 'id=' + id, m => { if (m.t === 'b') hear(m.m); else if (m.t === 'tv') { here = m.an; if (m.an) { tries = 0; echo = -1e9; void direct(); send(true); } else { view = null; note('The game is over. Open Higgledy on the big screen.'); } } }, s => {
    linked = s === 'ok'; if (s === 'ok') { here = true; tries = 0; send(true); void direct(); } else if (s === 'gone') note('This code no longer works. Scan the code on the big screen again, or type it here.', true); else if (s === 'full') note('Too many phones are connected.'); else if (s === 'replaced') note('The game is open in another tab.'); else if (!view) note('No connection. Trying again …'); status();
  });
}
function hear(m: ToPhone) {
  if (m.k === 'rtc') return void pc?.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
  if (m.k === 'echo') { echo = performance.now(); return; } if (m.k === 'buzz') return void navigator.vibrate?.(m.ms); if (m.k === 'view') show(m.view);
}
let shown = 0;
function show(w: View) {
  if (w.s === 'full') { view = null; return note('Four people are playing already.'); } if (w.s === 'wait') { view = null; return note('You can join when this game is over.'); }
  const fresh = JSON.stringify([view?.s, view?.btns]) !== JSON.stringify([w.s, w.btns]); if (view?.s !== w.s) finger.clear(); view = w; body.dataset.s = w.s; body.dataset.todo = w.todo; body.dataset.seat = String(w.seat); body.classList.toggle('lead', !!w.lead); body.style.setProperty('--c', w.c); $('name').textContent = 'You are ' + w.name; $('title').textContent = w.title; $('hint').textContent = w.note;
  // A finger that is still down from playing must not press a button that has just appeared.
  if (fresh) { shown = performance.now(); $('btns').replaceChildren(...w.btns.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => { if (performance.now() - shown < 450) return; navigator.vibrate?.(12); link?.send({ t: 'h', m: { k: 'press', t } satisfies FromPhone }); }); return b; })); } touch(); send(true);
}
const status = () => { $('bad').textContent = view && !linked && !quick() ? 'Connection lost …' : ''; };

// --- Sending. The state goes out at once when it changes, and now and then so the game knows the phone is there.
/** Starts at the clock, so a reloaded page never counts lower than before. */
let n = Date.now(), sent = '', at = 0, repeat = 0, echo = -1e9, pc: RTCPeerConnection | null = null, dc: RTCDataChannel | null = null, tries = 0;
const quick = () => dc?.readyState === 'open' && performance.now() - echo < 1000;
function send(now = false) {
  if (!link || !here || document.hidden) return; const t = performance.now(), x = Math.round(finger.total), s = `${x},${finger.taps}`, fresh = s !== sent; if (!now && fresh && t - at < (quick() ? 14 : 40)) return;
  // The direct line may lose a message, so every change goes out three times there.
  if (!now && !fresh && t - at < BEAT && !(repeat && quick())) return; repeat = fresh ? 2 : Math.max(0, repeat - 1); sent = s; at = t; const m: FromPhone = { k: 'i', n: ++n, e: born, x, t: finger.taps, v: view?.v ?? -1 };
  if (dc?.readyState === 'open') try { dc.send(JSON.stringify(m)); } catch { /* closing */ } if (!quick()) link.send({ t: 'h', m });
}
setInterval(() => { send(); status(); }, 16);
/** Asks for a direct line between phone and computer. In the same Wi-Fi it answers much faster than the way over the internet. */
async function direct() {
  if (quick() || tries++ > 2) return; pc?.close(); dc = null; const mine = (pc = peer()); if (!mine) return; const line = mine.createDataChannel('pad', { ordered: false, maxRetransmits: 0 });
  line.onopen = () => { dc = line; send(true); }; line.onclose = () => { if (dc === line) dc = null; }; line.onmessage = e => { try { hear(JSON.parse(e.data)); } catch { /* not ours */ } };
  mine.onconnectionstatechange = () => { if (mine.connectionState === 'connected') tries = 0; if (mine.connectionState === 'failed' && pc === mine) setTimeout(() => { if (pc === mine) void direct(); }, 3000); };
  try { const sdp = await describe(mine); if (sdp && pc === mine) link?.send({ t: 'h', m: { k: 'rtc', sdp } satisfies FromPhone }); } catch { /* the room works too */ }
}

// --- One finger, anywhere on the screen
const playing = () => view?.s === 'play' || view?.s === 'ready';
function touch() { const d = $('dot'); d.classList.toggle('on', finger.on); d.style.left = finger.x + 'px'; body.classList.toggle('sliding', finger.sliding); }
document.addEventListener('pointerdown', e => { if (!playing() || (e.target as Element).closest('button')) return; e.preventDefault(); finger.press(e.pointerId, e.clientX, performance.now()); $('dot').style.top = e.clientY + 'px'; touch(); });
addEventListener('pointermove', e => { finger.move(e.pointerId, e.clientX); if (finger.on) { touch(); send(); } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, ev => { const e = ev as PointerEvent; if (t === 'pointerup') void awake(); if (finger.lift(e.pointerId, performance.now(), t === 'pointercancel')) { navigator.vibrate?.(12); body.classList.remove('tapped'); void body.offsetWidth; body.classList.add('tapped'); } touch(); send(true); });
$('pause').addEventListener('click', () => link?.send({ t: 'h', m: { k: 'pause' } satisfies FromPhone })); document.addEventListener('contextmenu', e => e.preventDefault());
// Keeps iPhones from scrolling, zooming or going back while a finger plays.
for (const t of ['touchstart', 'touchmove']) document.addEventListener(t, e => { if (e.cancelable && !(e.target as Element).closest('button, input')) e.preventDefault(); }, { passive: false });

/** Keeps the screen on, and hides the address bar where the phone allows it. */
let lock: any = null; async function awake() { if (!document.fullscreenElement && view && matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {}); if (lock && !lock.released) return; try { lock = await (navigator as any).wakeLock.request('screen'); } catch { /* not offered */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { finger.clear(); link?.send({ t: 'h', m: { k: 'bye' } }); } else { void awake(); send(true); } }); addEventListener('pagehide', () => link?.send({ t: 'h', m: { k: 'bye' } }));
$('form').addEventListener('submit', e => { e.preventDefault(); const c = clean(($('code') as HTMLInputElement).value); if (c.length !== 4) return; ($('code') as HTMLInputElement).blur(); if (location.hash.slice(1) === c) join(c); else location.hash = c; });
const start = () => { const c = clean(location.hash.slice(1)); if (c.length === 4) join(c); else note('Type the code from the big screen.', true); }; addEventListener('hashchange', start); start();
