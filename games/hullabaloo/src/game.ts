import { primary } from '../../../shared/difficulty.ts';
import { sound } from './audio/audio.ts';
import { Flick, SEATS as PLACES, type View } from './pads.ts';
import { Phones } from './phones.ts';
import { NAMES, SEATS } from './render/head.ts';
import { Art, Stage } from './render/stage.ts';
import { Brain } from './sim/brain.ts';
import { STATIONS, T, type Station } from './sim/data.ts';
import { DREAM } from './sim/night.ts';
import { Dream, REST, type Ev, type Input } from './sim/dream.ts';
import { errands, tell, type Tip } from './sim/guide.ts';
import { load, persist, save, scores } from './store.ts';
import { Hud } from './ui/hud.ts';
import { Difficulties, Pause, Results, Settings, Title, type Act, type Screen } from './ui/screens.ts';

type State = 'title' | 'play' | 'pause' | 'results';
export interface Seat { src: 'key' | `p${number}`; /** When they joined. */ since: number; gone: number }
const KEYS: Record<string, Act> = { KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyS: 'down', ArrowDown: 'down', KeyD: 'right', ArrowRight: 'right', Space: 'ok', Enter: 'ok', KeyE: 'back' };

/** Connects rules, picture, sound, phones and menus. */
export class Game {
  sound = sound; phones = new Phones(); seats: (Seat | null)[] = Array(PLACES).fill(null); state: State = 'title'; screen: Screen | null = null; dream!: Dream; stage!: Stage; hud: Hud | null = null; /** The seat of each player in the dream. */ crew: number[] = []; tips: Tip[] = []; /** Set by tests: computer players play. */ auto = false;
  private canvas: HTMLCanvasElement; private g: CanvasRenderingContext2D; private art = new Art(); private ui = document.getElementById('ui')!; private under: Screen | null = null; private zed: Brain | null = null; private bots: Brain[] = []; private acc = 0; private last = 0; private held = new Set<string>(); private taps = { a: false, b: false }; private flicks = Array.from({ length: PLACES }, () => new Flick()); private scale = 1; private frames: number[] = []; private seed = Date.now() % 1e6; private overT = 0;

