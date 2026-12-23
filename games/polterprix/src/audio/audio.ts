import { clamp } from '../sim/math.ts';
import { SONGS, type Song } from './songs.ts';
const TRIM: Record<string, number> = { menu: 0.75, manor: 1.45, kitchen: 1.2, library: 0.93, carnival: 0.93, clockwork: 1.05, ballroom: 1.15, freezer: 1.13, attic: 0.74 };

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
type Osc = OscillatorType;

/** All sound is synthesised while playing. There are no recordings. */
export class Sound {
  ctx: AudioContext | null = null; private master!: GainNode; private mus!: GainNode; private sfx!: GainNode; private duck!: GainNode; private noiseB!: AudioBuffer; private echo!: DelayNode;
  vol = { master: 0.8, music: 0.7, sfx: 0.9 }; private song: Song | null = null; private name = ''; private step = 0; private next = 0; private timer = 0; hot = false; private parsed: Record<string, (number | '-' | null)[]> = {}; private wind: { n: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode; o: OscillatorNode; og: GainNode }[] = [];

  start(ctx?: BaseAudioContext) {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = (ctx ?? new AudioContext({ latencyHint: 'interactive' })) as AudioContext; } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.16;
    this.master = c.createGain(); this.duck = c.createGain(); this.mus = c.createGain(); this.sfx = c.createGain(); // Glue for the band, then one safety limiter for everything.
    const band = c.createDynamicsCompressor(), lift = c.createGain(), lim = c.createDynamicsCompressor(); band.threshold.value = -30; band.ratio.value = 5; band.knee.value = 12; band.attack.value = 0.002; band.release.value = 0.14; lift.gain.value = 1.2; lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
    this.lift = lift; this.trim(); this.mus.connect(band).connect(lift).connect(this.duck).connect(comp); this.sfx.connect(comp); comp.connect(lim).connect(this.master).connect(c.destination);
    this.echo = c.createDelay(1); this.echo.delayTime.value = 0.23; const fb = c.createGain(), eg = c.createGain(), lp = c.createBiquadFilter(); fb.gain.value = 0.34; eg.gain.value = 0.3; lp.frequency.value = 2600; this.echo.connect(lp).connect(fb).connect(this.echo); lp.connect(eg).connect(this.mus);
    this.noiseB = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noiseB.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    this.apply(); if (typeof window !== 'undefined' && !ctx) this.timer = window.setInterval(() => this.schedule(), 40);
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.vol.master, t, 0.03); this.mus.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.03); this.sfx.gain.setTargetAtTime(this.vol.sfx * 1.9, t, 0.03); }
  suspend(on: boolean) { if (!this.ctx) return; if (on) void this.ctx.suspend(); else void this.ctx.resume(); }

  // --- Building blocks
  private env(g: GainNode, t: number, a: number, v: number, d: number, s = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (s > 0) g.gain.setValueAtTime(v, t + a + s); g.gain.exponentialRampToValueAtTime(0.0001, t + a + s + d); }
  tone(f: number, d: number, o: { type?: Osc; v?: number; to?: number; t?: number; pan?: number; a?: number; out?: AudioNode; lp?: number; vib?: number; hold?: number; echo?: number } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.001, os = c.createOscillator(), g = c.createGain(); os.type = o.type ?? 'sine'; os.frequency.setValueAtTime(f, t); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + d + (o.hold ?? 0)); this.env(g, t, o.a ?? 0.004, o.v ?? 0.3, d, o.hold);
    let n: AudioNode = os; if (o.lp) { const l = c.createBiquadFilter(); l.frequency.setValueAtTime(o.lp, t); l.frequency.exponentialRampToValueAtTime(Math.max(80, o.lp * 0.35), t + d + (o.hold ?? 0)); l.Q.value = 3; n.connect(l); n = l; } n.connect(g); let e: AudioNode = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); e = p; } e.connect(o.out ?? this.sfx); if (o.echo) { const s = c.createGain(); s.gain.value = o.echo; e.connect(s).connect(this.echo); }
    const end = t + d + (o.hold ?? 0) + 0.06; if (o.vib) { const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.6; vg.gain.value = f * o.vib; v.connect(vg).connect(os.frequency); v.start(t + 0.05); v.stop(end); } os.start(t); os.stop(end);
  }
  noise(d: number, o: { f?: number; q?: number; v?: number; to?: number; type?: BiquadFilterType; t?: number; pan?: number; out?: AudioNode; a?: number } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.001, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseB; s.loop = true; f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.f ?? 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q ?? 1; this.env(g, t, o.a ?? 0.003, o.v ?? 0.3, d); s.connect(f).connect(g); if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p).connect(o.out ?? this.sfx); } else g.connect(o.out ?? this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }

  // --- Effects
  private galN = 0;
  /** One hoofbeat. Every ride has its own material; the piano plays along in key. */
  hoof(ride: string, pan: number, speed: number) {
    const v = 0.05 + clamp(speed / 40, 0, 1) * 0.06, k = this.galN++ % 4, p = { pan };
    switch (ride) {
      case 'tub': this.tone(210 + k * 18, 0.13, { type: 'triangle', v: v * 1.4, ...p }); this.tone(633 + k * 40, 0.09, { v: v * 0.7, ...p }); break;
      case 'chair': this.tone(105, 0.08, { v: v * 2.4, to: 60, ...p }); this.noise(0.05, { f: 500, v: v * 1.2, ...p }); break;
      case 'piano': { const s = SONGS[this.name]?.scale ?? [0, 3, 5, 7, 10], r = this.song?.root ?? 45, n = [0, 2, 4, 2][k]; this.tone(hz(r + 12 + s[n % s.length]), 0.24, { type: 'triangle', v: v * 1.7, lp: 2200, ...p }); break; }
      case 'throne': this.tone(1180 + k * 90, 0.05, { v: v * 0.9, ...p }); this.tone(340, 0.07, { type: 'triangle', v: v * 1.2, ...p }); break;
      case 'bed': this.tone(150 + (k % 2) * 40, 0.12, { type: 'triangle', v: v * 1.4, to: 290, ...p }); this.tone(85, 0.07, { v: v * 1.6, ...p }); break;
      case 'clock': this.tone(k % 2 ? 1250 : 920, 0.035, { type: 'square', v: v * 0.6, ...p }); this.tone(190, 0.06, { type: 'triangle', v: v * 1.4, ...p }); break;
      case 'trolley': this.tone(2100 + k * 230, 0.06, { v: v * 0.6, ...p }); this.tone(2950 - k * 170, 0.09, { v: v * 0.4, ...p }); this.noise(0.03, { f: 1800, v: v * 0.7, ...p }); break;
      default: this.tone(74, 0.1, { v: v * 2.6, to: 48, ...p }); this.noise(0.06, { f: 260, v: v * 1.3, ...p });
    }
  }
  /** Rushing air and a ghostly hum per player, rising with speed. */
  engine(i: number, on: boolean, speed: number, pan: number, boost: boolean) {
    if (!this.ctx) return; const c = this.ctx;
    if (!this.wind[i]) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), o = c.createOscillator(), og = c.createGain(); n.buffer = this.noiseB; n.loop = true; f.type = 'bandpass'; f.Q.value = 0.9; g.gain.value = 0; og.gain.value = 0; o.type = 'triangle'; n.connect(f).connect(g).connect(p); o.connect(og).connect(p); p.connect(this.sfx); n.start(); o.start(); this.wind[i] = { n, f, g, p, o, og }; }
    const w = this.wind[i], t = c.currentTime, k = clamp(speed / 38, 0, 1.4); w.f.frequency.setTargetAtTime(280 + k * k * 1300 + (boost ? 900 : 0), t, 0.08); w.g.gain.setTargetAtTime(on ? k * k * 0.055 + (boost ? 0.06 : 0) : 0, t, 0.08); w.o.frequency.setTargetAtTime(58 + k * 74 + (boost ? 36 : 0), t, 0.1); w.og.gain.setTargetAtTime(on ? 0.028 + k * 0.022 : 0, t, 0.1); w.p.pan.setTargetAtTime(pan, t, 0.1);
  }
  play(n: string, pan = 0, x = 0) {
    if (!this.ctx) return; const t0 = this.ctx.currentTime, p = { pan }, T = (d: number) => ({ t: t0 + d, pan });
    switch (n) {
      case 'move': this.tone(520, 0.05, { type: 'triangle', v: 0.14 }); break;
      case 'ok': this.tone(440, 0.07, { type: 'square', v: 0.09 }); this.tone(660, 0.14, { type: 'square', v: 0.09, t: t0 + 0.06 }); break;
      case 'back': this.tone(420, 0.1, { type: 'triangle', v: 0.16, to: 240 }); break;
      case 'count': this.tone(330, 0.24, { type: 'square', v: 0.14, lp: 1800 }); this.tone(165, 0.3, { type: 'triangle', v: 0.3 }); break;
      case 'go': for (const f of [330, 415, 494, 660]) this.tone(f, 0.6, { type: 'sawtooth', v: 0.08, lp: 3000 }); this.tone(250, 0.8, { v: 0.2, to: 1100, vib: 0.03 }); this.noise(0.5, { f: 3000, v: 0.12, type: 'highpass' }); break;
      case 'hop': this.tone(210, 0.12, { type: 'triangle', v: 0.17, to: 430, ...p }); break;
      case 'land': this.tone(110, 0.12, { v: 0.35, to: 48, ...p }); this.noise(0.1, { f: 420, v: 0.14, ...p }); break;
      case 'thud': this.tone(70, 0.3, { v: 0.5, to: 30, ...p }); break;
      case 'charge': this.tone(440 * x, 0.12, { type: 'square', v: 0.07, to: 660 * x, ...p }); break;
      case 'boost': this.noise(0.55, { f: 500, to: 3600, v: 0.24, q: 0.8, ...p }); this.tone(130, 0.4, { type: 'sawtooth', v: 0.1, to: 420, lp: 1600, ...p }); break;
      case 'rune': this.tone([523, 659, 784, 311][x], 0.12, { type: 'triangle', v: 0.2, ...p }); this.tone([1046, 1318, 1568, 622][x], 0.26, { v: 0.12, ...T(0.05) }); break;
      case 'jump': this.tone(180, 0.35, { type: 'triangle', v: 0.16, to: 560, ...p }); break;
      case 'trick': [660, 880, 1175].forEach((f, i) => this.tone(f, 0.1, { type: 'square', v: 0.07, ...T(i * 0.05) })); break;
      case 'wall': this.tone(120, 0.14, { type: 'square', v: 0.12, to: 60, lp: 700, ...p }); this.noise(0.12, { f: 700, v: 0.2, ...p }); break;
      case 'bump': this.tone(260, 0.1, { type: 'triangle', v: 0.2, to: 150, ...p }); this.noise(0.06, { f: 1100, v: 0.12, ...p }); break;
      case 'spin': this.tone(900, 0.7, { type: 'triangle', v: 0.17, to: 170, vib: 0.08, ...p }); this.noise(0.3, { f: 1500, v: 0.15, ...p }); break;
      case 'tumble': this.noise(0.5, { f: 900, to: 160, v: 0.4, q: 0.6, ...p }); this.tone(330, 0.6, { type: 'sawtooth', v: 0.13, to: 60, lp: 1200, ...p }); break;
      case 'squash': this.tone(300, 0.3, { type: 'square', v: 0.12, to: 55, lp: 900, ...p }); this.tone(640, 0.2, { v: 0.14, to: 1300, ...T(0.16) }); break;
      case 'duck': for (const d of [0, 0.16]) { this.tone(620, 0.12, { type: 'sawtooth', v: 0.15, to: 380, lp: 2400, ...T(d) }); this.tone(930, 0.1, { type: 'square', v: 0.05, to: 560, ...T(d) }); } break;
      case 'comet': this.noise(1.6, { f: 300, to: 2400, v: 0.34, q: 0.5, ...p }); this.tone(90, 1.3, { type: 'sawtooth', v: 0.16, to: 330, lp: 1400, ...p }); break;
      case 'wave': this.noise(1.8, { f: 240, to: 1500, v: 0.42, q: 0.4, a: 0.3, ...p }); break;
      case 'giant': [110, 147, 196, 262].forEach((f, i) => this.tone(f, 0.24, { type: 'square', v: 0.11, lp: 1600, ...T(i * 0.09) })); break;
      case 'shrink': [262, 196, 147].forEach((f, i) => this.tone(f, 0.14, { type: 'square', v: 0.08, lp: 1600, ...T(i * 0.07) })); break;
      case 'cloud': this.noise(0.9, { f: 130, v: 0.5, q: 0.5, ...p }); this.tone(880, 0.3, { v: 0.1, to: 440, vib: 0.05, ...p }); break;
      case 'zap': this.noise(0.6, { f: 3800, to: 220, v: 0.6, q: 0.3, ...p }); this.tone(1700, 0.24, { type: 'sawtooth', v: 0.16, to: 70, ...p }); break;
      case 'moths': for (let i = 0; i < 6; i++) this.tone(240 + i * 30, 0.07, { type: 'sawtooth', v: 0.07, lp: 1500, ...T(i * 0.05) }); this.noise(0.4, { f: 1300, to: 3000, v: 0.2, ...p }); break;
      case 'jar': this.tone(1568, 0.7, { v: 0.15, ...p }); this.tone(2350, 0.5, { v: 0.08, ...p }); break;
      case 'glass': for (let i = 0; i < 7; i++) this.tone(1500 + ((i * 731) % 2400), 0.2, { v: 0.09, ...T(i * 0.022) }); this.noise(0.25, { f: 5000, v: 0.25, ...p }); break;
      case 'tea': this.tone(480, 0.25, { v: 0.2, to: 160, vib: 0.1, ...p }); this.noise(0.25, { f: 800, v: 0.15, ...p }); break;
      case 'switch': this.tone(300, 0.4, { type: 'triangle', v: 0.2, to: 1300, ...p }); this.tone(1300, 0.4, { type: 'triangle', v: 0.2, to: 300, ...p }); break;
      case 'fizzle': this.tone(200, 0.25, { type: 'sawtooth', v: 0.09, to: 90, lp: 700, ...p }); break;
      case 'portal': this.tone(400, 0.5, { v: 0.2, to: 1600, vib: 0.12, ...p }); this.noise(0.4, { f: 2500, to: 600, v: 0.15, ...p }); break;
      case 'geyser': this.noise(0.6, { f: 500, to: 2800, v: 0.35, q: 0.5, ...p }); break;
      case 'fall': this.tone(760, 1.2, { v: 0.2, to: 90, vib: 0.02, ...p }); break;
      case 'respawn': [392, 523, 659].forEach((f, i) => this.tone(f, 0.14, { v: 0.14, ...T(i * 0.07) })); break;
      case 'crash': this.noise(0.4, { f: 400, v: 0.4, q: 0.5, ...p }); this.tone(90, 0.3, { v: 0.4, to: 40, ...p }); break;
      case 'smash': this.noise(0.35, { f: 1200, to: 300, v: 0.45, q: 0.5, ...p }); break;
      case 'hex': this.tone(110, 1.4, { type: 'sawtooth', v: 0.16, lp: 1500, to: 220 }); this.tone(233, 1.3, { type: 'triangle', v: 0.2, to: 698, vib: 0.05 }); this.noise(1.1, { f: 600, to: 5000, v: 0.14 }); break;
      case 'hexEnd': this.tone(698, 0.6, { type: 'triangle', v: 0.13, to: 175 }); break;
      case 'lap': [523, 784].forEach((f, i) => this.tone(f, 0.18, { type: 'square', v: 0.09, ...T(i * 0.1) })); break;
      case 'final': [523, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, { type: 'square', v: 0.11, ...T(i * 0.09) })); break;
      case 'finish': [523, 659, 784, 1046, 1318].forEach((f, i) => { this.tone(f, 0.4, { type: 'square', v: 0.1, ...T(i * 0.11) }); this.tone(f / 2, 0.4, { type: 'triangle', v: 0.18, ...T(i * 0.11) }); }); break;
      case 'candle': this.tone(784, 0.3, { type: 'triangle', v: 0.2, ...p }); this.tone(1175, 0.5, { type: 'triangle', v: 0.16, ...T(0.08) }); break;
      case 'up': this.tone(700, 0.07, { type: 'triangle', v: 0.1, to: 940, ...p }); break;
      case 'dodge': this.tone(1400, 0.16, { v: 0.14, to: 2000, ...p }); break;
    }
  }

  // --- Music
  /** Evens out how loud the songs are (measured with tools/audio.mjs). */
  private lift?: GainNode;
  private trim() { if (this.lift && this.name) this.lift.gain.value = 1.2 * (TRIM[this.name] ?? 1); }
  music(name: string | null, hot = false) {
    this.hot = hot; if (name === this.name) return; this.name = name ?? ''; this.song = name ? SONGS[name] : null; this.trim(); this.step = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.12;
    if (this.song) for (const k of ['a', 'b'] as const) this.parsed[k] = this.song[k].split(' ').map(t => (t === '.' ? null : t === '-' ? '-' : +t));
  }
  /** Lowers the music for a moment so an announcement can be heard. */
  dip(t = 1.2) { if (!this.ctx) return; const n = this.ctx.currentTime; this.duck.gain.cancelScheduledValues(n); this.duck.gain.setTargetAtTime(0.35, n, 0.05); this.duck.gain.setTargetAtTime(1, n + t, 0.3); }
  schedule(until?: number) {
    if (!this.ctx || !this.song) return; const c = this.ctx, lim = until ?? c.currentTime + 0.16; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < lim) { const s = this.song, d16 = 60 / (s.bpm * (this.hot ? 1.1 : 1)) / 4; this.note(s, this.step, this.next + (this.step % 4 === 2 ? s.swing * d16 : this.step % 2 ? s.swing * d16 * 0.5 : 0), d16); this.next += d16; this.step++; }
  }
  private note(s: Song, st: number, t: number, d: number) {
    const bar = Math.floor(st / 16), q = st % 16, sec = Math.floor(bar / 8) % 4, ch = s.chords[bar % 8], key = this.hot ? 1 : 0, out = this.mus, deg = (n: number) => s.root + key + s.scale[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7), intro = bar < 2;
    // Drums
    const kick = () => { this.tone(150, 0.16, { v: 0.46, to: 42, t, out }); this.noise(0.02, { f: 2500, v: 0.12, t, out }); }, snare = (v = 1) => { this.noise(0.15, { f: 1900, q: 0.6, v: 0.34 * v, t, out }); this.tone(210, 0.09, { type: 'triangle', v: 0.22 * v, to: 130, t, out }); }, hat = (v: number, l = 0.035) => this.noise(l, { f: 8200, type: 'highpass', v: v * 0.13, t, out });
    const D: Record<Song['drums'], [string, string, string]> = { swing: ['x.......x.x.....', '....x.......x..o', 'x.o.x.o.x.o.x.o.'], rock: ['x.....x.x.x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.'], disco: ['x...x...x...x...', '....x.......x...', 'o.x.o.x.o.x.o.xo'], march: ['x...x...x...x...', '..x...x...x...xo', 'x.x.x.x.x.x.x.x.'], break: ['x.....x...x.....', '....x..o.o..x..o', 'xox.xox.xox.xox.'], waltzy: ['x.......x.......', '....x.x.....x.x.', 'x...x...x...x...'] };
    const P = D[s.drums], fill = bar % 8 === 7 && q >= 12; if (P[0][q] === 'x') kick(); if (!intro) { if (fill) snare(0.5 + (q - 12) * 0.15); else if (P[1][q] !== '.') snare(P[1][q] === 'o' ? 0.4 : 1); } if (P[2][q] !== '.') hat(P[2][q] === 'o' ? 0.6 : 1, s.drums === 'disco' && q % 4 === 2 ? 0.1 : 0.035);
    // Bass
    const root = deg(ch) - 12, fifth = deg(ch + 4) - 12, bs = (m: number, l: number) => { while (m > 47) m -= 12; this.tone(hz(m), l, { type: 'sawtooth', v: 0.27, lp: 750, t, out }); this.tone(hz(m), l, { v: 0.32, t, out }); };
    if (s.bass === 'oompah') { if (q === 0) bs(root, d * 2.6); if (q === 8) bs(fifth, d * 2.6); if (q === 14) bs(root, d * 1.2); } if (s.bass === 'drive' && q % 2 === 0) bs(q === 14 ? root + 12 : root, d * 1.5); if (s.bass === 'walk' && q % 4 === 0) bs([root, deg(ch + 2) - 12, fifth, deg(ch + 5) - 12][q / 4], d * 3); if (s.bass === 'bounce' && 'x..x..x.x..x.xx.'[q] === 'x') bs(q % 3 === 0 ? root : root + 12, d * 1.4);
    // Chords
    const tri = [deg(ch), deg(ch + 2), deg(ch + 4)].map(m => m + 12);
    if (s.stab === 'off' && q % 4 === 2 && !intro) for (const m of tri) this.tone(hz(m), 0.09, { type: 'square', v: 0.055, lp: 1900, t, out, echo: 0.2 }); if (s.stab === 'long' && q === 0 && !intro) for (const m of tri) this.tone(hz(m), d * 6, { type: 'sawtooth', v: 0.04, a: 0.05, hold: d * 8, lp: 1100, t, out }); if (s.stab === 'arp' && !intro) this.tone(hz(tri[[0, 1, 2, 1][q % 4]] + (q % 8 > 3 ? 12 : 0)), 0.1, { type: 'square', v: 0.042, lp: 2400, t, out, echo: 0.35 });
    // Melody: A A B B, with a rest for the ears every other round
    if (intro || q % 2) return; const L = this.parsed[sec === 1 || sec === 0 ? 'a' : 'b'], i = ((bar % 8) * 8 + q / 2) % L.length, n = L[i]; if (typeof n !== 'number') return; let h = 1; while (L[(i + h) % L.length] === '-' && h < 8) h++; const m = deg(n) + (s.lead === 'brass' ? 12 : s.lead === 'theremin' ? 24 : 24), l = h * d * 2, f = hz(m > 88 ? m - 12 : m);
    switch (s.lead) {
      case 'bones': this.tone(f, 0.16, { type: 'triangle', v: 0.46, t, out, echo: 0.4 }); this.tone(f * 3.93, 0.05, { v: 0.12, t, out }); this.noise(0.015, { f: 3200, v: 0.1, t, out }); break;
      case 'theremin': this.tone(f, 0.12, { v: 0.12, vib: 0.014, a: 0.05, hold: l * 0.8, t, out, echo: 0.6 }); this.tone(f * 2, 0.1, { v: 0.035, vib: 0.014, a: 0.06, hold: l * 0.8, t, out }); break;
      case 'organ': for (const [k, v] of [[0.5, 0.06], [1, 0.1], [2, 0.06], [3, 0.03]]) this.tone(f * k, 0.05, { v, hold: l * 0.72, t, out, echo: 0.25 }); break;
      case 'pluck': this.tone(f, 0.2, { type: 'sawtooth', v: 0.2, lp: 3600, t, out, echo: 0.35 }); this.tone(f, 0.16, { type: 'triangle', v: 0.17, t, out }); break;
      case 'brass': this.tone(f, 0.08, { type: 'sawtooth', v: 0.13, a: 0.02, hold: l * 0.6, lp: 2800, t, out, echo: 0.2 }); this.tone(f * 1.006, 0.08, { type: 'sawtooth', v: 0.1, a: 0.02, hold: l * 0.6, lp: 2400, t, out }); break;
      case 'bell': this.tone(f, 0.55, { v: 0.27, t, out, echo: 0.5 }); this.tone(f * 2.76, 0.22, { v: 0.05, t, out }); this.tone(f * 2, 0.3, { type: 'triangle', v: 0.06, t, out }); break;
    }
  }
  stop() { if (this.timer) clearInterval(this.timer); }
}
export const sound = new Sound();
