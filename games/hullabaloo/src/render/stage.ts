import { FOES, HEAD, room, STATIONS, T, VIEW } from '../sim/data.ts';
import { rim, type Crew, type Dream, type Ev, type Foe } from '../sim/dream.ts';
import type { Mood } from '../sim/night.ts';
import { beasts, moons, type Beasts } from './beasts.ts';
import { bobble, brim, cap, crew, ear, gob, HUE, lid, lip, nose, open, plaster, prop, SEATS, shut, zed } from './head.ts';
import { at, CREAM, cut, fill, INK, line, oval, put, TAU, type Cut, type G } from './paper.ts';
import { scenery, sky } from './sky.ts';

interface Bit { k: Cut; x: number; y: number; vx: number; vy: number; r: number; vr: number; t: number; life: number; size: number; fall: number }
interface Ring { x: number; y: number; t: number; life: number; r: number; color: string; wide: number }
interface Word { text: string; x: number; y: number; t: number; color: string }
const mix = (a: number, b: number, k: number) => a + (b - a) * k, soft = (k: number) => k * k * (3 - 2 * k), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** A steady random number for a number. */
const wild = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** All cut-outs. They are made once and shared by every dream. */
export class Art {
  b: Beasts = beasts(); moons = moons(); head = open(); shut = shut(false); awake = shut(true); earFar = ear(true); earNear = ear(false); nose = nose(); lipTop = lip(true); lipLow = lip(false); gob = gob(); lid = lid(); brim = brim(); cap = [0, 1, 2, 3, 4].map(cap); bobble = bobble(); crew = [0, 1, 2, 3].map(crew); zed = zed(); plaster = plaster();
  prop = { ears: prop('ears'), mouth: prop('mouth'), lids: prop('lids'), nose: prop('nose') }; private skies = new Map<Mood, { sky: HTMLCanvasElement; things: ReturnType<typeof scenery> }>();
  world(m: Mood) { let s = this.skies.get(m); if (!s) this.skies.set(m, (s = { sky: sky(m), things: scenery(m) })); return s; }
  glow = cut(260, 260, g => { const c = g.createRadialGradient(0, 0, 0, 0, 0, 130); c.addColorStop(0, 'rgba(255,244,200,.85)'); c.addColorStop(0.4, 'rgba(255,220,190,.3)'); c.addColorStop(1, 'rgba(255,200,220,0)'); g.fillStyle = c; g.fillRect(-130, -130, 260, 260); }, { edge: 0 });
}

