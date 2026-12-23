import test from 'node:test';
import { ok as check } from 'node:assert/strict';
import {
  Geometry2D,
  KeyInput,
  PressInput,
  RandomNumberGenerator,
  Rect2,
  TAU,
  Vector2,
  clamp,
  frame,
  host,
  nearly,
  root,
  same,
  seed,
} from '../src/engine.js';
import { Battle, Difficulty, Dispatch, Order } from '../src/battle.js';
import { Battlefield } from '../src/battlefield.js';
import { Conquest } from '../src/conquest.js';
import { FieldAtlas } from '../src/field-atlas.js';
import { Density, Field, Well } from '../src/field.js';
import { Build, House, Stat, Style } from '../src/house.js';
import { GameUI, Mode } from '../src/interface.js';
import { Main } from '../src/main.js';
import { Spirit } from '../src/spirit.js';
import { Terrain } from '../src/terrain.js';
import { UnitArt, UnitType } from '../src/unit-art.js';

test('bot count', () => {
  const ui = new GameUI();
  for (let count = 0; count < 13; count++) {
    ui.bots = count;
    check(ui.bots === clamp(count, 1, 11), 'Bot selection stays within 1–11');
  }
  ui.free();
});

test('difficulty', () => {
  const main = new Main();
  main._ready();
  main.sounds.enabled = false;
  main.ui.bots = 2;
  check(main.ui.difficulty === Difficulty.NORMAL, 'Default difficulty is Normal');
  main.ui.difficulty = -1;
  check(main.ui.difficulty === Difficulty.VERY_EASY, 'Minimum difficulty');
  main.ui.difficulty = 5;
  check(main.ui.difficulty === Difficulty.VERY_HARD, 'Maximum difficulty');
  for (let level = 0; level < 5; level++) {
    main.ui.difficulty = level;
    main.start();
    for (const h of main.game.houses) {
      h.setBuild(Build.MANUAL);
      check(h.army.length === 5 && h.army[0].hp === 60, 'Equal starting spirits');
      const rate = h.id === 0 ? 12 : [4, 7, 12, 15, 18][level];
      for (let i = 0; i < 600; i++) {
        main.game._economy(h);
      }
      check(h.army.length === 5 + rate, `Base spirits per minute at difficulty ${level}`);
      check(h.buy(Stat.SPAWN) && nearly(h.interval(), 60 / (rate * 1.009)), 'Spawn bonus scales the chosen base rate');
    }
  }
  main.free();
  let lastStart = Infinity;
  let lastInterval = Infinity;
  for (const level of Object.values(Difficulty)) {
    const sim = new Battle(3, 53, false, level);
    const rival = sim.houses[1];
    const start = rival.think;
    for (let i = 0, end = Math.ceil(start / Battle.DT); i < end; i++) {
      sim.tick();
    }
    check(start < lastStart && rival.think < lastInterval, 'Stronger rivals act sooner and more often');
    check(rival.army[0].waypoints.length > 0, 'The first Classic order sends a patrol');
    lastStart = start;
    lastInterval = rival.think;
    // The nearest sanctuary is intact. The farther one is almost destroyed.
    rival.style = Style.OPPORTUNIST;
    sim.houses[0].home = rival.home.add(new Vector2(30, 0));
    sim.houses[2].home = rival.home.add(new Vector2(40, 0));
    sim.houses[2].shield = 0;
    sim.houses[2].hp = 1;
    check(
      sim._raidTarget(rival) === (level <= Difficulty.EASY ? 0 : 2),
      'Only Normal and above compare defenses before raiding',
    );
  }
});

test('terrain', () => {
  const main = new Main();
  const path = `user://test-terrain-${1}.cfg`;
  main.ui.settingsPath = path;
  root.addChild(main);
  main.sounds.enabled = false;
  check(main.ui.terrain === Density.MEDIUM, 'New profiles start on Medium terrain');
  const click = new PressInput(Vector2.ZERO);
  click.button = 0;
  click.pressed = true;
  let lastCount = 0;
  for (const level of Object.values(Density)) {
    frame(1 / 60);
    const id = level === Density.LOW ? 'less_terrain' : 'more_terrain';
    check(main.ui.buttons.has(id), 'Choose terrain from the main menu');
    if (!main.ui.buttons.has(id)) {
      break;
    }
    click.position = main.ui.buttons.get(id).getCenter();
    main._input(click);
    seed(83);
    main.start();
    const field = main.game.field;
    check(field.barriers.length > lastCount, 'Higher terrain adds obstacles to the same map');
    lastCount = field.barriers.length;
    const rocks = field.barriers.filter(b => !b.lake);
    check(
      rocks.length >= 2 && rocks.length % 2 === 0 && rocks.length < lastCount,
      'Every level has lakes and paired ridges',
    );
    for (let i = 1; i < rocks.length; i += 2) {
      const a = rocks.at(i - 1);
      const b = rocks[i];
      const axis = a.center.directionTo(b.center);
      const gap = b.center.sub(a.center).sub(axis.mul(a.radii.add(b.radii)));
      check(nearly(gap.length(), Field.PASS_WIDTH), 'Ridges leave a formation-wide gap');
      const middle = a.center.add(axis.mul(a.radii)).add(gap.divf(2));
      const step = axis.orthogonal().mulf(4);
      check(field.clear(middle.sub(step), middle.add(step)), 'The pass is open to movement');
    }
    main._action('quit');
  }
  main.free();
  const fresh = new GameUI();
  fresh.settingsPath = path;
  root.addChild(fresh);
  check(fresh.terrain === Density.HIGH, 'The terrain choice survives a restart');
  fresh.free();
  host.storage.delete(path);
});

test('settings', () => {
  const main = new Main();
  root.addChild(main);
  main.sounds.enabled = false;
  const event = new KeyInput('');
  for (const menu of [Mode.TITLE, Mode.PAUSE, Mode.RESULTS]) {
    if (menu === Mode.PAUSE) {
      main.start();
    }
    main.ui.mode = menu;
    frame(1 / 60);
    check(main.ui.buttons.has('settings'), 'Each menu offers settings');
    main._action('settings');
    frame(1 / 60);
    event.key = 'Enter';
    main._input(event);
    check(main.ui.mode === Mode.SETTINGS, 'Enter in settings keeps the game stopped');
    event.key = 'Escape';
    main._input(event);
    check(main.ui.mode === menu, 'Escape returns to the menu that opened settings');
  }
  main.free();
});

test('unit types', () => {
  const main = new Main();
  const path = `user://test-army-${1}.cfg`;
  main.ui.settingsPath = path;
  root.addChild(main);
  main.sounds.enabled = false;
  check(main.ui.unitType === UnitType.SUN_GATE, 'A new profile starts with Sun Gate');
  check(UnitArt.fromSetting('unknown') === UnitType.SUN_GATE, 'Unknown unit types fall back to Sun Gate');
  main.start();
  main._action('pause');
  main._action('settings');
  frame(1 / 60);
  const click = new PressInput(Vector2.ZERO);
  click.button = 0;
  click.pressed = true;
  const army = main.game.houses[0].army.slice();
  const types = ['Sun Gate', 'Big Shadow', 'Uprooted', 'Hole Thief', 'Springheel'];
  for (let i = 0; i < types.length; i++) {
    const id = 'unit_' + String(types[i]);
    check(main.ui.buttons.has(id), 'Settings offers ' + id);
    if (!main.ui.buttons.has(id)) {
      continue;
    }
    click.position = main.ui.buttons.get(id).getCenter();
    main._input(click);
    check(main.board.typeFor(0) === i, `Clicking ${id} changes the player army`);
    check(same(main.game.houses[0].army, army) && main.game.elapsed === 0, 'Switching keeps the paused army');
    check(main.board.typeFor(1) === 1, 'Switching leaves the rival unchanged');
  }
  main.free();
  const fresh = new Main();
  fresh.ui.settingsPath = path;
  root.addChild(fresh);
  fresh.sounds.enabled = false;
  fresh.start();
  check(fresh.board.typeFor(0) === UnitType.SPRINGHEEL, 'A new game uses the saved army');
  fresh.free();
  host.storage.delete(path);
});

