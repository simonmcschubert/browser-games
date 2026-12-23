import { describe, Link, peer } from './link.ts';
import { BEAT, CAST, follow, type FromPhone, HOP, type PadAct, startAt, type ToPhone, type View } from './pads.ts';
import { runeSvg } from './ui/runes.ts';
/** The phone is only a controller. It must never need 3D, sound, web fonts or a direct line: some iPhones block them. */
const $ = (id: string) => document.getElementById(id)!, body = document.body, clean = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const note = (t: string, form = false) => { body.dataset.s = 'note'; $('text').textContent = t; $('form').hidden = !form; release(); };
let id = ''; try { id = localStorage.getItem('polterprix.phone') ?? ''; } catch { /* private mode */ }
if (!/^[a-z0-9]{12}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), v => (v % 36).toString(36)).join(''); try { localStorage.setItem('polterprix.phone', id); } catch { /* private mode */ } }

let link: Link | null = null, view: View | null = null, here = false, linked = false;
function join(code: string) {
  link?.close(); view = null; here = false; note('Connecting …');
  link = new Link(code, 'id=' + id, m => { if (m.t === 'b') hear(m.m); else if (m.t === 'tv') { here = m.an; if (m.an) { tries = 0; echo = -1e9; void direct(); send(true); } else { view = null; note('The game is not listening. On the computer, open Polterprix and choose Smartphones.'); } } }, s => {
    linked = s === 'ok'; if (s === 'ok') { here = true; tries = 0; send(true); void direct(); } else if (s === 'gone') note('This code is no longer valid. Scan the code on the computer again, or enter it here.', true); else if (s === 'full') note('Too many phones are connected.'); else if (s === 'replaced') note('The controller is open in another tab.'); else if (!view) note('No connection. Trying again …'); status();
  });
}
function hear(m: ToPhone) {
  if (m.k === 'rtc') return void pc?.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
  if (m.k === 'echo') { echo = performance.now(); return; }
  if (m.k === 'buzz') { navigator.vibrate?.(m.ms); body.classList.remove('hit'); void body.offsetWidth; if (m.ms > 100) body.classList.add('hit'); return; }
  if (m.k === 'view') show(m.view);
}
function show(w: View) {
  if (w.s === 'full') { view = null; return note('Two phones are playing already.'); } const old = view; view = w; if (old?.s !== w.s) { release(); body.dataset.s = w.s; }
  body.style.setProperty('--c', w.c); $('who').textContent = w.two ? `Player ${w.p + 1}` : 'Player'; $('name').textContent = w.name; body.toggleAttribute('data-trial', w.trial); $('cast').classList.toggle('full', !!w.spell); $('spell').textContent = w.spell; $('runes').innerHTML = w.runes.map(runeSvg).join(''); send(true);
}
const status = () => { $('bad').textContent = view && !linked && !quick() ? 'Connection lost …' : ''; };

// --- Sending. The state goes out at once when it changes, and now and then so the game knows the phone is there.
/** Starts at the clock, so a reloaded page never counts lower than before. */
let n = Date.now(), x = 0, b = 0, sent = '', at = 0, repeat = 0, echo = -1e9, pc: RTCPeerConnection | null = null, dc: RTCDataChannel | null = null, tries = 0;
const quick = () => dc?.readyState === 'open' && performance.now() - echo < 1000;
function send(now = false) {
  if (!link || !here || document.hidden) return; const t = performance.now(), s = `${Math.round(x * 20) / 20},${b}`, fresh = s !== sent; if (!now && !fresh && !repeat && t - at < BEAT) return; if (!now && fresh && t - at < (quick() ? 14 : 33)) return;
  // The direct line may lose a message, so every change goes out three times there.
  repeat = fresh ? 2 : Math.max(0, repeat - 1); if (!quick() && !fresh && !now && t - at < BEAT) return; sent = s; at = t; const m: FromPhone = { k: 'i', n: ++n, x: Math.round(x * 20) / 20, b, v: view?.v ?? -1 };
  if (dc?.readyState === 'open') try { dc.send(JSON.stringify(m)); } catch { /* closing */ } if (!quick()) link.send({ t: 'h', m });
}
setInterval(() => { send(); status(); }, 16);
const menu = (a: PadAct) => link?.send({ t: 'h', m: { k: 'm', a } satisfies FromPhone });
/** Asks for a direct line between phone and computer. In the same Wi-Fi it answers much faster than the way over the internet. */
async function direct() {
  if (quick() || tries++ > 2) return; pc?.close(); dc = null; const mine = (pc = peer()); if (!mine) return; const line = mine.createDataChannel('pad', { ordered: false, maxRetransmits: 0 });
  line.onopen = () => { dc = line; send(true); }; line.onclose = () => { if (dc === line) dc = null; }; line.onmessage = e => { try { hear(JSON.parse(e.data)); } catch { /* not ours */ } };
  mine.onconnectionstatechange = () => { if (mine.connectionState === 'connected') tries = 0; if (mine.connectionState === 'failed' && pc === mine) setTimeout(() => { if (pc === mine) void direct(); }, 3000); };
  try { const sdp = await describe(mine); if (sdp && pc === mine) link?.send({ t: 'h', m: { k: 'rtc', sdp } satisfies FromPhone }); } catch { /* the room works too */ }
}

