import * as THREE from 'three';
import { sound } from './audio/audio.ts';
import { Controls, type MenuAct } from './input.ts';
import { G, ink } from './render/ink.ts';
import { PALETTES } from './render/palette.ts';
import { Printer } from './render/post.ts';
import { Rider } from './render/racerview.ts';
import { RaceView } from './render/raceview.ts';
import { Geo } from './render/geo.ts';
import { Fx } from './render/fx.ts';
import { drive } from './sim/ai.ts';
import { dress, GHOSTS, MAX_PLAYERS, PLAYER_COLORS, POINTS, RIDES } from './sim/data.ts';
import { CAST, type View } from './pads.ts';
import { clamp, damp, Rng } from './sim/math.ts';
import { COUNTDOWN, DT, Race, type Entry, type Ev, type Input, type Mode } from './sim/race.ts';
import { getTrack, TRACKS } from './sim/tracks.ts';
import { load, persist, save } from './store.ts';
import { FEATS } from './feats.ts';
import { h, print } from './ui/dom.ts';
import { Hud, layout } from './ui/hud.ts';
import { Toast } from './ui/toast.ts';
import { CUPS, Join, Pause, Podium, Results, Setup, Title, type Screen } from './ui/screens.ts';

export interface Plan { players: number; mode: 'race' | 'cup' | 'trial'; cls: number; hexes: boolean; bots: boolean; last: string }
interface Cup { id: string; tracks: string[]; i: number; points: number[]; entries: Entry[]; last?: number[]; showTotal: boolean }
type State = 'menu' | 'stage' | 'intro' | 'race' | 'paused' | 'results' | 'podium';
const INTRO = 5.1, RUN_HZ = 12, each = <T,>(f: () => T) => Array.from({ length: MAX_PLAYERS }, f);

export class Game {
  sound = sound; input = new Controls(); renderer: THREE.WebGLRenderer; printer: Printer; ui = document.getElementById('ui')!; screen: Screen | null = null; hud: Hud | null = null; race: Race | null = null; view: RaceView | null = null; state: State = 'menu';
  plan: Plan = { players: 2, mode: 'race', cls: 0, hexes: true, bots: true, last: 'manor' }; cup: Cup | null = null; trackId = 'manor'; note = ''; bot = false;
  private last = 0; private acc = 0; private t = 0; private scale = 1; private frames: number[] = []; private fpsEl: HTMLElement | null = null; private fpsT = 0; private fade = 1; private fadeTo = 0; private after: (() => void) | null = null; private stage: Stage | null = null; private intro: HTMLElement | null = null; private feet = each(() => 0); private hits = each(() => 0); private rec: number[][] = each(() => []); private lost = false; private seed = (Date.now() % 1e6) | 0; private hold = 0; private spent = 0; private wait = false; private toast = new Toast();

