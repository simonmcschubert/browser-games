import {
  Color,
  Control,
  Gradient,
  Layer,
  Rect2,
  TAU,
  Transform2D,
  ValueMap,
  Vector2,
  Vector2i,
  Vector4,
  clamp,
  ease,
  host,
  lerp,
  moveToward,
  smoothstep,
  sort,
} from './engine.js';
import { AreaView } from './area-view.js';
import { Battle } from './battle.js';
import { Conquest } from './conquest.js';
import { Field, Well } from './field.js';
import { House } from './house.js';
import { Terrain } from './terrain.js';
import { UnitArt, UnitType } from './unit-art.js';

// Pad both sides of the simulation grid for interpolation at the map edges.
const STRIDE = Math.trunc(Field.SIZE.x / Field.CELL) + 3;
const SHADE = new Color(0.13, 0.09, 0.35, 0.2);
const CANDLE = Color.hex('ffe596');
const BASE_SIZE = 6.1;

export class Strike {
  source = Vector2.ZERO;
  target = Vector2.ZERO;
  team = 0;
  critical = false;
  time = 0;
}

// Keep labels on the clear side of a ring, including while a capture resolves.
export class RingView {
  above = -1;
  below = -1;
  left = -1;
  right = -1;
  middle = -1;
  side = Vector2.DOWN;
  counts = new Map();

  labelSide(time, contested) {
    if (this.above < time && (contested || this.below >= time)) {
      return Vector2.UP;
    }
    if (this.below < time) {
      return Vector2.DOWN;
    }
    if (this.left < time) {
      return Vector2.LEFT;
    }
    if (this.right < time) {
      return Vector2.RIGHT;
    }
    return Vector2.ZERO;
  }
}

export class Battlefield extends Control {
  static PALETTE = [
    Color.hex('f74538'),
    Color.hex('36cddd'),
    Color.hex('ad80ff'),
    Color.hex('88dc5d'),
    Color.hex('ffc125'),
    Color.hex('4477ff'),
    Color.hex('f582d5'),
    Color.hex('ecf1ed'),
    Color.hex('ff761c'),
    Color.hex('148b68'),
    Color.hex('7352ac'),
    Color.hex('5b2b47'),
  ];
  static WELL_GOLD = Color.hex('ffdb78');
  static INK = Color.hex('111d2df5');

  unitType = UnitType.SUN_GATE;
  game = null;
  ground = null;
  areas = null;
  alpha = 0;
  units = new Layer(() => this._paintArmies());
  details = new Layer(() => this._paintDetails());
  wellRims = new Map();
  population = [];
  populationTime = -1;
  bannerSpace = [];
  visibleUnits = [];
  poses = [];
  bodies = [];
  depth = [];
  rear = [];
  visibleBases = [];
  strikes = new ValueMap();
  hurt = new Map();
  lastOwner = new Map();
  captures = new Map();
  rings = new Map();
  pointedArea = -1;
  orderAt = Vector2.ZERO;
  orderTime = -1;
  // Batch the many small circles as tinted quads.
  static disc = new Gradient([
    [0.96, Color.WHITE],
    [1, Color.TRANSPARENT],
  ]);
  static glow = new Gradient([
    [0, Color.WHITE],
    [1, Color.TRANSPARENT],
  ]);

  static dot(canvas, at, radius, color) {
    const extent = Vector2.ONE.mulf(radius);
    canvas.drawPicture(Battlefield.disc, new Rect2(at.sub(extent), extent.mulf(2)), color);
  }

  _glow(at, radius, color) {
    this.drawPicture(Battlefield.glow, new Rect2(at.sub(radius), radius.mulf(2)), color);
  }