test('spirit motion', () => {
  const atlas = new Rect2(Vector2.ZERO, UnitArt.SPIRITS.size);
  const u = new Spirit(1, 0, Vector2.ZERO, 60);
  for (let kind = 0; kind < UnitArt.NAMES.length; kind++) {
    u.pos = Vector2.RIGHT.mulf(Battle.SPEED).mulf(Battle.DT);
    u.travel = u.pos.x;
    const start = UnitArt.pose(kind, u, 1, 0);
    const end = UnitArt.pose(kind, u, 1.1, 1);
    check(!start.eq(end), 'A stride advances between simulation ticks');
    check(end.eq(UnitArt.pose(kind, u, 5, 1)), 'Walking follows distance, independent of the clock');
    u.pos = Vector2.ZERO;
    const idle = UnitArt.pose(kind, u, 1.1, 1);
    u.struckAt = 1.1;
    const strike = UnitArt.pose(kind, u, 1.1, 1);
    check(
      start.position.y < idle.position.y && idle.position.y < strike.position.y,
      'Walking, idle and strike have separate poses',
    );
    check(UnitArt.pose(kind, u, 1.7, 1).position.y === idle.position.y, 'Strike returns to idle');
    u.pos = Vector2.RIGHT.mulf(Battle.SPEED).mulf(Battle.DT);
    check(UnitArt.pose(kind, u, 1.2, 1).eq(end), 'A full step resumes walking after a strike');
    for (const pose of [start, end, idle, strike, UnitArt.portrait(kind)]) {
      check(atlas.encloses(pose), 'Spirit frames stay inside the atlas');
    }
    u.struckAt = -1;
  }
  for (const sim of [new Battle(2, 81), new Conquest(2, 81)]) {
    const walker = sim.houses[0].army[0];
    if (!sim.territories) {
      sim.order([walker], sim.houses[1].home);
    }
    sim.tick();
    check(
      walker.travel > 0 && nearly(walker.travel, walker.previous.distanceTo(walker.pos)),
      'Both modes advance the stride by the actual movement',
    );
  }
});

test('battle cursor', () => {
  const ui = new GameUI();
  root.addChild(ui);
  ui.mode = Mode.PLAY;
  ui._process(0);
  check(ui.cursor === 'crosshair', 'Battlefield uses the battle cursor');
  ui.buttons.set('pause', new Rect2(ui.mouse, new Vector2(10, 10)));
  ui._process(0);
  check(ui.cursor === 'pointer', 'Battle buttons keep the hand');
  ui.buttons.clear();
  ui.mode = Mode.PAUSE;
  ui._process(0);
  check(ui.cursor === 'default', 'Pausing restores the menu cursor');
  ui.free();
});

test('navigation', () => {
  for (let seats = 2; seats < 13; seats++) {
    const sim = new Battle(seats, 27 + seats);
    const field = sim.field;
    check(field.homes.length === seats, 'Every army needs a home');
    check(field.wells.length > 0, 'Every map has gold wells');
    for (const well of field.wells) {
      for (const home of field.homes) {
        check(well.center.distanceTo(home) > Field.WELL_RADIUS + 3.4, 'Wells start outside home armies');
      }
      for (let i = 0; i < 16; i++) {
        const edge = well.center.add(Vector2.fromAngle((i * TAU) / 16).mulf(Field.WELL_RADIUS));
        check(field.clear(well.center, edge), 'Wells are clear of obstacles');
      }
    }
    for (const h of sim.houses) {
      check(h.army.length === 5 && h.gold === 0 && h.hp === 960, 'Equal starts');
      for (const other of sim.houses) {
        if (h !== other) {
          check(h.home.distanceTo(other.home) > 18, 'Spawn spacing');
        }
      }
    }
    for (const b of field.barriers) {
      let start = b.center.sub(new Vector2(b.radii.x + 1, 0));
      const end = b.center.add(new Vector2(b.radii.x + 1, 0));
      check(!field.clear(start, end), 'Blocked segment');
      const path = field.path(start, end);
      check(path.length > 1 && path.at(-1).eq(end), 'Detour reaches destination');
      for (const p of path) {
        check(field.clear(start, p), 'No waypoint crosses a barrier');
        start = p;
      }
      check(!field.openPoint(b.center).eq(b.center), 'Order inside obstacle snaps to shore');
    }
    check(field.graph.getPointCount() === field.barriers.length * Field.SIDES, 'No leaked path nodes');
  }
});

class CountingField extends Field {
  additions = 0;

  _addVertex(point) {
    this.additions += 1;
    return super._addVertex(point);
  }
}

test('formation', () => {
  const sim = new Battle(12, 14808);
  const rng = new RandomNumberGenerator();
  rng.seed = 14808;
  const field = new CountingField(12, rng);
  sim.field = field;
  field.additions = 0;
  const me = sim.houses[0];
  while (me.army.length < House.ARMY_LIMIT) {
    sim._spawn(me);
  }
  let goal = sim.houses[1].home;
  for (const h of sim.houses) {
    if (h.home.distanceTo(me.home) > goal.distanceTo(me.home)) {
      goal = h.home;
    }
  }
  sim.order(me.army, goal);
  let detours = 0;
  for (let i = 0; i < me.army.length; i++) {
    const u = me.army[i];
    const expected = sim.field.openPoint(goal.add(Vector2.fromAngle(i * 2.39996).mulf(0.7 * Math.sqrt(i))));
    check(u.waypoints.length > 0 && u.waypoints.at(-1).eq(expected), 'Each spirit keeps its own formation slot');
    if (u.waypoints.length > 1) {
      detours += 1;
    }
    let start = u.pos;
    for (const point of u.waypoints) {
      check(sim.field.clear(start, point), 'Every leg of a shared detour clears the terrain');
      start = point;
    }
    // Consume the path as in _advance. This must not change another spirit's route.
    u.waypoints.length = 0;
  }
  check(detours > 100 && field.additions < detours, 'Most blocked orders skip the two A* endpoint insertions');
});

test('contacts', () => {
  const sim = new Battle(2, 414);
  const h = sim.houses[0];
  const enemy = sim.houses[1].army[0];
  const u = h.army[0];
  const edge = h.home.snapped(Vector2.ONE.mulf(Field.CELL));
  u.pos = edge.sub(new Vector2(0.2, 0));
  enemy.pos = edge.add(new Vector2(0.2, 0));
  h.army = [u];
  sim.houses[1].army = [enemy];
  sim.tick();
  check(u.hp === 50 && enemy.hp === 50, 'Opponents fight across a cell boundary');
  check(u.pos.distanceTo(enemy.pos) > 0.4, 'Neighbors across the boundary separate');
  for (const attacker of [u, enemy]) {
    const pose = UnitArt.pose(0, attacker, sim.elapsed, 0.5);
    check(pose.position.y >= 2 * UnitArt.CELL, 'Crowd separation preserves the strike pose');
  }
  enemy.pos = sim.houses[1].home;
  const before = u.pos;
  sim.tick();
  check(u.pos.eq(before), 'Departed units leave no stale contact');
});

test('economy', () => {
  let sim = new Battle(8, 781);
  const h = sim.houses[0];
  check(!h.buy(1), 'No overdrafts');
  h.rally = h.home.add(Vector2.RIGHT.mulf(7));
  for (let i = 0; i < 51; i++) {
    sim.tick();
  }
  check(h.army.length === 6 && nearly(h.gold, 5.1), 'Spawning and income');
  check(h.army.at(-1).destination.distanceTo(h.rally) < 1.5, 'New unit follows rally');
  check(!h.army.at(-1).retreating, 'Reinforcements can fight on the way');
  h.gold = 18.5;
  h.army[0].hp -= 10;
  check(h.buy(Stat.HEALTH, House.BATCH), 'Buy a partial batch');
  check(h.levels[Stat.HEALTH] === 3 && h.gold === 0.5, 'Charge only for affordable levels');
  check(nearly(h.army[0].hp, h.vitality() - 10), 'Health preserves missing hit points');
  h.gold = h.cost(Stat.SPAWN, 20);
  check(h.buy(Stat.SPAWN, 20) && h.interval() < 5, 'Faster spawns');
  for (let i = 0; i < 2500; i++) {
    sim._economy(h);
  }
  check(h.army.length > 50, 'Spawning continues past 50 spirits');
  check(h.army.at(-1).hp === h.vitality(), 'New spirits inherit upgraded health');
  sim = new Battle(2, 781);
  const normal = sim.houses[0];
  const fast = sim.houses[1];
  fast.setBuild(Build.MANUAL);
  fast.gold = fast.cost(Stat.SPAWN, 20);
  fast.buy(Stat.SPAWN, 20);
  for (let i = 0; i < 500; i++) {
    sim._economy(normal);
    sim._economy(fast);
  }
  check(fast.army.length > normal.army.length, 'Spawn upgrades add reinforcements');
  check(nearly(normal.gold, 50) && nearly(fast.gold, 50), 'Production does not change income');
});

