import {
  BOLD,
  Color,
  Geometry2D,
  Rect2,
  SANS,
  ValueMap,
  Vector2,
  capitalize,
  find,
  held,
  pad,
  round,
  smoothstep,
  sort,
} from './engine.js';
import { Battle, Dispatch } from './battle.js';
import { Battlefield } from './battlefield.js';
import { Conquest } from './conquest.js';
import { FieldAtlas } from './field-atlas.js';
import { Field, Well } from './field.js';
import { ACCENTS, BRASS, GOLD, GameCanvas, INK, IVORY, Icon, LIGHT, LINE, MUTED, TILE } from './game-canvas.js';
import { Build, House, Stat } from './house.js';
import { Territories } from './territories.js';

const EFFECTS = [
  'Increase maximum spirit health.',
  'Spawn new spirits faster.',
  'Shorten the time between strikes.',
  'Deal more damage per strike.',
  'Recover health even in combat.',
  'Raise the chance of double damage.',
];

export class BattleHUD extends GameCanvas {
  static COMMANDS = new Map([
    ['1', ['Send one', 'Send one spirit from home to claim a ring']],
    ['2', ['Send half', 'Send half the spirits at home, rounded up']],
    ['3', ['Send all', 'Send every available spirit at home']],
    ['4', ['All in', 'Send everyone, including ring guards']],
    ['R', ['Regroup', 'Send everyone except one guard per ring']],
    ['C', ['Rally', 'Send future spirits here. Aim at home to reset.']],
    ['X', ['Retreat', 'Bring everyone home and reset the rally point']],
  ]);
  static SEND = new Map([
    ['1', Dispatch.ONE],
    ['2', Dispatch.HALF],
    ['3', Dispatch.HOME],
    ['4', Dispatch.ALL_IN],
    ['R', Dispatch.REGROUP],
  ]);

  game = null;
  board = null;
  notice = '';
  expires = 0;
  minimap = Rect2.ZERO;
  atlas = new FieldAtlas(this);
  pending = '';
  source = Vector2.INF;
  flagBoxes = new ValueMap();
  labelBoxes = [];
  dangerUntil = 0;
  raidsExpanded = false;
  hudPanels = [];
  deck = Rect2.ZERO;
  resources = Rect2.ZERO;
  mapFrame = Rect2.ZERO;

  canTarget(point) {
    if (this.minimap.hasPoint(point)) {
      return true;
    }
    for (const rect of this.hudPanels) {
      if (rect.hasPoint(point)) {
        return false;
      }
    }
    return new Rect2(Vector2.ZERO, this.size).hasPoint(point);
  }

  // F accepts the whole badge and the ground around its pole. Aiming an
  // order uses a smaller radius so nearby ground remains reachable.
  flagAt(pixel, forces, picking = true) {
    if (forces.flags.size === 0 || !this.canTarget(pixel)) {
      return Vector2.INF;
    }
    const mini = this.minimap.hasPoint(pixel);
    const boxes = mini ? this.atlas.flagBoxes : this.flagBoxes;
    let best = picking ? (mini ? 15 : 52) : mini ? 5 : 28;
    let result = Vector2.INF;
    for (const at of forces.flags.keys()) {
      const anchor = mini ? this.minimap.position.add(at.div(Field.SIZE).mul(this.minimap.size)) : this.board.pos(at);
      let distance = pixel.distanceTo(anchor);
      if (boxes.has(at)) {
        const box = boxes.get(at);
        if (box.hasPoint(pixel)) {
          return at;
        }
        if (picking) {
          distance = Math.min(distance, pixel.distanceTo(box.getCenter()));
        }
      }
      if (distance < best) {
        best = distance;
        result = at;
      }
    }
    return result;
  }

  flash(message, seconds = 2) {
    this.notice = message;
    this.expires = this.game.elapsed + seconds;
  }

  _clock() {
    return `${pad(Math.trunc(Math.trunc(this.game.elapsed) / 60))}:${pad(Math.trunc(this.game.elapsed) % 60)}`;
  }

  _bonus(h, stat, extra = 0) {
    const value = h.bonus(stat, extra);
    if (stat === Stat.REGEN) {
      return `${value.toFixed(2)} HP/s`;
    }
    return `${(100 * value).toFixed(2)}%`;
  }

