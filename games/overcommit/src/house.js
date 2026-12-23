import { Vector2, clamp, round, same } from './engine.js';

export const Stat = { HEALTH: 0, SPAWN: 1, ATTACK: 2, DAMAGE: 3, REGEN: 4, CRIT: 5 };

export const Build = { MANUAL: 0, TANK: 1, SWARM: 2, BRAWLER: 3, BURST: 4, SUSTAINED: 5, BALANCED: 6, CUSTOM: 7 };

export const Style = { AGGRESSIVE: 0, DEFENSIVE: 1, EXPANSIONIST: 2, OPPORTUNIST: 3 };

const FULL_VALUE_LEVELS = 60;
// Regeneration is measured in HP per second. Other bonuses are fractions.
const PER_LEVEL = [0.013, 0.009, 0.01, 0.01, 0.08, 0.01];
const ARMY_SOFT_CAP = 150;
const HOME_RADIUS = 8;
const LEVELS_PER_PRICE = 5;

export class House {
  static MAX_HP = 960;
  static MAX_SHIELD = 480;
  static BATCH = 5;
  static STATS = ['Health', 'Spawn rate', 'Attack rate', 'Damage', 'Regeneration', 'Crit chance'];
  static PRESETS = new Map([
    [Build.TANK, [Stat.HEALTH, Stat.REGEN, Stat.CRIT]],
    [Build.SWARM, [Stat.HEALTH, Stat.SPAWN, Stat.CRIT]],
    [Build.BRAWLER, [Stat.HEALTH, Stat.DAMAGE]],
    [Build.BURST, [Stat.DAMAGE, Stat.REGEN, Stat.CRIT]],
    [Build.SUSTAINED, [Stat.ATTACK, Stat.DAMAGE, Stat.REGEN]],
    [Build.BALANCED, [Stat.HEALTH, Stat.SPAWN, Stat.ATTACK, Stat.DAMAGE, Stat.REGEN, Stat.CRIT]],
  ]);
  static STYLES = ['Aggressive', 'Defensive', 'Expansionist', 'Opportunist'];
  static WELL_INCOME = [0.5, 0.4, 0.3, 0.2];
  static WELL_LIMIT = House.WELL_INCOME.length;
  static SPIRITS_PER_MINUTE = 12;
  static ARMY_LIMIT = 200;
  static RECHARGE_DELAY = 15;
  static RECHARGE_RATE = 48;
  static BASE_PRICE = 6;
  static STONE_GOLD = 30;

  id = 0;
  home = Vector2.ZERO;
  hp = House.MAX_HP;
  shield = House.MAX_SHIELD;
  sinceHit = 100;
  gold = 0;
  baseSpawnRate = House.SPIRITS_PER_MINUTE;
  wellGuards = new Map();
  spawn = 0;
  // Classic uses a fixed limit. Zero means a landless army.
  land = -1;
  rally = Vector2.ZERO;
  levels = [0, 0, 0, 0, 0, 0];
  build = Build.MANUAL;
  custom = [];
  priorities = [];
  oneOff = -1;
  army = [];
  kills = 0;
  attackers = 0;
  style = Style.AGGRESSIVE;
  think = 0;
  raid = -1;
  nextWave = 0;
  nextPatrol = 0;
  reconsider = 0;
  defending = false;

  constructor(index, origin) {
    this.id = index;
    this.home = origin;
    this.rally = this.home;
  }

  bonus(stat, extra = 0) {
    const rank = this.levels[stat] + extra;
    if (rank <= FULL_VALUE_LEVELS) {
      return PER_LEVEL[stat] * rank;
    }
    // Later levels approach 100 levels' worth of bonuses without capping purchases.
    const excess = rank - FULL_VALUE_LEVELS;
    const remaining = 100 - FULL_VALUE_LEVELS;
    return PER_LEVEL[stat] * (FULL_VALUE_LEVELS + (remaining * excess) / (remaining + excess));
  }

  vitality() {
    return 60 * (1 + this.bonus(Stat.HEALTH));
  }

  armyLimit() {
    return this.land < 0 ? House.ARMY_LIMIT : round(100 * Math.sqrt(this.land));
  }