  start(sim) {
    this.game = sim;
    this.full = true;
    this.ground = new Terrain();
    this.addChild(this.ground);
    this.ground.build(sim.field);
    if (sim.territories) {
      this.areas = new AreaView();
      this.areas.build(this.ground, sim.territories);
    }
    this.population = new Array(STRIDE * (Math.trunc(Field.SIZE.y / Field.CELL) + 3)).fill(0);
    this.bannerSpace = this.game.houses.map(() => Vector2.ZERO);
    for (const well of this.game.field.wells) {
      this.rings.set(well, new RingView());
    }
    this.units.dyed = true;
    this.addChild(this.units);
    this.addChild(this.details);
    this.game.struck.connect((...hit) => this._strike(...hit));
    this.game.damaged.connect(u => {
      this.hurt.set(u, -1);
    });
    this.ground.view(this.game.houses[0].home.lerp(Field.SIZE.divf(2), 0.16), 58, this.size);
  }

  // Merge simultaneous impacts on the same spot, keeping critical hits visible.
  _strike(source, target, team, critical) {
    const cell = Vector2i.of(target.divf(1.6));
    let hit = this.strikes.get(cell);
    if (!hit) {
      hit = new Strike();
      this.strikes.set(cell, hit);
    } else if (!critical && this.game.elapsed - hit.time < 0.16) {
      return;
    }
    hit.source = source;
    hit.target = target;
    hit.team = team;
    hit.critical = critical;
    hit.time = this.game.elapsed;
  }

  pos(p) {
    return this.ground.project(p, this.size);
  }

  typeFor(team) {
    return team === 0 ? this.unitType : team % UnitArt.NAMES.length;
  }

  refresh(fraction) {
    this.alpha = fraction;
    if (this.populationTime !== this.game.elapsed) {
      this.population.fill(0);
      for (const cell of this.game.occupied) {
        this.population[(cell.y + 1) * STRIDE + cell.x + 1] = this.game.bins.get(cell).units.length;
      }
      // Interpolate banner travel with the troops as a crowd arrives or disperses.
      for (const h of this.game.houses) {
        const target = this._density(h.home);
        const prior = this.game.elapsed - this.populationTime < 0.55 ? this.bannerSpace[h.id].y : target;
        this.bannerSpace[h.id] = new Vector2(prior, moveToward(prior, target, 0.2));
      }
      this.populationTime = this.game.elapsed;
      for (const cell of [...this.strikes.keys()]) {
        if (this.game.elapsed - this.strikes.get(cell).time >= 0.4) {
          this.strikes.delete(cell);
        }
      }
      for (const well of this.game.field.wells) {
        this._ringView(well);
        // Defending an already owned ring against a brief contest isn't a new claim.
        if (well.owner >= 0 && well.owner !== (this.lastOwner.get(well) ?? Well.EMPTY)) {
          this.captures.set(well, this.game.elapsed);
        }
        if (well.owner !== Well.CONTESTED) {
          this.lastOwner.set(well, well.owner);
        }
        if (well.owner < 0 || this.game.elapsed - (this.captures.get(well) ?? -1) >= 0.8) {
          this.captures.delete(well);
        }
      }
    }
    // Start reactions at the first displayed frame, even after several simulation ticks.
    const now = this.game.elapsed + this.alpha * Battle.DT;
    for (const u of [...this.hurt.keys()]) {
      if (this.hurt.get(u) < 0) {
        this.hurt.set(u, now);
      } else if (now - this.hurt.get(u) >= (u.hp > 0 ? 0.08 : 0.8)) {
        this.hurt.delete(u);
      }
    }
  }