  _hud() {
    const h = this.game.houses[0];
    const forces = this.game instanceof Conquest ? null : this.game.forces();
    this.labelBoxes.length = 0;
    const width = Math.min(1584, this.size.x - 32);
    const left = (this.size.x - width) / 2;
    const bottom = this.size.y - 10;
    this.mapFrame = Rect2.xywh(left, bottom - 198, 264, 198);
    this.minimap = this.mapFrame.grow(-8);
    this.deck = Rect2.xywh(left + 274, bottom - 150, width - 274, 150);
    this.resources = Rect2.xywh(16, 16, 638, 62);
    this.hudPanels = [this.resources, this.mapFrame, this.deck];
    this._resources(h);
    if (this.game instanceof Conquest) {
      const p = this.mouse;
      const at = this.minimap.hasPoint(p)
        ? p.sub(this.minimap.position).div(this.minimap.size).mul(Field.SIZE)
        : this.board.ground.pick(p, this.size);
      this.board.pointedArea =
        this.canTarget(p) && new Rect2(Vector2.ZERO, Field.SIZE).hasPoint(at) ? this.game.territories.nearest(at) : -1;
    }
    this._plate(this.mapFrame, TILE, INK, BRASS, 8);
    this.atlas.draw(this.board, this.minimap, forces, this.source);
    this._mapStatus(h);
    this._plate(this.deck, Color.hex('1b3042fc'), Color.hex('0b1623fc'), BRASS, 9);
    const ordersWidth = round(this.deck.size.x * 0.437);
    const divider = this.deck.position.x + ordersWidth;
    this.drawLine(new Vector2(divider, this.deck.position.y + 12), new Vector2(divider, bottom - 12), LINE);
    if (this.game instanceof Conquest) {
      this._areaOrders(this.game, this.deck.position.add(new Vector2(12, 4)), ordersWidth - 24);
    }
    this._upgrades(h, new Vector2(divider + 12, this.deck.position.y + 4), this.deck.end.x - divider - 24);
    if (this.game instanceof Conquest) {
      this._areaLabels(this.game);
      return;
    }
    this._incoming();
    if (this.game.elapsed < this.dangerUntil) {
      const warning = Rect2.xywh(16, 87, 334, 42);
      this.hudPanels.push(warning);
      this._plate(warning, Color.hex('802d29'), Color.hex('4e1b21'), Color.hex('ffb888'));
      this._icon(Icon.ALERT, warning.position.add(new Vector2(23, 21)), 21);
      this._left('Home under attack   ·   X to retreat', warning.position.add(new Vector2(43, 21)), 16, IVORY, BOLD);
    }
    this._mapLabels();
    const over = this._commandFlags(forces);
    this._orders(this.deck.position.add(new Vector2(12, 4)), ordersWidth - 24, forces, over);
  }

  _resources(h) {
    this._panel(this.resources);
    const at = this.resources.position.add(new Vector2(0, 31));
    this.coin(at.add(new Vector2(31, 0)), 30);
    this._left(String(h.wholeGold()), at.add(new Vector2(56, -11)), 21, GOLD, BOLD);
    this._left(`+${h.income().toFixed(1)}/s`, at.add(new Vector2(56, 12)), 16, GOLD);
    this._icon(Icon.ARMY, at.add(new Vector2(162, 0)), 26, IVORY);
    this._left(`${h.army.length} spirits`, at.add(new Vector2(185, -11)), 19, LIGHT);
    const speed = h.spawnMultiplier();
    let spawn = speed > 0 ? `+${(60 / h.interval()).toFixed(1)}/min` : 'Spawning paused';
    if (speed > 0 && speed < 1) {
      spawn = `Spawn speed ${round(speed * 100)}%`;
    }
    this._left(spawn, at.add(new Vector2(185, 12)), speed < 1 ? 15 : 16, speed < 1 ? GOLD : MUTED);
    if (this.game.territories) {
      this._icon(Icon.FLAG, at.add(new Vector2(351, -12)), 19, IVORY);
      this._left(h.land === 1 ? '1 area' : `${h.land} areas`, at.add(new Vector2(370, -12)), 17, IVORY);
      this._icon(Icon.ARMY, at.add(new Vector2(351, 12)), 19, MUTED);
      this._left(`Limit ${h.armyLimit()}`, at.add(new Vector2(370, 12)), 17, LIGHT);
    } else {
      this._icon(Icon.STONE, at.add(new Vector2(351, -12)), 19, IVORY);
      this._left(`Stone ${Math.ceil(h.hp)}`, at.add(new Vector2(370, -12)), 17, IVORY);
      this._icon(Icon.SHIELD, at.add(new Vector2(351, 12)), 19, Color.hex('90dff4'));
      this._left(`Shield ${Math.ceil(h.shield)}`, at.add(new Vector2(370, 12)), 17, LIGHT);
    }
    this._icon(Icon.TIME, at.add(new Vector2(505, -12)), 18, IVORY);
    this._left(this._clock(), at.add(new Vector2(523, -12)), 18, IVORY, BOLD);
    this._icon(Icon.SHRINE, at.add(new Vector2(505, 12)), 19, MUTED);
    this._left(`${this.game.remaining} standing`, at.add(new Vector2(523, 12)), 17, LIGHT);
    for (const x of [135, 328, 482]) {
      this.drawLine(at.add(new Vector2(x, -14)), at.add(new Vector2(x, 14)), LINE);
    }
    this._button('help', 'Controls', Rect2.xywh(this.size.x - 302, 16, 145, 54), false, Icon.BOOK, 17);
    this._button('pause', 'Pause', Rect2.xywh(this.size.x - 147, 16, 131, 54), false, Icon.PAUSE, 17);
    this.hudPanels.push(this.buttons.get('help'));
    this.hudPanels.push(this.buttons.get('pause'));
  }

