import { clamp, damp, lerp, mod, Rng } from './math.ts';
import { hazardPose, SHOULDER, Track } from './track.ts';
import { BLOOM, CLASSES, EMBER, type HexId, HEX_IDS, RIDES, type SpellId, spellFor, TIDE, VOID } from './data.ts';
import { drive } from './ai.ts';

export interface Input { steer: number; gas: boolean; brake: boolean; drift: boolean; cast: boolean }
export const noInput = (): Input => ({ steer: 0, gas: false, brake: false, drift: false, cast: false });
export type Mode = 'race' | 'trial' | 'candle';
export interface Entry { human: number; ghost: number; ride: number; assist?: boolean }
export interface RaceConfig { track: Track; laps: number; cls: number; mode: Mode; entries: Entry[]; seed: number; hexes: boolean; grip?: number; gravity?: number }
export type HitKind = 'spin' | 'tumble' | 'squash' | 'duck';
export interface Ev { t: string; r: number; d?: any }

export const DT = 1 / 60;
export const COUNTDOWN = 3.6;
export const DRIFT_LEVELS = [0.55, 1.2, 2.1];
export const CANDLE_GOAL = 60;
export const HEX_TIME = 14;

export class Racer {
  dist = 0; x = 0; h = 0; vh = 0; v = 0; a = 0; slide = 0; steer = 0;
  grounded = true; driftDir = 0; charge = 0; driftVis = 0; armed = false; air = 0; fromRamp = false; trick = false; trickT = 0; armedT = 0;
  boostT = 0; boostP = 0; draft = 0; launch = 0;
  spinT = 0; tumbleT = 0; squashT = 0; duckT = 0; giantT = 0; cometT = 0; jarT = 0; invT = 0; cloudT = 0; cloudCd = 0; fallT = 0; portalCd = 0;
  runes: number[] = []; runeFlash = 0;
  rank = 0; lap = 0; lapStart = 0; lapTimes: number[] = []; done = false; time = 0; souls = 0; stealCd = 0;
  prevDrift = false; prevCast = false; warp = false; leg = 0; wallCd = 0; hazardCd = 0; rampCd = 0;
  ai = { lane: 0, castAt: 2, skill: 1, wob: 0, driftHold: 0, hop: 0 };
  stats: { top: number; acc: number; turn: number; mass: number };
  i: number; e: Entry; constructor(i: number, e: Entry) { this.i = i; this.e = e;
    const r = RIDES[e.ride];
    this.stats = { top: 1 + (r.speed - 3) * 0.008, acc: 1 + (r.accel - 3) * 0.16, turn: 1 + (r.handling - 3) * 0.055, mass: 1 + (r.weight - 3) * 0.2 };
  }
  get isHuman() { return this.e.human >= 0; }
  get helpless() { return this.spinT > 0 || this.tumbleT > 0 || this.fallT > 0; }
  get driftLevel() { return this.charge >= DRIFT_LEVELS[2] ? 3 : this.charge >= DRIFT_LEVELS[1] ? 2 : this.charge >= DRIFT_LEVELS[0] ? 1 : 0; }
}

export interface Puddle { id: number; s: number; x: number; ttl: number; owner: number; age: number }
export interface Wave { id: number; dist: number; ttl: number; owner: number; hit: number[] }
export interface Moth { id: number; dist: number; x: number; h: number; ttl: number; owner: number; target: number; wob: number }
export interface Drop { id: number; s: number; x: number; t: number; kind: number }

export class Race {
  time = -COUNTDOWN; tick = 0; racers: Racer[] = []; order: Racer[] = []; events: Ev[] = [];
  puddles: Puddle[] = []; waves: Wave[] = []; moths: Moth[] = []; drops: Drop[] = [];
  runeCd: number[]; hex: { id: HexId; t: number } | null = null; hexBag: HexId[]; hexLap = 1; hexQueue = 0; over = false; overT = 0; firstHumanDone = -1;
  candle: { holder: number; s: number; x: number; free: boolean } | null = null;
  rng: Rng; private uid = 1; private dropT = 0;
  readonly L: number; readonly track: Track;

  cfg: RaceConfig; constructor(cfg: RaceConfig) { this.cfg = cfg;
    this.track = cfg.track; this.L = cfg.track.L; this.rng = new Rng(cfg.seed);
    this.runeCd = cfg.track.f.runes.map(() => 0);
    this.hexBag = this.rng.shuffle([...HEX_IDS]);
    const n = cfg.entries.length;
    cfg.entries.forEach((e, i) => {
      const r = new Racer(i, e);
      // Racers line up two by two behind the line.
      const row = Math.floor(i / 2);
      r.dist = -5 - row * 5 - (i % 2) * 2; r.x = n === 1 ? 0 : (i % 2 ? 1 : -1) * Math.min(3, this.track.hwAt(0) * 0.42);
      r.ai.lane = this.rng.range(-0.3, 0.3); r.ai.skill = this.rng.range(0.965, 1.015); r.ai.castAt = this.rng.range(1, 4);
      this.racers.push(r);
    });
    this.order = [...this.racers]; this.rankAll();
    if (cfg.mode === 'candle') this.candle = { holder: -1, s: 130, x: 0, free: true };
  }

