import { DurableObject } from 'cloudflare:workers';
/** Only /api/* runs this code; every other address is a plain file. A room passes messages between one big screen and up to eight phones: /api/schnee/* for Lanternfall, /api/pads/* for Polterprix, Sproutbreak, Hullabaloo and Higgledy. */
interface Env { SCHNEE: DurableObjectNamespace<Schnee>; ASSETS: Fetcher }
const LETTERS = 'BCDFGHJKLMNPRSTVWXZ', KEEP_MS = 24 * 60 * 60 * 1000;
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), path = url.pathname;
    const [, game, rest] = path.match(/^\/api\/(schnee|pads)\/(.+)$/) ?? [], room = (code: string) => env.SCHNEE.getByName(game === 'pads' ? 'pads-' + code : code);
    if (rest === 'raum' && req.method === 'POST') {
      for (let i = 0; i < 5; i++) { const code = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => LETTERS[b % LETTERS.length]).join(''); if (await room(code).create()) return Response.json({ code }); }
      return new Response('Kein Raum frei', { status: 503 });
    }
    if (path === '/api/schnee/fehler' && req.method === 'POST') { if (Number(req.headers.get('Content-Length') ?? 9999) <= 2000) console.error('Geraet', JSON.stringify({ text: (await req.text()).slice(0, 500), browser: req.headers.get('User-Agent') })); return new Response(null, { status: 204 }); }
    if (rest && /^[A-Z]{4}$/.test(rest) && req.headers.get('Upgrade') === 'websocket') { const o = req.headers.get('Origin'); if (o && new URL(o).host !== url.host) return new Response('Falsche Herkunft', { status: 403 }); return room(rest).fetch(req); }
    return path.startsWith('/api/') ? new Response('Nicht gefunden', { status: 404 }) : env.ASSETS.fetch(req);
  },
};
type Tag = { id: string | null };
export class Schnee extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) { super(ctx, env as any); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async create(): Promise<boolean> { if (await this.ctx.storage.get('at')) return false; await this.ctx.storage.put('at', Date.now()); await this.ctx.storage.setAlarm(Date.now() + KEEP_MS); return true; }
  private open(tag: string, except?: WebSocket) { return this.ctx.getWebSockets(tag).filter((w) => w !== except && w.readyState === WebSocket.OPEN); }
  private say(tag: string, m: unknown, except?: WebSocket) { const s = JSON.stringify(m); for (const w of this.open(tag, except)) try { w.send(s); } catch { /* closing */ } }
  private ids() { return [...new Set(this.open('handy').map((w) => (w.deserializeAttachment() as Tag).id!))]; }
  async fetch(req: Request): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair()), q = new URL(req.url).searchParams, id = q.get('id');
    const refuse = (why: string) => { server.accept(); server.close(4000, why); return new Response(null, { status: 101, webSocket: client }); };
    if (!(await this.ctx.storage.get('at'))) return refuse('kein-raum');
    if (id === null ? q.get('tv') === null : !/^[a-z0-9]{8,40}$/.test(id)) return refuse('kein-raum');
    if (id && !this.ids().includes(id) && this.ids().length >= 8) return refuse('voll');
    for (const old of this.open(id ?? 'tv')) old.close(4001, 'ersetzt');
    this.ctx.acceptWebSocket(server, id ? [id, 'handy'] : ['tv']); server.serializeAttachment({ id } satisfies Tag);
    if (id) { this.say('tv', { t: 'da', id }); if (!this.open('tv').length) server.send(JSON.stringify({ t: 'tv', an: false })); } else { server.send(JSON.stringify({ t: 'alle', ids: this.ids() })); this.say('handy', { t: 'tv', an: true }); }
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== 'string' || data.length > 4000) return; let m: any; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return;
    const { id } = ws.deserializeAttachment() as Tag; if (id) { if (m.t === 'h') this.say('tv', { t: 'h', id, m: m.m }); } else if (m.t === 'b') this.say(typeof m.id === 'string' ? m.id : 'handy', { t: 'b', m: m.m });
  }
  webSocketClose(ws: WebSocket) { this.gone(ws); }
  webSocketError(ws: WebSocket) { this.gone(ws); }
  private gone(ws: WebSocket) { const { id } = ws.deserializeAttachment() as Tag; if (this.open(id ?? 'tv', ws).length) return; if (id) this.say('tv', { t: 'weg', id }); else this.say('handy', { t: 'tv', an: false }); }
  async alarm() { for (const w of this.ctx.getWebSockets()) w.close(4000, 'kein-raum'); await this.ctx.storage.deleteAll(); }
}
