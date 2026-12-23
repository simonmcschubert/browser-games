import { AStar2D, Rect2, TAU, ValueMap, Vector2, Vector2i, clamp } from './engine.js';
import { Battle } from './battle.js';

export const Density = { LOW: 0, MEDIUM: 1, HIGH: 2 };

const MARGIN = new Vector2(1, 1);

export class Region {
  obstacles = [];
  wells = [];
  homes = [];
}

// Only large orders share detours and only within the same order.
export class Formation {
  routes = new Map();

  remember(route) {
    let length = 0;
    const middle = route.slice(0, -1);
    for (let i = 1; i < middle.length; i++) {
      length += middle.at(i - 1).distanceTo(middle[i]);
    }
    this.routes.set(middle, length);
  }
}

export class Well {
  static EMPTY = -1;
  static CONTESTED = -2;

  center = Vector2.ZERO;
  owner = Well.EMPTY;

  constructor(at) {
    this.center = at;
  }

  contains(point) {
    return this.center.distanceSquaredTo(point) <= Field.WELL_RADIUS * Field.WELL_RADIUS;
  }
}

// Rendering, navigation and attack checks share the same boundaries.
export class Barrier {
  center = Vector2.ZERO;
  radii = Vector2.ZERO;
  lake = false;
  bounds = Rect2.ZERO;

  constructor(p, r, water) {
    this.center = p;
    this.radii = r;
    this.lake = water;
    this.bounds = new Rect2(p.sub(r), r.mulf(2));
  }

  crosses(a, b) {
    const start = a.sub(this.center).div(this.radii);
    const d = b.sub(a).div(this.radii);
    const t = clamp(-start.dot(d) / Math.max(d.lengthSquared(), 0.000001), 0, 1);
    return start.add(d.mulf(t)).lengthSquared() < 1;
  }
}

export class Field {
  static SIZE = new Vector2(132, 100);
  static WELL_RADIUS = 3.5;
  static CELL = 6;
  static SIDES = 10;
  static PASS_WIDTH = 8;

  homes = [];
  wells = [];
  barriers = [];
  graph = new AStar2D();
  phase = 0;
  regions = new ValueMap();

  constructor(count, rng, density = Density.MEDIUM, origins = []) {
    this.phase = rng.randfRange(0, TAU);
    if (origins.length === 0) {
      this._generate(count, rng, density);
    } else {
      this.homes = origins;
    }
    this._indexRegions();
    for (const obstacle of this.barriers) {
      for (let i = 0; i < Field.SIDES; i++) {
        // The chords between neighboring waypoints clear the ellipse.
        this._addVertex(
          obstacle.center.add(
            Vector2.fromAngle((TAU * i) / Field.SIDES)
              .mul(obstacle.radii)
              .mulf(1.09),
          ),
        );
      }
    }
  }

  _generate(count, rng, density) {
    // Farthest-candidate sampling, then shuffle so the first seat has no advantage.
    for (let i = 0; i < count; i++) {
      let best = -1;
      let chosen = Vector2.ZERO;
      for (let attempt = 0; attempt < 72; attempt++) {
        const p = new Vector2(rng.randfRange(10, 122), rng.randfRange(10, 90));
        let nearest = Infinity;
        for (const home of this.homes) {
          nearest = Math.min(nearest, home.distanceSquaredTo(p));
        }
        if (nearest > best) {
          best = nearest;
          chosen = p;
        }
      }
      this.homes.push(chosen);
    }
    for (let i = count - 1; i > 0; i--) {
      const j = rng.randiRange(0, i);
      const temp = this.homes[j];
      this.homes[j] = this.homes[i];
      this.homes[i] = temp;
    }
    // Slide a shared ring perpendicular to the route to keep it equidistant.
    const banks = new Map();
    for (const home of this.homes) {
      let nearest = Infinity;
      let neighbor = Vector2.ZERO;
      for (const rival of this.homes) {
        const distance = home.distanceSquaredTo(rival);
        if (!rival.eq(home) && distance < nearest) {
          nearest = distance;
          neighbor = rival;
        }
      }
      const midpoint = home.add(neighbor).divf(2);
      if (!this.wells.some(w => w.center.distanceTo(midpoint) < 10)) {
        const well = new Well(midpoint);
        this.wells.push(well);
        banks.set(well, home.directionTo(neighbor).orthogonal());
      }
    }
    // Aim for 2/3/6 lakes and 1/2/5 passes. Stop adding lakes when out of rings.
    const candidates = this.wells.slice();
    for (let i = 0, end = [2, 3, 6][density]; i < end; i++) {
      while (candidates.length > 0) {
        const well = candidates.splice(rng.randiRange(0, candidates.length - 1), 1)[0];
        if (this._addLake(well, banks.get(well))) {
          break;
        }
      }
      if (i > 0) {
        this._addPass(rng);
      }
    }
  }

