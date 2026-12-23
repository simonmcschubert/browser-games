import test from 'node:test';
import { equal } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Battle } from '../src/battle.js';
import { Conquest } from '../src/conquest.js';

// Whole battles between rivals must play out exactly as before. A changed rule changes these numbers on purpose.
// A cleanup or a speedup must not.
const EXPECTED = {
  'classic 11': '1fab45109d518ba7',
  'classic 12': '81ab218a3409fb6c',
  'classic 13': '98704dfde07bb6a6',
  'areas 11': '0f35fb8e7623460f',
  'areas 12': '3c5ea8cda1b2b0f6',
  'areas 13': '2eee0600026d0c0a',
};

function sum(sim) {
  let [x, y, hp, gold, troops] = [0, 0, 0, 0, 0];
  for (const h of sim.houses) {
    gold += h.gold + h.hp;
    troops += h.army.length;
    for (const u of h.army) {
      x += u.pos.x;
      y += u.pos.y;
      hp += u.hp;
    }
  }
  return `${troops} ${x.toFixed(9)} ${y.toFixed(9)} ${hp.toFixed(6)} ${gold.toFixed(6)}`;
}

for (const [mode, Game] of Object.entries({ classic: Battle, areas: Conquest })) {
  for (const seed of [11, 12, 13]) {
    test(`${mode} battle ${seed} plays out as before`, () => {
      const sim = new Game(12, seed, true, seed % 5, seed % 3);
      const lines = [];
      for (let i = 0; i < 3000 && !sim.ended; i++) {
        sim.tick();
        if (i % 250 === 249 || sim.ended) lines.push(`${i} ${sum(sim)}`);
      }
      equal(createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16), EXPECTED[`${mode} ${seed}`]);
    });
  }
}
