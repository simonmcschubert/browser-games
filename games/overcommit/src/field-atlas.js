import { BOLD, Color, Gradient, Pixels, Rect2, SANS, TAU, ValueMap, Vector2, picture, round } from './engine.js';
import { Battlefield } from './battlefield.js';
import { Conquest } from './conquest.js';
import { Field, Well } from './field.js';
import { Terrain } from './terrain.js';
import { BorderKind, Territories } from './territories.js';

export const Mark = { LAKE: 0, RIDGE: 1, HOME: 2, CONTESTED: 3 };

const INK = Color.hex('0b1318');
const SYMBOLS = picture('field_atlas.svg', 512, 128);
const IVORY = Color.hex('fff6df');
const GOLD = Color.hex('ffd164');

export class FieldAtlas {
  static FLAG_COLOR = Color.hex('7cffee');

  canvas = null;
  area = Rect2.ZERO;
  ratio = Vector2.ZERO;
  pointer = Vector2.ZERO;
  closestSpirit = 0;
  hint = '';
  relief = null;
  phase = -1;
  markers = [];
  flagBoxes = new ValueMap();
  // Bake the rim into the minimap dot so even a full army needs one quad per spirit.
  static troop = new Gradient([
    [0.69, Color.WHITE],
    [0.73, INK],
    [0.96, INK],
    [1, INK.fade(0)],
  ]);

  constructor(owner) {
    this.canvas = owner;
  }

  _point(world) {
    return this.area.position.add(world.mul(this.ratio));
  }

  _symbol(kind, at, size) {
    const cell = SYMBOLS.height;
    const source = Rect2.xywh(kind * cell, 0, cell, cell);
    this.canvas.drawPart(SYMBOLS, new Rect2(at.sub(size.divf(2)), size), source);
  }

  // The field's elevation never changes. Bake the contour lines once per match.
  _terrain(field) {
    this.canvas.drawBox(this.area.grow(6), 4, INK, Color.hex('d6af6b'));
    this.canvas.drawRect(this.area.grow(3), Color.hex('b79d6961'), false, 1);
    if (field.phase !== this.phase) {
      this.phase = field.phase;
      const image = new Pixels(Math.trunc(this.area.size.x), Math.trunc(this.area.size.y));
      for (let y = 0; y < image.height; y++) {
        for (let x = 0; x < image.width; x++) {
          const p = new Vector2(x, y).div(this.ratio);
          const h = field.altitude(p);
          const level = h * 2.6;
          const contour = Math.max(0, 1 - 6 * Math.abs(level - round(level)));
          const edge = p.div(Field.SIZE).sub(new Vector2(0.5, 0.5)).lengthSquared();
          const shade = h * 0.024 + contour * 0.047 - edge * 0.14;
          image.set(x, y, new Color(0.14 + shade, 0.24 + shade, 0.22 + shade));
        }
      }
      this.relief = image;
    }
    this.canvas.drawPicture(this.relief, this.area);
    for (const b of field.barriers) {
      const size = b.radii.mul(this.ratio).mulf(2.2);
      this._symbol(b.lake ? Mark.LAKE : Mark.RIDGE, this._point(b.center), size);
      if (this.pointer.sub(this._point(b.center)).div(b.radii.mul(this.ratio)).lengthSquared() < 1) {
        this.hint = b.lake ? 'Deep water   ·   Impassable' : 'Cliff   ·   Impassable';
      }
    }
  }

