import {
  BOLD,
  Color,
  Profile,
  Rect2,
  SANS,
  SERIF,
  Vector2,
  capitalize,
  clamp,
  fposmod,
  host,
  picture,
} from './engine.js';
import { BattleHUD } from './battle-hud.js';
import { Battle, Difficulty } from './battle.js';
import { Density } from './field.js';
import { ACCENTS, BRASS, GOLD, INK, IVORY, Icon, LIGHT, LINE, MUTED, TILE } from './game-canvas.js';
import { House } from './house.js';
import { UnitArt, UnitType } from './unit-art.js';

export const Mode = { TITLE: 0, PLAY: 1, PAUSE: 2, HELP: 3, RESULTS: 4, SETTINGS: 5, CUSTOM: 6 };

const BATTLE_CURSOR = picture('battle_cursor.svg', 64, 64);
const COVER = picture('salt_flats.avif', 1536, 1024);
const WORDMARK = picture('wordmark.svg', 1948, 246);

export class GameUI extends BattleHUD {
  static GUIDE_TABS = ['First battle', 'Commands', 'Economy'];

  #mode = Mode.TITLE;
  previousMode = Mode.TITLE;
  guide = 0;
  profile = new Profile();
  settingsPath = 'user://settings.cfg'; // a changed name would lose everyone's settings
  unitType = UnitType.SUN_GATE;
  #bots = 9;
  #difficulty = Difficulty.NORMAL;
  #terrain = Density.MEDIUM;
  sound = true;
  areaControl = false;
  picks = [];
  result = '';

  get mode() {
    return this.#mode;
  }

  set mode(value) {
    this.#mode = value;
    this.source = Vector2.INF;
    this.buttons.clear();
    this.hovered = '';
    this.guide = 0;
  }

  get bots() {
    return this.#bots;
  }

  set bots(value) {
    this.#bots = clamp(value, 1, 11);
  }

  get difficulty() {
    return this.#difficulty;
  }

  set difficulty(value) {
    this.#difficulty = clamp(value, Difficulty.VERY_EASY, Difficulty.VERY_HARD);
  }

  get terrain() {
    return this.#terrain;
  }

  set terrain(value) {
    this.#terrain = clamp(value, Density.LOW, Density.HIGH);
  }

  _ready() {
    this.full = true;
    host.cursor(BATTLE_CURSOR, new Vector2(26, 26));
    this.profile.load(this.settingsPath);
    this.unitType = UnitArt.fromSetting(this.profile.get('settings', 'unit_type', ''));
    this.bots = this.profile.get('settings', 'bots', this.bots);
    this.difficulty = this.profile.get('settings', 'difficulty', this.difficulty);
    this.terrain = this.profile.get('settings', 'terrain', this.terrain);
    this.sound = this.profile.get('settings', 'sound', true);
    this.areaControl = this.profile.get('settings', 'area_control', false);
  }

  save() {
    this.profile.set('settings', 'unit_type', UnitArt.NAMES[this.unitType]);
    this.profile.set('settings', 'bots', this.bots);
    this.profile.set('settings', 'difficulty', this.difficulty);
    this.profile.set('settings', 'terrain', this.terrain);
    this.profile.set('settings', 'sound', this.sound);
    this.profile.set('settings', 'area_control', this.areaControl);
    this.profile.save(this.settingsPath);
  }

  finish() {
    const win = this.game.houses[0].hp > 0;
    this.result = win ? 'Victory' : 'Defeat';
    const { kills } = this.game.houses[0];
    for (const [key, increment] of Object.entries({ matches: 1, wins: Number(win), kills })) {
      this.profile.set('stats', key, this.profile.get('stats', key, 0) + increment);
    }
    this.save();
    this.mode = Mode.RESULTS;
  }

  _process(_delta) {
    const mouse = this.mouse;
    this.hovered = this.hit(mouse);
    if (this.hovered !== '') {
      this.cursor = 'pointer';
    } else if (this.mode === Mode.PLAY && this.canTarget(mouse)) {
      this.cursor = 'crosshair';
    } else {
      this.cursor = 'default';
    }
  }

