import type { Game } from '../game.ts';
import { metres } from '../render/stage.ts';
import { scores } from '../store.ts';
import { h } from './dom.ts';
import { count, goal, NAMES } from './text.ts';

/** The display during a game. In Tower with several players the towers themselves say everything. */
export class Hud {
  el: HTMLElement; private g: Game; private num = h('b'); private fill = h('i'); private left = h('div', { cls: 'chip left' }); private hint: HTMLElement; private seen = '';
  constructor(g: Game) { this.g = g; const s = g.sim, duel = s.mode === 'tower' && !s.solo; this.hint = h('div', { cls: 'hint' + (s.mode === 'planet' ? ' low' : '') }, h('b', null, NAMES[s.mode]), h('span', null, goal(s.mode, s.n, s.goal, s.most))); this.el = h('div', { cls: 'hud ' + s.mode }, !duel && h('div', { cls: 'chip main' }, this.num, !s.solo && h('div', { cls: 'bar' }, this.fill)), !duel && this.left, this.hint); }
  tick() {
    const s = this.g.sim, { height } = scores(s.difficulty); this.hint.classList.toggle('gone', s.time > 9); const key = [count(s), s.chances, s.left].join(); if (key === this.seen) return; this.seen = key; this.num.textContent = s.solo ? `Height ${count(s)}` : count(s); this.fill.style.scale = `${Math.min(1, s.progress / s.goal)} 1`;
    this.left.replaceChildren(...(s.mode === 'planet' ? [h('span', null, 'Animals left'), h('b', null, s.left)] : [h('span', null, s.solo && height ? `Best ${metres(height)}` : 'May still fall'), h('span', { cls: 'lives' }, Array.from({ length: s.most === Infinity ? 0 : s.most }, (_, i) => h('i', { cls: i < s.chances ? 'on' : '' })))]));
  }
}