  emit(t: string, r = -1, d?: any) { this.events.push({ t, r, d }); }
  get gravity() { return (this.cfg.gravity ?? 1) * 27 * (this.hex?.id === 'moon' ? 0.34 : 1); }
  get grip() { return (this.cfg.grip ?? 1) * (this.hex?.id === 'butter' ? 0.45 : 1); }

  step(inputs: Input[]) {
    const dt = DT, prev = this.time;
    this.time += dt; this.tick++;
    for (let c = 3; c >= 0; c--) if (prev < -c && this.time >= -c) this.emit(c ? 'count' : 'go', -1, c);
    if (this.hex) { this.hex.t -= dt; if (this.hex.t <= 0) { this.emit('hexEnd', -1, this.hex.id); this.hex = null; } }
    if (this.hexQueue > 0 && (this.hexQueue -= dt) <= 0) this.startHex();
    for (const r of this.racers) {
      const auto = !r.isHuman || r.done;
      this.stepRacer(r, auto ? drive(this, r) : inputs[r.e.human] ?? noInput(), dt);
    }
    this.collide(dt); this.stepThings(dt); this.stepCandle(dt); this.rankAll(); this.checkOver(dt);
  }

  startHex(id?: HexId) {
    if (!id) { if (!this.hexBag.length) this.hexBag = this.rng.shuffle([...HEX_IDS]); id = this.hexBag.pop()!; }
    this.hex = { id, t: HEX_TIME }; this.dropT = 0.5; this.emit('hex', -1, id);
    if (id === 'runes') this.runeCd.fill(0);
  }

  topSpeed(r: Racer) {
    const c = CLASSES[this.cfg.cls]; let v = c.speed * r.stats.top;
    if (!r.isHuman || r.done) v *= c.ai * r.ai.skill * this.rubber(r);
    if (this.hex?.id === 'turbo') v *= 1.2;
    if (this.candle && !this.candle.free) {
      const h = this.racers[this.candle.holder], d = h.dist - r.dist;
      v *= r === h ? 0.93 : clamp(1 + d * 0.0016, 0.72, 1.16);
    }
    if (r.duckT > 0) v *= 0.68;
    if (r.squashT > 0) v *= 0.62;
    if (r.giantT > 0) v *= 1.08;
    if (r.cloudT > 0) v *= 1.06;
    if (r.cometT > 0) return v * 1.48;
    const off = Math.abs(r.x) > this.track.hwAt(r.dist) + 0.3 && r.h < 0.2;
    if (r.boostT > 0) return v * (1 + r.boostP) * (off ? 0.9 : 1);
    if (off && r.giantT <= 0) v *= 0.55;
    return v;
  }
  /** Computer racers ease off far ahead of the humans and push harder far behind them. */
  private rubber(r: Racer) {
    let best = -Infinity; for (const q of this.racers) if (q.isHuman && q !== r) best = Math.max(best, q.dist);
    if (best === -Infinity || r.done) return 1;
    return 1 + clamp((best - r.dist) / 900, -0.1, 0.07);
  }

  boost(r: Racer, t: number, p: number, why: string) { r.boostT = Math.max(r.boostT, t); r.boostP = Math.max(p, r.boostT > 0 ? r.boostP * 0.6 : 0); this.emit('boost', r.i, why); }

