// Vectors, colors, random numbers and paths. Values never change in place, every operation returns a new one.
// Vectors keep 32-bit parts, so a seeded battle plays out the same everywhere.
const f = Math.fround;
const EPS = 0.00001;
export const TAU = Math.PI * 2;

export const nearly = (a, b) => a === b || Math.abs(a - b) < Math.max(EPS * Math.abs(a), EPS);
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const round = x => (x < 0 ? -Math.floor(0.5 - x) : Math.floor(x + 0.5));
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const moveToward = (a, b, d) => (Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d);
export const wrapf = (x, a, b) => {
  const r = x - (b - a) * Math.floor((x - a) / (b - a));
  return nearly(r, b) ? a : r;
};
export const fposmod = (a, b) => {
  const r = a % b;
  return r < 0 !== b < 0 && r !== 0 ? r + b : r;
};
export const ease = (x, c) => {
  x = clamp(x, 0, 1);
  if (c > 0) return c < 1 ? 1 - Math.pow(1 - x, 1 / c) : Math.pow(x, c);
  if (c < 0) return x < 0.5 ? Math.pow(x * 2, -c) * 0.5 : (1 - Math.pow(1 - (x - 0.5) * 2, -c)) * 0.5 + 0.5;
  return 0;
};

export class Vector2 {
  constructor(x = 0, y = 0) {
    this.x = f(x);
    this.y = f(y);
  }
  static of(v) {
    return new Vector2(v.x, v.y);
  }
  static fromAngle(a) {
    a = f(a);
    return new Vector2(Math.cos(a), Math.sin(a));
  }
  add(o) {
    return new Vector2(this.x + o.x, this.y + o.y);
  }
  sub(o) {
    return new Vector2(this.x - o.x, this.y - o.y);
  }
  mul(o) {
    return new Vector2(this.x * o.x, this.y * o.y);
  }
  div(o) {
    return new Vector2(this.x / o.x, this.y / o.y);
  }
  mulf(s) {
    s = f(s);
    return new Vector2(this.x * s, this.y * s);
  }
  divf(s) {
    s = f(s);
    return new Vector2(this.x / s, this.y / s);
  }
  neg() {
    return new Vector2(-this.x, -this.y);
  }
  eq(o) {
    return !!o && this.x === o.x && this.y === o.y;
  }
  isEqualApprox(o) {
    return nearly(this.x, o.x) && nearly(this.y, o.y);
  }
  withX(x) {
    return new Vector2(x, this.y);
  }
  withY(y) {
    return new Vector2(this.x, y);
  }
  lengthSquared() {
    return f(f(this.x * this.x) + f(this.y * this.y));
  }
  length() {
    return f(Math.sqrt(f(f(this.x * this.x) + f(this.y * this.y))));
  }
  distanceSquaredTo(o) {
    const x = f(this.x - o.x),
      y = f(this.y - o.y);
    return f(f(x * x) + f(y * y));
  }
  distanceTo(o) {
    const x = f(this.x - o.x),
      y = f(this.y - o.y);
    return f(Math.sqrt(f(f(x * x) + f(y * y))));
  }
  normalized() {
    const l = this.length();
    return l === 0 ? this : new Vector2(this.x / l, this.y / l);
  }
  directionTo(o) {
    return o.sub(this).normalized();
  }
  dot(o) {
    return f(f(this.x * o.x) + f(this.y * o.y));
  }
  angle() {
    return f(Math.atan2(this.y, this.x));
  }
  aspect() {
    return f(this.x / this.y);
  }
  orthogonal() {
    return new Vector2(this.y, -this.x);
  }
  rotated(a) {
    a = f(a);
    const s = f(Math.sin(a)),
      c = f(Math.cos(a));
    return new Vector2(f(this.x * c) - f(this.y * s), f(this.x * s) + f(this.y * c));
  }
  lerp(o, t) {
    t = f(t);
    return new Vector2(this.x + f(f(o.x - this.x) * t), this.y + f(f(o.y - this.y) * t));
  }
  moveToward(o, d) {
    d = f(d);
    const x = f(o.x - this.x),
      y = f(o.y - this.y),
      l = f(Math.sqrt(f(f(x * x) + f(y * y))));
    return l <= d || l < EPS ? o : new Vector2(this.x + f(f(x / l) * d), this.y + f(f(y / l) * d));
  }
  limitLength(m = 1) {
    const l = this.length();
    return l > 0 && m < l ? this.divf(l).mulf(m) : this;
  }
  clamp(a, b) {
    return new Vector2(clamp(this.x, a.x, b.x), clamp(this.y, a.y, b.y));
  }
  min(o) {
    return new Vector2(Math.min(this.x, o.x), Math.min(this.y, o.y));
  }
  max(o) {
    return new Vector2(Math.max(this.x, o.x), Math.max(this.y, o.y));
  }
  round() {
    return new Vector2(round(this.x), round(this.y));
  }
  floor() {
    return new Vector2(Math.floor(this.x), Math.floor(this.y));
  }
  abs() {
    return new Vector2(Math.abs(this.x), Math.abs(this.y));
  }
  snapped(s) {
    return new Vector2(Math.floor(this.x / s.x + 0.5) * s.x, Math.floor(this.y / s.y + 0.5) * s.y);
  }
  key() {
    return this.x + ',' + this.y;
  }
  less(o) {
    return this.x === o.x ? this.y < o.y : this.x < o.x;
  }
}
Object.assign(Vector2, {
  ZERO: new Vector2(),
  ONE: new Vector2(1, 1),
  INF: new Vector2(Infinity, Infinity),
  LEFT: new Vector2(-1, 0),
  RIGHT: new Vector2(1, 0),
  UP: new Vector2(0, -1),
  DOWN: new Vector2(0, 1),
});

