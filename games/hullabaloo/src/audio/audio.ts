import type { Mood } from '../sim/night.ts';
import type { Station } from '../sim/data.ts';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
interface Tone { type?: OscillatorType; v?: number; to?: number; t?: number; pan?: number; a?: number; lp?: number; out?: AudioNode; hold?: number; vib?: number }
/** Chords as MIDI notes, one per bar, and how each mood plays them. Everything is written for this game. */
interface Tune { bpm: number; beats: number; chords: number[][]; /** Steps of the scale for the melody, -1 rests. */ air: number[]; scale: number[]; swing?: number }
const TUNES: Record<Mood, Tune> = {
  dusk: { bpm: 84, beats: 3, chords: [[50, 57, 62, 65, 69], [46, 53, 62, 65, 70], [48, 55, 60, 64, 71], [45, 52, 60, 64, 67]], air: [4, -1, 2, 5, -1, -1, 3, 2, 0, 1, -1, -1], scale: [74, 76, 77, 79, 81, 84, 86] },
  storm: { bpm: 126, beats: 4, chords: [[45, 52, 57, 60, 64], [45, 52, 57, 62, 65], [41, 48, 57, 60, 65], [40, 47, 56, 59, 64]], air: [0, 2, -1, 4, 3, -1, 2, -1, 0, 1, 2, -1, 4, -1, 5, 6], scale: [69, 71, 72, 74, 76, 77, 80] },
  calm: { bpm: 60, beats: 4, chords: [[41, 53, 60, 64, 67], [43, 55, 59, 62, 69], [40, 52, 59, 64, 67], [45, 52, 60, 64, 71]], air: [4, -1, -1, 6, 5, -1, 2, -1, 3, -1, 1, -1, 2, -1, -1, -1], scale: [72, 74, 76, 79, 81, 83, 84] },
  fever: { bpm: 142, beats: 4, chords: [[38, 50, 57, 60, 65], [39, 51, 55, 58, 63], [43, 50, 58, 62, 65], [45, 49, 55, 61, 64]], air: [0, -1, 1, 2, -1, 4, 3, -1, 5, -1, 4, 2, 1, -1, 6, -1], scale: [74, 75, 77, 79, 81, 82, 85] },
  theatre: { bpm: 176, beats: 3, chords: [[36, 48, 55, 60, 63], [44, 51, 56, 60, 63], [41, 48, 56, 60, 65], [43, 50, 55, 59, 65]], air: [4, 3, 4, 2, -1, 0, 5, 4, 5, 3, -1, 1], scale: [72, 74, 75, 77, 79, 80, 83] },
  morning: { bpm: 92, beats: 3, chords: [[41, 53, 57, 60, 65], [46, 53, 58, 62, 65], [43, 50, 58, 62, 67], [48, 52, 58, 60, 64]], air: [2, -1, 3, 4, -1, 6, 5, -1, 4, 3, 2, -1], scale: [72, 74, 76, 77, 79, 81, 84] },
};