  private stepRacer(r: Racer, inp: Input, dt: number) {
    const tr = this.track; r.warp = false;
    const dec = (k: 'spinT' | 'tumbleT' | 'squashT' | 'duckT' | 'giantT' | 'cometT' | 'jarT' | 'invT' | 'cloudCd' | 'portalCd' | 'stealCd' | 'runeFlash' | 'wallCd' | 'hazardCd' | 'trickT' | 'rampCd') => { if (r[k] > 0) r[k] = Math.max(0, r[k] - dt); };
    const wasGiant = r.giantT > 0;
    dec('spinT'); dec('tumbleT'); dec('squashT'); dec('duckT'); dec('giantT'); dec('cometT'); dec('jarT'); dec('invT'); dec('cloudCd'); dec('portalCd'); dec('stealCd'); dec('runeFlash'); dec('wallCd'); dec('hazardCd'); dec('trickT'); dec('rampCd');
    if (wasGiant && r.giantT <= 0) this.emit('shrink', r.i);
    const press = inp.drift && !r.prevDrift, release = !inp.drift && r.prevDrift, castP = inp.cast && !r.prevCast;
    r.prevDrift = inp.drift; r.prevCast = inp.cast;

    if (this.time < 0) {
      // Holding the gas at the right moment of the countdown gives a rocket start.
      r.launch = inp.gas ? r.launch + dt : 0; r.leg += dt * (inp.gas ? 14 : 2);
      return;
    }
    if (r.launch > 0) { if (r.launch > 0.25 && r.launch < 1.15) this.boost(r, 1.1, 0.3, 'start'); else if (r.launch > 2.6) { r.spinT = 0.7; this.emit('hit', r.i, { k: 'spin', by: -1 }); } r.launch = 0; }

    if (r.fallT > 0) {
      r.fallT -= dt; r.v *= 0.98;
      if (r.fallT <= 0) this.respawn(r);
      return;
    }

    const stunned = r.spinT > 0 || r.tumbleT > 0;
    // Speed
    const top = this.topSpeed(r);
    let acc = 15 * r.stats.acc;
    if (stunned) r.v = damp(r.v, top * 0.22, 3.2, dt);
    else if (inp.brake && r.boostT <= 0 && r.cometT <= 0) r.v = Math.max(r.v - 38 * dt, inp.gas ? 6 : 0);
    else if (inp.gas || r.cometT > 0) {
      if (r.boostT > 0 || r.cometT > 0) acc = 60;
      if (r.v < top) r.v = Math.min(top, r.v + acc * (1.25 - 0.95 * clamp(r.v / top, 0, 1)) * dt * (r.v < 8 ? 1.6 : 1));
      else r.v = damp(r.v, top, 2.2, dt);
    } else r.v = damp(r.v, 0, 0.9, dt);
    if (r.boostT > 0) { r.boostT -= dt; if (r.boostT <= 0) r.boostP = 0; }

    // Steering
    const slip = this.grip;
    r.steer = damp(r.steer, stunned ? 0 : clamp(inp.steer, -1, 1), (inp.steer === 0 ? 14 : 9) * (0.4 + 0.6 * slip), dt);
    const k = tr.kAt(r.dist);
    const sp = clamp(r.v / 14, 0, 1), maxTurn = lerp(1.75, 1.12, clamp(r.v / 36, 0, 1)) * r.stats.turn * sp * (r.duckT > 0 ? 0.8 : 1);
    if (press && !stunned) {
      if (r.grounded) { r.vh = this.hex?.id === 'moon' ? 8.5 : 6.2; r.grounded = false; r.armed = true; r.fromRamp = false; r.h += 0.01; this.emit('hop', r.i); }
      else if (r.fromRamp && !r.trick) { r.trick = true; r.trickT = 0.6; this.emit('trick', r.i); }
    }
    if (r.grounded && r.armed && inp.drift && !stunned && Math.abs(inp.steer) > 0.2 && r.v > 12 && !r.driftDir) { r.driftDir = Math.sign(inp.steer); r.charge = 0; r.armed = false; this.emit('drift', r.i); }
    // A key that is simply held down must not turn into a drift at the next bend.
    if (!inp.drift || (r.grounded && r.armed && (r.armedT += dt) > 0.3)) r.armed = false; if (!r.grounded) r.armedT = 0;
    let rate = r.steer * maxTurn;
    if (r.driftDir) {
      rate = r.driftDir * maxTurn * (1.02 + 0.68 * r.steer * r.driftDir);
      if (r.grounded) {
        const lv = r.driftLevel;
        r.charge += dt * (1 + 0.45 * Math.max(0, r.steer * r.driftDir)) * (this.hex?.id === 'butter' ? 2 : 1);
        if (r.driftLevel > lv) this.emit('charge', r.i, r.driftLevel);
      }
      if (release || stunned || r.v < 9) {
        const lv = r.driftLevel; r.driftDir = 0; r.charge = 0;
        if (lv && !stunned && release) this.boost(r, [0, 0.65, 1.15, 1.9][lv], [0, 0.24, 0.3, 0.36][lv], 'drift' + lv);
      }
    }
    r.driftVis = damp(r.driftVis, r.driftDir ? r.driftDir * (0.42 + 0.22 * r.steer * r.driftDir) : 0, 9, dt);
    const airK = r.grounded ? 1 : 0.55;
    r.a += rate * airK * dt;
    // Gentle help: straighten when nobody steers, and lean away from the edge.
    if (Math.abs(inp.steer) < 0.1 && !r.driftDir) r.a = damp(r.a, 0, r.e.assist || !r.isHuman ? 2.6 : 0.7, dt);
    const hw = tr.hwAt(r.dist);
    if (r.e.assist && r.isHuman && !r.done) {
      const edge = hw - 1.6 - Math.abs(r.x), out = Math.sign(r.x) * r.a;
      if (edge < 1.5 && out > -0.05) r.a -= Math.sign(r.x) * clamp((1.5 - edge) * 1.7, 0, 3.4) * dt * sp;
    }

    // Movement in road space
    const cosA = Math.cos(r.a), sinA = Math.sin(r.a);
    const ds = (r.v * cosA * dt) / Math.max(0.35, 1 - r.x * k);
    r.dist += ds; r.a = clamp(r.a - k * ds, -1.2, 1.2);
    // On a slippery floor the road's bend pushes racers outwards.
    r.slide += -k * r.v * r.v * (1 - Math.min(1, slip)) * 0.62 * dt; r.slide = damp(r.slide, 0, 1.2 + 4 * slip, dt);
    r.x += (r.v * sinA + r.slide) * dt;
    r.leg += dt * (3 + r.v * 0.75) * (r.tumbleT > 0 ? 1.6 : 1);

    // Height
    const wasG = r.grounded, surf = r.h > 5 ? 0 : tr.surface(r.dist, r.x), gap = tr.inGap(r.dist);
    if (r.grounded) {
      if (surf > r.h + 1.3 && surf > 1.3) { r.v *= 0.7; r.x += (r.x > 0 ? 1 : -1) * 0.1; }
      if (surf < r.h - 0.5) {
        // Off the end of a ramp.
        r.grounded = false; r.fromRamp = true; r.trick = false; r.vh = Math.max(8.6, r.v * 0.27); r.air = 0; this.emit('jump', r.i);
      } else if (gap && surf <= 0) { r.grounded = false; r.fromRamp = false; r.vh = 0; }
      else r.h = surf;
    }
    if (!r.grounded) {
      r.vh -= this.gravity * dt; r.h += r.vh * dt; r.air += dt;
      if (r.h <= surf) {
        const out = tr.edgeAt(r.dist) === 2 && Math.abs(r.x) > hw + 0.5;
        if ((gap && surf <= 0) || out) { if (r.h < -1.2) this.fall(r); }
        else {
          const hard = r.vh; r.h = surf; r.vh = 0; r.grounded = true; r.air = 0;
          if (r.trick) { this.boost(r, 0.9, 0.28, 'trick'); r.trick = false; } else if (hard < -5) this.emit('land', r.i);
          r.fromRamp = false; if (r.giantT > 0) this.emit('thud', r.i);
        }
      }
    }
    if (wasG && !r.grounded) r.air = 0;

    // Edges
    const e = tr.edgeAt(r.dist), lim = hw + (e === 1 ? SHOULDER : 0) - 0.7;
    if (e === 2) { if (r.grounded && Math.abs(r.x) > hw + 0.5) { if (r.cometT > 0) r.x = Math.sign(r.x) * (hw + 0.4); else { r.grounded = false; r.vh = 0; r.fromRamp = false; } } }
    else if (Math.abs(r.x) > lim && r.h < 9) {
      const side = Math.sign(r.x), into = side * (r.v * Math.sin(r.a) + r.slide);
      r.x = side * lim;
      if (into > 0) {
        r.a = -side * Math.min(0.32, Math.abs(r.a) * 0.45); r.slide = -side * Math.min(5, 1 + into * 0.35);
        if (into > 5) { r.v *= 1 - clamp(into / 60, 0, 0.3); if (r.driftDir === -side || into > 11) { r.driftDir = 0; r.charge = 0; } }
        if (r.wallCd <= 0 && into > 2.5) { this.emit('wall', r.i, into); r.wallCd = 0.35; }
      }
    }

    if (castP && !stunned && r.duckT <= 0) this.cast(r);
    this.interact(r, dt);

    // Laps
    const lap = Math.floor(r.dist / this.L) + 1;
    if (lap > r.lap) {
      if (r.lap > 0) { r.lapTimes.push(this.time - r.lapStart); this.emit('lap', r.i, lap); }
      r.lapStart = this.time; r.lap = lap;
      if (this.cfg.mode !== 'candle') {
        if (lap > this.cfg.laps && !r.done) { r.done = true; r.time = this.time; this.emit('finish', r.i); }
        else if (lap === this.cfg.laps && this.cfg.laps > 1) this.emit('final', r.i);
      }
      if (this.cfg.hexes && lap > this.hexLap && (this.cfg.mode === 'candle' || lap <= this.cfg.laps)) { this.hexLap = lap; this.hexQueue = 1.2; }
    }
  }