  constructor(canvas: HTMLCanvasElement) {
    load(); this.canvas = canvas; this.g = canvas.getContext('2d', { alpha: false })!; addEventListener('resize', () => this.resize()); addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear()); addEventListener('pointerdown', () => sound.start()); document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); if (document.hidden) this.pause(); });
    this.phones.onPause = () => (this.state === 'play' ? this.pause() : this.state === 'pause' && !this.under && this.resume()); this.phones.onGone = i => { const s = this.seats.findIndex(s => s?.src === `p${i}`); if (this.crew.includes(s)) this.pause(`${NAMES[s]} lost the phone`); }; this.phones.onZed = (i, to) => { if (this.crew.includes(this.seats.findIndex(s => s?.src === `p${i}`))) this.send(to); }; this.apply();
  }
  boot() { void this.phones.open(); this.home(); requestAnimationFrame(t => { this.last = t; this.frame(t); }); }
  apply() { sound.vol = { music: save.settings.music, sfx: save.settings.sfx }; sound.apply(); if (this.stage) this.stage.calm = save.settings.calm; this.scale = save.settings.quality === 'low' ? 0.6 : 1; this.frames = []; this.resize(); }
  private resize() { const most = save.settings.quality === 'high' ? 8.3e6 : 2.3e6, r = Math.min(devicePixelRatio || 1, Math.sqrt(most / Math.max(1, innerWidth * innerHeight))) * this.scale; this.canvas.width = Math.max(1, Math.round(innerWidth * r)); this.canvas.height = Math.max(1, Math.round(innerHeight * r)); }
  get count() { return this.seats.filter(Boolean).length; }
  /** The primary player's seat. */
  get lead() { return primary(this.seats); }
  /** Whether this seat may set the difficulty. The computer itself (-1: the mouse, or a key without a player) always may, so nobody gets stuck. */
  leads(seat: number) { return seat < 0 || this.lead < 0 || seat === this.lead; }
  get keyboard() { return this.seats.some(s => s?.src === 'key'); }
  /** A place whose phone is not there. Its player keeps it for coming back. */
  private away(seat: number) { const src = this.seats[seat]?.src; return !!src && src !== 'key' && !this.phones.slots[+src.slice(1)]?.on; }
  /** A picture of the player for the menus. */
  face(seat: number) { const c = this.art.crew[seat].c, e = document.createElement('canvas'); e.width = c.width; e.height = c.height; e.className = 'face'; e.getContext('2d')!.drawImage(c, 0, 0); return e; }

  // --- Where we are
  private show(s: Screen | null) { this.under = null; this.screen?.el.remove(); this.screen = s; if (s) this.ui.append(s.el); }
  private begin(d: Dream, seats: number[]) { this.dream = d; this.stage = new Stage(this.g, this.art, d, seats); this.stage.calm = save.settings.calm; this.acc = 0; }
  home() { this.state = 'title'; this.hud?.el.remove(); this.hud = null; this.crew = []; this.begin(new Dream(1, 1), [0]); this.phones.welcome = true; this.show(new Title(this)); sound.music('dusk'); }
  quit() { location.href = '../'; }
  play() {
    // Whoever is gone now does not dream along.
    this.phones.clean(); this.seats = this.seats.map((s, i) => (this.away(i) ? null : s)); if (!this.count) this.join('key'); this.crew = this.seats.flatMap((s, i) => (s ? [i] : [])); const n = this.crew.length, helper = n === 1 || (n === 2 && save.zed2); this.begin(new Dream(n, this.seed++, helper, DREAM, save.difficulty), this.crew); this.zed = helper ? new Brain(this.dream, n, 0.5) : null; this.bots = this.auto ? this.crew.map((_, i) => new Brain(this.dream, i, 0.35)) : []; this.stage.showNames = 7;
    this.state = 'play'; this.phones.welcome = false; this.overT = 0; this.show(null); this.hud?.el.remove(); this.hud = new Hud(this); this.ui.append(this.hud.el); this.rest(); this.advise();
  }
  private rest() { for (const s of this.phones.slots) s?.release(); this.held.clear(); this.taps = { a: false, b: false }; }
  pause(why = '') { if (this.state !== 'play' || this.auto) return; this.state = 'pause'; this.show(new Pause(this, why)); }
  resume() { if (this.state !== 'pause') return; this.state = 'play'; this.show(null); this.rest(); this.crew.forEach((seat, i) => { if (this.away(seat)) this.dream.leave(this.dream.crew[i]); }); }
  settings() { this.lay(done => new Settings(this, done)); }
  difficulty() { this.lay(done => new Difficulties(this, done)); }
  /** Opens a page on top of another one. */
  private lay(make: (done: () => void) => Screen) { const from = this.screen; if (!from) return; from.el.remove(); this.screen = make(() => { this.screen?.el.remove(); this.under = null; this.screen = from; this.ui.append(from.el); }); this.under = from; this.ui.append(this.screen.el); }
  private finish() { const d = this.dream, i = d.n - 1, b = scores(d.difficulty), record = d.score > b.best[i]; b.best[i] = Math.max(b.best[i], d.score); b.stars[i] = Math.max(b.stars[i], d.stars); persist(); this.state = 'results'; this.phones.welcome = true; this.hud?.el.remove(); this.hud = null; this.show(new Results(this, record)); for (let i = 0; i < d.stars; i++) setTimeout(() => sound.play('star'), 300 + i * 380); }
  /** Zed goes where the player points. The same place again, or 'auto': Zed decides. */
  private send(to: string) { if (!this.zed || this.state !== 'play') return; const s = STATIONS.includes(to as Station) ? (to as Station) : null; this.zed.order = s === this.zed.order ? null : s; sound.play('ok'); }

  // --- Keys and phones
  private join(src: Seat['src']) { if (this.seats.some(s => s?.src === src)) return; const i = this.seats.findIndex(s => !s); if (i < 0) return; this.seats[i] = { src, since: performance.now(), gone: 0 }; sound.play('join'); }
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code]; if (k || e.code === 'Escape') e.preventDefault(); if (e.repeat && (!k || k === 'ok' || k === 'back')) return; sound.start(); this.held.add(e.code);
    if (e.code === 'Escape') { if (this.state === 'play') this.pause(); else this.screen?.act('back'); return; }
    if (this.state === 'play') { if (k === 'ok') this.taps.a = true; if (k === 'back') this.taps.b = true; const z = /^(?:Digit|Numpad)([0-4])$/.exec(e.code); if (z && this.keyboard) this.send(STATIONS[+z[1] - 1] ?? 'auto'); return; }
    if (!k || k === 'back') return; if (this.state === 'title' && !this.under && e.code === 'Space' && !this.keyboard && this.count < PLACES) return this.join('key'); this.screen?.act(k, this.seats.findIndex(s => s?.src === 'key'));
  }
  /** Players take or leave their places while a menu is open. */
  private guests(dt: number) {
    this.phones.slots.forEach((s, i) => { const src = `p${i}` as const, at = this.seats.findIndex(q => q?.src === src); if (s?.on) { if (at < 0) { if (this.phones.welcome) this.join(src); } else this.seats[at]!.gone = 0; } else if (at >= 0) { const q = this.seats[at]!; q.gone += dt; if (!s || (q.gone > 6 && this.phones.welcome)) { this.seats[at] = null; this.phones.slots[i] = null; this.phones.version++; } } });
    if (this.state === 'play') return; const now = performance.now(); this.phones.slots.forEach((s, i) => { const seat = this.seats.findIndex(q => q?.src === `p${i}`); if (!s?.on || seat < 0) return; const f = this.flicks[i].read(s.x, s.y, now), t = s.take(); if (f) this.screen?.act(f, seat); if (t.a) this.screen?.act('ok', seat); else if (t.b && !this.start) this.screen?.act('back', seat); else if (t.b && this.leads(seat)) this.difficulty(); });
  }
  private read(): Input[] {
    const all = this.crew.map((seat, i): Input => {
      if (this.bots.length) return this.bots[i].think(this.bots); const src = this.seats[seat]?.src; if (!src) return REST; if (src !== 'key') { const s = this.phones.slots[+src.slice(1)]; return s?.on ? { x: s.x, y: s.y, ...s.take(), ha: !!(s.b & 1), hb: !!(s.b & 2) } : REST; }
      const H = this.held, d = (...q: string[]) => (q.some(k => H.has(k)) ? 1 : 0), x = d('KeyD', 'ArrowRight') - d('KeyA', 'ArrowLeft'), y = d('KeyS', 'ArrowDown') - d('KeyW', 'ArrowUp'), l = Math.max(1, Math.hypot(x, y)), t = this.taps; this.taps = { a: false, b: false }; return { x: x / l, y: y / l, ...t, ha: !!d('Space', 'Enter'), hb: !!d('KeyE') };
    }); if (this.zed) all.push(this.zed.think(this.bots)); return all;
  }
  /** The title page itself, not one on top of it. The second button of the primary player leads to the difficulty there. */
  private get start() { return this.state === 'title' && !this.under; }
  private look(slot: number): Omit<View, 'v'> {
    const seat = this.seats.findIndex(s => s?.src === `p${slot}`), base = { seat, c: SEATS[Math.max(0, seat)], name: NAMES[seat] ?? '', lead: seat >= 0 && seat === this.lead, zed: '' as View['zed'], full: 0 }; if (seat < 0) return { ...base, s: this.phones.welcome ? 'full' : 'wait', a: '', b: '', note: '', go: '' };
    const i = this.crew.indexOf(seat); if (this.state === 'play' && i >= 0 && this.tips[i]) return { ...base, ...this.tips[i], zed: this.zed ? (this.zed.order ?? 'auto') : '', full: Math.floor(this.dream.charge * 10) }; return { ...base, s: 'menu', a: 'OK', b: !this.leads(seat) && (this.start || this.screen instanceof Difficulties) ? '' : this.start ? 'Difficulty' : 'Back', note: this.screen?.hint(seat) ?? '', go: '' };
  }
  private advise() { const d = this.dream, to = errands(d); this.tips = this.crew.map((_, i) => tell(d, d.crew[i], to[i])); }

  // --- One picture
  private event(e: Ev) {
    this.stage.on(e); const d = this.dream, pan = Math.max(-0.8, Math.min(0.8, (e.x - d.x) / 1000)); sound.play(e.k === 'note' ? (e.kind === 'piano' ? 'keys' : 'cup') : e.k, pan, e.n); if (e.k === 'part') { const p = d.parts[d.part]; sound.music(p.mood); if (d.part || d.time > 0) this.hud?.tell(p.name); if (p.mood === 'morning') sound.play('wake'); } if (e.k === 'end') this.overT = 0.4;
    const ms = ({ hurt: 130, break: 240, sneeze: 320, mend: 60, on: 25, land: 200, full: 40, block: 25 } as Record<string, number>)[e.k]; if (!ms) return; this.crew.forEach((seat, i) => { const src = this.seats[seat]?.src; if (src?.startsWith('p') && (e.who === undefined || e.who === i || e.k === 'sneeze') && (e.k !== 'block' || d.crew[i].at === 'lids') && (e.k !== 'full' || d.crew[i].at === 'nose')) this.phones.buzz(+src.slice(1), ms); });
  }
  private simulate(dt: number) {
    if (this.state !== 'play') return; this.acc = Math.min(this.acc + dt, 0.1); const d = this.dream; while (this.acc >= T.dt && !d.over) { this.acc -= T.dt; d.step(this.read()); const ev = d.events; d.events = []; for (const e of ev) this.event(e); }
    this.stage.showNames = Math.max(0, this.stage.showNames - dt); for (const s of STATIONS) sound.parts[s] = d.posts[s].by >= 0 ? 1 : 0; this.advise(); if (this.overT > 0 && (this.overT -= dt) <= 0) this.finish();
  }
  frame(now: number) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now; this.guests(dt); this.phones.tick(i => this.look(i)); this.screen?.tick(); this.simulate(dt); this.hud?.tick(); if (this.state === 'title') this.dream.x += dt * 40; this.stage.draw(this.canvas.width, this.canvas.height, this.state === 'pause' ? 0 : dt, this.state === 'title'); this.tune(dt);
  }
  /** Lowers the resolution when pictures take too long. */
  private tune(dt: number) { if (save.settings.quality !== 'auto' || document.hidden) return; this.frames.push(dt); if (this.frames.length < 90) return; const m = [...this.frames].sort((a, b) => a - b)[45]; this.frames = []; if (m > 0.0215 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale * (m > 0.034 ? 0.7 : 0.85)); this.resize(); } }
}