  spawnMultiplier() {
    if (this.land >= 0) {
      const limit = this.armyLimit();
      return limit ? clamp((limit - this.army.length) / (limit * 0.25), 0, 1) : 0;
    }
    return clamp((House.ARMY_LIMIT - this.army.length) / (House.ARMY_LIMIT - ARMY_SOFT_CAP), 0, 1);
  }

  interval() {
    const speed = this.spawnMultiplier();
    if (speed === 0) {
      return Infinity;
    }
    const scale = this.land > 0 ? Math.sqrt(this.land) : 1;
    return 60 / this.baseSpawnRate / (1 + this.bonus(Stat.SPAWN)) / speed / scale;
  }

  income() {
    let total = 1;
    for (let i = 0, end = Math.min(this.wellGuards.size, House.WELL_LIMIT); i < end; i++) {
      total += House.WELL_INCOME[i];
    }
    return total;
  }

  atHome(point) {
    return point.distanceSquaredTo(this.home) <= HOME_RADIUS * HOME_RADIUS;
  }

  shieldStatus() {
    if (this.shield >= House.MAX_SHIELD) {
      return '';
    }
    if (this.sinceHit < House.RECHARGE_DELAY) {
      return `Recharge in ${Math.ceil(House.RECHARGE_DELAY - this.sinceHit)}s`;
    }
    return `Full in ${Math.ceil((House.MAX_SHIELD - this.shield) / House.RECHARGE_RATE)}s`;
  }

  setBuild(choice, picks = []) {
    if (choice === this.build && (choice !== Build.CUSTOM || same(picks, this.custom))) {
      return;
    }
    if (choice === Build.CUSTOM) {
      if (picks.length === 0) {
        return;
      }
      this.custom = picks.slice();
      this.priorities = this.custom.slice();
    } else {
      this.priorities = [...(House.PRESETS.get(choice) ?? [])];
    }
    this.build = choice;
    this.oneOff = -1;
    this.autoBuy();
  }

  nextStat() {
    if (this.priorities.length === 0) {
      return -1;
    }
    if (this.oneOff >= 0) {
      return this.oneOff;
    }
    if (this.build === Build.CUSTOM) {
      return this.priorities[0];
    }
    let lowest = this.priorities[0];
    for (const stat of this.priorities) {
      if (this.levels[stat] < this.levels[lowest]) {
        lowest = stat;
      }
    }
    return lowest;
  }

  autoBuy() {
    while (this.priorities.length > 0 && this.buy(this.nextStat())) {
      if (this.oneOff >= 0) {
        this.oneOff = -1;
      } else if (this.build === Build.CUSTOM) {
        this.priorities.push(this.priorities.shift());
      }
    }
  }

  totalLevels() {
    let total = 0;
    for (const level of this.levels) {
      total += level;
    }
    return total;
  }

  wholeGold() {
    // Round off simulation error at whole gold boundaries.
    return Math.floor(this.gold + 0.000001);
  }

  price(stat, extra = 0) {
    return House.BASE_PRICE + Math.trunc((this.levels[stat] + extra) / LEVELS_PER_PRICE);
  }

  cost(stat, count) {
    let total = 0;
    for (let i = 0; i < count; i++) {
      total += this.price(stat, i);
    }
    return total;
  }

  affordable(stat, amount) {
    let budget = this.wholeGold();
    for (let i = 0; i < amount; i++) {
      budget -= this.price(stat, i);
      if (budget < 0) {
        return i;
      }
    }
    return amount;
  }

  buy(stat, amount = 1) {
    const count = this.affordable(stat, amount);
    if (this.hp <= 0 || count <= 0) {
      return false;
    }
    const oldHealth = this.vitality();
    this.gold = Math.max(0, this.gold - this.cost(stat, count));
    this.levels[stat] = this.levels[stat] + count;
    if (stat === Stat.HEALTH) {
      const gained = this.vitality() - oldHealth;
      for (const unit of this.army) {
        if (unit.hp > 0) {
          unit.hp += gained;
        }
      }
    }
    return true;
  }
}
