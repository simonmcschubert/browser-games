import { Vector2, round, sort } from './engine.js';
import { Field } from './field.js';

export const BorderKind = { OPEN: 0, LAKE: 1, RIDGE: 2 };

const NEUTRAL = -1;

export class Border {
  a = 0;
  b = 0;
  start = Vector2.ZERO;
  end = Vector2.ZERO;
  kind = BorderKind.OPEN;

  center() {
    return this.start.add(this.end).divf(2);
  }
}

export class Area {
  id = 0;
  center = Vector2.ZERO;
  polygon = [];
  // Only passable borders are neighbors. Use IDs to avoid reference cycles.
  neighbors = new Map();
  distance = [];
  owner = NEUTRAL;
  claimant = NEUTRAL;
  progress = 0;
  spawn = 0;
  troops = new Map();

  enter(u) {
    u.area = this.id;
    if (!this.troops.has(u.team)) {
      this.troops.set(u.team, []);
    }
    this.troops.get(u.team).push(u);
  }

  count(team) {
    return this.troops.has(team) ? this.troops.get(team).length : 0;
  }

  stationed(team) {
    let total = 0;
    if (this.troops.has(team)) {
      for (const u of this.troops.get(team)) {
        if (u.goal === this.id) {
          total += 1;
        }
      }
    }
    return total;
  }

  // Only expose the next crossing of troops actually free to march.
  headings() {
    const next = [];
    if (this.troops.size === 1 && this.troops.has(this.owner)) {
      for (const u of this.troops.get(this.owner)) {
        if (u.route.length > 0 && !next.includes(u.route[0])) {
          next.push(u.route[0]);
        }
      }
    }
    return next;
  }

  clearClaim() {
    this.progress = 0;
    this.claimant = NEUTRAL;
  }
}

// Shortest routes always decrease the remaining hop count. Score ties
// along the actual crossings, without assuming a stop at friendly centers.
export class Route {
  steps = [];
  foreign = 0;
  length = Infinity;
}

export class Territories {
  static CAPTURE_TIME = 3;

  areas = [];
  borders = [];
  starts = [];

  constructor(players, rng, terrain) {
    const count = Math.max(12, 4 * players);
    // Jitter a roughly square lattice, then relax once to avoid tiny slivers.
    const rows = round(Math.sqrt(count / Field.SIZE.aspect()));
    for (let y = 0; y < rows; y++) {
      const columns = Math.trunc(count / rows) + Number(y < count % rows);
      for (let x = 0; x < columns; x++) {
        const a = new Area();
        a.id = this.areas.length;
        a.center = Field.SIZE.mul(
          new Vector2((x + rng.randfRange(0.21, 0.79)) / columns, (y + rng.randfRange(0.21, 0.79)) / rows),
        );
        this.areas.push(a);
      }
    }
    for (const a of this.areas) {
      a.polygon = this._cell(a);
    }
    for (const a of this.areas) {
      let mean = Vector2.ZERO;
      for (const p of a.polygon) {
        mean = mean.add(p);
      }
      a.center = a.center.lerp(mean.divf(a.polygon.length), 0.52);
    }
    for (const a of this.areas) {
      a.polygon = this._cell(a);
      for (let i = 0; i < a.polygon.length; i++) {
        const p = a.polygon.at(i - 1);
        const q = a.polygon[i];
        if (p.distanceSquaredTo(q) < 0.0001) {
          continue;
        }
        const mid = p.add(q).divf(2);
        if (mid.x <= 0 || mid.y <= 0 || mid.x >= Field.SIZE.x || mid.y >= Field.SIZE.y) {
          continue;
        }
        const other = this.nearest(mid, a.id);
        if (other <= a.id) {
          continue;
        }
        const edge = new Border();
        edge.a = a.id;
        edge.b = other;
        edge.start = p;
        edge.end = q;
        this.borders.push(edge);
      }
    }
    this._connect(rng, terrain);
    // Spread starting areas by actual travel hops, breaking ties by distance.
    this.starts.push(rng.randiRange(0, count - 1));
    while (this.starts.length < players) {
      let best = -1;
      let choice = -1;
      for (const a of this.areas) {
        let score = Infinity;
        for (const i of this.starts) {
          score = Math.min(score, a.distance[i] * 200 + a.center.distanceTo(this.areas[i].center));
        }
        if (score > best) {
          best = score;
          choice = a.id;
        }
      }
      this.starts.push(choice);
    }
    for (let i = players - 1; i > 0; i--) {
      const j = rng.randiRange(0, i);
      const temp = this.starts[i];
      this.starts[i] = this.starts[j];
      this.starts[j] = temp;
    }
    for (let i = 0; i < players; i++) {
      this.areas[this.starts[i]].owner = i;
    }
  }

