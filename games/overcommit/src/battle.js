import { RandomNumberGenerator, Signal, ValueMap, Vector2, Vector2i, sort } from './engine.js';
import { Density, Field, Well } from './field.js';
import { Build, House, Stat, Style } from './house.js';
import { Spirit } from './spirit.js';
import { Territories } from './territories.js';

export const Order = { ATTACK_MOVE: 0, RETREAT: 1 };

export const Dispatch = { ONE: 0, HALF: 1, HOME: 2, ALL_IN: 3, REGROUP: 4 };

export const Difficulty = { VERY_EASY: 0, EASY: 1, NORMAL: 2, HARD: 3, VERY_HARD: 4 };

const FIRST_ORDER = [new Vector2(25, 35), new Vector2(12, 18), new Vector2(4, 6), new Vector2(1, 3), new Vector2(0, 1)];
const SIEGE_REACH = 4.7;
// Even after moving and separating, a spirit shifts less than 0.8 per tick.
// A 2-unit cell and its neighbors cover all contacts within 1.2 units.
const CONTACT = 2;
const STRIDE = Math.trunc(Field.SIZE.x / CONTACT) + 2;
const OFFSETS = [-STRIDE - 1, -STRIDE, -STRIDE + 1, -1, 0, 1, STRIDE - 1, STRIDE, STRIDE + 1];
const MAX_CHASE = 6;
const MAX_SIEGE = 8;

export class Flag {
  ready = [];
  guarded = false;

  count() {
    return this.ready.length + Number(this.guarded);
  }
}

// The command bar and the orders use the same snapshot of available spirits.
export class Forces {
  home = [];
  army = [];
  mobile = [];
  guards = new Map();
  flags = new ValueMap();

  group(kind, source = Vector2.INF) {
    if (kind === Dispatch.ALL_IN) {
      return this.army;
    }
    if (kind === Dispatch.REGROUP) {
      return this.mobile;
    }
    let ready = this.home;
    if (!source.eq(Vector2.INF)) {
      // A flag can vanish in combat between choosing it and sending.
      if (!this.flags.has(source)) {
        return [];
      }
      ready = this.flags.get(source).ready;
    }
    switch (kind) {
      case Dispatch.ONE:
        return ready.slice(0, 1);
      case Dispatch.HALF:
        return ready.slice(0, Math.ceil(ready.length / 2));
      case Dispatch.HOME:
        return ready;
    }
    return [];
  }
}

export class Bin {
  units = [];
  teams = 0;
}

export class Threat {
  count = 0;
  eta = Infinity;
  front = Vector2.ZERO;
  approach = Vector2.ZERO;
}

export class Battle {
  static DT = 0.1;
  static SPEED = 2.5;
  static REACH = 2.45;
  static ATTACK_AFTER = [90, 60, 30, 0, 0];
  static ORDER_INTERVAL = [
    new Vector2(18, 24),
    new Vector2(12, 16),
    new Vector2(6, 8),
    new Vector2(3, 5),
    new Vector2(1.5, 2.5),
  ];
  // In difficulty order. Stagger decisions so the whole map doesn't move at once.
  static BOT_SPIRITS_PER_MINUTE = [4, 7, House.SPIRITS_PER_MINUTE, 15, 18];
  static STYLE_BUILDS = new Map([
    [Style.AGGRESSIVE, [Build.BRAWLER, Build.SUSTAINED]],
    [Style.DEFENSIVE, [Build.TANK]],
    [Style.EXPANSIONIST, [Build.SWARM]],
    [Style.OPPORTUNIST, [Build.BURST, Build.BALANCED]],
  ]);
  // A defender spawning 3.4 from home can spot a siege 4.7 away on the far side.
  static SIGHT = 8.25;
  static SEPARATION = 0.14;
  static STONE_DAMAGE = 0.3;

  incoming = new Map();
  rng = new RandomNumberGenerator();
  field = null;
  territories = null;
  houses = [];
  elapsed = 0;
  remaining = 0;
  autopilot = false;
  botLevel = 0;
  ended = false;
  serial = 0;
  bins = new ValueMap();
  sight = new ValueMap();
  contacts = [];
  activeContacts = [];
  occupied = [];
  struck = new Signal();
  damaged = new Signal();
  fallen = new Signal();
  warning = new Signal();