  _mapStatus(h) {
    // Keep map intelligence separate from orders, including while aiming.
    let y = this.mapFrame.position.y;
    for (const message of [h.shieldStatus(), this.atlas.hint]) {
      if (message === '') {
        continue;
      }
      y -= 42;
      const width = SANS.width(message, 17) + 32;
      const box = Rect2.xywh(this.mapFrame.position.x, y, Math.max(this.mapFrame.size.x, width), 36);
      this.hudPanels.push(box);
      this._plate(box, TILE, INK, BRASS);
      this._text(message, box.getCenter(), 17, message === this.atlas.hint ? IVORY : GOLD);
    }
  }

  _orders(at, width, forces, over) {
    const row = at.add(new Vector2(width / 2, 13));
    if (this.pending !== '') {
      this._text(
        `${BattleHUD.COMMANDS.get(this.pending)[0]}   ·   Click a destination   ·   Esc cancels`,
        row,
        17,
        GOLD,
        BOLD,
      );
    } else if (!this.source.eq(Vector2.INF)) {
      const flag = forces.flags.get(this.source);
      let info = 'Flag lost   ·   Tab to switch   ·   Esc for home';
      if (flag && flag.ready.length === 0) {
        info = 'Guard stays here   ·   Tab to switch   ·   Esc for home';
      } else if (flag) {
        const rival = find(this.game.field.homes, this.source);
        let name = this.game.field.wellAt(this.source) ? 'Ring' : 'Flag';
        if (rival > 0) {
          name = `Rival ${rival + 1}`;
        }
        info = `${name}   ·   ${flag.ready.length} ready`;
        if (flag.guarded) {
          info += '   ·   1 guard';
        }
        info += '   ·   1–3 send   ·   Esc cancels';
      }
      this._text(info, row, 16, GOLD, BOLD);
    } else if (this.game.elapsed < this.expires) {
      this._text(this.notice, row, 17, GOLD, BOLD);
    } else if (BattleHUD.COMMANDS.has(this.hovered)) {
      this._text(BattleHUD.COMMANDS.get(this.hovered)[1], row, 17, IVORY);
    } else if (forces.flags.size === 0 && this.notice === '' && this.game.elapsed < 5) {
      this._text('Point at a gold ring and press 1 to send a spirit', row, 17, GOLD, BOLD);
    } else {
      if (forces.flags.size === 0) {
        this._left('Orders', at.add(new Vector2(2, 13)), 19, IVORY, BOLD);
      } else if (!over.eq(Vector2.INF)) {
        this._left(
          `F  Pick flag (${forces.flags.get(over).count()})   ·   Tab  Cycle`,
          at.add(new Vector2(2, 13)),
          16,
          FieldAtlas.FLAG_COLOR,
          BOLD,
        );
      } else {
        this._left('F  Pick flag    ·    Tab  Cycle', at.add(new Vector2(2, 13)), 16, IVORY, BOLD);
      }
      this._right(`${forces.home.length} ready at home`, at.add(new Vector2(width - 2, 13)), 16, MUTED);
    }
    const step = (width + 6) / 4;
    const keys = ['1', '2', '3', '4', 'R', 'C', 'X', 'home'];
    for (let index = 0; index < keys.length; index++) {
      const id = keys[index];
      const box = new Rect2(
        at.add(new Vector2((index % 4) * step, 30 + Math.trunc(index / 4) * 56)),
        new Vector2(step - 6, 51),
      );
      this.buttons.set(id, box);
      const active =
        this.pending === id || (this.pending === '' && !this.source.eq(Vector2.INF) && ['1', '2', '3'].includes(id));
      let bg = active ? Color.hex('75412b') : TILE;
      if (this.hovered === id) {
        bg = bg.lightened(0.1);
      }
      this._plate(
        box,
        bg,
        active ? Color.hex('45251b') : INK,
        active || this.hovered === id ? GOLD : Color.hex('ffffff20'),
        4,
      );
      const home = id === 'home';
      const w = home ? 58 : 25;
      const p = box.position.add(new Vector2(10, 15));
      this._keycap(home ? 'Space' : id, p.add(new Vector2(Math.trunc(w / 2), 0)), w, !home ? GOLD : MUTED);
      const title = home ? 'Home' : BattleHUD.COMMANDS.get(id)[0];
      let count = -1;
      if (BattleHUD.SEND.has(id)) {
        count = forces.group(BattleHUD.SEND.get(id), this.source).length;
        this._right(String(count), p.add(new Vector2(box.size.x - 22, 0)), 19, count ? IVORY : MUTED, BOLD);
      } else {
        const icon = new Map([
          ['C', Icon.FLAG],
          ['X', Icon.RECALL],
          ['home', Icon.HOME],
        ]).get(id);
        this._icon(icon, p.add(new Vector2(box.size.x - 31, 0)), 20, id === 'X' ? Color.hex('ff9880') : IVORY);
      }
      this._text(title, box.getCenter().add(new Vector2(0, 10)), 17, count !== 0 ? LIGHT : MUTED);
    }
  }