  _draw() {
    this.buttons.clear();
    this.hudPanels.length = 0;
    if (this.mode === Mode.PLAY) {
      this._hud();
      return;
    }
    if (!this.game) {
      this._cover();
    }
    if (this.mode !== Mode.TITLE) {
      this.drawRect(new Rect2(Vector2.ZERO, this.size), Color.hex('050e1cc7'));
    }
    switch (this.mode) {
      case Mode.TITLE:
        this._title();
        break;
      case Mode.HELP:
        this._help();
        break;
      case Mode.SETTINGS:
        this._settings();
        break;
      case Mode.CUSTOM:
        this._customBuild();
        break;
      default:
        this._matchMenu();
    }
  }

  _cover() {
    const ratio = Math.max(this.size.x / COVER.width, this.size.y / COVER.height);
    const extent = COVER.size.mulf(ratio);
    this.drawPicture(COVER, new Rect2(this.size.sub(extent).divf(2), extent));
    if (this.mode !== Mode.TITLE) {
      return;
    }
    this.drawPicture(
      this._wash(Color.hex('061323f5'), Color.hex('0a1c3600')),
      Rect2.xywh(0, 0, this.size.x, this.size.y * 0.49),
    );
    this.drawPicture(
      this._wash(Color.hex('06132300'), Color.hex('071220fd')),
      Rect2.xywh(0, this.size.y * 0.53, this.size.x, this.size.y * 0.47),
    );
    // Drifting flecks of sunlight over the flats. Independent of the simulation RNG.
    const t = performance.now() * 0.001;
    for (let i = 0; i < 50; i++) {
      const p = new Vector2(
        fposmod(i * 137.1 + t * 9, this.size.x),
        this.size.y * (0.78 - fposmod(i * 0.43 + t * 0.043, 0.5)),
      );
      this.drawCircle(p, 1 + (i % 3) * 0.6, IVORY.fade(0.35 + 0.33 * Math.sin(i + t * 2)), true, -1, true);
    }
  }

