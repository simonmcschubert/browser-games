import type { Game } from '../game.ts';
import type { SpotType } from '../sim/kitchen.ts';
import { h } from './dom.ts';

const NAME: Partial<Record<SpotType, string>> = { board: 'Chop', pot: 'Pot', pan: 'Pan', oven: 'Oven', plates: 'Plates', hatch: 'Serve', bin: 'Bin' };
/** Names on the stations. Neighbours of the same kind share one sign. */
export class Signs {
  el = h('div', { cls: 'signs' }); private g: Game; private list: { el: HTMLElement; x: number; y: number; z: number; at: string }[] = []; private key = '';
  constructor(g: Game) { this.g = g; }
  private build() {
    const k = this.g.kitchen, seen = new Set<number>(); this.list = [];
    for (const s of k.spots) {
      const name = NAME[s.type]; if (!name || seen.has(s.id) || !k.open(s)) continue; const group = [s]; seen.add(s.id);
      for (const a of group) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = k.grid[a.z + dz]?.[a.x + dx]; if (b && b.type === s.type && !seen.has(b.id)) { seen.add(b.id); group.push(b); } }
      // On the front where it can be seen, otherwise on the upper edge.
      const low = Math.max(...group.map(q => q.z)), row = group.filter(q => q.z === low), front = !k.grid[low + 1]?.[row[0].x], x = row.reduce((n, q) => n + q.x, 0) / row.length; this.list.push({ el: h('b', { cls: s.type }, name), x, y: low === k.h - 1 ? 0.8 : front ? 0.4 : 0.95, z: front ? low + 0.5 : low + 0.42, at: '' });
    }
    this.el.replaceChildren(...this.list.map(s => s.el));
  }
  tick() {
    const k = this.g.kitchen, key = k.spots.map(s => (NAME[s.type] ? `${s.x},${s.z}` : '')).join(); if (key !== this.key) { this.key = key; this.build(); }
    for (const s of this.list) { const p = this.g.stage!.screen(s.x, s.y, s.z), at = `${(p.x * 100).toFixed(2)}% ${(p.y * 100).toFixed(2)}%`; if (at !== s.at) { s.at = at; [s.el.style.left, s.el.style.top] = at.split(' '); } }
  }
}