  constructor(canvas: HTMLCanvasElement) {
    load(); this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false }); this.renderer.autoClear = false; this.renderer.setClearColor(0x140a33, 1); this.printer = new Printer(this.renderer, 0);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; if (this.state === 'race') this.pause(); }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; });
    addEventListener('resize', () => this.resize()); addEventListener('gamepaddisconnected', () => { if (this.state === 'race' && !this.bot) this.pause(); else if (this.state === 'intro') this.wait = true; }); const away = () => { if (this.bot) return; if (this.state === 'race') this.pause(); else if (this.state === 'intro') this.wait = true; }; addEventListener('blur', away); addEventListener('focus', () => (this.wait = false)); document.addEventListener('visibilitychange', () => sound.suspend(document.hidden));
    const ph = this.input.phones; ph.onMenu = (i, a) => { const p = this.input.whose(i); if (p < 0 && (this.screen instanceof Setup || !this.screen)) return; sound.start(); this.menu(a === 'pause' ? -1 : p, a); }; // A spare phone walks through menus, but picks nobody's ghost and stops no race.
    ph.onJoin = i => { if (this.screen instanceof Title || this.screen instanceof Join && this.screen.grows) this.players(Math.max(this.plan.players, i + 1)); }; // Whoever joins wants to play.
    ph.onInput = (i, b) => { const p = this.input.whose(i); if (p < 0) return; this.input.by[p] = 'phone'; if (b & CAST && this.state === 'intro') this.menu(p, 'ok'); };
    // A phone that rings, locks or loses its connection must not cost its player the race.
    ph.onGone = i => { const p = this.input.whose(i); if (this.input.by[p] !== 'phone' || this.input.hasPhone(p)) return; away(); }; ph.onBack = () => { if (document.hasFocus()) this.wait = false; };
    this.input.onMenu = (p, a) => this.menu(p, a); this.input.onEscape = () => { if (this.screen instanceof Title) this.quit(); else this.menu(-1, 'pause'); }; /* Only the keyboard leaves the game, no phone or gamepad. */ this.input.onAny = () => sound.start(); this.input.players = this.plan.players; this.applySettings();
  }
  boot() { this.ui.append(this.toast.el); if (save.settings.controls === 'phones' && this.input.phones.known) void this.input.phones.open(); this.home(true); requestAnimationFrame(t => { this.last = t; this.frame(t); }); }
  /** Sets how many play. */
  players(n: number) { this.plan.players = this.input.players = n; this.input.phones.seat(n); }
  /** The canvas has as many pixels as the picture inside. The browser enlarges it. */
  resize() { this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.scale); this.renderer.setSize(innerWidth, innerHeight, false); }
  applySettings() {
    const s = save.settings; Object.assign(sound.vol, { master: s.master, music: s.music, sfx: s.sfx }); sound.apply(); const dpr = Math.min(devicePixelRatio || 1, 2), cap = 1.5 / dpr; this.scale = s.quality === 'low' ? 0.6 : s.quality === 'medium' ? Math.min(1, 1 / dpr) : Math.min(1, cap); this.printer.setSamples(s.quality === 'high' ? 4 : 0); this.resize(); this.printer.mat.uniforms.uShift.value = s.motion === 'calm' ? 0.4 : 1;
    if (this.view) this.view.motion = s.motion === 'calm' ? 0.15 : 1; document.body.classList.toggle('calm', s.motion === 'calm'); if (this.hud && this.hud.layout !== layout(this.hud.panels.length)) { this.hud.el.remove(); this.hud = new Hud(this.race!, this.input); this.ui.prepend(this.hud.el); } if (this.race) for (const r of this.race.racers) if (r.isHuman) r.e.assist = s.assist[r.e.human]; if (!s.fps) { this.fpsEl?.remove(); this.fpsEl = null; }
  }
  show(s: Screen | null) { this.input.capture = null; this.screen?.el.remove(); this.screen = s; if (s) this.ui.append(s.el); }
  private menu(p: number, a: MenuAct) { if (this.fadeTo > 0 && this.fade > 0.05) return; if (this.screen) return this.screen.act(p, a); if (this.state === 'intro' && (a === 'ok' || a === 'pause')) this.t = INTRO; else if (this.state === 'race' && a === 'pause') this.pause(); }
  /** Covers the picture with ink, swaps the scene, and uncovers it. */
  private cut(f: () => void) { this.fadeTo = 1; this.after = f; }

  leave() { this.hud?.el.remove(); this.hud = null; this.intro?.remove(); this.intro = null; this.hush(); }
  private hush() { for (let i = 0; i < MAX_PLAYERS; i++) sound.engine(i, false, 0, 0, false); }
  home(now = false) {
    const go = () => { this.leave(); this.stageOff(); this.cup = null; const id = ['manor', 'carnival', 'ballroom', 'attic', 'kitchen'][this.seed++ % 5]; this.build(id, 'race', RIDES.map((_, i) => ({ human: -1, ghost: i, ride: (i * 3 + this.seed) % 8 })), 1); this.race!.time = 0; for (let i = 0; i < 60 * 9; i++) this.race!.step([]); this.race!.events.length = 0; this.view!.tick(); this.view!.tick(); this.state = 'menu'; this.t = 0; sound.music('menu'); this.show(new Title(this)); };
    if (now) go(); else { this.show(null); this.cut(go); }
  }
  private build(id: string, mode: Mode, entries: Entry[], views: number) {
    this.view?.dispose(); const T = TRACKS.find(t => t.id === id)!; this.trackId = id; const q = save.settings.quality, detail = q === 'low' ? 0.45 : q === 'medium' ? 0.75 : q === 'high' ? 1 : this.scale < 0.7 || views > 2 ? 0.6 : 0.9;
    this.race = new Race({ track: getTrack(id), laps: T.laps, cls: this.plan.cls, mode, entries, seed: ++this.seed, hexes: mode !== 'trial' && this.plan.hexes, grip: T.grip, gravity: T.gravity });
    this.view = new RaceView(this.race, id, detail, views); this.view.motion = save.settings.motion === 'calm' ? 0.15 : 1; this.printer.mat.uniforms.uInk.value.set(PALETTES[id].ink); this.printer.mat.uniforms.uFadeC.value.set(PALETTES[id].ink); this.acc = 0; this.rec = each(() => []); this.wait = false; this.hits = each(() => 0);
  }
  private entries(): Entry[] {
    const n = this.plan.players, S = save.settings, me: Entry[] = Array.from({ length: n }, (_, i) => ({ human: i, ghost: save.pick[i][0], ride: save.pick[i][1], assist: S.assist[i] })), rng = new Rng(++this.seed); if (this.plan.mode === 'trial' || (!this.plan.bots && n > 1)) return dress(me);
    const gs = rng.shuffle(GHOSTS.map((_, i) => i).filter(i => !me.some(m => m.ghost === i))), rs = rng.shuffle(RIDES.map((_, i) => i).filter(i => !me.some(m => m.ride === i))); while (rs.length < 8) rs.push(rng.int(8)); const bots = gs.slice(0, 8 - n).map((ghost, i) => ({ human: -1, ghost, ride: rs[i] })); return dress([...bots, ...me]);
  }
  startTrack(id: string) { this.cup = null; this.plan.last = id; this.begin(id, this.entries()); }
  startCup(id: string) { const e = this.entries(); this.cup = { id, tracks: CUPS.find(c => c.id === id)!.tracks, i: 0, points: e.map(() => 0), entries: e, showTotal: false }; this.begin(this.cup.tracks[0], e); }
  nextCup() { const c = this.cup!; c.i++; c.showTotal = false; this.begin(c.tracks[c.i], c.entries); }
  restart() { this.begin(this.trackId, this.cup ? this.cup.entries : this.race!.cfg.entries); }
  private begin(id: string, e: Entry[]) {
    // A phone or gamepad may have gone since everyone chose.
    this.input.forget(); if (!this.bot && this.input.missing().length) return this.show(new Join(this, () => this.begin(id, e), () => this.home(), false));
    this.show(null); this.cut(() => {
      this.leave(); this.stageOff(); const mode: Mode = this.plan.mode === 'trial' ? 'trial' : 'race'; this.build(id, mode, e, this.plan.players); this.note = ''; const T = TRACKS.find(t => t.id === id)!; if (mode === 'trial' && this.plan.players === 1) this.ghost(id);
      this.intro = h('div', { cls: 'intro' }, print(T.name), h('p', null, this.cup ? `${CUPS.find(c => c.id === this.cup!.id)!.name}, race ${this.cup.i + 1} of ${this.cup.tracks.length}` : T.tag)); this.ui.append(this.intro); this.state = 'intro'; this.t = 0; sound.music(id); this.renderer.compile(this.view!.world.scene, this.view!.cams[0].cam);
    });
  }
  private ghost(id: string) { const b = save.best[id + this.plan.cls]; if (!b?.run?.length) return; const r = b.run, rider = new Rider(b.ghost ?? 0, b.ride ?? 0); rider.alpha(0.42); rider.root.matrixAutoUpdate = false; this.view!.world.scene.add(rider.root); this.view!.ghostRun = { rider, at: t => { const q = Math.max(0, t) * RUN_HZ, i = Math.floor(q), f = q - i; if ((i + 1) * 4 + 3 >= r.length) return null; return [0, 1, 2, 3].map(k => (r[i * 4 + k] * (1 - f) + r[(i + 1) * 4 + k] * f) / 100); } }; }
  pause() { if (this.state !== 'race') return; this.state = 'paused'; this.hush(); sound.play('back'); this.show(new Pause(this)); }
  /** The key that closed the menu is still down: it must not cast. */
  resume() { this.show(null); this.state = 'race'; this.input.consumed(); for (const r of this.race!.racers) if (r.isHuman) r.prevCast = true; }
  /** Cup order. Equal points: whoever did better in the last race. */
  standings() { const c = this.cup!; return c.entries.map((e, i) => ({ e, i, p: c.points[i] })).sort((a, b) => b.p - a.p || (c.last?.[a.i] ?? 0) - (c.last?.[b.i] ?? 0)); }
  async fullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* not allowed here */ } }
  isFull() { return !!document.fullscreenElement; }
  /** Back to the page with all games. */
  quit() { location.href = '../'; }
  /** `p`: the player who earned it. The message shows in that player's view. */
  feat(id: string, p = 0) { if (save.feats.includes(id)) return; save.feats.push(id); persist(); this.toast.add(FEATS.find(f => f.id === id)!, p); }
  private place = (p: number) => (!this.hud ? 'corner' : this.hud.layout === 'one' ? 'one' : this.hud.layout + p);

  // --- Selection stage
  stageOn() { this.stage ??= new Stage(this.plan.players); this.state = 'stage'; }
  stageOff() { if (this.stage) { this.stage.dispose(); this.stage = null; if (this.view) { const p = PALETTES[this.trackId]; G.uShade.value.set(p.shade); G.uFog.value.set(p.hor); G.uFogR.value.set(...p.fog); G.uRim.value.set(p.rim); G.uSun.value.set(...p.sun).normalize(); } this.state = 'menu'; } }
  stagePick(p: number, g: number, r: number) { this.stage?.pick(p, g, r, this.plan.players > 1 ? PLAYER_COLORS[p] : undefined); }
  podium() {
    const order = this.standings(), me = order.map((o, i) => ({ ...o, i })).filter(o => o.e.human >= 0), best = me[0].i + 1; this.show(null);
    this.cut(() => { this.leave(); this.stage?.dispose(); this.stage = new Stage(); this.stage.podium(order.slice(0, 3).map(o => o.e)); this.state = 'podium'; sound.music('menu'); sound.play('finish'); this.show(new Podium(this, best, me.map(o => (me.length > 1 ? `Player ${o.e.human + 1}: ` : '') + `${o.i + 1}${['st', 'nd', 'rd'][o.i] ?? 'th'}` + (me.length > 2 ? '' : ` with ${o.p} points`)).join('  ·  '))); });
  }

  // --- Loop
  private rect(i: number, n: number): [number, number, number, number] { const W = innerWidth, H = innerHeight; if (n === 1) return [0, 0, W, H]; if (n > 2) return [(i % 2) * W / 2, (i >> 1) * H / 2, W / 2, H / 2]; return save.settings.split === 'side' ? [i * W / 2, 0, W / 2, H] : [0, i * H / 2, W, H / 2]; }
  frame = (now: number) => { requestAnimationFrame(this.frame); const raw = Math.max(0, (now - this.last) / 1000); this.last = now; this.adapt(raw); this.tick(Math.min(0.1, raw)); if (!this.lost) this.draw(); };
  /** Lowers or raises the inner resolution to keep 60 pictures per second. Resizing empties the canvas, so this comes before drawing. */
  private adapt(dt: number) {
    if (dt > 0.5 || document.hidden) return; this.frames.push(dt); this.spent += dt; if (save.settings.fps && (this.fpsT += dt) > 0.5) { this.fpsT = 0; this.fpsEl ??= document.body.appendChild(h('div', { cls: 'fps' })); const f = this.frames.slice(-30), a = f.reduce((x, y) => x + y, 0) / f.length; this.fpsEl.textContent = `${Math.round(1 / a)} fps, ${Math.round(this.scale * 100)} %`; }
    if (this.spent < 1 || this.frames.length < 12) return; this.spent = 0; const s = [...this.frames].sort((a, b) => a - b), med = s[s.length >> 1], hi = s[Math.floor(s.length * 0.83)]; this.frames.length = 0; if (save.settings.quality !== 'auto' || (this.state !== 'race' && this.state !== 'intro')) return;
    const top = Math.min(1, 1.5 / Math.min(devicePixelRatio || 1, 2)); if (med > 0.0205 || hi > 0.03) { this.scale = Math.max(0.45, this.scale * clamp(Math.sqrt(0.0155 / med), 0.65, 0.92)); this.resize(); this.hold = 6; if (this.view) this.view.fx.density = this.scale < 0.6 ? 0.5 : 1; } else if (med < 0.0172 && this.scale < top && --this.hold <= 0) { this.scale = Math.min(top, this.scale + 0.05); this.resize(); this.hold = 4; }
  }
  /** What this phone shows right now. */
  private look = (slot: number): Omit<View, 'v'> => {
    const p = this.input.whose(slot), many = this.plan.players > 1; if (p < 0) return { s: this.state === 'race' || this.state === 'intro' ? 'watch' : 'menu', p, many, c: '#fff3dc', name: '', spell: '', trial: false };
    const g = GHOSTS[save.pick[p][0]], r = this.state === 'race' || this.state === 'intro' ? this.race?.racers.find(q => q.e.human === p) : undefined;
    return { s: r ? 'race' : 'menu', p, many, c: many ? PLAYER_COLORS[p] : g.color, name: g.name, spell: r?.spell ?? '', trial: this.plan.mode === 'trial' };
  };
  tick(dt: number) {
    this.input.poll(); this.input.phones.tick(this.look); this.input.playing = this.state === 'race'; this.t += dt; this.fade = clamp(this.fade + Math.sign(this.fadeTo - this.fade) * dt * 4.5, 0, 1); if (this.fadeTo === 1 && this.fade >= 1) { const f = this.after; this.after = null; this.fadeTo = 0; f?.(); }
    this.toast.update(dt, this.state === 'paused' ? null : this.place); this.screen?.update?.(dt); if (this.stage) { this.stage.update(dt); return; } if (!this.race || !this.view) return;
    if (this.state === 'intro' && this.t >= INTRO) { this.intro?.remove(); this.intro = null; this.state = 'race'; this.hud = new Hud(this.race, this.input); this.ui.prepend(this.hud.el); if (!save.seen && this.plan.mode !== 'trial') { save.seen = true; persist(); } if (this.wait) { this.wait = false; this.pause(); } }
    if (this.state === 'race' || this.state === 'results' || this.state === 'menu') {
      this.acc = Math.min(this.acc + dt, 0.12); let inp: Input[] | null = null;
      while (this.acc >= DT) { this.input.countdown = this.race.time < 0 ? this.race.time : null; inp ??= this.bot ? [] : this.input.read(); this.step(inp); this.acc -= DT; } if (inp) this.input.consumed();
    }
    this.view.update(clamp(this.acc / DT, 0, 1), this.state === 'paused' ? 0 : dt); this.hud?.update(dt); this.noises();
  }
  private step(inp: Input[]) {
    const race = this.race!, view = this.view!; if (this.bot) for (const r of race.racers) if (r.isHuman) inp[r.e.human] = drive(race, r); race.step(inp); view.tick();
    if (race.cfg.mode === 'trial' && race.time >= 0 && race.tick % (60 / RUN_HZ) === 0) for (const r of race.racers) { if (!r.isHuman || r.done) continue; this.rec[r.e.human].push(...[r.dist, r.x, r.h, r.a + r.driftVis].map(v => Math.round(v * 100))); }
    for (const e of race.events) { view.onEvent(e); this.hud?.onEvent(e); if (this.state !== 'menu') this.hear(e); } race.events.length = 0; if (race.over && race.overT > 2.2 && this.state === 'race') this.finish();
    if (this.state === 'menu' && race.over && race.overT > 1 && this.screen instanceof Title && !this.after) this.cut(() => { const s = this.screen; if (s instanceof Title) { this.screen = null; s.el.remove(); this.home(true); } });
  }
  private pan(r: number) { const e = this.race!.racers[r]?.e; return !e || e.human < 0 || this.plan.players === 1 || layout(this.plan.players) === 'stack' ? 0 : e.human % 2 ? 0.4 : -0.4; }
  /** Sounds, rumble and achievements for one simulation event. */
  private hear(e: Ev) {
    const race = this.race!, S = sound, r = race.racers[e.r], me = r?.isHuman, p = this.pan(e.r), hum = r?.e.human ?? -1; switch (e.t) { case 'count': S.play('count'); return; case 'go': S.play('go'); return; case 'hex': S.play('hex'); S.dip(); return; case 'hexEnd': S.play('hexEnd'); return; case 'crash': S.play('crash'); return; case 'over': return; }
    if (e.t === 'cast' && race.racers.some(q => q.isHuman && Math.abs(q.dist - r.dist) < 60)) S.play(e.d.sp === 'quack' ? 'duck' : e.d.sp, p);
    if (r?.done && e.t !== 'finish') return; // The computer drives on after the finish: no sounds, rumble or achievements for that.
    if (e.t === 'hit' && e.d.by >= 0 && race.racers[e.d.by].isHuman && !me) S.play(e.d.k, 0); if (!me) return;
    switch (e.t) {
      case 'hit': S.play(e.d.k, p); this.input.rumble(hum, 0.9, 260); this.hits[hum]++; break; case 'boost': S.play('boost', p); this.input.rumble(hum, 0.35, 120); if (e.d === 'drift3') this.feat('DRIFT3', hum); break; case 'charge': S.play('charge', p, [1, 1.26, 1.5][e.d - 1]); break;
      case 'wall': if (e.d > 4) { S.play('wall', p); this.input.rumble(hum, 0.4, 90); } break; case 'final': S.play('final'); if (race.cfg.mode === 'race') S.music(this.trackId, true); break; case 'finish': S.play('finish'); break; case 'rankUp': S.play('up', p); break; case 'dodge': S.play('dodge', p); this.feat('DODGE', hum); break; case 'portal': S.play('portal', p); this.feat('PORTAL', hum); break; case 'drift': break;
      case 'cast': if (e.d.sp === 'quack' && race.events.filter(q => q.t === 'hit' && q.d.k === 'duck' && q.d.by === e.r).length >= 2) this.feat('QUACK2', hum); break; default: S.play(e.t, p);
    }
  }
  private noises() {
    const race = this.race!; if (this.state !== 'race' && this.state !== 'results') return; for (const r of race.racers) { const p = r.e.human; if (p < 0) continue; const pan = this.pan(r.i), on = r.fallT <= 0 && race.time > -COUNTDOWN && !race.over; sound.engine(p, on, race.time < 0 ? r.launch * 14 : r.v, pan, r.boostT > 0 || r.cometT > 0, Math.min(1, Math.sqrt(2 / this.plan.players))); const f = Math.floor(r.leg / Math.PI); if (f !== this.feet[p]) { this.feet[p] = f; if (on && r.grounded && (r.v > 2 || r.launch > 0) && r.duckT <= 0) sound.hoof(RIDES[r.e.ride].id, pan, r.v); } }
  }
  private finish() {
    const race = this.race!, res = race.results(), hum = res.filter(r => r.racer.isHuman), multi = race.racers.length > 1; this.state = 'results'; save.stats.races++; const w = res[0].racer; this.note = '';
    if (multi && w.isHuman) { if (race.racers.length > 2) { this.feat('FIRST_WIN'); if (race.cfg.cls === 2) this.feat('UNHINGED'); if (!this.hits[w.e.human]) this.feat('CLEAN'); } } if (hum.length === 2) { const a = hum[0].racer.e.human; save.stats.wins[a]++; this.note = `Player ${a + 1} wins the duel. All-time score ${save.stats.wins[0]} : ${save.stats.wins[1]}`; } else if (hum.length > 2) this.note = `Player ${hum[0].racer.e.human + 1} beats the other players.`;
    if (race.cfg.mode === 'trial') for (const r of hum) { if (r.dnf) continue; const k = this.trackId + race.cfg.cls, b = save.best[k]; if (!b || r.time < b.time) { save.best[k] = { time: r.time, lap: Math.min(r.best, b?.lap ?? 1e9), ghost: r.racer.e.ghost, ride: r.racer.e.ride, run: this.rec[r.racer.e.human] }; this.note = b ? `New record, ${(b.time - r.time).toFixed(2)} s faster!` : 'First time on the board. Your ghost will race you next time.'; if (b) this.feat('GHOST'); } else if (!this.note) this.note = `The record stays at ${(b.time).toFixed(2)} s.`; }
    if (this.cup) { this.cup.last = []; res.forEach((r, i) => { this.cup!.points[r.racer.i] += POINTS[i] ?? 0; this.cup!.last![r.racer.i] = i; }); if (this.cup.i === this.cup.tracks.length - 1 && this.cup.entries.length > 2) { const b = this.standings().findIndex(q => q.e.human >= 0) + 1, k = this.cup.id + this.plan.cls; if (!save.cups[k] || b < save.cups[k]) save.cups[k] = b; if (b === 1) this.feat('CUP_' + this.cup.id.toUpperCase()); } }
    persist(); this.leave(); sound.music('menu'); this.show(new Results(this));
  }
  draw() {
    const P = this.printer; if (this.stage) { const n = this.state === 'podium' ? 1 : this.plan.players; P.mat.uniforms.uInk.value.set('#1a0b2e'); for (let i = 0; i < n; i++) { const [x, y, w, H] = n === 1 ? [0, 0, innerWidth, innerHeight] : [i * innerWidth / n, 0, innerWidth / n, innerHeight]; P.draw(this.stage.scene, this.stage.camera(i, n, w / H), x, y, w, H, 0, this.fade); } return; }
    const V = this.view, R = this.race; if (!V || !R) return; P.mat.uniforms.uInk.value.set(PALETTES[this.trackId].ink); const live = this.state === 'race' || this.state === 'paused' || this.state === 'results', n = live ? V.cams.length : 1, hum = R.racers.filter(r => r.isHuman).sort((a, b) => a.e.human - b.e.human), dt = this.state === 'paused' ? 0 : Math.min(0.05, this.frames[this.frames.length - 1] ?? 0.016), al = clamp(this.acc / DT, 0, 1);
    for (let i = 0; i < n; i++) { const [x, y, w, H] = this.rect(i, n), c = live ? V.chase(i, V.actors[hum[i].i], al, dt, w / H) : V.cinema(0, this.t, w / H, this.state === 'menu'); V.look(i, P.pixels(H)); const back = V.clearLens(c.cam); P.draw(V.world.scene, c.cam, x, y, w, H, live && V.motion > 0.5 ? c.speed : 0, Math.max(this.fade, c.cut * 0.8)); back(); }
  }
}