  private fall(r: Racer) {
    r.fallT = 1.35; r.driftDir = 0; r.charge = 0; r.boostT = 0; this.emit('fall', r.i);
    if (this.candle?.holder === r.i) this.passCandle(r, -1);
    if (r.cloudT > 0) r.cloudT = 0;
  }
  private respawn(r: Racer) {
    // Never set anybody down in or just before a gap: they could not gain enough speed.
    for (const g of this.track.f.gaps) { const d = this.track.delta(r.dist, g.s1); if (d > -1 && d < 34) { r.dist += d + 4; break; } }
    r.x = clamp(this.track.lineAt(r.dist), -2, 2); r.h = 5; r.vh = 0; r.v = 10; r.a = 0; r.slide = 0; r.grounded = false; r.fromRamp = false; r.trick = false; r.armed = false;
    r.invT = 2; r.warp = true; this.emit('respawn', r.i);
  }

  private interact(r: Racer, _dt: number) {
    const tr = this.track, f = tr.f, L = this.L, s = mod(r.dist, L);
    if (r.h < 0.8) for (const p of f.pads) {
      const d = mod(s - p.s, L);
      if (d < p.len && Math.abs(r.x - p.x) < p.w / 2 + 0.7 && r.boostT < 0.7) this.boost(r, 0.95, 0.32, 'pad');
    }
    if (r.h < 2.6 && r.duckT <= 0 && this.cfg.mode !== 'trial') for (let i = 0; i < f.runes.length; i++) {
      if (this.runeCd[i] > 0) continue;
      const q = f.runes[i];
      if (Math.abs(tr.delta(s, q.s)) < 1.7 && Math.abs(r.x - q.x) < 1.55) this.pickRune(r, i, q.type);
    }
    if (r.portalCd <= 0 && r.h < 3) for (const p of f.portals) {
      if (Math.abs(tr.delta(s, p.s)) < 1.4 && Math.abs(r.x - p.x) < 1.9) {
        this.emit('portal', r.i, { s: p.s, x: p.x });
        r.dist += mod(p.to - s, L); r.x = p.toX; r.a = 0; r.h = 0.6; r.vh = 3; r.grounded = false; r.fromRamp = false; r.slide = 0; r.warp = true; r.portalCd = 2; r.invT = Math.max(r.invT, 0.8);
        this.boost(r, 0.9, 0.3, 'portal'); break;
      }
    }
    if (r.hazardCd <= 0) for (const z of f.hazards) {
      if (Math.abs(tr.delta(s, z.s)) > z.r + 1.5 && z.kind !== 'roller') continue;
      const p = hazardPose(z, Math.max(0, this.time), L); if (!p.on) continue;
      if (Math.abs(tr.delta(s, p.s)) > z.r + 0.7 || Math.abs(r.x - p.x) > z.r + 0.7 || r.h > (z.kind === 'geyser' ? 2 : p.h + z.r * 1.4)) continue;
      if (z.kind === 'geyser') {
        r.vh = 13.5; r.h = Math.max(r.h, 0.1); r.grounded = false; r.fromRamp = true; r.trick = false; r.hazardCd = 1; this.emit('geyser', r.i);
      } else if (z.kind === 'pillar') {
        r.hazardCd = 0.5;
        if (r.cometT > 0 || r.giantT > 0) { this.emit('smash', r.i); continue; }
        const side = Math.sign(r.x - p.x) || 1; r.slide = side * 9; r.a = side * 0.25; r.v *= 0.5; r.driftDir = 0; r.charge = 0; this.emit('wall', r.i, 12);
      } else if (this.hit(r, z.kind === 'stomper' ? 'squash' : z.kind === 'ghost' ? 'spin' : 'tumble', -1)) r.hazardCd = 1.2;
    }
  }

