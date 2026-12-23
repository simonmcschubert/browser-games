import { Color, Rect2, Transform2D, Vector2, lerp, wrapf } from './engine.js';
import { Battlefield } from './battlefield.js';
import { Terrain } from './terrain.js';
import { BorderKind } from './territories.js';

const INK = Color.hex('162333');
const GOLD = Color.hex('ffde89');

export class AreaView {
  // Store the outlines in the same projected map coordinates as the terrain
  // bake. Panning only moves the visible polygons.
  outlines = [];
  bounds = [];

  build(ground, map) {
    for (const a of map.areas) {
      const shape = [];
      for (let i = 0; i < a.polygon.length; i++) {
        const p = a.polygon.at(i - 1);
        const q = a.polygon[i];
        const steps = Math.ceil(p.distanceTo(q) / 1.5);
        for (let j = 0; j < steps; j++) {
          shape.push(ground.relief(p.lerp(q, j / steps)));
        }
      }
      let rect = new Rect2(shape[0], Vector2.ZERO);
      for (const p of shape) {
        rect = rect.expand(p);
      }
      this.outlines.push(shape);
      this.bounds.push(rect);
    }
  }

  field(board, sim, pixels) {
    const visible = new Rect2(Vector2.ZERO, board.size).grow(56);
    const focus = board.ground.focus.mul(new Vector2(1, Terrain.TILT));
    const screen = Transform2D.scaling(pixels, board.size.divf(2).sub(focus.mulf(pixels)));
    for (const a of sim.territories.areas) {
      if (!visible.intersects(screen.rect(this.bounds[a.id]))) {
        continue;
      }
      const shape = screen.points(this.outlines[a.id]);
      const color = a.owner >= 0 ? Battlefield.PALETTE[a.owner] : Color.hex('fff3db');
      const pointed = a.id === board.pointedArea;
      if (a.owner >= 0 || pointed) {
        board.drawPolygon(shape, color.fade(pointed ? 0.38 : 0.26));
      }
      shape.push(shape[0]);
      board.drawPolyline(shape, Color.hex('3a253c99'), 4, true);
      board.drawPolyline(shape, Color.hex('fff5d5d9'), 1.3, true);
      if (a.owner >= 0 || pointed) {
        const center = board.pos(a.center);
        for (let i = 0; i < shape.length; i++) {
          shape[i] = shape[i].moveToward(center, 5);
        }
        board.drawPolyline(shape, color.fade(0.85), 3, true);
      }
    }
    for (const edge of sim.territories.borders) {
      const p = board.pos(edge.start);
      const q = board.pos(edge.end);
      if (!visible.intersects(new Rect2(p, q.sub(p)).abs().grow(4))) {
        continue;
      }
      const mid = board.pos(edge.center());
      if (edge.kind === BorderKind.OPEN) {
        // Paired chevrons mark an open crossing in either direction.
        board.setTransform(mid, q.sub(p).angle());
        for (const side of [-1, 1]) {
          const arrow = [new Vector2(-7, side * 4), new Vector2(0, side * 10), new Vector2(7, side * 4)];
          board.drawPolyline(arrow, INK, 5, true);
          board.drawPolyline(arrow, GOLD, 2, true);
        }
        board.setTransform(Vector2.ZERO);
      } else {
        this._barrier(board, edge, p, q, pixels);
      }
    }
    for (const id of sim.selected) {
      const shape = screen.points(this.outlines[id]);
      shape.push(shape[0]);
      board.drawPolyline(shape, INK, 7, true);
      board.drawPolyline(shape, GOLD, 4, true);
    }
    for (const a of sim.territories.areas) {
      if (a.troops.size !== 1 || a.owner < 0) {
        continue;
      }
      for (const dest of a.headings()) {
        const gate = board.pos(a.neighbors.get(dest).center());
        const start = board.pos(a.center);
        const dir = start.directionTo(gate);
        const at = gate.sub(dir.mulf(34));
        const color = Battlefield.PALETTE[a.owner];
        board.setTransform(at, dir.angle());
        const tip = [
          new Vector2(11, 0),
          new Vector2(-6, 10),
          new Vector2(-3, 0),
          new Vector2(-6, -10),
          new Vector2(11, 0),
        ];
        board.drawPolyline(tip, INK, 5, true);
        board.drawPolyline(tip, Color.WHITE, 2, true);
        board.drawPolygon(tip.slice(0, 4), color);
        board.setTransform(Vector2.ZERO);
      }
    }
  }

  // Only the water follows the angle of the edge. Step upright outcrops down
  // steep borders so the rock faces always catch light from above.
  _barrier(board, edge, p, q, px) {
    const lake = edge.kind === BorderKind.LAKE;
    const delta = q.sub(p);
    const length = delta.length();
    const slope = Math.abs(delta.y) / length;
    const span = lake ? 10 : lerp(6.6, 2.8, slope);
    const n = Math.max(1, Math.ceil(length / (px * span)));
    const unit = length / n;
    for (let j = 0; j < n; j++) {
      let t = (j + 0.5) / n;
      if (p.y > q.y) {
        t = 1 - t;
      }
      const at = board.pos(edge.start.lerp(edge.end, t));
      if (lake) {
        const w = unit * 1.18;
        const h = Math.min(w * 0.75, px * 4.4);
        board.setTransform(at, wrapf(delta.angle(), -Math.PI / 2, Math.PI / 2));
        board.drawPicture(Terrain.POOL, Rect2.xywh(-w / 2, -h / 2, w, h));
      } else {
        const width = unit * lerp(1.38, 1.72, slope);
        const height = width * lerp(0.48, 0.82, slope);
        const texture = Terrain.RIDGES[1 + ((edge.a + j) % 2)];
        const rect = new Rect2(at.sub(new Vector2(width * 0.5, height * 0.66)), new Vector2(width, height));
        const shade = new Vector2(width * 0.72, height * 0.5);
        board.drawPicture(Battlefield.glow, new Rect2(at.sub(shade), shade.mulf(2)), Color.hex('221739ab'));
        board.drawPicture(texture, rect);
      }
    }
    if (lake) {
      board.setTransform(Vector2.ZERO);
    }
  }
}