  _ringView(well) {
    const view = this.rings.get(well);
    view.counts.clear();
    // Check only nearby bins. Feet are at the bottom of each tall sprite.
    const nearby = new Rect2(Vector2i.of(well.center.divf(Field.CELL)).sub(new Vector2i(2, 1)), new Vector2i(5, 4));
    for (const cell of this.game.occupied) {
      if (!nearby.hasPoint(cell)) {
        continue;
      }
      for (const u of this.game.bins.get(cell).units) {
        const delta = u.pos.sub(well.center);
        if (u.hp <= 0 || delta.y < -6 || delta.y > 8) {
          continue;
        }
        // Briefly reserve the space so the plate doesn't flicker between sides.
        if (delta.y > -1.5 && delta.y < 4) {
          if (delta.x < -2.6) {
            view.left = this.game.elapsed + 0.4;
          } else if (delta.x > 2.6) {
            view.right = this.game.elapsed + 0.4;
          }
        }
        if (Math.abs(delta.x) > 4.8) {
          continue;
        }
        if (delta.y < -0.2) {
          view.above = this.game.elapsed + 0.4;
        }
        if (delta.y > 2.4) {
          view.below = this.game.elapsed + 0.4;
        }
        if (delta.y > -2 && delta.y < 4) {
          view.middle = this.game.elapsed + 0.4;
        }
        if (well.owner === Well.CONTESTED && well.contains(u.pos)) {
          view.counts.set(u.team, (view.counts.get(u.team) ?? 0) + 1);
        }
      }
    }
    view.side = view.labelSide(this.game.elapsed, well.owner === Well.CONTESTED);
  }

  bannerPosition(h) {
    const space = this.bannerSpace[h.id];
    const offset = 2.6 + 4.2 * lerp(space.x, space.y, this.alpha);
    return this.pos(h.home).add(new Vector2(0, (this.size.x / this.ground.zoomWidth) * offset + 16));
  }

  _draw() {
    const scalePx = this.size.x / this.ground.zoomWidth;
    const screen = new Rect2(Vector2.ZERO, this.size);
    host.gfx.ground(this.ground, this.ground.region(this.size), this.size);
    if (this.game instanceof Conquest) {
      this.areas.field(this, this.game, scalePx);
      return;
    }
    for (const b of this.game.field.barriers) {
      if (!b.lake) {
        continue;
      }
      const radius = b.radii.mul(new Vector2(1, Terrain.TILT)).mulf(scalePx);
      const center = this.pos(b.center);
      if (!screen.intersects(new Rect2(center.sub(radius), radius.mulf(2)))) {
        continue;
      }
      for (let i = 0; i < 9; i++) {
        const p = Vector2.fromAngle(2.4 * i)
          .mul(radius)
          .mulf(0.25 + 0.055 * i);
        const glint = Math.sin((this.game.elapsed + this.alpha * Battle.DT) * 2.7 + i * 11.4);
        if (glint > 0.08) {
          this._star(center.add(p), glint * 6, Color.WHITE.fade(glint));
        }
      }
    }
    for (const well of this.game.field.wells) {
      this._drawWell(well, scalePx);
    }
    this.visibleBases.length = 0;
    for (const h of this.game.houses) {
      const at = this.pos(h.home);
      if (!screen.grow(Math.max(100, 9 * scalePx)).hasPoint(at)) {
        continue;
      }
      const color = Battlefield.PALETTE[h.id];
      const radius = 3.1 * scalePx;
      this.setTransform(at, 0, new Vector2(1, Terrain.TILT));
      this._glow(new Vector2(0, 5), Vector2.ONE.mulf(radius).mulf(1.35), Color.hex('4427479a'));
      this.drawCircle(Vector2.ZERO, radius, SHADE);
      if (h.hp > 0) {
        const plaza = Vector2.ONE.mulf(radius);
        this.drawPart(Terrain.RELICS, new Rect2(plaza.neg(), plaza.mulf(2)), Terrain.MOSAIC);
      }
      this.drawArc(Vector2.ZERO, radius, 0, TAU, 64, h.hp > 0 ? color : Color.DIM_GRAY, 3, true);
      this.setTransform(Vector2.ZERO);
      if (h.hp > 0) {
        this.visibleBases.push(h);
      }
    }
  }

  static wellColor(well) {
    if (well.owner === Well.CONTESTED) {
      return Color.WHITE;
    }
    return well.owner >= 0 ? Battlefield.PALETTE[well.owner] : Battlefield.WELL_GOLD;
  }