  _title() {
    const x = this.size.x / 2;
    const sun = new Vector2(x, this.size.y * 0.07);
    this._sun(sun, 38);
    for (const side of [-1, 1]) {
      const dir = new Vector2(side, 0);
      this.drawLine(sun.add(dir.mulf(48)), sun.add(dir.mulf(152)), GOLD, 1.3);
      this._diamond(sun.add(dir.mulf(156)), 4);
    }
    const mark = Rect2.xywh(x - 468, sun.y + 40, 936, 121);
    let shade = mark;
    shade = shade.withPosition(shade.position.withY(shade.position.y + 5));
    this.drawPicture(WORDMARK, shade, Color.hex('14142bd4'));
    this.drawPicture(WORDMARK, mark);
    const slogan = new Vector2(x, mark.end.y + 26);
    const goal = this.areaControl ? 'Conquer the salt flats, area by area' : 'Be the last sanctuary standing';
    this.drawText(SANS, slogan.add(new Vector2(-320, 7)), goal, 'center', 640, 23, Color.hex('13203794'), 5);
    this._text(goal, slogan, 23, IVORY, BOLD);
    const row = new Vector2(x - 432, this.size.y - 334);
    for (let i = 0; i < 2; i++) {
      const id = i ? 'areas' : 'classic';
      const active = this.areaControl === !!i;
      const box = new Rect2(row.add(new Vector2(158 + 276 * i, -68)), new Vector2(272, 54));
      this.buttons.set(id, box);
      this._plate(
        box,
        active ? GOLD : TILE,
        active ? Color.hex('d9a25d') : INK,
        active || this.hovered === id ? IVORY : BRASS,
      );
      const color = active ? INK : IVORY;
      this._icon(i ? Icon.FLAG : Icon.SHRINE, box.getCenter().add(new Vector2(-87, 0)), 25, color);
      this._text(i ? 'Area Control' : 'Classic', box.getCenter().add(new Vector2(12, 0)), 22, color, BOLD);
    }
    this._panel(new Rect2(row, new Vector2(864, 104)));
    this._stepper(row, 'Rivals', String(this.bots), 'minus', 'plus', Icon.ARMY, this.bots > 1, this.bots < 11);
    this._stepper(
      row.add(new Vector2(288, 0)),
      'Terrain',
      capitalize(Object.keys(Density)[this.terrain]),
      'less_terrain',
      'more_terrain',
      Icon.TERRAIN,
      this.terrain > 0,
      this.terrain < 2,
    );
    this._stepper(
      row.add(new Vector2(576, 0)),
      'Difficulty',
      capitalize(Object.keys(Difficulty)[this.difficulty]),
      'easier',
      'harder',
      Icon.BATTLE,
      this.difficulty > 0,
      this.difficulty < 4,
    );
    for (const offset of [288, 576]) {
      this.drawLine(row.add(new Vector2(offset, 18)), row.add(new Vector2(offset, 86)), LINE);
    }
    let hint = this._difficultyHint();
    if (['less_terrain', 'more_terrain'].includes(this.hovered)) {
      hint = this.areaControl
        ? 'Higher terrain closes more borders with lakes and ridges.'
        : 'Higher terrain adds more lakes and mountain passes.';
    }
    this._text(hint, new Vector2(x, row.y + 130), 17, LIGHT);
    this._button('primary', 'Begin battle', Rect2.xywh(x - 205, this.size.y - 174, 410, 70), true, -1, 26);
    const links = ['help', 'settings', 'quit'];
    for (let i = 0; i < 3; i++) {
      const at = new Vector2(x + (i - 1) * 204, this.size.y - 54);
      const id = links[i];
      this.buttons.set(id, new Rect2(at.sub(new Vector2(94, 24)), new Vector2(188, 48)));
      const label = ['How to play', 'Settings', 'Quit'][i];
      const w = SANS.width(label, 20);
      this._icon([Icon.BOOK, Icon.SETTINGS, Icon.EXIT][i], at.sub(new Vector2(w / 2 + 6, 0)), 24);
      this._text(label, at.add(new Vector2(18, 0)), 20, this.hovered === id ? GOLD : LIGHT);
      if (i < 2) {
        this._diamond(at.add(new Vector2(102, 0)), 3, BRASS);
      }
    }
  }

  _difficultyHint() {
    let hint = this.areaControl
      ? `${Math.max(12, 4 * (this.bots + 1))} areas`
      : `You recruit ${House.SPIRITS_PER_MINUTE}/min`;
    const pace = Battle.ORDER_INTERVAL[this.difficulty];
    hint += `   ·   Rivals start at ${Battle.BOT_SPIRITS_PER_MINUTE[this.difficulty]} spirits/min and plan every ${pace.x}–${pace.y}s`;
    const opening = Battle.ATTACK_AFTER[this.difficulty];
    if (opening > 0) {
      hint += this.areaControl ? `   ·   Neutral targets for ${opening}s` : `   ·   No raids for ${opening}s`;
    }
    return hint;
  }

  _stepper(at, label, value, less, more, icon, canLess, canMore) {
    const caption = label.toUpperCase();
    const half = BOLD.width(caption, 15) / 2;
    this._icon(icon, at.add(new Vector2(139 - half, 29)), 20);
    this._text(caption, at.add(new Vector2(158, 29)), 15, GOLD, BOLD);
    this._text(value, at.add(new Vector2(144, 67)), 27, LIGHT, SERIF);
    for (const side of [-1, 1]) {
      const id = side > 0 ? more : less;
      const point = at.add(new Vector2(144 + side * 108, 62));
      const enabled = side > 0 ? canMore : canLess;
      if (enabled) {
        this.buttons.set(id, new Rect2(point.sub(new Vector2(25, 33)), new Vector2(50, 66)));
      }
      if (this.hovered === id) {
        this.drawCircle(point, 21, Color.hex('ffffff1c'), true, -1, true);
      }
      const tip = point.add(new Vector2(side * 3, 0));
      this.drawPolyline(
        [tip.sub(new Vector2(side * 8, 9)), tip, tip.sub(new Vector2(side * 8, -9))],
        enabled ? GOLD : Color.hex('ffffff3d'),
        2.6,
        true,
      );
    }
  }

