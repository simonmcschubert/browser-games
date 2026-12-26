import type { MenuAct } from '../input.ts';
import { keysFor } from '../input.ts';
import type { Game, Plan } from '../game.ts';
import { CLASSES, colorOf, GHOSTS, MAX_PLAYERS, PLAYER_COLORS, POINTS, RIDES, SPELL_IDS, SPELLS } from '../sim/data.ts';
import { getTrack, TRACKS } from '../sim/tracks.ts';
import { PALETTES } from '../render/palette.ts';
import { ACTS, DEFAULT_KEYS, persist, save, type Act } from '../store.ts';
import { h, kbd, ord, print, time } from './dom.ts';
import { spellSvg } from './spells.ts';
import { renderSVG } from 'uqr';
import { FEATS } from '../feats.ts';

export interface Screen { el: HTMLElement; act(p: number, a: MenuAct): void; update?(dt: number): void }
export const CUPS = [
  { id: 'cellar', name: 'Cellar Cup', tag: 'Four rooms to warm up', tracks: ['manor', 'kitchen', 'library', 'carnival'] },
  { id: 'attic', name: 'Attic Cup', tag: 'Ice, gears and gravity', tracks: ['clockwork', 'ballroom', 'freezer', 'attic'] },
  { id: 'house', name: 'Whole House', tag: 'All eight, no mercy', tracks: TRACKS.map(t => t.id) },
];

/** Focus that moves to whatever lies in the pressed direction. */
abstract class Nav implements Screen {
  el!: HTMLElement; cur: HTMLElement | null = null;
  g: Game; constructor(g: Game) { this.g = g;}
  protected mount(el: HTMLElement, first?: string) {
    this.el = el; el.addEventListener('pointermove', e => { const f = (e.target as HTMLElement).closest<HTMLElement>('[data-f]'); if (f && f !== this.cur) this.focus(f, true); });
    el.addEventListener('click', e => { const f = (e.target as HTMLElement).closest<HTMLElement>('[data-f]'); if (f) { this.focus(f, true); this.press(f); } }); this.focus(el.querySelector<HTMLElement>(first ?? '[data-f]'), true);
  }
  focus(e: HTMLElement | null, quiet = false) { if (!e || e === this.cur) return; this.cur?.classList.remove('focus'); this.cur = e; e.classList.add('focus'); e.scrollIntoView?.({ block: 'nearest' }); if (!quiet) this.g.sound.play('move'); }
  press(e: HTMLElement) { this.g.sound.play('ok'); (e as any)._go?.(); }
  side(_e: HTMLElement, _d: number): boolean { return false; }
  back() {}
  act(_p: number, a: MenuAct) {
    if (a === 'back' || a === 'pause') { this.g.sound.play('back'); return this.back(); } if (!this.cur) return; if (a === 'ok') return this.press(this.cur);
    const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a]; if (d[0] && this.side(this.cur, d[0])) { this.g.sound.play('move'); return; }
    const r = this.cur.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; let best: HTMLElement | null = null, bs = 1e9;
    for (const e of this.el.querySelectorAll<HTMLElement>('[data-f]')) { if (e === this.cur) continue; const q = e.getBoundingClientRect(), dx = q.x + q.width / 2 - x, dy = q.y + q.height / 2 - y, f = d[0] ? dx * d[0] : dy * d[1], o = Math.abs(d[0] ? dy : dx); if (f < 4) continue; const s = f + o * 2.2; if (s < bs) { bs = s; best = e; } }
    // At the edge, go round to the other side.
    if (!best) for (const e of this.el.querySelectorAll<HTMLElement>('[data-f]')) { if (e === this.cur) continue; const q = e.getBoundingClientRect(), dx = q.x + q.width / 2 - x, dy = q.y + q.height / 2 - y, f = d[0] ? dx * d[0] : dy * d[1], o = Math.abs(d[0] ? dy : dx); if (f > -4 || (d[0] && o > r.height / 2)) continue; const s = f + o * 2.2; if (s < bs) { bs = s; best = e; } }
    this.focus(best);
  }
}
const btn = (t: string, go: () => void, sub = '', cls = '') => { const b = h('button', { cls: 'btn ' + cls, 'data-f': 1, type: 'button', tabindex: -1 }, h('span', null, t), sub ? h('small', null, sub) : null); (b as any)._go = go; return b; };

