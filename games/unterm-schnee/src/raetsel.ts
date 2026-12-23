/** The rules of the four puzzles. Pure logic without pictures, used by the TV and the tests. Every puzzle is solved with 1 to 8 people and also when nobody touches a phone: it helps first and then goes on by itself. */
/** `still`: seconds since this person last walked. */
export interface Wer { id: string; x: number; z: number; still?: number }
export type Zufall = () => number;
export const gemischt = (n: number, z: Zufall = Math.random) => { const l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const k = Math.floor(z() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } return l; };

/** Hands out pieces. Who is awake keeps theirs, pieces of sleepers move on, and a latecomer takes one from somebody who still has several. */
export class Verteiler {
  hat = new Map<string, number[]>();
  verteile(ids: string[], offen: number[]) {
    for (const [id, l] of this.hat) if (ids.includes(id)) this.hat.set(id, l.filter((q) => offen.includes(q))); else this.hat.delete(id);
    for (const id of ids) if (!this.hat.has(id)) this.hat.set(id, []);
    if (!ids.length) return; const wenig = () => ids.reduce((a, b) => (this.hat.get(b)!.length < this.hat.get(a)!.length ? b : a)), viel = () => ids.reduce((a, b) => (this.hat.get(b)!.length > this.hat.get(a)!.length ? b : a));
    for (const q of offen) if (!ids.some((id) => this.hat.get(id)!.includes(q))) this.hat.get(wenig())!.push(q);
    for (;;) { const a = this.hat.get(viel())!, b = this.hat.get(wenig())!; if (b.length || a.length < 2) break; b.push(a.pop()!); }
    for (const l of this.hat.values()) l.sort((a, b) => a - b);
  }
  /** The piece somebody holds right now. */
  jetzt(id: string): number | undefined { return this.hat.get(id)?.[0]; }
  wer(q: number): string | undefined { for (const [id, l] of this.hat) if (l.includes(q)) return id; return undefined; }
}

/** Place 1: every phone knows the sign of a stone and when its turn is. `folge[k]` is the stone that wakes as number k. */
export class SteinRaetsel {
  folge: number[]; dran = 0; ruhe = 0; teil = new Verteiler(); private orte: { x: number; z: number }[]; private steht: number[]; private pause: number[]; private ruht = new Set<string>();
  static NAH = 3.1; static STILL = 20; static WINK = 30; static JEDER = 60; static SELBST = 100;
  constructor(orte: { x: number; z: number }[], z: Zufall = Math.random) { this.orte = orte; this.folge = gemischt(orte.length, z); this.steht = orte.map(() => 0); this.pause = orte.map(() => 0); }
  get fertig() { return this.dran >= this.folge.length; }
  /** Number k of the sign a phone shows. */
  zeichen(id: string): { stein: number; nr: number } | null { const k = this.teil.jetzt(id); return k === undefined || this.fertig ? null : { stein: this.folge[k], nr: k }; }
  /** How strongly the next stone calls, 0 to 1. */
  get wink() { return this.fertig ? 0 : Math.min(1, Math.max(0, (this.ruhe - SteinRaetsel.WINK) / 8)); }
  schritt(dt: number, wach: Wer[], hier: boolean): { wacht?: number; falsch?: number } {
    if (this.fertig) return {};
    // It is the turn of somebody who has put the phone down: all their signs move on until they walk again.
    const wer = wach.find((p) => p.id === this.teil.wer(this.dran)); if (wer && this.ruhe > SteinRaetsel.STILL && (wer.still ?? 0) > SteinRaetsel.STILL) this.ruht.add(wer.id); for (const p of wach) if (!p.still) this.ruht.delete(p.id); const spielt = wach.filter((p) => !this.ruht.has(p.id));
    this.teil.verteile((spielt.length ? spielt : wach).map((p) => p.id), this.folge.map((_, k) => k).filter((k) => k >= this.dran)); if (hier) this.ruhe += dt; let falsch: number | undefined;
    for (let i = 0; i < this.orte.length; i++) {
      const k = this.folge.indexOf(i); if (k < this.dran) continue; this.pause[i] = Math.max(0, this.pause[i] - dt);
      const nah = wach.filter((p) => Math.hypot(p.x - this.orte[i].x, p.z - this.orte[i].z) < SteinRaetsel.NAH), sein = nah.some((p) => this.teil.hat.get(p.id)?.includes(k)); this.steht[i] = sein || (k === this.dran && this.ruhe > SteinRaetsel.JEDER && nah.length) ? this.steht[i] + dt : 0;
      if (k === this.dran && (this.steht[i] > 0.3 || this.ruhe > SteinRaetsel.SELBST)) { this.dran++; this.ruhe = 0; return { wacht: i }; }
      // Whoever only walks past on the way to another stone wakes nothing.
      if (k > this.dran && this.steht[i] > 1.3 && !this.pause[i]) { this.pause[i] = 7; falsch = i; }
    } return falsch === undefined ? {} : { falsch };
  }
}

