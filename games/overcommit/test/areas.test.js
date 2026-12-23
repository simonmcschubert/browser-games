import test from 'node:test';
import { ok as check } from 'node:assert/strict';
import { KeyInput, Rect2, Vector2, frame, host, nearly, root, round } from '../src/engine.js';
import { Battle, Difficulty } from '../src/battle.js';
import { Conquest } from '../src/conquest.js';
import { Density, Field } from '../src/field.js';
import { Stat } from '../src/house.js';
import { GameUI } from '../src/interface.js';
import { Main } from '../src/main.js';
import { BorderKind } from '../src/territories.js';

test('maps', () => {
  for (let players = 2; players < 13; players++) {
    for (const level of Object.values(Density)) {
      const sim = new Conquest(players, 114 + players, true, Difficulty.NORMAL, level);
      const map = sim.territories;
      check(map.areas.length === Math.max(12, 4 * players), 'Map scales with players');
      check(sim.field.wells.length === 0 && sim.field.barriers.length === 0, 'No Classic targets');
      for (const h of sim.houses) {
        const home = map.areas[map.starts[h.id]];
        check(home.owner === h.id && home.count(h.id) === 5, 'One starting area per player');
      }
      for (const a of map.areas) {
        check(map.nearest(a.center) === a.id && !a.distance.includes(-1), 'Every area is reachable');
        for (const id of a.neighbors.keys()) {
          const edge = a.neighbors.get(id);
          const b = map.areas[id];
          check(
            b.neighbors.get(a.id) === edge && edge.kind === BorderKind.OPEN,
            'Every passable border goes both ways',
          );
          check(
            map.nearest(edge.center().moveToward(a.center, 0.01)) === a.id,
            'The crossing actually touches both areas',
          );
        }
        const route = map.route(a.id, map.starts[0], 0);
        check(route.length === a.distance[map.starts[0]], 'Use the fewest crossings');
      }
      for (let i = 0; i < 60; i++) {
        sim.tick();
      }
      check(
        sim.houses[0].army.some(u => u.area !== map.starts[0] || u.goal !== u.area),
        'Rivals start expanding',
      );
    }
  }
  const map = new Conquest(10, 89).territories;
  for (const start of map.areas) {
    for (const end of map.areas) {
      if (start.distance[end.id] !== 2) {
        continue;
      }
      const options = [...start.neighbors.keys()].filter(i => end.neighbors.has(i));
      if (options.length < 2) {
        continue;
      }
      for (const i of options) {
        map.areas[i].owner = -1;
      }
      for (const i of options) {
        map.areas[i].owner = 0;
        check(map.route(start.id, end.id, 0)[0] === i, 'Prefer a friendly route on equal hops');
        map.areas[i].owner = -1;
      }
      return;
    }
  }
  check(false, 'Need a tie between two routes');
});

test('rival orders', () => {
  for (const level of Object.values(Difficulty)) {
    const sim = new Conquest(2, 88, false, level);
    const rival = sim.houses[1];
    // One defended target and eleven occupied sources, with no neutral land.
    for (const a of sim.territories.areas) {
      if (a.owner < 0) {
        a.owner = rival.id;
        rival.land += 1;
        sim._spawn(rival, a.id);
      }
    }
    const opening = [90, 60, 30, 0, 0][level];
    if (opening) {
      sim.elapsed = opening - Battle.DT;
      sim._plan(rival);
      check(
        rival.army.every(u => u.goal === u.area),
        'Wait when no neutral targets remain',
      );
    }
    sim.elapsed = opening;
    rival.nextWave = 0;
    sim._plan(rival);
    let sent = 0;
    for (const a of sim.territories.areas) {
      if (a.owner === rival.id && a.stationed(rival.id) === 0) {
        sent += 1;
      }
    }
    check(sent === [1, 2, 3, 5, 8][level], 'Limit the number of sources ordered in one decision');
  }
});

test('very easy', () => {
  // A beginner uses only R every ten seconds and leaves upgrades on Manual.
  for (const mapSeed of [2004, 2011]) {
    const sim = new Conquest(10, mapSeed, false, Difficulty.VERY_EASY);
    const map = sim.territories;
    let target = map.starts[0];
    for (let i = 0; i < 1200; i++) {
      if (i > 0 && i % 100 === 0) {
        if (map.areas[target].owner === 0) {
          const from = map.areas[target].center;
          let nearest = Infinity;
          for (const a of map.areas) {
            if (a.owner > 0 && from.distanceTo(a.center) < nearest) {
              nearest = from.distanceTo(a.center);
              target = a.id;
            }
          }
        }
        sim.send(target, true);
      }
      sim.tick();
      if (sim.ended) {
        break;
      }
    }
    check(sim.houses[0].land > 0, `Simple attacks survive the Very Easy opening on map ${mapSeed}`);
  }
});