  constructor(
    count,
    mapSeed,
    demo = false,
    difficulty = Difficulty.NORMAL,
    terrain = Density.MEDIUM,
    areaControl = false,
  ) {
    this.rng.seed = mapSeed;
    const origins = [];
    if (areaControl) {
      this.territories = new Territories(count, this.rng, terrain);
      for (const id of this.territories.starts) {
        origins.push(this.territories.areas[id].center);
      }
    }
    this.field = new Field(count, this.rng, terrain, origins);
    this._buildIndex();
    this.remaining = count;
    this.autopilot = demo;
    this.botLevel = difficulty;
    const opening = FIRST_ORDER[this.botLevel];
    let styles = [];
    for (let i = 0; i < count; i++) {
      const house = new House(i, this.field.homes[i]);
      if (this.territories) {
        house.land = 1;
      }
      if (i !== 0) {
        house.baseSpawnRate = Battle.BOT_SPIRITS_PER_MINUTE[difficulty];
      }
      if (i !== 0 || this.autopilot) {
        if (styles.length === 0) {
          styles = Object.values(Style);
        }
        house.style = styles.splice(this.rng.randiRange(0, styles.length - 1), 1)[0];
        const choices = Battle.STYLE_BUILDS.get(house.style);
        house.setBuild(choices[this.rng.randiRange(0, choices.length - 1)]);
      }
      this.houses.push(house);
      house.think = this.rng.randfRange(opening.x, opening.y);
      for (let j = 0; j < 5; j++) {
        this._spawn(house);
      }
    }
  }

  _spawn(h, area = -1) {
    if (h.army.length >= h.armyLimit()) {
      return;
    }
    this.serial += 1;
    const angle = this.serial * 2.39996;
    let center = h.home;
    if (this.territories) {
      if (area < 0) {
        area = this.territories.starts[h.id];
      }
      center = this.territories.areas[area].center;
    }
    const at = center.add(Vector2.fromAngle(angle).mulf(3.4));
    const unit = new Spirit(this.serial, h.id, at, h.vitality());
    unit.face = at.x < Field.SIZE.x / 2 ? 1 : -1;
    h.army.push(unit);
    if (this.territories) {
      this.territories.areas[area].enter(unit);
      unit.goal = area;
    }
    if (!h.rally.eq(h.home)) {
      this._order(unit, h.rally, Order.ATTACK_MOVE, null, Vector2.fromAngle(angle).mulf(1.3));
    }
  }

  _order(u, goal, mode, formation = null, offset = Vector2.ZERO) {
    u.attackingHome = false;
    if (u.team === 0) {
      u.flag = mode === Order.ATTACK_MOVE && !goal.eq(this.houses[0].home) ? goal : Vector2.INF;
    }
    u.destination = this.field.openPoint(goal.add(offset));
    u.waypoints = this.field.path(u.pos, u.destination, formation);
    u.rejoin = false;
    u.retreating = mode === Order.RETREAT;
    u.chaseDelay = 0;
  }

  order(group, target, mode = Order.ATTACK_MOVE) {
    let i = 0;
    const formation = this.field.formationFor(group);
    for (const u of group) {
      if (u.hp <= 0) {
        continue;
      }
      const distance = (mode === Order.RETREAT ? 2.9 : 0) + 0.7 * Math.sqrt(i);
      this._order(u, target, mode, formation, Vector2.fromAngle(i * 2.39996).mulf(distance));
      u.attackingHome = u.team !== 0 && target.eq(this.houses[0].home);
      i += 1;
    }
  }

  forces() {
    const h = this.houses[0];
    const available = new Forces();
    for (const u of h.army) {
      if (u.hp <= 0) {
        continue;
      }
      available.army.push(u);
      // Keep one guard even at contested rings and rings beyond the income limit.
      const well = this.field.wellAt(u.pos);
      if (well && !available.guards.has(well)) {
        available.guards.set(well, u);
      } else {
        available.mobile.push(u);
      }
      // A second order from home must not redirect spirits still on their way out.
      if (u.flag.eq(Vector2.INF)) {
        if (!well && h.atHome(u.pos)) {
          available.home.push(u);
        }
        continue;
      }
      if (!available.flags.has(u.flag)) {
        available.flags.set(u.flag, new Flag());
      }
      const flag = available.flags.get(u.flag);
      // Protect a resident guard, without detaching troops marching past.
      if (well && well.contains(u.flag) && !flag.guarded) {
        flag.guarded = true;
      } else {
        flag.ready.push(u);
      }
    }
    return available;
  }