test('army limits', () => {
  const sim = new Battle(2, 781, false, Difficulty.VERY_HARD);
  sim.houses[1].levels[Stat.SPAWN] = 20;
  for (const h of sim.houses) {
    h.setBuild(Build.MANUAL);
    const fullStep = Battle.DT / h.interval();
    const rates = new Map([
      [150, 1],
      [151, 0.98],
      [175, 0.5],
      [199, 0.02],
    ]);
    for (const size of rates.keys()) {
      for (let i = h.army.length; i < size; i++) {
        sim._spawn(h);
      }
      h.spawn = 0;
      sim._economy(h);
      check(nearly(h.spawn, fullStep * rates.get(size)), `Spawn rate at ${size} spirits`);
    }
    h.spawn = 0.9999;
    sim._economy(h);
    check(h.army.length === 200, 'The last spirit can spawn');
    sim._spawn(h);
    check(h.army.length === 200, 'No spirit can spawn above the limit');
    const progress = h.spawn;
    const gold = h.gold;
    for (let i = 0; i < 100; i++) {
      sim._economy(h);
    }
    check(
      h.army.length === 200 && h.spawn === progress && h.gold > gold,
      'A full army pauses spawning but keeps earning gold',
    );
    h.army.pop();
    sim._economy(h);
    check(nearly(h.spawn - progress, fullStep * 0.02), 'Spawning resumes after a loss');
  }
});

test('upgrade prices', () => {
  const sim = new Battle(5, 781);
  const h = sim.houses[0];
  h.gold = 24;
  check(h.buy(Stat.HEALTH, 4) && h.gold === 0, 'Opening levels cost six gold each');
  check(h.price(Stat.HEALTH) === 6 && h.cost(Stat.HEALTH, 5) === 34, 'Level five costs six, then seven each');
  h.gold = 33.5;
  check(h.affordable(Stat.HEALTH, 5) === 4 && h.affordable(Stat.SPAWN, 5) === 5, 'Batch preview depends on the stat');
  check(
    h.buy(Stat.HEALTH, 5) && h.levels[Stat.HEALTH] === 8 && h.gold === 6.5,
    'Partial batch crosses a price increase',
  );
  check(!h.buy(Stat.HEALTH) && h.gold === 6.5, 'Wait for the full next price');
  check(h.buy(Stat.SPAWN) && h.gold === 0.5, 'Other stats still start at six');
  h.gold = 14;
  check(h.buy(Stat.HEALTH, 2) && h.gold === 0 && h.price(Stat.HEALTH) === 8, 'Price rises again after ten levels');
  h.setBuild(Build.CUSTOM, [Stat.HEALTH, Stat.SPAWN]);
  h.gold = 7;
  h.autoBuy();
  check(h.gold === 7 && h.priorities[0] === Stat.HEALTH, 'Auto waits for its turn even if the other stat costs less');
  h.gold += 1;
  h.autoBuy();
  check(
    h.levels[Stat.HEALTH] === 11 && h.gold === 0 && h.priorities[0] === Stat.SPAWN,
    'Auto pays the new price before alternating',
  );
  const bot = sim.houses[1];
  bot.setBuild(Build.SWARM);
  bot.gold = 90;
  bot.autoBuy();
  bot.setBuild(Build.TANK);
  check(bot.nextStat() === Stat.REGEN, 'Tank targets regeneration after switching from Swarm');
  bot.gold = 30;
  bot.autoBuy();
  check(
    same(bot.levels, [5, 5, 0, 0, 5, 5]) && bot.nextStat() === Stat.HEALTH,
    'Regeneration catches up before Tank resumes its listed order',
  );
  bot.gold = 6;
  bot.autoBuy();
  check(bot.levels[Stat.HEALTH] === 5 && bot.gold === 6, 'Bot saves for its next health upgrade');
  bot.gold += 1;
  bot.autoBuy();
  check(bot.levels[Stat.HEALTH] === 6 && bot.gold === 0, 'Bot pays the same increased price');
});

test('builds', () => {
  const sim = new Battle(8, 765);
  for (const h of sim.houses) {
    h.setBuild(Build.MANUAL);
    for (let i = 0; i < 6000; i++) {
      sim._economy(h);
      // Spend ten minutes of passive income on one, two or all six stats.
      const stat = h.id < 6 ? h.id : h.totalLevels() % (h.id === 6 ? 2 : 6);
      h.buy(stat);
    }
    if (h.id < 6) {
      check(h.levels[h.id] === 54 && nearly(h.gold, 11), 'Single-stat build');
      h.gold = h.cost(h.id, 46);
      h.buy(h.id, 46);
      check(h.levels[h.id] === 100, 'Specialize without a level cap');
      const fresh = new House(0, Vector2.ZERO);
      const start = fresh.bonus(h.id, 1);
      check(nearly(fresh.bonus(h.id, 60), 60 * start), 'Full value for the first 60 levels');
      const next = h.bonus(h.id, 1) - h.bonus(h.id);
      check(0 < next && next < start && (h.id === Stat.REGEN || start < 0.02), 'Small, diminishing gains');
    } else if (h.id === 6) {
      check(same(h.levels, [34, 33, 0, 0, 0, 0]) && nearly(h.gold, 6), 'Dual focus');
    } else {
      check(same(h.levels, [15, 15, 14, 14, 14, 14]) && nearly(h.gold, 2), 'Balanced build');
    }
  }
  check(sim.houses[Stat.CRIT].bonus(Stat.CRIT, 1000) < 1, 'Critical chance stays below 100%');
});

test('upgraded combat', () => {
  let sim = new Battle(8, 536);
  let h = sim.houses[0];
  let u = h.army[0];
  const enemy = sim.houses[1].army[0];
  for (const stat of [Stat.DAMAGE, Stat.ATTACK, Stat.CRIT]) {
    h.gold = h.cost(stat, 100);
    h.buy(stat, 100);
  }
  u.pos = h.home;
  sim.order([u], h.home.add(Vector2.RIGHT.mulf(6)));
  sim._act(u, h);
  check(nearly(u.pos.distanceTo(h.home), Battle.SPEED * Battle.DT), 'Movement speed stays fixed');
  enemy.pos = u.pos.add(Vector2.RIGHT.mulf(2));
  enemy.hp = 5000;
  sim._index(enemy);
  sim.order([u], h.home, Order.ATTACK_MOVE);
  let hits = 0;
  let crits = 0;
  for (let i = 0; i < 200; i++) {
    const before = enemy.hp;
    sim._act(u, h);
    if (enemy.hp < before) {
      hits += 1;
      const damage = before - enemy.hp;
      check(damage === 18 || damage === 36, 'Damage upgrades apply before critical hits');
      if (damage === 36) {
        crits += 1;
      }
    }
  }
  check(hits > 20, 'Attack speed increases sustained damage');
  check(crits > 0 && crits < hits, 'Critical chance doubles some hits');
  sim = new Battle(2, 123);
  h = sim.houses[0];
  h.levels[Stat.DAMAGE] = 20;
  u = h.army[0];
  u.pos = sim.houses[1].home;
  sim._act(u, h);
  check(nearly(sim.houses[1].shield, 480 - 12 * Battle.STONE_DAMAGE), 'Damage applies to sanctuaries');
  sim = new Battle(2, 123);
  h = sim.houses[0];
  h.levels[Stat.REGEN] = 20;
  u = h.army[0];
  u.hp = 50;
  h.army[1].hp = 59.99;
  const dead = h.army[2];
  dead.hp = 0;
  for (let i = 0; i < 10; i++) {
    sim.tick();
  }
  check(nearly(u.hp, 51.6), 'Twenty levels regenerate 1.6 HP per second');
  check(h.army[1].hp === h.vitality() && dead.hp === 0, 'Healing respects max HP and cannot revive spirits');
});

