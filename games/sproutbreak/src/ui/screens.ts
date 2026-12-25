import { renderSVG } from 'uqr';
import { DIFFICULTIES, label, LABELS } from '../../../../shared/difficulty.ts';
import logo from '../../../../home/art/sproutbreak-logo.svg';
import { DISHES, FOODS, type Food } from '../sim/data.ts';
import { goals, LEVELS } from '../sim/levels.ts';
import { CAST, COLORS, NAMES } from '../render/cooks.ts';
import type { Game } from '../game.ts';
import { persist, save, scores, unlocked } from '../store.ts';
import { h, img, kbd, stars } from './dom.ts';

export type Act = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back';
/** A page of the menus. `seat` is who pressed, -1 for the mouse or a key without a player. */
export abstract class Screen {
  el: HTMLElement; g: Game; protected btns: HTMLButtonElement[] = []; protected at = 0;
  constructor(g: Game, cls: string) { this.g = g; this.el = h('section', { cls: 'screen ' + cls }); }
  protected btn(label: string, run: () => void, cls = '') { const i = this.btns.length, b = h('button', { type: 'button', cls: 'btn ' + cls, onclick: () => { this.at = i; this.g.sound.start(); this.g.sound.play('ok'); run(); }, onpointerenter: () => this.focus(i) }, label); b.tabIndex = -1; this.btns.push(b); return b; }
  protected focus(i: number) { this.at = i; this.btns.forEach((b, k) => b.classList.toggle('on', k === i)); }
  protected step(by: number) { if (!this.btns.length) return; this.focus((this.at + by + this.btns.length) % this.btns.length); this.g.sound.play('move'); }
  act(a: Act, _seat: number) { if (a === 'up' || a === 'left') this.step(-1); else if (a === 'down' || a === 'right') this.step(1); else if (a === 'ok') this.btns[this.at]?.click(); else this.back(); }
  back() {}
  tick() {}
  /** What the phone in this seat says: both buttons and a line of help. */
  pad(_seat: number): { a: string; b: string; note: string } { return { a: 'OK', b: 'Back', note: '' }; }
}

/** What everybody else sees while the primary player chooses. */
const waits = (g: Game, what: string) => ({ a: '', b: '', note: `${CAST[g.seats.all[g.seats.lead]!.char].name} chooses the ${what}` });

/** What happens to an ingredient, in small pictures. */
export function steps(g: Game, f: Food) { const i = FOODS[f]; return h('span', { cls: 'steps' }, i.board && img(g.icons.spot('board')), i.heat && img(g.icons.spot(i.heat))); }
/** How every dish ends: on a plate, then at the hatch. */
export const finish = (g: Game) => h('span', { cls: 'finish' }, img(g.icons.plate()), img(g.icons.spot('hatch')));
/** One picture with its name in a recipe. */
const step = (pic: string, name: string) => h('figure', null, img(pic), h('figcaption', null, name));