  dispatch(kind, at, source = Vector2.INF) {
    const available = this.forces();
    if (kind === Dispatch.REGROUP) {
      // A spirit crossing a ring might still have an order to leave it.
      for (const well of available.guards.keys()) {
        const guard = available.guards.get(well);
        if (!well.contains(guard.destination)) {
          this._order(guard, well.center, Order.ATTACK_MOVE);
        } else {
          guard.flag = well.center;
        }
      }
    }
    const group = available.group(kind, source);
    this.order(group, at);
    return group.length;
  }

  _updateIncoming() {
    this.incoming.clear();
    for (const h of this.houses) {
      if (h.id === 0 || h.hp <= 0) {
        continue;
      }
      let wave = null;
      for (const u of h.army) {
        if (!u.attackingHome) {
          continue;
        }
        if (!wave) {
          wave = new Threat();
          this.incoming.set(h.id, wave);
        }
        wave.count += 1;
        // Follow the planned detours. The last point is the formation offset.
        let distance = 0;
        let from = u.pos;
        if (!u.rejoin) {
          for (let i = 0, end = u.waypoints.length - 1; i < end; i++) {
            distance += from.distanceTo(u.waypoints[i]);
            from = u.waypoints[i];
          }
        }
        distance += from.distanceTo(this.houses[0].home);
        const eta = Math.max(0, distance - SIEGE_REACH) / Battle.SPEED;
        if (eta < wave.eta) {
          wave.eta = eta;
          wave.front = u.pos;
          wave.approach = !u.rejoin && u.waypoints.length > 1 ? u.waypoints[0] : this.houses[0].home;
        }
      }
    }
  }

  recallAll(h) {
    // Leave future reinforcements at home as well.
    h.rally = h.home;
    this.order(h.army, h.home, Order.RETREAT);
  }

  _updateWells() {
    const guards = new Map();
    for (const h of this.houses) {
      if (h.hp <= 0) {
        continue;
      }
      for (const u of h.army) {
        const well = this.field.wellAt(u.pos);
        if (!well || u.hp <= 0) {
          continue;
        }
        if (!guards.has(well)) {
          guards.set(well, u);
        } else if (guards.get(well) && guards.get(well).team !== h.id) {
          guards.set(well, null);
        }
      }
    }
    for (const well of this.field.wells) {
      const previous = well.owner;
      const guard = guards.get(well);
      well.owner = guard ? guard.team : guards.has(well) ? Well.CONTESTED : Well.EMPTY;
      // Keep held rings in capture order so the oldest ones pay first.
      if (previous >= 0 && previous !== well.owner) {
        this.houses[previous].wellGuards.delete(well);
      }
      if (well.owner >= 0) {
        this.houses[well.owner].wellGuards.set(well, guard);
      }
    }
  }

  _economy(h) {
    h.gold += h.income() * Battle.DT;
    h.autoBuy();
    h.sinceHit += Battle.DT;
    if (h.sinceHit >= House.RECHARGE_DELAY) {
      h.shield = Math.min(House.MAX_SHIELD, h.shield + House.RECHARGE_RATE * Battle.DT);
    }
    h.spawn += Battle.DT / h.interval();
    if (h.spawn >= 1) {
      h.spawn -= 1;
      this._spawn(h);
    }
  }

  _siege(h, defender, damage) {
    if (defender.id === 0 && defender.sinceHit > 5) {
      this.warning.emit();
    }
    defender.sinceHit = 0;
    const absorbed = Math.min(damage, defender.shield);
    defender.shield -= absorbed;
    const actual = Math.min(damage - absorbed, defender.hp);
    h.gold += (actual * House.STONE_GOLD) / House.MAX_HP;
    defender.hp -= actual;
    if (defender.hp <= 0) {
      this.remaining -= 1;
      for (const u of defender.army) {
        u.hp = 0;
      }
      this.fallen.emit(defender.id);
    }
  }

  _advance(u, step) {
    if (u.rejoin) {
      u.waypoints = this.field.path(u.pos, u.destination);
      u.rejoin = false;
    }
    if (u.waypoints.length > 0) {
      const next = u.waypoints[0];
      if (Math.abs(next.x - u.pos.x) > 0.05) {
        u.face = Math.sign(next.x - u.pos.x);
      }
      u.pos = u.pos.moveToward(next, step);
      if (u.pos.eq(next)) {
        u.waypoints.splice(0, 1);
      }
    }
    if (u.waypoints.length === 0) {
      u.retreating = false;
    }
  }