test('wells', () => {
  const sim = new Battle(8, 781);
  const h = sim.houses[0];
  const rival = sim.houses[1];
  const wells = sim.field.wells;
  const well = wells[0];
  for (const house of sim.houses) {
    house.think = 100;
  }
  h.army[0].pos = well.center;
  h.army[1].pos = well.center.add(Vector2.RIGHT);
  sim.tick();
  check(well.owner === h.id && nearly(h.gold, 0.15), 'Two spirits earn one well bonus');
  rival.army[0].pos = well.center;
  sim.tick();
  check(
    well.owner === Well.CONTESTED && nearly(h.gold, 0.25) && nearly(rival.gold, 0.2),
    'Contested wells pay neither side',
  );
  h.army[0].pos = h.home;
  h.army[1].pos = h.home;
  sim.tick();
  check(well.owner === rival.id && nearly(rival.gold, 0.35), 'Control transfers on departure');
  rival.army[0].hp = 0;
  sim.tick();
  check(well.owner === Well.EMPTY && rival.income() === 1, 'Dead spirits cannot hold a well');
  const rates = [1.5, 1.9, 2.2, 2.4, 2.4];
  for (let i = 0; i < rates.length; i++) {
    const before = h.gold;
    h.army[i].pos = wells.at(4 - i).center;
    sim.tick();
    check(
      nearly(h.income(), rates[i]) && nearly(h.gold - before, rates[i] * Battle.DT),
      `Income with ${i + 1} uncontested wells`,
    );
  }
  check([...h.wellGuards.keys()].indexOf(wells[4]) === 0, 'The first captured well keeps the highest rate');
  h.army[0].pos = h.home;
  sim.tick();
  check(
    [...h.wellGuards.keys()].indexOf(wells[0]) === 3 && nearly(h.income(), 2.4),
    'A spare well pays when another is lost',
  );
  h.army[1].pos = h.home;
  sim.tick();
  check(nearly(h.income(), 2.2), 'Three remaining wells pay the first three rates');
});

test('patrol', () => {
  const sim = new Battle(2, 781);
  const well = sim.field.wells[0];
  const a = sim.houses[0].home;
  const b = sim.houses[1].home;
  check(
    sim.field.wells.length === 1 && nearly(a.distanceTo(well.center), b.distanceTo(well.center)),
    'Both duelists have equal distance to the shared ring',
  );
  check(!sim.field.clear(a, b), 'A lake splits the attack route');
  let previous = a;
  let distance = 0;
  for (const point of sim.field.path(a, b)) {
    const closest = Geometry2D.getClosestPointToSegment(well.center, previous, point);
    check(closest.distanceTo(well.center) > Battle.SIGHT, 'The short shore bypasses the ring guards');
    distance += previous.distanceTo(point);
    previous = point;
  }
  check(
    previous.eq(b) && distance < a.distanceTo(well.center) + b.distanceTo(well.center),
    'The direct attack takes the shorter shore',
  );
  for (let i = 0; i < 400; i++) {
    sim.tick();
    if (well.owner === 1) {
      break;
    }
  }
  check(well.owner === 1 && sim.houses[1].income() === 1.5, 'Bots take and earn from wells');
});

test('personalities', () => {
  const sim = new Battle(5, 414);
  const repeat = new Battle(5, 414);
  const styles = new Map();
  for (const h of sim.houses.slice(1)) {
    styles.set(h.style, true);
    check(h.style === repeat.houses[h.id].style, 'Map seed reproduces rival styles');
    check(
      h.build === repeat.houses[h.id].build && Battle.STYLE_BUILDS.get(h.style).includes(h.build),
      'Bots use seeded builds for their style',
    );
    h.gold = 6 * House.BASE_PRICE;
    sim._economy(h);
    sim._bot(h);
    const patrol = h.army.filter(u => u.waypoints.length > 0);
    check(patrol.length === (h.style === Style.EXPANSIONIST ? 3 : 2), 'Expansionists send larger patrols');
    check(h.totalLevels() === 6, 'Each style spends the same budget');
  }
  check(styles.size === 4, 'All four styles appear before repeating');
  const duelists = new Map();
  for (let i = 0; i < 12; i++) {
    duelists.set(new Battle(2, 20 + i).houses[1].style, true);
  }
  check(duelists.size > 1, 'The duel opponent varies between maps');
});

test('dispatch', () => {
  const sim = new Battle(8, 781);
  const h = sim.houses[0];
  const rings = sim.field.wells;
  for (const well of rings.slice(0, 3)) {
    for (let i = 0; i < 2; i++) {
      sim._spawn(h);
      h.army.at(-1).pos = well.center;
    }
  }
  sim.houses[1].army[0].pos = rings[2].center;
  sim._spawn(h);
  const scout = h.army.at(-1);
  scout.pos = sim.houses[1].home;
  sim._updateWells();
  const available = sim.forces();
  check(same(available.home, h.army.slice(0, 5)), 'Home orders leave the rings and scout alone');
  check(available.group(Dispatch.HALF).length === 3, 'Send half rounds up');
  check(same(available.group(Dispatch.ALL_IN), h.army), 'All in includes the guards and scout');
  check(sim.dispatch(Dispatch.ONE, rings[0].center) === 1, 'Send just one spirit');
  check(sim.dispatch(Dispatch.HALF, rings[1].center) === 2, 'Half uses the remaining four');
  check(sim.dispatch(Dispatch.HOME, rings[2].center) === 2, 'Send the last two without waiting for movement');
  check(
    rings[0].contains(h.army[0].destination) && rings[1].contains(h.army[1].destination),
    'Rapid orders do not redirect departing spirits',
  );
  check(sim.dispatch(Dispatch.ONE, scout.pos) === 0, 'An empty home sends nobody');
  sim.dispatch(Dispatch.ALL_IN, scout.pos);
  check(sim.dispatch(Dispatch.REGROUP, h.home) === 9, 'Regroup redirects fighters as well as home and ring reserves');
  check(scout.destination.distanceTo(h.home) < 3, 'Regroup redirects the scout');
  check(
    sim.forces().home.length === 5 && sim.dispatch(Dispatch.ONE, scout.pos) === 1,
    'Spirits regrouping inside home can be sent again immediately',
  );
  for (const well of rings.slice(0, 3)) {
    check(h.army.filter(u => well.contains(u.destination)).length === 1, 'Keep one guard even at a contested ring');
  }
});