  nearest(p, except = -1) {
    let best = Infinity;
    let result = -1;
    for (const a of this.areas) {
      const d = a.center.distanceSquaredTo(p);
      if (a.id !== except && d < best) {
        best = d;
        result = a.id;
      }
    }
    return result;
  }

  // Clip the rectangle to the points closer to this site than to every other
  // site. Convex cells let spirits walk directly to a crossing or another spirit.
  _cell(a) {
    let poly = [Vector2.ZERO, new Vector2(Field.SIZE.x, 0), Field.SIZE, new Vector2(0, Field.SIZE.y)];
    for (const b of this.areas) {
      if (b === a) {
        continue;
      }
      const normal = b.center.sub(a.center);
      const mid = a.center.add(b.center).divf(2);
      const clipped = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly.at(i - 1);
        const q = poly[i];
        const f = normal.dot(p.sub(mid));
        const g = normal.dot(q.sub(mid));
        if (f > 0 !== g > 0) {
          clipped.push(p.lerp(q, f / (f - g)));
        }
        if (g <= 0) {
          clipped.push(q);
        }
      }
      poly = clipped;
    }
    return poly;
  }

  _connect(rng, terrain) {
    // Keep a spanning tree of wide crossings before closing any borders.
    sort(this.borders, (x, y) => x.start.distanceTo(x.end) > y.start.distanceTo(y.end));
    const component = this.areas.map(a => a.id);
    let blocked = 0;
    for (const edge of this.borders) {
      const left = component[edge.a];
      const right = component[edge.b];
      if (left !== right) {
        for (let i = 0; i < component.length; i++) {
          if (component[i] === left) {
            component[i] = right;
          }
        }
      } else if (edge.start.distanceTo(edge.end) < 2.5 || rng.randf() < [0.12, 0.37, 0.7][terrain]) {
        edge.kind = blocked % 2 === 0 ? BorderKind.LAKE : BorderKind.RIDGE;
        blocked += 1;
        continue;
      }
      this.areas[edge.a].neighbors.set(edge.b, edge);
      this.areas[edge.b].neighbors.set(edge.a, edge);
    }
    for (const a of this.areas) {
      a.distance = this.areas.map(() => -1);
      a.distance[a.id] = 0;
      const queue = [a.id];
      for (let i = 0; i < this.areas.length; i++) {
        const from = queue[i];
        for (const next of this.areas[from].neighbors.keys()) {
          if (a.distance[next] === -1) {
            a.distance[next] = a.distance[from] + 1;
            queue.push(next);
          }
        }
      }
    }
  }

  route(start, goal, team) {
    return this._route(this.areas[start], this.areas[start].center, goal, team).steps;
  }

  _route(a, from, goal, team) {
    let best = new Route();
    if (a.id === goal) {
      best.length = from.distanceTo(a.center);
      return best;
    }
    for (const id of a.neighbors.keys()) {
      if (this.areas[id].distance[goal] !== a.distance[goal] - 1) {
        continue;
      }
      const gate = a.neighbors.get(id).center();
      const candidate = this._route(this.areas[id], gate, goal, team);
      candidate.foreign += Number(this.areas[id].owner !== team);
      candidate.length += from.distanceTo(gate);
      if (
        best.steps.length === 0 ||
        candidate.foreign < best.foreign ||
        (candidate.foreign === best.foreign && candidate.length < best.length)
      ) {
        best = candidate;
        best.steps.splice(0, 0, id);
      }
    }
    return best;
  }
}