  private pickRune(r: Racer, i: number, type: number) {
    if (type === VOID) { if (r.runes[0] === VOID) return; r.runes = [VOID]; }
    else {
      if (r.runes.length >= 2 || r.runes[0] === VOID) return;
      r.runes.push(type);
      // Luck favours whoever is behind.
      const back = this.racers.length > 2 && r.rank >= this.racers.length / 2 && this.rng.next() < 0.45;
      if (r.runes.length < 2 && (back || this.hex?.id === 'runes')) r.runes.push(type);
    }
    this.runeCd[i] = this.hex?.id === 'runes' ? 0.6 : type === VOID ? 14 : 3.5; r.runeFlash = 0.5; this.emit('rune', r.i, type);
    if (!r.isHuman) r.ai.castAt = this.time + this.rng.range(0.8, 4.5);
  }

  private ahead(r: Racer, range = 1e9) { return this.order.filter(q => q !== r && !q.done && q.fallT <= 0 && q.dist > r.dist && q.dist - r.dist < range).sort((a, b) => a.dist - b.dist); }
  private behind(r: Racer, range = 1e9) { return this.order.filter(q => q !== r && !q.done && q.fallT <= 0 && q.dist <= r.dist && r.dist - q.dist < range).sort((a, b) => b.dist - a.dist); }