  _camera(view) {
    const half = new Vector2(view.zoomWidth, view.zoomWidth / this.canvas.size.aspect() / Terrain.TILT)
      .mul(this.ratio)
      .divf(2);
    const frame = new Rect2(this._point(view.focus).sub(half), half.mulf(2)).intersection(this.area);
    this.canvas.drawRect(frame, Color.hex('effff40a'));
    this.canvas.drawRect(frame, Color.hex('040a0f99'), false, 2.5);
    this.canvas.drawRect(frame, Color.hex('f6fff59e'), false, 1);
    for (const side of [new Vector2(1, 1), new Vector2(1, -1), new Vector2(-1, 1), new Vector2(-1, -1)]) {
      const p = frame.getCenter().sub(side.mul(frame.size).divf(2));
      const corner = [p.add(new Vector2(9 * side.x, 0)), p, p.add(new Vector2(0, 9 * side.y))];
      this.canvas.drawPolyline(corner, INK, 3.5, true);
      this.canvas.drawPolyline(corner, IVORY, 2, true);
    }
  }

  _color(team) {
    const color = Battlefield.PALETTE[team];
    return color.v < 0.7 ? color.lightened(0.32) : color;
  }

  _spirits(h, source) {
    const color = this._color(h.id);
    let guards = 0;
    let nearby = 0;
    let closest = Infinity;
    for (const u of h.army) {
      if (h.atHome(u.pos)) {
        guards += 1;
        continue;
      }
      const p = this.area.position.add(u.pos.mul(this.ratio));
      if (h.id === 0 && !source.eq(Vector2.INF) && u.flag.eq(source)) {
        Battlefield.dot(this.canvas, p, 3.8, GOLD);
      }
      this.canvas.drawPicture(FieldAtlas.troop, Rect2.xywh(p.x - 2.5, p.y - 2.5, 5, 5), color);
      const distance = p.distanceSquaredTo(this.pointer);
      if (distance < 12 * 12) {
        nearby += 1;
        closest = Math.min(closest, distance);
      }
    }
    if (closest < this.closestSpirit) {
      this.closestSpirit = closest;
      this.hint = `${h.id === 0 ? 'Your army' : `Rival ${h.id + 1}`}   ·   ${nearby} nearby`;
    }
    return guards;
  }

  _sanctuary(h, guards) {
    const color = this._color(h.id);
    const home = this._point(h.home);
    this.markers.push(new Rect2(home.sub(new Vector2(10, 10)), new Vector2(20, 20)));
    if (h.id === 0) {
      this.canvas.drawCircle(home, 15, Color.hex('ff553427'), true, -1, true);
      this._symbol(Mark.HOME, home, new Vector2(24, 24));
    } else {
      this.canvas.setTransform(home, Math.PI / 4);
      this.canvas.drawRect(Rect2.xywh(-5.5, -5.5, 11, 11), INK);
      this.canvas.drawRect(Rect2.xywh(-4, -4, 8, 8), color);
      this.canvas.drawRect(Rect2.xywh(-4, -4, 8, 8), Color.hex('fff6dfba'), false, 0.8, true);
      this.canvas.drawRect(Rect2.xywh(-2, -2, 4, 4), INK);
      this.canvas.setTransform(Vector2.ZERO);
      const dots = Math.min(3, Math.ceil(guards / 8));
      for (let i = 0; i < dots; i++) {
        this.canvas.drawCircle(home.add(new Vector2((i - (dots - 1) * 0.5) * 3.6, 9)), 1.35, color, true, -1, true);
      }
    }
    if (this.pointer.distanceTo(home) <= 10) {
      this.hint = `${h.id === 0 ? 'Your sanctuary' : `Rival ${h.id + 1}`}   ·   ${guards} at home`;
    }
  }