export class Sound {
  ctx: AudioContext | null = null; vol = { music: 0.6, sfx: 0.85 }; /** Which stations somebody works at: each one adds a part to the music. */ parts: Record<Station, number> = { ears: 0, mouth: 0, lids: 0, nose: 0 }; private mus!: GainNode; private sfx!: GainNode; private wet!: ConvolverNode; private hiss!: AudioBuffer; private mood: Mood | null = null; private step = 0; private next = 0; private last = new Map<string, number>(); private scaleAt = 0;
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; } try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.18; lim.connect(c.destination); this.mus = c.createGain(); this.sfx = c.createGain(); this.mus.connect(lim); this.sfx.connect(lim);
    this.hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const n = this.hiss.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // A dream is a large, soft room.
    this.wet = c.createConvolver(); const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let old = 0; for (let i = 0; i < q.length; i++) { old = old * 0.55 + (Math.random() * 2 - 1) * 0.45; q[i] = old * (1 - i / q.length) ** 2.6; } } this.wet.buffer = ir; const g = c.createGain(); g.gain.value = 0.42; this.wet.connect(g).connect(lim); this.mus.connect(this.wet); const s = c.createGain(); s.gain.value = 0.35; this.sfx.connect(s).connect(this.wet);
    this.apply(); this.next = c.currentTime + 0.1; window.setInterval(() => this.schedule(), 40);
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(this.vol.music * 0.7, t, 0.04); this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.04); }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  music(m: Mood | null) { if (m === this.mood) return; this.mood = m; this.step = 0; if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime + 0.12); }

  private tone(f: number, d: number, o: Tone = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.002, a = o.a ?? 0.005, end = t + a + (o.hold ?? 0) + d, s = c.createOscillator(), g = c.createGain(), v = o.v ?? 0.15; s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, end); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold); g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n: AudioNode = s; if (o.lp) { const l = c.createBiquadFilter(); l.frequency.value = o.lp; n.connect(l); n = l; } n.connect(g); let e: AudioNode = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); e = p; } e.connect(o.out ?? this.sfx); if (o.vib) { const w = c.createOscillator(), k = c.createGain(); w.frequency.value = 5.5; k.gain.value = f * o.vib; w.connect(k).connect(s.frequency); w.start(t); w.stop(end + 0.05); } s.start(t); s.stop(end + 0.05);
  }
  private noise(d: number, o: { f?: number; to?: number; q?: number; v?: number; t?: number; type?: BiquadFilterType; pan?: number; out?: AudioNode; a?: number } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.002, a = o.a ?? 0.003, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.hiss; s.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(o.f ?? 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + a + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v ?? 0.2, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); p.pan.value = Math.max(-1, Math.min(1, o.pan ?? 0)); s.connect(f).connect(g).connect(p).connect(o.out ?? this.sfx); s.start(t, Math.random() * 0.8); s.stop(t + a + d + 0.05);
  }
  /** A voice: a buzz through two mouth shapes. */
  private voice(f: number, d: number, from: [number, number], to: [number, number], v: number, pan = 0, t0 = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + t0 + 0.002, s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f * 1.15, t); s.frequency.exponentialRampToValueAtTime(f * 0.8, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); p.pan.value = pan;
    for (const i of [0, 1]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 7; b.frequency.setValueAtTime(from[i], t); b.frequency.exponentialRampToValueAtTime(to[i], t + d); s.connect(b).connect(g); } g.connect(p).connect(this.sfx); s.start(t); s.stop(t + d + 0.05);
  }

  // --- Music, half a beat at a time
  private schedule() {
    const c = this.ctx; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.16) { if (!this.mood) { this.next += 0.1; continue; } const u = TUNES[this.mood]; this.bar(this.mood, u, this.next, 30 / u.bpm); this.next += 30 / u.bpm; this.step++; }
  }
  private bar(m: Mood, u: Tune, t: number, half: number) {
    const per = u.beats * 2, i = this.step % per, n = Math.floor(this.step / per), ch = u.chords[n % 4], M = this.mus, P = this.parts, wild = m === 'storm' || m === 'fever' || m === 'theatre', long = per * half, pluck = (f: number, v: number, d = 0.9, pan = 0) => { this.tone(f, d, { t, v, out: M, type: 'triangle', pan }); this.tone(f * 2, d * 0.45, { t, v: v * 0.32, out: M, pan }); };
    const all = !wild; // Quiet music is always complete.
    if (!i) for (const [k, x] of ch.slice(1).entries()) this.tone(hz(x), long * 0.5, { t, a: long * 0.35, hold: long * 0.3, v: m === 'calm' ? 0.042 : 0.026, type: k % 2 ? 'triangle' : 'sawtooth', lp: m === 'calm' ? 1300 : 750, out: M, vib: 0.003, pan: (k - 1.5) * 0.4 });
    if (m === 'calm') { const x = [...ch, ...ch.map(x => x + 12)]; pluck(hz(x[(i * 3 + n) % 10] + 12), 0.055, 2.2, Math.sin(this.step) * 0.6); if (i % 4 === 2) pluck(hz(x[(i + n * 2) % 10] + 24), 0.03, 2.6, -Math.sin(this.step) * 0.7); }
    const beat = i % 2 === 0, b = i / 2; if (beat && (u.beats === 3 ? b === 0 : b % 2 === 0 || wild)) this.tone(hz(ch[0] - (ch[0] > 42 ? 12 : 0)), 0.35, { t, v: P.ears || all ? 0.2 : 0.1, type: 'triangle', lp: 500, out: M, hold: 0.06 });
    if (u.beats === 3 && beat && b > 0) for (const x of ch.slice(2)) this.tone(hz(x), 0.16, { t, v: m === 'theatre' ? 0.05 : 0.028, type: 'triangle', out: M });
    if (wild) {
      if (u.beats === 4 && !beat) for (const x of ch.slice(2)) this.tone(hz(x), 0.09, { t, v: P.mouth ? 0.05 : 0.022, type: 'square', lp: 1500, out: M });
      if (beat && (b === 0 || (u.beats === 4 && b === 2))) { this.tone(120, 0.16, { t, to: 45, v: 0.32, out: M }); } if (P.lids) { this.noise(0.045, { t, f: 7000, type: 'highpass', v: beat ? 0.03 : 0.055, out: M }); if (beat && (u.beats === 4 ? b % 2 === 1 : b === 2)) this.noise(0.13, { t, f: 1700, v: 0.13, out: M }); }
    }
    const a = u.air[this.step % u.air.length]; if (a >= 0 && (all || P.nose || n % 8 > 3) && (n % 8 > 1 || wild)) { pluck(hz(u.scale[a]), wild ? 0.06 : 0.075, wild ? 0.3 : 1.1, 0.2); }
  }

  /** `pan`: -1 left, 1 right. `n`: a number that belongs to the event. */
  play(k: string, pan = 0, n = 0) {
    if (!this.ctx) return; const now = this.ctx.currentTime; if (now - (this.last.get(k) ?? -1) < 0.045) return; this.last.set(k, now); const run = (l: number[], d: number, o: Tone = {}) => l.forEach((m, i) => this.tone(hz(m), 0.26, { type: 'triangle', v: 0.13, pan, ...o, t: now + i * d }));
    switch (k) {
      case 'move': this.tone(560, 0.05, { type: 'triangle', v: 0.09 }); break; case 'ok': run([69, 76], 0.07); break; case 'back': run([72, 65], 0.07); break; case 'join': run([62, 69, 74, 81], 0.07); break; case 'no': run([50, 46], 0.1, { type: 'square', lp: 800, v: 0.08 }); break;
      case 'shout': { const v = [[700, 1200], [400, 800], [550, 1900], [330, 2300]] as [number, number][], i = Math.floor(Math.random() * 4); this.voice(150 + Math.random() * 60, 0.17, v[i], v[(i + 1) % 4], 0.3, pan); break; }
      case 'hit': this.noise(0.05, { f: 1500, v: 0.2, pan }); this.tone(260, 0.07, { to: 130, v: 0.16, pan }); break;
      case 'pop': this.noise(0.16, { f: 2600, to: 700, v: 0.3, pan }); this.tone(320 + Math.random() * 200, 0.16, { to: 900, v: 0.15, type: 'triangle', pan }); for (let i = 0; i < 3; i++) this.noise(0.03, { f: 4000, v: 0.1, pan, t: now + 0.07 + i * 0.05 }); break;
      case 'hurt': this.tone(110, 0.4, { to: 38, v: 0.5 }); this.noise(0.25, { f: 420, v: 0.4 }); this.voice(105, 0.42, [420, 900], [300, 700], 0.4, 0, 0.05); break;
      case 'break': for (let i = 0; i < 5; i++) this.noise(0.06, { f: 700 + i * 420, v: 0.26, t: now + i * 0.045 }); run([58, 52], 0.14, { type: 'sawtooth', lp: 900 }); break; case 'fixing': this.noise(0.04, { f: 1900, v: 0.22 }); this.tone(520 + n * 60, 0.05, { v: 0.09, type: 'square', lp: 1600 }); break; case 'mend': run([67, 71, 74, 79], 0.06); break;
      case 'on': this.tone(300, 0.09, { to: 600, v: 0.16, type: 'triangle' }); this.noise(0.04, { f: 900, v: 0.16 }); break; case 'off': this.tone(520, 0.09, { to: 260, v: 0.13, type: 'triangle' }); break;
      case 'block': this.tone(180, 0.18, { to: 420, v: 0.26, pan }); this.noise(0.06, { f: 600, v: 0.2, pan }); break; case 'blink': this.noise(0.12, { f: 500, to: 2200, v: 0.3 }); this.tone(140, 0.12, { to: 330, v: 0.22 }); break;
      case 'flap': for (let i = 0; i < 3; i++) this.noise(0.11, { f: 420, to: 170, v: 0.45, a: 0.03, t: now + i * 0.13 }); break;
      case 'full': run([76, 81, 88], 0.08, { v: 0.1 }); break;
      case 'sneeze': this.voice(170, 0.26, [500, 900], [800, 1300], 0.3); this.noise(0.95, { f: 2600, to: 260, v: 0.75, t: now + 0.05, a: 0.02 }); this.tone(170, 0.6, { to: 36, v: 0.55, t: now + 0.05 }); this.voice(330, 0.4, [350, 2300], [320, 800], 0.45, 0, 0.06); break;
      case 'sheep': { if (now - this.scaleAt > 2) this.last.set('row', 0); this.scaleAt = now; const i = this.last.get('row') ?? 0; this.last.set('row', i + 1); this.tone(hz([72, 74, 76, 79, 81, 84, 86, 88][Math.min(7, i)]), 0.4, { v: 0.12, type: 'triangle' }); this.voice(420, 0.22, [700, 1600], [650, 1500], 0.07); break; }
      case 'moon': { const s = [65, 67, 69, 72, 74, 76, 79, 81]; this.tone(hz(s[n % 8]), 2.4, { v: 0.09, type: 'triangle', pan }); this.tone(hz(s[(n * 3) % 8] + 12), 2.8, { v: 0.05, t: now + 0.12, pan: -pan }); break; }
      case 'grab': this.noise(0.09, { f: 320, v: 0.4, pan }); this.tone(190, 0.14, { to: 120, v: 0.2, pan }); break; case 'cup': this.tone(1900, 0.16, { v: 0.07, pan }); this.tone(2540, 0.12, { v: 0.04, pan }); break; case 'keys': { const r = 48 + Math.floor(Math.random() * 7); for (const m of [r, r + 1, r + 6, r + 12]) this.tone(hz(m), 0.7, { v: 0.12, type: 'triangle', pan }); break; }
      case 'rise': this.tone(70, 1.5, { to: 260, v: 0.24, type: 'sawtooth', lp: 700 }); break; case 'land': this.tone(82, 0.7, { to: 28, v: 0.6 }); this.noise(0.35, { f: 260, v: 0.5 }); for (const m of [29, 30, 36, 41, 42, 48]) this.tone(hz(m), 1.5, { v: 0.09, type: 'triangle' }); break; case 'fall': for (let i = 0; i < 16; i++) this.tone(hz(88 - i * 3 + (i % 3)), 0.6, { v: 0.08, type: 'triangle', t: now + i * 0.085, pan: Math.sin(i) * 0.7 }); break;
      case 'boss': for (const m of [36, 42, 48, 51]) this.tone(hz(m), 1.8, { v: 0.12, type: 'sawtooth', lp: 900, a: 0.02 }); break; case 'star': run([72, 76, 79, 84], 0.055, { v: 0.15 }); break; case 'wake': run([65, 69, 72, 77, 81, 84], 0.13, { v: 0.12 }); break;
    }
  }
}
export const sound = new Sound();