  _upgrades(h, at, width) {
    const manual = h.build === Build.MANUAL;
    const amount = manual && held.has('Shift') ? House.BATCH : 1;
    const upcoming = h.nextStat();
    this._left('Upgrades', at.add(new Vector2(2, 13)), 19, IVORY, BOLD);
    this._left(`Lv ${h.totalLevels()}`, at.add(new Vector2(108, 13)), 16, MUTED);
    let status = 'Auto-buy off   ·   Shift + click buys up to five';
    if (!manual) {
      status = `${capitalize(Object.keys(Build)[h.build])}   ·   ${h.oneOff >= 0 ? 'Once' : 'Next'} ${House.STATS[upcoming]}`;
    }
    this._right(status, at.add(new Vector2(width, 13)), 16, manual ? MUTED : GOLD);
    const step = (width + 6) / 6;
    for (let i = 0; i < 6; i++) {
      const id = 'buy' + String(i);
      const count = h.affordable(i, amount);
      const box = new Rect2(at.add(new Vector2(step * i, 30)), new Vector2(step - 6, 70));
      this.buttons.set(id, box);
      const point = box.getCenter();
      const tone = ACCENTS[i];
      const edge =
        i === upcoming || this.hovered === id
          ? GOLD
          : h.priorities.includes(i)
            ? tone.fade(0.64)
            : Color.hex('ffffff20');
      const bg = this.hovered === id ? Color.hex('304454') : TILE;
      this._plate(box, bg.lerp(tone, count ? 0.09 : 0.02), INK, edge, 5);
      this._icon(i, point.add(new Vector2(-16, -18)), 27, tone);
      this._left(String(h.levels[i]), point.add(new Vector2(7, -18)), 18, IVORY, BOLD);
      this._text(i === Stat.REGEN ? 'Regen' : House.STATS[i], point.add(new Vector2(0, 5)), 16);
      this.coin(point.add(new Vector2(-13, 24)), 16, count ? 1 : 0.75);
      this._left(String(h.cost(i, Math.max(count, 1))), point.add(new Vector2(0, 24)), 16, count ? GOLD : MUTED, BOLD);
      if (upcoming === i) {
        this._diamond(new Vector2(point.x, box.position.y), 5);
      }
    }
    this._buildButtons(h.build, at.add(new Vector2(0, 105)), width);
    if (this.hovered.startsWith('buy') || this.hovered.startsWith('build')) {
      this._info(h, Number(this.hovered.slice(-1)), amount);
    }
  }

  _buildButtons(selected, at, width) {
    const names = Object.keys(Build);
    const widths = [];
    let padding = width + 4;
    for (let i = 0; i < names.length; i++) {
      names[i] = capitalize(names[i]);
      const w = SANS.width(names[i], 16);
      widths.push(w);
      padding -= w;
    }
    let x = 0;
    for (let i = 0; i < names.length; i++) {
      const id = 'build' + String(i);
      const left = round(x);
      x += widths[i] + padding / names.length;
      const box = new Rect2(at.add(new Vector2(left, 0)), new Vector2(round(x) - left - 4, 32));
      this.buttons.set(id, box);
      const active = selected === i;
      const bg = this.hovered === id ? Color.hex('415e72') : TILE;
      this._plate(
        box,
        active ? GOLD : bg,
        active ? Color.hex('dbab60') : bg.darkened(0.24),
        active ? IVORY : Color.hex('ffffff20'),
        4,
      );
      this._text(names[i], box.getCenter(), 16, active ? INK : LIGHT, active ? BOLD : SANS);
    }
  }

