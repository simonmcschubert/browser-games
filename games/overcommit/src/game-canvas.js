import { BOLD, Color, Control, Gradient, Rect2, SANS, TAU, Vector2, picture } from './engine.js';

// Shared drawing and hit testing for the menus and command deck.
export const Icon = {
  HEALTH: 0,
  SPAWN: 1,
  ATTACK: 2,
  DAMAGE: 3,
  REGEN: 4,
  CRIT: 5,
  GOLD: 6,
  SHIELD: 7,
  SHRINE: 8,
  ARMY: 9,
  TIME: 10,
  PAUSE: 11,
  BOOK: 12,
  SETTINGS: 13,
  EXIT: 14,
  TERRAIN: 15,
  BATTLE: 16,
  SOUND: 17,
  DISPLAY: 18,
  UPDATE: 19,
  SELECT: 20,
  HOME: 21,
  RECALL: 22,
  ARROW: 23,
  STONE: 24,
  CHECK: 25,
  ADVANCE: 26,
  MOVE: 27,
  FLAG: 28,
  CUP: 29,
  GEM: 30,
  ALERT: 31,
};

export const TILE = Color.hex('23384a');
export const INK = Color.hex('0d1926');
export const BRASS = Color.hex('a08557');
export const LINE = Color.hex('e0d3af40');
export const IVORY = Color.hex('fff3d4');
export const LIGHT = Color.hex('f4f4ef');
export const GOLD = Color.hex('f5ca7a');
export const MUTED = Color.hex('bccbd3');
export const ACCENTS = [
  Color.hex('ff9485'),
  Color.hex('ffe198'),
  Color.hex('77ddea'),
  Color.hex('ffb278'),
  Color.hex('a3e6ac'),
  Color.hex('dcadff'),
];
const ICONS = picture('insignia.svg', 768, 384);

export class GameCanvas extends Control {
  buttons = new Map();
  hovered = '';
  washes = new Map();

  hit(point) {
    for (const id of this.buttons.keys()) {
      if (this.buttons.get(id).hasPoint(point)) {
        return id;
      }
    }
    return '';
  }

  _icon(index, center, width = 24, color = GOLD) {
    const cell = Math.trunc(ICONS.width / 8);
    const source = Rect2.xywh((index % 8) * cell, Math.trunc(index / 8) * cell, cell, cell);
    this.drawPart(
      ICONS,
      new Rect2(center.sub(Vector2.ONE.mulf(width).divf(2)), Vector2.ONE.mulf(width)),
      source,
      color,
    );
  }

  coin(center, width, opacity = 1) {
    this._icon(Icon.GOLD, center, width, Color.WHITE.fade(opacity));
  }

  // Position text by its optical middle, using the same baseline for a whole row.
  _text(value, center, px, color = LIGHT, font = SANS, align = 'center') {
    let at = center;
    if (align !== 'left') {
      const width = font.width(value, px);
      at = at.withX(at.x - width * (align === 'center' ? 0.5 : 1));
    }
    at = at.withY(at.y + font.drop(px));
    this.drawText(font, at.round(), value, 'left', -1, px, color);
  }

  _left(value, at, px = 18, color = LIGHT, font = SANS) {
    this._text(value, at, px, color, font, 'left');
  }

  _right(value, at, px = 18, color = LIGHT, font = SANS) {
    this._text(value, at, px, color, font, 'right');
  }

  _wash(top, bottom) {
    const key = `${top.toRgba32()} ${bottom.toRgba32()}`;
    if (!this.washes.has(key)) {
      const stops = [
        [0, top],
        [1, bottom],
      ];
      this.washes.set(key, new Gradient(stops, false));
    }
    return this.washes.get(key);
  }

  _plate(r, top, bottom, edge = Color.TRANSPARENT, cut = 7) {
    const a = r.position;
    const b = r.end;
    const points = [
      a.add(new Vector2(cut, 0)),
      new Vector2(b.x - cut, a.y),
      new Vector2(b.x, a.y + cut),
      b.sub(new Vector2(0, cut)),
      b.sub(new Vector2(cut, 0)),
      new Vector2(a.x + cut, b.y),
      new Vector2(a.x, b.y - cut),
      a.add(new Vector2(0, cut)),
    ];
    if (top.eq(bottom)) {
      this.drawPolygon(points, top);
    } else {
      // Interpolate the bevel colors directly, without swapping textures per tile.
      const high = top.lerp(bottom, cut / r.size.y);
      const low = bottom.lerp(top, cut / r.size.y);
      this.drawShaded(points, [top, top, high, low, bottom, bottom, low, high]);
    }
    if (edge.a > 0) {
      points.push(points[0]);
      this.drawPolyline(points, edge, 1.25, true);
    }
  }