  cast(r: Racer) {
    const sp = spellFor(r.runes); if (!sp || r.done) return;
    if (sp === 'switch') {
      const c = this.ahead(r, 260).slice(0, 3), q = c[c.length - 1];
      if (!q) { this.emit('fizzle', r.i); return; }
      for (const k of ['dist', 'x', 'h', 'vh', 'a'] as const) { const t = r[k]; r[k] = q[k]; q[k] = t; }
      const g = r.grounded; r.grounded = q.grounded; q.grounded = g;
      r.warp = q.warp = true; r.driftDir = q.driftDir = 0; r.v = Math.max(r.v, 22); r.invT = q.invT = 1; r.portalCd = q.portalCd = 1;
      r.runes = []; this.emit('cast', r.i, { sp, to: q.i }); this.emit('swapped', q.i, r.i); return;
    }
    r.runes = [];
    this.emit('cast', r.i, { sp });
    switch (sp) {
      case 'hotseat': this.boost(r, 1.05, 0.34, 'spell'); break;
      case 'tea': this.puddles.push({ id: this.uid++, s: mod(r.dist - 3.2, this.L), x: r.x, ttl: 26, owner: r.i, age: 0 }); break;
      case 'jar': r.jarT = 9; break;
      case 'comet': r.cometT = 3; r.spinT = 0; r.duckT = 0; r.squashT = 0; break;
      case 'giant': r.giantT = 6; r.squashT = 0; r.duckT = 0; break;
      case 'wave': this.waves.push({ id: this.uid++, dist: r.dist + 4, ttl: 5, owner: r.i, hit: [r.i] }); break;
      case 'moths': {
        const t = this.ahead(r); for (let i = 0; i < 3; i++) this.moths.push({ id: this.uid++, dist: r.dist + 2, x: r.x + (i - 1) * 1.6, h: 1.4, ttl: 5.5 + i * 0.3, owner: r.i, target: t[Math.min(i, t.length - 1)]?.i ?? -1, wob: i * 2 });
        break;
      }
      case 'cloud': { const q = this.ahead(r)[0] ?? this.behind(r)[0]; if (q) this.giveCloud(q, 5.5, r.i); break; }
      case 'quack': {
        const t = this.ahead(r, 75).slice(0, 3); for (const q of this.behind(r, 14)) t.push(q);
        if (!t.length) { const q = this.behind(r)[0]; if (q) t.push(q); }
        for (const q of t) this.hit(q, 'duck', r.i); break;
      }
    }
  }
  private giveCloud(q: Racer, t: number, by: number) { q.cloudT = t; q.cloudCd = 0.9; this.emit('cloud', q.i, by); }

  hit(r: Racer, k: HitKind, by: number): boolean {
    if (r.invT > 0 || r.cometT > 0 || r.fallT > 0 || r.spinT > 0 || r.tumbleT > 0) return false;
    if (r.giantT > 0 && k !== 'duck') return false;
    if (r.jarT > 0) { r.jarT = 0; r.invT = 0.9; this.emit('jarBreak', r.i, by); return false; }
    r.driftDir = 0; r.charge = 0; r.boostT = 0; r.trick = false;
    if (k === 'spin') { r.spinT = 0.95; r.invT = 2; }
    if (k === 'tumble') { r.tumbleT = 1.25; r.vh = 10; r.h += 0.05; r.grounded = false; r.fromRamp = false; r.invT = 2.6; }
    if (k === 'squash') { r.squashT = 2.4; r.v *= 0.45; r.invT = 1.2; }
    if (k === 'duck') { r.duckT = 3.6; r.giantT = 0; r.invT = 0.8; }
    if (k !== 'duck' && r.runes.length) r.runes.pop();
    this.emit('hit', r.i, { k, by });
    if (this.candle?.holder === r.i && by !== r.i) this.passCandle(r, by);
    return true;
  }