export class Vector2i {
  constructor(x = 0, y = 0) {
    this.x = Math.trunc(x);
    this.y = Math.trunc(y);
  }
  static of(v) {
    return new Vector2i(v.x, v.y);
  }
  add(o) {
    return new Vector2i(this.x + o.x, this.y + o.y);
  }
  sub(o) {
    return new Vector2i(this.x - o.x, this.y - o.y);
  }
  mulf(s) {
    return new Vector2i(this.x * s, this.y * s);
  }
  divf(s) {
    return new Vector2i(this.x / s, this.y / s);
  }
  eq(o) {
    return !!o && this.x === o.x && this.y === o.y;
  }
  key() {
    return (this.x + 32768) * 65536 + this.y + 32768;
  }
  less(o) {
    return this.x === o.x ? this.y < o.y : this.x < o.x;
  }
}
Vector2i.ZERO = new Vector2i();
export class Vector4 {
  constructor(x = 0, y = 0, z = 0, w = 0) {
    this.x = f(x);
    this.y = f(y);
    this.z = f(z);
    this.w = f(w);
  }
  eq(o) {
    return this.x === o.x && this.y === o.y && this.z === o.z && this.w === o.w;
  }
  less(o) {
    return this.x !== o.x ? this.x < o.x : this.y !== o.y ? this.y < o.y : this.z !== o.z ? this.z < o.z : this.w < o.w;
  }
}
Vector4.ZERO = new Vector4();

const hexes = new Map();
export class Color {
  constructor(r = 0, g = 0, b = 0, a = 1) {
    this.r = r;
    this.g = g;
    this.b = b;
    this.a = a;
  }
  static hex(s) {
    let c = hexes.get(s);
    if (!c) {
      const v = i => parseInt(s.slice(i, i + 2), 16) / 255;
      hexes.set(s, (c = new Color(v(0), v(2), v(4), s.length > 6 ? v(6) : 1)));
    }
    return c;
  }
  fade(a) {
    return new Color(this.r, this.g, this.b, a);
  }
  lerp(o, t) {
    return new Color(lerp(this.r, o.r, t), lerp(this.g, o.g, t), lerp(this.b, o.b, t), lerp(this.a, o.a, t));
  }
  lightened(t) {
    return new Color(lerp(this.r, 1, t), lerp(this.g, 1, t), lerp(this.b, 1, t), this.a);
  }
  darkened(t) {
    return new Color(this.r * (1 - t), this.g * (1 - t), this.b * (1 - t), this.a);
  }
  get v() {
    return Math.max(this.r, this.g, this.b);
  }
  eq(o) {
    return !!o && this.r === o.r && this.g === o.g && this.b === o.b && this.a === o.a;
  }
  toRgba32() {
    const b = x => clamp(round(x * 255), 0, 255);
    return (b(this.r) * 16777216 + (b(this.g) << 16) + (b(this.b) << 8) + b(this.a)) | 0;
  }
}
Color.WHITE = new Color(1, 1, 1);
Color.ZERO = new Color();
Color.TRANSPARENT = new Color(1, 1, 1, 0);
Color.DIM_GRAY = new Color(0.411765, 0.411765, 0.411765);