  _buildIndex() {
    for (let i = 0, end = STRIDE * (Math.trunc(Field.SIZE.y / CONTACT) + 2); i < end; i++) {
      this.contacts.push([]);
    }
    for (const cell of this.field.regions.keys()) {
      this.bins.set(cell, new Bin());
    }
    // Bins reflect the start of the tick. A target may already have moved.
    const radius = Math.ceil((Battle.SIGHT + Battle.SPEED * Battle.DT + Battle.SEPARATION) / Field.CELL);
    for (const cell of this.bins.keys()) {
      const neighbors = [];
      for (let x = cell.x - radius, last = cell.x + radius + 1; x < last; x++) {
        for (let y = cell.y - radius, end = cell.y + radius + 1; y < end; y++) {
          const bin = this.bins.get(new Vector2i(x, y));
          if (bin) {
            neighbors.push(bin);
          }
        }
      }
      this.sight.set(cell, neighbors);
    }
  }

  _contactIndex(p) {
    return (Math.trunc(p.y / CONTACT) + 1) * STRIDE + Math.trunc(p.x / CONTACT) + 1;
  }

  _index(u) {
    const cell = Vector2i.of(u.pos.divf(Field.CELL));
    const bin = this.bins.get(cell);
    if (bin.units.length === 0) {
      this.occupied.push(cell);
    }
    bin.teams |= 1 << u.team;
    bin.units.push(u);
  }

  _contacts() {
    for (const group of this.activeContacts) {
      group.length = 0;
    }
    this.activeContacts.length = 0;
    // Visit bins in the same x/y order as target selection.
    sort(this.occupied);
    for (const cell of this.occupied) {
      for (const u of this.bins.get(cell).units) {
        const index = this._contactIndex(u.pos);
        for (const offset of OFFSETS) {
          const group = this.contacts[index + offset];
          if (group.length === 0) {
            this.activeContacts.push(group);
          }
          group.push(u);
        }
      }
    }
  }

  _act(u, h) {
    u.previous = u.pos;
    if (u.cooldown > 0) {
      u.cooldown -= Battle.DT;
    }
    u.chaseDelay -= Battle.DT;
    const step = Battle.SPEED * Battle.DT;
    if (u.retreating) {
      this._advance(u, step);
      return;
    }
    let closest = null;
    let best = Infinity;
    let avoid = Vector2.ZERO;
    const cell = Vector2i.of(u.pos.divf(Field.CELL));
    const index = this._contactIndex(u.pos);
    for (const other of this.contacts[index]) {
      const d = u.pos.distanceSquaredTo(other.pos);
      if (d < 1.44 && other !== u && other.hp > 0) {
        avoid = avoid.add(
          u.pos
            .sub(other.pos)
            .normalized()
            .mulf(1.2 - Math.sqrt(d)),
        );
        if (d < best && other.team !== u.team && this.field.clear(u.pos, other.pos)) {
          closest = other;
          best = d;
        }
      }
    }
    if (!closest) {
      for (const bin of this.sight.get(cell)) {
        if ((bin.teams & ~(1 << h.id)) === 0) {
          continue;
        }
        for (const other of bin.units) {
          const d = u.pos.distanceSquaredTo(other.pos);
          if (d > Battle.SIGHT * Battle.SIGHT || d >= best) {
            continue;
          }
          if (other.team !== u.team && other.hp > 0 && this.field.clear(u.pos, other.pos)) {
            closest = other;
            best = d;
          }
        }
      }
    }
    let objective = null;
    if (!closest) {
      for (const id of this.field.regions.get(cell).homes) {
        const rival = this.houses[id];
        if (rival !== h && rival.hp > 0 && u.pos.distanceSquaredTo(rival.home) < SIEGE_REACH * SIEGE_REACH) {
          objective = rival;
          break;
        }
      }
    }
    if (closest && best > Battle.REACH * Battle.REACH) {
      // A retreating scout cannot pull a group across the map indefinitely.
      // Only pause pursuit. An enemy in striking range always takes priority.
      if (u.rejoin && u.pos.distanceTo(u.pursuitOrigin) >= MAX_CHASE) {
        u.chaseDelay = 1.65;
      }
      if (u.chaseDelay > 0) {
        this._advance(u, step);
        return;
      }
      if (!u.rejoin) {
        u.pursuitOrigin = u.pos;
      }
      u.pos = u.pos.moveToward(closest.pos, step);
      u.rejoin = true;
      u.face = closest.pos.x >= u.pos.x ? 1 : -1;
    } else if (closest || objective) {
      const to = closest ? closest.pos : objective.home;
      u.face = to.x >= u.pos.x ? 1 : -1;
      let canHit = true;
      if (objective) {
        objective.attackers += 1;
        canHit = objective.attackers <= MAX_SIEGE;
      }
      if (u.cooldown <= 0.00001 && canHit) {
        this._hit(u, h, closest, objective);
      }
    } else {
      this._advance(u, step);
    }
    if (avoid.lengthSquared() > 0.001) {
      const proposed = u.pos.add(avoid.limitLength(1).mulf(Battle.SEPARATION));
      if (proposed.eq(this.field.openPoint(proposed)) && this.field.clear(u.pos, proposed)) {
        if (u.waypoints.length === 0 || u.rejoin || this.field.clear(proposed, u.waypoints[0])) {
          u.pos = proposed;
        }
      }
    }
  }

