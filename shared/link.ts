/** The connection between the game and the phones: a room on our server, and a direct line when both devices allow it. */
export type LinkState = 'ok' | 'lost' | 'gone' | 'full' | 'replaced';
const API = '/api/pads/';
/** Opens a room and returns its four letters. */
export async function openRoom(): Promise<string> { const r = await fetch(API + 'raum', { method: 'POST' }); if (!r.ok) throw new Error('No room: ' + r.status); return (await r.json()).code; }

/** A WebSocket that notices a dead connection and comes back by itself. */
export class Link {
  private ws: WebSocket | null = null; private heard = 0; private tries = 0; private done = false; private timer = 0; private url: string; private hear: (m: any) => void; private state: (s: LinkState) => void;
  constructor(code: string, who: string, hear: (m: any) => void, state: (s: LinkState) => void) {
    this.url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${API}${code}?${who}`; this.hear = hear; this.state = state;
    this.timer = window.setInterval(this.check, 10000); addEventListener('online', this.check); document.addEventListener('visibilitychange', this.check); this.open();
  }
  send(m: unknown) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { this.done = true; clearInterval(this.timer); removeEventListener('online', this.check); document.removeEventListener('visibilitychange', this.check); this.ws?.close(); this.ws = null; }
  private open() {
    const s = (this.ws = new WebSocket(this.url));
    s.onopen = () => { this.tries = 0; this.heard = Date.now(); this.state('ok'); };
    s.onmessage = e => { this.heard = Date.now(); if (e.data !== 'pong') this.hear(JSON.parse(e.data)); };
    s.onclose = e => {
      if (this.ws !== s) return; this.ws = null;
      if (e.code === 4000 || e.code === 4001) { this.close(); return this.state(e.code === 4001 ? 'replaced' : e.reason === 'voll' ? 'full' : 'gone'); }
      this.state('lost'); setTimeout(() => { if (!this.ws && !this.done) this.open(); }, Math.min(4000, 300 * 2 ** this.tries++));
    };
  }
  private check = () => {
    if (this.done || document.hidden) return; const s = this.ws; if (!s) return this.open(); if (s.readyState !== 1) return;
    const t = Date.now(); s.send('ping'); setTimeout(() => { if (this.ws !== s || this.done || this.heard >= t) return; this.ws = null; s.close(); this.state('lost'); this.open(); }, 3000);
  };
}

/** A direct line between two devices. Locked-down phones don't offer it: then this returns null. */
export function peer(): RTCPeerConnection | null { try { return new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] }); } catch { return null; } }
/** The own description with all found addresses, short enough for one message. */
export async function describe(pc: RTCPeerConnection): Promise<string | null> {
  await pc.setLocalDescription();
  if (pc.iceGatheringState !== 'complete') await new Promise<void>(r => { pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') r(); }); setTimeout(r, 1200); });
  const sdp = (pc.localDescription?.sdp ?? '').split('\r\n').filter(l => !/^a=candidate:.* tcp /i.test(l)).join('\r\n'); return sdp && sdp.length < 3600 ? sdp : null;
}