export class Stage {
  /** What the picture shows, in units. */ w = 2000; k = 1; private camY = 0; t = 0; /** 0 closed face, 1 open. */ lift = 0; awake = false; private bits: Bit[] = []; private rings: Ring[] = []; private words: Word[] = []; private shake = 0; private punch = 0; private flash = 0; private mood: Mood; private old: Mood; private fade = 1; private kick = 0; private sneezed = 0; private flapped = 0; private squash = 0; calm = false; private tail: { x: number; y: number; r: number }[] = []; /** Players that get a ring around them, for example while they look for themselves. */ showNames = 0;
  private d: Dream; private art: Art; private g: G; private seats: number[];
  constructor(g: G, art: Art, d: Dream, seats: number[]) { this.g = g; this.art = art; this.d = d; this.seats = seats; this.mood = this.old = d.mood; this.camY = d.y * 0.72; }
  private burst(x: number, y: number, n: number, speed: number, k: Cut[], o: Partial<Bit> = {}) { for (let i = 0; i < n && this.bits.length < 340; i++) { const a = Math.random() * TAU, v = speed * (0.25 + Math.random() * 0.9); this.bits.push({ k: k[Math.floor(Math.random() * k.length)], x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, r: a, vr: (Math.random() - 0.5) * 13, t: 0, life: 0.7 + Math.random() * 0.9, size: 0.8 + Math.random() * 0.8, fall: 520, ...o }); } }
  /** Reacts to what happened in the dream. */
  on(e: Ev) {
    const s = this.art.b.scraps;
    switch (e.k) {
      case 'part': this.old = this.mood; this.mood = this.d.mood; this.fade = 0; if (this.mood === 'morning') this.burst(this.d.x, this.d.y - 200, 60, 700, s, { life: 4, fall: 90 }); break;
      case 'shout': this.squash = 1; this.rings.push({ x: e.x, y: e.y, t: 0, life: 0.25, r: 46, color: CREAM, wide: 7 }); break;
      case 'hit': this.burst(e.x, e.y, 3, 240, s, { life: 0.5 }); break;
      case 'pop': { const r = e.kind ? FOES[e.kind].r : 30; this.burst(e.x, e.y, 9 + r * 0.22, 260 + r * 2, s); this.rings.push({ x: e.x, y: e.y, t: 0, life: 0.35, r: r * 1.9, color: '#ffe9a8', wide: 11 }); if (e.kind && (e.who ?? -1) >= 0) this.words.push({ text: String(FOES[e.kind].points), x: e.x, y: e.y, t: 0, color: '#ffe9a8' }); break; }
      case 'hurt': this.shake = 1; this.flash = 1; this.burst(e.x, e.y, 16, 420, s); this.words.push({ text: `-${e.n}`, x: e.x, y: e.y, t: 0, color: '#ff8a78' }); break;
      case 'break': this.words.push({ text: 'Broken!', x: e.x, y: e.y - 40, t: 0, color: '#ff8a78' }); break;
      case 'mend': this.words.push({ text: 'Mended!', x: e.x, y: e.y - 40, t: 0, color: '#a8f0b8' }); this.burst(e.x, e.y, 10, 180, s); break;
      case 'block': this.rings.push({ x: e.x, y: e.y, t: 0, life: 0.3, r: 60, color: '#9fdcf5', wide: 9 }); break;
      case 'blink': this.kick = 1; break;
      case 'flap': this.flapped = 1; break;
      case 'sneeze': this.sneezed = 1; this.shake = 1.5; for (let i = 0; i < 3; i++) this.rings.push({ x: e.x, y: e.y, t: -i * 0.09, life: 0.75, r: 1300, color: i % 2 ? '#c9f0a8' : CREAM, wide: 34 }); for (let i = 0; i < 40; i++) { const a = (Math.random() - 0.5) * 1.8, v = 700 + Math.random() * 1100; this.bits.push({ k: this.art.b.scraps[i % 6], x: e.x, y: e.y + 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: a, vr: 9, t: 0, life: 1.1, size: 1.6, fall: 200 }); } break;
      case 'sheep': this.words.push({ text: String(e.n), x: e.x, y: e.y, t: 0, color: '#ffffff' }); this.rings.push({ x: e.x, y: e.y, t: 0, life: 0.4, r: 60, color: '#ffffff', wide: 6 }); break;
      case 'moon': this.burst(e.x, e.y, 7, 120, this.art.moons.petals, { life: 2.6, fall: 26, size: 0.17 }); break;
      case 'land': this.shake = 1.4; this.burst(e.x, e.y + 160, 22, 520, s); break;
      case 'fall': this.shake = 1.2; for (let i = 0; i < 46; i++) this.bits.push({ k: this.art.b.piano.sheet, x: e.x + (Math.random() - 0.5) * 300, y: e.y + (Math.random() - 0.5) * 160, vx: (Math.random() - 0.5) * 520, vy: -150 - Math.random() * 420, r: 0, vr: (Math.random() - 0.5) * 3, t: -Math.random() * 1.2, life: 3.6 + Math.random() * 1.5, size: 0.5 + Math.random() * 0.6, fall: -30 }); break;
    }
  }
  /** One picture. `dt` 0 while the game rests. */
  draw(W: number, H: number, dt: number, title = false) {
    const g = this.g, d = this.d; this.t += dt; this.k = H / VIEW; this.w = W / this.k; if (this.w < 1500) { this.k = W / 1500; this.w = 1500; } const h = H / this.k, still = this.calm;
    for (const [key, v] of [['shake', 2.6], ['punch', 3], ['flash', 3.2], ['kick', 4], ['sneezed', 1.1], ['flapped', 1.8], ['squash', 7]] as const) this[key] = Math.max(0, this[key] - dt * v); this.fade = Math.min(1, this.fade + dt / 1.8); this.lift = clamp(this.lift + (title || d.mood === 'morning' ? -dt * 1.1 : dt * 0.9)); this.camY += (d.y * 0.72 - this.camY) * Math.min(1, dt * 4 + (dt ? 0 : 1));
    // The head sits left of the middle, so more of what is coming can be seen.
    const cx = title ? 0 : this.w * 0.1 * soft(this.lift), q = still ? 0 : this.shake * 13, sx = Math.sin(this.t * 71) * q, sy = Math.cos(this.t * 83) * q; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; this.back(W, H, h);
    g.setTransform(this.k, 0, 0, this.k, 0, 0); g.translate(this.w / 2 - d.x - cx + sx, h / 2 - this.camY + sy); const L = d.x + cx - this.w / 2 - 260, R = d.x + cx + this.w / 2 + 260;
    for (const m of d.moons) if (m.x > L && m.x < R) this.moon(m); for (const s of d.sheep) if (s.x > L && s.x < R) at(g, s.x, s.y + Math.sin(this.t * 2.4 + s.id) * 9, Math.sin(this.t * 1.7 + s.id) * 0.12, () => put(g, this.art.b.sheep));
    const boss = d.boss; if (boss && (boss.s === 2 || boss.s === 3)) { g.globalAlpha = 0.16 + 0.12 * Math.sin(this.t * 22); g.fillStyle = '#ffdf8a'; g.fillRect(boss.x - 165, boss.y, 330, d.y + 420 - boss.y); g.globalAlpha = 1; }
    this.head(title); for (const f of d.foes) if (f.x > L && f.x < R) this.foe(f); for (const s of d.shots) this.shot(s); this.front(dt); if (!title && d.mood !== 'morning') this.edges(h, cx);
    if (this.flash > 0) { g.setTransform(1, 0, 0, 1, 0, 0); const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(220,40,60,0)'); v.addColorStop(1, `rgba(220,40,60,${0.55 * this.flash})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
  }
  private back(W: number, H: number, h: number) {
    const g = this.g, x = this.d.x; const paint = (m: Mood, alpha: number) => {
      const { sky, things } = this.art.world(m); g.globalAlpha = alpha; g.setTransform(1, 0, 0, 1, 0, 0); const s = Math.max(W / 1280, H / 720) * 1.08, w = 1280 * s, off = -((x * 0.045 * this.k + this.t * 5) % w), y = (H - 720 * s) / 2 - this.camY * 0.05 * this.k; for (let u = off; u < W; u += w) g.drawImage(sky, u, y, w + 1, 720 * s);
      g.setTransform(this.k, 0, 0, this.k, 0, 0); things.forEach((t, n) => { const from = x * t.far - this.w / 2; for (let i = Math.floor((from - 700) / t.gap); i * t.gap < from + this.w + 700; i++) { const r = wild(i * 7.3 + n * 31), u = i * t.gap + (wild(i + n * 9) - 0.5) * t.gap * 0.5 - from, v = h * (t.y + (r - 0.5) * 2 * t.vary) - this.camY * t.far * 0.6 + Math.sin(this.t * 0.5 + i * 2 + n) * 14; if (t.dim) g.globalAlpha = alpha * (1 - t.dim); at(g, u, v, Math.sin(this.t * 0.7 + i * 3) * t.sway, () => put(g, t.k, t.size * (0.8 + wild(i * 3 + n) * 0.4), t.size * (0.8 + wild(i * 3 + n) * 0.4) * (t.flip ? -1 : 1))); g.globalAlpha = alpha; } });
    }; if (this.fade < 1) paint(this.old, 1); paint(this.mood, soft(this.fade)); g.globalAlpha = 1;
  }

  // --- The head and who lives in it
  private head(title: boolean) {
    const g = this.g, d = this.d, a = this.art, t = this.t, by = d.posts.ears.by >= 0, breath = 1 + Math.sin(t * 1.5) * 0.008, tilt = clamp(d.vy / 1500, -0.09, 0.09) + Math.sin(t * 0.8) * 0.012, hop = Math.sin(t * (by ? 7 : 2.4)) * (by ? 0.34 : 0.16) + this.flapped * Math.sin(t * 24) * 0.5;
    g.save(); g.translate(d.x, d.y + Math.sin(t * 1.1) * 5); g.rotate(tilt + (title ? Math.sin(t * 0.5) * 0.03 : 0)); g.scale(breath, 2 - breath);
    if (d.mood === 'calm') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; put(g, a.glow, 4.6); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    at(g, -222, -78, 0.35 - hop, () => { g.translate(-92, 0); put(g, a.earFar, 0.95); }); this.cap(); put(g, a.head); if (this.lift > 0.02) this.crew();
    at(g, -234, 4, -hop, () => { g.translate(-92, 0); put(g, a.earNear); }); if (d.posts.ears.broken) at(g, -320, 0, 0.3, () => put(g, a.plaster, 1.3));
    // The shut face folds away to the left like the door of an advent calendar.
    if (this.lift < 1) { const k = Math.cos(soft(this.lift) * Math.PI * 0.5); g.save(); g.translate(-270, 0); g.scale(Math.max(0.004, k), 1); g.transform(1, (1 - k) * -0.16, 0, 1, 0, 0); g.translate(270, 0); g.globalAlpha = clamp((1 - this.lift) * 5); put(g, d.mood === 'morning' && this.d.partTime > 3.4 || this.awake ? a.awake : a.shut); g.restore(); g.globalAlpha = 1; }
    at(g, 8, -240, -0.03, () => put(g, a.brim, 1.2, 1)); const sn = this.sneezed, tick = d.posts.nose.by >= 0 ? Math.sin(t * 30) * 0.03 : 0, fat = 1 + d.charge * 0.2 + (sn > 0.75 ? 0.6 : 0); at(g, 270, 16, tick + (sn > 0 ? Math.sin(t * 40) * sn * 0.12 : 0), () => { g.translate(22, 0); put(g, a.nose, fat); if (d.posts.nose.broken) put(g, a.plaster); }); if (d.charge >= 1 && this.lift > 0.9) { g.globalCompositeOperation = 'lighter'; at(g, 296, 20, 0, () => put(g, a.glow, 1.1 + Math.sin(t * 9) * 0.12)); g.globalCompositeOperation = 'source-over'; }
    if (this.lift > 0.6) { const k = clamp((this.lift - 0.6) / 0.4); this.shield(k); this.lips(k); } g.restore();
  }
  private cap() {
    const g = this.g, a = this.art, t = this.t, d = this.d, wind = clamp(d.vx / 420, 0, 1); let x = 0, y = -258, r = -0.12; const p = this.tail; for (let i = 0; i < 5; i++) { const w = -0.16 - wind * 0.17 - i * 0.06 + Math.sin(t * 2.2 - i * 0.7) * 0.055; r += w; p[i] = { x, y, r }; x += Math.sin(r) * 52; y -= Math.cos(r) * 52; } at(g, x, y, r + Math.sin(t * 3) * 0.2, () => put(g, a.bobble)); for (let i = 4; i >= 0; i--) at(g, p[i].x, p[i].y, p[i].r, () => put(g, a.cap[i]));
  }
  private shield(k: number) { const g = this.g, d = this.d, p = rim(d.lid, T.lidGap + 4 + this.kick * 16), push = d.blink > 0 ? 1.28 : 1; g.globalAlpha = k * (d.posts.lids.broken ? 0.45 : 1); at(g, p.x, p.y, Math.atan2(Math.sin(d.lid) * HEAD.rx, Math.cos(d.lid) * HEAD.ry), () => { put(g, this.art.lid, 1, 0.96 * push); if (d.posts.lids.broken) put(g, this.art.plaster, 1.2); }); g.globalAlpha = 1; }
  private lips(k: number) { const g = this.g, d = this.d, a = this.art, p = rim(d.mouth, 20), gap = d.talking ? 17 + this.squash * 11 : 5 + Math.sin(this.t * 1.5) * 3; g.globalAlpha = k; at(g, p.x, p.y, d.mouth, () => { const up = Math.cos(d.mouth) < 0 ? -1 : 1; g.scale(1.12, 1.12 * up); if (d.talking) put(g, a.gob, 1, 1); at(g, 2, -gap, -gap * 0.012, () => put(g, a.lipTop)); at(g, 2, gap, gap * 0.012, () => put(g, a.lipLow)); if (d.posts.mouth.broken) put(g, a.plaster); }); g.globalAlpha = 1; }
  private crew() {
    const g = this.g, d = this.d, a = this.art, t = this.t;
    for (const s of STATIONS) { const r = room(s), p = d.posts[s], free = p.by < 0 && !p.broken; if (free) { g.globalAlpha = 0.6 + Math.sin(t * 5) * 0.35; line(g, '#fffbe6', 5, oval(r.x, r.y, r.r + 2 + Math.sin(t * 5) * 2)); g.globalAlpha = 1; } at(g, r.x, r.y - (p.by >= 0 ? 26 : 0), p.broken ? 0.4 : Math.sin(t * 2 + r.x) * 0.06, () => { if (p.broken) g.globalAlpha = 0.45; put(g, a.prop[s], p.by >= 0 ? 0.7 : 1); }); g.globalAlpha = 1; if (p.broken) { at(g, r.x, r.y, -0.15, () => put(g, a.plaster, 0.92 + Math.sin(t * 8) * 0.06)); line(g, 'rgba(43,31,58,.5)', 9, g => g.arc(r.x, r.y, r.r + 4, 0, TAU)); if (p.fixed > 0) line(g, '#a8f0b8', 9, g => g.arc(r.x, r.y, r.r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * p.fixed)); } if (s === 'nose' && !p.broken) line(g, d.charge >= 1 ? '#fffbe6' : HUE.nose, 7, g => g.arc(r.x, r.y, r.r + 3, -Math.PI / 2, -Math.PI / 2 + TAU * d.charge)); }
    for (const c of [...d.crew].sort((a, b) => a.y - b.y)) this.person(c);
  }
  private person(c: Crew) {
    const g = this.g, seat = this.seats[c.i], k = c.zed ? this.art.zed : this.art.crew[seat], color = c.zed ? '#cfe3ff' : SEATS[seat], run = c.walk > 0, step = c.walk * 15, busy = c.at || c.mending, bob = run ? Math.abs(Math.sin(step)) * 9 : busy ? Math.abs(Math.sin(this.t * 9 + c.i)) * 4 : Math.sin(this.t * 2.6 + c.i) * 1.5;
    fill(g, 'rgba(43,16,50,.45)', oval(c.x, c.y + 18, 21, 7)); line(g, color, 4, oval(c.x, c.y + 18, 24, 9)); at(g, c.x, c.y - 12 - bob, run ? Math.sin(step) * 0.16 : c.mending ? Math.sin(this.t * 20) * 0.14 : 0, () => put(g, k, 0.98 * c.face, 0.98 - bob * 0.004));
    if (this.showNames > 0 && !c.zed) { g.globalAlpha = clamp(this.showNames); fill(g, color, g => { const y = c.y - 62 + Math.sin(this.t * 6) * 4; g.moveTo(c.x - 13, y - 14); g.lineTo(c.x + 13, y - 14); g.lineTo(c.x, y + 5); }); g.globalAlpha = 1; }
  }

  // --- What comes out of the dream
  private foe(f: Foe) {
    const g = this.g, b = this.art.b, t = f.t, left = f.x > this.d.x ? 1 : -1; g.save(); g.translate(f.x, f.y); if (f.hit > 0) g.translate(Math.sin(f.hit * 90) * 7, 0); const big = 1 + f.hit * 1.2; g.scale(big, big);
    if (f.kind === 'brolly') { const dive = f.s === 1, run = dive ? t * 22 : t * 9; g.scale(left, 1); g.rotate(dive ? -0.35 : Math.sin(t * 3) * 0.12); at(g, -9, 30, Math.sin(run) * 0.7, () => { g.translate(0, 22); put(g, b.leg, 0.85); }); at(g, 11, 30, Math.sin(run + Math.PI) * 0.7, () => { g.translate(0, 22); put(g, b.leg, 0.85); }); at(g, -50, 4, Math.sin(t * 12) * 0.1, () => put(g, b.beak)); const fold = dive ? (f.st < 0.45 ? 1.12 : 0.8) : 1 + Math.sin(t * 9) * 0.05; put(g, b.brolly[f.id % 3], fold, 2 - fold); }
    else if (f.kind === 'cup') { g.rotate(Math.sin(t * 1.7) * 0.12); const aim = f.st > 2.3 ? Math.sin(f.st * 50) * 0.06 : 0; at(g, 0, -34, Math.sin(t * 2.2) * 0.16 * left + aim, () => { g.translate(0, -36); put(g, b.stalk, left, 1); }); at(g, 2, -98, Math.sin(t * 2.2) * 0.1 - 0.2, () => put(g, b.brow)); put(g, b.cup); }
    else if (f.kind === 'glove') { const held = f.s === 2, w = Math.sin(t * (held ? 5 : 15)) * 0.55, turn = held ? f.a - Math.PI / 2 : Math.atan2(f.vy, f.vx) + Math.PI / 2; g.rotate(held ? turn : turn * 0.5); at(g, -24, 20, -0.2 + w, () => { g.translate(-42, 0); put(g, b.wing); }); at(g, 24, 20, 0.2 - w, () => { g.translate(42, 0); put(g, b.wing, -1, 1); }); const s = held ? 1 + Math.sin(t * 9) * 0.06 : 1; put(g, b.glove, s, 2 - s); }
    else if (f.kind === 'stairs') { g.rotate(Math.sin(t) * 0.05); at(g, 104, 2, 0, () => { const k = Math.cos(t * 3.4); g.translate(30, 0); put(g, b.tail, 0.72 + k * 0.28, 1); }); put(g, b.fish); }
    else if (f.kind === 'shoe') { g.scale(left, 1); g.translate(0, -Math.abs(Math.sin(t * 8)) * 12); g.rotate(Math.sin(t * 8) * 0.35); put(g, b.shoe); }
    else if (f.kind === 'door') { g.rotate(Math.sin(t * 0.7) * 0.13); put(g, b.door); }
    else this.piano(f); g.restore();
  }
  private piano(f: Foe) {
    const g = this.g, p = this.art.b.piano, t = f.t, sat = f.s === 4, fall = f.s === 9, lift = sat ? 0.95 : f.s === 1 ? 0.12 + Math.abs(Math.sin(t * 5)) * 0.1 : fall ? 0.5 + f.st * 0.4 : 0.1; if (fall) { g.globalAlpha = clamp(3.2 - f.st); g.rotate(f.st * 0.25); } g.rotate(f.s === 2 ? Math.sin(t * 30) * 0.05 : Math.sin(t * 1.4) * 0.05);
    // Nine legs, each with a knee too many.
    for (let i = 0; i < 9; i++) { const x = -124 + i * 31, w = t * (f.s === 3 ? 0 : 6) + i * 1.9, a = sat ? (i % 2 ? 1.25 : -1.25) : Math.sin(w) * 0.55, y = 40 + (i % 2) * 8; g.save(); g.translate(x, y); g.rotate(a); g.translate(0, 34); put(g, p.thigh[i % 3], 0.85); g.translate(0, 34); const k = sat ? -a * 1.9 : 0.35 + Math.sin(w + 1.3) * 0.7; g.rotate(k); put(g, p.knee, 0.85); g.translate(0, 30); put(g, p.thigh[(i + 1) % 3], 0.6); g.translate(0, 26); g.rotate(-k * 1.4); put(g, p.knee, 0.72); g.translate(0, 36); put(g, p.legs[i % 3], 0.62); g.restore(); }
    at(g, -118, -40, 0, () => { g.rotate(-lift); g.translate(128, -34); put(g, p.lid); }); if (sat) at(g, 4, -62, 0, () => { put(g, p.strings); g.globalCompositeOperation = 'lighter'; put(g, this.art.glow, 1.7 + Math.sin(this.t * 10) * 0.15, 0.9); g.globalCompositeOperation = 'source-over'; }); put(g, p.body); at(g, -76, 36 + (f.s === 1 ? Math.sin(t * 16) * 4 : 0), -0.04, () => put(g, p.keys)); g.globalAlpha = 1;
  }
  private shot(s: Dream['shots'][number]) { const g = this.g, b = this.art.b; if (s.kind === 'shout') { const k = 0.55 + Math.min(1, s.t * 5) * 0.4; g.globalAlpha = clamp((T.shoutLife - s.t) * 6); at(g, s.x, s.y, Math.sin(s.id * 2.4) * 0.4 + s.t * (s.id % 2 ? 2 : -2), () => put(g, b.letters[s.id % 7], k)); g.globalAlpha = 1; } else at(g, s.x, s.y, s.t * 5 + s.id, () => put(g, s.kind === 'sugar' ? b.sugar : s.id % 3 ? b.piano.white : b.piano.black, s.kind === 'sugar' ? 1.15 : 1)); }
  private moon(m: Dream['moons'][number]) {
    const g = this.g, a = this.art.moons, k = m.r / 60, o = soft(m.open), set = a.petals[m.id % 3]; g.save(); g.translate(m.x, m.y + Math.sin(this.t * 0.9 + m.id) * 12); g.scale(k, k); if (o > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = o * 0.75; put(g, this.art.glow, 1.7 + Math.sin(this.t * 2 + m.id) * 0.1); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } line(g, 'rgba(200,205,255,.5)', 3, g => { g.moveTo(0, 50); g.quadraticCurveTo(Math.sin(this.t + m.id) * 26, 190, 0, 330); });
    const n = 9; for (let i = 0; i < n; i++) { const q = i - (n - 1) / 2, turn = mix(q * 0.07, (i / n) * TAU + this.t * 0.05, o); g.save(); g.rotate(turn); g.translate(0, mix(-4, -64, o)); put(g, set, mix(0.95, 0.72, o)); g.restore(); } if (o > 0.05) put(g, a.ball, o * 0.78); g.restore();
  }
  private front(dt: number) {
    const g = this.g; this.bits = this.bits.filter(b => b.t < b.life); for (const b of this.bits) { b.t += dt; if (b.t < 0) continue; b.vy += b.fall * dt; b.vx *= 1 - dt * 1.2; b.vy *= 1 - dt * 1.2; b.x += (b.vx + this.d.vx * 0.5) * dt; b.y += b.vy * dt; b.r += b.vr * dt; g.globalAlpha = clamp((b.life - b.t) * 3); at(g, b.x, b.y, b.r, () => put(g, b.k, b.size, b.size * (0.4 + 0.6 * Math.abs(Math.cos(b.t * 7 + b.vr))))); } g.globalAlpha = 1;
    this.rings = this.rings.filter(r => r.t < r.life); for (const r of this.rings) { r.t += dt; if (r.t < 0) continue; const k = r.t / r.life; g.globalAlpha = clamp(1 - k); line(g, r.color, r.wide * (1 - k) + 1, oval(r.x, r.y, r.r * (1 - (1 - k) ** 2))); } g.globalAlpha = 1;
    this.words = this.words.filter(w => w.t < 1.1); g.font = "44px 'Abril Fatface', Georgia, serif"; g.textAlign = 'center'; g.lineJoin = 'round'; for (const w of this.words) { w.t += dt; const s = w.t < 0.12 ? w.t / 0.12 : 1; g.globalAlpha = clamp((1.1 - w.t) * 3); at(g, w.x, w.y - 30 - w.t * 60, 0, () => { g.strokeStyle = INK; g.lineWidth = 11; g.strokeText(w.text, 0, 0); g.fillStyle = w.color; g.fillText(w.text, 0, 0); }, s); } g.globalAlpha = 1;
  }
  /** Little arrows at the edge for attackers that are still outside the picture. */
  private edges(h: number, cx: number) {
    const g = this.g, d = this.d, X = this.w / 2 - 34, Y = h / 2 - 34, mx = d.x + cx, my = this.camY; for (const f of d.foes) { const dx = f.x - mx, dy = f.y - my; if ((Math.abs(dx) < X + 40 && Math.abs(dy) < Y + 40) || f.kind === 'door' || Math.hypot(dx, dy) > 1700) continue; const x = clamp(dx, -X, X), y = clamp(dy, -Y, Y); at(g, mx + x, my + y, Math.atan2(dy - y, dx - x) || 0, () => { fill(g, INK, g => { g.moveTo(26, 0); g.lineTo(-18, -22); g.lineTo(-18, 22); }); fill(g, '#ff8a78', g => { g.moveTo(18, 0); g.lineTo(-12, -14); g.lineTo(-12, 14); }); }); }
  }
}