export class Title extends Screen {
  private join = h('div', { cls: 'join' }); private row = h('div', { cls: 'seats' }); private seen = ''; private hard: HTMLButtonElement;
  constructor(g: Game) {
    super(g, 'title'); const go = this.btn('Start cooking', () => g.fromTitle(), 'big'); this.hard = this.btn('', () => g.difficulty());
    this.el.append(h('div', { cls: 'head' }, h('h1', null, h('img', { src: logo, alt: 'Sproutbreak' })), h('p', { cls: 'pill' }, 'Christmas dinner for six. Dinner disagrees.'), h('nav', null, go, this.hard, this.btn('Settings', () => g.settings()), this.btn('All games', () => g.quit()))), this.join, this.row); this.focus(0); this.tick();
  }
  act(a: Act, seat: number) {
    if (!this.g.leads(seat) && a === 'ok' && this.btns[this.at] === this.hard) return this.g.sound.play('no'); if (a === 'back' && this.g.seats.all[seat]?.src.startsWith('p')) { if (this.g.leads(seat)) this.g.difficulty(); return; }
    if (seat >= 0 && (a === 'left' || a === 'right')) { this.g.seats.turn(seat, a === 'left' ? -1 : 1); persist(); this.g.sound.play('move'); return; } if (a === 'back') return this.g.leave(seat); super.act(a, seat);
  }
  tick() {
    const { phones: p, seats } = this.g, key = p.version + p.code + p.failed + JSON.stringify(seats.all) + save.difficulty; if (key === this.seen) return; this.seen = key; const url = p.address + '#' + p.code, { lead } = seats; this.hard.textContent = label(save.difficulty);
    this.join.replaceChildren(...(p.code && !p.failed ? [h('div', { cls: 'qr', html: renderSVG(url, { border: 1, ecc: 'L', blackColor: '#2a1230', whiteColor: '#fff1d8' }) }), h('div', { cls: 'how' }, h('h2', null, 'Phones are your hands'), h('p', null, 'Scan with up to four phones, or type the code at ', h('b', { cls: 'url' }, p.address.replace(/^https?:\/\//, ''))), h('b', { cls: 'code' }, p.code))] : [h('div', { cls: 'how' }, h('h2', null, p.failed ? 'No connection for phones' : 'Setting the table …'), h('p', null, p.failed ? 'The keyboard still works for two cooks.' : ''), p.failed && h('button', { type: 'button', cls: 'btn', onclick: () => void p.open() }, 'Try again'))]));
    this.row.replaceChildren(...seats.all.map((s, i) => { if (!s) { const free = !seats.all.slice(0, i).some(q => !q); return h('div', { cls: 'seat free' }, free && seats.find('k0') < 0 ? h('p', null, 'Press ', kbd('Space'), ' to join') : free && seats.find('k1') < 0 ? h('p', null, 'Press ', kbd('Enter'), ' to join') : h('p', null, 'Free place')); } return h('div', { cls: 'seat' + (s.gone ? ' gone' : ''), style: { '--c': COLORS[i] } }, img(this.g.icons.cook(s.char, i)), h('div', null, h('b', null, CAST[s.char].name, i === lead && h('em', { cls: 'crown', role: 'img', 'aria-label': 'chooses the kitchen' })), h('span', null, s.gone ? 'Phone is gone' : s.src === 'k0' ? h('span', null, kbd('W A S D'), ' ', kbd('Space'), ' ', kbd('E')) : s.src === 'k1' ? h('span', null, kbd('← ↑ ↓ →'), ' ', kbd('Enter'), ' ', kbd('/')) : `${NAMES[i]} phone`)), h('i', { cls: 'arrow l', onclick: () => this.act('left', i) }), h('i', { cls: 'arrow r', onclick: () => this.act('right', i) })); }));
  }
  pad(seat: number) { return { a: 'OK', b: this.g.leads(seat) ? 'Difficulty' : '', note: 'Slide left or right to choose your cook' }; }
}

/** Only the primary player chooses here. Everybody else waits. */
export class Difficulties extends Screen {
  private done: () => void;
  constructor(g: Game, done: () => void) {
    super(g, 'settings'); this.done = done;
    this.el.append(h('div', { cls: 'card' }, h('h2', null, 'Difficulty'), h('p', null, 'The harder it is, the faster orders come, the less guests wait, and the sooner food burns or escapes.'), h('nav', null, DIFFICULTIES.map(d => this.btn(LABELS[d], () => { save.difficulty = d; persist(); this.done(); }))))); this.focus(DIFFICULTIES.indexOf(save.difficulty));
  }
  act(a: Act, seat: number) { if (this.g.leads(seat)) super.act(a, seat); else if (a === 'ok') this.g.sound.play('no'); }
  back() { this.done(); }
  pad(seat: number) { return this.g.leads(seat) ? { a: 'OK', b: 'Back', note: 'How hard should it be?' } : waits(this.g, 'difficulty'); }
}

export class Courses extends Screen {
  private info = h('div', { cls: 'course' }); private list: HTMLElement;
  constructor(g: Game, at: number) {
    super(g, 'courses'); this.list = h('div', { cls: 'card' }, h('h2', null, 'Tonight’s menu'), h('p', { cls: 'hard' }, label(save.difficulty))); LEVELS.forEach((l, i) => { const open = unlocked(i), b = this.btn('', () => (unlocked(i) ? g.intro(i) : g.sound.play('no')), open ? '' : 'shut'); b.replaceChildren(h('span', { cls: 'at' }, l.clock), h('span', { cls: 'what' }, open ? l.name : 'Still raw'), stars(scores().stars[l.id] ?? 0)); this.list.append(b); });
    this.list.append(this.info); this.el.append(this.list); this.focus(at);
  }
  protected focus(i: number) { super.focus(i); const l = LEVELS[i], open = unlocked(i), n = Math.max(1, this.g.seats.count), best = scores().best[l.id]?.[n - 1] ?? 0; this.g.preview(i); this.info.replaceChildren(...(open ? [h('h3', null, l.name), h('p', null, l.warn), h('div', { cls: 'foods' }, [...new Set(l.dishes.flatMap(d => DISHES[d].parts))].map(f => img(this.g.icons.food(f)))), h('p', { cls: 'best' }, best ? `Best with ${n} cook${n > 1 ? 's' : ''}: ${best}` : `Three stars from ${goals(l, n, save.difficulty)[2]} points`)] : [h('h3', null, 'Still raw'), h('p', null, `Earn a star in “${LEVELS[i - 1].name}” first.`)])); }
  /** Only the primary player chooses the kitchen. */
  act(a: Act, seat: number) { if (this.g.leads(seat)) super.act(a, seat); else if (a === 'ok') this.g.sound.play('no'); }
  back() { this.g.home(); }
  pad(seat: number) { return this.g.leads(seat) ? { a: 'Open', b: 'Back', note: 'Choose a course' } : waits(this.g, 'course'); }
}

export class Intro extends Screen {
  constructor(g: Game, i: number) {
    super(g, 'intro'); const l = LEVELS[i], foods = [...new Set(l.dishes.flatMap(d => DISHES[d].parts))];
    this.el.append(h('div', { cls: 'card' }, h('p', { cls: 'at' }, l.clock), h('h2', null, l.name), h('p', { cls: 'warn' }, l.warn),
      h('div', { cls: 'recipes' }, foods.map(f => { const q = FOODS[f]; return h('div', null, step(g.icons.food(f), q.name), q.board && step(g.icons.spot('board'), 'Chop'), q.heat && step(g.icons.spot(q.heat), { pot: 'Boil', pan: 'Fry', oven: 'Bake' }[q.heat])); }), h('div', { cls: 'end' }, h('b', null, 'Then'), step(g.icons.plate(), 'Plate'), step(g.icons.spot('hatch'), 'Serve'))), h('p', { cls: 'tip' }, l.tip),
      i === 0 && h('div', { cls: 'keys' }, h('p', null, h('b', null, 'Grab'), ' takes things, puts them down and serves plates at the red hatch.'), h('p', null, h('b', null, 'Whack'), ' hits loose food, chops on a board, puts out fires and throws what you hold.')), h('nav', null, i || save.learned ? this.btn('Open the kitchen', () => g.open(i), 'big') : this.btn('Show me how', () => g.open(i, true), 'big'), i === 0 && (save.learned ? this.btn('Show me how again', () => g.open(i, true)) : this.btn('Skip, start the clock', () => g.open(i)))))); this.focus(0);
  }
  back() { this.g.menu(); }
  pad() { return { a: 'Start', b: 'Back', note: '' }; }
}

export class Pause extends Screen {
  constructor(g: Game, why: string) { super(g, 'pause'); this.el.append(h('div', { cls: 'card' }, h('h2', null, why || 'Paused'), h('p', null, why ? 'It comes back by itself. Then go on.' : 'Dinner waits. Reluctantly.'), h('nav', null, this.btn('Go on', () => g.resume(), 'big'), g.kitchen.lesson ? this.btn('Skip the practice', () => g.graduate()) : this.btn('Start again', () => g.again()), this.btn('Settings', () => g.settings()), this.btn('Leave the kitchen', () => g.menu())))); this.focus(0); }
  back() { this.g.resume(); }
  pad() { return { a: 'OK', b: 'Go on', note: 'Paused' }; }
}

export class Settings extends Screen {
  private rows: { change: (by: number) => void; show: () => string; el: HTMLElement }[] = []; private done: () => void;
  constructor(g: Game, done: () => void) {
    super(g, 'settings'); this.done = done; const s = save.settings, nav = h('nav'), unit = (k: 'music' | 'sfx') => (by: number) => { s[k] = Math.round(Math.max(0, Math.min(1, s[k] + by * 0.1)) * 10) / 10; }, Q = ['auto', 'low', 'high'] as const;
    const row = (name: string, show: () => string, change: (by: number) => void) => { const v = h('b', null, show()), b = this.btn('', () => set(show().endsWith('%') && show() === '100%' ? -10 : 1)), set = (by: number) => { change(by); v.textContent = show(); persist(); g.apply(); }; b.replaceChildren(h('span', null, name), v); b.classList.add('row'); this.rows.push({ change: set, show, el: b }); nav.append(b); };
    row('Music', () => `${Math.round(s.music * 100)}%`, unit('music')); row('Sounds', () => `${Math.round(s.sfx * 100)}%`, unit('sfx')); row('Picture', () => ({ auto: 'Automatic', low: 'Faster', high: 'Finest' })[s.quality], by => { s.quality = Q[(Q.indexOf(s.quality) + Math.sign(by) + 3) % 3]; }); row('Camera shake', () => (s.calm ? 'Off' : 'On'), () => { s.calm = !s.calm; });
    nav.append(this.btn('Done', () => this.done())); this.el.append(h('div', { cls: 'card' }, h('h2', null, 'Settings'), nav)); this.focus(0);
  }
  act(a: Act, seat: number) { const r = this.rows[this.at]; if (r && (a === 'left' || a === 'right')) { r.change(a === 'left' ? -1 : 1); this.g.sound.play('move'); return; } super.act(a, seat); }
  back() { this.done(); }
}

export class Results extends Screen {
  private next?: HTMLButtonElement;
  constructor(g: Game, i: number, first: boolean) {
    super(g, 'results'); const k = g.kitchen, l = LEVELS[i], n = k.stars, best = scores(k.difficulty).best[l.id]?.[k.n - 1] ?? 0, next = i + 1 < LEVELS.length && unlocked(i + 1), t = k.goals, top = (f: (c: (typeof k.cooks)[number]) => number) => { const m = Math.max(...k.cooks.map(f)); return m > 0 ? k.cooks.filter(c => f(c) === m)[0]?.i : -1; };
    const titles: Record<number, string> = {}; for (const [w, name] of [[top(c => c.drops), 'Butterfingers'], [top(c => c.whacks), 'Vegetable bouncer'], [top(c => c.chops), 'Head of knives'], [top(c => c.served), 'Best waiter']] as const) if (w >= 0) titles[w] = name;
    this.el.append(h('div', { cls: 'card' }, h('h2', null, ['Dinner is cold', 'They ate it', 'They want more', 'They licked the plates'][n]), stars(n), h('p', { cls: 'score' }, String(k.score)), h('p', null, `${k.served} served, ${k.missed} missed. `, n < 3 ? `${t[n] - k.score} more points for the next star.` : best > k.score ? `Your best: ${best}` : 'Nobody has cooked better here.'), h('div', { cls: 'crew' }, k.cooks.map(c => h('div', { style: { '--c': COLORS[g.crew[c.i].seat] } }, img(g.icons.cook(g.crew[c.i].char, g.crew[c.i].seat)), h('b', null, titles[c.i] ?? 'Moral support')))), n > 0 && l.after && h('p', { cls: 'tip' }, l.after),
      h('nav', null, n > 0 && i === LEVELS.length - 1 ? this.btn(first ? 'Sit down' : 'See the ending', () => g.finale(), 'big') : next && n > 0 ? (this.next = this.btn('Next course', () => g.intro(i + 1), 'big')) : null, this.btn('Cook it again', () => g.again(), n ? '' : 'big'), this.btn('Back to the menu', () => g.menu())))); this.focus(0);
  }
  /** The next course is a choice of the kitchen, too. */
  act(a: Act, seat: number) { if (a === 'ok' && this.next && this.btns[this.at] === this.next && !this.g.leads(seat)) return this.g.sound.play('no'); super.act(a, seat); }
  back() { this.g.menu(); }
}

const STORY = ['The Goose Queen is full. She burps. Two windows break.', 'Everybody sits down. The potatoes sit down, too.', 'Nobody has the heart to eat anybody.', 'So somebody orders pizza.', 'The pizza has eyes.', 'Merry Christmas.'];
export class Finale extends Screen {
  private p = h('p', { cls: 'line' }); private i = -1; private t = 0;
  constructor(g: Game) { super(g, 'finale'); this.el.append(this.p); this.next(); }
  private next() { this.i++; this.t = 0; if (this.i >= STORY.length) return this.g.home(); this.p.textContent = STORY[this.i]; this.p.classList.remove('in'); void this.p.offsetWidth; this.p.classList.add('in'); if (this.i === 4) { this.g.stage?.party(); this.g.sound.play('burst', 0, 'dough'); } if (this.i === 5) this.g.sound.play('serve'); }
  tick() { this.t += this.g.dt; if (this.t > (this.i === STORY.length - 1 ? 9 : 4.6)) this.next(); }
  act(a: Act) { if (a === 'ok' && this.t > 0.6) this.next(); else if (a === 'back') this.g.home(); }
  pad() { return { a: 'Go on', b: 'Skip', note: '' }; }
}