  wellLabel(well) {
    if (well.owner === Well.CONTESTED) {
      return 'Contested';
    }
    let slot = this.game.houses[0].wellGuards.size;
    if (well.owner >= 0) {
      slot = [...this.game.houses[well.owner].wellGuards.keys()].indexOf(well);
    }
    if (slot >= House.WELL_LIMIT) {
      return 'At limit';
    }
    return `+${House.WELL_INCOME[slot].toFixed(1)}/s`;
  }

  _star(at, width, color, canvas = this) {
    if (width < 0.5) {
      return;
    }
    canvas.drawPolygon(
      [
        at.add(Vector2.UP.mulf(width)),
        at.add(new Vector2(0.22, -0.22).mulf(width)),
        at.add(Vector2.RIGHT.mulf(width)),
        at.add(new Vector2(0.22, 0.22).mulf(width)),
        at.add(Vector2.DOWN.mulf(width)),
        at.add(new Vector2(-0.22, 0.22).mulf(width)),
        at.add(Vector2.LEFT.mulf(width)),
        at.add(new Vector2(-0.22, -0.22).mulf(width)),
      ],
      color,
    );
  }

  _drawWell(well, scalePx) {
    const center = this.pos(well.center);
    if (!new Rect2(Vector2.ZERO, this.size).grow(scalePx * 5).hasPoint(center)) {
      return;
    }
    // The ground contour never changes. Save it in map units and move the
    // whole ring when panning instead of sampling 48 heights every frame.
    if (!this.wellRims.has(well)) {
      const contour = [];
      for (let i = 0; i < 48; i++) {
        const p = well.center.add(Vector2.fromAngle((i * TAU) / 48).mulf(Field.WELL_RADIUS));
        contour.push(this.pos(p).sub(center).divf(scalePx));
      }
      this.wellRims.set(well, contour);
    }
    const outline = scale => Transform2D.scaling(scale * scalePx, center).points(this.wellRims.get(well));
    const rim = outline(1);
    const inner = outline(0.91);
    const color = Battlefield.wellColor(well);
    const contested = well.owner === Well.CONTESTED;
    const light = Math.sin((this.game.elapsed + Battle.DT * this.alpha) * 4);
    const vacant = well.owner === Well.EMPTY;
    this.drawPolygon(rim, color.fade(vacant ? 0.12 : 0.19));
    rim.push(rim[0]);
    inner.push(inner[0]);
    this.drawPolyline(rim, vacant ? Color.hex('6d432e') : Color.hex('362134'), 4.5, true);
    this.drawPolyline(rim, color, 2.4, true);
    this.drawPolyline(inner, Color.hex('fff3c5a0'), 1.25, true);
    for (const i of [0, 24]) {
      const at = rim[i];
      const jewel = [
        at.add(new Vector2(7, 0)),
        at.add(new Vector2(0, 5)),
        at.sub(new Vector2(7, 0)),
        at.sub(new Vector2(0, 5)),
      ];
      this.drawPolygon(jewel, Battlefield.INK);
      this._star(at, 4.5, color);
      if (contested) {
        this._glow(at, Vector2.ONE.mulf(18 + light * 5), Color.hex('ffffffbe'));
      }
    }
    if (vacant) {
      this._glow(center.sub(new Vector2(0, 13)), Vector2.ONE.mulf(39 + 2 * light), Color.hex('ffe16dbe'));
    } else if (this.captures.has(well)) {
      const phase = clamp((this.game.elapsed + Battle.DT * this.alpha - this.captures.get(well)) / 0.8, 0, 1);
      const pulse = outline(1 + 0.38 * ease(phase, 0.4));
      pulse.push(pulse[0]);
      this.drawPolyline(pulse, color.fade(0.85 * (1 - phase)), 4, true);
      this.drawPolyline(pulse, CANDLE.fade(1 - phase), 2, true);
      for (let i = 0; i < 48; i += 6) {
        const spot = pulse[i].sub(new Vector2(0, phase * 18));
        this._glow(spot, Vector2.ONE.mulf(17), color.fade(1 - phase));
        this._star(spot, 9 * (1 - phase), Color.hex('fff6cb'));
      }
    }
  }

