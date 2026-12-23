import { Vector2, clamp, remove, sort } from './engine.js';
import { Battle, Difficulty } from './battle.js';
import { Density } from './field.js';
import { Stat, Style } from './house.js';
import { Territories } from './territories.js';

const ORDER_LIMIT = [1, 2, 3, 5, 8];

export class Conquest extends Battle {
  selected = [];

  constructor(count, mapSeed, demo = false, difficulty = Difficulty.NORMAL, terrain = Density.MEDIUM) {
    super(count, mapSeed, demo, difficulty, terrain, true);
  }

  _leave(u) {
    const a = this.territories.areas[u.area];
    remove(a.troops.get(u.team), u);
    if (a.troops.get(u.team).length === 0) {
      a.troops.delete(u.team);
      if (u.team === a.claimant) {
        a.clearClaim();
      }
    }
  }

  toggleSource(id) {
    if (this.selected.includes(id)) {
      remove(this.selected, id);
    } else if (this.territories.areas[id].owner === 0 || this.territories.areas[id].stationed(0)) {
      this.selected.push(id);
    }
  }

  readyCount() {
    let count = 0;
    for (const id of this.selected) {
      count += this.territories.areas[id].stationed(0);
    }
    return count;
  }

  send(target, everyone) {
    let sent = 0;
    for (const a of this.territories.areas) {
      if ((everyone || this.selected.includes(a.id)) && a.troops.has(0)) {
        sent += this._dispatchArea(a, 0, target, everyone);
      }
    }
    if (sent > 0) {
      this.selected.length = 0;
    }
    return sent;
  }

  _dispatchArea(a, team, target, everyone = false) {
    const route = this.territories.route(a.id, target, team);
    let sent = 0;
    for (const u of a.troops.get(team)) {
      if (everyone || u.goal === a.id) {
        u.goal = target;
        u.route = route;
        sent += 1;
      }
    }
    return sent;
  }

  _recruit(a) {
    if (a.owner < 0) {
      return;
    }
    const h = this.houses[a.owner];
    if (h.army.length >= h.armyLimit()) {
      return;
    }
    a.spawn += Battle.DT / (h.interval() * h.land);
    if (a.spawn >= 1 - 0.000001) {
      a.spawn = Math.max(0, a.spawn - 1);
      this._spawn(h, a.id);
    }
  }

  _capture(a) {
    if (a.troops.size !== 1) {
      return;
    }
    const team = [...a.troops.keys()][0];
    if (team === a.owner) {
      return;
    }
    a.claimant = team;
    a.progress += Battle.DT;
    if (a.progress < Territories.CAPTURE_TIME - 0.000001) {
      return;
    }
    if (a.owner >= 0) {
      this.houses[a.owner].land -= 1;
      remove(this.selected, a.id);
    }
    a.owner = team;
    this.houses[team].land += 1;
    a.spawn = 0;
    a.clearClaim();
  }

  _move(u, target) {
    if (Math.abs(target.x - u.pos.x) > 0.01) {
      u.face = Math.sign(target.x - u.pos.x);
    }
    u.pos = u.pos.moveToward(target, Battle.SPEED * Battle.DT);
  }

  _fight(u, h, a) {
    let closest = null;
    let best = Infinity;
    for (const team of a.troops.keys()) {
      if (team === h.id) {
        continue;
      }
      for (const enemy of a.troops.get(team)) {
        const d = enemy.pos.distanceSquaredTo(u.pos);
        if (enemy.hp > 0 && d < best) {
          best = d;
          closest = enemy;
        }
      }
    }
    if (!closest) {
      return;
    }
    if (best > Battle.REACH * Battle.REACH) {
      this._move(u, closest.pos);
    } else {
      u.face = closest.pos.x >= u.pos.x ? 1 : -1;
      if (u.cooldown <= 0.00001) {
        this._hit(u, h, closest);
      }
    }
  }

  _march(u, h) {
    u.previous = u.pos;
    if (u.cooldown > 0) {
      u.cooldown -= Battle.DT;
    }
    const a = this.territories.areas[u.area];
    if (a.troops.size > 1) {
      this._fight(u, h, a);
    } else if (a.owner !== h.id || u.route.length === 0) {
      // A stable formation keeps new arrivals from stacking at the center.
      const radius = 0.65 + 3 * ((u.serial * 0.75487766) % 1);
      this._move(u, a.center.add(Vector2.fromAngle(u.serial * 2.39996).mulf(radius)));
    } else {
      const next = this.territories.areas[u.route[0]];
      const edge = a.neighbors.get(next.id);
      const gate = edge.start.lerp(edge.end, 0.25 + 0.5 * ((u.serial * 0.618034) % 1));
      this._move(u, gate);
      if (u.pos.eq(gate)) {
        // Update occupancy immediately. A crossing pins even enemies
        // whose departure would otherwise occur later in this tick.
        this._leave(u);
        u.pos = gate.moveToward(next.center, 0.001);
        next.enter(u);
        u.route = u.route.slice(1);
      }
    }
  }