test('auto upgrades', () => {
  const main = new Main();
  main._ready();
  main.sounds.enabled = false;
  main.start();
  const h = main.game.houses[0];
  h.gold = 30;
  main.game.tick();
  check(h.totalLevels() === 0 && h.nextStat() === -1, 'Manual purchasing by default');
  main._action('build1');
  check(same(h.levels, [2, 0, 0, 0, 2, 1]) && h.nextStat() === Stat.CRIT, 'Tank spends savings and rotates evenly');
  main._action('build1');
  check(h.nextStat() === Stat.CRIT, 'Reselecting the active build preserves the next purchase');
  main._action('buy3');
  h.gold = 5.9;
  main.game.tick();
  check(h.levels[Stat.DAMAGE] === 1 && h.nextStat() === Stat.CRIT, 'One-off resumes the same turn');
  main._action('buy2');
  main._action('buy2');
  check(h.oneOff === -1, 'Second click cancels the one-off');
  main._action('buy1');
  main._action('build2');
  check(
    h.oneOff === -1 && same(h.priorities, [Stat.HEALTH, Stat.SPAWN, Stat.CRIT]),
    'Switching clears a pending override',
  );
  h.gold = 18;
  main.game.tick();
  check(same(h.levels, [2, 2, 0, 1, 2, 2]), 'Swarm catches up spawn rate and crit chance before buying health');
  main._action('build7');
  main._action('pick3');
  main._action('pick0');
  main._action('pick3');
  main._action('cancel_build');
  check(h.build === Build.SWARM && h.custom.length === 0, 'Cancel leaves the active cycle intact');
  main._action('build7');
  for (const stat of [4, 2, 1, 0]) {
    main._action('pick' + String(stat));
  }
  h.gold = 30;
  main._action('apply_build');
  check(
    h.build === Build.CUSTOM && same(h.custom, [4, 2, 1, 0]) && h.nextStat() === Stat.ATTACK,
    'Custom repeats the chosen order',
  );
  main._action('build0');
  h.gold = 36;
  main.game.tick();
  check(h.build === Build.MANUAL && h.wholeGold() === 36, 'Manual stops spending');
  main._action('build7');
  check(same(main.ui.picks, [4, 2, 1, 0]), 'Custom remembers the original order this match');
  main._action('cancel_build');
  main.start();
  check(
    main.game.houses[0].build === Build.MANUAL && main.game.houses[0].custom.length === 0,
    'New match resets auto-buy',
  );
  main.free();
});

test('danger', () => {
  const sim = new Battle(2, 414);
  const me = sim.houses[0];
  const rival = sim.houses[1];
  rival.think = 100;
  sim.order(rival.army, me.home, Order.ATTACK_MOVE);
  sim.tick();
  const wave = sim.incoming.get(rival.id);
  check(wave.count === 5 && wave.eta > 0 && me.shield === House.MAX_SHIELD, 'See the raid before the first hit');
  rival.army[0].hp = 0;
  rival.army[1].pos = me.home.add(Vector2.RIGHT.mulf(6));
  rival.army[1].waypoints.length = 0;
  sim.tick();
  check(
    sim.incoming.get(rival.id).count === 4 && sim.incoming.get(rival.id).eta < wave.eta,
    'ETA and size update as a raid changes',
  );
  sim.recallAll(rival);
  sim.tick();
  check(sim.incoming.size === 0, 'Retreat clears the warning');
  sim._siege(rival, me, 100);
  check(me.shieldStatus() === 'Recharge in 15s', 'Shield delay starts on a hit');
  for (let i = 0; i < 160; i++) {
    sim._economy(me);
  }
  check(me.shieldStatus() === 'Full in 2s', 'Recharging estimates time to full');
  sim._siege(rival, me, 10);
  check(me.shieldStatus() === 'Recharge in 15s', 'A fresh hit resets the delay');
});

test('field atlas', () => {
  const sim = new Battle(3, 112);
  const home = sim.houses[0].home;
  const far = sim.houses[1].army[0];
  const near = sim.houses[2].army[0];
  far.pos = home.add(new Vector2(10, 0));
  near.pos = home.add(new Vector2(0, 15));
  far.attackingHome = true;
  near.attackingHome = true;
  far.waypoints = [home.add(new Vector2(10, 12)), home];
  sim._updateIncoming();
  check(sim.incoming.get(1).approach.eq(far.waypoints[0]), "The arrow follows the lead spirit's detour");
  check(FieldAtlas.nextRaid(sim) === 2, 'Time the first arrival even when another raid is closer');
  near.pos = home;
  sim._updateIncoming();
  check(FieldAtlas.nextRaid(sim) === 1, 'An ongoing siege leaves the timer for the next arrival');
  sim.recallAll(sim.houses[1]);
  sim._updateIncoming();
  check(FieldAtlas.nextRaid(sim) === -1, 'Hide the timer when no more raids are on the way');
  const ui = new GameUI();
  const atlas = ui.atlas;
  atlas.area = Rect2.xywh(26, 748, 258, 186);
  const front = atlas.area.position.add(new Vector2(114, 100));
  atlas.markers = [
    new Rect2(front.sub(new Vector2(32, 6)), new Vector2(20, 20)),
    new Rect2(front.add(new Vector2(-22, 21)), new Vector2(16, 16)),
    new Rect2(front.sub(new Vector2(6, 6)), new Vector2(12, 12)),
  ];
  const box = atlas._timerBox(front);
  check(atlas.area.encloses(box) && box.getCenter().distanceTo(front) < 40, 'Keep the countdown near the arrow');
  for (const marker of atlas.markers) {
    check(!box.intersects(marker), 'The timer leaves home, the ring and the arrow visible');
  }
  ui.free();
});

test('upgrade shortcuts', () => {
  check(
    same(House.STATS, ['Health', 'Spawn rate', 'Attack rate', 'Damage', 'Regeneration', 'Crit chance']),
    'Six upgrades in shortcut order',
  );
  const main = new Main();
  main._ready();
  main.sounds.enabled = false;
  main.start();
  const h = main.game.houses[0];
  h.gold = 1000;
  const event = new KeyInput('');
  event.alt = true;
  for (let i = 0; i < House.STATS.length; i++) {
    event.key = String(i + 1);
    main._input(event);
    check(h.levels[i] === 1, `Alt + ${i + 1} buys the matching upgrade`);
  }
  check(same(main.game.forces().home, h.army), 'Upgrading never sends spirits');
  event.repeat = true;
  main._input(event);
  check(h.levels[Stat.CRIT] === 1, 'Holding a shortcut does not repeat the purchase');
  h.gold = 31;
  main._action('buy0', true);
  check(h.levels[0] === 6 && h.gold === 0, 'Shift-click pays four times six plus seven');
  h.gold = 6;
  event.repeat = false;
  event.key = '1';
  main._input(event);
  check(h.levels[0] === 6 && h.gold === 6 && main.ui.notice.includes('7 gold'), 'Shortcut reports the next price');
  main.free();
});

test('commands', () => {
  const sim = new Battle(8, 414);
  const h = sim.houses[0];
  const u = h.army[0];
  const other = sim.houses[1];
  let enemy = other.army[0];
  enemy.pos = u.pos.add(Vector2.RIGHT);
  enemy.hp = 5;
  u.destination = h.home.add(new Vector2(0, 7));
  u.waypoints = sim.field.path(u.pos, u.destination);
  const old = u.pos;
  sim.tick();
  check(h.kills === 1 && nearly(h.gold, 0.1), 'Kills count without paying gold');
  for (let i = 0; i < 5; i++) {
    sim.tick();
  }
  check(u.pos.distanceTo(u.destination) < old.distanceTo(u.destination), 'Resume after combat');
  enemy = other.army[0];
  enemy.pos = u.pos.add(Vector2.RIGHT);
  const target = u.pos.sub(Vector2.RIGHT.mulf(6));
  u.cooldown = 0;
  sim.order([u], target);
  sim.tick();
  check(u.cooldown > 0 && enemy.hp < 60, 'New orders engage nearby enemies immediately');
  h.rally = target;
  sim.recallAll(h);
  check(h.rally.eq(h.home) && u.retreating, 'Retreat overrides rally');
  for (let i = 0; i < 60; i++) {
    sim.tick();
  }
  check(!u.retreating && u.pos.distanceTo(h.home) < 9, 'Retreat reaches home');
});