export class Title extends Nav {
  private cnt: HTMLElement[]; private n = 0;
  /** The number also changes by itself when another phone joins. */
  update() { const n = this.g.plan.players; if (n !== this.n) { this.n = n; this.cnt.forEach((c, i) => c.setAttribute('aria-pressed', String(i + 1 === n))); } }
  constructor(g: Game) {
    super(g); g.input.forget(); this.cnt = Array.from({ length: MAX_PLAYERS }, (_, i) => { const b = btn(String(i + 1), () => { g.players(i + 1); this.update(); }); b.setAttribute('aria-label', i ? `${i + 1} players` : '1 player'); return b; }); this.update(); const cnt = h('div', { cls: 'count players' }, h('b', null, 'Players'), this.cnt);
    const home = () => g.show(new Title(g)), pick = (c: 'keys' | 'phones') => () => { save.settings.controls = c; persist(); mark(); if (c === 'phones') g.show(new Join(g, home, home)); else { g.input.phones.close(); g.input.forget(); } }, how = h('div', { cls: 'count' }, btn('Keyboard', pick('keys')), btn('Smartphones', pick('phones'))), mark = () => [...how.children].forEach((c, i) => c.setAttribute('aria-pressed', String((i === 1) === (save.settings.controls === 'phones')))); mark();
    const go = (mode: Plan['mode']) => () => { g.plan.mode = mode; const next = () => g.show(new Setup(g)), I = g.input; g.players(g.plan.players); I.forget(); if (save.settings.controls === 'phones' ? I.without().length : I.missing().length) { save.settings.controls = 'phones'; persist(); g.show(new Join(g, next, home)); } else next(); }; // The keyboard alone has room for two.
    this.mount(h('div', { cls: 'screen title' }, h('div', { cls: 'side' }, h('div', { cls: 'logo', role: 'heading', 'aria-label': 'Polterprix' }, print('Polter'), print('prix')), h('p', { cls: 'tag' }, 'The furniture is possessed. The race is on.'), h('nav', { cls: 'menu' }, cnt, how, btn('Grand Prix', go('cup'), 'a cup of races'), btn('Quick race', go('race'), 'any track'), btn('Time trial', go('trial'), 'beat your ghost'), h('div', { cls: 'row' }, btn('How to play', () => g.show(new Help(g, () => g.show(new Title(g)))), '', 'slim'), btn('Settings', () => g.show(new Options(g, () => g.show(new Title(g)))), '', 'slim'), btn('Quit', () => g.quit(), '', 'slim'))))), '.menu > .btn');
  }
}

/** "player 2" or "players 2, 3 and 4", for players counted from 0. */
const names = (p: number[]) => { const n = p.map(i => String(i + 1)); return n.length === 1 ? `player ${n[0]}` : `players ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`; };