  _ring(well, board) {
    const p = this._point(well.center);
    this.markers.push(new Rect2(p.sub(new Vector2(8, 8)), new Vector2(16, 16)));
    const owner = well.owner;
    if (owner === Well.CONTESTED) {
      this._symbol(Mark.CONTESTED, p, new Vector2(18, 18));
      if (this.pointer.distanceTo(p) <= 8) {
        this.hint = 'Contested ring   ·   No income';
      }
      return;
    }
    const color = owner === Well.EMPTY ? GOLD : this._color(owner);
    this.canvas.drawCircle(p, 7.3, INK, true, -1, true);
    this.canvas.drawCircle(p, 5, color, false, 1.9, true);
    if (owner === Well.EMPTY) {
      this.canvas.coin(p, 9);
    } else if (owner === 0) {
      this.canvas.drawPolyline(
        [p.add(new Vector2(-2, 0)), p.add(new Vector2(0, 2)), p.add(new Vector2(3, -2))],
        IVORY,
        1.5,
        true,
      );
    } else {
      this.canvas.drawCircle(p, 1.6, color, true, -1, true);
    }
    if (this.pointer.distanceTo(p) <= 8) {
      let title = owner < 0 ? 'Unclaimed gold ring' : `Rival ${owner + 1}`;
      if (owner === 0) {
        title = 'Your gold ring';
      }
      this.hint = `${title}   ·   ${board.wellLabel(well)}`;
    }
  }

  _flag(h) {
    if (h.rally.eq(h.home)) {
      return;
    }
    const p = this._point(h.rally);
    const dir = new Vector2(p.x > this.area.end.x - 12 ? -1 : 1, p.y < this.area.position.y + 17 ? -1 : 1);
    const top = p.sub(new Vector2(0, 16 * dir.y));
    const flag = [
      top,
      top.add(new Vector2(11, 2).mul(dir)),
      top.add(new Vector2(8, 5).mul(dir)),
      top.add(new Vector2(11, 7).mul(dir)),
      top.add(new Vector2(0, 6).mul(dir)),
      top,
    ];
    this.canvas.drawLine(p, top, INK, 4);
    this.canvas.drawPolyline(flag, INK, 3, true);
    this.canvas.drawPolygon(flag, this._color(0));
    this.canvas.drawPolyline(flag, IVORY, 1, true);
    this.canvas.drawLine(p, top, IVORY, 1.5);
    this.canvas.drawCircle(p, 2, IVORY, true, -1, true);
    const bounds = new Rect2(p, new Vector2(11, -16).mul(dir)).abs().grow(2);
    this.markers.push(bounds);
    if (bounds.hasPoint(this.pointer)) {
      this.hint = 'Rally point for new spirits';
    }
  }

  _commandFlags(forces, source) {
    this.flagBoxes.clear();
    for (const at of forces.flags.keys()) {
      const p = this._point(at);
      const objective = this.markers.some(r => r.getCenter().isEqualApprox(p));
      // A pennant outside the objective leaves the ring or sanctuary visible.
      let dir = Vector2.ONE;
      for (const side of [new Vector2(-1, -1), new Vector2(1, -1), new Vector2(-1, 1), new Vector2(1, 1)]) {
        const box = new Rect2(p.add(new Vector2(8, 8).mul(side)), new Vector2(8, 8).mul(side)).abs().grow(1);
        if (!this.area.encloses(box)) {
          continue;
        }
        dir = side;
        this.flagBoxes.set(at, box);
        if (!this.markers.some(r => box.intersects(r) && !r.getCenter().isEqualApprox(p))) {
          break;
        }
      }
      if (!this.flagBoxes.has(at)) {
        continue;
      }
      this.markers.push(this.flagBoxes.get(at));
      const pole = p.add(new Vector2(8, 8).mul(dir));
      const top = pole.add(new Vector2(0, 8).mul(dir));
      const start = objective ? p.add(new Vector2(5, 5).mul(dir)) : p;
      const points = [start, pole, top, top.add(new Vector2(8, -3).mul(dir)), top.add(new Vector2(0, -6).mul(dir))];
      const color = at.eq(source) ? GOLD : FieldAtlas.FLAG_COLOR;
      this.canvas.drawPolyline(points, INK, 4, true);
      this.canvas.drawPolyline(points, color, 1.5, true);
      this.canvas.drawPolygon(points.slice(2), color);
      if (!objective) {
        Battlefield.dot(this.canvas, p, 3, INK);
        Battlefield.dot(this.canvas, p, 2, color);
      }
    }
    if (forces.flags.has(source)) {
      const p = this._point(source);
      this.canvas.drawCircle(p, 12, INK, false, 4, true);
      this.canvas.drawCircle(p, 12, GOLD, false, 2, true);
    }
  }

