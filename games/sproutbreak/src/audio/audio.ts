import { FOODS, type Food } from '../sim/data.ts';
import { parse, SONGS, type Song } from './songs.ts';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
interface ToneOpt { type?: OscillatorType; v?: number; to?: number; t?: number; pan?: number; a?: number; out?: AudioNode; lp?: number; vib?: number; hold?: number }
/** All sound is made while playing. There are no recordings. */
export class Sound {
  ctx: AudioContext | null = null; vol = { music: 0.6, sfx: 0.85 }; private mus!: GainNode; private sfx!: GainNode; private duck!: GainNode; private noiseB!: AudioBuffer; private room!: ConvolverNode; private song: Song | null = null; private data: ReturnType<typeof parse> | null = null; private name = ''; private beat = 0; private next = 0; hot = false; private last = new Map<string, number>(); private sizzle: { g: GainNode } | null = null;
  start(ctx?: BaseAudioContext) {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = (ctx ?? new AudioContext({ latencyHint: 'interactive' })) as AudioContext; } catch { return; }
    const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.15; lim.connect(c.destination); this.duck = c.createGain(); this.mus = c.createGain(); this.sfx = c.createGain(); this.mus.connect(this.duck).connect(lim); this.sfx.connect(lim);
    this.noiseB = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // A small wooden room.
    this.room = c.createConvolver(); const ir = c.createBuffer(2, c.sampleRate * 0.7, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3.2; } this.room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.16; this.room.connect(wet).connect(lim); this.sfx.connect(this.room); this.duck.connect(this.room);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseB; s.loop = true; f.type = 'highpass'; f.frequency.value = 3800; g.gain.value = 0; s.connect(f).connect(g).connect(this.sfx); s.start(); this.sizzle = { g };
    this.apply(); this.next = c.currentTime + 0.1; if (!ctx) window.setInterval(() => this.schedule(), 40);
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(this.vol.music * 0.62, t, 0.03); this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.03); }
  suspend(on: boolean) { if (!this.ctx) return; if (on) void this.ctx.suspend(); else void this.ctx.resume(); }
  /** How much is frying right now. */
  fry(n: number) { if (this.ctx && this.sizzle) this.sizzle.g.gain.setTargetAtTime(Math.min(0.05, n * 0.014), this.ctx.currentTime, 0.2); }

  tone(f: number, d: number, o: ToneOpt = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.001, os = c.createOscillator(), g = c.createGain(), h = o.hold ?? 0, end = t + (o.a ?? 0.004) + h + d; os.type = o.type ?? 'sine'; os.frequency.setValueAtTime(f, t); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, end); const v = o.v ?? 0.2; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a ?? 0.004)); if (h) g.gain.setValueAtTime(v, t + (o.a ?? 0.004) + h); g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n: AudioNode = os; if (o.lp) { const l = c.createBiquadFilter(); l.frequency.value = o.lp; l.Q.value = 2; n.connect(l); n = l; } n.connect(g); let e: AudioNode = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); e = p; } e.connect(o.out ?? this.sfx); if (o.vib) { const v2 = c.createOscillator(), vg = c.createGain(); v2.frequency.value = 6.5; vg.gain.value = f * o.vib; v2.connect(vg).connect(os.frequency); v2.start(t); v2.stop(end + 0.05); } os.start(t); os.stop(end + 0.05);
  }
  noise(d: number, o: { f?: number; q?: number; v?: number; to?: number; type?: BiquadFilterType; t?: number; pan?: number; out?: AudioNode } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.001, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseB; s.loop = true; f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.f ?? 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q ?? 1; g.gain.setValueAtTime(o.v ?? 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g); if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p).connect(o.out ?? this.sfx); } else g.connect(o.out ?? this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  /** Small creatures have small voices: a buzz through two mouth filters. */
  voice(food: Food, mood: 'hey' | 'aah' | 'ow' | 'grr', pan = 0, delay = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay + 0.002, p = FOODS[food].voice * (0.92 + Math.random() * 0.16), S = { hey: [1, 1.45, 0.16, 900, 2200], aah: [1.2, 1.7, 0.5, 1100, 1500], ow: [1.7, 0.7, 0.26, 1300, 600], grr: [0.4, 0.55, 0.45, 500, 800] }[mood], os = c.createOscillator(), g = c.createGain(), pn = c.createStereoPanner(); os.type = 'sawtooth'; const f0 = p * 0.55; os.frequency.setValueAtTime(f0 * S[0], t); os.frequency.exponentialRampToValueAtTime(f0 * S[1], t + S[2]); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.26, t + 0.02); g.gain.setValueAtTime(0.26, t + S[2] * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + S[2]); pn.pan.value = Math.max(-1, Math.min(1, pan));
    for (const [a, b, q, v] of [[S[3], S[4], 6, 1], [S[3] * 2.4, S[4] * 2.1, 9, 0.5]]) { const f = c.createBiquadFilter(), vg = c.createGain(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + S[2]); vg.gain.value = v; os.connect(f).connect(vg).connect(g); } const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = mood === 'grr' ? 28 : 11; vg.gain.value = f0 * (mood === 'hey' ? 0.02 : 0.07); vib.connect(vg).connect(os.frequency); g.connect(pn).connect(this.sfx); os.start(t); vib.start(t); os.stop(t + S[2] + 0.05); vib.stop(t + S[2] + 0.05);
  }
  play(k: string, pan = 0, food?: Food) {
    if (!this.ctx) return; const c = this.ctx, now = c.currentTime; if (now - (this.last.get(k) ?? -1) < (k === 'chop' ? 0.04 : 0.06)) return; this.last.set(k, now); const p = { pan }, T = (d: number) => ({ pan, t: now + d }), run = (l: number[], d: number, o: ToneOpt = {}) => l.forEach((m, i) => this.tone(hz(m), 0.22, { type: 'triangle', v: 0.16, ...o, ...T(i * d) }));
    switch (k) {
      case 'move': this.tone(620, 0.05, { type: 'triangle', v: 0.1 }); break;
      case 'ok': run([72, 79], 0.07); break;
      case 'back': run([72, 67], 0.07); break;
      case 'join': run([67, 72, 76, 79], 0.07); break;
      case 'grab': case 'wake': case 'dish': this.tone(420, 0.07, { type: 'triangle', v: 0.16, to: 700, ...p }); if (k === 'wake' && food) this.voice(food, 'hey', pan, 0.03); if (k === 'dish') this.tone(2100, 0.18, { v: 0.06, ...p }); break;
      case 'put': this.tone(190, 0.08, { v: 0.3, to: 110, ...p }); this.noise(0.04, { f: 900, v: 0.12, ...p }); break;
      case 'plate': this.tone(1760, 0.22, { v: 0.09, ...p }); this.tone(2640, 0.16, { v: 0.05, ...p }); break;
      case 'no': this.tone(170, 0.12, { type: 'square', v: 0.05, to: 130, lp: 900, ...p }); break;
      case 'wrong': run([60, 54], 0.13, { type: 'sawtooth', lp: 1200, v: 0.12 }); break;
      case 'chop': this.noise(0.05, { f: 2600, v: 0.3, ...p }); this.tone(230, 0.05, { v: 0.26, to: 120, ...p }); if (food && Math.random() < 0.22) this.voice(food, 'ow', pan); break;
      case 'cut': run([79, 84], 0.06); break;
      case 'sizzle': this.noise(0.5, { f: 5200, v: 0.16, type: 'highpass', ...p }); this.noise(0.2, { f: 700, to: 1800, v: 0.14, ...p }); break;
      case 'done': run([84, 88], 0.09, { type: 'sine', v: 0.17 }); break;
      case 'beep': this.tone(1180, 0.07, { type: 'square', v: 0.045, ...p }); break;
      case 'fire': this.noise(0.8, { f: 300, to: 1500, v: 0.4, q: 0.6, ...p }); this.tone(80, 0.5, { v: 0.3, to: 45, ...p }); break;
      case 'out': this.noise(0.6, { f: 4500, to: 900, v: 0.25, ...p }); break;
      case 'swing': this.noise(0.13, { f: 700, to: 2400, v: 0.2, ...p }); break;
      case 'whack': this.tone(160, 0.12, { v: 0.5, to: 60, ...p }); this.tone(900, 0.1, { type: 'triangle', v: 0.14, to: 480, ...p }); if (food) this.voice(food, 'ow', pan, 0.04); break;
      case 'throw': this.tone(300, 0.2, { type: 'triangle', v: 0.13, to: 800, ...p }); if (food) this.voice(food, 'aah', pan); break;
      case 'catch': run([76, 81], 0.05); break;
      case 'land': case 'thud': case 'fall': this.tone(130, 0.1, { v: 0.35, to: 60, ...p }); break;
      case 'escape': if (food) this.voice(food, 'aah', pan); this.tone(330, 0.2, { type: 'triangle', v: 0.13, to: 880, ...p }); break;
      case 'burst': this.noise(0.18, { f: 900, v: 0.4, ...p }); this.tone(140, 0.12, { v: 0.35, to: 70, ...p }); if (food) this.voice(food, 'hey', pan, 0.08); break;
      case 'growl': if (food) this.voice(food, 'grr', pan); break;
      case 'bite': case 'ram': this.noise(0.07, { f: 1700, v: 0.4, ...p }); this.tone(210, 0.18, { type: 'square', v: 0.16, to: 80, lp: 1200, ...p }); if (food) this.voice(food, 'grr', pan, 0.06); break;
      case 'bump': this.tone(260, 0.1, { type: 'triangle', v: 0.2, to: 150, ...p }); break;
      case 'dig': case 'pop': this.noise(0.22, { f: 500, v: 0.22, ...p }); if (k === 'pop' && food) this.voice(food, 'hey', pan); break;
      case 'flop': this.noise(0.09, { f: 1300, to: 500, v: 0.22, ...p }); this.tone(300, 0.07, { v: 0.12, to: 170, ...p }); break;
      case 'honk': case 'steal': case 'goose': for (const d of k === 'goose' ? [0, 0.2, 0.42] : [0, 0.17]) { this.tone(430, 0.13, { type: 'sawtooth', v: 0.17, to: 300, lp: 1700, ...T(d) }); this.tone(655, 0.11, { type: 'square', v: 0.06, to: 450, lp: 2600, ...T(d) }); } break;
      case 'eat': for (const d of [0, 0.13, 0.26]) this.noise(0.07, { f: 1000 + d * 1500, v: 0.3, ...T(d) }); this.tone(120, 0.3, { type: 'sawtooth', v: 0.1, to: 60, lp: 500, ...T(0.4) }); break;
      case 'left': run([79, 74, 69], 0.08); break;
      case 'serve': run([72, 76, 79, 84], 0.075, { type: 'square', v: 0.09, lp: 3400 }); this.tone(2093, 0.7, { v: 0.12, ...T(0.05) }); this.noise(0.2, { f: 6000, type: 'highpass', v: 0.07, ...T(0.3) }); break;
      case 'order': this.tone(1568, 0.35, { v: 0.11 }); this.tone(3136, 0.2, { v: 0.04 }); break;
      case 'miss': run([64, 60, 55], 0.14, { type: 'sawtooth', lp: 1100, v: 0.14 }); break;
      case 'bin': this.noise(0.12, { f: 600, v: 0.3, ...p }); this.tone(90, 0.24, { type: 'sawtooth', v: 0.12, to: 55, lp: 500, ...T(0.1) }); break;
      case 'shake': for (let i = 0; i < 8; i++) this.noise(0.04, { f: 380 + (i % 2) * 220, v: 0.25, ...T(i * 0.12) }); break;
      case 'hop': this.tone(120, 0.5, { type: 'triangle', v: 0.25, to: 520, vib: 0.05, ...p }); this.tone(60, 0.2, { v: 0.45, to: 40, ...T(0.75) }); break;
      case 'tide': this.noise(2.2, { f: 180, to: 700, v: 0.4, q: 0.7 }); this.tone(70, 1.6, { type: 'sawtooth', v: 0.12, to: 120, lp: 420, vib: 0.06 }); break;
      case 'lean': this.tone(95, 1.7, { type: 'sawtooth', v: 0.13, to: 58, lp: 600, vib: 0.04 }); for (let i = 0; i < 4; i++) this.tone(300 - i * 30, 0.16, { type: 'square', v: 0.03, lp: 900, t: now + i * 0.25 }); break;
      case 'shadow': run([57, 56, 55, 54], 0.2, { type: 'sawtooth', lp: 900, v: 0.12 }); break;
      case 'peck': this.tone(75, 0.45, { v: 0.7, to: 30 }); this.noise(0.25, { f: 420, v: 0.5 }); this.tone(300, 0.3, { type: 'sawtooth', v: 0.18, to: 190, lp: 1500, t: now + 0.12 }); break;
      case 'flat': this.tone(700, 0.3, { type: 'triangle', v: 0.18, to: 130, ...p }); break;
      case 'tick': this.tone(1000, 0.04, { type: 'square', v: 0.05 }); break;
      case 'count': this.tone(392, 0.2, { type: 'triangle', v: 0.3 }); break;
      case 'go': run([67, 72, 76, 79, 84], 0.05, { type: 'square', v: 0.1, lp: 3000 }); break;
      case 'end': run([72, 71, 72, 67, 64, 60], 0.12, { type: 'square', v: 0.1, lp: 2600 }); break;
      case 'star': run([72, 76, 79, 84, 88], 0.05, { v: 0.2 }); this.noise(0.4, { f: 7000, type: 'highpass', v: 0.08 }); break;
    }
  }
  /** Lowers the music for a moment. */
  dip(t = 1) { if (!this.ctx) return; const n = this.ctx.currentTime; this.duck.gain.cancelScheduledValues(n); this.duck.gain.setTargetAtTime(0.4, n, 0.05); this.duck.gain.setTargetAtTime(1, n + t, 0.3); }
  music(name: string | null) { this.hot = false; if (name === this.name) return; this.name = name ?? ''; this.song = name ? SONGS[name] : null; this.data = this.song ? parse(this.song) : null; this.beat = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.15; }
  schedule(until?: number) {
    if (!this.ctx || !this.song || !this.data) return; const c = this.ctx, lim = until ?? c.currentTime + 0.18; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < lim) { const s = this.song, d = 60 / (s.bpm * (this.hot ? 1.18 : 1)) / 2; this.eighth(s, this.data, this.beat, this.next, d); this.next += d; this.beat++; }
  }
  private eighth(s: Song, D: NonNullable<Sound['data']>, beat: number, t: number, d: number) {
    const at = beat % D.len, round = Math.floor(beat / D.len), up = this.hot ? 1 : 0, q = at % s.bar, ch = D.chords[Math.floor(at / s.bar) % D.chords.length], out = this.mus, low = (m: number) => { m += 36 + up; while (m > 50) m -= 12; while (m < 38) m += 12; return m; }, tri = [0, ch.minor ? 3 : 4, 7].map(x => { let m = 60 + up + ch.r + x; while (m > 71) m -= 12; return m; });
    for (const n of D.notes) if (n.at >= at && n.at < at + 1) this.lead(s, n.m + up, t + (n.at - at) * d, n.len * d, round);
    const tuba = (m: number, l: number) => { this.tone(hz(m), l, { type: 'triangle', v: 0.34, t, out, a: 0.02 }); this.tone(hz(m), l * 0.8, { type: 'sawtooth', v: 0.09, lp: 420, t, out, a: 0.02 }); }, chord = (v: number, l: number) => { for (const m of tri) this.tone(hz(m), l, { type: 'triangle', v, t, out }); }, pot = (f: number, v: number) => { this.tone(f, 0.09, { type: 'square', v: v * 0.12, t, out, lp: 5000 }); this.tone(f * 1.51, 0.06, { v: v * 0.2, t, out }); }, thump = () => this.tone(110, 0.14, { v: 0.4, to: 45, t, out }), brush = (v: number) => this.noise(0.05, { f: 6500, type: 'highpass', v: v * 0.12, t, out });
    switch (s.beat) {
      case 'none': if (q === 0) this.tone(hz(low(ch.r)), d * 5, { v: 0.16, t, out, a: 0.05 }); if (q === 2 || q === 4) this.tone(hz(tri[q / 2] + 12), 0.6, { v: 0.05, t, out }); break;
      case 'oompah': if (q === 0) { tuba(low(ch.r), d * 1.7); thump(); } if (q === 4) tuba(low(ch.r + 7), d * 1.7); if (q % 4 === 2) { chord(0.07, 0.12); pot(740, 0.7); } if (q % 2) brush(0.8); if (at % (s.bar * 4) === s.bar * 4 - 1) pot(1100, 1); break;
      case 'waltz': if (q === 0) { tuba(low(ch.r), d * 1.8); thump(); } if (q === 2 || q === 4) { chord(0.075, 0.13); pot(q === 2 ? 660 : 830, 0.6); } if (q % 2) brush(0.6); break;
      case 'march': if (q % 4 === 0) { tuba(low(ch.r + (q ? 7 : 0)), d * 1.6); thump(); } if (q % 4 === 2) { chord(0.065, 0.1); this.noise(0.09, { f: 1800, v: 0.16, t, out }); } brush(q % 2 ? 0.5 : 0.9); if (q === 7) this.noise(0.05, { f: 1800, v: 0.08, t, out }); break;
      case 'sneak': if (q % 2 === 0) this.tone(hz(low(ch.r + [0, 7, 0, 7][q / 2]) + 12), 0.12, { type: 'triangle', v: 0.24, t, out }); if (q % 4 === 2) chord(0.045, 0.07); if (q % 2) pot(q === 7 ? 980 : 560, 0.4); if (q === 0) thump(); break;
    }
  }
  private lead(s: Song, m: number, t: number, l: number, round: number) {
    const out = this.mus, f = hz(m); // Every second round somebody else has the tune.
    const who = round % 2 === 0 ? s.lead : ({ box: 'pizz', kazoo: 'toy', toy: 'kazoo', organ: 'kazoo', pizz: 'organ' } as const)[s.lead];
    switch (who) {
      case 'box': this.tone(f * (1 + (Math.random() - 0.5) * 0.006), 0.9, { v: 0.2, t, out }); this.tone(f * 3.01, 0.25, { v: 0.05, t, out }); this.tone(f * 2, 0.5, { v: 0.04, t, out }); break;
      case 'toy': this.tone(f, 0.28, { type: 'triangle', v: 0.26, t, out }); this.tone(f * 4.02, 0.07, { v: 0.07, t, out }); break;
      case 'pizz': this.tone(f, 0.16, { type: 'triangle', v: 0.28, t, out }); this.tone(f / 2, 0.13, { type: 'sawtooth', v: 0.06, lp: 1800, t, out }); break;
      case 'kazoo': this.tone(f / 2, 0.05, { type: 'sawtooth', v: 0.1, lp: 2300, vib: 0.013, a: 0.02, hold: Math.max(0.03, l * 0.78 - 0.05), t, out }); this.tone(f / 2 * 1.007, 0.05, { type: 'square', v: 0.045, lp: 1700, vib: 0.013, a: 0.02, hold: Math.max(0.03, l * 0.78 - 0.05), t, out }); break;
      case 'organ': for (const [k, v] of [[0.5, 0.09], [1, 0.08], [1.5, 0.03], [2, 0.03]]) this.tone(f * k, 0.06, { v, a: 0.015, hold: Math.max(0.03, l * 0.8 - 0.06), t, out }); break;
    }
  }
}
export const sound = new Sound();