  _info(h, index, amount) {
    const purchase = this.hovered.startsWith('buy');
    const x = Math.min(this.buttons.get(this.hovered).getCenter().x, this.deck.end.x - 212);
    const box = Rect2.xywh(x - 212, this.deck.position.y - 154, 424, 142);
    this.hudPanels.push(box);
    this._panel(box);
    const p = box.position.add(new Vector2(22, 28));
    if (purchase) {
      const count = Math.max(1, h.affordable(index, amount));
      this._icon(index, p.add(new Vector2(12, 0)), 27, ACCENTS[index]);
      this._left(House.STATS[index], p.add(new Vector2(36, 0)), 21, IVORY, BOLD);
      this._keycap(`Alt + ${index + 1}`, p.add(new Vector2(341, 0)), 82);
      this._left(EFFECTS[index], p.add(new Vector2(0, 32)), 17, MUTED);
      this._left(
        `${this._bonus(h, index)}   →   ${this._bonus(h, index, count)}`,
        p.add(new Vector2(0, 61)),
        19,
        LIGHT,
      );
      let action = `Buy ${count} for ${h.cost(index, count)} gold`;
      if (h.build !== Build.MANUAL) {
        action = h.oneOff === index ? 'Cancel queued purchase' : 'Buy once, then resume auto-buy';
      } else if (h.wholeGold() < h.price(index)) {
        action = `Need ${h.price(index) - h.wholeGold()} more gold`;
      }
      this._left(action, p.add(new Vector2(0, 90)), 17, GOLD);
    } else {
      this._left('Auto-buy   ·   ' + capitalize(Object.keys(Build)[index]), p, 21, IVORY, BOLD);
      let hint = 'Lowest level first. Ties follow this order.';
      if (index === Build.MANUAL) {
        hint = 'Stop auto-buy and keep your levels.';
      } else if (index === Build.CUSTOM) {
        hint = 'Pause to choose your own upgrade order.';
      }
      this._left(hint, p.add(new Vector2(0, 36)), 17, MUTED);
      if (index === Build.MANUAL || index === Build.CUSTOM) {
        this._left(
          index === Build.MANUAL ? 'Shift + click buys up to five.' : 'Apply to repeat the cycle.',
          p.add(new Vector2(0, 79)),
          17,
          GOLD,
        );
      } else {
        const order = House.PRESETS.get(index);
        const spacing = Math.min(128, 384 / order.length);
        for (let i = 0; i < order.length; i++) {
          const slot = p.add(new Vector2(190 + spacing * (i + 0.5 - order.length / 2), 72));
          this._icon(order[i], slot, 32, ACCENTS[order[i]]);
          const label = ['Health', 'Spawn', 'Attack', 'Damage', 'Regen', 'Crit'][order[i]];
          this._text(label, slot.add(new Vector2(0, 26)), 14, LIGHT);
          if (i < order.length - 1) {
            this._icon(Icon.ARROW, slot.add(new Vector2(spacing / 2, 0)), 16, MUTED);
          }
        }
      }
    }
  }

  _incoming() {
    if (this.game.incoming.size <= 4) {
      this.raidsExpanded = false;
    }
    if (this.game.incoming.size === 0) {
      return;
    }
    const teams = [...this.game.incoming.keys()];
    sort(teams, (a, b) => this.game.incoming.get(a).eta < this.game.incoming.get(b).eta);
    // Four lines fit without covering a flank. Keep every raid on the minimap.
    const many = teams.length > 4;
    const shown = many && !this.raidsExpanded ? 3 : teams.length;
    const at = new Vector2(this.size.x - 302, 82);
    const box = new Rect2(at, new Vector2(286, 45 + shown * 32 + (many ? 41 : 0)));
    this.hudPanels.push(box);
    this._plate(box, Color.hex('4a242cfa'), Color.hex('211d2bfa'), Color.hex('f09b6d'));
    this._icon(Icon.ALERT, at.add(new Vector2(24, 22)), 19, Color.hex('ffbb84'));
    this._left('Incoming', at.add(new Vector2(42, 22)), 17, IVORY, BOLD);
    this._right('Arrival', at.add(new Vector2(269, 22)), 15, IVORY);
    this.drawLine(at.add(new Vector2(15, 39)), at.add(new Vector2(270, 39)), LINE);
    for (let i = 0; i < shown; i++) {
      const team = teams[i];
      const wave = this.game.incoming.get(team);
      const row = at.add(new Vector2(0, 57 + i * 32));
      this._diamond(row.add(new Vector2(23, 0)), 7, Battlefield.PALETTE[team].lightened(0.18));
      this._left(`Rival ${team + 1}`, row.add(new Vector2(40, 0)), 16, LIGHT);
      this._icon(Icon.ARMY, row.add(new Vector2(118, 0)), 18, MUTED);
      this._left(String(wave.count), row.add(new Vector2(134, 0)), 16);
      this._right(wave.eta <= 0 ? 'At home' : `~${Math.ceil(wave.eta)}s`, row.add(new Vector2(269, 0)), 17, GOLD, BOLD);
    }
    if (many) {
      const row = at.add(new Vector2(0, 62 + shown * 32));
      let count = 0;
      for (let i = this.raidsExpanded ? 0 : shown; i < teams.length; i++) {
        count += this.game.incoming.get(teams[i]).count;
      }
      this.buttons.set('raids', box);
      const foot = new Rect2(row.add(new Vector2(8, -18)), new Vector2(270, 36));
      this._plate(
        foot,
        this.hovered === 'raids' ? Color.hex('68483e') : Color.hex('423139'),
        Color.hex('342530'),
        LINE,
        4,
      );
      const label = this.raidsExpanded ? `${teams.length} raids` : `${teams.length - shown} more`;
      this._left(label, row.add(new Vector2(18, 0)), 16, IVORY);
      this._icon(Icon.ARMY, row.add(new Vector2(118, 0)), 18, MUTED);
      this._left(String(count), row.add(new Vector2(134, 0)), 16);
      this._right(this.raidsExpanded ? 'Collapse' : 'Show all', row.add(new Vector2(246, 0)), 16, GOLD, BOLD);
      const tip = row.add(new Vector2(260, 0));
      const dy = this.raidsExpanded ? -3 : 3;
      this.drawPolyline(
        [tip.add(new Vector2(-6, -dy)), tip.add(new Vector2(0, dy)), tip.add(new Vector2(6, -dy))],
        GOLD,
        2,
        true,
      );
    }
  }

