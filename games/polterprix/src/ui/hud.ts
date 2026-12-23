import { GHOSTS, HEXES, RUNES, spellFor, SPELLS } from '../sim/data.ts';
import { CANDLE_GOAL, type Ev, type Race, type Racer } from '../sim/race.ts';
import { h, kbd, ord, time } from './dom.ts';
import { keysFor } from '../input.ts';

const GLYPH = ['<path d="M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-3 1-6 1-10z"/>', '<path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>', '<circle cx="12" cy="6.4" r="4"/><circle cx="17.6" cy="10.6" r="4"/><circle cx="15.4" cy="17" r="4"/><circle cx="8.6" cy="17" r="4"/><circle cx="6.4" cy="10.6" r="4"/><circle cx="12" cy="12" r="2.6" fill="#1a0b2e"/>', '<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>'];
export const runeSvg = (t: number) => `<svg viewBox="0 0 24 24" fill="${RUNES[t].color}" stroke="#1a0b2e" stroke-width="1.6" stroke-linejoin="round">${GLYPH[t]}</svg>`;

/** The keys of one player, shown while the countdown runs. */
function keyCard(p: number, pad: boolean, trial: boolean) {
  const row = (k: HTMLElement[], t: string) => h('div', null, h('span', null, k), h('b', null, t)), K = (a: 'left' | 'right' | 'drift' | 'cast', t: string) => (pad ? kbdText(t) : kbd(keysFor(p, a)[0]));
  return h('div', { cls: 'card-keys' }, row(pad ? [kbdText('Stick')] : [K('left', ''), K('right', '')], 'steer'), row([K('drift', 'R1')], 'hop, hold to drift'), trial ? null : row([K('cast', 'X')], 'cast a spell'));
}
const kbdText = (t: string) => h('span', { cls: 'kbd' }, t);
class Panel {
  el: HTMLElement; rank = h('b'); suf = h('i'); lap = h('span'); clock = h('span'); runes = [h('div', { cls: 'rune' }), h('div', { cls: 'rune' })]; spell = h('div', { cls: 'spell' }); msg = h('div', { cls: 'msg' }); big = h('div', { cls: 'big' }); souls = h('div', { cls: 'souls' }); flash = h('div', { cls: 'flash' }); wrong = 0; msgT = 0; private last: Record<string, string> = {}; bar = h('div', { cls: 'charge' }, h('i'));
  card: HTMLElement; private key = h('span', { cls: 'key' }); private name = h('span');
  r: Racer; private onPad: boolean[]; constructor(r: Racer, race: Race, onPad: boolean[]) { this.r = r; this.onPad = onPad;
    const trial = race.cfg.mode === 'trial', solo = race.racers.length === 1; this.card = keyCard(r.e.human, onPad[r.e.human], trial); this.spell.append(this.name, this.key);
    this.el = h('div', { cls: 'hud', style: { '--me': GHOSTS[r.e.ghost].color } }, this.flash, h('div', { cls: 'hud-top' }, h('div', { cls: 'chip' }, this.lap), race.cfg.mode === 'candle' ? null : h('div', { cls: 'chip thin' }, this.clock)), solo ? null : h('div', { cls: 'rank' }, this.rank, this.suf), trial ? null : h('div', { cls: 'runes' }, this.spell, this.runes), this.bar, this.card, this.big, this.msg, race.cfg.mode === 'candle' ? this.souls : null);
  }
  /** Names the spell in hand and the key that casts it. */
  hold(t: string) { this.name.textContent = t; const p = this.r.e.human; this.key.replaceChildren(this.onPad[p] ? kbdText('X') : kbd(keysFor(p, 'cast')[0])); this.spell.classList.toggle('on', !!t); }
  put(k: string, v: string, f: (v: string) => void) { if (this.last[k] !== v) { this.last[k] = v; f(v); } }
  say(t: string, cls = '', dur = 1.5) { this.msg.className = 'msg ' + cls; this.msg.textContent = t; void this.msg.offsetWidth; this.msg.classList.add('in'); this.msgT = dur; }
  shout(t: string, cls = '') { this.big.className = 'big ' + cls; this.big.textContent = t; void this.big.offsetWidth; this.big.classList.add('in'); }
}
const BY: Record<string, string> = { tumble: 'Bonked by', spin: 'Spun by', squash: 'Flattened by', duck: 'Quacked by' };
export class Hud {
  el = h('div', { cls: 'huds' }); panels: Panel[]; map: HTMLCanvasElement; hex = h('div', { cls: 'hexbar' }); private pts: [number, number][] = []; private bg: HTMLCanvasElement; private hexT = h('i'); private lastMap = 0;
  race: Race; split: 'side' | 'stack'; constructor(race: Race, split: 'side' | 'stack', onPad: boolean[] = [false, false]) { this.race = race; this.split = split;
    this.panels = race.racers.filter(r => r.isHuman).sort((a, b) => a.e.human - b.e.human).map(r => new Panel(r, race, onPad)); this.el.classList.add(this.panels.length > 1 ? split : 'one'); this.panels.forEach(p => this.el.append(p.el)); if (this.panels.length > 1) this.el.append(h('div', { cls: 'divider' }));
    this.map = h('canvas', { cls: 'map', width: 260, height: 260 }); this.bg = h('canvas', { width: 260, height: 260 }); this.el.append(this.map, this.hex); this.drawBg();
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
      case 'swapped': p.say(`Switched by ${who(e.d)}`, 'bad'); break; case 'cloud': p.say('Storm on you. Touch someone!', 'bad', 2.4); break; case 'jarBreak': p.say('Blocked!', 'good'); break; case 'dodge': p.say('Dodged!', 'good', 1); break; case 'fizzle': p.say('Nobody ahead', '', 1); break;
      case 'final': p.shout('Final lap', 'final'); break; case 'lap': if (e.d <= this.race.cfg.laps && e.d < this.race.cfg.laps && this.race.cfg.mode !== 'candle') p.say(`Lap ${e.d} · ${time(p.r.lapTimes[p.r.lapTimes.length - 1])}`, '', 1.6); else if (this.race.cfg.mode === 'trial') p.say(time(p.r.lapTimes[p.r.lapTimes.length - 1]), '', 1.6); break;
      case 'finish': p.shout(this.race.cfg.mode === 'candle' ? 'You win!' : this.race.racers.length > 1 ? `${p.r.rank + 1}${ord(p.r.rank + 1)} place` : 'Finished', 'go'); break;
      case 'boost': if (e.d === 'start') p.say('Rocket start!', 'good', 1); if (e.d === 'draft') p.say('Slipstream', 'good', 0.8); break; case 'candle': p.say('You have the candle!', 'good'); break; case 'trick': p.say(['Flip!', 'Twirl!', 'Spooky!', 'Fancy!'][Math.floor(Math.random() * 4)], 'good', 0.7); break;
    }
  }
  update(dt: number) {
    const race = this.race, c = race.cfg;
    for (const p of this.panels) {
      const r = p.r; p.put('card', race.time < 0.4 ? 'on' : '', v => p.card.classList.toggle('on', !!v)); p.put('rank', String(r.rank + 1), v => { p.rank.textContent = v; p.suf.textContent = ord(+v); p.el.dataset.rank = v; }); p.put('lap', c.mode === 'candle' ? `First to ${CANDLE_GOAL} souls` : `Lap ${Math.min(c.laps, Math.max(1, r.lap))}/${c.laps}`, v => (p.lap.textContent = v)); p.put('clock', time(r.done ? r.time : Math.max(0.001, race.time)).replace('–', '0:00.00'), v => (p.clock.textContent = v));
      p.put('runes', r.runes.join(), () => p.runes.forEach((e, i) => { const t = r.runes[i]; e.innerHTML = t === undefined ? '' : runeSvg(t); e.classList.toggle('full', t !== undefined); })); p.put('spell', spellFor(r.runes) ?? '', v => p.hold(v ? SPELLS[v as keyof typeof SPELLS].name : ''));
      p.put('charge', r.driftDir ? String(r.driftLevel) : '', v => { p.bar.className = 'charge ' + (v === '' ? '' : 'on l' + v); }); if (r.driftDir) (p.bar.firstChild as HTMLElement).style.transform = `scaleX(${Math.min(1, r.charge / 2.1)})`; if (c.mode === 'candle') p.put('souls', String(Math.floor(r.souls)), v => (p.souls.textContent = v + ' souls'));
      if (p.msgT > 0 && (p.msgT -= dt) <= 0) p.msg.classList.remove('in');
    }
    if (race.hex) this.hexT.style.transform = `scaleX(${Math.max(0, race.hex.t / 14)})`;
    if ((this.lastMap += dt) > 0.05) { this.lastMap = 0; const g = this.map.getContext('2d')!; g.clearRect(0, 0, 260, 260); g.drawImage(this.bg, 0, 0); const n = this.pts.length; for (const r of [...race.racers].sort((a, b) => a.e.human - b.e.human)) { const i = Math.floor((((r.dist % race.L) + race.L) % race.L) / race.track.ds) % n, [x, y] = this.pts[i]; const R = r.isHuman ? 12 : 7; g.fillStyle = GHOSTS[r.e.ghost].color; g.strokeStyle = '#1a0b2e'; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke(); if (r.isHuman) { g.fillStyle = '#1a0b2e'; g.font = '800 15px "Bricolage Grotesque"'; g.textAlign = 'center'; g.fillText(String(r.e.human + 1), x, y + 5.5); } if (race.candle?.holder === r.i) { g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, R + 6, 0, 7); g.stroke(); } } }
  }
}