  private collide(_dt: number) {
    const R = this.racers;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j]; if (a.fallT > 0 || b.fallT > 0) continue;
      const dd = this.track.delta(a.dist, b.dist); if (Math.abs(dd) > 5) continue;
      const sa = a.giantT > 0 ? 2 : 1, sb = b.giantT > 0 ? 2 : 1, rad = 1.02 * (sa + sb), dx = b.x - a.x;
      if (Math.abs(a.h - b.h) > 1.5 * Math.max(sa, sb)) continue;
      const q = (dd / 1.25) ** 2 + dx * dx; if (q > rad * rad) continue;
      if (a.cloudT > 0 && a.cloudCd <= 0 && b.cloudT <= 0) { const t = a.cloudT; a.cloudT = 0; a.cloudCd = 0.9; this.giveCloud(b, Math.max(t, 1.1), a.i); }
      else if (b.cloudT > 0 && b.cloudCd <= 0 && a.cloudT <= 0) { const t = b.cloudT; b.cloudT = 0; b.cloudCd = 0.9; this.giveCloud(a, Math.max(t, 1.1), b.i); }
      if (this.candle) { if (this.candle.holder === a.i && a.stealCd <= 0) this.passCandle(a, b.i); else if (this.candle.holder === b.i && b.stealCd <= 0) this.passCandle(b, a.i); }
      const pa = a.cometT > 0 ? 2 : a.giantT > 0 ? 1 : 0, pb = b.cometT > 0 ? 2 : b.giantT > 0 ? 1 : 0;
      if (pa > pb) { this.hit(b, pa === 2 ? 'tumble' : 'squash', a.i); continue; }
      if (pb > pa) { this.hit(a, pb === 2 ? 'tumble' : 'squash', b.i); continue; }
      const ma = a.stats.mass * sa, mb = b.stats.mass * sb, d = Math.sqrt(q) || 0.01, push = rad - d, nx = Math.abs(dx) < 0.05 ? (i % 2 ? 0.3 : -0.3) : dx / d, wa = mb / (ma + mb), wb = 1 - wa;
      a.x -= nx * push * wa; b.x += nx * push * wb;
      const rel = Math.abs(a.v * Math.sin(a.a) - b.v * Math.sin(b.a)) + 3;
      a.slide -= Math.sign(nx) * Math.min(7, rel) * wa; b.slide += Math.sign(nx) * Math.min(7, rel) * wb;
      if (Math.abs(dd) > Math.abs(dx)) { const front = dd > 0 ? b : a, back = dd > 0 ? a : b, dv = back.v - front.v; if (dv > 0) { back.v -= dv * 0.5 * (back === a ? wa : wb); front.v += dv * 0.6 * (front === a ? wa : wb); } }
      if (a.wallCd <= 0 && b.wallCd <= 0) { this.emit('bump', a.i, b.i); a.wallCd = b.wallCd = 0.4; }
    }
    // Riding in somebody's wake builds up a slipstream boost.
    for (const r of R) {
      if (r.fallT > 0 || r.v < 18) { r.draft = 0; continue; }
      const lead = R.some(q => q !== r && q.dist - r.dist > 2.5 && q.dist - r.dist < 13 && Math.abs(q.x - r.x) < 1.3);
      r.draft = lead ? r.draft + DT : Math.max(0, r.draft - DT * 3);
      if (r.draft > 1.1) { r.draft = 0; this.boost(r, 0.8, 0.2, 'draft'); }
    }
  }

  private stepThings(dt: number) {
    const tr = this.track, L = this.L;
    for (let i = 0; i < this.runeCd.length; i++) if (this.runeCd[i] > 0) this.runeCd[i] -= dt;
    for (const p of this.puddles) {
      p.ttl -= dt; p.age += dt;
      for (const r of this.racers) if (p.ttl > 0 && r.h < 0.35 && (p.age > 0.6 || r.i !== p.owner) && Math.abs(tr.delta(r.dist, p.s)) < 1.7 && Math.abs(r.x - p.x) < 1.9) { if (this.hit(r, 'spin', p.owner) || r.invT > 0) p.ttl = 0; }
    }
    this.puddles = this.puddles.filter(p => p.ttl > 0);
    for (const w of this.waves) {
      w.ttl -= dt; const d0 = w.dist; w.dist += 50 * dt;
      for (const r of this.racers) {
        if (w.hit.includes(r.i)) continue;
        const a = tr.delta(d0, r.dist), b = tr.delta(w.dist, r.dist);
        if (a >= -1.5 && b <= 0.5) { w.hit.push(r.i); if (r.h > 1.0) this.emit('dodge', r.i); else this.hit(r, 'tumble', w.owner); }
      }
    }
    this.waves = this.waves.filter(w => w.ttl > 0);
    for (const m of this.moths) {
      m.ttl -= dt; m.dist += 47 * dt; m.wob += dt * 9;
      const t = m.target >= 0 ? this.racers[m.target] : null;
      let goal = tr.lineAt(m.dist);
      if (t && t.fallT <= 0) { const d = t.dist - m.dist; if (d < 45 && d > 0) goal = t.x; if (d < -6) m.target = -1; m.h = damp(m.h, d < 20 ? 0.9 : 2.2, 3, dt); }
      m.x += clamp(goal - m.x, -1, 1) * 9 * dt;
      for (const r of this.racers) if (r.i !== m.owner && m.ttl > 0 && Math.abs(tr.delta(m.dist, r.dist)) < 1.6 && Math.abs(m.x - r.x) < 1.6) {
        if (r.h > 1.5) { if (r.i === m.target) { m.target = -1; this.emit('dodge', r.i); } } else { this.hit(r, 'tumble', m.owner); m.ttl = 0; }
      }
    }
    this.moths = this.moths.filter(m => m.ttl > 0);
    for (const r of this.racers) if (r.cloudT > 0) { r.cloudT -= dt; if (r.cloudT <= 0) { r.cloudT = 0; this.emit('zap', r.i); this.hit(r, 'tumble', -1); } }
    if (this.hex?.id === 'rain' && this.hex.t > 2 && (this.dropT -= dt) <= 0) {
      this.dropT = 0.42; const live = this.racers.filter(r => !r.done), r = live.length ? this.rng.pick(live) : this.racers[0], s = mod(r.dist + this.rng.range(34, 62), L), hw = tr.hwAt(s);
      if (!tr.inGap(s)) this.drops.push({ id: this.uid++, s, x: this.rng.range(-hw, hw) * 0.8, t: -1.5, kind: this.rng.int(4) });
    }
    for (const d of this.drops) {
      const b = d.t; d.t += dt; if (b < 0 && d.t >= 0) this.emit('crash', -1, d);
      if (d.t > -0.08 && d.t < 3) for (const r of this.racers) if (r.h < 1.7 && Math.abs(tr.delta(r.dist, d.s)) < 1.9 && Math.abs(r.x - d.x) < 1.9) {
        if (r.cometT > 0 || r.giantT > 0) { d.t = 9; this.emit('smash', r.i); }
        else if (this.hit(r, d.t < 0.12 ? 'squash' : 'spin', -1)) d.t = 9;
      }
    }
    this.drops = this.drops.filter(d => d.t < 3);
  }

  private stepCandle(dt: number) {
    const c = this.candle; if (!c || this.time < 0 || this.over) return;
    if (c.free) {
      for (const r of this.racers) if (r.fallT <= 0 && Math.abs(this.track.delta(r.dist, c.s)) < 2.5 && Math.abs(r.x - c.x) < 6) { c.free = false; c.holder = r.i; r.stealCd = 1.6; r.invT = Math.max(r.invT, 1); this.emit('candle', r.i); break; }
      return;
    }
    const h = this.racers[c.holder]; h.souls += dt;
    if (h.souls >= CANDLE_GOAL && !this.over) { for (const r of this.racers) { r.done = true; r.time = this.time; } this.emit('finish', h.i); }
  }
  private passCandle(from: Racer, to: number) {
    const c = this.candle; if (!c || c.free) return;
    let q = to >= 0 ? this.racers[to] : null;
    if (!q || q === from || q.fallT > 0) q = [...this.racers].filter(r => r !== from && r.fallT <= 0).sort((a, b) => Math.abs(a.dist - from.dist) - Math.abs(b.dist - from.dist))[0];
    if (!q) return;
    c.holder = q.i; q.stealCd = 1.8; from.stealCd = 0; q.invT = Math.max(q.invT, 1.2); this.boost(q, 0.8, 0.25, 'steal'); this.emit('candle', q.i, from.i);
  }

  private rankAll() {
    const candle = this.cfg.mode === 'candle';
    this.order.sort((a, b) => candle ? b.souls - a.souls || b.dist - a.dist : a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.dist - a.dist);
    this.order.forEach((r, i) => { if (r.rank !== i && this.time > 1 && !r.done && r.isHuman) this.emit(i < r.rank ? 'rankUp' : 'rankDown', r.i, i); r.rank = i; });
  }

  private checkOver(dt: number) {
    if (this.over) { this.overT += dt; return; }
    const hum = this.racers.filter(r => r.isHuman), pool = hum.length ? hum : this.racers;
    if (this.firstHumanDone < 0 && pool.some(r => r.done)) this.firstHumanDone = this.time;
    if (pool.every(r => r.done) || (this.firstHumanDone >= 0 && this.time - this.firstHumanDone > 40)) { this.over = true; this.emit('over'); }
  }

  /** Final order. Racers still on the road get an estimated time. */
  results() {
    return this.order.map((r, i) => {
      const goal = this.L * this.cfg.laps, v = Math.max(12, r.dist / Math.max(1, this.time));
      return { racer: r, place: i, time: r.done ? r.time : this.time + (goal - r.dist) / v, dnf: !r.done, best: r.lapTimes.length ? Math.min(...r.lapTimes) : 0 };
    });
  }
}
export { BLOOM, EMBER, TIDE, VOID };
export type { SpellId };