  _matchMenu() {
    const paused = this.mode === Mode.PAUSE;
    const c = this.size.divf(2);
    const at = c.sub(new Vector2(292, 300));
    this._panel(new Rect2(at, new Vector2(584, 600)), true);
    const title = paused ? 'Paused' : this.result;
    if (paused) {
      this._icon(Icon.PAUSE, at.add(new Vector2(292, 46)), 32);
    } else {
      this._icon(this.result === 'Victory' ? Icon.CUP : Icon.SHIELD, at.add(new Vector2(292, 46)), 40);
    }
    this._text(title, at.add(new Vector2(292, 103)), 52, IVORY, SERIF);
    const modeLabel = this.areaControl ? 'Area Control   ·   ' : '';
    this._text(
      modeLabel + capitalize(Object.keys(Difficulty)[this.difficulty]) + ' difficulty',
      at.add(new Vector2(292, 154)),
      18,
      MUTED,
    );
    const h = this.game.houses[0];
    const rank = this.result === 'Victory' ? 1 : this.game.remaining + 1;
    const labels = ['Time', paused ? 'Standing' : 'Rank', 'Kills'];
    const values = [
      this._clock(),
      `${paused ? this.game.remaining : rank} / ${this.game.houses.length}`,
      String(h.kills),
    ];
    for (let i = 0; i < 3; i++) {
      const slot = at.add(new Vector2(122 + i * 170, 205));
      this._text(labels[i].toUpperCase(), slot, 15, GOLD, BOLD);
      this._text(values[i], slot.add(new Vector2(0, 35)), 25, LIGHT);
      if (i < 2) {
        this.drawLine(slot.add(new Vector2(85, -6)), slot.add(new Vector2(85, 44)), LINE);
      }
    }
    this._button(
      'primary',
      paused ? 'Resume' : 'Play again',
      new Rect2(at.add(new Vector2(58, 282)), new Vector2(468, 66)),
      true,
      -1,
      23,
    );
    this._button(
      'help',
      'How to play',
      new Rect2(at.add(new Vector2(58, 362)), new Vector2(228, 54)),
      false,
      Icon.BOOK,
    );
    this._button(
      'settings',
      'Settings',
      new Rect2(at.add(new Vector2(298, 362)), new Vector2(228, 54)),
      false,
      Icon.SETTINGS,
    );
    this._button(
      'quit',
      paused ? 'End match' : 'Main menu',
      new Rect2(at.add(new Vector2(58, 430)), new Vector2(468, 54)),
    );
    this.drawLine(at.add(new Vector2(58, 514)), at.add(new Vector2(526, 514)), LINE);
    const totals = `Battles  ${this.profile.get('stats', 'matches', 0)}     ·     Wins  ${this.profile.get('stats', 'wins', 0)}     ·     Kills  ${this.profile.get('stats', 'kills', 0)}`;
    this._text(totals, at.add(new Vector2(292, 554)), 17, MUTED);
  }

  _heading(title, center) {
    const half = SERIF.width(title, 42) / 2;
    this._text(title, center, 42, IVORY, SERIF);
    for (const side of [-1, 1]) {
      const p = center.add(new Vector2(side * (half + 24), 0));
      this._diamond(p, 5);
      this.drawLine(p, p.add(new Vector2(side * 76, 0)), BRASS);
    }
  }