/** Turntable for choosing a racer, and the winners' podium. */
class Stage {
  scene = new THREE.Scene(); riders: (Rider | null)[] = []; cams = each(() => new THREE.PerspectiveCamera(38, 1, 0.3, 200)); private t = 0; private pop: number[] = []; private isPodium = false; private bg: THREE.Mesh[] = [];
  /** n: how many choose. With several, each part has the colour of its player. */
  constructor(n = 1) {
    G.uShade.value.set('#7a55d8'); G.uFog.value.set('#ff2e88'); G.uFogR.value.set(500, 900); G.uRim.value.set('#ffffff'); G.uSun.value.set(-0.45, 0.8, 0.55).normalize(); G.uDark.value = 0;
    for (let i = 0; i < n; i++) { const g = new Geo().cyl(3.4, 3.8, 0.7, { p: [0, -0.36, 0], c: '#1a0b2e' }, 40).cyl(3.2, 3.2, 0.12, { p: [0, 0.02, 0], c: '#ffd23f' }, 40).cyl(2.5, 2.5, 0.14, { p: [0, 0.03, 0], c: n > 1 ? PLAYER_COLORS[i] : '#ff4d2e' }, 40); for (let k = 0; k < 22; k++) g.sph(0.14, { p: [Math.cos(k * 0.2856) * 3.62, -0.2, Math.sin(k * 0.2856) * 3.62], c: '#fff3dc', g: 1 }, 6); const m = new THREE.Mesh(g.build(), ink()); m.position.x = i * 400; this.scene.add(m); this.bg.push(this.back(i * 400, n > 1 ? [['#5fa80f', '#a4e02a', '#dcf78f'], ['#0b63c9', '#19b5fe', '#7fdcff'], ['#c41f6b', '#ff4f9e', '#ffa3cc'], ['#d96a00', '#ff9a1f', '#ffcf85']][i] : ['#d9281a', '#ff4d2e', '#ff9a5c'])); }
  }
  private back(x: number, c: string[]) { const g = new Geo(); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283, s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(Math.cos(a) * 60, Math.sin(a) * 60); s.lineTo(Math.cos(a + 0.175) * 60, Math.sin(a + 0.175) * 60); s.closePath(); g.add(new THREE.ShapeGeometry(s), { p: [0, 0, 0.05], c: c[1], g: 1 }); } g.add(new THREE.PlaneGeometry(120, 120), { c: c[0], g: 1 }).add(new THREE.CircleGeometry(4.7, 48), { p: [0, 0, 0.1], c: c[2], g: 1 }); const m = new THREE.Mesh(g.build(), ink({ line: 0, rim: 0 })); m.position.set(x, 1.8, -14); this.scene.add(m); return m; }
  pick(p: number, g: number, r: number, color?: string) { const o = this.riders[p]; if (o && o.g === g && o.r === r) return; o?.dispose(); const n = new Rider(g, r, color); n.root.position.set(p * 400, 0.1, 0); this.scene.add(n.root); this.riders[p] = n; this.pop[p] = 1; }
  private fx: Fx | null = null;
  podium(e: Entry[]) { this.isPodium = true; this.fx = new Fx(this.scene); this.riders.forEach(r => r?.dispose()); const H = [2.6, 1.7, 1.0], X = [0, -4.2, 4.2]; this.riders = e.map((q, i) => { const m = new THREE.Mesh(new Geo().box(3.9, H[i], 3.6, { p: [0, H[i] / 2, 0], c: ['#ffd23f', '#d7e3ea', '#ff8a3c'][i] }, 0.12).build(), ink()); m.position.set(X[i], -0.3, 0); this.scene.add(m); const r = new Rider(q.ghost, q.ride, q.color); r.root.position.set(X[i], H[i] - 0.3, 0); this.scene.add(r.root); return r; }); this.pop = [1, 1, 1]; }
  update(dt: number) { this.t += dt; G.uTime.value = this.t; if (this.fx) { if (Math.random() < 0.5) this.fx.burst(new THREE.Vector3((Math.random() - 0.5) * 16, 10, (Math.random() - 0.5) * 5), { n: 2, col: ['#ff2e88', '#ffe14d', '#00d9ff', '#a4e02a', '#ffffff'], shape: 1, size: 0.22, speed: 3, up: -1, g: 3, life: 3 }); this.fx.update(dt); } this.bg.forEach(b => (b.rotation.z = this.t * 0.06)); this.riders.forEach((r, i) => { if (!r) return; this.pop[i] = damp(this.pop[i], 0, 7, dt); const k = 1 + Math.sin(this.pop[i] * 9) * this.pop[i] * 0.22, hop = this.isPodium ? Math.abs(Math.sin(this.t * 5 + i)) * (i === 0 ? 0.6 : 0.25) : 0; r.root.scale.set(2 - k, k, 2 - k); r.root.rotation.y = this.isPodium ? Math.PI + Math.sin(this.t * 1.5 + i) * 0.4 : Math.PI + 0.55 + Math.sin(this.t * 0.7 + i) * 0.75; if (this.isPodium) r.ride.position.y = hop; r.pose(this.t * 11, 0.62, { time: this.t, steer: Math.sin(this.t * 1.3) * 0.5 }); if (this.isPodium) r.ride.position.y += hop; }); }
  camera(i: number, n: number, aspect: number) { const c = this.cams[i]; c.aspect = aspect; if (this.isPodium) { c.position.set(Math.sin(this.t * 0.3) * 2, 4.2, 15); c.lookAt(0, 2.5, 0); c.fov = aspect < 1.2 ? 60 : 42; } else { c.position.set(i * 400, 2.9, 11.2); c.lookAt(i * 400, n === 1 ? -0.5 : -0.75, 0); c.fov = n === 1 ? 38 : 42; if (aspect < 0.75) c.fov = 50; } c.updateProjectionMatrix(); return c; }
  dispose() { this.riders.forEach(r => r?.dispose()); for (const o of this.scene.children) if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); }); }
}