  _hit(u, h, closest, objective = null) {
    const to = closest ? closest.pos : objective.home;
    const critical = this.rng.randf() < h.bonus(Stat.CRIT);
    const damage = 10 * (1 + h.bonus(Stat.DAMAGE)) * (critical ? 2 : 1);
    u.cooldown += 1 / (1 + h.bonus(Stat.ATTACK));
    u.cooldown = Math.max(u.cooldown, 0.1);
    u.struckAt = this.elapsed;
    this.struck.emit(u.pos, to, h.id, critical);
    if (closest) {
      // A successful chase shouldn't make us back away from the next enemy.
      u.pursuitOrigin = u.pos;
      closest.hp -= damage;
      // Fractional damage can leave rounding dust on a lethal hit.
      if (closest.hp <= 0.000001) {
        closest.hp = 0;
        h.kills += 1;
      }
      this.damaged.emit(closest);
    } else {
      this._siege(h, objective, damage * Battle.STONE_DAMAGE);
    }
  }

  _readyToPlan(h) {
    if (h.id === 0 && !this.autopilot) {
      return false;
    }
    h.think -= Battle.DT;
    if (h.think > 0) {
      return false;
    }
    const delay = Battle.ORDER_INTERVAL[this.botLevel];
    h.think = this.rng.randfRange(delay.x, delay.y);
    return true;
  }

  tick() {
    if (this.ended) {
      return;
    }
    this.elapsed += Battle.DT;
    this._updateWells();
    for (const cell of this.occupied) {
      const bin = this.bins.get(cell);
      bin.units.length = 0;
      bin.teams = 0;
    }
    this.occupied.length = 0;
    for (const h of this.houses) {
      if (h.hp <= 0) {
        continue;
      }
      this._economy(h);
      h.attackers = 0;
      if (this._readyToPlan(h)) {
        this._bot(h);
      }
      const healing = h.bonus(Stat.REGEN) * Battle.DT;
      const maxHp = h.vitality();
      for (const u of h.army) {
        if (healing > 0 && u.hp > 0) {
          u.hp = Math.min(maxHp, u.hp + healing);
        }
        this._index(u);
      }
    }
    this._contacts();
    // Rotate initiative so seat zero does not consistently land the first hit.
    const first = this.rng.randiRange(0, this.houses.length - 1);
    for (let i = 0; i < this.houses.length; i++) {
      const h = this.houses[(i + first) % this.houses.length];
      for (const u of h.army) {
        if (u.hp > 0) {
          this._act(u, h);
          u.travel += u.previous.distanceTo(u.pos);
        }
      }
    }
    for (const h of this.houses) {
      for (let i = h.army.length - 1, end = -1; i > end; i--) {
        if (h.army[i].hp <= 0) {
          h.army.splice(i, 1);
        }
      }
    }
    this.ended = this.remaining === 1 || (!this.autopilot && this.houses[0].hp <= 0);
    if (!this.autopilot) {
      this._updateIncoming();
    }
  }