export class Rect2 {
  constructor(position, size) {
    this.position = position;
    this.size = size;
  }
  static xywh(x, y, w, h) {
    return new Rect2(new Vector2(x, y), new Vector2(w, h));
  }
  get end() {
    return this.position.add(this.size);
  }
  withPosition(p) {
    return new Rect2(p, this.size);
  }
  withSize(s) {
    return new Rect2(this.position, s);
  }
  getCenter() {
    return new Vector2(this.position.x + this.size.x * 0.5, this.position.y + this.size.y * 0.5);
  }
  hasPoint(p) {
    const a = this.position,
      s = this.size;
    return p.x >= a.x && p.y >= a.y && p.x < f(a.x + s.x) && p.y < f(a.y + s.y);
  }
  hasArea() {
    return this.size.x > 0 && this.size.y > 0;
  }
  intersects(o, borders = false) {
    const a = this.position,
      s = this.size,
      b = o.position,
      t = o.size;
    return borders
      ? !(a.x > f(b.x + t.x) || f(a.x + s.x) < b.x || a.y > f(b.y + t.y) || f(a.y + s.y) < b.y)
      : !(a.x >= f(b.x + t.x) || f(a.x + s.x) <= b.x || a.y >= f(b.y + t.y) || f(a.y + s.y) <= b.y);
  }
  encloses(o) {
    const e = this.end,
      g = o.end;
    return o.position.x >= this.position.x && o.position.y >= this.position.y && g.x <= e.x && g.y <= e.y;
  }
  intersection(o) {
    if (!this.intersects(o)) return Rect2.ZERO;
    const p = this.position.max(o.position);
    return new Rect2(p, this.end.min(o.end).sub(p));
  }
  grow(n) {
    return new Rect2(
      new Vector2(this.position.x - n, this.position.y - n),
      new Vector2(this.size.x + n * 2, this.size.y + n * 2),
    );
  }
  growTop(n) {
    return Rect2.xywh(this.position.x, this.position.y - n, this.size.x, this.size.y + n);
  }
  expand(p) {
    const a = this.position.min(p);
    return new Rect2(a, this.end.max(p).sub(a));
  }
  abs() {
    const p = this.position,
      s = this.size;
    return Rect2.xywh(p.x + Math.min(s.x, 0), p.y + Math.min(s.y, 0), Math.abs(s.x), Math.abs(s.y));
  }
  eq(o) {
    return !!o && this.position.eq(o.position) && this.size.eq(o.size);
  }
}
Rect2.ZERO = new Rect2(Vector2.ZERO, Vector2.ZERO);

// Two axes and an origin.
export class Transform2D {
  constructor(x, y, origin) {
    this.x = x;
    this.y = y;
    this.origin = origin;
  }
  static scaling(scale, origin) {
    return new Transform2D(new Vector2(scale, 0), new Vector2(0, scale), origin);
  }
  point(p) {
    return new Vector2(
      this.x.x * p.x + this.y.x * p.y + this.origin.x,
      this.x.y * p.x + this.y.y * p.y + this.origin.y,
    );
  }
  points(list) {
    return list.map(p => this.point(p));
  }
  rect(r) {
    const a = this.point(r.position),
      b = this.point(r.end);
    return new Rect2(a, b.sub(a)).abs();
  }
}

