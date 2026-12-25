import { renderSVG } from 'uqr';
import { DIFFICULTIES, label, LABELS } from '../../../../shared/difficulty.ts';
import logo from '../../../../home/art/higgledy-logo.svg';
import type { Game } from '../game.ts';
import { SEATS } from '../render/print.ts';
import { metres, Stage } from '../render/stage.ts';
import { Bot } from '../sim/bot.ts';
import { MODES, Sim, type Mode } from '../sim/sim.ts';
import { persist, save, scores } from '../store.ts';
import { h, kbd, stars } from './dom.ts';
import { count, goal, NAMES, SHORT } from './text.ts';

export type Act = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back';
/** A page of the menus. Phones show its most important buttons as large ones of their own. */
export abstract class Screen {
  el: HTMLElement; g: Game; protected btns: HTMLButtonElement[] = []; protected at = 0; protected large = new Map<string, () => void>(); /** Shown on the phones above the buttons. */ title = ''; note = '';
  constructor(g: Game, cls: string) { this.g = g; this.el = h('section', { cls: 'screen ' + cls }); }
  /** `phone`: the label on the phones, or none. */
  protected btn(label: string | Node[], run: () => void, cls = '', phone = '') { const i = this.btns.length, b = h('button', { type: 'button', cls: 'btn ' + cls, onclick: () => { this.at = i; this.g.sound.start(); this.g.sound.play('ok'); run(); }, onpointerenter: () => this.focus(i) }, label); b.tabIndex = -1; this.btns.push(b); if (phone) this.large.set(phone, () => b.click()); return b; }
  /** What the phone in this seat shows: a title and buttons. */
  phone(_seat: number): { title: string; btns: string[] } { return { title: this.title, btns: [...this.large.keys()] }; }
  press(label: string, _seat: number) { this.large.get(label)?.(); }
  protected focus(i: number) { this.at = i; this.btns.forEach((b, k) => b.classList.toggle('on', k === i)); }
  /** `seat`: who pressed the key, -1 for keys without a player. */
  act(a: Act, _seat = -1) { if (a === 'ok') return this.btns[this.at]?.click(); if (a === 'back') return this.back(); this.step(a === 'up' || a === 'left'); }
  /** Chooses the next button, or the one before. */
  step(back: boolean) { const n = this.btns.length; let i = this.at; do i = (i + (back ? n - 1 : 1)) % n; while (this.btns[i].disabled && i !== this.at); this.focus(i); this.g.sound.play('move'); }
  /** Buttons that make no sense right now are gone, also for the arrow keys. */
  protected offer(b: HTMLButtonElement, on: boolean) { b.hidden = b.disabled = !on; }
  back() {}
  tick(_dt: number) {}
}
/** What only the primary player may press on a phone. The others see who that is. */
const chooses = (g: Game, seat: number, what: string, btns: string[]) => (g.leads(seat) ? { title: `Pick a ${what}`, btns } : { title: `${SEATS[g.lead].name} picks the ${what}`, btns: [] });
/** Computer players build in a small picture, so everybody sees what a mode is about. */
class Preview {
  el: HTMLCanvasElement; private sim!: Sim; private bots!: Bot[]; private stage!: Stage; private mode: Mode; private seed: number; private until = 0; private rest = 0; private wait = 0;
  constructor(mode: Mode) { this.mode = mode; this.seed = { tower: 3, scale: 2, planet: 1, ceiling: 2 }[mode]; this.el = h('canvas', { width: 560, height: 220 }); this.begin({ tower: 26, scale: 15, planet: 11, ceiling: 17 }[mode]); }
  private begin(ahead: number) { const n = this.mode === 'tower' ? 3 : 2; this.sim = new Sim(this.mode, n, this.seed); this.bots = this.sim.players.map((_, i) => new Bot(this.sim, i, this.seed)); this.stage = new Stage(this.el.getContext('2d')!, this.sim, [0, 1, 2, 3]); this.stage.small = true; this.until = ahead; this.rest = 0; }
  private step() { this.sim.step(this.bots.map(b => b.think())); for (const e of this.sim.events) if (this.sim.time > this.until) this.stage.on(e); this.sim.events = []; }
  /** Plays while it is selected. Before that it only builds something to show. */
  tick(dt: number, live: boolean, budget: number) {
    const end = performance.now() + budget; let ready = this.sim.time >= this.until; while (!ready && !this.sim.over && performance.now() < end) { for (let i = 0; i < 5; i++) this.step(); ready = this.sim.time >= this.until; }
    if (live && ready) for (let k = Math.round(dt * 60); k-- > 0 && !this.sim.over; ) this.step(); if (this.sim.over && (this.rest += dt) > 2.5 && live) { this.seed++; this.begin(1); }
    const high = Math.round((this.el.width * this.el.clientHeight) / (this.el.clientWidth || 1)); if (high > 60 && Math.abs(high - this.el.height) > 3) { this.el.height = high; this.wait = 0; }
    if (live || (this.wait -= dt) <= 0) { this.wait = 0.7; this.stage.draw(this.el.width, this.el.height, live ? dt : 0.02); }
  }
}

