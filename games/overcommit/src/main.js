import {
  Control,
  KeyInput,
  MoveInput,
  PressInput,
  Rect2,
  Vector2,
  find,
  fposmod,
  held,
  host,
  randi,
  remove,
  sort,
} from './engine.js';
import { BattleHUD } from './battle-hud.js';
import { Battle } from './battle.js';
import { Battlefield } from './battlefield.js';
import { Conquest } from './conquest.js';
import { Field } from './field.js';
import { Build, House } from './house.js';
import { GameUI, Mode } from './interface.js';
import { Sounds } from './sounds.js';
import { UnitArt } from './unit-art.js';

export class Main extends Control {
  ui = new GameUI();
  sounds = new Sounds();
  board = null;
  game = null;
  remainder = 0;
  panning = false;

  _ready() {
    this.addChild(this.ui);
    this.sounds.enabled = this.ui.sound;
  }

  start() {
    this._clear();
    if (this.ui.areaControl) {
      this.game = new Conquest(this.ui.bots + 1, randi(), false, this.ui.difficulty, this.ui.terrain);
    } else {
      this.game = new Battle(this.ui.bots + 1, randi(), false, this.ui.difficulty, this.ui.terrain);
    }
    this.board = new Battlefield();
    this.addChild(this.board, 0);
    this.board.unitType = this.ui.unitType;
    this.board.start(this.game);
    this.ui.board = this.board;
    this.ui.game = this.game;
    this.ui.mode = Mode.PLAY;
    this.ui.notice = '';
    this.ui.expires = 0;
    this.game.fallen.connect(team => this._fallen(team));
    this.game.warning.connect(() => this._warning());
    this.game.struck.connect((...hit) => this._soundHit(...hit));
    this.sounds.play(220);
  }

  _warning() {
    this.ui.dangerUntil = this.game.elapsed + 4;
    this.sounds.play(147, -7);
  }

  _fallen(team) {
    this.ui.flash(this.game instanceof Conquest ? `Army ${team + 1} eliminated` : `Sanctuary ${team + 1} has fallen`);
    this.sounds.play(120 + 13 * team);
  }

  _soundHit(at, _to, _team, critical) {
    if (new Rect2(Vector2.ZERO, this.size).hasPoint(this.board.pos(at))) {
      this.sounds.play(critical ? 880 : 660, -22, true);
    }
  }

  _clear() {
    if (this.board) {
      this.board.free();
    }
    this.board = null;
    this.game = null;
    this.ui.board = null;
    this.ui.game = null;
    this.ui.dangerUntil = 0;
    this.ui.raidsExpanded = false;
    this.ui.pending = '';
    this.panning = false;
    this.remainder = 0;
  }

  _process(delta) {
    if (this.ui.mode !== Mode.PLAY) {
      return;
    }
    const pan = new Vector2(
      Number(held.has('D')) - Number(held.has('A')),
      Number(held.has('S')) - Number(held.has('W')),
    );
    const camera = this.board.ground;
    camera.view(
      camera.focus.add(pan.normalized().mulf(delta).mulf(camera.zoomWidth).mulf(0.72)),
      camera.zoomWidth,
      this.size,
    );
    this.remainder += Math.min(delta, 0.5);
    while (this.remainder >= Battle.DT) {
      this.remainder -= Battle.DT;
      this.game.tick();
      if (this.game.ended) {
        this.ui.pending = '';
        this.ui.finish();
        break;
      }
    }
    this.board.refresh(this.remainder / Battle.DT);
  }

  _input(event) {
    if (event instanceof KeyInput && !event.repeat) {
      this._key(event);
    } else if (event instanceof PressInput) {
      this._mouse(event);
    } else if (event instanceof MoveInput && this.panning && this.ui.mode === Mode.PLAY) {
      this._focus(this._mapPoint(event.position));
    }
  }

  _key(event) {
    const key = event.key;
    if (key === 'F11') {
      this._action('fullscreen');
    } else if (key === 'Escape') {
      switch (this.ui.mode) {
        case Mode.PLAY:
          if (this.ui.pending !== '' || !this.ui.source.eq(Vector2.INF)) {
            this.ui.pending = '';
            this.ui.source = Vector2.INF;
            this.ui.flash('Sending from home', 1);
          } else {
            this._action('pause');
          }
          break;
        case Mode.CUSTOM:
          this._action('cancel_build');
          break;
        case Mode.PAUSE:
          this._action('primary');
          break;
        case Mode.HELP:
        case Mode.SETTINGS:
          this._action('back');
          break;
        case Mode.TITLE:
        case Mode.RESULTS:
          this._action('quit');
          break;
      }
    } else if (key === 'Enter' && [Mode.TITLE, Mode.PAUSE, Mode.RESULTS].includes(this.ui.mode)) {
      this._action('primary');
    } else if (this.ui.mode === Mode.HELP && ['Left', 'Right', 'Tab'].includes(key)) {
      const back = key === 'Left' || (key === 'Tab' && event.shift);
      this.ui.guide = fposmod(this.ui.guide + (back ? -1 : 1), GameUI.GUIDE_TABS.length);
    } else if (this.ui.mode === Mode.PLAY) {
      if (event.alt && !event.shift && /^[1-6]$/.test(key)) {
        this._action('buy' + (key - 1));
        return;
      }
      if (event.alt || event.shift) {
        return;
      }
      if (key === 'Space') {
        const p = this.mouse;
        if (this.game instanceof Conquest && this.ui.minimap.hasPoint(p)) {
          this._focus(this._mapPoint(p));
        } else {
          this._action('home');
        }
      } else if (this.game instanceof Conquest) {
        if (['Q', 'E', 'R'].includes(key)) {
          this._command(this.mouse, key);
        }
      } else if (key === 'F' || key === 'Tab') {
        this._chooseFlag(key === 'Tab');
      } else if (key === 'X') {
        this._action('X');
      } else if (BattleHUD.COMMANDS.has(key)) {
        this._command(this.mouse, key);
      }
    }
  }