test('dispatch keys', () => {
  const main = new Main();
  root.addChild(main);
  main.ui.areaControl = false;
  main.sounds.enabled = false;
  main.ui.bots = 1;
  main.size = new Vector2(1440, 960);
  seed(414);
  main.start();
  const h = main.game.houses[0];
  const key = new KeyInput('');
  const well = main.game.field.wells[0];
  const target = main.game.houses[1].home;
  // Place the minimap under the headless pointer at the chosen destination.
  main.ui.minimap = new Rect2(main.mouse.sub(target), Field.SIZE);
  h.army[3].pos = well.center;
  h.army[4].pos = well.center;
  key.key = '1';
  key.shift = true;
  main._input(key);
  key.shift = false;
  check(main.game.forces().home.length === 3, 'Old group shortcuts do not send spirits');
  for (const code of ['1', '2', '3', '4', 'R']) {
    for (const spirit of h.army) {
      spirit.destination = spirit.pos;
      spirit.flag = Vector2.INF;
      spirit.waypoints.length = 0;
    }
    key.key = code;
    main._input(key);
    const sent = h.army.filter(spirit => spirit.destination.distanceTo(target) < 3);
    const expected = new Map([
      ['1', 1],
      ['2', 2],
      ['3', 3],
      ['4', 5],
      ['R', 4],
    ]);
    check(sent.length === expected.get(code), 'Send at the minimap pointer with ' + code);
  }
  const destination = h.army[0].destination;
  const rally = well.center;
  main.ui.minimap = new Rect2(main.mouse.sub(rally), Field.SIZE);
  key.key = 'C';
  main._input(key);
  check(h.rally.isEqualApprox(rally) && h.army[0].destination.eq(destination), 'C only changes future orders');
  main.game._spawn(h);
  const recruit = h.army.at(-1);
  const enemy = main.game.houses[1].army[0];
  enemy.pos = recruit.pos.add(Vector2.RIGHT);
  main.game.tick();
  check(
    recruit.destination.distanceTo(rally) < 1.5 && recruit.cooldown > 0,
    'Reinforcements fight on the way to the rally',
  );
  key.key = 'X';
  main._input(key);
  check(h.rally.eq(h.home), 'X resets rally');
  for (const spirit of h.army) {
    check(spirit.retreating && spirit.destination.distanceTo(h.home) < 5, 'X recalls everyone');
  }
  main.free();
});

test('command flags', () => {
  const main = new Main();
  root.addChild(main);
  main.ui.areaControl = false;
  main._process = () => {};
  main.sounds.enabled = false;
  main.ui.bots = 9;
  main.size = new Vector2(1440, 960);
  seed(414);
  main.start();
  frame(1 / 60);
  const ui = main.ui;
  const sim = main.game;
  const h = sim.houses[0];
  const ring = sim.field.wells[0].center;
  const rival = sim.houses[1].home;
  for (let i = 0; i < 4; i++) {
    sim._spawn(h);
  }
  const map = ui.minimap;
  const point = at => {
    ui.minimap = ui.minimap.withPosition(main.mouse.sub(at.div(Field.SIZE).mul(map.size)));
  };
  const press = code => {
    const key = new KeyInput('');
    key.key = code;
    main._input(key);
  };
  point(ring.add(Vector2.RIGHT.mulf(2)));
  press('2');
  point(rival);
  press('1');
  let forces = sim.forces();
  check(
    forces.flags.size === 2 && forces.flags.get(ring).count() === 5 && forces.home.length === 3,
    'Each destination has a flag as soon as the spirits leave',
  );
  point(ring.add(Vector2.DOWN.mulf(5)));
  press('F');
  check(ui.source.eq(ring) && sim.forces().home.length === 3, 'F picks a nearby flag without sending');
  point(rival.add(Vector2.RIGHT));
  press('2');
  forces = sim.forces();
  check(
    forces.flags.get(ring).count() === 2 && forces.flags.get(rival).count() === 4 && forces.home.length === 3,
    'Half redirects three of five in flight and merges with the other flag',
  );
  check(ui.source.eq(Vector2.INF), 'A flag is used for one order');
  press('1');
  check(sim.forces().home.length === 2, 'The next order comes from home');
  for (const u of forces.flags.get(ring).ready) {
    u.pos = ring;
    u.waypoints.length = 0;
  }
  sim.houses[1].army[0].pos = ring;
  sim._updateWells();
  ui.minimap = map;
  main._focus(ring);
  frame(1 / 60);
  forces = sim.forces();
  check(
    ui.flagBoxes.has(ring) && ui.flagAt(ui.flagBoxes.get(ring).getCenter(), forces).eq(ring),
    'The whole battlefield flag is a target',
  );
  check(ui.flagAt(main.board.pos(ring), forces).eq(ring), 'F can also target the flag pole');
  const pennant = ui.atlas.flagBoxes.get(ring);
  check(
    map.encloses(pennant) && ui.flagAt(pennant.getCenter(), forces).eq(ring),
    'The minimap pennant itself selects the flag',
  );
  check(ui.flagAt(ui.deck.getCenter(), forces).eq(Vector2.INF), 'F cannot select through controls');
  point(ring);
  press('F');
  point(rival);
  press('3');
  forces = sim.forces();
  check(
    forces.flags.get(ring).guarded &&
      forces.flags.get(ring).ready.length === 0 &&
      forces.flags.get(rival).count() === 6,
    'Send all from a contested ring leaves one guard',
  );
  const focus = main.board.ground.focus;
  press('Tab');
  check(ui.source.eq(rival) && main.board.ground.focus.eq(focus), 'Tab skips guards and keeps the camera still');
  press('Escape');
  check(ui.source.eq(Vector2.INF) && ui.mode === Mode.PLAY, 'Escape cancels the flag without pausing');
  const flank = h.home.add(new Vector2(4, 4));
  point(flank);
  press('Tab');
  press('1');
  forces = sim.forces();
  check(
    forces.flags.size === 3 && forces.flags.get(rival).count() === 5 && forces.home.length === 2,
    'Tab then 1 splits a group at a nearby defensive position without a click',
  );
  ui.minimap = map;
  frame(1 / 60);
  h.rally = rival;
  main._command(map.position.add(h.home.div(Field.SIZE).mul(map.size)), 'C');
  check(h.rally.eq(h.home), 'A nearby flag cannot intercept a rally reset on the minimap home marker');
  point(flank);
  press('Tab');
  const first = ui.source;
  press('Tab');
  check(!first.eq(ui.source) && !ui.source.eq(ring), 'Tab cycles between ready groups');
  for (const u of forces.flags.get(ui.source).ready) {
    u.hp = 0;
  }
  press('3');
  check(
    sim.forces().home.length === 2 && ui.notice.includes('No spirits ready'),
    'A lost flag never falls back to sending the home defenders',
  );
  point(ring);
  press('C');
  sim._spawn(h);
  check(sim.forces().flags.get(ring).count() === 2, 'Reinforcements join their rally flag');
  press('F');
  press('X');
  check(ui.source.eq(Vector2.INF) && sim.forces().flags.size === 0, 'Retreat clears all command flags');
  main.free();
});

test('command buttons', () => {
  const main = new Main();
  root.addChild(main);
  main.ui.areaControl = false;
  main.sounds.enabled = false;
  main.ui.bots = 1;
  main.size = new Vector2(1440, 960);
  seed(414);
  main.start();
  frame(1 / 60);
  const ui = main.ui;
  const h = main.game.houses[0];
  const click = new PressInput(Vector2.ZERO);
  click.button = 0;
  click.pressed = true;
  for (const id of ['1', '2', '3', '4', 'R', 'C', 'X']) {
    check(ui.buttons.has(id), 'Order button for ' + id);
  }
  click.position = ui.buttons.get('1').getCenter();
  main._input(click);
  check(ui.pending === '1' && main.game.forces().home.length === 5, 'A button waits for a destination');
  click.position = ui.minimap.getCenter();
  click.button = 2;
  main._input(click);
  check(ui.pending === '1' && main.game.forces().home.length === 5, 'Right click does nothing');
  click.button = 0;
  main._input(click);
  const at = main.game.field.openPoint(Field.SIZE.divf(2));
  check(
    !main.panning && ui.pending === '' && h.army[0].destination.isEqualApprox(at),
    'Left click on the minimap sends once without panning',
  );
  main._input(click);
  check(main.panning && main.game.forces().home.length === 4, 'The next minimap click pans again');
  click.pressed = false;
  main._input(click);
  click.pressed = true;
  click.position = ui.buttons.get('R').getCenter();
  main._input(click);
  click.position = main.size.divf(2);
  main._input(click);
  check(ui.pending === '' && main.game.forces().home.length === 0, 'Regroup works on the battlefield');
  click.position = ui.buttons.get('C').getCenter();
  main._input(click);
  const cancel = new KeyInput('');
  cancel.key = 'Escape';
  main._input(cancel);
  check(ui.pending === '' && ui.mode === Mode.PLAY, 'Escape cancels targeting');
  main._input(click);
  click.position = ui.minimap.getCenter();
  main._input(click);
  check(h.rally.isEqualApprox(at), 'Rally button sets a destination');
  click.position = ui.buttons.get('X').getCenter();
  main._input(click);
  check(h.rally.eq(h.home) && h.army[0].retreating && ui.pending === '', 'Retreat button acts immediately');
  const width = main.board.ground.zoomWidth;
  for (const button of [1, 2]) {
    click.button = button;
    main._input(click);
    check(main.board.ground.zoomWidth === width, 'Wheel input leaves the view unchanged');
  }
  main.free();
});

