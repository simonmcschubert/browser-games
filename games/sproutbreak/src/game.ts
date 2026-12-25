import * as THREE from 'three';
import { sound } from './audio/audio.ts';
import { CAST, COLORS } from './render/cooks.ts';
import { Film } from './render/film.ts';
import { Icons } from './render/icons.ts';
import { Stage } from './render/stage.ts';
import { Bot } from './sim/bot.ts';
import { T } from './sim/data.ts';
import { advise, there, words, type Step } from './sim/guide.ts';
import { Kitchen, REST, type Cook, type Ev, type Input } from './sim/kitchen.ts';
import { LEVELS } from './sim/levels.ts';
import { Flick, type View } from './pads.ts';
import { Phones } from './phones.ts';
import { Seats } from './seats.ts';
import { load, persist, save, scores } from './store.ts';
import { h } from './ui/dom.ts';
import { Hud } from './ui/hud.ts';
import { Courses, Difficulties, Finale, Intro, Pause, Results, Settings, Title, type Act, type Screen } from './ui/screens.ts';

type State = 'title' | 'menu' | 'intro' | 'play' | 'pause' | 'over' | 'results' | 'finale';
const KEYS: Record<string, [number, Act]> = { KeyW: [0, 'up'], KeyA: [0, 'left'], KeyS: [0, 'down'], KeyD: [0, 'right'], Space: [0, 'ok'], KeyE: [0, 'back'], ArrowUp: [1, 'up'], ArrowLeft: [1, 'left'], ArrowDown: [1, 'down'], ArrowRight: [1, 'right'], Enter: [1, 'ok'], NumpadEnter: [1, 'ok'], Slash: [1, 'back'], ShiftRight: [1, 'back'], Minus: [1, 'back'] };
const COUNT = 3.2;

/** Connects rules, picture, sound, phones and menus. */
export class Game {
  sound = sound; phones = new Phones(); seats = new Seats(); renderer: THREE.WebGLRenderer; icons: Icons; state: State = 'title'; screen: Screen | null = null; hud: Hud | null = null; kitchen!: Kitchen; stage: Stage | null = null; crew: { seat: number; char: number }[] = []; level = 0; dt = 0; /** What the help tells every cook right now. */ steps: Step[] = []; private news: { t: number; hold: unknown; work: unknown }[] = []; /** Set by tests: computer cooks play. */ auto = false;
  private film: Film; private ui = document.getElementById('ui')!; private bots: Bot[] = []; private acc = 0; private last = 0; private t = 0; private wait = 0; private held = new Set<string>(); private taps = [{ a: false, b: false }, { a: false, b: false }]; private flicks = Array.from({ length: 4 }, () => new Flick()); private scale = 1; private frames: number[] = []; private fade = 1; private lost = false; private want = -1; private wantT = 0; private under: Screen | null = null; private seed = Date.now() % 1e6; private low = false; private seenLevel = -1; private overT = 0;