  onBase(h, point) {
    const px = this.size.x / this.ground.zoomWidth;
    return new Rect2(this.pos(h.home).sub(new Vector2(3.2, 5.5).mulf(px)), new Vector2(6.4, 6.8).mulf(px)).hasPoint(
      point,
    );
  }

  // Blend the four nearest cell counts to keep ranks legible across cell edges.
  _density(at) {
    const grid = at.clamp(Vector2.ZERO, Field.SIZE).divf(Field.CELL).add(new Vector2(0.5, 0.5));
    const index = Math.trunc(grid.y) * STRIDE + Math.trunc(grid.x);
    const delta = grid.sub(grid.floor());
    const top = lerp(this.population[index], this.population[index + 1], delta.x);
    const bottom = lerp(this.population[index + STRIDE], this.population[index + STRIDE + 1], delta.x);
    return smoothstep(5, 23, lerp(top, bottom, delta.y));
  }

  _paintArmies() {
    const pixels = this.size.x / this.ground.zoomWidth;
    const extent = pixels * BASE_SIZE;
    const now = this.game.elapsed + this.alpha * Battle.DT;
    this.visibleUnits.length = 0;
    this.bodies.length = 0;
    this.poses.length = 0;
    this.depth.length = 0;
    this.rear.length = 0;
    const half = new Vector2(this.size.x, this.size.y / Terrain.TILT).divf(2 * pixels);
    // Include the projected shadows, terrain relief and interpolation at the edges.
    const view = new Rect2(this.ground.focus.sub(half), half.mulf(2)).grow(10);
    const viewport = new Rect2(Vector2.ZERO, this.size).grow(pixels * 5);
    const origin = this.size.divf(2).sub(this.ground.focus.mul(new Vector2(1, Terrain.TILT)).mulf(pixels));
    for (const h of this.game.houses) {
      if (h.hp <= 0) {
        continue;
      }
      const kind = this.typeFor(h.id);
      const full = UnitArt.body(kind, pixels);
      const home = this.pos(h.home);
      let front = home.y;
      if (this.visibleBases.includes(h)) {
        this.units.setMatrix(new Transform2D(Vector2.RIGHT, new Vector2(0.93, -0.52), home));
        const rect = Rect2.xywh(-extent * 0.5, -extent * 0.87, extent, extent);
        this.units.drawPicture(UnitArt.BASES[kind], rect, UnitArt.SHADE);
        front += this._density(h.home) * pixels * 3;
      }
      for (const u of h.army) {
        if (!view.hasPoint(u.pos)) {
          continue;
        }
        const place = u.previous.lerp(u.pos, this.alpha);
        const at = origin.add(this.ground.relief(place).mulf(pixels));
        if (!viewport.hasPoint(at)) {
          continue;
        }
        // Native vector sorting orders by screen y, then x, then the unit index.
        // Only scale the cutout. Its feet, path and combat positions stay fixed.
        const ratio = 1 - 0.55 * this._density(place);
        const point = new Vector4(at.y, at.x, this.visibleUnits.length, ratio);
        if (
          !this.areas &&
          at.y < front &&
          u.waypoints.length === 0 &&
          u.cooldown <= 0 &&
          !u.rejoin &&
          h.atHome(u.pos)
        ) {
          this.rear.push(point);
        } else {
          this.depth.push(point);
        }
        this.visibleUnits.push(u);
        const pose = UnitArt.pose(kind, u, now, this.alpha);
        this.poses.push(pose);
        let body = new Rect2(full.position.mulf(ratio), full.size.mulf(ratio));
        // Deep inside a mass of troops the cast shadows cover each other.
        // Fade them before skipping that pass, keeping the wolf emblem.
        if (kind === UnitType.BIG_SHADOW) {
          this.units.setTransform(at);
          const wolf = new Rect2(
            new Vector2(-3.55, -0.15).mulf(pixels).mulf(ratio),
            new Vector2(3.6, 2).mulf(pixels).mulf(ratio),
          );
          this.units.drawPicture(UnitArt.WOLF, wolf, UnitArt.SHADE);
        } else if (ratio > 0.65) {
          this.units.setMatrix(new Transform2D(new Vector2(-u.face, 0), new Vector2(0.75, -0.41), at));
          const shadow = UnitArt.SHADE.fade(0.45 * smoothstep(0.65, 0.9, ratio));
          this.units.drawPart(UnitArt.SPIRITS, body, pose, shadow);
        }
        body = body.withPosition(body.position.add(at));
        body = body.withSize(body.size.withX(body.size.x * -u.face));
        this.bodies.push(body);
      }
    }
    this.units.setTransform(Vector2.ZERO);
    this._paintSpirits(this.rear, true);
    for (const h of this.visibleBases) {
      const rect = new Rect2(this.pos(h.home).sub(new Vector2(0.5, 0.87).mulf(extent)), Vector2.ONE.mulf(extent));
      const base = UnitArt.BASES[this.typeFor(h.id)];
      this.units.drawPicture(base, rect.grow(3), Color.hex('221424a6'));
      this.units.drawPicture(base, rect, Battlefield.PALETTE[h.id]);
    }
    this._paintSpirits(this.depth);
    this._paintFallen(pixels, view);
    this.depth.push(...this.rear);
  }

