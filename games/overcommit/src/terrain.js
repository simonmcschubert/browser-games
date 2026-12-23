import { Color, Layer, Node, RandomNumberGenerator, Rect2, Vector2, Vector2i, clamp, host, picture } from './engine.js';
import { Battlefield } from './battlefield.js';
import { Field } from './field.js';

const MARGIN = new Vector2(6, 12);

// Each point holds its position, normal, place in the salt picture and brightness.
const STEP = 9;

// Fills in the normals, averaged over the triangles that meet in a point.
function smooth(list, triangles) {
  const points = new Float32Array(list);
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [triangles[i] * STEP, triangles[i + 1] * STEP, triangles[i + 2] * STEP];
    const side = (from, to) => [0, 1, 2].map(k => points[from + k] - points[to + k]);
    const [u, v] = [side(a, c), side(a, b)];
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...normal);
    for (const p of [a, b, c]) {
      normal.forEach((n, k) => (points[p + 3 + k] += n / length));
    }
  }
  for (let i = 3; i < points.length; i += STEP) {
    const length = Math.hypot(points[i], points[i + 1], points[i + 2]);
    for (let k = 0; k < 3; k++) {
      points[i + k] /= length;
    }
  }
  return points;
}

// The ground of one battle. It is drawn once per window size, and panning only moves the visible part.
export class Terrain extends Node {
  static ANGLE = Math.PI * 0.31;
  static TILT = Math.sin(Terrain.ANGLE);
  static POOL = picture('oasis.avif', 896, 464);
  static RIDGES = [picture('ruins.avif', 896, 373), picture('mesa.avif', 896, 425), picture('quartz.avif', 640, 274)];
  static RELICS = picture('relics.avif', 640, 640);
  static MOSAIC = Rect2.xywh(0, 0, 320, 320);
  static MAP_WIDTH = Field.SIZE.x + 2 * MARGIN.x;

  field = null;
  focus = Vector2.ZERO;
  zoomWidth = 58;
  size = new Vector2i(512, 512);
  mesh = null;
  stale = true; // draw the map again before the next frame
  // Rocks, pools and relics are part of the drawn map.
  scenery = new Layer(() => this._bake());

  build(map) {
    this.field = map;
    // Outside the playable bounds a muted strip keeps the map edge recognizable.
    const padding = 16;
    const columns = Field.SIZE.x + 2 * padding + 1;
    const bounds = new Rect2(Vector2.ZERO, Field.SIZE.add(Vector2.ONE));
    const points = [];
    const triangles = [];
    for (let y = -padding; y <= Field.SIZE.y + padding; y++) {
      for (let x = -padding; x <= Field.SIZE.x + padding; x++) {
        const p = new Vector2(x, y);
        points.push(x, this.field.altitude(p), y, 0, 0, 0, x / 46, y / 46, bounds.hasPoint(p) ? 1 : 0.36);
        if (x < Field.SIZE.x + padding && y < Field.SIZE.y + padding) {
          const k = (y + padding) * columns + x + padding;
          triangles.push(k, k + 1, k + columns, k + 1, k + columns + 1, k + columns);
        }
      }
    }
    this.mesh = { points: smooth(points, triangles), triangles: new Uint16Array(triangles) };
  }

  _bake() {
    const rng = new RandomNumberGenerator();
    rng.seed = Math.trunc(this.field.phase * 1000000);
    for (let i = 0; i < 235; i++) {
      const p = new Vector2(rng.randfRange(2, Field.SIZE.x - 2), rng.randfRange(2, Field.SIZE.y - 2));
      if (!this.field.openPoint(p).eq(p) || this.field.wellAt(p)) {
        continue;
      }
      if (this.field.homes.some(home => p.distanceSquaredTo(home) < 33)) {
        continue;
      }
      const kind = rng.randiRange(1, 3);
      const width = rng.randfRange(0.85, 2.4);
      this._relic(p, kind, width);
      if (i % 3 === 0) {
        this._relic(p.add(new Vector2(0.57, 0.16).mulf(width)), 1, width * 0.68);
        this._relic(p.sub(new Vector2(0.67, 0.08).mulf(width)), 2, width * 0.53);
      }
    }
    let ridge = 0;
    for (const b of this.field.barriers) {
      const center = this.relief(b.center);
      const radius = b.radii.mul(new Vector2(1, Terrain.TILT));
      let rect = new Rect2(center.sub(radius), radius.mulf(2));
      this._shade(center.add(new Vector2(-1, 0.55)), radius.mulf(1.65), 0.63);
      if (b.lake) {
        this.scenery.drawPicture(Terrain.POOL, rect.grow(0.7));
      } else {
        const rock = Terrain.RIDGES[ridge % Terrain.RIDGES.length];
        ridge += 1;
        rect = rect.growTop(2.4);
        const shadow = new Rect2(rect.position.add(new Vector2(-1.6, 0.75)), rect.size);
        this.scenery.drawPicture(rock, shadow, Color.hex('3c305c99'));
        this.scenery.drawPicture(rock, rect);
      }
    }
    for (const well of this.field.wells) {
      const radius = new Vector2(1, Terrain.TILT).mulf(Field.WELL_RADIUS);
      const center = this.relief(well.center);
      this._shade(center, radius.mulf(1.45), 0.65);
      this.scenery.drawPart(Terrain.RELICS, new Rect2(center.sub(radius), radius.mulf(2)), Terrain.MOSAIC);
    }
  }