  constructor(canvas: HTMLCanvasElement) {
    load(); this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.film = new Film(this.renderer); this.icons = new Icons(this.renderer);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.pause(); }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; });
    addEventListener('resize', () => this.resize()); addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear()); addEventListener('pointerdown', () => sound.start()); document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); if (document.hidden) this.pause(); });
    this.phones.onPause = () => (this.state === 'play' ? this.pause() : this.state === 'pause' && !this.under && this.resume()); this.phones.onGone = i => { const s = this.seats.find('p' + i); if (s >= 0 && this.state === 'play' && this.crew.some(c => c.seat === s)) this.pause(`${CAST[this.seats.all[s]!.char].name} lost the phone`); }; this.apply();
  }
  boot() { void this.phones.open(); this.home(); requestAnimationFrame(t => { this.last = t; this.frame(t); }); }
  apply() { sound.vol = { music: save.settings.music, sfx: save.settings.sfx }; sound.apply(); if (this.stage) this.stage.calm = save.settings.calm; const q = save.settings.quality; this.low = q === 'low'; this.scale = q === 'low' ? 0.6 : 1; this.frames = []; this.film.quality(this.low ? 0 : 4); this.resize(); }
  private resize() { const most = save.settings.quality === 'high' ? 8.3e6 : 2.6e6, r = Math.min(devicePixelRatio || 1, Math.sqrt(most / Math.max(1, innerWidth * innerHeight))); this.renderer.setPixelRatio(Math.max(0.4, r * this.scale)); this.renderer.setSize(innerWidth, innerHeight, false); }

  // --- Where we are
  private show(s: Screen | null) { this.under = null; this.screen?.el.remove(); this.screen = s; if (s) this.ui.append(s.el); }
  private noHud() { this.hud?.el.remove(); this.hud = null; sound.fry(0); }
  /** Builds a kitchen. `demo`: computer cooks play it behind the menus. */
  private build(i: number, demo: boolean) {
    this.stage?.dispose(); this.level = i; const crew = this.seats.all.flatMap((s, seat) => (s ? [{ seat, char: s.char }] : [])); this.crew = demo ? [0, 1, 2, 3].map(k => ({ seat: k, char: (save.chars[k] ?? k) })) : crew; if (demo) { const used = new Set<number>(); for (const c of this.crew) { while (used.has(c.char)) c.char = (c.char + 1) % 6; used.add(c.char); } }
    this.kitchen = new Kitchen(LEVELS[i], this.crew.length, this.seed++, demo ? 'medium' : save.difficulty); this.bots = demo || this.auto ? this.crew.map((_, k) => new Bot(this.kitchen, k, demo ? 0.9 : 0.28)) : []; for (const b of this.bots) b.mates = this.bots; this.stage = new Stage(this.kitchen, this.crew, this.low ? 1024 : 2048); this.stage.calm = save.settings.calm; this.steps = []; this.news = []; this.acc = 0; this.fade = 1; this.seenLevel = demo ? i : -1;
  }
  home() { this.state = 'title'; this.noHud(); if (!this.stage || this.seenLevel !== 0) this.build(0, true); this.show(new Title(this)); sound.music('title'); this.phones.welcome = true; }
  quit() { location.href = '../'; }
  /** The start button of the title page. Without any player the left half of the keyboard joins. */
  fromTitle() { if (!this.seats.count) this.seats.join('k0'); this.menu(); }
  menu() { this.state = 'menu'; this.noHud(); this.phones.welcome = true; const { stars } = scores(); let at = LEVELS.findIndex((l, i) => i > 0 && !stars[LEVELS[i - 1].id] && !stars[l.id]) - 1; if (at < 0) at = stars[LEVELS.at(-1)!.id] ? 0 : LEVELS.length - 1; if (this.screen instanceof Results || this.screen instanceof Pause || this.screen instanceof Intro) at = this.level; this.show(new Courses(this, at)); sound.music('title'); }
  /** Shows the kitchen of a course behind the menu, a moment after the choice settles. */
  preview(i: number) { this.want = i; this.wantT = this.seenLevel === i ? 0 : 0.35; }
  intro(i: number) { this.state = 'intro'; this.noHud(); if (this.seenLevel !== i) this.build(i, true); this.want = -1; this.show(new Intro(this, i)); }
  /** `lesson`: the first dinner, step by step and without a clock. */
  open(i: number, lesson = false) { if (!this.seats.count) this.seats.join('k0'); this.want = -1; this.build(i, false); if (lesson) this.kitchen.learn(); this.phones.welcome = false; this.state = 'play'; this.wait = lesson ? 0.6 : COUNT; this.show(null); this.noHud(); this.hud = new Hud(this); this.ui.append(this.hud.el); for (const s of this.phones.slots) s?.release(); this.taps = [{ a: false, b: false }, { a: false, b: false }]; sound.music(({ wake: 'home', teeth: 'garden', carp: 'bath', goose: 'hall', parlour: 'parlour', gravy: 'gravy', sky: 'sky', queen: 'queen' } as Record<string, string>)[LEVELS[i].id]); }
  again() { this.open(this.level); }
  /** From the first dinner to the real evening. */
  graduate() { save.learned = true; persist(); this.open(0); }
  pause(why = '') { if (this.state !== 'play' || this.auto) return; this.state = 'pause'; sound.fry(0); this.show(new Pause(this, why)); }
  resume() { if (this.state !== 'pause') return; this.state = 'play'; this.show(null); for (const s of this.phones.slots) s?.release(); this.held.clear(); }
  settings() { this.lay(done => new Settings(this, done)); }
  difficulty() { this.lay(done => new Difficulties(this, done)); }
  /** Opens a page on top of another one. */
  private lay(make: (done: () => void) => Screen) { const from = this.screen; if (!from) return; from.el.remove(); this.screen = make(() => { this.screen?.el.remove(); this.under = null; this.screen = from; this.ui.append(from.el); }); this.under = from; this.ui.append(this.screen.el); }
  /** Whether this seat may choose the kitchen and the difficulty. The computer itself (-1: the mouse, or a key without a player) always may, so nobody gets stuck. */
  leads(seat: number) { const { lead } = this.seats; return seat < 0 || lead < 0 || seat === lead; }
  /** Back on the title page: a keyboard player gets up, and with nobody left the page closes. */
  leave(seat: number) { const s = seat >= 0 ? this.seats.all[seat] : null; if (s?.src.startsWith('k')) { this.seats.leave(seat); sound.play('back'); } else if (seat < 0) this.quit(); }
  finale() { this.state = 'finale'; save.ended = true; persist(); this.noHud(); this.stage?.cheer(true); this.show(new Finale(this)); sound.music('title'); }
  private finish() { const k = this.kitchen, id = k.level.id, first = !save.ended, { best, stars } = scores(k.difficulty), b = (best[id] ??= [0, 0, 0, 0]); b[k.n - 1] = Math.max(b[k.n - 1], k.score); stars[id] = Math.max(stars[id] ?? 0, k.stars); if (!stars[id]) delete stars[id]; persist(); this.state = 'results'; this.phones.welcome = true; this.noHud(); this.stage?.cheer(k.stars > 0); this.show(new Results(this, this.level, first)); if (k.stars) for (let i = 0; i < k.stars; i++) setTimeout(() => sound.play('star'), 250 + i * 380); }

  // --- Keys and phones
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code]; if (k || e.code === 'Escape') e.preventDefault(); if (e.repeat && (!k || k[1] === 'ok' || k[1] === 'back')) return; sound.start(); this.held.add(e.code);
    if (e.code === 'Escape') { if (this.state === 'play') return this.pause(); this.screen?.act('back', -1); return; } if (!k) return; const [half, a] = k, src = `k${half}` as 'k0' | 'k1', seat = this.seats.find(src);
    if (this.state === 'play') { if (a === 'ok') this.taps[half].a = true; if (a === 'back') this.taps[half].b = true; return; } if (this.state === 'title' && !this.under && a === 'ok' && seat < 0 && this.seats.count < 4) { this.seats.join(src); sound.play('join'); return; } if (seat < 0 && a === 'back' && this.state === 'title' && !this.under) return; this.screen?.act(a, seat);
  }
  /** Players take or leave their places while a menu is open. */
  private guests(dt: number) {
    this.phones.slots.forEach((s, i) => { const at = this.seats.find('p' + i); if (s?.on) { if (at < 0 && this.phones.welcome) { if (this.seats.join(`p${i}`) >= 0) sound.play('join'); } else if (at >= 0 && this.seats.all[at]!.gone) this.seats.all[at]!.gone = 0; } else if (at >= 0) { const q = this.seats.all[at]!; q.gone += dt; if (!s || (q.gone > 6 && this.phones.welcome)) { this.seats.leave(at); if (s) this.phones.slots[i] = null; this.phones.version++; } } });
    if (this.state === 'play') return; const now = performance.now(); this.phones.slots.forEach((s, i) => { if (!s?.on) return; const seat = this.seats.find('p' + i), f = this.flicks[i].read(s.x, s.y, now), t = s.take(); if (seat < 0) return; if (f) this.screen?.act(f, seat); if (t.a) { sound.start(); this.screen?.act('ok', seat); } else if (t.b) this.screen?.act('back', seat); });
  }
  private read(): Input[] {
    if (this.bots.length) return this.bots.map(b => b.think());
    return this.crew.map(c => { const src = this.seats.all[c.seat]?.src; if (!src) return REST; if (src.startsWith('p')) { const s = this.phones.slots[+src.slice(1)]; return s?.on ? { x: s.x, z: s.y, ...s.take() } : REST; } const half = +src[1], H = this.held, d = (q: string) => (H.has(q) ? 1 : 0), t = this.taps[half], r = half ? { x: d('ArrowRight') - d('ArrowLeft'), z: d('ArrowDown') - d('ArrowUp'), ...t } : { x: d('KeyD') - d('KeyA'), z: d('KeyS') - d('KeyW'), ...t }; t.a = t.b = false; return r; });
  }
  private look(slot: number): Omit<View, 'v'> {
    const seat = this.seats.find('p' + slot), s = seat >= 0 ? this.seats.all[seat] : null; if (!s) return { s: 'full', seat: 0, c: '#f3c845', name: '', a: '', b: '', note: '' }; const base = { seat, c: COLORS[seat], name: CAST[s.char].name, lead: seat === this.seats.lead };
    if (this.state === 'play' || this.state === 'over') { const c = this.kitchen.cooks[this.crew.findIndex(q => q.seat === seat)]; return { ...base, s: 'cook', ...(c ? this.kitchen.hint(c) : { a: '', b: '' }), ...(c ? this.tell(c) : { note: '' }) }; } return { ...base, s: 'menu', ...(this.screen?.pad(seat) ?? { a: 'OK', b: 'Back', note: '' }) };
  }

  /** The next step for a phone. */
  private tell(c: Cook): { note: string; go: Step['b'] } { const s = this.steps[c.i]; if (!s || this.state === 'over') return { note: '', go: '' }; const w = words(s, c.hold), now = there(c, s); return { note: now ? w.act[0].toUpperCase() + w.act.slice(1) : w.go, go: now ? s.b : '' }; }
  /** Asks for the next step of every cook. A new answer must last a moment, so nothing flickers, unless the cook just did something. */
  private advise(dt: number) {
    const now: Step[] = []; this.kitchen.cooks.forEach((c, i) => {
      const old = this.steps[i] ?? null, s = advise(this.kitchen, c, old, this.steps.flatMap((q, k) => (k !== i && q ? [now[k] ?? q] : []))), p = this.news[i], same = old && s.do === old.do && s.spot === old.spot && s.item === old.item && s.food === old.food, done = !p || p.hold !== c.hold || p.work !== c.work, t = same || done ? 0 : p.t + dt; this.news[i] = { t, hold: c.hold, work: c.work }; now[i] = !old || same || done || t > 0.12 ? s : old;
    }); this.steps = now;
    this.stage!.goals = this.kitchen.cooks.map((c, i) => ({ step: this.steps[i], there: there(c, this.steps[i]) }));
  }

  // --- One picture
  private event(e: Ev) {
    this.stage!.on(e); if (this.bots.length && !this.auto) return; const pan = ((e.x / this.kitchen.w) * 2 - 1) * 0.6; sound.play(e.k, pan, e.food); this.hud?.on(e);
    const ms = ({ bite: 200, ram: 180, flat: 280, escape: 70, catch: 35, cut: 30, grab: 12, whack: 35 } as Record<string, number>)[e.k]; if (ms && e.cook !== undefined) { const src = this.seats.all[this.crew[e.cook]?.seat]?.src; if (src?.startsWith('p')) this.phones.buzz(+src.slice(1), ms); }
    if (e.k === 'learned') { this.state = 'over'; this.overT = 2.2; this.hud!.big.textContent = 'Now for real!'; this.hud!.big.className = 'count in long'; sound.play('star'); }
    if (e.k === 'end') { this.state = 'over'; this.overT = 1.9; this.hud!.big.textContent = 'Kitchen closed'; this.hud!.big.className = 'count in long'; sound.music(null); }
  }
  private simulate(dt: number) {
    const live = this.state === 'play'; if (live && this.wait > 0) { const old = Math.ceil(this.wait); this.wait -= dt; const now = Math.ceil(this.wait); if (now !== old && this.hud) { this.hud.big.textContent = this.wait <= 0 ? 'Cook!' : now <= 3 ? String(now) : ''; this.hud.big.className = 'count'; void this.hud.big.offsetWidth; this.hud.big.className = 'count in'; sound.play(this.wait <= 0 ? 'go' : 'count'); } if (this.wait > 0) return; }
    if (!live && !this.bots.length) return; if (this.state === 'pause' || this.state === 'over' || this.state === 'results' || this.state === 'finale') return;
    this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= T.dt) { this.acc -= T.dt; const k = this.kitchen; this.stage!.remember(); const was = k.left; k.step(this.read()); if (live && k.left < 30 && was >= 30) { sound.hot = true; this.hud?.tell('Thirty seconds!'); } if (live && k.left < 10 && Math.ceil(k.left) !== Math.ceil(was)) sound.play('tick'); const ev = k.events; k.events = []; for (const e of ev) this.event(e); if (k.over) { if (!live) this.build(this.level, true); break; } }
  }
  frame(now: number) {
    requestAnimationFrame(t => this.frame(t)); const dt = (this.dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000))); this.last = now; this.t += dt; this.guests(dt); this.phones.tick(i => this.look(i)); this.screen?.tick(); if (this.want >= 0 && (this.wantT -= dt) <= 0) { const i = this.want; this.want = -1; if (this.seenLevel !== i) this.build(i, true); }
    this.simulate(dt); if (this.state === 'over' && (this.overT -= dt) <= 0) { if (this.kitchen.lesson) this.graduate(); else this.finish(); } if (this.hud && this.state === 'play') this.advise(dt); else if (this.state === 'over' && this.stage) this.stage.goals = []; this.hud?.tick(dt); if (this.hud && this.state === 'play') sound.fry(this.hud.frying); if (this.lost || !this.stage) return; this.tune(dt);
    const s = this.stage, cine = this.state === 'title' || this.state === 'finale'; s.update(Math.min(1, this.acc / T.dt), this.state === 'pause' ? 0 : dt); const a = innerWidth / Math.max(1, innerHeight); if (cine) s.cine(this.t, a, this.state === 'finale'); else s.fit(a, this.hud ? 0.15 : 0.06, this.hud ? (this.kitchen.lesson ? 0.13 : 0.06) : 0.04, this.state === 'menu' ? 0.2 : 0); this.fade = Math.max(0, this.fade - dt * 2.2); this.film.draw(s.scene, s.cam, this.t, this.fade * this.fade, this.state === 'pause' ? 1 : 0);
  }
  /** Lowers the resolution when pictures take too long. */
  private tune(dt: number) {
    if (save.settings.quality !== 'auto' || document.hidden) return; this.frames.push(dt); if (this.frames.length < 90) return; const m = [...this.frames].sort((a, b) => a - b)[45]; this.frames = []; if (m > 0.0215 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale * (m > 0.034 ? 0.7 : 0.85)); if (this.scale < 0.75 && !this.low) { this.low = true; this.film.quality(0); } this.resize(); }
  }
}
export const fail = () => document.body.append(h('div', { cls: 'fail' }, h('h1', null, 'No 3D graphics'), h('p', null, 'Sproutbreak needs WebGL 2. Update your browser or graphics driver, or turn on hardware acceleration.')));