  _unitChoice(i, box) {
    const id = 'unit_' + UnitArt.NAMES[i];
    const chosen = i === this.unitType;
    const over = this.hovered === id;
    this.buttons.set(id, box);
    const center = box.getCenter();
    const sky = new Rect2(box.position, new Vector2(box.size.x, box.size.y - 50));
    const origins = [
      new Vector2(485, 226),
      new Vector2(765, 245),
      new Vector2(1130, 190),
      new Vector2(310, 312),
      new Vector2(820, 230),
    ];
    this.drawPart(COVER, sky, new Rect2(origins[i], sky.size.mulf(2)));
    this.drawPicture(this._wash(Color.hex('1d305272'), Color.hex('ffe2b79e')), sky);
    const lift = over ? -5 : 0;
    const base = new Rect2(center.add(new Vector2(-66, -103 + lift)), new Vector2(149, 149));
    let unit = new Rect2(center.add(new Vector2(-84, -19 + lift)), new Vector2(80, 80));
    this.drawPicture(UnitArt.BASES[i], base);
    if (i === UnitType.BIG_SHADOW) {
      this.drawPicture(
        UnitArt.WOLF,
        new Rect2(unit.position.add(new Vector2(-4, 34)), new Vector2(90, 47)),
        UnitArt.SHADE,
      );
      unit = unit.grow(-13);
      unit = unit.withPosition(unit.position.add(new Vector2(24, -14)));
    }
    this.drawPart(UnitArt.SPIRITS, unit.grow(12), UnitArt.portrait(i));
    this.drawRect(Rect2.xywh(box.position.x, box.end.y - 50, box.size.x, 50), chosen ? Color.hex('883424') : TILE);
    this._text(UnitArt.NAMES[i], new Vector2(center.x, box.end.y - 25), 20, chosen ? IVORY : LIGHT, BOLD);
    this.drawRect(box, chosen || over ? GOLD : LINE, false, chosen ? 3 : 1);
    if (chosen) {
      const p = box.position.add(new Vector2(24, 24));
      this.drawCircle(p, 16, Color.hex('8e241c'), true, -1, true);
      this.drawCircle(p, 16, GOLD, false, 1.7, true);
      this._icon(Icon.CHECK, p, 19, IVORY);
    }
  }

  _toggle(id, label, active, icon, at) {
    const box = new Rect2(at, new Vector2(495, 74));
    this.buttons.set(id, box);
    this._plate(
      box,
      id === this.hovered ? TILE : Color.hex('192c3d'),
      Color.hex('142334'),
      id === this.hovered ? GOLD : LINE,
    );
    this._icon(icon, at.add(new Vector2(38, 37)), 26);
    this._left(label, at.add(new Vector2(68, 37)), 20);
    this._right(active ? 'On' : 'Off', at.add(new Vector2(390, 37)), 18, active ? IVORY : MUTED);
    const knob = at.add(new Vector2(439, 37));
    this.drawLine(
      knob.sub(new Vector2(15, 0)),
      knob.add(new Vector2(15, 0)),
      active ? GOLD : Color.hex('526272'),
      27,
      true,
    );
    for (const side of [-1, 1]) {
      this.drawCircle(knob.add(new Vector2(side * 15, 0)), 13.5, active ? GOLD : Color.hex('526272'), true, -1, true);
    }
    this.drawCircle(knob.add(new Vector2(active ? 15 : -15, 0)), 10, active ? INK : LIGHT, true, -1, true);
  }

  _settings() {
    const at = this.size.divf(2).sub(new Vector2(557, 328));
    this._panel(new Rect2(at, new Vector2(1114, 656)), true);
    this._heading('Settings', at.add(new Vector2(557, 67)));
    this._left('Unit type', at.add(new Vector2(54, 141)), 25, IVORY, SERIF);
    this._right(
      'Changes your spirits and sanctuary. All five play the same.',
      at.add(new Vector2(1060, 141)),
      17,
      MUTED,
    );
    for (let i = 0; i < UnitArt.NAMES.length; i++) {
      this._unitChoice(i, new Rect2(at.add(new Vector2(54 + i * 204, 173)), new Vector2(190, 240)));
    }
    this._toggle('sound', 'Sound effects', this.sound, Icon.SOUND, at.add(new Vector2(54, 441)));
    this._toggle('fullscreen', 'Fullscreen', host.isFull(), Icon.DISPLAY, at.add(new Vector2(565, 441)));
    this._button('back', 'Back', new Rect2(at.add(new Vector2(407, 553)), new Vector2(300, 58)), true);
  }