  _commandFlags(forces) {
    this.flagBoxes.clear();
    for (const at of forces.flags.keys()) {
      const p = this.board.pos(at);
      if (!this.canTarget(p) || this.minimap.hasPoint(p)) {
        continue;
      }
      // Keep badges clear of the fight, income labels and other flags.
      const span = find(this.game.field.homes, at) >= 0 || this.game.field.wellAt(at) ? 108 : 50;
      for (const offset of [
        new Vector2(span, -56),
        new Vector2(-span, -56),
        new Vector2(span, 46),
        new Vector2(-span, 46),
      ]) {
        const box = new Rect2(p.add(offset).sub(new Vector2(33, 16)).round(), new Vector2(66, 32));
        if (this._labelOpacity(box) < 0.8 || this.labelBoxes.some(r => r.intersects(box.grow(3)))) {
          continue;
        }
        this.flagBoxes.set(at, box);
        this.labelBoxes.push(box);
        break;
      }
    }
    const over = this.flagAt(this.mouse, forces);
    if (!over.eq(Vector2.INF) && !over.eq(this.source) && this.minimap.hasPoint(this.mouse)) {
      const anchor = this.minimap.position.add(over.div(Field.SIZE).mul(this.minimap.size));
      this.drawCircle(anchor, 11, FieldAtlas.FLAG_COLOR, false, 1.5, true);
    }
    for (const at of this.flagBoxes.keys()) {
      const p = this.board.pos(at);
      const box = this.flagBoxes.get(at);
      const center = box.getCenter();
      const color = at.eq(this.source) ? GOLD : FieldAtlas.FLAG_COLOR;
      const tip = center.sub(new Vector2(Math.sign(center.x - p.x) * 28, 0));
      this.drawLine(p, tip, INK, 4, true);
      this.drawLine(p, tip, color, 1.8, true);
      this.drawCircle(p, 5, INK, true, -1, true);
      this.drawCircle(p, 3, color, true, -1, true);
      if (at.eq(this.source) || at.eq(over)) {
        this._plate(box.grow(3), INK, INK, color, 6);
        this.drawCircle(p, 14, color, false, 2, true);
      }
      const bg = at.eq(this.source) ? color : INK;
      this._plate(box, bg, bg, color, 5);
      this._icon(Icon.FLAG, center.add(new Vector2(-18, 0)), 21, at.eq(this.source) ? INK : color);
      this._text(
        String(forces.flags.get(at).count()),
        center.add(new Vector2(10, 0)),
        17,
        at.eq(this.source) ? INK : IVORY,
        BOLD,
      );
    }
    return over;
  }

  // Place world labels after the panels so they respect this frame's layout.
  _mapLabels() {
    for (const h of this.game.houses) {
      if (h.hp <= 0) {
        continue;
      }
      const title = h.id === 0 ? 'Home' : `${h.id + 1}  ·  ${House.STYLES[h.style]}`;
      this._banner(this.board.bannerPosition(h), title, Battlefield.PALETTE[h.id], h);
    }
    for (const well of this.game.field.wells) {
      const ring = this.board.rings.get(well);
      if (well.owner === Well.EMPTY && ring.middle < this.game.elapsed) {
        this._reward(
          this.board.pos(well.center),
          this.board.wellLabel(well),
          this.game.elapsed + Battle.DT * this.board.alpha,
        );
        continue;
      }
      const dir = ring.side.eq(Vector2.ZERO) ? Vector2.UP : ring.side;
      const anchor = this.board.pos(well.center.add(dir.mulf(Field.WELL_RADIUS))).add(new Vector2(0, dir.y * 16));
      let label = this.board.wellLabel(well);
      if (well.owner >= 0) {
        label = (well.owner === 0 ? 'Yours  ·  ' : `Rival ${well.owner + 1}  ·  `) + label;
      }
      this._banner(anchor, label, Battlefield.wellColor(well), null, ring);
    }
  }

  _reward(center, caption, time = 0) {
    // Keep the rate visible when just the coin passes under a panel, or vice versa.
    const fade = this._labelOpacity(new Rect2(center.sub(new Vector2(17, 33)), new Vector2(34, 38)));
    if (fade > 0) {
      this.coin(center.sub(new Vector2(0, 14 + 2 * Math.sin(time * 4))), 34, fade);
    }
    this._banner(center.add(new Vector2(0, 21)), caption, Battlefield.WELL_GOLD);
  }

  // Fade near the viewport and panel edges instead of clipping the text.
  _labelOpacity(box) {
    const margin = box.position.min(this.size.sub(box.end));
    // A screen edge needs less breathing room than another panel.
    let gap = Math.min(margin.x, margin.y) * 2;
    for (const panel of this.hudPanels) {
      if (gap <= 6) {
        return 0;
      }
      const distance = panel.position.sub(box.end).max(box.position.sub(panel.end));
      gap = Math.min(gap, Math.max(distance.x, distance.y));
    }
    return smoothstep(6, 22, gap);
  }