// --- Thumbs
let thumb: number | null = null, origin = 0; const R = 46, steer = $('steer'), knob = $('knob'), keys = new Map<number, { el: HTMLElement; bit: number; timer: number }>();
const place = () => { knob.style.transform = `translateX(${x * Math.min(70, steer.clientWidth / 2 - 50)}px)`; };
function release() { thumb = null; x = b = 0; for (const k of keys.values()) { k.el.classList.remove('on'); clearInterval(k.timer); } keys.clear(); steer.classList.remove('down'); place(); send(); }
document.addEventListener('pointerdown', e => {
  const el = (e.target as Element).closest<HTMLElement>('#steer, .key'); if (!el) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  if (el === steer) { if (thumb !== null) return; thumb = e.pointerId; const r = el.getBoundingClientRect(); origin = startAt(e.clientX, r.left, r.width, R); el.classList.add('down'); turn(e.clientX); send(true); return; }
  const bit = el.id === 'hop' ? HOP : el.id === 'cast' ? CAST : 0, a = el.dataset.a as PadAct | undefined; let timer = 0; el.classList.add('on'); navigator.vibrate?.(8);
  if (bit) { b |= bit; send(true); } else if (a) { menu(a); if (a !== 'ok' && a !== 'back') { let k = 0; timer = window.setInterval(() => { if (++k > 2) menu(a); }, 130); } } keys.set(e.pointerId, { el, bit, timer });
});
const turn = (px: number) => { origin = follow(origin, px, R); x = Math.max(-1, Math.min(1, (px - origin) / R)); if (Math.abs(x) < 0.08) x = 0; place(); };
addEventListener('pointermove', e => { if (e.pointerId === thumb) { turn(e.clientX); send(); } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, ev => {
  const e = ev as PointerEvent; if (t === 'pointerup') void awake(); if (e.pointerId === thumb) { thumb = null; x = 0; steer.classList.remove('down'); place(); send(true); return; }
  const k = keys.get(e.pointerId); if (!k) return; keys.delete(e.pointerId); clearInterval(k.timer); if ([...keys.values()].some(q => q.el === k.el)) return; k.el.classList.remove('on'); if (k.bit) { b &= ~k.bit; send(true); }
});
$('pause').addEventListener('click', () => menu('pause')); document.addEventListener('contextmenu', e => e.preventDefault());
// Keeps iPhones from scrolling, zooming or going back while a thumb steers.
for (const t of ['touchstart', 'touchmove']) document.addEventListener(t, e => { if (e.cancelable && !(e.target as Element).closest('button, input')) e.preventDefault(); }, { passive: false });

/** Keeps the screen on, and hides the address bar where the phone allows it. */
let lock: any = null; async function awake() { if (!document.fullscreenElement && view && matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {}); if (lock && !lock.released) return; try { lock = await (navigator as any).wakeLock.request('screen'); } catch { /* not offered */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); link?.send({ t: 'h', m: { k: 'bye' } }); } else { void awake(); send(true); } }); addEventListener('pagehide', () => link?.send({ t: 'h', m: { k: 'bye' } }));
$('form').addEventListener('submit', e => { e.preventDefault(); const c = clean(($('code') as HTMLInputElement).value); if (c.length !== 4) return; ($('code') as HTMLInputElement).blur(); if (location.hash.slice(1) === c) join(c); else location.hash = c; });
const start = () => { const c = clean(location.hash.slice(1)); if (c.length === 4) join(c); else note('Enter the code that the computer shows.', true); }; addEventListener('hashchange', start); start();