  _indexRegions() {
    // A short line of sight can reach at most one cell beyond its start.
    for (let x = 0, last = Math.ceil(Field.SIZE.x / Field.CELL); x < last; x++) {
      for (let y = 0, end = Math.ceil(Field.SIZE.y / Field.CELL); y < end; y++) {
        const region = new Region();
        this.regions.set(new Vector2i(x, y), region);
        const area = new Rect2(new Vector2(x, y).mulf(Field.CELL), Vector2.ONE.mulf(Field.CELL));
        const nearby = area.grow(Field.CELL);
        for (const obstacle of this.barriers) {
          if (nearby.intersects(obstacle.bounds, true)) {
            region.obstacles.push(obstacle);
          }
        }
        for (const well of this.wells) {
          if (area.grow(Field.WELL_RADIUS).hasPoint(well.center)) {
            region.wells.push(well);
          }
        }
        for (let i = 0; i < this.homes.length; i++) {
          if (nearby.hasPoint(this.homes[i])) {
            region.homes.push(i);
          }
        }
      }
    }
  }

  _addLake(well, bank) {
    // Offset the water toward the gold so a direct attack takes the other shore.
    for (const radii of [new Vector2(11, 7), new Vector2(8.5, 5.5), new Vector2(6, 4)]) {
      for (const side of [bank, bank.neg()]) {
        const center = well.center.add(side.mulf(2.8));
        const ring = center.add(side.mulf(radii.mul(side).length() + Field.WELL_RADIUS + 2));
        if (this._fits(center, radii, well) && this._fits(ring, Vector2.ONE.mulf(Field.WELL_RADIUS), well)) {
          this.barriers.push(new Barrier(center, radii, true));
          well.center = ring;
          return true;
        }
      }
    }
    return false;
  }

  _addPass(rng) {
    for (let attempt = 0; attempt < 600; attempt++) {
      let center = Vector2.ZERO;
      let across = Vector2.ZERO;
      if (attempt < 100) {
        // Straddle a route between bases with side-by-side or stacked ridges.
        const a = this.homes[rng.randiRange(0, this.homes.length - 1)];
        const b = this.homes[rng.randiRange(0, this.homes.length - 1)];
        if (a.eq(b)) {
          continue;
        }
        center = a.lerp(b, rng.randfRange(0.2, 0.8));
        across = Math.abs(b.y - a.y) > 0.6 * Math.abs(b.x - a.x) ? Vector2.RIGHT : Vector2.DOWN;
      } else {
        // Once the direct routes are full, shape the open flanks.
        center = new Vector2(rng.randfRange(15, 117), rng.randfRange(10, 90));
        across = attempt % 2 ? Vector2.RIGHT : Vector2.DOWN;
      }
      let left = new Vector2(rng.randfRange(7.5, 11), rng.randfRange(3, 4));
      let right = new Vector2(rng.randfRange(7.5, 11), rng.randfRange(3, 4));
      if (attempt >= 300) {
        left = new Vector2(6.5, 2.8);
        right = left;
      }
      const gap = Vector2.ONE.mulf(Field.PASS_WIDTH).divf(2);
      const start = center.sub(across.mul(left.add(gap)));
      const end = center.add(across.mul(right.add(gap)));
      if (this._fits(start, left) && this._fits(end, right)) {
        this.barriers.push(new Barrier(start, left, false));
        this.barriers.push(new Barrier(end, right, false));
        return;
      }
    }
  }