  _patrol(h) {
    const held = h.wellGuards.size;
    if (this.elapsed < h.nextPatrol || held >= House.WELL_LIMIT || h.army.length < 5 + 4 * held) {
      return false;
    }
    let target = null;
    for (const well of this.field.wells) {
      if (well.owner === h.id) {
        continue;
      }
      if (!target || well.center.distanceSquaredTo(h.home) < target.center.distanceSquaredTo(h.home)) {
        target = well;
      }
    }
    if (!target) {
      return false;
    }
    const group = [];
    for (const u of h.army) {
      if (u.waypoints.length === 0 && h.atHome(u.pos)) {
        group.push(u);
        if (group.length === (h.style === Style.EXPANSIONIST ? 3 : 2)) {
          this.order(group, target.center, Order.ATTACK_MOVE);
          h.nextPatrol = this.elapsed + (h.style === Style.EXPANSIONIST ? 28 : 40);
          return true;
        }
      }
    }
    return false;
  }

  _bot(h) {
    const style = h.style;
    let pressure = 0;
    for (const rival of this.houses) {
      if (rival !== h && rival.hp > 0) {
        for (const u of rival.army) {
          if (u.pos.distanceSquaredTo(h.home) < 13 * 13) {
            pressure += 1;
          }
        }
      }
    }
    if (pressure >= 3 && !h.defending) {
      h.defending = true;
      h.raid = -1;
      const formation = this.field.formationFor(h.army);
      for (const u of h.army) {
        if (u.pos.distanceSquaredTo(h.home) > 10 * 10) {
          this._order(u, h.home.add(Vector2.fromAngle(u.serial).mulf(3)), Order.RETREAT, formation);
        }
      }
    }
    if (h.defending) {
      // A lone guard at a nearby well should not keep the army home.
      if (pressure === 0 || (pressure < 3 && h.sinceHit >= 5)) {
        h.defending = false;
      }
      return;
    }
    // Easier rivals spend their whole turn on a patrol or a raid.
    const patrolled = this._patrol(h);
    if (this.elapsed < Battle.ATTACK_AFTER[this.botLevel] || (this.botLevel <= Difficulty.EASY && patrolled)) {
      return;
    }
    if (h.raid !== -1 && this.houses[h.raid].hp <= 0) {
      h.raid = -1;
    }
    const needed = this.elapsed > 330 ? 7 : [9, 13, 13, 11][style];
    if (h.army.length < needed || this.elapsed < h.nextWave) {
      return;
    }
    if (h.raid < 0 || this.elapsed >= h.reconsider) {
      h.raid = this._raidTarget(h);
      if (h.raid < 0) {
        return;
      }
      h.reconsider = this.elapsed + (style === Style.OPPORTUNIST ? 12 : 45);
    }
    const group = [];
    let reserve = this.elapsed < 330 ? [1, 4, 3, 2][style] : 1;
    const sentries = [...h.wellGuards.values()].slice(0, House.WELL_LIMIT);
    for (const u of h.army) {
      if (sentries.includes(u)) {
        continue;
      }
      if (reserve > 0 && h.atHome(u.pos)) {
        reserve -= 1;
      } else if (u.waypoints.length === 0 && u.pos.distanceTo(this.houses[h.raid].home) > 6) {
        group.push(u);
      }
    }
    // Late reinforcements can cancel each other out indefinitely in small waves.
    const wave = this.elapsed > 420 ? 10 + 2 * style : 3;
    if (group.length >= wave) {
      this.order(group, this.houses[h.raid].home, Order.ATTACK_MOVE);
      h.nextWave = this.elapsed + 10;
    }
  }

  // Only score rival armies when a wave needs a new destination.
  _raidTarget(h) {
    let target = -1;
    let best = Infinity;
    for (const rival of this.houses) {
      if (rival === h || rival.hp <= 0) {
        continue;
      }
      let score = h.home.distanceTo(rival.home);
      if (this.botLevel >= Difficulty.NORMAL) {
        let guards = 0;
        for (const u of rival.army) {
          if (u.pos.distanceSquaredTo(rival.home) < 10 * 10) {
            guards += 1;
          }
        }
        const exposure = guards * 0.65 + rival.hp * 0.013 + rival.shield * 0.014;
        score += exposure * (h.style === Style.OPPORTUNIST ? 3 : 1);
      }
      // Notice competing raids on the open map rather than sending
      // reinforcements into the same contested siege forever.
      if (this.botLevel >= Difficulty.HARD && this.elapsed > 180) {
        for (const crowd of this.houses) {
          if (crowd !== h && crowd !== rival && crowd.hp > 0) {
            for (const spirit of crowd.army) {
              if (spirit.pos.distanceSquaredTo(rival.home) < 225) {
                score += 4;
              }
            }
          }
        }
      }
      if (score < best) {
        best = score;
        target = rival.id;
      }
    }
    return target;
  }
}