  _paintSpirits(layer, behind = false) {
    sort(layer);
    for (const point of layer) {
      const index = Math.trunc(point.z);
      const u = this.visibleUnits[index];
      const pose = this.poses[index];
      const rect = this.bodies[index];
      this.units.drawPart(UnitArt.SPIRITS, rect, pose, Battlefield.PALETTE[u.team]);
      // The cloth shader uses translucent ink as a silhouette mask.
      if (this.hurt.has(u)) {
        const age = Math.max(0, this.game.elapsed + Battle.DT * this.alpha - this.hurt.get(u));
        this.units.drawPart(UnitArt.SPIRITS, rect, pose, Color.hex('fff9e6').fade(0.78 * (1 - age / 0.08)));
      } else if (behind && point.w < 0.9) {
        const shade = smoothstep(-1, 6, this.game.houses[u.team].home.y - u.pos.y);
        const tint = Color.hex('242041').fade(shade * (1 - point.w) * 0.84);
        this.units.drawPart(UnitArt.SPIRITS, rect, pose, tint);
      }
    }
  }

  // Only the silhouette lingers. Fallen spirits leave the simulation immediately.
  _paintFallen(px, view) {
    for (const u of this.hurt.keys()) {
      if (u.hp > 0 || !view.hasPoint(u.pos)) {
        continue;
      }
      const t = Math.max(0, (this.game.elapsed + Battle.DT * this.alpha - this.hurt.get(u)) / 0.25);
      if (t >= 1) {
        continue;
      }
      const kind = this.typeFor(u.team);
      const scaleXy = new Vector2(-u.face * (1 + 0.12 * Math.sin(t * Math.PI)), 1 - t * t);
      this.units.setTransform(this.pos(u.pos), 0, scaleXy);
      const rect = UnitArt.body(kind, px * (1 - 0.55 * this._density(u.pos)));
      const tint = Color.WHITE.lerp(Battlefield.PALETTE[u.team], smoothstep(0, 0.65, t));
      const pose = UnitArt.pose(kind, u, this.hurt.get(u), 1);
      this.units.drawPart(UnitArt.SPIRITS, rect, pose, tint.fade(0.96 * (1 - t * t)));
    }
    this.units.setTransform(Vector2.ZERO);
  }