  _fits(center, radii, moving = null) {
    const margin = radii.add(Vector2.ONE.mulf(5));
    if (!center.eq(center.clamp(margin, Field.SIZE.sub(margin)))) {
      return false;
    }
    for (const p of this.homes) {
      if (
        center
          .sub(p)
          .div(radii.add(Vector2.ONE.mulf(8)))
          .lengthSquared() < 1
      ) {
        return false;
      }
    }
    for (const well of this.wells) {
      if (
        well !== moving &&
        center
          .sub(well.center)
          .div(radii.add(Vector2.ONE.mulf(Field.WELL_RADIUS + 2)))
          .lengthSquared() < 1
      ) {
        return false;
      }
    }
    for (const obstacle of this.barriers) {
      if (
        center
          .sub(obstacle.center)
          .div(radii.add(obstacle.radii).add(Vector2.ONE.mulf(5)))
          .lengthSquared() < 1
      ) {
        return false;
      }
    }
    return true;
  }

  altitude(p) {
    return (
      1.3 * Math.sin(p.x * 0.15 + this.phase) * Math.cos(p.y * 0.13) +
      0.52 * Math.sin(p.y * 0.29 + p.x * 0.18 + this.phase) +
      0.21 * Math.cos(p.x * 0.41 - p.y * 0.28)
    );
  }

  wellAt(p) {
    for (const well of this.regions.get(Vector2i.of(p.divf(Field.CELL))).wells) {
      if (well.contains(p)) {
        return well;
      }
    }
    return null;
  }

  openPoint(p) {
    p = p.clamp(MARGIN, Field.SIZE.sub(MARGIN));
    for (const obstacle of this.regions.get(Vector2i.of(p.divf(Field.CELL))).obstacles) {
      const local = p.sub(obstacle.center).div(obstacle.radii);
      if (local.lengthSquared() < 1) {
        const normal = !local.eq(Vector2.ZERO) ? local.normalized() : Vector2.RIGHT;
        return obstacle.center.add(normal.mul(obstacle.radii).mulf(1.02));
      }
    }
    return p;
  }

  clear(a, b) {
    if (a.distanceSquaredTo(b) <= Field.CELL * Field.CELL) {
      for (const obstacle of this.regions.get(Vector2i.of(a.divf(Field.CELL))).obstacles) {
        if (obstacle.crosses(a, b)) {
          return false;
        }
      }
      return true;
    }
    const bounds = new Rect2(a, b.sub(a)).abs();
    for (const obstacle of this.barriers) {
      if (bounds.intersects(obstacle.bounds, true) && obstacle.crosses(a, b)) {
        return false;
      }
    }
    return true;
  }

  _addVertex(p) {
    const id = this.graph.getPointCount();
    this.graph.addPoint(id, p);
    for (let i = 0; i < id; i++) {
      if (this.clear(p, this.graph.getPointPosition(i))) {
        this.graph.connectPoints(i, id);
      }
    }
    return id;
  }

  // Small groups can afford an independent A* search per spirit.
  formationFor(group) {
    return group.length > 48 ? new Formation() : null;
  }

  path(a, b, formation = null) {
    const goal = this.openPoint(b);
    if (this.clear(a, goal)) {
      return [goal];
    }
    if (formation) {
      // Never follow a distant group's route across the map. Bound extra travel
      // by one attack reach, even compared with an unobstructed straight line.
      let best = a.distanceTo(goal) + Battle.REACH;
      let shared = [];
      for (const route of formation.routes.keys()) {
        const distance = a.distanceTo(route[0]) + formation.routes.get(route) + route.at(-1).distanceTo(goal);
        if (distance < best && this.clear(a, route[0]) && this.clear(route.at(-1), goal)) {
          shared = route;
          best = distance;
        }
      }
      if (shared.length > 0) {
        shared = shared.slice();
        shared.push(goal);
        return shared;
      }
    }
    const start = this._addVertex(a);
    const finish = this._addVertex(goal);
    const points = this.graph.getPointPath(start, finish);
    this.graph.removePoint(finish);
    this.graph.removePoint(start);
    const route = points.slice(1);
    if (formation && route.length > 1) {
      formation.remember(route);
    }
    return route;
  }
}