  _diamond(at, radius, color = GOLD) {
    this.drawPolygon(
      [
        at.add(Vector2.UP.mulf(radius)),
        at.add(Vector2.RIGHT.mulf(radius)),
        at.add(Vector2.DOWN.mulf(radius)),
        at.add(Vector2.LEFT.mulf(radius)),
      ],
      color,
    );
  }

  _panel(r, large = false) {
    const cut = large ? 18 : 9;
    let shadow = r.grow(2);
    shadow = shadow.withPosition(shadow.position.withY(shadow.position.y + 4));
    this._plate(shadow, Color.hex('04091259'), Color.hex('04091259'), Color.TRANSPARENT, cut);
    this._plate(r, Color.hex('1b3042fc'), Color.hex('0b1623fc'), BRASS, cut);
    const mid = new Vector2(r.getCenter().x, r.position.y);
    this.drawLine(mid.sub(new Vector2(44, 0)), mid.add(new Vector2(44, 0)), GOLD, 2);
    this._diamond(mid, 5, GOLD);
    if (large) {
      for (const side of [new Vector2(1, 1), new Vector2(-1, 1), new Vector2(1, -1), new Vector2(-1, -1)]) {
        const p = r.getCenter().sub(r.size.mul(side).divf(2));
        this.drawPolyline(
          [
            p.add(side.mul(new Vector2(46, 7))),
            p.add(side.mul(new Vector2(21, 7))),
            p.add(side.mul(new Vector2(7, 21))),
            p.add(side.mul(new Vector2(7, 46))),
          ],
          BRASS,
          1.5,
          true,
        );
        this._diamond(p.add(side.mulf(16)), 3);
      }
    }
  }

  _keycap(value, at, width = 25, color = IVORY) {
    const box = Rect2.xywh(at.x - width / 2, at.y - 11, width, 22);
    this._plate(box, INK, INK, color.fade(0.28), 3);
    this._text(value, at, 15, color, BOLD);
  }

  _button(id, title, box, primary = false, icon = -1, px = 19) {
    this.buttons.set(id, box);
    const over = this.hovered === id;
    let center = box.getCenter();
    if (primary) {
      this._plate(box, over ? Color.hex('d75437') : Color.hex('be3929'), Color.hex('7c1d1b'), GOLD, 11);
      const inset = box.grow(-4);
      this._plate(inset, Color.TRANSPARENT, Color.TRANSPARENT, Color.hex('ffdb9270'), 9);
      for (const side of [-1, 1]) {
        const end = center.add(new Vector2(side * (box.size.x / 2 - 22), 0));
        this._diamond(end, 5);
        this.drawLine(end, end.sub(new Vector2(18 * side, 0)), GOLD, 1.4);
      }
    } else {
      this._plate(box, over ? TILE.lightened(0.09) : TILE, Color.hex('162637'), over ? GOLD : LINE);
    }
    if (icon >= 0) {
      const half = SANS.width(title, px) * 0.5;
      this._icon(icon, center.sub(new Vector2(half + 6, 0)), 22);
      center = center.withX(center.x + 16);
    }
    this._text(title, center, px, primary || over ? IVORY : LIGHT, primary ? BOLD : SANS);
  }

  _sun(center, radius) {
    for (let i = 0; i < 16; i++) {
      const dir = Vector2.fromAngle((i * TAU) / 16);
      const base = center.add(dir.mulf(radius).mulf(0.59));
      const point = center.add(dir.mulf(radius).mulf(i % 2 === 0 ? 1 : 0.8));
      const arm = dir.orthogonal().mulf(radius).mulf(0.09);
      this.drawPolygon([base.sub(arm), point, base.add(arm)], GOLD);
    }
    this.drawCircle(center, radius * 0.5, GOLD, false, 1.6, true);
    this.drawCircle(center, radius * 0.39, IVORY, true, -1, true);
  }
}