  _banner(at, label, color, h = null, ring = null) {
    if (!new Rect2(Vector2.ZERO, this.size).hasPoint(at)) {
      return;
    }
    const font = SANS;
    let half = Math.ceil(font.width(label, 16) / 2) + 16;
    const recharge = h && h.id !== 0 && h.shield < House.MAX_SHIELD;
    if (h) {
      half = Math.max(half, 59);
    } else if (ring && ring.counts.size === 2) {
      half += 46;
    }
    if (ring) {
      at = at.withX(at.x + ring.side.x * (half + 6));
    }
    const bounds = new Rect2(at.sub(new Vector2(half, 15)), new Vector2(2 * half, recharge ? 56 : 34));
    let fade = this._labelOpacity(bounds);
    if (fade === 0) {
      return;
    }
    this.labelBoxes.push(bounds);
    if (ring && ring.side.eq(Vector2.ZERO)) {
      fade *= 0.3;
    }
    const shape = [
      at.add(new Vector2(-half, 0)),
      at.add(new Vector2(12 - half, -14)),
      at.add(new Vector2(half - 12, -14)),
      at.add(new Vector2(half, 0)),
      at.add(new Vector2(half - 12, 14)),
      at.add(new Vector2(12 - half, 14)),
      at.add(new Vector2(-half, 0)),
    ];
    this.drawPolygon(shape.slice(0, 6), Battlefield.INK.fade(fade));
    this.drawPolyline(shape, BRASS.fade(fade), 1.5, true);
    this.drawText(font, at.add(new Vector2(-half, 5)), label, 'center', half * 2, 16, IVORY.fade(fade));
    const contested = ring && ring.counts.size >= 2;
    let bar = Rect2.xywh(at.x - half + 11, at.y + 11, half * 2 - 22, h || contested ? 6 : 3);
    this.drawRect(bar.grow(1), Battlefield.INK.fade(fade));
    if (contested) {
      this._contest(at, bar, ring.counts, fade);
      return;
    }
    if (h) {
      bar = bar.withSize(bar.size.withX(bar.size.x * (h.hp / House.MAX_HP)));
    }
    this.drawRect(bar, color.fade(fade));
    if (recharge) {
      const origin = at.add(new Vector2(-100, 35));
      this.drawText(font, origin, h.shieldStatus(), 'center', 200, 14, INK.fade(fade), 5);
      this.drawText(font, origin, h.shieldStatus(), 'center', 200, 14, GOLD.fade(fade));
    }
  }

  // The strip shows actual spirits inside the ring, not an estimate of victory.
  _contest(at, bar, counts, fade) {
    const teams = [...counts.keys()];
    sort(teams);
    let total = 0;
    for (const team of teams) {
      total += counts.get(team);
    }
    let x = bar.position.x;
    for (const team of teams) {
      const color = Battlefield.PALETTE[team].fade(fade);
      const width = (bar.size.x * counts.get(team)) / total;
      this.drawRect(Rect2.xywh(x, bar.position.y, width, bar.size.y), color);
      x += width;
      if (teams.length === 2) {
        const side = team === teams[0] ? -1 : 1;
        this._diamond(at.add(new Vector2(side * 86, 0)), 6, color);
        this._text(String(counts.get(team)), at.add(new Vector2(side * 64, 0)), 16, LIGHT.fade(fade), BOLD);
      }
    }
  }

  _areaOrders(sim, at, width) {
    const ready = sim.readyCount();
    this._left('Area Control', at.add(new Vector2(2, 13)), 19, IVORY, BOLD);
    this._right(
      `${sim.selected.length} selected   ·   ${ready} ready`,
      at.add(new Vector2(width, 13)),
      16,
      ready ? GOLD : MUTED,
    );
    const step = (width + 6) / 3;
    for (let i = 0; i < 3; i++) {
      const box = new Rect2(at.add(new Vector2(step * i, 32)), new Vector2(step - 6, 52));
      const active = i === 1 && ready > 0;
      this._plate(box, active ? Color.hex('824031') : TILE, INK, active ? GOLD : LINE, 5);
      this._keycap(['Q', 'E', 'R'][i], box.position.add(new Vector2(24, 26)), 26, GOLD);
      this._left(['Select', 'Send', 'All in'][i], box.position.add(new Vector2(47, 26)), 17, IVORY, BOLD);
      if (i > 0) {
        this._right(String(i === 1 ? ready : sim.houses[0].army.length), box.end.sub(new Vector2(10, 26)), 17, GOLD);
      }
    }
    let hint = sim.houses[0].land
      ? 'Point at your area and press Q to select it.'
      : 'No land left. Use R to retake an area.';
    if (sim.selected.length > 0) {
      hint = 'Q toggles areas. Point at a destination and press E.';
    }
    if (sim.elapsed < this.expires) {
      hint = this.notice;
    }
    this._left(hint, at.add(new Vector2(2, 104)), 16, IVORY);
    let detail = 'Space over the minimap jumps to that spot.';
    if (this.board.pointedArea >= 0) {
      const a = sim.territories.areas[this.board.pointedArea];
      detail = `Area ${a.id + 1}   ·   `;
      if (a.owner === 0) {
        const me = sim.houses[0];
        detail += `${a.stationed(0)} stationed   ·   `;
        detail +=
          me.spawnMultiplier() > 0
            ? `Recruit in ${((1 - a.spawn) * me.interval() * me.land).toFixed(1)}s`
            : 'Recruitment paused';
      } else {
        detail += a.owner < 0 ? 'Neutral' : `Rival ${a.owner + 1}`;
        if (a.troops.size === 0) {
          detail += '   ·   Empty';
        } else if (a.troops.size === 1) {
          const n = a.count([...a.troops.keys()][0]);
          detail += n === 1 ? '   ·   1 spirit' : `   ·   ${n} spirits`;
        } else {
          detail += '   ·   Contested';
        }
      }
    }
    this._left(detail, at.add(new Vector2(2, 129)), 16, GOLD);
  }

