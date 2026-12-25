import { primary } from '../../../shared/difficulty.ts';
import { sound } from './audio/audio.ts';
import { SEATS as PLACES, type View } from './pads.ts';
import { Phones } from './phones.ts';
import { Zoo } from './render/animals.ts';
import { canvas, SEATS, sign, stroke, INK, CREAM, type G } from './render/print.ts';
import { backdrop, water } from './render/scenes.ts';
import { Stage } from './render/stage.ts';
import { Bot } from './sim/bot.ts';
import type { Kind } from './sim/creatures.ts';
import { REST, Sim, T, type Ev, type Input, type Mode } from './sim/sim.ts';
import { load, persist, save, scores } from './store.ts';
import { Hud } from './ui/hud.ts';
import { Difficulties, Pause, Ready, Results, Settings, Title, type Act, type Screen } from './ui/screens.ts';

type State = 'title' | 'ready' | 'play' | 'pause' | 'results';
/** A place at the table. `slid`, `tapped`: tried out on the ready page. `known`: has played before. */
export interface Seat { src: 'key' | `p${number}`; /** Which phone it is: another one may get the same number later. */ id: string; /** When they joined. */ since: number; gone: number; slid: boolean; tapped: boolean; ready: boolean; known: boolean; x: number; turns: number }
const KEYS: Record<string, Act> = { KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyS: 'down', ArrowDown: 'down', KeyD: 'right', ArrowRight: 'right', Space: 'ok', Enter: 'ok' };
/** Each player's animal in the menus. */
const PETS: Kind[] = ['cat', 'penguin', 'toad', 'hippo'];
/** How many units an animal moves for each pixel the finger slides. */
const GLIDE: Record<Mode, number> = { tower: 0.026, scale: 0.052, planet: 0.036, ceiling: 0.044 };

/** Connects rules, picture, sound, phones and menus. */
export class Game {
  sound = sound; phones = new Phones(); seats: (Seat | null)[] = Array(PLACES).fill(null); state: State = 'title'; screen: Screen | null = null; mode: Mode = 'tower'; sim!: Sim; stage: Stage | null = null; hud: Hud | null = null; /** The seat of each player in the game. */ crew: number[] = []; /** Towers won since the page was opened, for each seat. */ wins = Array(PLACES).fill(0) as number[]; /** Set by tests: computer players play. */ auto = false;
  private view: HTMLCanvasElement; private g: G; private zoo = new Zoo(); private ui = document.getElementById('ui')!; private under: Screen | null = null; private bots: Bot[] = []; private acc = 0; private last = 0; private t = 0; private held = new Set<string>(); private turns = 0; private scale = 1; private frames: number[] = []; private seed = Date.now() % 1e6; private overT = 0; private back: HTMLCanvasElement | null = null;