/** Connects the phones: scan the code, and the first phone is player 1. Whoever finds no place at the keyboard needs one, or a gamepad. */
export class Join extends Nav {
  private seen = ''; private had: number; private wait = 0; private next: () => void; private quit: () => void; private text = h('p'); private code = h('div', { cls: 'qr' }); private by = h('p', { cls: 'by' }); private who = h('div', { cls: 'who2' }); private go: HTMLElement;
  /** `grows`: another phone means another player. Not once the racers are chosen. */
  grows: boolean; constructor(g: Game, next: () => void, quit: () => void, grows = true) {
    super(g); this.grows = grows; this.next = next; this.quit = quit; this.had = g.plan.players - g.input.without().length; void g.input.phones.open(); this.go = btn('', () => { if (!g.input.missing().length) next(); }, '', 'go');
    this.mount(h('div', { cls: 'screen sheet' }, h('div', { cls: 'card join' }, h('h1', null, 'Phones are the controllers'), h('div', { cls: 'pair2' }, this.code, h('div', null, this.text, this.by, this.who)), h('div', { cls: 'row' }, this.go, btn('Back', () => this.back(), '', 'slim')))), '.btn'); this.update(0);
  }
  update(dt: number) {
    const I = this.g.input, P = I.phones, n = this.g.plan.players; if (this.wait > 0 && (this.wait -= dt) <= 0) return this.next(); if (this.g.state !== 'paused') I.forget(); const left = I.without(), on = n - left.length, none = I.missing().length, now = [P.version, n, left, none].join(); if (now === this.seen) return; this.seen = now;
    this.text.textContent = n === 1 ? 'Scan the code with the camera of your phone.' : 'Each player scans the code with the camera of their phone. The first phone is player 1.' + (n > 2 ? ' Gamepads work too: press a button.' : ''); this.who.classList.toggle('many', n > 2);
    if (P.code && !P.failed) { const link = `${P.address}#${P.code}`; if (this.code.dataset.for !== link) { this.code.dataset.for = link; this.code.innerHTML = renderSVG(link, { border: 2 }); } this.by.replaceChildren('Or open ', h('b', null, P.address.replace(/^https?:\/\//, '')), ' and enter ', h('b', { cls: 'code' }, P.code)); }
    else { this.code.dataset.for = ''; this.code.replaceChildren(h('p', null, P.failed ? 'No connection' : 'One moment …')); this.by.textContent = P.failed ? 'Phones need the internet to connect. Go back and try again, or use the keyboard.' : ''; }
    this.who.replaceChildren(...Array.from({ length: n }, (_, p) => { const phone = I.hasPhone(p), ok = phone || I.hasPad(p); return h('div', { cls: ok ? 'on' : '', style: { '--me': n > 1 ? PLAYER_COLORS[p] : 'var(--lime)' } }, h('b', null, `Player ${p + 1}`), h('span', null, phone ? 'connected' : ok ? 'gamepad' : 'waiting …')); }));
    this.go.firstElementChild!.textContent = none ? `Waiting for ${none} more` : on >= n ? 'Go on' : on ? `Go on, ${names(left)} on the keyboard` : 'Go on with the keyboard'; this.go.toggleAttribute('data-off', !!none); if (on > this.had && on >= n) { this.g.sound.play('ok'); this.wait = 1.2; } else if (on < n) this.wait = 0; this.had = on;
  }
  back() { this.quit(); }
}

export class Setup implements Screen {
  el: HTMLElement; row: number[]; ready: boolean[]; private seen = ''; private cols: { sel: HTMLElement[]; stats: HTMLElement; rdy: HTMLElement; hint: HTMLElement }[] = [];
  g: Game; constructor(g: Game) { this.g = g;
    const n = g.plan.players; this.row = Array(n).fill(0); this.ready = Array(n).fill(false); g.stageOn(); this.el = h('div', { cls: `screen setup ${['one', 'two', 'three', 'four'][n - 1]}` });
    for (let p = 1; p < n; p++) this.free(p, 1); // Alone or in an older save, two may have taken the same ghost.
    for (let p = 0; p < n; p++) {
      const mk = (i: number) => { const s = h('div', { cls: 'sel' }, h('button', { type: 'button', tabindex: -1, 'aria-label': 'Previous' }, '‹'), h('div', null, h('b'), h('small')), h('button', { type: 'button', tabindex: -1, 'aria-label': 'Next' }, '›')); s.children[0].addEventListener('click', () => { this.row[p] = i; this.turn(p, -1); }); s.children[2].addEventListener('click', () => { this.row[p] = i; this.turn(p, 1); }); return s; };
      const sel = [mk(0), mk(1)], stats = h('div', { cls: 'stats' }), rdy = h('button', { cls: 'btn ready', type: 'button', tabindex: -1 }); rdy.addEventListener('click', () => { this.row[p] = 2; this.act(p, 'ok'); });
      const hint = h('span', { cls: 'hint' }); this.cols.push({ sel, stats, rdy, hint }); this.el.append(h('div', { cls: 'pick', style: { '--me': PLAYER_COLORS[p] } }, h('div', { cls: 'who' }, print(n === 1 ? 'Pick your ghost' : `Player ${p + 1}`)), h('div', { cls: 'picker' }, sel[0], sel[1], stats, rdy, h('div', { cls: 'row', style: { 'justify-content': 'center' } }, hint))));
      this.draw(p);
    } this.update();
  }
  /** Says what each player chooses with. That changes when a phone comes or goes. */
  update() {
    const I = this.g.input, by = this.cols.map((_, p) => (I.hasPhone(p) ? 'phone' : I.device(p))), sets = by.map((_, p) => I.setOf(p)), now = [by, sets].join(); if (now === this.seen) return; this.seen = now;
    this.cols.forEach((c, p) => { const s = sets[p], k = save.settings.keys[s]; c.hint.replaceChildren(...(by[p] === 'phone' ? ['Choose with your phone'] : by[p] === 'pad' ? ['Choose with your gamepad'] : !k ? ['Nothing to steer with'] : [h('span', null, kbd(k.gas), ' ', kbd(k.left), ' ', kbd(k.down), ' ', kbd(k.right), ' choose'), '   ', h('span', null, kbd(s ? 'Enter' : k.cast), ' confirm')])); });
  }
  /** Moves on to a ghost that no other player has. */
  private free(p: number, d: number) { const o = save.pick.slice(0, this.g.plan.players).filter((_, i) => i !== p).map(q => q[0]); while (o.includes(save.pick[p][0])) save.pick[p][0] = (save.pick[p][0] + d + 8) % 8; }
  private draw(p: number) {
    const [gi, ri] = save.pick[p], G = GHOSTS[gi], R = RIDES[ri], c = this.cols[p]; const put = (e: HTMLElement, a: string, b: string) => { e.querySelector('b')!.textContent = a; e.querySelector('small')!.textContent = b; }; put(c.sel[0], G.name, G.tag); put(c.sel[1], R.name, R.tag);
    c.stats.replaceChildren(...([['Speed', R.speed], ['Pickup', R.accel], ['Grip', R.handling], ['Weight', R.weight]] as [string, number][]).flatMap(([t, v]) => [h('span', null, t), h('div', { cls: 'pips', style: { '--c': this.g.plan.players > 1 ? PLAYER_COLORS[p] : G.color }, role: 'img', 'aria-label': `${v} of 5` }, Array.from({ length: 5 }, (_, i) => h('i', { cls: i < v ? 'on' : '' })))]));
    c.rdy.textContent = this.ready[p] ? 'Ready!' : "Let's haunt"; c.rdy.classList.toggle('set', this.ready[p]); [...c.sel, c.rdy].forEach((e, i) => e.classList.toggle('focus', !this.ready[p] && this.row[p] === i)); this.g.stagePick(p, gi, ri);
  }
  private turn(p: number, d: number) { if (this.ready[p]) return; const r = this.row[p]; if (r < 2) { save.pick[p][r] = (save.pick[p][r] + d + 8) % 8; if (r === 0) this.free(p, d); this.g.sound.play('move'); if (r === 1) this.g.sound.hoof(RIDES[save.pick[p][1]].id, 0, 90); } this.draw(p); }
  act(p: number, a: MenuAct) {
    const n = this.g.plan.players; if (a === 'back' || a === 'pause') { const q = this.ready.findIndex(Boolean); this.g.sound.play('back'); if (q >= 0) { this.ready[q] = false; return this.draw(q); } this.g.stageOff(); return this.g.home(); }
    p = n === 1 ? 0 : p < 0 ? 0 : p; // Ready, but changed your mind: any direction opens the choice again.
    if (this.ready[p]) { if (a !== 'ok' && !this.ready.every(Boolean)) { this.ready[p] = false; this.g.sound.play('back'); this.draw(p); } return; }
    if (a === 'left' || a === 'right') return this.turn(p, a === 'left' ? -1 : 1);
    if (a === 'up' || a === 'down') { this.row[p] = (this.row[p] + (a === 'up' ? 2 : 1)) % 3; this.g.sound.play('move'); return this.draw(p); }
    if (this.row[p] < 2) { this.row[p]++; this.g.sound.play('move'); return this.draw(p); }
    this.ready[p] = true; this.g.sound.play('ok'); this.draw(p); if (this.ready.every(Boolean)) { persist(); setTimeout(() => { if (this.g.screen === this) { this.g.stageOff(); this.g.show(new Tracks(this.g)); } }, 420); }
  }
}

/** A small poster drawn from the real road and the world's own inks. */
export function poster(id: string) {
  const t = getTrack(id), p = PALETTES[id]; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const q: [number, number][] = [];
  for (let i = 0; i < t.n; i += 5) { const x = t.P[i * 3] + t.P[i * 3 + 2] * 0.28, y = t.P[i * 3 + 2] * 0.62 - t.P[i * 3 + 1] * 0.9; q.push([x, y]); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
  const k = Math.min(250 / (b - a), 130 / (d - c)), path = 'M' + q.map(v => `${((v[0] - (a + b) / 2) * k + 160).toFixed(1)} ${((v[1] - (c + d) / 2) * k + 104).toFixed(1)}`).join('L') + 'Z', rays = Array.from({ length: 14 }, (_, i) => { const w = (i / 14) * 6.283, f = (o: number) => `${(230 + Math.cos(w + o) * 420).toFixed(0)} ${(52 + Math.sin(w + o) * 420).toFixed(0)}`; return `M230 52L${f(0)}L${f(0.22)}Z`; }).join('');
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="${p.top}"/><rect y="70" width="320" height="130" fill="${p.mid}"/><rect y="132" width="320" height="68" fill="${p.hor}"/><path d="${rays}" fill="${p.moon}" opacity="${0.12 + p.rays * 0.16}"/><circle cx="230" cy="52" r="${20 + p.moonSize * 60}" fill="${p.moon}"/><path d="${path}" fill="none" stroke="${p.ink}" stroke-width="17" stroke-linejoin="round" transform="translate(3 5)"/><path d="${path}" fill="none" stroke="${p.curb[0]}" stroke-width="12" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="${p.road[0]}" stroke-width="7" stroke-linejoin="round"/></svg>`;
}

export class Tracks extends Nav {
  constructor(g: Game) {
    super(g); const pl = g.plan, cup = pl.mode === 'cup', trial = pl.mode === 'trial'; const cards = cup
      ? CUPS.map(c => { const m = save.cups[c.id + pl.cls], b = h('button', { cls: 'poster', type: 'button', 'data-f': 1, tabindex: -1, html: `<div class="quad">${c.tracks.map(poster).join('')}</div>` }, h('div', { cls: 'cap' }, h('b', null, c.name), h('small', null, c.tag)), m ? h('span', { cls: 'medal' }, `${m}${ord(m)}`) : null); (b as any)._go = () => g.startCup(c.id); return b; })
      : TRACKS.map(t => { const m = save.best[t.id + pl.cls], b = h('button', { cls: 'poster', type: 'button', 'data-f': 1, tabindex: -1, 'data-id': t.id, html: poster(t.id) }, h('div', { cls: 'cap' }, h('b', null, t.name), h('small', null, trial ? (m ? `Best ${time(m.time)}` : 'No time yet') : t.tag))); (b as any)._go = () => g.startTrack(t.id); return b; });
    const opt = (k: string, v: () => string, f: (d: number) => void) => { const s = h('span', null, v()), o = h('div', { cls: 'opt', 'data-f': 1 }, k, s); (o as any)._side = (o as any)._go = (d = 1) => { f(d); s.textContent = v(); }; return o; };
    const pace = opt('Pace', () => CLASSES[pl.cls].name, d => { pl.cls = (pl.cls + d + 3) % 3; if (cup || trial) queueMicrotask(() => { const n = new Tracks(g); g.show(n); n.focus(n.el.querySelector('.opt'), true); }); });
    this.mount(h('div', { cls: 'screen tracks' }, h('header', null, h('h1', null, cup ? 'Pick a cup' : 'Pick a track'), h('span', null, { cup: 'Grand Prix', race: 'Quick race', trial: 'Time trial: no rivals, no spells, just you' }[pl.mode])), h('div', { cls: 'grid' + (cup ? ' cups' : '') }, cards), h('div', { cls: 'opts' }, h('div', { cls: 'row' }, pace, trial ? null : opt('Wild hexes', () => (pl.hexes ? 'on' : 'off'), () => (pl.hexes = !pl.hexes)), trial ? null : opt('Rivals', () => (pl.bots || pl.players === 1 ? 'computer' : 'none'), () => { if (pl.players > 1) pl.bots = !pl.bots; })), h('span', { cls: 'hint' }, 'Esc goes back'))));
    const last = this.el.querySelector<HTMLElement>(`[data-id="${pl.last}"]`); if (last) this.focus(last, true);
  }
  side(e: HTMLElement, d: number) { const f = (e as any)._side; if (!f) return false; void d; return false; }
  back() { this.g.show(new Setup(this.g)); }
}

export class Pause extends Nav {
  private note = h('p', { cls: 'gone' }); private seen = -1;
  constructor(g: Game) { super(g); const again = () => g.show(new Pause(g)); this.mount(h('div', { cls: 'screen sheet' }, h('div', { cls: 'card' }, h('h1', null, 'Paused'), this.note, h('div', { cls: 'menu', style: { 'margin-top': 'calc(var(--u) * 2)' } }, btn('Keep racing', () => g.resume()), btn('Start over', () => g.restart()), save.settings.controls === 'phones' ? btn('Connect phones', () => g.show(new Join(g, again, again, false))) : null, btn('How to play', () => g.show(new Help(g, () => g.show(new Pause(g))))), btn('Settings', () => g.show(new Options(g, () => g.show(new Pause(g))))), btn('Leave race', () => g.home()))))); this.update(); }
  /** Says whose phone is missing, as long as it is missing. */
  update() { const I = this.g.input; if (I.phones.version === this.seen) return; this.seen = I.phones.version; const n = this.g.plan.players, lost = save.settings.controls === 'phones' ? Array.from({ length: n }, (_, p) => p).filter(p => I.by[p] === 'phone' && !I.hasPhone(p)) : []; this.note.textContent = lost.length ? n === 1 ? 'The phone is not connected. Unlock it and open its page again.' : `The phone${lost.length > 1 ? 's' : ''} of ${names(lost)} ${lost.length > 1 ? 'are' : 'is'} not connected. Unlock and open the page again.` : ''; }
  back() { this.g.resume(); }
}

export class Results extends Nav {
  /** Players are still hammering their keys when the race ends. */
  private ready = performance.now() + (this.g.cup?.showTotal ? 250 : 800);
  act(p: number, a: MenuAct) { if (performance.now() > this.ready) super.act(p, a); }
  constructor(g: Game) {
    super(g); const race = g.race!, res = race.results(), cup = g.cup, mode = race.cfg.mode; const rows = (cup?.showTotal ? g.standings().map(o => res.find(r => r.racer.i === o.i)!) : res).map((r, i) => { const q = r.racer, me = q.isHuman; return h('div', { cls: 'line' + (me ? ' me' : ''), style: { 'animation-delay': i * 0.06 + 's' } }, h('span', { cls: 'pos' }, String(i + 1)), h('i', { cls: 'dot', style: { background: colorOf(q.e) } }), h('span', null, GHOSTS[q.e.ghost].name, me && race.racers.filter(z => z.isHuman).length > 1 ? [' ', h('em', { style: { background: colorOf(q.e), color: 'var(--ink)' } }, `P${q.e.human + 1}`)] : null, h('small', null, ' on ' + RIDES[q.e.ride].name)), h('span', { cls: 'num' }, cup?.showTotal ? '' : r.dnf ? 'still galloping' : time(r.time)), h('span', { cls: 'num' }, cup ? (cup.showTotal ? `${cup.points[q.i]} pts` : `+${POINTS[i] ?? 0}`) : '')); });
    const last = cup && cup.i >= cup.tracks.length - 1, acts: HTMLElement[] = []; const title = cup?.showTotal ? (last ? 'Final standings' : `After race ${cup.i + 1} of ${cup.tracks.length}`) : mode === 'trial' ? 'Time trial' : TRACKS.find(t => t.id === g.trackId)!.name;
    if (cup && !cup.showTotal) acts.push(btn('Standings', () => { cup.showTotal = true; g.show(new Results(g)); }, '', 'go')); else if (cup && !last) acts.push(btn('Next race', () => g.nextCup(), TRACKS.find(t => t.id === cup.tracks[cup.i + 1])!.name, 'go')); else if (cup) acts.push(btn('Curtain call', () => g.podium(), '', 'go')); else acts.push(btn('Race again', () => g.restart(), '', 'go'), btn('Another track', () => { g.leave(); g.show(new Tracks(g)); }));
    acts.push(btn('Main menu', () => g.home())); const note = mode === 'trial' ? h('p', null, `Best lap ${time(res[0].best)}. ${g.note}`) : g.note ? h('p', null, h('b', null, g.note)) : null;
    this.mount(h('div', { cls: 'screen results' }, h('div', { cls: 'card' }, h('h1', null, title), h('div', { cls: 'table' }, rows), note, h('div', { cls: 'row', style: { 'margin-top': 'calc(var(--u) * 1.4)' } }, acts))), '.btn');
  }
  /** One key must not throw a cup away: leaving it needs the Main menu button. */
  back() { const c = this.g.cup; if (!c) this.g.home(); else if (!c.showTotal) { c.showTotal = true; this.g.show(new Results(this.g)); } }
}

export class Podium extends Nav {
  constructor(g: Game, best: number, names: string) { super(g); this.mount(h('div', { cls: 'screen', style: { display: 'grid', 'align-content': 'space-between', 'justify-items': 'center', padding: 'calc(var(--u) * 4)' } }, h('div', { cls: 'intro', style: { position: 'static', 'text-align': 'center' } }, print(best === 1 ? 'Champion!' : best <= 3 ? 'On the podium!' : 'Next time!'), h('p', { style: { margin: '.6em auto 0' } }, names)), btn('Main menu', () => g.home(), '', 'go slim'))); }
  back() { this.g.home(); }
}

export class Help extends Nav {
  private done: () => void; constructor(g: Game, done: () => void) {
    super(g); this.done = done; const S = save.settings, both = S.auto[0] && S.auto[1], cell = (p: number, ...a: Act[]) => { const k = a.flatMap(x => keysFor(p, x)); return h('td', null, k.length ? k.map(c => [kbd(c), ' ']).flat() : 'by itself'); }, key = (a: Act) => kbd(keysFor(0, a)[0]), key2 = (a: Act) => kbd(keysFor(1, a)[0]);
    const line = (t: string, pad: string, phone: string, ...a: Act[]) => h('tr', null, h('td', null, t), cell(0, ...a), cell(1, ...a), h('td', null, pad), h('td', null, phone));
    this.mount(h('div', { cls: 'screen sheet' }, h('div', { cls: 'card' }, h('h1', null, 'How to play'), h('div', { cls: 'how' }, h('table', { cls: 'keys' }, h('tr', null, h('th', null, 'Keys'), h('th', null, 'Player 1'), h('th', null, 'Player 2'), h('th', null, 'Gamepad'), h('th', null, 'Phone')), line('Steer', 'Stick', 'Slide', 'left', 'right'), line('Cast a spell', 'B, X or Y', 'Double tap', 'cast'), both ? null : line('Gallop', 'A or right trigger', 'by itself', 'gas')),
      h('div', null, h('p', null, both ? 'You gallop on your own, and one hand is enough. ' : '', 'Steer hard through a bend and you start to drift: the longer the drift, the bigger the boost when you straighten out. Ramps give a boost too. Cast when the countdown says 1 for a flying start.'), h('p', { style: { 'margin-top': '.8em' } }, 'Drive through a surprise box to get a spell, and cast it with ', key('cast'), ' or ', key2('cast'), '. You hold one spell at a time. In front the boxes help you defend, further back they help you catch up. After every lap a wild hex changes the rules for everybody.'), h('p', { style: { 'margin-top': '.8em' } }, 'Up to four can race. Two of them fit at the keyboard, everyone else takes a phone or a gamepad.')),
      h('div', { cls: 'spells' }, SPELL_IDS.map(s => h('div', null, h('span', { html: spellSvg(s) }), h('span', null, h('b', null, SPELLS[s].name), h('br'), SPELLS[s].text))))), btn('Got it', () => done(), '', 'go slim'))), '.btn'); save.seen = true; persist();
  }
  back() { this.done(); }
}

export class Options extends Nav {
  private done: () => void; constructor(g: Game, done: () => void) {
    super(g); this.done = done; const S = save.settings, rows: HTMLElement[] = [], add = (name: string, v: () => string | HTMLElement, f: (d: number) => void) => { const s = h('span'), dr = () => { const x = v(); s.replaceChildren(typeof x === 'string' ? x : x); }; dr(); const o = h('div', { cls: 'opt', 'data-f': 1 }, name, s); (o as any)._dr = dr; (o as any)._d = (d: number) => { f(d); dr(); g.applySettings(); persist(); }; (o as any)._go = () => (o as any)._d(1); rows.push(o); return o; };
    const vol = (n: string, k: 'master' | 'music' | 'sfx') => add(n, () => h('div', { cls: 'meter', role: 'img', 'aria-label': Math.round(S[k] * 100) + '%' }, h('i', { style: { width: S[k] * 100 + '%' } })), d => { S[k] = S[k] >= 0.999 && d > 0 ? S[k] : Math.min(1, Math.max(0, Math.round((S[k] + d * 0.1) * 10) / 10)); }), cyc = <T,>(l: readonly T[], c: T, d: number) => l[(l.indexOf(c) + d + l.length) % l.length];
    /** Builds the page again with the same row chosen. */
    const again = (o: HTMLElement) => { if (g.screen !== this) return; const n = new Options(g, done), i = [...this.el.querySelectorAll('[data-f]')].indexOf(o); g.show(n); n.focus(n.el.querySelectorAll<HTMLElement>('[data-f]')[i], true); };
    vol('Volume', 'master'); vol('Music', 'music'); vol('Effects', 'sfx'); add('Two views', () => (S.split === 'side' ? 'side by side' : 'top and bottom'), () => (S.split = S.split === 'side' ? 'stack' : 'side')); add('Picture quality', () => S.quality, d => (S.quality = cyc(['auto', 'low', 'medium', 'high'] as const, S.quality, d))); add('Camera motion', () => (S.motion === 'full' ? 'wild' : 'calm'), () => (S.motion = S.motion === 'full' ? 'calm' : 'full')); const full: HTMLElement = add('Full screen', () => (g.isFull() ? 'on' : 'off'), () => { const o = full as any; addEventListener('fullscreenchange', () => o._dr(), { once: true }); for (const t of [300, 1000]) setTimeout(() => o._dr(), t); void g.fullscreen(); }); add('Show frame rate', () => (S.fps ? 'on' : 'off'), () => (S.fps = !S.fps));
    for (let p = 0; p < Math.max(2, g.plan.players); p++) { const o = add(`Player ${p + 1} controls`, () => (S.auto[p] ? 'one hand, gallops alone' : 'classic, hold to gallop'), () => { S.auto[p] = !S.auto[p]; queueMicrotask(() => again(o)); }); add(`Player ${p + 1} steering help`, () => (S.assist[p] ? 'on' : 'off'), () => (S.assist[p] = !S.assist[p])); } const names = (p: number): Record<Act, string> => ({ gas: S.auto[p] ? 'up, only in menus' : 'gallop', down: 'down: cast', left: 'left', right: 'right', cast: 'cast, extra key' });
    const keyRows = ACTS.flatMap(a => [0, 1].map(p => { const s = h('span', null, kbd(S.keys[p][a])), o = h('div', { cls: 'opt', 'data-f': 1 }, `P${p + 1} ${names(p)[a]}`, s); (o as any)._go = () => { s.textContent = 'press a key'; g.input.capture = c => { if (c !== 'Escape') { for (const q of [0, 1]) for (const b of ACTS) if (S.keys[q][b] === c) S.keys[q][b] = S.keys[p][a]; S.keys[p][a] = c; persist(); } again(o); }; }; return o; }));
    this.mount(h('div', { cls: 'screen sheet' }, h('div', { cls: 'card' }, h('h1', null, 'Settings'), h('div', { cls: 'set' }, rows, h('h2', { cls: 'full' }, 'Keys'), keyRows, h('h2', { cls: 'full' }, 'Haunting achievements'), FEATS.map(f => h('div', { cls: 'opt', style: save.feats.includes(f.id) ? null : { opacity: '.55' } }, f.name, h('span', null, save.feats.includes(f.id) ? '★ ' + f.text : f.text)))), h('div', { cls: 'row' }, btn('Done', () => done(), '', 'go slim'), btn('Reset keys', () => { S.keys = structuredClone(DEFAULT_KEYS); persist(); g.show(new Options(g, done)); }, '', 'slim')))));
  }
  side(e: HTMLElement, d: number) { const f = (e as any)._d; if (f) { f(d); return true; } return false; }
  back() { this.done(); }
}