  _tabs(at) {
    for (let i = 0; i < GameUI.GUIDE_TABS.length; i++) {
      const box = new Rect2(at.add(new Vector2(308 * i, 0)), new Vector2(300, 54));
      const id = 'guide' + String(i);
      this.buttons.set(id, box);
      this._plate(box, this.guide === i || this.hovered === id ? TILE : INK, INK, this.guide === i ? GOLD : LINE);
      this._text(GameUI.GUIDE_TABS[i], box.getCenter(), 20, this.guide === i ? GOLD : LIGHT, BOLD);
    }
  }

  _lesson(i, box) {
    const center = box.getCenter();
    this._plate(box, TILE, Color.hex('111e2c'), LINE, 10);
    const p = center.sub(new Vector2(0, 84));
    this.drawCircle(p, 100, Color.hex('f6c1770d'), true, -1, true);
    this.drawCircle(p, 90, Color.hex('ffcc7c42'), false, 1, true);
    if (i === 0) {
      this.drawPicture(UnitArt.BASES[this.unitType], new Rect2(p.sub(new Vector2(85, 92)), new Vector2(170, 170)));
    } else if (i === 1) {
      this.setTransform(p, 0, new Vector2(1, 0.64));
      this.drawCircle(Vector2.ZERO, 74, Color.hex('f6c46635'), true, -1, true);
      this.drawCircle(Vector2.ZERO, 74, GOLD, false, 3, true);
      this.setTransform(Vector2.ZERO);
      this._reward(p, `+${House.WELL_INCOME[0].toFixed(1)}/s`);
      for (const side of [-1, 1]) {
        this._diamond(p.add(new Vector2(side * 74, 0)), 7);
      }
    } else {
      const kind = this.unitType;
      for (let j = 0; j < 3; j++) {
        const width = j === 2 ? 116 : 78;
        const offset = [new Vector2(-55, -20), new Vector2(54, -20), new Vector2(0, 23)][j];
        const rect = new Rect2(p.add(offset).sub(Vector2.ONE.mulf(width).divf(2)), Vector2.ONE.mulf(width));
        this.drawPart(UnitArt.SPIRITS, rect.grow(11), UnitArt.portrait(kind));
      }
    }
    this._text(['Defend home', 'Claim gold', 'Break their stone'][i], center.add(new Vector2(0, 57)), 25, IVORY, SERIF);
    const tips = [
      ['Your red sanctuary spawns', 'spirits. Keep some home', 'to fend off raids.'],
      ['Point at a ring and press 1.', 'Leave a spirit there to earn', 'gold for army upgrades.'],
      ['Point at a rival and press 3', 'to send everyone at home.', 'Be the last sanctuary standing.'],
    ];
    for (let j = 0; j < 3; j++) {
      this._text(tips[i][j], center.add(new Vector2(0, 110 + 28 * j)), 17, LIGHT);
    }
  }

  _reference(at, heading, rows) {
    this._left(heading, at, 25, IVORY, SERIF);
    for (let i = 0; i < rows.length; i++) {
      const p = at.add(new Vector2(0, 48 + 47 * i));
      this.drawLine(p.sub(new Vector2(0, 23)), p.add(new Vector2(482, -23)), LINE);
      this._left(rows[i][0], p, 17, GOLD, BOLD);
      this._left(rows[i][1], p.add(new Vector2(144, 0)), 17, LIGHT);
    }
  }

