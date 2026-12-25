import { renderSVG } from 'uqr';
import { DIFFICULTIES, label, LABELS } from '../../../../shared/difficulty.ts';
import logo from '../../../../home/art/hullabaloo-logo.svg';
import type { Game } from '../game.ts';
import { NAMES, SEATS } from '../render/head.ts';
import type { Crew, Dream } from '../sim/dream.ts';
import { persist, save } from '../store.ts';
import { h, kbd, stars } from './dom.ts';

export type Act = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back';
/** A page of the menus. Every player can press its buttons, but only the primary player sets the difficulty. */
export abstract class Screen {
  el: HTMLElement; g: Game; protected btns: HTMLButtonElement[] = []; protected at = 0;
  constructor(g: Game, cls: string) { this.g = g; this.el = h('section', { cls: 'screen ' + cls }); }
  protected btn(label: string, run: () => void, cls = '') { const i = this.btns.length, b = h('button', { type: 'button', cls: 'btn ' + cls, onclick: () => { this.at = i; this.g.sound.start(); this.g.sound.play('ok'); run(); }, onpointerenter: () => this.focus(i) }, label); b.tabIndex = -1; this.btns.push(b); return b; }
  protected focus(i: number) { this.at = i; this.btns.forEach((b, k) => b.classList.toggle('on', k === i)); }
  /** `seat`: who pressed, -1 for keys without a player. */
  act(a: Act, _seat = -1) { if (a === 'ok') return this.btns[this.at]?.click(); if (a === 'back') return this.back(); let i = this.at; do i = (i + (a === 'up' || a === 'left' ? -1 : 1) + this.btns.length) % this.btns.length; while (this.btns[i].hidden && i !== this.at); this.focus(i); this.g.sound.play('move'); }
  back() {}
  tick() {}
  note = '';
  /** The line of help on the phone in this seat. */
  hint(_seat: number) { return this.note; }
}
const chooses = (g: Game) => `${NAMES[g.lead]} sets the difficulty.`;

/** Only the primary player chooses here. Everybody else waits. */
export class Difficulties extends Screen {
  private done: () => void;
  constructor(g: Game, done: () => void) {
    super(g, 'settings'); this.done = done; this.note = 'How hard should the dream be?';
    this.el.append(h('div', { cls: 'card' }, h('h2', null, 'Difficulty'), h('p', null, 'The harder it is, the more attackers come, the more they can take, and the more sleep they cost.'), h('nav', null, DIFFICULTIES.map(d => this.btn(LABELS[d], () => { save.difficulty = d; persist(); this.done(); }))))); this.focus(DIFFICULTIES.indexOf(save.difficulty));
  }
  hint(seat: number) { return this.g.leads(seat) ? this.note : chooses(this.g); }
  act(a: Act, seat = -1) { if (this.g.leads(seat)) super.act(a); else if (a === 'ok') this.g.sound.play('no'); }
  back() { this.done(); }
}

