import { describe, Link, openRoom, peer } from '../../../shared/link.ts';
import { ACTS, type FromPhone, type PadAct, Slot, Slots, type ToPhone, type View } from './pads.ts';

const KEY = 'polterprix.room';
/** The game's side: keeps the room open, knows the phones and tells them what to show. */
export class Phones extends Slots {
  code = ''; /** How many play: a new phone replaces a lost one of theirs before it becomes a spare one. */ players = 2; failed = false; /** Counts every change that a screen may want to show. */ version = 0; onMenu: (slot: number, a: PadAct) => void = () => {}; /** A phone reports for the first time since this page opened. */ onJoin: (slot: number) => void = () => {}; onGone: (slot: number) => void = () => {}; onBack: (slot: number) => void = () => {}; /** `pressed`: the buttons that went down just now. */ onInput: (slot: number, pressed: number) => void = () => {};
  private link: Link | null = null; private lines = new Map<string, { pc: RTCPeerConnection; dc: RTCDataChannel | null }>(); private lock: any = null; private opening = false;
  constructor() { super(); document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.awake(); }); }
  /** Opens the room, or returns to the one from before a reload so the phones needn't scan again. */
  async open() {
    if (this.link || this.opening) return; this.opening = true; this.failed = false; this.version++;
    try { let code = sessionStorage.getItem(KEY) ?? ''; if (!code) { code = await openRoom(); try { sessionStorage.setItem(KEY, code); } catch { /* works without */ } } this.connect(code); } catch (e) { console.warn(e); this.failed = true; } this.opening = false; this.version++;
  }
  get known() { try { return !!sessionStorage.getItem(KEY); } catch { return false; } }
  get address() { return new URL('phone', location.href.split(/[?#]/)[0]).href; }
  private connect(code: string) {
    this.code = code; this.recall(); this.link = new Link(code, 'tv', m => { if (m.t === 'h') this.from(m.id, m.m); }, s => {
      if (s === 'ok' || s === 'lost') { this.failed = s === 'lost' && !this.count(); this.version++; return; }
      // The room is a day old, or the game is open in a second window: that needs a new room.
      this.link = null; this.code = ''; try { sessionStorage.removeItem(KEY); } catch { /* works without */ } if (s === 'gone') void this.open(); else { this.failed = true; this.version++; }
    });
  }
  private from(id: string, m: FromPhone) {
    if (typeof id !== 'string' || !m) return; if (m.k === 'rtc') return void this.answer(id, m.sdp); const now = performance.now();
    if (m.k === 'bye') { const i = this.slots.findIndex(s => s?.id === id); if (i >= 0 && this.slots[i]!.on) { this.lose(this.slots[i]!); this.version++; this.onGone(i); } return; }
    const fresh = !this.slots.some(s => s?.id === id), at = this.place(id, now, this.players); if (at < 0) return this.to(id, { k: 'view', view: { v: 0, s: 'full', p: 0, many: true, c: '#ff4d2e', name: '', spell: '', trial: false } });
    const s = this.slots[at]!; if (fresh) { this.version++; this.remember(); void this.awake(); } if (!s.n) this.onJoin(at); const i = this.slots.indexOf(s); // Joining may have moved it.
    if (m.k === 'i') { const old = s.b; if (this.input(s, m, now)) { this.version++; this.onBack(i); } if (s.b & ~old || Math.abs(s.x) > 0.3) this.onInput(i, s.b & ~old); this.quick(id, { k: 'echo', n: m.n }); } else if (m.k === 'm' && ACTS.includes(m.a)) { this.onInput(i, 0); this.onMenu(i, m.a); }
  }
  private to(id: string, m: ToPhone) { this.link?.send({ t: 'b', id, m }); }
  /** The direct line may lose a message, so only what is worthless a moment later goes there. */
  private quick(id: string, m: ToPhone) { const dc = this.lines.get(id)?.dc; if (dc?.readyState !== 'open') return false; try { dc.send(JSON.stringify(m)); return true; } catch { return false; } }
  /** Moves phones to the places of the first n players, where some are free. */
  seat(n: number) { this.players = n; if (this.pack(n)) { this.version++; this.remember(); } }
  /** Who is which player survives a reload. */
  private remember() { try { sessionStorage.setItem(KEY + '.ids', JSON.stringify(this.slots.map(s => s?.id ?? null))); } catch { /* works without */ } }
  private recall() { if (this.slots.some(Boolean)) return; try { (JSON.parse(sessionStorage.getItem(KEY + '.ids') ?? '[]') as unknown[]).slice(0, this.slots.length).forEach((id, i) => { if (typeof id === 'string') { const s = (this.slots[i] = new Slot(id, 0)); s.on = false; } }); } catch { /* works without */ } }
  /** Back to the keyboard. The room stays, so the same phones can return. */
  close() { this.link?.close(); this.link = null; for (const l of this.lines.values()) l.pc.close(); this.lines.clear(); for (const s of this.slots) if (s) this.lose(s); this.version++; }
  private async answer(id: string, sdp: string) {
    this.lines.get(id)?.pc.close(); this.lines.delete(id); const pc = peer(); if (!pc) return; const line = { pc, dc: null as RTCDataChannel | null }; this.lines.set(id, line);
    pc.ondatachannel = e => { line.dc = e.channel; e.channel.onmessage = q => { try { this.from(id, JSON.parse(q.data)); } catch { /* not ours */ } }; }; pc.onconnectionstatechange = () => { if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) line.dc = null; };
    try { await pc.setRemoteDescription({ type: 'offer', sdp }); const mine = await describe(pc); if (mine) this.link?.send({ t: 'b', id, m: { k: 'rtc', sdp: mine } }); } catch (e) { console.warn('No direct line:', e); pc.close(); this.lines.delete(id); }
  }
  /** Call once per picture. `look` says what the phone in this place should show. */
  tick(look: (slot: number) => Omit<View, 'v'>) {
    const now = performance.now(); for (const i of this.silent(now)) { this.version++; this.onGone(i); }
    this.slots.forEach((s, i) => { if (!s?.on) return; const view = look(i), t = JSON.stringify(view), changed = t !== s.view; if (changed) { s.view = t; s.v++; } if (changed || (s.seenView !== s.v && now - s.sentAt > 900)) { s.sentAt = now; this.to(s.id, { k: 'view', view: { ...view, v: s.v } }); } });
  }
  buzz(i: number, ms: number) { const s = this.slots[i]; if (s?.on && !this.quick(s.id, { k: 'buzz', ms })) this.to(s.id, { k: 'buzz', ms }); }
  /** Nobody touches the computer now, so its screen would go dark. */
  private async awake() { if (!this.count() || document.hidden || (this.lock && !this.lock.released)) return; try { this.lock = await (navigator as any).wakeLock.request('screen'); } catch { /* not offered */ } }
}
