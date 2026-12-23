import type { Bild, VomHandy } from './regeln.ts';
/** Connection to the room, for the TV and the phones. Uses only what even locked-down browsers offer. */
let ws: WebSocket | null = null, url = '', pong = 0, retry = 0, zu = false, reports = 0;
type Zustand = 'ok' | 'weg' | 'kein-raum' | 'voll' | 'ersetzt';
let hoeren: (m: any) => void = () => {}, zustand: (s: Zustand) => void = () => {};
/** Tells our own server what went wrong, without names. */
export function melde(wo: string, e: unknown) {
  const text = 'Schnee ' + wo + ': ' + ((e as any)?.message ?? e); console.warn(text); if (reports++ > 5) return;
  try { void fetch('/api/schnee/fehler', { method: 'POST', body: text.slice(0, 500) }).catch(() => {}); } catch { /* offline */ }
}
export function verbinde(code: string, wer: string, m: typeof hoeren, z: typeof zustand) { hoeren = m; zustand = z; url = (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host + '/api/schnee/' + code + '?' + wer; oeffne(); }
const roh = (o: unknown) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
export const vomHandy = (m: VomHandy) => roh({ t: 'h', m });
export const anHandy = (id: string | null, m: Bild) => roh({ t: 'b', id, m });
function oeffne() {
  let s: WebSocket; try { s = ws = new WebSocket(url); } catch (e) { melde('Verbindung', e); zustand('weg'); setTimeout(oeffne, 3000); return; }
  s.onopen = () => { retry = 0; pong = Date.now(); zustand('ok'); };
  s.onmessage = (e) => { pong = Date.now(); if (e.data !== 'pong') hoeren(JSON.parse(e.data)); };
  s.onclose = (e) => { if (ws !== s) return; ws = null; if (e.code === 4000 || e.code === 4001) { zu = true; zustand(e.reason as Zustand); return; } zustand('weg'); setTimeout(() => { if (!ws && !zu) oeffne(); }, Math.min(4000, 300 * 2 ** retry++)); };
}
function pruefe() { if (zu || !url) return; if (!ws) { oeffne(); return; } if (ws.readyState !== 1) return; const s = ws, t = Date.now(); s.send('ping'); setTimeout(() => { if (ws === s && pong < t) { ws = null; s.close(); zustand('weg'); oeffne(); } }, 4000); }
setInterval(pruefe, 12000); document.addEventListener('visibilitychange', () => { if (!document.hidden) pruefe(); });
