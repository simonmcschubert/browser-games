import { CAST } from './pads.ts';
import { Phones } from './phones.ts';
import { clamp } from './sim/math.ts';
import { MAX_PLAYERS } from './sim/data.ts';
import { noInput, type Input } from './sim/race.ts';
import { save, type Act } from './store.ts';

export type MenuAct = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back' | 'pause';
export type Device = 'keys' | 'pad' | 'phone';
/** Which player holds each of the two key sets. Those without a phone or gamepad (`has`) come first, players 1 and 2 with their own keys. A key set nobody needs stays with its owner. */
export function keySets(n: number, has: (p: number) => boolean): [number, number] {
  if (n === 1) return [0, 0]; const need = Array.from({ length: n }, (_, p) => p).filter(p => !has(p)), own = [0, 1].map(s => need.includes(s)), rest = need.filter(p => p > 1); return [0, 1].map(s => (own[s] ? s : rest.shift() ?? s)) as [number, number];
}
/** Keyboard, gamepads and phones. Phones take the first players, gamepads the last ones, and the keyboard has room for two of those left. */
export class Controls {
  held = new Set<string>(); tapped = new Set<string>(); players = 2; onMenu: (p: number, a: MenuAct) => void = () => {}; onEscape = () => {}; capture: ((code: string) => void) | null = null; onAny: () => void = () => {};
  /** Before the start, galloping alone must not count as holding the gas: that would be a false start. */ countdown: number | null = null; /** What each player used last, for the keys shown on screen. */ by: Device[] = Array(MAX_PLAYERS).fill('keys'); phones = new Phones(); private castAt: (number | null)[] = []; private castWas: boolean[] = []; /** While racing, Ctrl and Alt are ordinary keys. */ playing = false; private padPrev = new Map<number, Record<string, boolean>>(); private rep = new Map<string, number>(); /** The player of each gamepad. */ private seats = new Map<number, number>(); private seated = 0;
  constructor() {
    addEventListener('keydown', e => {
      if (e.metaKey || ((e.ctrlKey || e.altKey) && !this.playing && !this.capture && !/^(Control|Alt)/.test(e.code)) || /^F\d+$/.test(e.key)) return;
      if ((e.target as HTMLElement)?.tagName !== 'INPUT') e.preventDefault(); this.onAny();
      if (this.capture) { const c = this.capture; this.capture = null; c(e.code); return; }
      if (!e.repeat) { this.held.delete(e.code); this.held.add(e.code); this.tapped.add(e.code); const at = this.sets(); for (const s of [0, 1]) if (Object.values(save.settings.keys[s]).includes(e.code)) this.by[at[s]] = 'keys'; } this.menuKey(e.code, e.repeat);
    });
    addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear()); addEventListener('pointerdown', () => this.onAny());
  }
  private menuKey(c: string, rep: boolean) {
    const K = save.settings.keys, at = this.sets(), dir: [keyof typeof K[0], MenuAct][] = [['left', 'left'], ['right', 'right'], ['gas', 'up'], ['down', 'down']];
    if (c === 'Escape') return void (!rep && this.onEscape()); if (c === 'Backspace') return void (!rep && this.onMenu(-1, 'back'));
    for (const s of [0, 1]) { for (const [k, a] of dir) if (K[s][k] === c) return this.onMenu(at[s], a); if (!rep && K[s].cast === c) return this.onMenu(at[s], 'ok'); }
    if (!rep && (c === 'Enter' || c === 'NumpadEnter')) this.onMenu(at[1], 'ok');
  }
  private pads() { return (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected && p.buttons.length >= 8); }
  /** One gamepad steers the last player, two the last two. An unplugged one keeps its player, so the others keep theirs too. */
  private padPlayer(g: Gamepad, all: Gamepad[]) {
    if (this.seated !== this.players || all.some(q => !this.seats.has(q.index))) { this.seated = this.players; this.seats = new Map(all.map((q, i) => [q.index, Math.min(this.players - 1, Math.max(0, this.players - all.length) + i)])); } return this.seats.get(g.index)!;
  }
  hasPad(p: number) { return this.pads().some((g, _, all) => this.padPlayer(g, all) === p); }
  /** A phone that got lost keeps its player waiting: nobody else's keys change. */
  private sets() { return keySets(this.players, p => this.hasPhone(p) || this.by[p] === 'phone' || this.hasPad(p)); }
  /** The key set of this player, or -1. */
  setOf(p: number) { return this.players === 1 ? 0 : this.sets().indexOf(p); }
  /** What this player steers with, for the screen. Null: nothing at all. */
  device(p: number): Device | null { const b = this.by[p]; if (b === 'phone' || (b === 'pad' ? this.hasPad(p) : this.setOf(p) >= 0)) return b; return this.hasPhone(p) ? 'phone' : this.hasPad(p) ? 'pad' : this.setOf(p) >= 0 ? 'keys' : null; }
  /** In a menu, a phone that is gone no longer keeps its player from the keyboard. */
  forget() { this.by.forEach((b, p) => { if (b === 'phone' && !this.hasPhone(p)) this.by[p] = 'keys'; }); }
  /** The players without a phone or gamepad: they need the keyboard. */
  without() { return Array.from({ length: this.players }, (_, p) => p).filter(p => !this.hasPhone(p) && !this.hasPad(p)); }
  /** The players who have nothing to steer with. */
  missing() { return Array.from({ length: this.players }, (_, p) => p).filter(p => !this.device(p)); }
  /** Call once per frame: turns pad buttons into menu actions. */
  poll() {
    const pads = this.pads(), now = performance.now();
    pads.forEach(g => {
      const x = g.axes[0] ?? 0, y = g.axes[1] ?? 0, b = (k: number) => !!g.buttons[k]?.pressed, s: Record<string, boolean> = { left: b(14) || x < -0.6, right: b(15) || x > 0.6, up: b(12) || y < -0.6, down: b(13) || y > 0.6, ok: b(0), back: b(1), pause: b(9) }, o = this.padPrev.get(g.index) ?? {}, p = this.padPlayer(g, pads);
      for (const k of Object.keys(s)) { const id = g.index + k; if (s[k] && !o[k]) { this.onAny(); this.by[p] = 'pad'; this.rep.set(id, now + 380); this.onMenu(k === 'pause' ? -1 : p, k as MenuAct); } else if (s[k] && k.length > 2 && ['left', 'right', 'up', 'down'].includes(k) && now > (this.rep.get(id) ?? 0)) { this.rep.set(id, now + 130); this.onMenu(p, k as MenuAct); } }
      this.padPrev.set(g.index, s);
    });
  }
  /** Flying start: casting in the last second before the start counts as gas from then on. A double tap on a phone cannot be held. */
  private launch(i: number, on: boolean) { const was = this.castWas[i]; this.castWas[i] = on; if (this.countdown === null) { this.castAt[i] = null; return false; } if (on && !was) this.castAt[i] = this.countdown; return (this.castAt[i] ?? -9) > -1.1; }
  /** The player who holds this phone, or -1 when it is one too many. */
  whose(slot: number) { return this.players === 1 ? 0 : slot < this.players ? slot : -1; }
  hasPhone(p: number) { return this.phones.slots.some((s, i) => s?.on && this.whose(i) === p); }
  read(): Input[] {
    const out = Array.from({ length: MAX_PLAYERS }, noInput), K = save.settings.keys, at = this.sets(), dn = (c: string) => this.held.has(c) || this.tapped.has(c);
    for (const p of [0, 1]) {
      const i = at[p], o = out[i], k = K[p], one = save.settings.auto[i];
      // Left and right together: the key pressed last wins, so changing direction is instant.
      let side = 0; for (const c of this.held) if (c === k.left || c === k.right) side = c === k.right ? 1 : -1; o.steer += side || (dn(k.right) ? 1 : 0) - (dn(k.left) ? 1 : 0);
      o.cast ||= dn(k.cast) || dn(k.down);
      // One hand is enough while the furniture gallops alone. There is no brake. Casting too early before the start is no false start.
      if (this.launch(p, dn(k.cast) || dn(k.down)) || (!one && dn(k.gas))) o.gas = true;
    }
    const pads = this.pads(); pads.forEach((g, i) => { const q = this.padPlayer(g, pads), o = out[q], b = (k: number) => !!g.buttons[k]?.pressed, x = g.axes[0] ?? 0, dz = 0.16; if (Math.abs(x) > dz) o.steer += Math.sign(x) * ((Math.abs(x) - dz) / (1 - dz)) ** 1.25; o.steer += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); const cast = [1, 2, 3, 4, 5].some(b); o.cast ||= cast; if (this.launch(8 + i, cast) || b(0) || (g.buttons[7]?.value ?? 0) > 0.2) o.gas = true; if (g.buttons.some(z => z.pressed) || Math.abs(x) > 0.5) this.by[q] = 'pad'; });
    // A phone always works like one hand on the keyboard.
    this.phones.slots.forEach((s, i) => { const p = this.whose(i); if (!s?.on || p < 0) return; const o = out[p], b = s.b | s.taps; o.steer += s.x; o.cast ||= !!(b & CAST); if (this.launch(2 + i, !!(b & CAST)) || (this.countdown === null && this.by[p] === 'phone')) o.gas = true; });
    out.forEach((o, i) => { o.steer = clamp(o.steer, -1, 1); if (save.settings.auto[i] && this.countdown === null) o.gas = true; });
    return out;
  }
  /** Forget quick taps once a simulation step has seen them. */
  consumed() { this.tapped.clear(); for (const s of this.phones.slots) if (s) s.taps = 0; }
  rumble(p: number, strong: number, ms: number) { this.phones.slots.forEach((_, i) => { if (this.whose(i) === p) this.phones.buzz(i, Math.round(ms * strong)); }); const pads = this.pads(); pads.forEach(g => { if (this.padPlayer(g, pads) === p) void (g as any).vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 })?.catch?.(() => {}); }); }
}
/** All keys of a key set that do this. The one next to the arrows comes first. */
export function keysFor(p: number, a: Act) { const k = save.settings.keys[p], one = save.settings.auto[p]; return a === 'cast' ? [k.down, k.cast] : a === 'gas' && one ? [] : [k[a]]; }
const NAMES: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Slash: '/', Period: '.', Comma: ',', Backspace: 'Backspace', ShiftRight: 'Right shift', ShiftLeft: 'Left shift', ControlRight: 'Right ctrl', ControlLeft: 'Left ctrl', AltLeft: 'Left alt', AltRight: 'Right alt', Minus: '-', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']' };
let layout: Map<string, string> | null = null;
// The build keeps these letters in the fonts, because keyboards name their keys with them: ÄÖÜẞÅÆØÉÈÇÀÙÑŁäöüßåæøéèçàùñł§°´¨²µ£¿¡
void (navigator as any).keyboard?.getLayoutMap?.().then((m: Map<string, string>) => (layout = m)).catch(() => {});
/** What is printed on this key on the player's own keyboard. */
export function keyName(c: string) { if (/^(Arrow|Space|Enter|Backspace|Shift|Control|Alt)/.test(c)) return NAMES[c] ?? c; const l = layout?.get(c); if (l) return l.toUpperCase(); return NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num '); }