  _chooseFlag(cycle) {
    const forces = this.game.forces();
    let target = Vector2.INF;
    if (cycle) {
      // Keep the pointer and camera on the destination while browsing sources.
      const choices = [];
      for (const at of forces.flags.keys()) {
        if (!(forces.flags.get(at).ready.length === 0)) {
          choices.push(at);
        }
      }
      sort(choices);
      if (choices.length > 0) {
        target = choices[(find(choices, this.ui.source) + 1) % choices.length];
      }
    } else {
      target = this.ui.flagAt(this.mouse, forces);
    }
    if (target.eq(Vector2.INF)) {
      this.ui.flash(cycle ? 'No flags ready' : 'Point at a flag or press Tab', 1.2);
      return;
    }
    this.ui.pending = '';
    this.ui.source = target;
    this.ui.expires = 0;
    this.sounds.play(392, -20);
  }

  _action(id, shift = false) {
    switch (id) {
      case 'primary':
        if (this.ui.mode === Mode.PAUSE) {
          this.ui.mode = Mode.PLAY;
        } else {
          this.start();
        }
        break;
      case 'pause':
        this.ui.mode = Mode.PAUSE;
        break;
      case 'quit':
        if (this.ui.mode === Mode.TITLE) {
          host.leave();
        } else {
          this._clear();
          this.ui.mode = Mode.TITLE;
        }
        break;
      case 'help':
      case 'settings':
        this.ui.previousMode = this.ui.mode;
        this.ui.mode = id === 'help' ? Mode.HELP : Mode.SETTINGS;
        if (id === 'help' && this.ui.previousMode === Mode.PLAY) {
          this.ui.guide = 1;
        }
        break;
      case 'back':
        this.ui.mode = this.ui.previousMode;
        break;
      case 'classic':
      case 'areas':
        this.ui.areaControl = id === 'areas';
        this.ui.save();
        break;
      case 'plus':
      case 'minus':
        this.ui.bots += id === 'plus' ? 1 : -1;
        this.ui.save();
        break;
      case 'easier':
      case 'harder':
        this.ui.difficulty += id === 'harder' ? 1 : -1;
        this.ui.save();
        break;
      case 'less_terrain':
      case 'more_terrain':
        this.ui.terrain += id === 'more_terrain' ? 1 : -1;
        this.ui.save();
        break;
      case 'sound':
        this.ui.sound = !this.ui.sound;
        this.sounds.enabled = this.ui.sound;
        this.sounds.play(440);
        this.ui.save();
        break;
      case 'fullscreen':
        host.fullscreen(!host.isFull());
        break;
      case 'home':
        this._focus(this.game.houses[0].home);
        break;
      case 'raids':
        this.ui.raidsExpanded = !this.ui.raidsExpanded;
        break;
      case 'X':
        this.ui.pending = '';
        this.ui.source = Vector2.INF;
        this.board.orderTime = -1;
        this.game.recallAll(this.game.houses[0]);
        this.sounds.play(294);
        this.ui.flash('Returning home   ·   Rally reset');
        break;
      case 'cancel_build':
        this.ui.mode = Mode.PLAY;
        break;
      case 'apply_build':
        this.game.houses[0].setBuild(Build.CUSTOM, this.ui.picks);
        this.ui.mode = Mode.PLAY;
        break;
      default:
        if (id.startsWith('unit_')) {
          this.ui.unitType = UnitArt.fromSetting(id.replace('unit_', ''));
          if (this.board) {
            this.board.unitType = this.ui.unitType;
            this.board.refresh(this.board.alpha);
          }
          this.ui.save();
        } else if (BattleHUD.COMMANDS.has(id)) {
          this.ui.pending = this.ui.pending === id ? '' : id;
        } else if (id.startsWith('guide')) {
          this.ui.guide = Number(id.slice(-1));
        } else if (id.startsWith('build')) {
          const choice = Number(id.slice(-1));
          if (choice === Build.CUSTOM) {
            this.ui.picks = this.game.houses[0].custom.slice();
            this.ui.mode = Mode.CUSTOM;
          } else {
            this.game.houses[0].setBuild(choice);
          }
        } else if (id.startsWith('pick')) {
          const stat = Number(id.slice(-1));
          if (this.ui.picks.includes(stat)) {
            remove(this.ui.picks, stat);
          } else {
            this.ui.picks.push(stat);
          }
        } else if (id.startsWith('buy')) {
          const stat = Number(id.slice(-1));
          const h = this.game.houses[0];
          if (h.build !== Build.MANUAL) {
            h.oneOff = h.oneOff === stat ? -1 : stat;
            h.autoBuy();
          } else if (h.buy(stat, shift ? House.BATCH : 1)) {
            this.sounds.play(784);
          } else {
            this.ui.flash(`Need ${h.price(stat)} gold for ${House.STATS[stat]}`, 1.2);
          }
        }
    }
    if (this.ui.mode !== Mode.PLAY) {
      this.panning = false;
      this.ui.pending = '';
    }
  }