  static nextRaid(game) {
    let first = -1;
    for (const team of game.incoming.keys()) {
      const eta = game.incoming.get(team).eta;
      if (eta > 0 && (first < 0 || eta < game.incoming.get(first).eta)) {
        first = team;
      }
    }
    return first;
  }

  _timerBox(at) {
    // Try spaces near the arrow first, then move out past crowded objectives.
    const size = new Vector2(30, 18);
    for (const radius of [1, 1.6, 2.2, 3]) {
      for (let i = 0; i < 12; i++) {
        const offset = Vector2.fromAngle(((i + 2) * TAU) / 12)
          .mul(new Vector2(24, 20))
          .mulf(radius);
        const box = new Rect2(at.add(offset).sub(size.divf(2)).round(), size);
        if (this.area.encloses(box) && !this.markers.some(r => box.intersects(r))) {
          return box;
        }
      }
    }
    return new Rect2(this.area.position.add(new Vector2(2, 2)), size);
  }

  _timer(at, seconds, color) {
    const box = this._timerBox(at);
    this.canvas.drawLine(at.add(at.directionTo(box.getCenter()).mulf(5)), box.getCenter(), color, 1.2, true);
    this.canvas.drawBox(box, 4, INK, color);
    this.canvas.drawText(SANS, box.position.add(new Vector2(0, 13)), `${seconds}s`, 'center', box.size.x, 13, IVORY);
  }

  _raids(game, orderMarker) {
    const first = FieldAtlas.nextRaid(game);
    let timed = Vector2.ZERO;
    const objectives = this.markers.length;
    for (const team of game.incoming.keys()) {
      const wave = game.incoming.get(team);
      let at = this._point(wave.front);
      const heading = this._point(wave.approach).sub(at).angle();
      // Keep the arrow just outside the objective when the lead spirit reaches it.
      for (let i = 0; i < objectives; i++) {
        const center = this.markers[i].getCenter();
        const radius = this.markers[i].size.x / 2 + 5;
        if (at.distanceTo(center) < radius) {
          at = center.add(Vector2.fromAngle(at.sub(center).angle()).mulf(radius));
          break;
        }
      }
      at = at.clamp(this.area.position.add(new Vector2(6, 6)), this.area.end.sub(new Vector2(6, 6)));
      const color = this._color(team);
      this.canvas.setTransform(at, heading);
      const arrow = [new Vector2(5, 0), new Vector2(-4, -5), new Vector2(-2, 0), new Vector2(-4, 5), new Vector2(5, 0)];
      this.canvas.drawPolyline(arrow, INK, 4, true);
      this.canvas.drawPolyline(arrow, IVORY, 2, true);
      this.canvas.drawPolygon(arrow, color);
      this.canvas.setTransform(Vector2.ZERO);
      this.markers.push(new Rect2(at.sub(new Vector2(6, 6)), new Vector2(12, 12)));
      if (at.distanceTo(this.pointer) <= 7) {
        this.hint = `Rival ${team + 1}   ·   ${wave.count} attacking home`;
      }
      if (team === first) {
        timed = at;
      }
    }
    if (first >= 0) {
      if (orderMarker.hasArea()) {
        this.markers.push(orderMarker);
      }
      this._timer(timed, Math.ceil(game.incoming.get(first).eta), this._color(first));
    }
  }

