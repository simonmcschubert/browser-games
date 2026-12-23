import { Color, Rect2, Vector2, fposmod, picture } from './engine.js';
import { Battle } from './battle.js';

// Cosmetic only. Settings store the name so adding a type cannot renumber a save.
export const UnitType = { SUN_GATE: 0, BIG_SHADOW: 1, UPROOTED: 2, HOLE_THIEF: 3, SPRINGHEEL: 4 };

const FRAMES = 16;
const STRIDE = [1.5, 1.36, 1.68, 1.56, 1.34];
// Tight, horizontally centred bounds over all 48 poses of each character.
// Skip transparent texels around the figures in both the body and shadow passes.
const CROP = [
  Rect2.xywh(12, 10, 88, 94),
  Rect2.xywh(14, 15, 84, 83),
  Rect2.xywh(5, 4, 102, 101),
  Rect2.xywh(3, 32, 106, 76),
  Rect2.xywh(19, 3, 74, 96),
];
const SIZE = [3.05, 2.42, 3.03, 2.99, 2.94];
const SOLE = [0.77, 0.77, 0.77, 0.77, 0.795];

export class UnitArt {
  static NAMES = ['Sun Gate', 'Big Shadow', 'Uprooted', 'Hole Thief', 'Springheel'];
  static BASES = [
    picture('sun_gate_base.avif', 512, 512),
    picture('big_shadow_base.avif', 512, 512),
    picture('uprooted_base.avif', 512, 512),
    picture('hole_thief_base.avif', 512, 512),
    picture('springheel_base.avif', 512, 512),
  ];
  static SHADE = new Color(0.13, 0.09, 0.35, 0.45);
  static WOLF = picture('wolf.svg', 200, 112);
  // One atlas keeps depth-sorted armies batchable even when factions mix.
  // Each character has three rows, walking, idle and striking, in that order.
  static SPIRITS = picture('spirits.avif', 1792, 1680);
  static HEIGHT = [2.13, 1.6, 2.23, 1.48, 2.34];
  static CELL = 112;

  static fromSetting(value) {
    const index = UnitArt.NAMES.indexOf(value);
    return Math.trunc(index >= 0 ? index : UnitType.SUN_GATE);
  }

  static pose(kind, u, now, alpha) {
    let row = kind * 3;
    let frame = 0;
    const step = u.pos.distanceTo(u.previous);
    // A hit can push neighbours apart in the same tick. Allow for rounding
    // at the separation limit, but switch to walking on a full step.
    if (now - u.struckAt < 0.5 && step <= Battle.SEPARATION + 0.0001) {
      row += 2;
      frame = Math.floor((now - u.struckAt) * FRAMES * 2);
    } else if (step > 0.03) {
      // Interpolate stride distance along with the feet, including partial
      // steps around obstacles. Neighbours start on different legs.
      const distance = u.travel - step * (1 - alpha);
      frame = Math.floor((distance * FRAMES) / STRIDE[kind]) + u.serial * 7;
    } else {
      row += 1;
      frame = Math.floor(now * 10) + u.serial * 7;
    }
    let source = CROP[kind];
    source = source.withPosition(source.position.add(new Vector2(fposmod(frame, FRAMES), row).mulf(UnitArt.CELL)));
    return source;
  }

  static body(kind, pixels) {
    let rect = CROP[kind];
    const scale = (pixels * SIZE[kind]) / UnitArt.CELL;
    rect = rect.withPosition(rect.position.sub(new Vector2(0.5, SOLE[kind]).mulf(UnitArt.CELL)).mulf(scale));
    rect = rect.withSize(rect.size.mulf(scale));
    return rect;
  }

  static portrait(kind) {
    return Rect2.xywh(8 * UnitArt.CELL, kind * 3 * UnitArt.CELL, UnitArt.CELL, UnitArt.CELL);
  }
}