  tick() {
    if (this.ended) {
      return;
    }
    this.elapsed += Battle.DT;
    for (const cell of this.occupied) {
      this.bins.get(cell).units.length = 0;
    }
    this.occupied.length = 0;
    for (const h of this.houses) {
      if (h.hp > 0) {
        h.gold += Battle.DT;
        h.autoBuy();
      }
    }
    for (const a of this.territories.areas) {
      this._recruit(a);
    }
    const first = this.rng.randiRange(0, this.houses.length - 1);
    for (let i = 0; i < this.houses.length; i++) {
      const h = this.houses[(i + first) % this.houses.length];
      if (h.hp <= 0) {
        continue;
      }
      if (this._readyToPlan(h)) {
        this._plan(h);
      }
      const heal = h.bonus(Stat.REGEN) * Battle.DT;
      const health = h.vitality();
      for (const u of h.army) {
        if (u.hp > 0) {
          u.hp = Math.min(health, u.hp + heal);
          this._march(u, h);
          u.travel += u.previous.distanceTo(u.pos);
        }
      }
    }
    for (const h of this.houses) {
      for (let i = h.army.length - 1, end = -1; i > end; i--) {
        const u = h.army[i];
        if (u.hp <= 0) {
          this._leave(u);
          h.army.splice(i, 1);
        } else {
          this._index(u);
        }
      }
    }
    for (const a of this.territories.areas) {
      this._capture(a);
    }
    for (const h of this.houses) {
      if (h.hp > 0 && h.land === 0 && h.army.length === 0) {
        h.hp = 0;
        this.remaining -= 1;
        this.fallen.emit(h.id);
      }
    }
    this.ended = this.remaining === 1 || (!this.autopilot && this.houses[0].hp <= 0);
    if (this.remaining === 1) {
      for (const h of this.houses) {
        if (h.hp > 0) {
          for (const a of this.territories.areas) {
            a.owner = h.id;
          }
          h.land = this.territories.areas.length;
        }
      }
    }
  }

  // Fronts compete for reinforcements. Prefer free expansion early, then
  // concentrate a wave on an exposed neighbor instead of feeding it singles.
  _plan(h) {
    const sources = [];
    const objectives = [];
    for (const a of this.territories.areas) {
      if (a.owner === h.id) {
        if (a.stationed(h.id) > 0) {
          sources.push(a);
        }
        if (a.troops.size > Number(a.troops.has(h.id))) {
          objectives.push(a);
        }
        for (const id of a.neighbors.keys()) {
          const b = this.territories.areas[id];
          if (b.owner !== h.id && !objectives.includes(b)) {
            objectives.push(b);
          }
        }
      }
    }
    if (sources.length === 0 || objectives.length === 0) {
      return;
    }
    // If the last rival has massed its army, build a wave instead of
    // sending scattered recruits into the same fight one at a time.
    if (this.botLevel >= Difficulty.HARD && this.remaining === 2 && h.land * 4 >= this.territories.areas.length * 3) {
      for (const rival of this.houses) {
        if (rival !== h && h.army.length < Math.min(2 * rival.army.length, Math.trunc((h.armyLimit() * 3) / 4))) {
          return;
        }
      }
    }
    // Easier rivals start on a random front. Stronger ones move their largest
    // groups first so fresh recruits don't use up all the orders.
    const opening = this.elapsed < Battle.ATTACK_AFTER[this.botLevel];
    let first = 0;
    if (this.botLevel <= Difficulty.EASY) {
      first = this.rng.randiRange(0, sources.length - 1);
    } else {
      sort(sources, (a, b) => a.stationed(h.id) > b.stationed(h.id));
    }
    let orders = ORDER_LIMIT[this.botLevel];
    for (let i = 0; i < sources.length; i++) {
      const src = sources[(first + i) % sources.length];
      if (src.troops.size > 1) {
        continue;
      }
      let best = Infinity;
      let target = null;
      const strength = src.stationed(h.id);
      for (const a of objectives) {
        if (a === src) {
          continue;
        }
        // One crossing only during the opening. A shortcut to distant neutral
        // land could otherwise take the army through a rival's territory.
        if (opening && (a.owner >= 0 || a.troops.size > 0 || !src.neighbors.has(a.id))) {
          continue;
        }
        let score = a.distance[src.id] + this.rng.randf() * 0.8;
        if (a.owner === h.id) {
          score -= h.style === Style.DEFENSIVE ? 2 : 0.6;
        } else if (a.owner < 0) {
          score -= h.style === Style.EXPANSIONIST ? 3 : 1.5;
        } else {
          if (this.botLevel >= Difficulty.HARD) {
            score += Math.min(2, this.houses[a.owner].land * 0.3);
          }
          if (h.style === Style.AGGRESSIVE) {
            score -= 0.8;
          }
        }
        if (this.botLevel >= Difficulty.NORMAL) {
          let enemies = 0;
          for (const team of a.troops.keys()) {
            if (team !== h.id) {
              enemies += a.count(team);
            }
          }
          score += clamp((enemies - strength) * 0.25, 0, h.style === Style.OPPORTUNIST ? 2 : 1);
        }
        if (score < best) {
          best = score;
          target = a;
        }
      }
      if (!target || (strength < 3 && target.owner >= 0 && this.elapsed < h.nextWave)) {
        continue;
      }
      this._dispatchArea(src, h.id, target.id);
      orders -= 1;
      if (orders === 0) {
        break;
      }
    }
    if (this.elapsed >= h.nextWave) {
      h.nextWave = this.elapsed + 13;
    }
  }
}