  draw(board, bounds, forces, source) {
    this.area = bounds;
    this.ratio = this.area.size.div(Field.SIZE);
    this.pointer = this.canvas.mouse;
    this.closestSpirit = Infinity;
    this.hint = '';
    this.markers.length = 0;
    const game = board.game;
    this._terrain(game.field);
    if (game instanceof Conquest) {
      this._areas(game, board.pointedArea);
      this._camera(board.ground);
      board.drawOrder(this.canvas, this._point(board.orderAt), this.area);
      return;
    }
    this._camera(board.ground);
    // Draw all armies first so no team can cover another team's sanctuary.
    const defenders = [];
    for (const h of game.houses) {
      defenders.push(h.hp > 0 ? this._spirits(h, source) : 0);
    }
    this._flag(game.houses[0]);
    for (const h of game.houses) {
      if (h.hp > 0) {
        this._sanctuary(h, defenders[h.id]);
      }
    }
    for (const well of game.field.wells) {
      this._ring(well, board);
    }
    this._commandFlags(forces, source);
    const orderMarker = board.drawOrder(this.canvas, this._point(board.orderAt), this.area);
    this._raids(game, orderMarker);
    if (!this.area.hasPoint(this.pointer)) {
      this.hint = '';
    }
  }

  _areas(sim, pointed) {
    for (const a of sim.territories.areas) {
      const shape = [];
      for (const p of a.polygon) {
        shape.push(this._point(p));
      }
      if (a.owner >= 0) {
        this.canvas.drawPolygon(shape, this._color(a.owner).fade(0.73));
      }
      shape.push(shape[0]);
      this.canvas.drawPolyline(shape, Color.hex('dce5d380'), 1, true);
    }
    for (const edge of sim.territories.borders) {
      if (edge.kind !== BorderKind.OPEN) {
        const p = this._point(edge.start);
        const q = this._point(edge.end);
        this.canvas.drawLine(p, q, INK, 4, true);
        this.canvas.drawLine(
          p,
          q,
          edge.kind === BorderKind.LAKE ? Color.hex('62d4ff') : Color.hex('dba66d'),
          1.6,
          true,
        );
      }
    }
    for (const a of sim.territories.areas) {
      if (a.id === pointed || sim.selected.includes(a.id)) {
        const outline = [];
        for (const p of a.polygon) {
          outline.push(this._point(p));
        }
        outline.push(outline[0]);
        this.canvas.drawPolyline(outline, sim.selected.includes(a.id) ? GOLD : IVORY, 2.4, true);
      }
      const center = this._point(a.center);
      for (const dest of a.headings()) {
        const gate = this._point(a.neighbors.get(dest).center());
        const dir = center.directionTo(gate);
        const at = gate.sub(dir.mulf(3));
        const side = dir.orthogonal().mulf(3);
        const mark = [at.sub(dir.mulf(2)).sub(side), at.add(dir.mulf(2)), at.sub(dir.mulf(2)).add(side)];
        this.canvas.drawPolyline(mark, INK, 3.5, true);
        this.canvas.drawPolyline(mark, IVORY, 1.5, true);
      }
      if (a.troops.size > 1) {
        this._symbol(Mark.CONTESTED, center, new Vector2(16, 16));
        if (a.id === pointed) {
          const counts = [];
          for (const team of a.troops.keys()) {
            const title = team === 0 ? 'You' : `Rival ${team + 1}`;
            counts.push(`${title}  ${a.count(team)}`);
          }
          this.hint = counts.join('   ·   ');
        }
      } else if (a.troops.size === 1) {
        const team = [...a.troops.keys()][0];
        const count = a.count(team);
        this.canvas.drawCircle(center, count < 10 ? 8 : 10, INK, true, -1, true);
        this.canvas._text(String(count), center, 12, this._color(team).lightened(0.35), BOLD);
      }
      if (a.claimant >= 0) {
        this.canvas.drawArc(
          center,
          10,
          -Math.PI / 2,
          -Math.PI / 2 + (TAU * a.progress) / Territories.CAPTURE_TIME,
          24,
          this._color(a.claimant),
          2.5,
          true,
        );
      }
    }
  }
}