  _relic(p, kind, width) {
    const at = this.relief(p);
    const rect = new Rect2(at.sub(new Vector2(0.5, 0.79).mulf(width)), Vector2.ONE.mulf(width));
    this._shade(at.sub(new Vector2(0.18, 0).mulf(width)), new Vector2(0.86, 0.3).mulf(width), 0.65);
    this.scenery.drawPart(Terrain.RELICS, rect, Rect2.xywh((kind % 2) * 320, Math.trunc(kind / 2) * 320, 320, 320));
  }

  _shade(center, radius, opacity) {
    this.scenery.drawPicture(
      Battlefield.glow,
      new Rect2(center.sub(radius), radius.mulf(2)),
      new Color(0.13, 0.08, 0.24, opacity),
    );
  }

  view(center, width, screen) {
    const zoom = clamp(width, 36, Math.min(82, 88 * Terrain.TILT * screen.aspect()));
    const half = new Vector2(zoom, zoom / screen.aspect() / Terrain.TILT).mulf(0.5);
    this.focus = center.clamp(half.sub(MARGIN), Field.SIZE.sub(half).add(MARGIN));
    this.zoomWidth = zoom;
    // Bake for physical pixels, not the scaled UI. Use stepped sizes so a
    // window drag rarely reallocates the texture. Panning just moves the crop.
    const pixels = this.inside ? host.pixels.x : screen.x;
    const density = clamp(Math.ceil(pixels / zoom / 3) * 3, 18, 36);
    const target = new Vector2i(
      Terrain.MAP_WIDTH * density,
      Math.ceil((Field.SIZE.y + 2 * MARGIN.y) * Terrain.TILT * density),
    );
    if (!this.size.eq(target)) {
      this.size = target;
      this.scenery.scale = Vector2.ONE.mulf(density);
      this.scenery.position = Vector2.of(this.size)
        .divf(2)
        .sub(Field.SIZE.divf(2).mul(new Vector2(1, Terrain.TILT)).mulf(density));
      this.stale = true;
    }
  }

  // The map is drawn by the renderer itself, not as a part of the scene.
  render() {}

  _leave() {
    host.gfx.drop(this);
  }

  region(screen) {
    const pixels = this.size.x / Terrain.MAP_WIDTH;
    const center = Vector2.of(this.size)
      .divf(2)
      .add(this.focus.sub(Field.SIZE.divf(2)).mul(new Vector2(1, Terrain.TILT)).mulf(pixels));
    const extent = new Vector2(this.zoomWidth, this.zoomWidth / screen.aspect()).mulf(pixels);
    return new Rect2(center.sub(extent.divf(2)), extent);
  }

  relief(p) {
    return new Vector2(p.x, p.y * Terrain.TILT - this.field.altitude(p) * Math.cos(Terrain.ANGLE));
  }

  project(p, screen) {
    const offset = this.relief(p).sub(this.focus.mul(new Vector2(1, Terrain.TILT)));
    return screen.mulf(0.5).add(offset.mulf(screen.x).divf(this.zoomWidth));
  }

  pick(pixel, screen) {
    const plane = pixel.sub(screen.mulf(0.5)).mulf(this.zoomWidth).divf(screen.x);
    let p = this.focus.add(plane);
    for (let i = 0; i < 5; i++) {
      p = p.withY(this.focus.y + (plane.y + this.field.altitude(p) * Math.cos(Terrain.ANGLE)) / Terrain.TILT);
    }
    return p;
  }
}