  _focus(at) {
    this.board.ground.view(at, this.board.ground.zoomWidth, this.size);
  }

  _mapPoint(pixel) {
    return pixel.sub(this.ui.minimap.position).div(this.ui.minimap.size).mul(Field.SIZE);
  }

  _mouse(event) {
    const p = event.position;
    if (event.button !== 0) {
      return;
    }
    if (!event.pressed) {
      this.panning = false;
      return;
    }
    const button = this.ui.hit(p);
    if (button !== '') {
      this._action(button, event.shift);
    } else if (this.ui.mode === Mode.PLAY) {
      if (this.ui.pending !== '') {
        this._command(p, this.ui.pending);
      } else if (this.ui.minimap.hasPoint(p)) {
        this.panning = true;
        this._focus(this._mapPoint(p));
      }
    }
  }

  // An overlapping flag must not intercept an order aimed at a landmark.
  _classicTarget(pixel, at, mini) {
    for (const h of this.game.houses) {
      if (h.hp > 0 && (mini ? at.distanceTo(h.home) < 3.5 : this.board.onBase(h, pixel))) {
        return h.home;
      }
    }
    at = this.game.field.openPoint(at);
    const well = this.game.field.wellAt(at);
    if (well) {
      return well.center;
    }
    const flag = this.ui.flagAt(pixel, this.game.forces(), false);
    return flag.eq(Vector2.INF) ? at : flag;
  }

  _command(pixel, id) {
    if (!this.ui.canTarget(pixel)) {
      return;
    }
    this.ui.pending = '';
    const mini = this.ui.minimap.hasPoint(pixel);
    let at = mini ? this._mapPoint(pixel) : this.board.ground.pick(pixel, this.size);
    if (this.game instanceof Conquest) {
      if (new Rect2(Vector2.ZERO, Field.SIZE).hasPoint(at)) {
        this._areaCommand(this.game, this.game.territories.nearest(at), id);
      }
      return;
    }
    const source = this.ui.source;
    this.ui.source = Vector2.INF;
    at = this._classicTarget(pixel, at, mini);
    if (id === 'C') {
      const me = this.game.houses[0];
      me.rally = at.distanceTo(me.home) < 3.5 ? me.home : at;
      this.ui.flash(me.rally.eq(me.home) ? 'Rally at home' : 'Rally point set');
    } else {
      const sent = this.game.dispatch(BattleHUD.SEND.get(id), at, source);
      if (sent === 0) {
        this.board.orderTime = -1;
        if (!source.eq(Vector2.INF) && ['1', '2', '3'].includes(id)) {
          this.ui.flash('No spirits ready at that flag', 1.5);
        } else {
          this.ui.flash('No spirits available for ' + BattleHUD.COMMANDS.get(id)[0], 1.5);
        }
        return;
      }
      this.ui.flash(`${BattleHUD.COMMANDS.get(id)[0]}   ·   ${sent} sent`, 1.2);
    }
    this.board.orderAt = at;
    this.board.orderTime = this.game.elapsed;
    this.sounds.play(524, -20);
  }

  _areaCommand(sim, target, id) {
    if (id === 'Q') {
      sim.toggleSource(target);
      this.ui.expires = 0;
      this.sounds.play(440, -22);
      return;
    }
    const sent = sim.send(target, id === 'R');
    if (!sent) {
      this.ui.flash(id === 'E' ? 'Select an area with stationed spirits using Q' : 'No spirits available', 1.3);
      return;
    }
    this.board.orderAt = sim.territories.areas[target].center;
    this.board.orderTime = sim.elapsed;
    this.ui.flash(`${sent} spirits ordered to area ${target + 1}`, 1.3);
    this.sounds.play(524, -20);
  }

  // Called when the player leaves the page.
  leave() {
    if (this.ui.mode === Mode.PLAY) {
      this._action('pause');
    }
  }
}