test('orders', () => {
  const sim = new Conquest(2, 83);
  const map = sim.territories;
  const home = map.areas[map.starts[0]];
  const me = sim.houses[0];
  sim.houses[1].think = Infinity;
  const goal = home.distance.indexOf(2);
  sim.toggleSource(home.id);
  check(sim.send(goal, false) === 5 && sim.selected.length === 0, 'Send the five stationed units and clear selection');
  const first = map.areas[me.army[0].route[0]];
  let split = false;
  let paused = false;
  for (let i = 0; i < 350; i++) {
    sim.tick();
    if (first.progress > 0) {
      paused = true;
      split = split || home.count(0) > 0;
      check(map.areas[goal].count(0) === 0, 'Finish capture before continuing');
    }
    if (map.areas[goal].owner === 0) {
      break;
    }
  }
  check(split && paused && first.owner === 0 && me.land === 3, 'Cross individually and capture consecutive areas');
  check(home.owner === 0 && home.count(0) > 0, 'New recruits stay at the source without a guard');
  const traveler = me.army[0];
  sim.send(home.id, true);
  for (let i = 0; i < 250; i++) {
    sim.tick();
    if (traveler.area === first.id) {
      break;
    }
  }
  check(traveler.area === first.id && traveler.goal === home.id, 'A long order passes through a friendly area');
  first.spawn = 1;
  sim.tick();
  const guard = me.army.at(-1);
  sim.toggleSource(first.id);
  sim.toggleSource(home.id);
  const count = sim.readyCount();
  check(
    count >= 2 && sim.send(goal, false) === count && sim.selected.length === 0,
    'Multi-area orders use stationed counts',
  );
  check(guard.goal === goal && traveler.goal === home.id, 'E leaves passing units on their route');
  check(sim.send(goal, true) === me.army.length && traveler.goal === goal, 'R includes passing units');
});

test('capture', () => {
  const sim = new Conquest(3, 41);
  const map = sim.territories;
  const home = map.areas[map.starts[0]];
  const enemy = sim.houses[1];
  const third = sim.houses[2];
  const me = sim.houses[0];
  enemy.think = Infinity;
  third.think = Infinity;
  for (const u of me.army) {
    sim._leave(u);
  }
  me.army.length = 0;
  const attacker = enemy.army[0];
  sim._leave(attacker);
  home.enter(attacker);
  attacker.pos = home.center;
  attacker.goal = home.id;
  for (let i = 0; i < 20; i++) {
    sim.tick();
  }
  check(home.owner === 0 && nearly(home.progress, 2), 'An empty area keeps producing until capture');
  home.spawn = 0.99;
  sim.tick();
  const defender = me.army[0];
  check(nearly(home.progress, 2) && home.count(0) === 1, 'A last-second defender pauses capture');
  sim.toggleSource(home.id);
  sim.send(map.starts[2], false);
  sim.send(map.starts[1], true);
  attacker.pos = home.center.lerp(home.polygon[0], 0.85);
  defender.pos = home.center.lerp(home.polygon[Math.trunc(home.polygon.length / 2)], 0.85);
  const gap = attacker.pos.distanceTo(defender.pos);
  sim.tick();
  check(
    gap > Battle.SIGHT && attacker.pos.distanceTo(defender.pos) < gap && defender.area === home.id,
    'Even distant opponents engage before following a new order',
  );
  check(defender.goal === map.starts[1], 'The latest order wins');
  defender.hp = 0;
  for (let i = 0; i < 10; i++) {
    sim.tick();
  }
  check(
    home.owner === 1 && home.spawn === 0 && home.progress === 0,
    'Remaining second finishes capture and resets recruitment',
  );
  check(me.land === 0 && me.hp === 0 && sim.ended, 'A player without land or troops is out');
  const neutral = map.areas.filter(a => a.owner < 0)[0];
  sim._leave(attacker);
  neutral.enter(attacker);
  sim._capture(neutral);
  sim._leave(attacker);
  sim._leave(third.army[0]);
  neutral.enter(third.army[0]);
  sim._capture(neutral);
  check(neutral.claimant === 2 && neutral.progress === Battle.DT, 'A new attacker earns its own capture progress');
});

