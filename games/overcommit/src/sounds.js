import { host } from './engine.js';

const RATE = 22050;

export class Sounds {
  enabled = true;
  taps = new Map();
  lastStrike = 0;

  play(note, decibels = -12, strike = false) {
    if (!this.enabled) {
      return;
    }
    if (strike) {
      const now = performance.now();
      if (now - this.lastStrike < 150) {
        return;
      }
      this.lastStrike = now;
    }
    if (!this.taps.has(note)) {
      this.taps.set(note, { rate: RATE, samples: this._tap(note) });
    }
    host.play(this.taps.get(note), 10 ** (decibels / 20));
  }

  // A short pitch drop and a dry attack, like a tap on wood.
  _tap(hz) {
    return Float32Array.from({ length: RATE / 5 }, (_, i) => {
      const t = i / RATE;
      const phase = 2 * Math.PI * hz * (t + 0.009 * (1 - Math.exp(-90 * t)));
      return 0.58 * (Math.sin(phase) * Math.exp(-34 * t) + 0.35 * Math.sin(phase * 3) * Math.exp(-150 * t));
    });
  }
}