export class Title extends Screen {
  private join = h('div', { cls: 'join' }); private row = h('div', { cls: 'seats' }); private seen = ''; private zed: HTMLButtonElement; private hard: HTMLButtonElement;
  constructor(g: Game) {
    super(g, 'title'); this.note = 'Everyone in? Then fall asleep.'; const go = this.btn('Fall asleep', () => g.play(), 'big'); this.zed = this.btn('', () => { save.zed2 = !save.zed2; persist(); this.seen = ''; }); this.hard = this.btn('', () => g.difficulty());
    this.el.append(h('div', { cls: 'head' }, h('h1', null, h('img', { src: logo, alt: 'Hullabaloo' })), h('p', { cls: 'strip' }, 'You live in a sleeping head. Its dream has noticed.'), h('nav', null, go, this.zed, this.hard, this.btn('Settings', () => g.settings()), this.btn('All games', () => g.quit()))), this.join, this.row); this.focus(0); this.tick();
  }
  back() { this.g.quit(); }
  private get picking() { return this.btns[this.at] === this.hard; }
  hint(seat: number) { return this.picking && !this.g.leads(seat) ? chooses(this.g) : this.note; }
  act(a: Act, seat = -1) { if (a === 'ok' && this.picking && !this.g.leads(seat)) return this.g.sound.play('no'); super.act(a); }
  tick() {
    const { phones: p, seats } = this.g, n = this.g.count, key = p.version + p.code + p.failed + JSON.stringify(seats) + save.zed2 + save.difficulty; if (key === this.seen) return; this.seen = key; const url = p.address + '#' + p.code, { lead } = this.g; this.hard.textContent = label(save.difficulty); this.zed.hidden = n !== 2; this.zed.textContent = save.zed2 ? 'Zed helps: yes' : 'Zed helps: no'; if (this.zed.hidden && this.at === 1) this.focus(0);
    this.join.replaceChildren(...(p.code && !p.failed ? [h('div', { cls: 'qr', html: renderSVG(url, { border: 1, ecc: 'L', blackColor: '#2b1f3a', whiteColor: '#f8ead0' }) }), h('div', { cls: 'how' }, h('h2', null, 'Bring your phone'), h('p', null, 'Scan with up to four phones, or type the code at ', h('b', { cls: 'url' }, p.address.replace(/^https?:\/\//, ''))), h('b', { cls: 'code' }, p.code))] : [h('div', { cls: 'how' }, h('h2', null, p.failed ? 'No connection for phones' : 'Dimming the light …'), h('p', null, p.failed ? 'One player can use the keyboard.' : ''), p.failed && h('button', { type: 'button', cls: 'btn', onclick: () => void p.open() }, 'Try again'))]));
    this.row.replaceChildren(...seats.map((s, i) => s ? h('div', { cls: 'seat' + (s.gone ? ' gone' : ''), style: { '--c': SEATS[i] } }, this.g.face(i), h('div', null, h('b', null, NAMES[i], i === lead && h('em', { cls: 'crown', role: 'img', 'aria-label': 'sets the difficulty' })), h('span', null, s.gone ? 'Phone is gone' : s.src === 'key' ? 'Keyboard' : 'Phone'))) : h('div', { cls: 'seat free' }, h('p', null, !this.g.keyboard && !seats.slice(0, i).some(q => !q) ? h('span', null, 'Scan, or press ', kbd('Space')) : n === 1 && i === seats.findIndex(q => !q) ? 'Zed will help you' : 'Free place'))));
  }
}

export class Pause extends Screen {
  constructor(g: Game, why: string) { super(g, 'pause'); this.note = 'Paused'; this.el.append(h('div', { cls: 'card' }, h('h2', null, why || 'Paused'), why && h('p', null, 'Open the page on the phone again, or go on without it.'), h('nav', null, this.btn('Dream on', () => g.resume(), 'big'), this.btn('Settings', () => g.settings()), this.btn('Start again', () => g.play()), this.btn('Wake up', () => g.home())))); this.focus(0); }
  back() { this.g.resume(); }
}

export class Settings extends Screen {
  private done: () => void;
  constructor(g: Game, done: () => void) {
    super(g, 'settings'); this.done = done; const s = save.settings, level = (n: number) => `${Math.round(n * 100)} %`, row = (label: () => string, next: () => void) => { const b = this.btn(label(), () => { next(); b.textContent = label(); persist(); g.apply(); }); return b; }, up = (v: number) => (v > 0.99 ? 0 : Math.min(1, Math.round(v * 5 + 1) / 5));
    this.el.append(h('div', { cls: 'card' }, h('h2', null, 'Settings'), h('nav', null, row(() => `Music: ${level(s.music)}`, () => { s.music = up(s.music); }), row(() => `Sounds: ${level(s.sfx)}`, () => { s.sfx = up(s.sfx); }), row(() => `Picture shakes: ${s.calm ? 'no' : 'yes'}`, () => { s.calm = !s.calm; }), row(() => `Sharpness: ${{ auto: 'automatic', low: 'low', high: 'high' }[s.quality]}`, () => { s.quality = ({ auto: 'low', low: 'high', high: 'auto' } as const)[s.quality]; }), this.btn('Done', () => this.back(), 'big')))); this.focus(0);
  }
  back() { this.done(); }
}

/** Everyone was the best at something. */
export function honours(d: Dream): string[] {
  const list: [string, (c: Crew) => number][] = [['Loudest mouth', c => c.did.shots], ['Longest eyelashes', c => c.did.blocks], ['Best nose tickler', c => c.did.sneezes * 9], ['Shepherd', c => c.did.sheep], ['Head doctor', c => c.did.mends * 6], ['Party popper', c => c.did.pops], ['Most miles on foot', c => c.did.run / 90]], crew = d.crew.filter(c => !c.zed), out = crew.map(() => ''), used = new Set<string>();
  for (let k = 0; k < crew.length; k++) { let best = -1, who = 0, what = ''; for (const c of crew) if (!out[c.i]) for (const [name, f] of list) { if (used.has(name)) continue; const all = d.crew.reduce((n, q) => n + f(q), 0), v = all ? f(c) / all + f(c) * 1e-4 : 0; if (v > best) { best = v; who = c.i; what = name; } } out[who] = best > 0 ? what : 'Deepest sleeper'; used.add(what); } return out;
}
export class Results extends Screen {
  constructor(g: Game, record: boolean) {
    super(g, 'results'); this.note = 'Good morning!'; const d = g.dream, w = honours(d); this.el.append(h('div', { cls: 'card' }, h('h2', null, ['A restless night', 'Slept quite well', 'Slept like a stone'][d.stars - 1]), stars(d.stars), h('p', { cls: 'sum' }, h('span', null, h('b', null, `${Math.round(d.sleep)} %`), ' sleep left'), h('span', null, h('b', null, d.pops), ' popped'), h('span', null, h('b', null, d.counted), ' sheep counted'), h('span', null, h('b', null, d.score), record ? ' points, a record!' : ' points')),
      h('div', { cls: 'crew' }, d.crew.filter(c => !c.zed).map(c => h('div', { style: { '--c': SEATS[g.crew[c.i]] } }, g.face(g.crew[c.i]), h('b', null, w[c.i])))), h('nav', null, this.btn('Sleep again', () => g.play(), 'big'), this.btn('Back to the start', () => g.home())))); this.focus(0);
  }
  back() { this.g.home(); }
}