  _help() {
    const at = this.size.divf(2).sub(new Vector2(557, 383));
    this._panel(new Rect2(at, new Vector2(1114, 766)), true);
    this._heading('How to play', at.add(new Vector2(557, 62)));
    this._tabs(at.add(new Vector2(99, 112)));
    const left = at.add(new Vector2(52, 220));
    const right = at.add(new Vector2(580, 220));
    if (this.areaControl) {
      this._areaHelp(left, right);
      this._button('back', 'Back', new Rect2(at.add(new Vector2(407, 668)), new Vector2(300, 58)), true);
      return;
    }
    switch (this.guide) {
      case 0:
        for (let i = 0; i < 3; i++) {
          this._lesson(i, new Rect2(at.add(new Vector2(52 + 342 * i, 195)), new Vector2(326, 440)));
        }
        break;
      case 1:
        this._reference(left, 'Point and send', [
          ['1   Send one', 'One spirit from home or a flag'],
          ['2   Send half', 'Half the ready spirits, rounded up'],
          ['3   Send all', 'Everyone ready at home or a flag'],
          ['4   All in', 'Everyone, including ring guards'],
          ['R   Regroup', 'Leave one guard per occupied ring'],
          ['C   Rally', 'New spirits go here. Aim home to reset.'],
          ['X   Retreat', 'Return now and reset rally'],
          ['Split forces', 'Press 2, then 3 at a second target'],
        ]);
        this._reference(right, 'Command flags', [
          ['F   Pick flag', 'Point at a flag on the field or minimap'],
          ['Tab   Cycle', 'Keep aiming and switch groups'],
          ['1–3   Send', 'Aim to send from the gold flag'],
          ['After sending', 'Use home again. Rings keep a guard.'],
          ['WASD / Space', 'Pan / return to your sanctuary'],
          ['Minimap', 'Drag to pan. Hover for details.'],
          ['Esc', 'Cancel a command or pause / resume'],
          ['F11', 'Toggle fullscreen'],
        ]);
        break;
      case 2:
        this._reference(left, 'Gold and upgrades', [
          ['Income', '1 gold/s from your sanctuary'],
          ['First four rings', '+0.5, 0.4, 0.3 and 0.2 gold/s'],
          ['Contested', 'Pays nobody until one army remains'],
          ['Stone damage', 'Share 30 gold per sanctuary'],
          ['Price', '6 gold, then +1 every five levels'],
          ['Click / Alt + 1–6', 'Buy a level or override auto-buy'],
          ['Shift + click', 'Buy up to five levels in Manual'],
          ['Auto-buy', 'Pick a build or set a custom order'],
        ]);
        this._reference(right, 'On the battlefield', [
          ['Shields', 'Candles recharge after 15s of peace'],
          ['Stone', 'Lost health never recovers'],
          ['Spawn speed', 'Slows above 150, stops at 200'],
          ['Upgrade gains', 'Diminish after 60 levels per stat'],
          ['Lakes / ridges', 'Block movement and sight'],
          ['Raid timers', 'Estimate arrival before any fights'],
          ['Rival diamonds', 'Dots show 1–8, 9–16 or 17+ guards'],
          ['Ring markers', 'A check is yours. Swords mean a fight.'],
        ]);
        break;
    }
    this._button('back', 'Back', new Rect2(at.add(new Vector2(407, 668)), new Vector2(300, 58)), true);
  }