test('battle layout', () => {
  const terrain = new Terrain();
  terrain.view(Field.SIZE.divf(2), 58, new Vector2(1260, 840));
  const small = terrain.size;
  terrain.view(Field.SIZE.divf(2), 58, new Vector2(1920, 1080));
  check(
    terrain.size.x > small.x && terrain.region(new Vector2(1920, 1080)).size.x >= 1920,
    'A full HD window gets a sharper terrain bake',
  );
  terrain.view(Field.SIZE.divf(2), 58, new Vector2(1260, 840));
  check(terrain.size.eq(small), 'The terrain allocation follows the window back down');
  terrain.free();
  const main = new Main();
  root.addChild(main);
  main.ui.areaControl = false;
  main._process = () => {};
  main.sounds.enabled = false;
  main.ui.bots = 11;
  main.start();
  const ui = main.ui;
  const h = main.game.houses[0];
  const click = new PressInput(Vector2.ZERO);
  click.button = 0;
  click.pressed = true;
  for (const extent of [new Vector2(1440, 960), new Vector2(1920, 960)]) {
    main.size = extent;
    frame(1 / 60);
    const actions = [...ui.buttons.keys()];
    check(actions.length === 24, 'All commands and purchases stay one click away');
    check(ui.deck.position.y >= extent.y * 0.83, 'Commands leave the upper 83% free');
    check(ui.minimap.size.eq(new Vector2(248, 182)), 'Compact controls preserve minimap precision');
    let badge = new Rect2(ui.deck.position.add(new Vector2(60, -34)), new Vector2(120, 30));
    check(ui._labelOpacity(badge) === 0, 'A world label cannot touch a panel');
    badge = badge.withPosition(badge.position.withY(badge.position.y - 10));
    check(nearly(ui._labelOpacity(badge), 0.5), 'Labels fade at the panel edge');
    badge = badge.withPosition(badge.position.withY(badge.position.y - 10));
    check(ui._labelOpacity(badge) === 1, 'Labels away from panels stay clear');
    for (const id of actions) {
      const box = ui.buttons.get(id);
      check(new Rect2(Vector2.ZERO, extent).encloses(box), 'Visible battle button ' + id);
      check(!ui.canTarget(box.getCenter()), 'Cannot send through ' + id);
      for (const other of actions) {
        if (id < other) {
          check(!box.intersects(ui.buttons.get(other)), `Separate targets for ${id} and ${other}`);
        }
      }
    }
    check(ui.canTarget(ui.minimap.getCenter()), 'Minimap remains a valid target');
    check(ui.canTarget(extent.divf(2)), 'The center remains playable');
    const ground = main.board.ground;
    for (const center of [Vector2.ZERO, Field.SIZE.divf(2), Field.SIZE]) {
      main._focus(center);
      const sample = ground.region(extent);
      check(new Rect2(Vector2.ZERO, ground.size).grow(0.01).encloses(sample), 'Panning stays on the terrain texture');
      const point = ground.focus.add(new Vector2(3, 4));
      const pixel = main.board.pos(point);
      check(ground.pick(pixel, extent).distanceTo(point) < 0.01, 'Panning keeps the command target under the cursor');
      const baked = sample.position.add(pixel.div(extent).mul(sample.size));
      let offset = point.sub(Field.SIZE.divf(2));
      offset = offset.withY(offset.y * Terrain.TILT - main.game.field.altitude(point) * Math.cos(Terrain.ANGLE));
      const expected = Vector2.of(ground.size).divf(2).add(offset.mulf(ground.size.x).divf(Terrain.MAP_WIDTH));
      check(baked.distanceTo(expected) < 0.01, 'Sprites stay registered with the baked ground');
    }
  }
  click.position = ui.buttons.get('2').getCenter();
  main._input(click);
  click.position = ui.deck.position.add(new Vector2(30, 18));
  main._input(click);
  check(ui.pending === '2' && main.game.forces().home.length === 5, 'Panel gaps cannot consume an order');
  click.position = ui.buttons.get('help').getCenter();
  main._input(click);
  frame(1 / 60);
  check(ui.guide === 1 && ui.pending === '', 'Controls opens directly on the command reference');
  click.position = ui.buttons.get('guide2').getCenter();
  main._input(click);
  check(ui.guide === 2, 'Read the economy guide without unpausing');
  const key = new KeyInput('');
  key.key = 'Right';
  main._input(key);
  check(ui.guide === 0, 'Arrow keys wrap around the guide');
  key.key = 'Tab';
  key.shift = true;
  main._input(key);
  check(ui.guide === 2 && ui.mode === Mode.HELP, 'Shift+Tab goes back without unpausing');
  main._action('back');
  frame(1 / 60);
  h.gold = 30;
  click.position = ui.buttons.get('buy2').getCenter();
  click.shift = true;
  main._input(click);
  check(h.levels[2] === 5 && h.wholeGold() === 0, 'Shift buys five from the attack card');
  main._warning();
  main._action('C');
  check(ui.dangerUntil > main.game.elapsed, 'Targeting does not dismiss an attack warning');
  const target = ui.minimap.position.add(main.game.houses[1].home.div(Field.SIZE).mul(ui.minimap.size));
  main._command(target, '3');
  check(ui.notice.includes('5 sent'), 'Sending through the minimap confirms the count');
  check(
    main.board.orderAt.distanceTo(main.game.houses[1].home) < 0.001 && main.board.orderTime === main.game.elapsed,
    'The minimap and battlefield mark the same successful order',
  );
  main._command(target, '3');
  check(
    ui.notice.includes('No spirits available') && main.board.orderTime < 0,
    'A failed dispatch explains the empty garrison and clears the old marker',
  );
  main.start();
  check(ui.dangerUntil === 0 && ui.notice === '', 'A new battle clears warnings and order feedback');
  const house = main.game.houses[0];
  const base = house.home;
  check(main.board._density(base) === 0, 'Small formations keep their normal scale');
  while (house.army.length < House.ARMY_LIMIT) {
    main.game._spawn(house);
  }
  main.game.tick();
  main.board.refresh(0.5);
  check(main.board._density(base) > 0, 'Crowded ranks leave space around the sanctuary');
  check(main.game.forces().home.length === House.ARMY_LIMIT, 'Every guard remains available');
  for (const rival of main.game.houses.slice(1)) {
    main.game.order(rival.army, base);
  }
  main.game._updateIncoming();
  frame(1 / 60);
  const compact = ui.buttons.get('raids');
  check(main.game.incoming.size === 11 && compact.size.y < 200, 'Eleven raids fit a short summary');
  main._action('1');
  click.position = compact.end.sub(new Vector2(45, 24));
  main._input(click);
  frame(1 / 60);
  const expanded = ui.buttons.get('raids');
  check(
    expanded.size.y >= compact.size.y + 8 * 32 && ui.pending === '1',
    'Expanding the full raid list preserves targeting',
  );
  const last = expanded.end.sub(new Vector2(30, 18));
  check(!ui.canTarget(last), 'Expanded raids block accidental orders');
  click.position = last;
  main._input(click);
  frame(1 / 60);
  check(ui.buttons.get('raids').eq(compact) && ui.canTarget(last), 'Collapsing returns field space');
  click.position = compact.getCenter();
  main._input(click);
  for (let id = 5; id < 12; id++) {
    main.game.incoming.delete(id);
  }
  frame(1 / 60);
  check(!ui.raidsExpanded && !ui.buttons.has('raids'), 'A shorter raid list resets expansion');
  main.free();
});