/** Place 3: everybody rings at the same moment, three times. Hurried taps are muffled, so that only listening helps. */
export class Gleichklang {
  zeit = 0; mal = 0; gesamt = 0; private zuletzt = new Map<string, number>(); private gilt = new Map<string, number>(); private sperre = 0;
  static NOETIG = 3;
  get fertig() { return this.mal >= Gleichklang.NOETIG; }
  /** Seconds that may lie between the first and the last bell. */
  get fenster() { return this.zeit < 20 ? 0.7 : this.zeit < 40 ? 1 : 1.5; }
  /** Glow that shows the common beat, once the group has tried for a while: 1 is the moment to ring. */
  get takt() { return this.zeit < 12 || this.fertig ? 0 : Math.max(0, Math.cos(((this.gesamt % 3) / 3) * 2 * Math.PI)) ** 6; }
  laeute(id: string): 'klingt' | 'dumpf' { const vor = this.zuletzt.get(id) ?? -9; this.zuletzt.set(id, this.gesamt); if (this.gesamt - vor < (this.zeit < 40 ? 0.9 : 0.45)) { this.gilt.delete(id); return 'dumpf'; } this.gilt.set(id, this.gesamt); return 'klingt'; }
  /** Who has to ring: everybody who has touched the bell lately, in the first seconds everybody. */
  private noetig(ids: string[]) { const l = ids.filter((id) => this.gesamt - (this.zuletzt.get(id) ?? -99) < 15); if (this.zeit < 15) return ids.length; return Math.max(1, this.zeit < 40 ? l.length : Math.ceil(l.length * 0.5)); }
  schritt(dt: number, ids: string[]): boolean {
    if (this.fertig) return false; this.gesamt += dt; this.zeit += dt; this.sperre = Math.max(0, this.sperre - dt); if (!ids.length) return false;
    const da = ids.filter((id) => this.gesamt - (this.gilt.get(id) ?? -99) < this.fenster).length; if ((this.sperre || da < this.noetig(ids)) && this.zeit < 70) return false;
    this.mal++; this.zeit = this.zeit >= 70 ? 60 : Math.min(this.zeit, 12); this.sperre = 1.2; this.gilt.clear(); return true;
  }
}

/** Place 4: one line of a carol on a few bells. Whoever stands below a bell is that bell. Wrong notes simply sound. */
export class Lied {
  noten: number[]; orte: { x: number; z: number }[]; n = 0; ruhe = 0; gesamt = 0; leer: number[]; hat = new Map<string, number[]>(); private allein = false;
  static NAH = 1.75; static WINK = 6; static SELBST = 14;
  constructor(noten: number[], orte: { x: number; z: number }[]) { this.noten = noten; this.orte = orte; this.leer = orte.map(() => 0); }
  get fertig() { return this.n >= this.noten.length; }
  get wink() { return this.fertig ? 0 : Math.min(1, Math.max(0, (this.ruhe - Lied.WINK) / 2)); }
  /** Bells nobody can reach come along on the phones of those who already stand. */
  private verteile(dt: number, wach: Wer[]) {
    const steht = wach.map((p) => ({ p, g: this.orte.findIndex((o) => Math.hypot(p.x - o.x, p.z - o.z) < Lied.NAH) })), da = steht.filter((s) => s.g >= 0); this.hat.clear(); for (const s of da) this.hat.set(s.p.id, [s.g]);
    const frei = this.orte.map((_, i) => i).filter((i) => !da.some((s) => s.g === i)); this.orte.forEach((_, i) => (this.leer[i] = da.length && frei.includes(i) ? this.leer[i] + dt : 0)); if (!da.length) return;
    let zuviel = frei.length - (wach.length - da.length); const ids = da.map((s) => s.p.id); let k = 0; for (const i of [...frei].sort((a, b) => this.leer[b] - this.leer[a] || a - b)) if (zuviel-- > 0 || this.leer[i] > 18) this.hat.get(ids[k++ % ids.length])!.push(i); for (const l of this.hat.values()) l.sort((a, b) => a - b);
  }
  laeute(id: string, g: number): 'gut' | 'neben' | null { if (!this.hat.get(id)?.includes(g)) return null; this.allein = false; if (this.fertig || this.noten[this.n] !== g) return 'neben'; this.weiter(); return 'gut'; }
  private weiter() { this.n++; this.ruhe = 0; }
  /** Returns the bell that rings by itself, if one does. */
  schritt(dt: number, wach: Wer[]): number | null { this.gesamt += dt; this.verteile(dt, wach); if (this.fertig) return null; this.ruhe += dt; if (this.ruhe < (this.allein ? 4 : this.hat.size ? Lied.SELBST : 40)) return null; const g = this.noten[this.n]; this.allein = true; this.weiter(); return g; }
}