  _areaHelp(left, right) {
    switch (this.guide) {
      case 0:
        this._reference(left, 'Take the map', [
          ['Start', 'Your five spirits guard one red area.'],
          ['Choose', 'Point at your area and press Q.'],
          ['Expand', 'Point at neutral land and press E.'],
          ['Capture', 'Hold it alone for three seconds.'],
          ['Recruit', 'Owned areas spawn even when empty.'],
          ['Borders', 'Cross at the marked passages.'],
          ['Terrain', 'Lakes and ridges close a border.'],
          ['Win', 'Eliminate every rival army.'],
        ]);
        this._reference(right, 'Time your attack', [
          ['Contact', 'Enemies in one area always fight.'],
          ['Reinforce', 'No one leaves until the fight ends.'],
          ['Contested', 'Combat pauses capture progress.'],
          ['Watch out', 'Defenders spawn until you take over.'],
          ['Wipeout', 'Lose all attackers and progress resets.'],
          ['Survival', 'Lose all land and you can still fight.'],
          ['Elimination', 'Lose both land and your last spirit.'],
          ['Victory', 'The last army claims the whole map.'],
        ]);
        break;
      case 1:
        this._reference(left, 'Point and press', [
          ['Q   Select', 'Toggle one or more source areas.'],
          ['E   Send', 'Send stationed spirits to the pointer.'],
          ['R   All in', 'Redirect your entire army.'],
          ['Selection', 'Sending clears your selection.'],
          ['WASD', 'Pan the camera.'],
          ['Space', 'Jump to the pointer on the minimap.'],
          ['Off minimap', 'Space returns to your start.'],
          ['Esc / F11', 'Pause or resume / toggle fullscreen'],
        ]);
        this._reference(right, 'On the march', [
          ['Both maps', 'Hover and press a key. No clicks.'],
          ['Passing troops', 'Keep marching unless you press R.'],
          ['New recruits', 'Stay behind until ordered.'],
          ['Routes', 'Cross as few borders as possible.'],
          ['Ties', 'Prefer friendly land, then distance.'],
          ['Fighters', 'Finish combat and capture first.'],
          ['En route', 'Capture each area and continue.'],
          ['Arrows', 'Show the next border crossing.'],
        ]);
        break;
      case 2:
        this._reference(left, 'Army upgrades', [
          ['Income', '1 gold per second at any size'],
          ['Upgrades', 'Apply to every area and spirit.'],
          ['Price', '6 gold, then +1 every five levels'],
          ['Click / Alt + 1–6', 'Buy a level or override auto-buy'],
          ['Shift + click', 'Buy up to five levels in Manual'],
          ['Auto-buy', 'Pick a build or set a custom order'],
        ]);
        this._reference(right, 'Local recruitment', [
          ['1 area', '12 spirits/min, army limit 100'],
          ['4 areas', '24 spirits/min, army limit 200'],
          ['16 areas', '48 spirits/min, army limit 400'],
          ['Production', 'Shared equally across your areas.'],
          ['Slowdown', 'Begins at 75% of your army limit.'],
          ['Over the limit', 'Keep survivors. Recruitment pauses.'],
          ['Capture', 'The new owner starts a fresh timer.'],
          ['Timers', 'Only your own timers are visible.'],
        ]);
        break;
    }
  }

  _customBuild() {
    const at = this.size.divf(2).sub(new Vector2(416, 304));
    this._panel(new Rect2(at, new Vector2(832, 608)), true);
    this._heading('Custom build', at.add(new Vector2(416, 68)));
    this._text('Pick upgrades in order. Click again to remove one.', at.add(new Vector2(416, 125)), 19, MUTED);
    for (let i = 0; i < House.STATS.length; i++) {
      const box = new Rect2(
        at.add(new Vector2(52 + 246 * (i % 3), 166 + 132 * Math.trunc(i / 3))),
        new Vector2(236, 120),
      );
      const slot = this.picks.indexOf(i);
      const id = 'pick' + String(i);
      this.buttons.set(id, box);
      this._plate(box, slot >= 0 ? Color.hex('624730') : TILE, INK, this.hovered === id || slot >= 0 ? GOLD : LINE);
      this._icon(i, box.getCenter().sub(new Vector2(0, 18)), 42, ACCENTS[i]);
      this._text(House.STATS[i], box.getCenter().add(new Vector2(0, 30)), 20);
      if (slot >= 0) {
        const p = box.position.add(new Vector2(27, 27));
        this.drawCircle(p, 15, GOLD, true, -1, true);
        this._text(String(slot + 1), p, 18, INK, BOLD);
      }
    }
    this._text('Auto-buy spends available gold and repeats this order.', at.add(new Vector2(416, 463)), 18, GOLD);
    this._button('cancel_build', 'Cancel', new Rect2(at.add(new Vector2(52, 504)), new Vector2(354, 60)));
    const apply = new Rect2(at.add(new Vector2(426, 504)), new Vector2(354, 60));
    if (this.picks.length === 0) {
      this._plate(apply, INK, INK, LINE);
      this._text('Pick at least one', apply.getCenter(), 18, MUTED);
    } else {
      this._button('apply_build', 'Apply', apply, true);
    }
  }
}
