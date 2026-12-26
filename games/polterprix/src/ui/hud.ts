import { colorOf, GHOSTS, HEXES, type SpellId, SPELLS } from '../sim/data.ts';
import { type Ev, type Race, type Racer } from '../sim/race.ts';
import { h, kbd, ord, time } from './dom.ts';
import { keysFor, type Controls } from '../input.ts';
import { save } from '../store.ts';
import { spellSvg } from './spells.ts';

/** What a player steers with. */
type Hands = Pick<Controls, 'device' | 'setOf'>;
/** Two views lie side by side or on top of each other. Three and four are two by two; with three the free quarter shows the map. */
export type Layout = 'one' | 'side' | 'stack' | 'four';
export const layout = (n: number): Layout => (n < 2 ? 'one' : n > 2 ? 'four' : save.settings.split);
/** The keys of one player, shown while the countdown runs. */
function keyCard(p: number, hands: Hands, trial: boolean) {
  const by = hands.device(p) ?? 'phone', row = (k: HTMLElement[], t: string) => h('div', null, h('span', null, k), h('b', null, t)), K = (a: 'left' | 'right' | 'cast', pad = '', phone = '') => (by === 'keys' ? kbd(keysFor(hands.setOf(p), a)[0]) : kbdText(by === 'pad' ? pad : phone));
  return h('div', { cls: 'card-keys' }, row(by === 'keys' ? [K('left'), K('right')] : [K('left', 'Stick', 'Slide')], 'steer'), trial ? null : row([K('cast', 'X', 'Double tap')], 'cast a spell'));
}
const kbdText = (t: string) => h('span', { cls: 'kbd' }, t);
class Panel {
  el: HTMLElement; rank = h('b'); suf = h('i'); lap = h('span'); clock = h('span'); pic = h('div', { cls: 'pic' }); does = h('b', { cls: 'does' }); msg = h('div', { cls: 'msg' }); big = h('div', { cls: 'big' }); flash = h('div', { cls: 'flash' }); wrong = 0; msgT = 0; private last: Record<string, string> = {}; bar = h('div', { cls: 'charge' }, h('i'));
  card: HTMLElement; private key = h('span', { cls: 'key' });
  r: Racer; private hands: Hands; constructor(r: Racer, race: Race, hands: Hands) { this.r = r; this.hands = hands;
    const trial = race.cfg.mode === 'trial', solo = race.racers.length === 1; this.card = keyCard(r.e.human, hands, trial);
    this.el = h('div', { cls: 'hud', style: { '--me': colorOf(r.e) } }, this.flash, h('div', { cls: 'hud-top' }, h('div', { cls: 'chip' }, this.lap), h('div', { cls: 'chip thin' }, this.clock)), solo ? null : h('div', { cls: 'rank' }, this.rank, this.suf), trial ? null : h('div', { cls: 'spell' }, this.key, this.pic, this.does), this.bar, this.card, this.big, this.msg);
  }
  /** Shows the spell in hand, what it does, and the key that casts it. */
  hold(s: SpellId | '') { this.does.textContent = s && SPELLS[s].does; this.pic.innerHTML = s && spellSvg(s); const p = this.r.e.human, by = this.hands.device(p); this.key.replaceChildren(by === 'keys' ? kbd(keysFor(this.hands.setOf(p), 'cast')[0]) : kbdText(by === 'pad' ? 'X' : 'Double tap')); this.pic.parentElement?.classList.toggle('on', !!s); }
  put(k: string, v: string, f: (v: string) => void) { if (this.last[k] !== v) { this.last[k] = v; f(v); } }
  say(t: string, cls = '', dur = 1.5) { this.msg.className = 'msg ' + cls; this.msg.textContent = t; void this.msg.offsetWidth; this.msg.classList.add('in'); this.msgT = dur; }
  shout(t: string, cls = '') { this.big.className = 'big ' + cls; this.big.textContent = t; void this.big.offsetWidth; this.big.classList.add('in'); }
}
const BY: Record<string, string> = { tumble: 'Bonked by', spin: 'Spun by', squash: 'Flattened by', duck: 'Quacked by' };
export class Hud {
  el = h('div', { cls: 'huds' }); panels: Panel[]; map: HTMLCanvasElement; hex = h('div', { cls: 'hexbar' }); private pts: [number, number][] = []; private bg: HTMLCanvasElement; private hexT = h('i'); private lastMap = 0;
  race: Race; layout: Layout; constructor(race: Race, hands: Hands) { this.race = race;
    this.panels = race.racers.filter(r => r.isHuman).sort((a, b) => a.e.human - b.e.human).map(r => new Panel(r, race, hands)); const n = this.panels.length; this.layout = layout(n); this.el.classList.add(this.layout); if (n === 3) this.el.classList.add('spare'); this.panels.forEach(p => this.el.append(p.el)); if (n > 1) this.el.append(h('div', { cls: 'divider' })); if (n > 2) this.el.append(h('div', { cls: 'divider flat' }));
    // Drawn on a field of 260 by 260, with twice as many pixels.
    const field = (cls: string) => { const c = h('canvas', { cls, width: 520, height: 520 }); c.getContext('2d')!.scale(2, 2); return c; }; this.map = field('map'); this.bg = field(''); this.el.append(this.map, this.hex); this.drawBg();
  }
  private drawBg() {
    const t = this.race.track; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < t.n; i++) { a = Math.min(a, t.P[i * 3]); b = Math.max(b, t.P[i * 3]); c = Math.min(c, t.P[i * 3 + 2]); d = Math.max(d, t.P[i * 3 + 2]); }
    const k = 212 / Math.max(b - a, d - c), ox = 130 - ((a + b) / 2) * k, oy = 130 - ((c + d) / 2) * k; for (let i = 0; i < t.n; i++) this.pts.push([t.P[i * 3] * k + ox, t.P[i * 3 + 2] * k + oy]);
    const g = this.bg.getContext('2d')!; g.lineJoin = 'round'; const path = () => { g.beginPath(); this.pts.forEach((p, i) => (i % 4 ? 0 : g.lineTo(...p))); g.closePath(); }; g.strokeStyle = '#1a0b2e'; g.lineWidth = 17; path(); g.stroke(); g.strokeStyle = '#fff3dc'; g.lineWidth = 9; path(); g.stroke(); const [x, y] = this.pts[0]; g.fillStyle = '#ff4d2e'; g.fillRect(x - 9, y - 3, 18, 6);
  }
  onEvent(e: Ev) {
    if (e.t === 'count') this.panels.forEach(p => p.shout(String(e.d), 'n' + e.d)); if (e.t === 'go') this.panels.forEach(p => p.shout('Boo!', 'go'));
    if (e.t === 'hex') { const x = HEXES[e.d as keyof typeof HEXES]; this.hex.replaceChildren(h('small', null, 'Wild hex'), h('b', null, x.name), h('span', null, x.text), h('em', null, this.hexT)); this.hex.className = 'hexbar in'; } if (e.t === 'hexEnd') this.hex.className = 'hexbar';
    const p = this.panels.find(q => q.r.i === e.r); if (!p) return; const who = (i: number) => (i >= 0 ? GHOSTS[this.race.racers[i].e.ghost].name : '');
    switch (e.t) {
      case 'cast': p.say(SPELLS[e.d.sp as keyof typeof SPELLS].name + '!', 'cast', 1.2); break;
      case 'hit': p.say(e.d.by >= 0 && e.d.by !== e.r ? `${BY[e.d.k]} ${who(e.d.by)}` : e.d.k === 'squash' ? 'Splat!' : 'Ouch!', 'bad'); p.flash.className = 'flash hit'; void p.flash.offsetWidth; p.flash.classList.add('go'); break;
      case 'dodge': p.say('Dodged!', 'good', 1); break;
      case 'final': p.shout('Final lap', 'final'); break; case 'lap': if (e.d <= this.race.cfg.laps && e.d < this.race.cfg.laps) p.say(`Lap ${e.d} · ${time(p.r.lapTimes[p.r.lapTimes.length - 1])}`, '', 1.6); else if (this.race.cfg.mode === 'trial') p.say(time(p.r.lapTimes[p.r.lapTimes.length - 1]), '', 1.6); break;
      case 'finish': p.shout(this.race.racers.length > 1 ? `${p.r.rank + 1}${ord(p.r.rank + 1)} place` : 'Finished', 'go'); break;
      case 'boost': if (e.d === 'start') p.say('Rocket start!', 'good', 1); if (e.d === 'draft') p.say('Slipstream', 'good', 0.8); break; case 'trick': p.say(['Flip!', 'Twirl!', 'Spooky!', 'Fancy!'][Math.floor(Math.random() * 4)], 'good', 0.7); break;
    }
  }
  update(dt: number) {
    const race = this.race, c = race.cfg;
    for (const p of this.panels) {
      const r = p.r; p.put('card', race.time < 0.4 ? 'on' : '', v => p.card.classList.toggle('on', !!v)); p.put('rank', String(r.rank + 1), v => { p.rank.textContent = v; p.suf.textContent = ord(+v); p.el.dataset.rank = v; }); p.put('lap', `Lap ${Math.min(c.laps, Math.max(1, r.lap))}/${c.laps}`, v => (p.lap.textContent = v)); p.put('clock', time(r.done ? r.time : Math.max(0.001, race.time)).replace('–', '0:00.00'), v => (p.clock.textContent = v));
      p.put('spell', r.spell ?? '', v => p.hold(v as SpellId | ''));
      p.put('charge', r.driftDir ? String(r.driftLevel) : '', v => { p.bar.className = 'charge ' + (v === '' ? '' : 'on l' + v); }); if (r.driftDir) (p.bar.firstChild as HTMLElement).style.transform = `scaleX(${Math.min(1, r.charge / 2.1)})`;
      if (p.msgT > 0 && (p.msgT -= dt) <= 0) p.msg.classList.remove('in');
    }
    if (race.hex) this.hexT.style.transform = `scaleX(${Math.max(0, race.hex.t / 14)})`;
    if ((this.lastMap += dt) > 0.05) { this.lastMap = 0; const g = this.map.getContext('2d')!; g.clearRect(0, 0, 260, 260); g.drawImage(this.bg, 0, 0, 260, 260); const n = this.pts.length; for (const r of [...race.racers].sort((a, b) => a.e.human - b.e.human)) { const i = Math.floor((((r.dist % race.L) + race.L) % race.L) / race.track.ds) % n, [x, y] = this.pts[i]; const big = this.layout === 'four' && this.panels.length > 3 ? 1.5 : 1, R = (r.isHuman ? 12 : 7) * big; g.fillStyle = colorOf(r.e); g.strokeStyle = '#1a0b2e'; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke(); if (r.isHuman) { g.fillStyle = '#1a0b2e'; g.font = `800 ${15 * big}px "Bricolage Grotesque"`; g.textAlign = 'center'; g.fillText(String(r.e.human + 1), x, y + 5.5 * big); } } }
  }
}