test('combat feedback', () => {
  const sim = new Battle(2, 781);
  const board = new Battlefield();
  root.addChild(board);
  board.start(sim);
  board.refresh(0);
  board.bannerSpace[0] = Vector2.ONE;
  const well = sim.field.wells[0];
  const guard = sim.houses[0].army[0];
  const foe = sim.houses[1].army[0];
  guard.pos = well.center;
  sim._updateWells();
  foe.pos = guard.pos.add(Vector2.RIGHT);
  sim._index(foe);
  sim._act(guard, sim.houses[0]);
  sim.elapsed += 2 * Battle.DT;
  board.refresh(0.5);
  check(
    board.hurt.has(foe) && foe.hp > 0 && board.hurt.get(foe) > sim.elapsed,
    'A hit on a surviving target starts on the first frame after a hitch',
  );
  check(board.bannerSpace[0].x === 1 && board.bannerSpace[0].y > 0, 'A two-tick delay keeps the banner in motion');
  sim.elapsed += Battle.DT;
  board.refresh(0.5);
  check(!board.hurt.has(foe), 'The impact flash clears by the next tick');
  guard.cooldown = 0;
  foe.hp = 1;
  sim._act(guard, sim.houses[0]);
  board.refresh(0.5);
  check(
    board.captures.has(well) && board.strikes.size === 1 && board.hurt.has(foe) && foe.hp === 0,
    'A capture and a lethal hit trigger separate visual cues',
  );
  sim.elapsed += 1;
  sim._updateWells();
  board.refresh(0.5);
  check(
    board.captures.size === 0 && board.strikes.size === 0 && board.hurt.size === 0,
    'Effects expire and a held ring does not replay its capture',
  );
  const challenger = sim.houses[1].army[1];
  challenger.pos = well.center;
  sim._index(challenger);
  guard.pos = well.center.add(Vector2.DOWN.mulf(3));
  sim._index(guard);
  const ring = board.rings.get(well);
  for (const occupant of [Well.CONTESTED, guard.team, challenger.team]) {
    sim.elapsed += Battle.DT;
    sim._updateWells();
    board.refresh(0.5);
    check(
      well.owner === occupant && board.captures.has(well) === (occupant === challenger.team),
      'Only a new owner pulses after a contest',
    );
    if (occupant === Well.CONTESTED) {
      check(
        ring.counts.size === 2 && ring.counts.get(0) === 1 && ring.counts.get(1) === 1 && ring.side.eq(Vector2.UP),
        'Contested counts include living spirits only and clear the lower fight',
      );
      challenger.pos = sim.houses[1].home;
    } else {
      check(ring.counts.size === 0 && ring.side.eq(Vector2.UP), 'The income label stays clear when the fight resolves');
      guard.pos = sim.houses[0].home;
      challenger.pos = well.center;
    }
  }
  guard.pos = well.center.add(Vector2.UP.mulf(3));
  sim.elapsed += Battle.DT;
  board.refresh(0.5);
  check(ring.side.eq(Vector2.LEFT), 'A fight across both edges moves the label beside the ring');
  board.free();
});

test('retreat', () => {
  const sim = new Battle(8, 144);
  const h = sim.houses[0];
  const other = sim.houses[1];
  const u = h.army[0];
  const enemy = other.army[0];
  u.pos = other.home.sub(Vector2.RIGHT.mulf(8));
  enemy.pos = other.home.add(Vector2.RIGHT);
  sim._index(enemy);
  const target = other.home.add(Vector2.RIGHT.mulf(3));
  sim.order([u], target);
  sim._order(u, target, Order.RETREAT);
  for (let i = 0; i < 44; i++) {
    sim._act(u, h);
  }
  check(u.pos.eq(target) && !u.retreating, 'Retreat lasts until arrival');
  check(enemy.hp === 60 && other.shield === House.MAX_SHIELD, 'Bypass both bases and enemies');
  sim._act(u, h);
  check(enemy.hp === 50, 'Guard on arrival');
  u.cooldown = 0;
  u.chaseDelay = 1.5;
  sim._act(u, h);
  check(enemy.hp === 40, 'Chase limit never prevents an in-range strike');
  const barrier = sim.field.barriers[0];
  const offset = Vector2.RIGHT.mulf(barrier.radii.x + 1);
  u.pos = barrier.center.sub(offset);
  sim._order(u, barrier.center.add(offset), Order.RETREAT);
  check(u.waypoints.length > 1, 'Retreat detour');
  for (let i = 0; i < 150; i++) {
    if (u.waypoints.length === 0) {
      break;
    }
    check(u.retreating, 'Keep retreating across waypoints');
    sim._act(u, h);
  }
  check(u.pos.eq(u.destination) && !u.retreating, 'Finish detour');
});

test('auto attack', () => {
  let sim = new Battle(2, 781);
  let h = sim.houses[0];
  const rival = sim.houses[1];
  h.army.length = 1;
  rival.army.length = 1;
  let u = h.army[0];
  let enemy = rival.army[0];
  const well = sim.field.wells[0];
  u.pos = well.center.sub(Vector2.RIGHT.mulf(3.4));
  enemy.pos = well.center.add(Vector2.RIGHT.mulf(3.4));
  sim.tick();
  check(
    well.owner === Well.CONTESTED && u.pos.x > u.previous.x && enemy.pos.x < enemy.previous.x,
    'Idle guards close on each other across a contested ring',
  );
  for (let i = 0; i < 10; i++) {
    sim.tick();
  }
  check(u.hp === 50 && enemy.hp === 50, 'Both guards strike after closing to melee range');
  // Hold the targets still so the attacker must cover the whole distance.
  sim = new Battle(2, 781);
  h = sim.houses[0];
  u = h.army[0];
  u.pos = new Vector2(16.5, 2);
  sim.order([u], u.pos.add(Vector2.LEFT.mulf(12)), Order.ATTACK_MOVE);
  enemy = sim.houses[1].army[0];
  enemy.pos = u.pos.add(Vector2.RIGHT.mulf(8.25));
  enemy.hp = 10;
  const next = sim.houses[1].army[1];
  next.pos = enemy.pos.add(Vector2.RIGHT.mulf(1.25));
  sim._index(enemy);
  sim._index(next);
  for (let i = 0; i < 35; i++) {
    sim._act(u, h);
  }
  check(enemy.hp === 0 && next.hp === 50, 'Attack-move engages at the limit and continues to the next enemy');
});

test('fight', () => {
  const sim = new Battle(8, 144);
  const h = sim.houses[0];
  const enemy = sim.houses[1];
  const ally = sim.houses[2];
  const u = h.army[0];
  u.pos = enemy.home;
  sim.tick();
  check(enemy.shield === 480, 'Units take priority over a base');
  sim._siege(h, enemy, 480);
  check(nearly(h.gold, 0.1) && enemy.hp === 960, 'No shield bounty');
  sim._siege(h, enemy, 240);
  check(nearly(h.gold, 7.6), 'A quarter of the stone earns 7.5 gold');
  for (let i = 0; i < 149; i++) {
    sim._economy(enemy);
  }
  check(enemy.shield === 0, 'Recharge delay');
  for (let i = 0; i < 102; i++) {
    sim._economy(enemy);
  }
  check(enemy.shield === 480 && enemy.hp === 720, 'Only the shield recharges');
  sim._siege(ally, enemy, 2000);
  check(nearly(ally.gold, 22.6), 'The remaining stone earns 22.5 gold with no overkill or final hit bonus');
  check(sim.remaining === 7 && enemy.army[0].hp <= 0, 'Defeated faction eliminated');
});

test('endings', () => {
  let sim = new Battle(8, 1103);
  for (let i = 1; i < 8; i++) {
    sim._siege(sim.houses[0], sim.houses[i], 2000);
  }
  sim.tick();
  check(sim.ended && sim.remaining === 1, 'Last sanctuary wins');
  sim = new Battle(12, 8721);
  sim._siege(sim.houses[1], sim.houses[0], 2000);
  sim.tick();
  check(sim.ended && sim.remaining === 11, 'Player elimination ends the match');
});