  _paintDetails() {
    const px = this.size.x / this.ground.zoomWidth;
    for (const h of this.visibleBases) {
      const at = this.pos(h.home);
      const center = at.sub(new Vector2(0, px * 2.65));
      const ring = px * 3.6;
      this.details.drawArc(center, ring, -Math.PI, 0, 64, Color.hex('432233'), 4.5, true);
      this.details.drawArc(
        center,
        ring,
        -Math.PI,
        -Math.PI + (Math.PI * h.shield) / House.MAX_SHIELD,
        64,
        CANDLE,
        2.5,
        true,
      );
      for (let j = 0; j < 12; j++) {
        const p = center.add(Vector2.fromAngle(-Math.PI + ((j + 0.5) * Math.PI) / 12).mulf(ring));
        this.details.drawLine(p.sub(Vector2.DOWN.mulf(6)), p, Color.hex('6c4a2b'), 5);
        if (j < (h.shield * 12) / House.MAX_SHIELD) {
          const wick = p.sub(new Vector2(0, 7 + Math.sin(this.game.elapsed * 6 + j)));
          this.details.drawLine(p, wick, CANDLE, 3);
          this.details.drawPicture(
            Battlefield.glow,
            new Rect2(wick.sub(new Vector2(9, 12)), new Vector2(18, 24)),
            Color.hex('ff9c2cab'),
          );
          Battlefield.dot(this.details, wick, 2.4, Color.hex('fff6b8'));
        }
      }
    }
    const vitality = [];
    for (const h of this.game.houses) {
      vitality.push(h.vitality());
    }
    for (const point of this.depth) {
      const u = this.visibleUnits[Math.trunc(point.z)];
      const health = vitality[u.team];
      if (u.hp < health) {
        const width = 24 * point.w;
        let bar = Rect2.xywh(
          point.y - width / 2,
          point.x - px * point.w * UnitArt.HEIGHT[this.typeFor(u.team)],
          width,
          3,
        );
        this.details.drawRect(bar.grow(1), Color.hex('1f1211'));
        bar = bar.withSize(bar.size.withX(bar.size.x * (u.hp / health)));
        this.details.drawRect(bar, Battlefield.PALETTE[u.team]);
      }
    }
    this._paintCombat(px);
    const me = this.game.houses[0];
    if (!me.rally.eq(me.home)) {
      const p = this.pos(me.rally);
      this.details.drawLine(p, p.add(Vector2.UP.mulf(38)), Color.WHITE, 2);
      this.details.drawPolygon(
        [p.add(new Vector2(0, -38)), p.add(new Vector2(24, -32)), p.add(new Vector2(0, -23))],
        Battlefield.PALETTE[0],
      );
    }
    this.drawOrder(this.details, this.pos(this.orderAt));
  }

