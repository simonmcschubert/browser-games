import type { Game } from '../game.ts';
import { NAMES, SEATS } from '../render/head.ts';
import { STARS } from '../sim/data.ts';
import { DREAM } from '../sim/night.ts';
import { h, stars } from './dom.ts';

/** The display during the dream: the way to morning, the sleep that is left, and what everyone can do. */
export class Hud {
  el: HTMLElement; private way = h('i', { cls: 'here' }); private fill = h('i'); private star = h('span'); private sheep = h('b', null, '0'); private boss = h('i'); private bossBox = h('div', { cls: 'boss', hidden: true }, h('b', null, 'The Upright'), h('div', { cls: 'bar' }, this.boss)); private banner = h('h2', { cls: 'banner' }); private tips: HTMLElement[]; private tipBox: HTMLElement; private seen = ''; private g: Game;
  constructor(g: Game) {
    this.g = g; let sum = 0; const all = DREAM.reduce((n, p) => n + (p.length || (p.mood === 'theatre' ? 5000 : 0)), 0), marks = DREAM.slice(0, -1).map(p => { const at = sum / all; sum += p.length; return h('i', { cls: 'mark ' + p.mood, style: { left: `${at * 100}%` } }); });
    this.tips = g.crew.map(s => h('p', { style: { '--c': SEATS[s] } }, h('b', null, NAMES[s]), h('span'))); this.tipBox = h('div', { cls: 'tips n' + g.crew.length }, this.tips);
    this.el = h('div', { cls: 'hud' }, h('div', { cls: 'way' }, h('span', { cls: 'moon' }), h('div', { cls: 'line' }, marks, this.way), h('span', { cls: 'sun' })), h('div', { cls: 'sleep' }, h('span', null, 'Sleep'), h('div', { cls: 'bar' }, this.fill, STARS.map(s => h('i', { cls: 'mark', style: { left: `${s}%` } }))), this.star), h('div', { cls: 'sheep' }, h('span', null, 'Sheep'), this.sheep), this.bossBox, this.banner, this.tipBox);
  }
  tell(text: string) { this.banner.textContent = text; this.banner.classList.remove('in'); void this.banner.offsetWidth; this.banner.classList.add('in'); }
  tick() {
    const d = this.g.dream, b = d.boss; this.way.style.left = `${d.way * 100}%`; const key = `${Math.ceil(d.sleep)},${d.counted},${b ? Math.ceil(b.hp) : ''}`; if (key !== this.seen) { this.seen = key; this.fill.style.scale = `${d.sleep / 100} 1`; this.star.replaceChildren(stars(d.stars)); this.sheep.textContent = String(d.counted); this.bossBox.hidden = !b; if (b) this.boss.style.scale = `${b.hp / d.full('piano')} 1`; }
    // The sentences stay until everyone had time to try everything.
    this.tipBox.classList.toggle('gone', d.part > 1); if (d.part < 2) this.tips.forEach((p, i) => { const t = this.g.tips[i]?.note ?? '', s = p.lastElementChild!; if (s.textContent !== t) s.textContent = t; });
  }
}
