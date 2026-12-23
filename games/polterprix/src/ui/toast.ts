import { sound } from '../audio/audio.ts';
import type { Feat } from '../feats.ts';
import { h } from './dom.ts';

/** Announces achievements, one after the other. Lives outside the race display, so it stays when the race ends. */
export class Toast {
  el = h('div', { cls: 'toast', role: 'status', hidden: true }); private queue: { f: Feat; p: number }[] = []; private t = 0;
  add(f: Feat, p: number) { this.queue.push({ f, p }); }
  /** `place` names the free spot in the view of a player. Without one, the message waits. */
  update(dt: number, place: ((p: number) => string) | null) {
    this.el.hidden = !place || !this.queue.length; if (this.el.hidden) return;
    if (this.t <= 0) { const { f } = this.queue[0]; this.t = 3.5; this.el.replaceChildren(h('small', null, 'Achievement'), h('b', null, f.name), h('span', null, f.text)); sound.play('respawn'); }
    this.el.dataset.at = place!(this.queue[0].p); if ((this.t -= dt) <= 0) { this.queue.shift(); this.el.hidden = true; }
  }
}