// A Map whose keys are vectors, compared by content.
export class ValueMap {
  #map = new Map();
  constructor(items = []) {
    for (const [key, value] of items) this.set(key, value);
  }
  get(key) {
    return this.#map.get(key.key())?.value;
  }
  set(key, value) {
    const id = key.key(),
      entry = this.#map.get(id);
    if (entry) entry.value = value;
    else this.#map.set(id, { key, value });
  }
  has(key) {
    return this.#map.has(key.key());
  }
  delete(key) {
    return this.#map.delete(key.key());
  }
  clear() {
    this.#map.clear();
  }
  get size() {
    return this.#map.size;
  }
  *keys() {
    for (const entry of this.#map.values()) yield entry.key;
  }
  *values() {
    for (const entry of this.#map.values()) yield entry.value;
  }
}

export const find = (list, value) => list.findIndex(x => x.eq(value));
export const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export const remove = (list, value) => {
  const i = list.indexOf(value);
  if (i >= 0) list.splice(i, 1);
};
export const pad = n => String(n).padStart(2, '0');
export const capitalize = name =>
  name
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/(^| )\w/g, c => c.toUpperCase());

const less = (a, b) => (typeof a === 'object' ? a.less(b) : a < b);

// Not a stable sort like the built-in one. Rivals act in the order it leaves ties in, so changing it changes battles.
export function sort(p, before = less) {
  const swap = (i, j) => {
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  };
  const heap = (first, len, hole, value) => {
    const top = hole;
    let child = 2 * hole + 2;
    while (child < len) {
      if (before(p[first + child], p[first + child - 1])) child--;
      p[first + hole] = p[first + child];
      hole = child;
      child = 2 * (child + 1);
    }
    if (child === len) {
      p[first + hole] = p[first + child - 1];
      hole = child - 1;
    }
    let parent = Math.trunc((hole - 1) / 2);
    while (hole > top && before(p[first + parent], value)) {
      p[first + hole] = p[first + parent];
      hole = parent;
      parent = Math.trunc((hole - 1) / 2);
    }
    p[first + hole] = value;
  };
  const part = (first, last, depth) => {
    while (last - first > 16) {
      if (depth-- === 0) {
        const len = last - first;
        for (let i = Math.trunc((len - 2) / 2); i >= 0; i--) heap(first, len, i, p[first + i]);
        for (let end = last; end - first > 1; end--) {
          const v = p[end - 1];
          p[end - 1] = p[first];
          heap(first, end - 1 - first, 0, v);
        }
        return;
      }
      const a = first,
        b = first + ((last - first) >> 1),
        c = last - 1;
      let pivot = before(p[a], p[b])
        ? before(p[b], p[c])
          ? b
          : before(p[a], p[c])
            ? c
            : a
        : before(p[a], p[c])
          ? a
          : before(p[b], p[c])
            ? c
            : b;
      const start = pivot;
      let i = first,
        j = last;
      for (;;) {
        while (i !== start && before(p[i], p[pivot])) i++;
        j--;
        while (j !== start && before(p[pivot], p[j])) j--;
        if (i >= j) break;
        if (pivot === i) pivot = j;
        else if (pivot === j) pivot = i;
        swap(i, j);
        i++;
      }
      part(i, last, depth);
      last = i;
    }
  };
  const n = p.length;
  if (n < 2) return;
  part(0, n, (31 - Math.clz32(n)) * 2);
  for (let i = 1; i < n; i++) {
    const v = p[i];
    let j = i;
    if (i < 16 && before(v, p[0])) {
      for (; j > 0; j--) p[j] = p[j - 1];
    } else
      while (j > 0 && before(v, p[j - 1])) {
        p[j] = p[j - 1];
        j--;
      }
    p[j] = v;
  }
}
// PCG32 random numbers, with the 64-bit state in two halves.
export class Pcg {
  constructor(seed = null) {
    this.hi = 0;
    this.lo = 0;
    this.start(seed ?? Math.floor(Math.random() * 2 ** 52));
  }
  start(seed) {
    // The increment is the usual default sequence, shifted left with the lowest bit set.
    this.hi = 0;
    this.lo = 0;
    this.next();
    const lo = this.lo + (seed >>> 0),
      up = Math.floor(seed / 4294967296) >>> 0;
    this.hi = (this.hi + up + (lo > 4294967295 ? 1 : 0)) >>> 0;
    this.lo = lo >>> 0;
    this.next();
  }
  next() {
    const { hi, lo } = this,
      a = 0x4c957f2d,
      b = 0x5851f42d;
    const l0 = lo & 65535,
      l1 = lo >>> 16,
      a0 = a & 65535,
      a1 = a >>> 16;
    const p0 = l0 * a0,
      p1 = l1 * a0 + (p0 >>> 16),
      p2 = l0 * a1 + (p1 & 65535);
    const low = (((p2 & 65535) << 16) | (p0 & 65535)) >>> 0;
    const high =
      (l1 * a1 + Math.floor(p1 / 65536) + Math.floor(p2 / 65536) + Math.imul(hi, a) + Math.imul(lo, b)) >>> 0;
    const sum = low + INC_LO;
    this.lo = sum >>> 0;
    this.hi = (high + INC_HI + (sum > 4294967295 ? 1 : 0)) >>> 0;
    const xh = (hi ^ (hi >>> 18)) >>> 0,
      xl = (lo ^ ((lo >>> 18) | (hi << 14))) >>> 0;
    const x = ((xl >>> 27) | (xh << 5)) >>> 0,
      rot = hi >>> 27;
    return ((x >>> rot) | (x << (-rot & 31))) >>> 0;
  }
  below(n) {
    const limit = (4294967296 - n) % n;
    for (;;) {
      const r = this.next();
      if (r >= limit) return r % n;
    }
  }
  unit() {
    const zeros = this.next();
    return zeros === 0 ? 0 : f(f((this.next() | 0x80000001) >>> 0) * 2 ** (-32 - Math.clz32(zeros)));
  }
}
const INC = ((1442695040888963407n << 1n) | 1n) & 0xffffffffffffffffn,
  INC_LO = Number(INC & 0xffffffffn),
  INC_HI = Number(INC >> 32n);
export class RandomNumberGenerator {
  constructor() {
    this.pcg = new Pcg();
  }
  set seed(s) {
    this.pcg.start(s);
  }
  randi() {
    return this.pcg.next();
  }
  randf() {
    return this.pcg.unit();
  }
  randfRange(a, b) {
    a = f(a);
    b = f(b);
    return f(f(this.pcg.unit() * f(b - a)) + a);
  }
  randiRange(a, b) {
    return a === b ? a : Math.min(a, b) + this.pcg.below(Math.abs(b - a) + 1);
  }
}
const shared = new Pcg();
export const seed = s => shared.start(s);
export const randi = () => shared.next();

// Shortest paths over a small dense graph. Ids count up from zero, like the game uses them.
export class AStar2D {
  constructor() {
    this.points = [];
    this.links = [];
  }
  getPointCount() {
    return this.points.length;
  }
  addPoint(id, p) {
    this.points[id] = p;
    this.links[id] = [];
  }
  getPointPosition(id) {
    return this.points[id];
  }
  connectPoints(a, b) {
    this.links[a].push(b);
    this.links[b].push(a);
  }
  removePoint(id) {
    for (const n of this.links[id]) this.links[n].splice(this.links[n].lastIndexOf(id), 1);
    this.points.length = this.links.length = id;
  }
  getPointPath(from, to) {
    const { points, links } = this,
      n = points.length,
      goal = points[to];
    const cost = new Float64Array(n).fill(Infinity),
      rest = new Float64Array(n),
      before = new Int32Array(n).fill(-1),
      state = new Uint8Array(n);
    const open = [from];
    cost[from] = 0;
    rest[from] = points[from].distanceTo(goal);
    while (open.length) {
      let b = 0;
      for (let i = 1; i < open.length; i++) {
        const p = open[i],
          q = open[b],
          d = cost[p] + rest[p] - cost[q] - rest[q];
        if (d < 0 || (d === 0 && cost[p] > cost[q])) b = i;
      }
      const at = open[b];
      open[b] = open.at(-1);
      open.pop();
      if (at === to) {
        const path = [];
        for (let i = to; i >= 0; i = before[i]) path.push(points[i]);
        return path.reverse();
      }
      state[at] = 2;
      for (const next of links[at]) {
        if (state[next] === 2) continue;
        const c = cost[at] + points[at].distanceTo(points[next]);
        if (c >= cost[next]) continue;
        if (!state[next]) {
          state[next] = 1;
          rest[next] = points[next].distanceTo(goal);
          open.push(next);
        }
        cost[next] = c;
        before[next] = at;
      }
    }
    return [];
  }
}
export const Geometry2D = {
  getClosestPointToSegment(p, a, b) {
    const d = b.sub(a),
      l = d.lengthSquared();
    return l < 1e-20 ? a : a.add(d.mulf(clamp(p.sub(a).dot(d) / l, 0, 1)));
  },
  isPointInPolygon(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i],
        b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  },
};
