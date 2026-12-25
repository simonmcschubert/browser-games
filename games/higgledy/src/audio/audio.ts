import type { Kind } from '../sim/creatures.ts';
import type { Mode } from '../sim/sim.ts';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
interface Tone { type?: OscillatorType; v?: number; to?: number; t?: number; pan?: number; a?: number; lp?: number; out?: AudioNode; hold?: number }
/** A clumsy little band: tuba, plucked strings and a whistler. Everything is written for this game. Chords are MIDI notes, one per bar; the melody counts steps of the scale, -1 rests. */
interface Tune { bpm: number; beats: number; chords: number[][]; air: number[]; scale: number[]; lead: OscillatorType }
export type Song = Mode | 'title';
const TUNES: Record<Song, Tune> = {
  title: { bpm: 104, beats: 4, chords: [[41, 57, 60, 65], [38, 57, 62, 65], [43, 58, 62, 67], [36, 58, 60, 64]], air: [2, -1, 4, 2, 5, -1, 4, -1, 3, 1, -1, 3, 2, -1, -1, 0, 1, -1, 3, 4, 6, -1, 5, 3, 4, -1, 1, 2, 0, -1, -1, -1], scale: [72, 74, 76, 77, 79, 81, 84], lead: 'triangle' },
  tower: { bpm: 122, beats: 4, chords: [[43, 55, 59, 62], [40, 55, 59, 64], [45, 57, 60, 64], [38, 54, 57, 60]], air: [0, 2, -1, 0, 4, -1, 3, 2, 1, -1, 1, 3, -1, 5, 4, -1, 6, -1, 4, 2, 3, -1, 1, -1, 2, 1, 0, -1, 2, -1, -1, -1], scale: [67, 69, 71, 74, 76, 79, 81], lead: 'square' },
  scale: { bpm: 88, beats: 3, chords: [[46, 58, 62, 65], [43, 58, 62, 67], [39, 58, 63, 67], [41, 57, 60, 63]], air: [4, -1, 3, 4, 5, -1, 2, -1, 1, 2, -1, -1, 3, -1, 5, 6, 5, -1, 4, -1, 2, 0, -1, -1], scale: [70, 72, 74, 75, 77, 79, 82], lead: 'triangle' },
  planet: { bpm: 72, beats: 4, chords: [[40, 59, 64, 68], [45, 57, 64, 68], [42, 57, 61, 64], [47, 57, 63, 66]], air: [4, -1, -1, 2, -1, -1, 5, -1, 3, -1, -1, 1, -1, -1, -1, -1, 6, -1, -1, 4, -1, 2, -1, -1, 0, -1, -1, 1, -1, -1, -1, -1], scale: [76, 78, 80, 83, 85, 88, 90], lead: 'sine' },
  ceiling: { bpm: 112, beats: 4, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [38, 57, 62, 65], [40, 56, 59, 64]], air: [0, -1, 2, 3, -1, 2, 0, -1, 5, -1, 4, 3, -1, 2, -1, -1, 1, -1, 3, 4, -1, 3, 1, -1, 2, 1, -1, 0, -1, -1, -1, -1], scale: [69, 71, 72, 76, 77, 81, 83], lead: 'square' },
};
/** Each animal has a voice: pitch, length, and the shape of the mouth at the start and the end. */
const VOICES: Record<Kind, [number, number, [number, number], [number, number]]> = {
  cat: [430, 0.3, [500, 2200], [850, 1500]], hippo: [72, 0.4, [350, 750], [300, 600]], dachshund: [210, 0.16, [450, 1000], [800, 1300]], crocodile: [95, 0.34, [600, 1100], [420, 900]], toad: [130, 0.22, [320, 800], [620, 1000]], penguin: [330, 0.2, [600, 1800], [420, 1200]],
  snail: [250, 0.34, [380, 900], [330, 700]], giraffe: [165, 0.3, [420, 800], [600, 1100]], goat: [290, 0.38, [700, 1700], [620, 1500]], hedgehog: [520, 0.12, [420, 2300], [520, 2600]], octopus: [185, 0.26, [330, 700], [420, 1700]],
};