export class Title extends Screen {
  private join = h('div', { cls: 'join' }); private row = h('div', { cls: 'seats' }); private seen = ''; private films = MODES.map(m => new Preview(m)); private swap: HTMLButtonElement; private hard: HTMLButtonElement; private name = '';
  constructor(g: Game) {
    super(g, 'title'); const cards = MODES.map((m, i) => this.btn([this.films[i].el, h('b', null, NAMES[m]), h('span', null, SHORT[m]), h('em')], () => g.pick(m), 'mode', NAMES[m]));
    this.el.append(h('header', null, h('h1', null, h('img', { src: logo, alt: 'Higgledy' })), h('nav', null, (this.hard = this.btn('', () => g.difficulty())), this.btn('Settings', () => g.settings()), this.btn('All games', () => g.quit()))), h('div', { cls: 'modes' }, cards), this.join, this.row); this.swap = this.btn('Use a phone instead', () => g.keys(false), 'swap'); this.focus(MODES.indexOf(g.mode)); this.tick(0);
  }
  phone(seat: number) { return chooses(this.g, seat, 'game', super.phone(seat).btns); }
  press(label: string, seat: number) { if (this.g.leads(seat)) super.press(label, seat); }
  act(a: Act, seat = -1) { const at = this.at; if (a === 'ok' && at < 5 && !this.g.leads(seat)) return; if (at < 4 && a === 'down') this.focus(at < 2 ? at + 2 : 4); else if (at < 4 && a === 'up') this.focus(at > 1 ? at - 2 : 4); else return super.act(a); this.g.sound.play('move'); }
  back() { this.g.quit(); }
  tick(dt: number) {
    this.films.forEach((f, i) => f.tick(dt, i === this.at, 4)); const { phones: p, seats } = this.g, key = p.version + p.code + p.failed + JSON.stringify(seats) + save.difficulty; if (key === this.seen) return; this.seen = key; this.join.replaceChildren(...invite(this.g, 'Play with your phones')); this.offer(this.swap, this.g.keyboard); if (this.btns[this.at].disabled) this.focus(MODES.indexOf(this.g.mode)); const n = Math.max(1, this.g.count), mine = scores(), { lead } = this.g; this.large.delete(this.name); this.name = this.hard.textContent = label(save.difficulty); this.large.set(this.name, () => this.hard.click());
    this.el.querySelectorAll('.mode em').forEach((e, i) => { const m = MODES[i], best = m === 'tower' ? mine.height : mine.stars[m][n - 1]; e.replaceChildren(m === 'tower' ? (n === 1 && best ? `Best: ${metres(best)}` : '') : best ? stars(best) : ''); });
    this.row.replaceChildren(...seats.map((s, i) => s ? h('div', { cls: 'seat' + (s.gone ? ' gone' : ''), style: { '--c': SEATS[i].c } }, this.g.badge(i), h('div', null, h('b', null, SEATS[i].name, i === lead && h('em', { cls: 'crown', role: 'img', 'aria-label': 'chooses the game' })), h('span', null, s.gone ? 'Phone is gone' : s.src === 'key' ? 'Keyboard' : 'Phone')), s.src === 'key' && this.swap) : h('div', { cls: 'seat free' }, h('p', null, !this.g.keyboard && !seats.slice(0, i).some(q => !q) ? h('span', null, 'Scan, or press ', kbd('Space')) : 'Free place'))));
  }
}
/** Only the primary player chooses here. Everybody else waits. */
export class Difficulties extends Screen {
  private done: () => void;
  constructor(g: Game, done: () => void) {
    super(g, 'settings'); this.done = done;
    this.el.append(h('div', { cls: 'card' }, h('h2', null, 'Difficulty'), h('p', null, 'The harder it is, the faster animals sink, the more you have to stack, and the fewer may fall.'), h('nav', null, DIFFICULTIES.map(d => this.btn(LABELS[d], () => { save.difficulty = d; persist(); this.done(); }, '', LABELS[d]))))); this.focus(DIFFICULTIES.indexOf(save.difficulty));
  }
  phone(seat: number) { return chooses(this.g, seat, 'difficulty', super.phone(seat).btns); }
  press(label: string, seat: number) { if (this.g.leads(seat)) super.press(label, seat); }
  act(a: Act, seat = -1) { if (this.g.leads(seat)) super.act(a); }
  back() { this.done(); }
}
function invite(g: Game, title: string) {
  const p = g.phones; if (p.code && !p.failed) return [h('h2', null, title), h('div', { cls: 'qr', html: renderSVG(p.address + '#' + p.code, { border: 1, ecc: 'L', blackColor: '#1d1b30', whiteColor: '#fbf0d9' }) }), h('p', null, 'Point the phone’s camera at the pattern. Or open ', h('b', { cls: 'url' }, p.address.replace(/^https?:\/\//, '')), ' and type'), h('b', { cls: 'code' }, p.code)];
  return [h('h2', null, p.failed ? 'No connection for phones' : 'Getting ready …'), h('p', null, p.failed ? 'One player can use the keyboard.' : ''), p.failed && h('button', { type: 'button', cls: 'btn', onclick: () => void p.open() }, 'Try again')].filter(Boolean) as Node[];
}

/** Everyone tries out the phone before it starts, without a clock. That also shows who is who. */
export class Ready extends Screen {
  private row = h('div', { cls: 'crew' }); private join = h('div', { cls: 'join' }); private text = h('p', { cls: 'goal' }); private seen = ''; private start = 0; private pets: HTMLElement[] = []; private go: HTMLButtonElement; private keys: HTMLButtonElement; private swap: HTMLButtonElement; private empty: boolean | null = null; /** So many players have to be there before it starts by itself: someone is still fetching a phone. */ private expect = 0;
  constructor(g: Game) {
    super(g, 'ready'); this.title = NAMES[g.mode]; this.go = this.btn('Start now', () => g.play(), 'big'); this.keys = this.btn('Play with the keyboard', () => g.keys(true), 'big'); const back = this.btn('Back', () => g.home()); this.swap = this.btn('Use a phone instead', () => { this.expect = g.count; g.keys(false); }, 'swap');
    this.el.append(h('div', { cls: 'card' }, h('h2', null, NAMES[g.mode]), h('p', null, label(save.difficulty)), this.text, this.row, h('nav', null, this.go, this.keys, back)), this.join); this.tick(0);
  }
  back() { this.g.home(); }
  act(a: Act) { if (this.empty || a === 'ok' || a === 'back') super.act(a); }
  tick(dt: number) {
    const g = this.g, crew = g.seats.flatMap((s, i) => (s ? [{ s, i }] : [])), key = g.phones.version + g.phones.code + crew.map(({ s, i }) => [i, s.src, s.gone > 0, s.slid, s.tapped, s.ready]).join('|');
    if (key !== this.seen) {
      this.seen = key; const n = Math.max(1, crew.length); const s = new Sim(g.mode, n, 1, save.difficulty); this.note = goal(g.mode, n, s.goal, s.most); this.text.textContent = this.note; this.join.replaceChildren(...invite(g, !crew.length ? 'Scan this with your phone' : crew.length < 4 ? 'Who else is playing?' : 'All places are taken')); this.pets = [];
      this.offer(this.swap, g.keyboard); if (this.empty !== !crew.length) { this.empty = !crew.length; if (this.empty) this.expect = 0; this.el.classList.toggle('empty', this.empty); this.offer(this.go, !this.empty); this.offer(this.keys, this.empty); this.focus(this.empty ? 1 : 0); } if (this.btns[this.at].disabled) this.focus(0);
      this.row.replaceChildren(...crew.map(({ s, i }) => { const pet = g.badge(i); this.pets[i] = pet; const key = s.src === 'key', tick = (ok: boolean, t: string) => h('span', { cls: ok ? 'ok' : '' }, h('i'), t); return h('div', { cls: 'seat' + (s.gone ? ' gone' : '') + (s.ready ? ' done' : ''), style: { '--c': SEATS[i].c } }, h('div', { cls: 'yard' }, pet), h('b', null, SEATS[i].name), s.ready ? h('span', null, 'Ready!') : s.known ? h('span', null, key ? 'Press ↑ when ready' : 'Tap when ready') : [tick(s.slid, key ? 'Move:\u00a0←\u00a0→' : 'Slide to move'), tick(s.tapped, key ? 'Turn: ↑' : 'Tap to turn')], key && this.swap); }));
    }
    for (const { s, i } of crew) if (this.pets[i]) { this.pets[i].style.translate = `${s.x * 50}% 0`; this.pets[i].style.rotate = `${s.turns * -90}deg`; }
    this.start = crew.length && crew.length >= this.expect && crew.every(({ s }) => s.ready && !s.gone) ? this.start + dt : 0; if (this.start > 1.3) g.play();
  }
}

export class Pause extends Screen {
  private text = h('p'); private why: string;
  constructor(g: Game, why: string) { super(g, 'pause'); this.why = why; this.title = why || 'Paused'; this.el.append(h('div', { cls: 'card' }, h('h2', null, why || 'Paused'), this.text, h('nav', null, this.btn('Go on', () => g.resume(), 'big', 'Go on'), this.btn('Start again', () => g.play(), '', 'Start again'), this.btn('Other game', () => g.home(), '', 'Other game'), this.btn('Settings', () => g.settings())))); this.text.hidden = true; this.focus(0); }
  back() { this.g.resume(); }
  tick() { const t = !this.why && !this.g.alone ? '' : this.g.alone ? 'Open the page on the phone again. “Start again” shows the code.' : 'Open the page on the phone again, or go on without it.'; if (this.text.textContent !== t) { this.text.textContent = t; this.btns[0].disabled = this.g.alone; this.text.hidden = !t; this.focus(this.g.alone ? 1 : 0); } }
}

export class Settings extends Screen {
  private done: () => void;
  constructor(g: Game, done: () => void) {
    super(g, 'settings'); this.done = done; this.title = 'Settings'; const s = save.settings, level = (n: number) => `${Math.round(n * 100)} %`, row = (label: () => string, next: () => void) => { const b = this.btn(label(), () => { next(); b.textContent = label(); persist(); g.apply(); }); return b; }, up = (v: number) => (v > 0.99 ? 0 : Math.min(1, Math.round(v * 5 + 1) / 5));
    this.el.append(h('div', { cls: 'card' }, h('h2', null, 'Settings'), h('nav', null, row(() => `Music: ${level(s.music)}`, () => { s.music = up(s.music); }), row(() => `Sounds: ${level(s.sfx)}`, () => { s.sfx = up(s.sfx); }), row(() => `Picture shakes: ${s.calm ? 'no' : 'yes'}`, () => { s.calm = !s.calm; }), row(() => `Sharpness: ${{ auto: 'automatic', low: 'low', high: 'high' }[s.quality]}`, () => { s.quality = ({ auto: 'low', low: 'high', high: 'auto' } as const)[s.quality]; }), this.btn('Done', () => this.back(), 'big', 'Done')))); this.focus(0);
  }
  back() { this.done(); }
}

export class Results extends Screen {
  constructor(g: Game, record: boolean) {
    super(g, 'results'); const s = g.sim, { height } = scores(s.difficulty), me = g.crew[s.winner], title = s.solo ? (record ? 'Your highest tower!' : 'What a tower!') : s.mode === 'tower' ? `${SEATS[me].name} wins!` : s.won ? ['Just made it!', 'Well done!', 'Brilliant!'][s.rating - 1] : 'So close!'; this.title = title;
    const facts = s.solo ? `${metres(s.progress)}${record || !height ? '' : `. Your best is ${metres(height)}.`}` : s.mode === 'tower' ? '' : s.won ? { scale: 'Everyone is on board.', planet: 'All twelve stars are shining.', ceiling: 'The sloth is a little proud.' }[s.mode] : `You had ${count(s)}. Try again, it was not far.`;
    this.el.append(h('div', { cls: 'card', style: s.mode === 'tower' && !s.solo ? { '--c': SEATS[me].c } : {} }, h('h2', null, title), s.mode !== 'tower' && s.won && stars(s.rating), facts && h('p', null, facts, record && s.mode !== 'tower' ? ' That is your best so far.' : ''),
      s.mode === 'tower' && !s.solo && h('div', { cls: 'crew' }, g.crew.map((seat, i) => h('div', { cls: 'seat' + (i === s.winner ? ' done' : ''), style: { '--c': SEATS[seat].c } }, g.badge(seat), h('b', null, SEATS[seat].name), h('span', null, `Highest: ${metres(s.sites[i].best)}`), h('span', null, `${g.wins[seat]} ${g.wins[seat] === 1 ? 'win' : 'wins'} today`)))), h('nav', null, this.btn('Play again', () => g.again(), 'big', 'Play again'), this.btn('Other game', () => g.home(), '', 'Other game')))); this.focus(0);
  }
  back() { this.g.home(); }
}
