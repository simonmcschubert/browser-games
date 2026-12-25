import { describe, Link, peer } from '../../../shared/link.ts';
import { BEAT, Stick, type FromPhone, type ToPhone, type View } from './pads.ts';
/** The phone is only a controller. It must never need 3D, sound, web fonts or a direct line: some iPhones block them. */
const $ = (id: string) => document.getElementById(id)!, body = document.body, clean = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const note = (t: string, form = false) => { body.dataset.s = 'note'; $('text').textContent = t; $('form').hidden = !form; release(); };
let id = ''; try { id = localStorage.getItem('silentbite.phone') ?? ''; } catch { /* private mode */ }
if (!/^[a-z0-9]{12}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), v => (v % 36).toString(36)).join(''); try { localStorage.setItem('silentbite.phone', id); } catch { /* private mode */ } }

let link: Link | null = null, view: View | null = null, here = false, linked = false;
function join(code: string) {
  link?.close(); view = null; here = false; note('Connecting …');
  link = new Link(code, 'id=' + id, m => { if (m.t === 'b') hear(m.m); else if (m.t === 'tv') { here = m.an; if (m.an) { tries = 0; echo = -1e9; void direct(); send(true); } else { view = null; note('The kitchen is closed. Open Sproutbreak on the computer.'); } } }, s => {
    linked = s === 'ok'; if (s === 'ok') { here = true; tries = 0; send(true); void direct(); } else if (s === 'gone') note('This code is no longer valid. Scan the code on the big screen again, or enter it here.', true); else if (s === 'full') note('Too many phones are connected.'); else if (s === 'replaced') note('The controller is open in another tab.'); else if (!view) note('No connection. Trying again …'); status();
  });
}
function hear(m: ToPhone) {
  if (m.k === 'rtc') return void pc?.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
  if (m.k === 'echo') { echo = performance.now(); return; }
  if (m.k === 'buzz') { navigator.vibrate?.(m.ms); if (m.ms > 100) { body.classList.remove('hit'); void body.offsetWidth; body.classList.add('hit'); } return; }
  if (m.k === 'view') show(m.view);
}
function show(w: View) {
  if (w.s === 'full') { view = null; return note('Four cooks are in the kitchen already.'); } if (w.s === 'wait') { view = null; return note('You can join when this kitchen closes.'); }
  view = w; body.dataset.s = 'pad'; body.dataset.mode = w.s; body.classList.toggle('lead', !!w.lead); body.style.setProperty('--c', w.c); $('name').textContent = w.name; for (const k of ['a', 'b'] as const) { const el = $(k); el.firstElementChild!.textContent = w[k] || (w.s === 'cook' ? 'Grab' : ''); el.classList.toggle('dull', !w[k]); el.classList.toggle('go', w.go === k); } $('note2').textContent = w.note; send(true);
}
const status = () => { $('bad').textContent = view && !linked && !quick() ? 'Connection lost …' : ''; };

// --- Sending. The state goes out at once when it changes, and now and then so the game knows the phone is there.
/** Starts at the clock, so a reloaded page never counts lower than before. */
let n = Date.now(), b = 0, sent = '', at = 0, repeat = 0, echo = -1e9, pc: RTCPeerConnection | null = null, dc: RTCDataChannel | null = null, tries = 0; const taps = [0, 0];
const quick = () => dc?.readyState === 'open' && performance.now() - echo < 1000, step = (v: number) => Math.round(v * 16) / 16;
function send(now = false) {
  if (!link || !here || document.hidden) return; const t = performance.now(), s = `${step(stick.x)},${step(stick.y)},${b},${taps}`, fresh = s !== sent; if (!now && !fresh && !repeat && t - at < BEAT) return; if (!now && fresh && t - at < (quick() ? 14 : 40)) return;
  // The direct line may lose a message, so every change goes out three times there.
  repeat = fresh ? 2 : Math.max(0, repeat - 1); if (!quick() && !fresh && !now && t - at < BEAT) return; sent = s; at = t; const m: FromPhone = { k: 'i', n: ++n, x: step(stick.x), y: step(stick.y), b, ta: taps[0], tb: taps[1], v: view?.v ?? -1 };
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

// --- Fingers: the left thumb walks anywhere on the left side, the right thumb has two buttons.
const stick = new Stick(), keys = new Map<number, number>();
function draw() { const p = $('stick'); p.classList.toggle('down', stick.down); if (!stick.down) { $('ring').style.transform = $('knob').style.transform = ''; return; } const r = p.getBoundingClientRect(), x = stick.ox - r.left, y = stick.oy - r.top; $('ring').style.transform = `translate(${x}px, ${y}px)`; $('knob').style.transform = `translate(${x + stick.x * Stick.R}px, ${y + stick.y * Stick.R}px)`; }
function release() { if (stick.id !== null) stick.lift(stick.id); keys.clear(); b = 0; for (const k of ['a', 'b']) $(k).classList.remove('on'); draw(); send(); }
document.addEventListener('pointerdown', e => {
  const el = (e.target as Element).closest<HTMLElement>('#stick, #a, #b'); if (!el) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  if (el.id === 'stick') { stick.press(e.pointerId, e.clientX, e.clientY); draw(); return; } const i = el.id === 'a' ? 0 : 1; keys.set(e.pointerId, i); taps[i]++; b |= 1 << i; el.classList.add('on'); navigator.vibrate?.(8); send(true);
});
addEventListener('pointermove', e => { stick.move(e.pointerId, e.clientX, e.clientY); draw(); send(); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, ev => { const e = ev as PointerEvent; if (t === 'pointerup') void awake(); if (stick.lift(e.pointerId)) draw(); const i = keys.get(e.pointerId); if (i !== undefined) { keys.delete(e.pointerId); if (![...keys.values()].includes(i)) { b &= ~(1 << i); $(i ? 'b' : 'a').classList.remove('on'); } } send(true); });
$('pause').addEventListener('click', () => link?.send({ t: 'h', m: { k: 'pause' } satisfies FromPhone })); document.addEventListener('contextmenu', e => e.preventDefault());
// Keeps iPhones from scrolling, zooming or going back while a thumb walks.
for (const t of ['touchstart', 'touchmove']) document.addEventListener(t, e => { if (e.cancelable && !(e.target as Element).closest('button, input')) e.preventDefault(); }, { passive: false });

/** Keeps the screen on, and hides the address bar where the phone allows it. */
let lock: any = null; async function awake() { if (!document.fullscreenElement && view && matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {}); if (lock && !lock.released) return; try { lock = await (navigator as any).wakeLock.request('screen'); } catch { /* not offered */ } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); link?.send({ t: 'h', m: { k: 'bye' } }); } else { void awake(); send(true); } }); addEventListener('pagehide', () => link?.send({ t: 'h', m: { k: 'bye' } }));
$('form').addEventListener('submit', e => { e.preventDefault(); const c = clean(($('code') as HTMLInputElement).value); if (c.length !== 4) return; ($('code') as HTMLInputElement).blur(); if (location.hash.slice(1) === c) join(c); else location.hash = c; });
const start = () => { const c = clean(location.hash.slice(1)); if (c.length === 4) join(c); else note('Enter the code from the big screen.', true); }; addEventListener('hashchange', start); start();