export class Sound {
  ctx: AudioContext | null = null; vol = { music: 0.6, sfx: 0.85 }; private mus!: GainNode; private sfx!: GainNode; private hiss!: AudioBuffer; private song: Song | null = null; private step = 0; private next = 0; private last = new Map<string, number>();
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; } try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.connect(c.destination); this.mus = c.createGain(); this.sfx = c.createGain(); this.mus.connect(lim); this.sfx.connect(lim); this.hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const n = this.hiss.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; this.apply(); this.next = c.currentTime + 0.1; window.setInterval(() => this.schedule(), 40);
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.04); this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.04); }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  music(s: Song | null) { if (s === this.song) return; this.song = s; this.step = 0; if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime + 0.12); }

  private tone(f: number, d: number, o: Tone = {}) {
    if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.002, a = o.a ?? 0.005, end = t + a + (o.hold ?? 0) + d, s = c.createOscillator(), g = c.createGain(), v = o.v ?? 0.15; s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, end); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold); g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n: AudioNode = s; if (o.lp) { const l = c.createBiquadFilter(); l.frequency.value = o.lp; n.connect(l); n = l; } n.connect(g); let e: AudioNode = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); e = p; } e.connect(o.out ?? this.sfx); s.start(t); s.stop(end + 0.05);
  }
  private noise(d: number, o: { f?: number; to?: number; q?: number; v?: number; t?: number; pan?: number; out?: AudioNode; a?: number } = {}) { if (!this.ctx) return; const c = this.ctx, t = (o.t ?? c.currentTime) + 0.002, a = o.a ?? 0.003, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(o.f ?? 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + a + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v ?? 0.2, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); p.pan.value = Math.max(-1, Math.min(1, o.pan ?? 0)); s.connect(f).connect(g).connect(p).connect(o.out ?? this.sfx); s.start(t, Math.random() * 0.8); s.stop(t + a + d + 0.05); }
  private voice(k: Kind, v: number, pan: number, up = 1) {
    if (!this.ctx) return; const [f, d, from, to] = VOICES[k], c = this.ctx, t = c.currentTime + 0.03, s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), q = f * up * (0.94 + Math.random() * 0.12); s.type = 'sawtooth'; s.frequency.setValueAtTime(q * 1.12, t); s.frequency.exponentialRampToValueAtTime(q * 0.82, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); p.pan.value = pan;
    if (k === 'goat') { const w = c.createOscillator(), m = c.createGain(); w.frequency.value = 13; m.gain.value = q * 0.09; w.connect(m).connect(s.frequency); w.start(t); w.stop(t + d); } for (const i of [0, 1]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 6; b.frequency.setValueAtTime(from[i], t); b.frequency.exponentialRampToValueAtTime(to[i], t + d); s.connect(b).connect(g); } g.connect(p).connect(this.sfx); s.start(t); s.stop(t + d + 0.05);
  }

  // --- Music, half a beat at a time
  private schedule() { const c = this.ctx; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05; while (this.next < c.currentTime + 0.16) { if (!this.song) { this.next += 0.1; continue; } const u = TUNES[this.song]; this.beat(this.song, u, this.next, 30 / u.bpm); this.next += 30 / u.bpm; this.step++; } }
  private beat(s: Song, u: Tune, t: number, half: number) {
    const per = u.beats * 2, i = this.step % per, bar = Math.floor(this.step / per), ch = u.chords[bar % 4], out = this.mus, space = s === 'planet';
    if (space) { if (!i) for (const [k, m] of ch.slice(1).entries()) this.tone(hz(m), per * half * 0.6, { t, a: per * half * 0.3, v: 0.05, type: 'triangle', lp: 1200, out, pan: (k - 1) * 0.5 }); if (i % 2 === 1) this.tone(hz(ch[1 + ((i + bar) % 3)] + 12), 0.9, { t, v: 0.035, out, pan: Math.sin(this.step) * 0.6 }); }
    if (i % 4 === 0 && !(u.beats === 3 && i)) this.tone(hz(ch[0] - (ch[0] > 44 ? 12 : 0) + (i % 8 === 4 ? 7 : 0)), 0.26, { t, a: 0.02, hold: 0.05, v: space ? 0.11 : 0.2, type: 'sawtooth', lp: 330, out });
    else if (i % 2 === 0 && !space) for (const [k, m] of ch.slice(1).entries()) this.tone(hz(m), 0.13, { t: t + k * 0.012, v: 0.05, type: 'triangle', out, pan: (k - 1) * 0.4 });
    if (!space && i % 2 === 1 && s !== 'scale') this.noise(0.03, { t, f: 5200, v: 0.03, out, pan: 0.3 });
    const a = u.air[this.step % u.air.length]; if (a >= 0 && bar % 8 > 1) this.tone(hz(u.scale[a]), space ? 1.3 : 0.24, { t, a: 0.012, v: u.lead === 'square' ? 0.032 : 0.07, type: u.lead, lp: u.lead === 'square' ? 1700 : undefined, out, pan: -0.15 });
  }

  /** `pan`: -1 left, 1 right. */
  play(k: string, pan = 0, n = 0, kind?: Kind) {
    if (!this.ctx) return; const now = this.ctx.currentTime; if (now - (this.last.get(k) ?? -1) < 0.045) return; this.last.set(k, now); const run = (l: number[], d: number, o: Tone = {}) => l.forEach((m, i) => this.tone(hz(m), 0.3, { type: 'triangle', v: 0.14, pan, ...o, t: now + i * d }));
    switch (k) {
      case 'move': this.tone(520, 0.05, { type: 'triangle', v: 0.09 }); break; case 'ok': run([67, 74], 0.07); break; case 'join': run([60, 65, 69, 77], 0.08); break; case 'done': run([72, 79], 0.09); break;
      case 'turn': this.tone(300, 0.09, { to: 520, v: 0.1, type: 'triangle', pan }); break;
      case 'land': this.tone(kind === 'hippo' ? 85 : 140, 0.14, { to: 55, v: kind === 'hippo' ? 0.42 : 0.26, pan }); this.noise(0.05, { f: 500, v: 0.2, pan }); if (kind) this.voice(kind, 0.2, pan); break;
      case 'fall': this.tone(900, 0.7, { to: 190, v: 0.07, pan }); if (kind) this.voice(kind, 0.24, pan, 1.5); break; case 'lost': this.noise(0.5, { f: 1500, to: 320, v: 0.4, a: 0.01, pan }); this.tone(260, 0.2, { to: 90, v: 0.18, pan }); for (let i = 0; i < 3; i++) this.tone(500 + i * 170, 0.06, { to: 900 + i * 200, v: 0.05, t: now + 0.18 + i * 0.07, pan }); break;
      case 'grip': this.noise(0.04, { f: 850, v: 0.16, pan }); break; case 'rip': this.noise(0.16, { f: 2100, to: 700, v: 0.32, q: 2, pan }); break;
      case 'star': run([72, 76, 79, 84].map(m => m + Math.floor(n / 4) * 2), 0.055, { v: 0.12 }); break; case 'count': this.tone(hz(76 - n * 2), 0.22, { type: 'triangle', v: 0.22 }); break;
      case 'win': run([60, 64, 67, 72, 67, 72, 76, 79], 0.11, { v: 0.17 }); for (const m of [48, 60, 64, 67, 72]) this.tone(hz(m), 1.2, { t: now + 0.95, v: 0.09, type: 'triangle' }); break; case 'lose': run([64, 63, 62, 57], 0.22, { type: 'sawtooth', lp: 750, v: 0.13 }); break; case 'medal': run([79, 84], 0.06, { v: 0.16 }); break;
    }
  }
}
export const sound = new Sound();