/** The first line of "Silent Night" on three and on four bells. Tones are half steps away from G; long and short notes in beats. */
export const LIEDER = [{ noten: [1, 2, 1, 0, 1, 2, 1, 0], laenge: [3, 1, 2, 6, 3, 1, 2, 6], toene: [-3, 0, 2] }, { noten: [3, 3, 1, 2, 2, 0], laenge: [4, 2, 6, 4, 2, 6], toene: [0, 4, 5, 7] }];
export const liedTon = (lied: number, glocke: number) => 2 ** (LIEDER[lied].toene[glocke] / 12);

/** Place 5: tickling. An itch sits on one phone after the other. Whoever has it rubs it, then it hops to somebody else. Half of the phones itch at the same time. */
export interface Juck { nr: number; wer: string; x: number; y: number; k: number; ruhe: number }
export class Kitzel {
  lust = 0; zeit = 0; juckt: Juck[] = []; private n = 0; private hatte = new Map<string, number>(); private faul = new Map<string, number>(); private z: Zufall;
  /** Seconds of rubbing that calm one itch, seconds after which it moves on by itself, and when the skin begins to tickle by itself. */
  static REIB = 1.1; static WARTE = 6; static SELBST = 35;
  constructor(z: Zufall = Math.random) { this.z = z; }
  get fertig() { return this.lust >= 1; }
  /** The itch on somebody's phone. */
  bei(id: string) { return this.juckt.find((j) => j.wer === id) ?? null; }
  /** Somebody rubs. True when this itch has had enough and hops away. */
  reibt(id: string, nr: number, s: number): boolean {
    const j = this.bei(id); this.faul.delete(id); if (!j || j.nr !== nr || this.fertig || !(s > 0)) return false; j.ruhe = 0; j.k += Math.min(0.35, s) / Kitzel.REIB; if (j.k < 1) return false;
    this.lust = Math.min(1, this.lust + this.anteil); this.juckt = this.juckt.filter((q) => q !== j); return true;
  }
  private anteil = 0.1;
  schritt(dt: number, ids: string[]) {
    if (this.fertig) return; this.zeit += dt; this.anteil = 1 / (6 + 3 * Math.max(1, ids.length)); if (this.zeit > Kitzel.SELBST || !ids.length) this.lust = Math.min(1, this.lust + dt * 0.03);
    for (const j of this.juckt) j.ruhe += dt; for (const j of this.juckt) if (j.ruhe > Kitzel.WARTE) this.faul.set(j.wer, (this.faul.get(j.wer) ?? 0) + 1); this.juckt = this.juckt.filter((j) => j.ruhe <= Kitzel.WARTE && ids.includes(j.wer));
    // Whoever has let two itches pass is only asked when nobody else is there.
    const wach = ids.filter((id) => (this.faul.get(id) ?? 0) < 2), wer = wach.length ? wach : ids, soll = Math.ceil(wer.length / 2);
    while (this.juckt.length < soll) { const frei = wer.filter((id) => !this.bei(id)); if (!frei.length) break; const id = frei.reduce((a, b) => ((this.hatte.get(b) ?? -1) < (this.hatte.get(a) ?? -1) ? b : a)); this.hatte.set(id, ++this.n); this.juckt.push({ nr: this.n, wer: id, x: 0.2 + this.z() * 0.6, y: 0.22 + this.z() * 0.52, k: 0, ruhe: 0 }); }
  }
}