  _paintCombat(px) {
    const now = this.game.elapsed + Battle.DT * this.alpha;
    const view = new Rect2(Vector2.ZERO, this.size).grow(4 * px);
    for (const cell of this.strikes.keys()) {
      const hit = this.strikes.get(cell);
      const at = this.pos(hit.target).sub(new Vector2(0, px * 0.75));
      if (!view.hasPoint(at)) {
        continue;
      }
      const t = Math.min(1, (now - hit.time) / 0.4);
      const fade = 1 - t * t;
      const start = this.pos(hit.source).sub(new Vector2(0, px * 0.75));
      const direction = start.directionTo(at);
      const ink = Battlefield.PALETTE[hit.team].fade(fade);
      const light = Color.WHITE.fade(fade);
      const power = hit.critical ? 1.45 : 1;
      // A short streak follows the attacker's direction. Sparks peel away.
      const tail = start.lerp(at, ease(t, 0.46));
      this.details.drawLine(tail, at, ink, 6 * power, true);
      this.details.drawLine(tail, at, light, 2 * power, true);
      const span = Vector2.ONE.mulf(px)
        .mulf(power)
        .mulf(1.25 - t);
      this.details.drawPicture(Battlefield.glow, new Rect2(at.sub(span), span.mulf(2)), Color.hex('ff9424').fade(fade));
      this._star(at, 16 * power * (1 - t), Color.hex('af4a27').fade(fade), this.details);
      this._star(at, 13 * power * (1 - t), light, this.details);
      for (let i = 0, last = hit.critical ? 6 : 3; i < last; i++) {
        const ray = direction
          .rotated(((i - 1) * TAU) / 6 + 0.45)
          .mulf(px)
          .mulf(power);
        const end = at.add(ray.mulf(0.5 + t * 0.9)).add(new Vector2(0, t * t * 12));
        this.details.drawLine(end.sub(ray.mulf(1 - t).mulf(0.45)), end, CANDLE.fade(fade), 3, true);
      }
    }
    // A fallen spirit leaves a rising ember in its own color.
    for (const u of this.hurt.keys()) {
      if (u.hp > 0) {
        continue;
      }
      const t = clamp((now - this.hurt.get(u)) / 0.8, 0, 1);
      const at = this.pos(u.pos).add(new Vector2(Math.sin(t * TAU) * 0.24, -0.7 - 3.6 * t).mulf(px));
      if (!view.hasPoint(at)) {
        continue;
      }
      const tint = Battlefield.PALETTE[u.team].fade(1 - t * t);
      const span = new Vector2(14, 24).mulf(1 - t * 0.6);
      this.details.drawPicture(Battlefield.glow, new Rect2(at.sub(span), span.mulf(2)), tint);
      const tail = at.add(new Vector2(-Math.cos(t * TAU) * 0.28, Math.min(0.7, t * 4)).mulf(px));
      const width = 8 * (1 - t * t);
      this.details.drawPolygon(
        [at.sub(new Vector2(width, 0)), at.sub(new Vector2(0, width)), at.add(new Vector2(width, 0)), tail],
        tint,
      );
      Battlefield.dot(this.details, at, width, tint);
      Battlefield.dot(this.details, at, width * 0.58, Color.WHITE.fade(1 - t * t));
    }
  }

  // Echo the same destination on the minimap without obscuring its objective.
  drawOrder(canvas, center, bounds = Rect2.ZERO) {
    const age = this.game.elapsed + this.alpha * Battle.DT - this.orderTime;
    if (age >= 0.65) {
      return Rect2.ZERO;
    }
    const mini = bounds.hasArea();
    const fade = Math.min(1, (0.65 - age) * 3);
    const radius = mini ? 9 + 12 * Math.exp(-age * 10) : 14 + 23 * Math.exp(-age * 10);
    // A diagonal chevron can point into a corner even at the smallest radius.
    const inset = bounds.grow(-6);
    const offset = mini && !inset.hasPoint(center) ? Math.PI / 4 : 0;
    for (let i = 0; i < 4; i++) {
      const dir = Vector2.fromAngle(offset + (i * Math.PI) / 2);
      const p = center.add(dir.mulf(radius));
      if (mini && !inset.hasPoint(p)) {
        continue;
      }
      const side = dir.orthogonal().mulf(mini ? 4 : 6);
      const end = p.add(dir.mulf(mini ? 4 : 6));
      const mark = [end.sub(side), p, end.add(side)];
      canvas.drawPolyline(mark, Battlefield.INK.fade(fade), mini ? 4 : 5, true);
      canvas.drawPolyline(mark, CANDLE.fade(fade), mini ? 2 : 3, true);
    }
    if (!mini) {
      canvas.drawArc(center, 8 + age * 38, 0, TAU, 36, CANDLE.fade(fade), 2, true);
    }
    return new Rect2(center, Vector2.ZERO).grow(mini ? 27 : 44);
  }
}
