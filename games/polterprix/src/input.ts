import { CAST, HOP } from './pads.ts';
import { Phones } from './phones.ts';
import { clamp } from './sim/math.ts';
import { noInput, type Input } from './sim/race.ts';
import { save, type Act } from './store.ts';

export type MenuAct = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back' | 'pause';
export type Device = 'keys' | 'pad' | 'phone';
/** Keyboard, gamepads and phones. One pad belongs to player 2 (player 1 has the keyboard); two pads take one player each. */
export class Controls {
  held = new Set<string>(); tapped = new Set<string>(); players = 2; onMenu: (p: number, a: MenuAct) => void = () => {}; capture: ((code: string) => void) | null = null; onAny: () => void = () => {};
  /** Before the start, galloping alone must not count as holding the gas: that would be a false start. */ countdown: number | null = null; /** What each player used last, for the keys shown on screen. */ by: Device[] = ['keys', 'keys']; phones = new Phones(); private gasAt: (number | null)[] = [null, null, null, null]; /** While racing, Ctrl and Alt are ordinary keys. */ playing = false; private padPrev = new Map<number, Record<string, boolean>>(); private rep = new Map<string, number>();
  constructor() {
    addEventListener('keydown', e => {
      if (e.metaKey || ((e.ctrlKey || e.altKey) && !this.playing && !this.capture && !/^(Control|Alt)/.test(e.code)) || /^F\d+$/.test(e.key)) return;
      if ((e.target as HTMLElement)?.tagName !== 'INPUT') e.preventDefault(); this.onAny();
      if (this.capture) { const c = this.capture; this.capture = null; c(e.code); return; }
      if (!e.repeat) { this.held.delete(e.code); this.held.add(e.code); this.tapped.add(e.code); for (const p of [0, 1]) if (Object.values(save.settings.keys[p]).includes(e.code)) this.by[this.players === 1 ? 0 : p] = 'keys'; } this.menuKey(e.code, e.repeat);
    });
    addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear()); addEventListener('pointerdown', () => this.onAny());
  }
  private menuKey(c: string, rep: boolean) {
    const K = save.settings.keys, dir: [keyof typeof K[0], MenuAct][] = [['left', 'left'], ['right', 'right'], ['gas', 'up'], ['down', 'down']];
    if (c === 'Escape') return void (!rep && this.onMenu(-1, 'pause')); if (c === 'Backspace') return void (!rep && this.onMenu(-1, 'back'));
    for (const p of [0, 1]) { for (const [k, a] of dir) if (K[p][k] === c) return this.onMenu(this.players === 1 ? 0 : p, a); if (!rep && (K[p].drift === c || K[p].cast === c)) return this.onMenu(this.players === 1 ? 0 : p, 'ok'); }
    if (!rep && (c === 'Enter' || c === 'NumpadEnter')) this.onMenu(this.players === 1 ? 0 : 1, 'ok');
  }
  private pads() { return (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected && p.buttons.length >= 8); }
  private padPlayer(i: number, n: number) { return this.players === 1 ? 0 : n === 1 ? 1 : Math.min(i, 1); }
  /** Call once per frame: turns pad buttons into menu actions. */
  poll() {
    const pads = this.pads(), now = performance.now();
    pads.forEach((g, i) => {
      const x = g.axes[0] ?? 0, y = g.axes[1] ?? 0, b = (k: number) => !!g.buttons[k]?.pressed, s: Record<string, boolean> = { left: b(14) || x < -0.6, right: b(15) || x > 0.6, up: b(12) || y < -0.6, down: b(13) || y > 0.6, ok: b(0), back: b(1), pause: b(9) }, o = this.padPrev.get(g.index) ?? {}, p = this.padPlayer(i, pads.length);
      for (const k of Object.keys(s)) { const id = g.index + k; if (s[k] && !o[k]) { this.onAny(); this.by[p] = 'pad'; this.rep.set(id, now + 380); this.onMenu(k === 'pause' ? -1 : p, k as MenuAct); } else if (s[k] && k.length > 2 && ['left', 'right', 'up', 'down'].includes(k) && now > (this.rep.get(id) ?? 0)) { this.rep.set(id, now + 130); this.onMenu(p, k as MenuAct); } }
      this.padPrev.set(g.index, s);
    });
  }
  /** Flying start with the hop key: counts as gas when held for less than 1.1 s before the start. */
  private launch(i: number, on: boolean) { if (this.countdown === null || !on) { this.gasAt[i] = null; return false; } return this.countdown - (this.gasAt[i] ??= this.countdown) < 1.1; }
  /** The player who holds this phone. */
  whose(slot: number) { return this.players === 1 ? 0 : slot; }
  hasPhone(p: number) { return this.phones.slots.some((s, i) => s?.on && this.whose(i) === p); }
  read(): Input[] {
    const out = [noInput(), noInput()], K = save.settings.keys, dn = (c: string) => this.held.has(c) || this.tapped.has(c);
    for (const p of [0, 1]) {
      const i = this.players === 1 ? 0 : p, o = out[i], k = K[p], one = save.settings.auto[i];
      // Left and right together: the key pressed last wins, so changing direction is instant.
      let side = 0; for (const c of this.held) if (c === k.left || c === k.right) side = c === k.right ? 1 : -1; o.steer += side || (dn(k.right) ? 1 : 0) - (dn(k.left) ? 1 : 0);
      o.drift ||= dn(k.drift); o.cast ||= dn(k.cast) || dn(k.down);
      if (!one) { o.gas ||= dn(k.gas); continue; }
      // One hand is enough while the furniture gallops alone: up hops and drifts, down casts. There is no brake.
      o.drift ||= dn(k.gas);
      // Flying start. Holding the key too early only wastes it, it is no false start.
      o.gas ||= this.launch(p, dn(k.gas) || dn(k.drift));
    }
    const pads = this.pads(); pads.forEach((g, i) => { const q = this.padPlayer(i, pads.length), o = out[q], b = (k: number) => !!g.buttons[k]?.pressed, x = g.axes[0] ?? 0, dz = 0.16; if (Math.abs(x) > dz) o.steer += Math.sign(x) * ((Math.abs(x) - dz) / (1 - dz)) ** 1.25; o.steer += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); o.gas ||= b(0) || (g.buttons[7]?.value ?? 0) > 0.2; o.drift ||= b(5) || b(4); o.cast ||= b(1) || b(2) || b(3); if (g.buttons.some(z => z.pressed) || Math.abs(x) > 0.5) this.by[q] = 'pad'; });
    // A phone always works like one hand on the keyboard.
    this.phones.slots.forEach((s, i) => { if (!s?.on) return; const p = this.whose(i), o = out[p], b = s.b | s.taps; o.steer += s.x; o.drift ||= !!(b & HOP); o.cast ||= !!(b & CAST); o.gas ||= this.launch(2 + i, !!(b & HOP)) || (this.countdown === null && this.by[p] === 'phone'); });
    out.forEach((o, i) => { o.steer = clamp(o.steer, -1, 1); if (save.settings.auto[i] && this.countdown === null) o.gas = true; });
    return out;
  }
  /** Forget quick taps once a simulation step has seen them. */
  consumed() { this.tapped.clear(); for (const s of this.phones.slots) if (s) s.taps = 0; }
  rumble(p: number, strong: number, ms: number) { this.phones.slots.forEach((_, i) => { if (this.whose(i) === p) this.phones.buzz(i, Math.round(ms * strong)); }); const pads = this.pads(); pads.forEach((g, i) => { if (this.padPlayer(i, pads.length) === p) void (g as any).vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 })?.catch?.(() => {}); }); }
}
/** All keys of a player that do this. With one-hand control the up and down keys come first. */
export function keysFor(p: number, a: Act) { const k = save.settings.keys[p], one = save.settings.auto[p]; return a === 'drift' && one ? [k.gas, k.drift] : a === 'cast' ? [k.down, k.cast] : a === 'gas' && one ? [] : [k[a]]; }
const NAMES: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Slash: '/', Period: '.', Comma: ',', Backspace: 'Backspace', ShiftRight: 'Right shift', ShiftLeft: 'Left shift', ControlRight: 'Right ctrl', ControlLeft: 'Left ctrl', AltLeft: 'Left alt', AltRight: 'Right alt', Minus: '-', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']' };
let layout: Map<string, string> | null = null;
// The build keeps these letters in the fonts, because keyboards name their keys with them: ÄÖÜẞÅÆØÉÈÇÀÙÑŁäöüßåæøéèçàùñł§°´¨²µ£¿¡
void (navigator as any).keyboard?.getLayoutMap?.().then((m: Map<string, string>) => (layout = m)).catch(() => {});
/** What is printed on this key on the player's own keyboard. */
export function keyName(c: string) { if (/^(Arrow|Space|Enter|Backspace|Shift|Control|Alt)/.test(c)) return NAMES[c] ?? c; const l = layout?.get(c); if (l) return l.toUpperCase(); return NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num '); }
