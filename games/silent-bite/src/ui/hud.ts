import type { Game } from '../game.ts';
import { COLORS } from '../render/cooks.ts';
import { heats, type Ev } from '../sim/kitchen.ts';
import { clock, h, img, kbd } from './dom.ts';
import { steps } from './screens.ts';

const NEWS: Record<string, string> = { goose: 'The goose is loose!', tide: 'High tide! Gravy is coming!', lean: 'Hold on, the house is leaning!', shadow: 'She is looking at you. Run!', shake: 'The furniture is getting up!', fire: 'Fire! Whack it out!', eat: 'Eaten. By dinner.', bite: 'It bit you! Whack first.', burst: 'Something got out of its crate!' };
/** Everything over the picture during a round: orders, points, time, news. */
export class Hud {
  el: HTMLElement; private g: Game; private tickets = h('div', { cls: 'tickets' }); private score = h('b'); private bar = h('i'); private marks: HTMLElement[]; private time = h('b'); private streak = h('span', { cls: 'streak' }); private news = h('p', { cls: 'news', role: 'status' }); private keys = h('div', { cls: 'hints' }); private map = new Map<number, { el: HTMLElement; bar: HTMLElement }>(); private shown = -1; private newsT = 0; private told = new Map<string, number>(); private hints: { a: HTMLElement; b: HTMLElement; cook: number }[] = []; big = h('div', { cls: 'count' });
  constructor(g: Game) {
    this.g = g; const t = g.kitchen.level.stars[g.kitchen.n - 1]; this.marks = t.map(v => h('i', { cls: 'mark', style: { left: `${(v / t[2]) * 100}%` } })); this.el = h('div', { cls: 'hud' }, this.tickets, h('div', { cls: 'points' }, this.score, h('div', { cls: 'bar' }, this.bar, this.marks), this.streak), h('div', { cls: 'time' }, this.time), this.news, this.keys, this.big);
    g.crew.forEach((c, i) => { const src = g.seats.all[c.seat]?.src; if (src !== 'k0' && src !== 'k1') return; const a = h('span'), b = h('span'); this.hints.push({ a, b, cook: i }); this.keys.append(h('p', { style: { '--c': COLORS[c.seat] } }, h('span', { cls: 'who' }), kbd(src === 'k0' ? 'Space' : 'Enter'), a, kbd(src === 'k0' ? 'E' : '/'), b)); });
  }
  tell(text: string, t = 2.2) { this.news.textContent = text; this.news.classList.remove('in'); void this.news.offsetWidth; this.news.classList.add('in'); this.newsT = t; }
  on(e: Ev) {
    const n = NEWS[e.k], often = ['burst', 'bite', 'eat', 'shake'].includes(e.k); if (n && (this.told.get(e.k) ?? 0) < (often ? 1 : 3) && !(e.k === 'fire' && this.newsT > 0.5)) { this.told.set(e.k, (this.told.get(e.k) ?? 0) + 1); this.tell(n); }
    if (e.k === 'wrong') this.tell('Nobody ordered that.', 1.4); if (e.k === 'miss') this.tell(`${e.text}: too late.`, 1.6);
    if (e.k === 'serve' || e.k === 'miss') { const q = this.g.stage!.screen(e.x, 1.6, e.z), p = h('b', { cls: 'pop ' + e.k, style: { left: `${q.x * 100}%`, top: `${Math.max(0.2, q.y) * 100}%` } }, (e.n! > 0 ? '+' : '') + e.n); this.el.append(p); setTimeout(() => p.remove(), 1300); }
  }
  tick(dt: number) {
    const k = this.g.kitchen, top = k.level.stars[k.n - 1]; if (this.newsT > 0 && (this.newsT -= dt) <= 0) this.news.classList.remove('in');
    for (const o of k.orders) { let t = this.map.get(o.id); if (!t) { const bar = h('i'), el = h('div', { cls: 'ticket' }, img(this.g.icons.guest(o.guest), 'guest'), h('div', { cls: 'parts' }, o.dish.parts.map(f => h('div', null, img(this.g.icons.food(f)), steps(this.g, f)))), h('div', { cls: 'left' }, bar)); this.tickets.append(el); t = { el, bar }; this.map.set(o.id, t); } const q = o.left / o.total; t.bar.style.transform = `scaleX(${q.toFixed(3)})`; t.el.classList.toggle('late', q < 0.28); }
    for (const [id, t] of this.map) if (!k.orders.some(o => o.id === id)) { this.map.delete(id); t.el.classList.add('out'); setTimeout(() => t.el.remove(), 350); }
    if (k.score !== this.shown) { this.shown = k.score; this.score.textContent = String(k.score); this.bar.style.transform = `scaleX(${Math.min(1, k.score / top[2])})`; this.marks.forEach((m, i) => m.classList.toggle('on', k.score >= top[i])); } this.streak.textContent = k.streak > 1 ? `Tips ×${Math.min(3, k.streak)}` : ''; const c = clock(k.left); if (this.time.textContent !== c) this.time.textContent = c; this.time.parentElement!.classList.toggle('late', k.left < 30);
    for (const q of this.hints) { const t = k.hint(k.cooks[q.cook]); if (q.a.textContent !== (t.a || 'Grab')) q.a.textContent = t.a || 'Grab'; q.a.classList.toggle('idle', !t.a); if (q.b.textContent !== t.b) q.b.textContent = t.b; }
  }
  /** How many stoves are sizzling, for the sound. */
  get frying() { return this.g.kitchen.spots.filter(s => heats(s.type) && s.item && !s.fire).length; }
}