  constructor(view: HTMLCanvasElement) {
    load(); this.view = view; this.g = view.getContext('2d', { alpha: false })!; addEventListener('resize', () => this.resize()); addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear()); addEventListener('pointerdown', () => sound.start()); document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); if (document.hidden) this.pause(); });
    this.phones.onPause = i => { if (this.crew.includes(this.seatOf(i))) this.pause(); }; this.phones.onPress = (i, label) => { const s = this.seatOf(i); if (s >= 0 && this.state !== 'play') this.screen?.press(label, s); }; this.phones.onGone = i => { const s = this.seatOf(i); if (this.crew.includes(s)) this.pause(`${SEATS[s].name}’s phone is gone`); }; this.phones.onBack = i => { const p = this.crew.indexOf(this.seatOf(i)); if (p >= 0 && this.sim.players[p].away) this.sim.leave(p, false); }; this.apply();
  }
  boot() { void this.phones.open(); this.home(); requestAnimationFrame(t => { this.last = t; this.frame(t); }); }
  apply() { sound.vol = { music: save.settings.music, sfx: save.settings.sfx }; sound.apply(); if (this.stage) this.stage.calm = save.settings.calm; this.scale = save.settings.quality === 'low' ? 0.6 : 1; this.frames = []; this.resize(); }
  private resize() { const most = save.settings.quality === 'high' ? 8.3e6 : 2.3e6, r = Math.min(devicePixelRatio || 1, Math.sqrt(most / Math.max(1, innerWidth * innerHeight))) * this.scale; this.view.width = Math.max(1, Math.round(innerWidth * r)); this.view.height = Math.max(1, Math.round(innerHeight * r)); this.back = null; }
  get count() { return this.seats.filter(Boolean).length; }
  /** The primary player's seat. */
  get lead() { return primary(this.seats); }
  /** Whether this seat may choose the game and the difficulty. The computer itself (-1: the mouse, or a key without a player) always may, so nobody gets stuck. */
  leads(seat: number) { return seat < 0 || this.lead < 0 || seat === this.lead; }
  get keyboard() { return this.seats.some(s => s?.src === 'key'); }
  private seatOf(slot: number) { return this.seats.findIndex(s => s?.src === `p${slot}`); }
  /** A place whose phone is not there. Its player keeps it for coming back. */
  private away(seat: number) { const src = this.seats[seat]?.src; return !!src && src !== 'key' && !this.phones.slots[+src.slice(1)]?.on; }
  /** A player's animal with the sign of the colour. */
  badge(seat: number): HTMLElement { const [c, g] = canvas(240, 190); c.className = 'badge'; g.setTransform(74, 0, 0, -74, 112, 92); if (PETS[seat] === 'penguin') g.scale(0.88, 0.88); this.zoo.draw(g, PETS[seat], 74, 1, 1, 'calm', [0.4, -0.2]); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.arc(204, 152, 32, 0, 7); g.fillStyle = CREAM; g.fill(); stroke(g, 7, INK); sign(g, seat, 204, 152, 19, INK); return c; }

  // --- Where we are
  private show(s: Screen | null) { this.under = null; this.screen?.el.remove(); this.screen = s; if (s) this.ui.append(s.el); }
  private clear() { this.hud?.el.remove(); this.hud = null; this.stage = null; this.crew = []; this.phones.welcome = true; this.rest(); }
  home() { this.state = 'title'; this.clear(); this.show(new Title(this)); sound.music('title'); }
  quit() { location.href = '../'; }
  /** Leads to the page where everyone tries out the phone. While nobody has joined, it asks for a phone or the keyboard. */
  pick(mode: Mode) { this.mode = mode; this.state = 'ready'; this.clear(); for (const s of this.seats) if (s) Object.assign(s, { ready: false, slid: false, tapped: false, x: 0, turns: 0 }); this.show(new Ready(this)); }
  play() {
    // Whoever is gone now does not play along.
    this.seats = this.seats.map((s, i) => (this.away(i) ? null : s)); this.phones.clean(); if (!this.count) { if (!this.auto) return this.pick(this.mode); this.join('key'); } this.crew = this.seats.flatMap((s, i) => (s ? [i] : [])); for (const s of this.seats) if (s) s.known = true;
    this.sim = new Sim(this.mode, this.crew.length, this.seed++, save.difficulty); this.stage = new Stage(this.g, this.sim, this.crew); this.stage.calm = save.settings.calm; this.bots = this.auto ? this.crew.map((_, i) => new Bot(this.sim, i, this.seed)) : []; this.acc = 0; this.overT = 0; this.state = 'play'; this.phones.welcome = false; this.show(null); this.hud?.el.remove(); this.hud = new Hud(this); this.ui.append(this.hud.el); this.rest(); sound.music(this.mode);
  }
  private rest() { for (const s of this.phones.slots) s?.release(); this.held.clear(); this.turns = 0; }
  pause(why = '') { if (this.state !== 'play' || this.auto || this.sim.over) return; this.state = 'pause'; this.show(new Pause(this, why)); }
  /** Nobody is there to go on. */
  get alone() { return this.crew.every(s => this.away(s)); }
  /** Whoever has joined since the last game tries out the phone first. */
  again() { if (this.seats.some(s => s && !s.known)) this.pick(this.mode); else this.play(); }
  resume() { if (this.state !== 'pause' || this.alone) return; this.state = 'play'; this.show(null); this.rest(); this.crew.forEach((seat, i) => { if (this.away(seat) !== this.sim.players[i].away) this.sim.leave(i, this.away(seat)); }); }
  settings() { this.lay(done => new Settings(this, done)); }
  difficulty() { this.lay(done => new Difficulties(this, done)); }
  /** Opens a page on top of another one. */
  private lay(make: (done: () => void) => Screen) { const from = this.screen; if (!from) return; from.el.remove(); this.screen = make(() => { this.screen?.el.remove(); this.under = null; this.screen = from; this.ui.append(from.el); }); this.under = from; this.ui.append(this.screen.el); }
  private finish() {
    const s = this.sim, i = s.n - 1, best = scores(s.difficulty); let record = false; if (s.solo) { record = s.progress > best.height + 0.01; best.height = Math.max(best.height, s.progress); } else if (s.mode === 'tower') this.wins[this.crew[s.winner]]++; else { record = s.rating > best.stars[s.mode][i]; best.stars[s.mode][i] = Math.max(best.stars[s.mode][i], s.rating); } persist();
    this.state = 'results'; this.phones.welcome = true; this.hud?.el.remove(); this.hud = null; this.show(new Results(this, record)); for (let k = 0; k < s.rating; k++) setTimeout(() => sound.play('medal'), 300 + k * 380);
  }

  // --- Keys and phones
  private join(src: Seat['src'], id = '') { if (this.seats.some(s => s?.src === src)) return; const i = this.seats.findIndex(s => !s); if (i < 0) return; this.seats[i] = { src, id, since: performance.now(), gone: 0, slid: false, tapped: false, ready: false, known: false, x: 0, turns: 0 }; this.wins[i] = 0; sound.play('join'); }
  /** Lets somebody play with the keyboard, or frees that place for the next phone. Only for the pages before a game. */
  keys(on: boolean) { if (on) return this.join('key'); this.seats = this.seats.map(s => (s?.src === 'key' ? null : s)); this.rest(); }
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code]; if (k || e.code === 'Escape') e.preventDefault(); if (e.repeat && (!k || k === 'ok' || this.state === 'play' || this.state === 'ready')) return; sound.start(); this.held.add(e.code);
    if (e.code === 'Escape') { if (this.state === 'play') this.pause(); else this.screen?.act('back'); return; } if (e.code === 'Tab' && this.screen) { e.preventDefault(); return this.screen.step(e.shiftKey); } if (!k) return;
    if (this.state === 'play' || (this.state === 'ready' && this.keyboard && k !== 'ok')) { if (k === 'up' || k === 'ok') this.turns++; return; }
    if (this.state === 'title' && !this.under && e.code === 'Space' && !this.keyboard && this.count < PLACES) return this.keys(true); this.screen?.act(k, this.seats.findIndex(s => s?.src === 'key'));
  }
  /** What a player has done since the last look. `dt`: how long keys have been held. */
  private hands(seat: number, dt: number, glide: number): Input {
    const src = this.seats[seat]?.src; if (!src) return REST; if (src !== 'key') { const s = this.phones.slots[+src.slice(1)]; if (!s?.on) return REST; const r = s.take(); return { dx: r.slid * glide, turn: r.taps, fast: false }; }
    const H = this.held, d = (...q: string[]) => (q.some(k => H.has(k)) ? 1 : 0), turn = this.turns; this.turns = 0; return { dx: (d('KeyD', 'ArrowRight') - d('KeyA', 'ArrowLeft')) * dt * glide * 270, turn, fast: !!d('KeyS', 'ArrowDown') };
  }
  /** Players take or leave their places while a menu is open, and practise on the ready page. */
  private guests(dt: number) {
    this.phones.slots.forEach((s, i) => { let at = this.seatOf(i); if (s && at >= 0 && this.seats[at]!.id !== s.id) { this.seats[at] = null; at = -1; } if (s?.on) { if (at < 0) { if (this.phones.welcome) this.join(`p${i}`, s.id); } else this.seats[at]!.gone = 0; } else if (at >= 0) { const q = this.seats[at]!; q.gone += dt; if (!s || (q.gone > 6 && this.phones.welcome)) { this.seats[at] = null; this.phones.slots[i] = null; this.phones.version++; } } });
    if (this.state === 'play') return; if (this.state !== 'ready') { for (const s of this.phones.slots) s?.release(); return; }
    this.seats.forEach((s, i) => { if (!s) return; const q = this.hands(i, dt, 0.011), was = s.ready; s.x = Math.max(-1, Math.min(1, s.x + q.dx)); s.turns += q.turn; if (q.turn) sound.play('turn'); if (Math.abs(q.dx) > 0 && !s.slid) { s.slid = true; sound.play('done'); } if (q.turn && (s.slid || s.known)) s.tapped = true; s.ready = s.tapped && (s.slid || s.known); if (s.ready && !was) sound.play('done'); });
  }
  private look(slot: number): Omit<View, 'v'> {
    const seat = this.seatOf(slot), me = SEATS[Math.max(0, seat)], base = { seat, c: me.c, name: me.name, lead: seat >= 0 && seat === this.lead, title: '', note: '', btns: [] as string[], todo: '' as View['todo'] }; if (seat < 0) return { ...base, s: this.phones.welcome ? 'full' : 'wait' }; const s = this.seats[seat]!;
    if (this.state === 'play') return { ...base, s: 'play' }; if (this.state === 'ready') return { ...base, s: 'ready', title: s.ready ? 'Well done!' : s.known ? (this.screen?.title ?? '') : 'Try it out', note: s.ready ? 'Now look at the big screen.' : s.known ? (this.screen?.note ?? '') : s.slid ? 'Now tap once, anywhere.' : 'Put one finger on the phone and slide it sideways.', todo: s.ready ? '' : s.known ? 'go' : s.slid ? 'tap' : 'slide' };
    return { ...base, s: 'menu', ...this.screen?.phone(seat) };
  }

  // --- One picture
  private event(e: Ev) {
    this.stage!.on({ ...e }); const s = this.sim, n = s.sites.length, pan = n > 1 ? ((e.site + 0.5) / n) * 1.4 - 0.7 : Math.max(-0.7, Math.min(0.7, e.x / 12)); if (e.k === 'end') { this.overT = s.won || s.mode === 'tower' ? 2.2 : 1.8; sound.music(null); return sound.play(s.won || s.solo ? 'win' : 'lose'); } if (e.k !== 'new') sound.play(e.k, pan, e.n, e.kind);
    const ms = ({ land: 25, lost: 90, star: 45 } as Record<string, number>)[e.k], src = e.who >= 0 && ms ? this.seats[this.crew[e.who]]?.src : ''; if (src?.startsWith('p')) this.phones.buzz(+src.slice(1), ms);
  }
  private simulate(dt: number) {
    if (this.state !== 'play') return; this.acc = Math.min(this.acc + dt, 0.1); const s = this.sim, steps = Math.floor(this.acc / T.dt);
    if (steps && !s.over) { // What a finger did since the last picture is spread over the steps, so the animal glides.
      const all = this.bots.length ? [] : this.crew.map(seat => this.hands(seat, steps * T.dt, GLIDE[this.mode])); for (let i = 0; i < steps && !s.over; i++) { s.step(this.bots.length ? this.bots.map(b => b.think()) : all.map(q => ({ dx: q.dx / steps, turn: i ? 0 : q.turn, fast: q.fast }))); const ev = s.events; s.events = []; for (const e of ev) this.event(e); }
    } this.acc -= steps * T.dt; if (this.overT > 0 && (this.overT -= dt) <= 0) this.finish();
  }
  frame(now: number) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now; this.t += dt; this.guests(dt); this.phones.tick(i => this.look(i)); this.screen?.tick(dt); this.simulate(dt); this.hud?.tick(); const { width: w, height: h } = this.view;
    if (this.stage) this.stage.draw(w, h, this.state === 'pause' ? 0 : dt); else { this.back ??= backdrop('tower', w, h); this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.drawImage(this.back, 0, 0); water(this.g, w, h, h * 0.9, h / 20, this.t, '#3a7f96', '#2c6480'); } this.tune(dt);
  }
  /** Lowers the resolution when pictures take too long. */
  private tune(dt: number) { if (save.settings.quality !== 'auto' || document.hidden) return; this.frames.push(dt); if (this.frames.length < 90) return; const m = [...this.frames].sort((a, b) => a - b)[45]; this.frames = []; if (m > 0.0215 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale * (m > 0.034 ? 0.7 : 0.85)); this.resize(); } }
}