test('growth', () => {
  const sim = new Conquest(2, 71);
  const h = sim.houses[0];
  const a = sim.territories.areas[sim.territories.starts[0]];
  for (const land of [1, 4, 16]) {
    h.land = land;
    check(
      h.armyLimit() === round(100 * Math.sqrt(land)) && nearly(60 / h.interval(), 12 * Math.sqrt(land)),
      'Production and army limit follow square root of land',
    );
    check(h.income() === 1, 'Income stays fixed');
  }
  a.spawn = 0.8;
  h.land = 4;
  sim._recruit(a);
  check(nearly(a.spawn, 0.81), 'Keep local progress and use the new rate');
  h.gold = 6;
  check(h.buy(Stat.SPAWN) && h.interval() < 2.5, 'Spawn upgrade applies to the whole army');
  while (h.army.length < 175) {
    sim._spawn(h, a.id);
  }
  check(nearly(h.spawnMultiplier(), 0.5), 'Slow down over the last quarter');
  h.land = 1;
  sim._recruit(a);
  check(
    h.army.length === 175 && h.spawnMultiplier() === 0 && nearly(a.spawn, 0.81),
    'Over the new limit, keep survivors and pause local timers',
  );
});

test('elimination', () => {
  const sim = new Conquest(2, 2);
  const map = sim.territories;
  const me = sim.houses[0];
  const other = sim.houses[1];
  other.think = Infinity;
  const home = map.areas[map.starts[0]];
  home.owner = 1;
  me.land = 0;
  other.land = 2;
  sim.tick();
  check(!sim.ended && me.hp > 0 && me.spawnMultiplier() === 0, 'A landless army can still fight');
  for (let i = 0; i < 29; i++) {
    sim.tick();
  }
  check(home.owner === 0 && me.land === 1, 'Survivors can reclaim land');
  for (const u of other.army) {
    u.hp = 0;
  }
  other.land = 0;
  map.areas[map.starts[1]].owner = 0;
  sim.tick();
  check(sim.ended && sim.remaining === 1 && map.areas.every(a => a.owner === 0), 'Last army inherits neutral land');
});

test('controls', () => {
  const main = new Main();
  const path = `user://test-areas-${1}.cfg`;
  main.ui.settingsPath = path;
  root.addChild(main);
  main.size = new Vector2(1440, 960);
  main._process = () => {};
  main.sounds.enabled = false;
  frame(1 / 60);
  check(!main.ui.areaControl && main.ui.buttons.has('areas'), 'Classic default with an Area Control switch');
  main._action('areas');
  main.start();
  frame(1 / 60);
  const sim = main.game;
  const home = sim.houses[0].home;
  const key = new KeyInput('');
  main.ui.minimap = new Rect2(main.mouse.sub(home), Field.SIZE);
  for (const code of ['Q', 'Q', 'Q', 'C', 'X', '1', 'F', 'Tab']) {
    key.key = code;
    main._input(key);
  }
  check(
    sim.readyCount() === 5 && sim.houses[0].army[0].goal === sim.territories.starts[0] && main.ui.notice === '',
    'Q toggles selection, reserved and classic keys do nothing',
  );
  const target = Field.SIZE.divf(2);
  main.ui.minimap = main.ui.minimap.withPosition(main.mouse.sub(target));
  key.key = 'Space';
  main._input(key);
  check(main.board.ground.focus.isEqualApprox(target), 'Space jumps via minimap');
  key.key = 'E';
  main._input(key);
  check(
    sim.selected.length === 0 && sim.houses[0].army[0].goal === sim.territories.nearest(target),
    'E targets the minimap pointer',
  );
  main._command(main.size.divf(2).add(new Vector2(350, 0)), 'R');
  check(
    sim.houses[0].army[0].goal ===
      sim.territories.nearest(main.board.ground.pick(main.size.divf(2).add(new Vector2(350, 0)), main.size)),
    'R targets the battlefield',
  );
  main.free();
  const fresh = new GameUI();
  fresh.settingsPath = path;
  root.addChild(fresh);
  check(fresh.areaControl, 'Remember the selected mode');
  fresh.free();
  host.storage.delete(path);
});