  // Try both sides of the formation so the capture clock doesn't cover
  // arriving spirits. Keep the label inside the area it describes.
  _areaLabelBox(center, width, a, placed) {
    const pixels = this.size.x / this.board.ground.zoomWidth;
    let best = Rect2.ZERO;
    let fewest = Infinity;
    for (const offset of [
      new Vector2(0, 4.3),
      new Vector2(0, -5),
      new Vector2(-4.4, 0),
      new Vector2(4.4, 0),
      Vector2.ZERO,
    ]) {
      const at = center.add(offset.mulf(pixels));
      const box = new Rect2(at.sub(new Vector2(width / 2, 15)), new Vector2(width, 30));
      if (this._labelOpacity(box) < 0.4 || placed.some(other => box.grow(6).intersects(other))) {
        continue;
      }
      if (!Geometry2D.isPointInPolygon(this.board.ground.pick(at, this.size), a.polygon)) {
        continue;
      }
      let crowd = 0;
      for (const team of a.troops.keys()) {
        for (const u of a.troops.get(team)) {
          if (box.grow(pixels).hasPoint(this.board.pos(u.pos).add(Vector2.UP.mulf(pixels).mulf(0.8)))) {
            crowd += 1;
          }
        }
      }
      if (crowd < fewest) {
        fewest = crowd;
        best = box;
      }
      if (!crowd) {
        break;
      }
    }
    return best;
  }

  _areaLabels(sim) {
    const placed = [];
    for (const a of sim.territories.areas) {
      if (a.owner < 0 && a.troops.size === 0 && a.id !== this.board.pointedArea) {
        continue;
      }
      const point = this.board.pos(a.center);
      const selected = sim.selected.includes(a.id);
      let owner = a.owner < 0 ? 'Neutral' : a.owner === 0 ? 'Yours' : `Rival ${a.owner + 1}`;
      if (selected) {
        owner = 'Selected';
      }
      if (a.troops.size > 1) {
        owner = 'Fighting';
      } else if (a.claimant >= 0) {
        owner = `Taking  ${(Territories.CAPTURE_TIME - a.progress).toFixed(1)}s`;
      }
      const teams = [...a.troops.keys()];
      sort(teams);
      let width = 140 + 54 * Math.max(0, teams.length - 1);
      if (a.claimant >= 0 && teams.length === 1) {
        width += 32;
      }
      const box = this._areaLabelBox(point, width, a, placed);
      if (!box.hasArea()) {
        continue;
      }
      placed.push(box);
      const color = a.owner >= 0 ? Battlefield.PALETTE[a.owner] : BRASS;
      this._plate(box, Battlefield.INK, INK, selected ? GOLD : color, 8);
      this._left(owner, box.position.add(new Vector2(10, 15)), 16, IVORY, BOLD);
      for (let i = 0; i < teams.length; i++) {
        const team = teams[i];
        const p = box.end.sub(new Vector2(47 + 54 * (teams.length - 1 - i), 15));
        this._diamond(p, 6, Battlefield.PALETTE[team]);
        this._left(String(a.count(team)), p.add(new Vector2(10, 0)), 15, LIGHT, BOLD);
      }
      if (a.claimant >= 0 || a.owner === 0) {
        const ratio = a.claimant >= 0 ? a.progress / Territories.CAPTURE_TIME : a.spawn;
        let bar = Rect2.xywh(box.position.x + 7, box.end.y - 1, width - 14, 4);
        this.drawRect(bar.grow(1), INK);
        bar = bar.withSize(bar.size.withX(bar.size.x * ratio));
        this.drawRect(bar, a.claimant >= 0 ? Battlefield.PALETTE[a.claimant] : GOLD);
      }
    }
  }
}
