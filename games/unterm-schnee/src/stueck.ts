import type { Bild, VomHandy } from './regeln.ts';
import glasBild from '../assets/handy-glas.webp';
import { kante, RAND, winkel } from './raetsel.ts';
import { zeichne } from './zeichen.ts';
/** The piece of a puzzle on the phone: a sign, bells to tap, or a ring to turn. Only plain 2D drawing, which every phone has. */
const PI = Math.PI, hell = '#fff6e2'; let glas: HTMLImageElement | null = null;
export class StueckBild {
  private c: CanvasRenderingContext2D | null; private o: HTMLCanvasElement; private b: Bild | null = null; private lauf = 0; private an = new Map<number, number>(); private w = 0; private griff: { id: number; a: number } | null = null; private alt = ''; private zuletzt = 0; private sende: (m: VomHandy) => void;
  constructor(o: HTMLCanvasElement, sende: (m: VomHandy) => void) { this.o = o; this.c = o.getContext('2d'); this.sende = sende; setInterval(() => this.meldeWinkel(), 90); }
  /** Which kind of piece is shown. */
  get art() { const b = this.b; return b?.b === 'glocke' || b?.b === 'ring' ? b.b : b?.b === 'laterne' && b.z ? 'zeichen' : null; }
  zeige(b: Bild) {
    const vor = this.b, war = this.art; this.b = b; const k = document.body.classList, art = this.art; k.toggle('stueck', !!art); k.toggle('ring', art === 'ring');
    if (b.b === 'ring') { if (!glas) { glas = new Image(); glas.src = glasBild; } if (vor?.b !== 'ring' || vor.i !== b.i || !this.griff) this.w = b.w; }
    // A piece is done: the phone answers with light.
    if ((war === 'ring' && (b.b !== 'ring' || vor?.b !== 'ring' || vor.i !== b.i)) || (war === 'zeichen' && vor?.b === 'laterne' && b.b === 'laterne' && b.z?.[1] !== vor.z?.[1])) { this.griff = null; k.remove('gut'); void document.body.offsetWidth; k.add('gut'); this.zitter([30, 50, 60]); }
    if (art && !this.lauf) { const f = (t: number) => { if (!this.art) { this.lauf = 0; return; } this.lauf = requestAnimationFrame(f); this.male(t / 1000); }; this.lauf = requestAnimationFrame(f); }
  }
  private zitter(m: number | number[]) { try { navigator.vibrate?.(m); } catch { /* not offered */ } }
  private mitte() { const w = innerWidth, h = innerHeight, r = Math.min(w * 0.46, h * 0.36); return { x: w / 2, y: h * 0.45, r }; }
  private plaetze(): { i: number; x: number; y: number; k: number }[] { const b = this.b; if (b?.b !== 'glocke') return []; const w = innerWidth, h = innerHeight, n = b.g.length, sp = n < 2 ? 1 : n < 3 && w > h ? 2 : n > 2 ? 2 : 1, z = Math.ceil(n / sp), k = Math.min(w / sp / 120, (h * 0.86) / z / 150, 2.4); return b.g.map((g, j) => { const reihe = Math.floor(j / sp), letzte = reihe === z - 1 && n % sp ? n % sp : sp; return { i: g.i, x: (w * ((j % sp) + 0.5)) / letzte, y: h * (0.07 + (0.86 * (reihe + 0.5)) / z), k: k * (0.62 + 0.38 * g.s) }; }); }
  /** A finger touches the phone. True: the finger turns the ring and is no stick. */
  unten(e: PointerEvent): boolean {
    const b = this.b; if (b?.b === 'glocke') { const g = this.plaetze().sort((p, q) => Math.hypot(p.x - e.clientX, p.y - e.clientY) - Math.hypot(q.x - e.clientX, q.y - e.clientY))[0]; if (g) { this.an.set(g.i, performance.now()); this.sende({ k: 'laeut', i: g.i }); this.zitter(25); } return false; }
    if (b?.b !== 'ring') return false; if (!this.griff) this.griff = { id: e.pointerId, a: this.richtung(e) }; return true;
  }
  private richtung(e: PointerEvent) { const m = this.mitte(); return Math.atan2(e.clientY - m.y, e.clientX - m.x); }
  bewegt(e: PointerEvent) { if (this.griff?.id !== e.pointerId) return; const m = this.mitte(), a = this.richtung(e); if (Math.hypot(e.clientX - m.x, e.clientY - m.y) > 24) this.w = winkel(this.w + winkel(a - this.griff.a)); this.griff.a = a; }
  /** The game pauses: the finger lets go of the ring. */
  pausiere() { this.griff = null; }
  oben(e: PointerEvent) { if (this.griff?.id !== e.pointerId) return; this.meldeWinkel(true); this.griff = null; }
  private meldeWinkel(ganz = false) { if (!this.griff || this.b?.b !== 'ring') return; const s = this.w.toFixed(2), n = Date.now(); if (!ganz && s === this.alt && n - this.zuletzt < 900) return; this.alt = s; this.zuletzt = n; this.sende({ k: 'dreh', i: this.b.i, w: +s }); }

  private schein(x: number, y: number, r: number, f: string, a: number) { const c = this.c!; c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, f); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = Math.max(0, Math.min(1, a)); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore(); }
  private male(t: number) {
    const c = this.c, b = this.b; if (!c || !b) return; const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; if (this.o.width !== Math.round(w * d) || this.o.height !== Math.round(h * d)) { this.o.width = Math.round(w * d); this.o.height = Math.round(h * d); } c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    if (b.b === 'laterne' && b.z) { const [z, nr] = b.z, m = this.mitte(), r = m.r * 0.62, p = 0.88 + 0.12 * Math.sin(t * 2); this.schein(m.x, m.y, m.r * 1.9, b.c, 0.42 * p); c.strokeStyle = b.c; c.globalAlpha = 0.5; zeichne(c, z, m.x, m.y, r, 0.2); c.globalAlpha = 1; c.strokeStyle = hell; zeichne(c, z, m.x, m.y, r, 0.1); for (let k = 0; k <= nr; k++) { const x = m.x + (k - nr / 2) * 32, y = m.y + m.r * 1.12; this.schein(x, y, 26, b.c, 0.7); c.fillStyle = hell; c.beginPath(); c.arc(x, y, 7, 0, 2 * PI); c.fill(); } }
    else if (b.b === 'glocke') { const jetzt = performance.now(), P = this.plaetze(); b.g.forEach((g, j) => { const p = P[j], s = Math.max(0, 1 - (jetzt - (this.an.get(g.i) ?? -9e9)) / 1600), ruf = g.ruft ? 0.35 + 0.3 * Math.sin(t * 5) : 0; this.schein(p.x, p.y, 120 * p.k, g.c, 0.16 + 0.6 * Math.max(s, ruf)); this.glocke(p.x, p.y, p.k, g.c, Math.max(s, ruf), s); if (s > 0) { c.save(); c.strokeStyle = g.c; c.globalAlpha = s * 0.6; c.lineWidth = 3; for (const q of [0, 26]) { c.beginPath(); c.arc(p.x, p.y, (52 + (1 - s) * 90 + q) * p.k, 0, 2 * PI); c.stroke(); } c.restore(); } }); }
    else if (b.b === 'ring') {
      const m = this.mitte(), a = kante(b.i + 1, b.n), k = m.r / a, i = kante(b.i, b.n) * k; this.schein(m.x, m.y, m.r * 1.6, b.c, 0.3); c.save(); c.beginPath(); c.arc(m.x, m.y, m.r, 0, 2 * PI); if (i) c.arc(m.x, m.y, i, 0, 2 * PI, true); c.clip(); c.fillStyle = '#10122c'; c.fillRect(0, 0, w, h); c.translate(m.x, m.y); c.rotate(this.w); const s = k / RAND; if (glas?.complete && glas.naturalWidth) c.drawImage(glas, -s, -s, 2 * s, 2 * s); c.restore();
      c.lineWidth = 5; c.strokeStyle = b.c; for (const r of i ? [m.r, i] : [m.r]) { c.beginPath(); c.arc(m.x, m.y, r, 0, 2 * PI); c.stroke(); } const g = this.griff ? 0 : 0.35 + 0.3 * Math.sin(t * 2.4); if (g) for (const q of [0, PI]) { c.save(); c.globalAlpha = g; c.strokeStyle = hell; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.arc(m.x, m.y, m.r + 13, q - 0.35, q + 0.35); c.stroke(); c.restore(); }
    }
  }
  private glocke(x: number, y: number, s: number, f: string, k: number, schw: number) {
    const c = this.c!, weg = () => { c.beginPath(); c.moveTo(-36, 34); c.bezierCurveTo(-24, 18, -26, -32, 0, -36); c.bezierCurveTo(26, -32, 24, 18, 36, 34); c.closePath(); }; c.save(); c.translate(x, y - 40 * s); c.rotate(Math.sin(performance.now() / 75) * schw * 0.3); c.translate(0, 40 * s); c.scale(s, s); const g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, '#6b3f1c'); g.addColorStop(0.4, '#f0b566'); g.addColorStop(1, '#5a3015'); c.fillStyle = g; weg(); c.fill(); c.beginPath(); c.arc(Math.sin(performance.now() / 75) * schw * 7, 41, 8, 0, 2 * PI); c.fill(); c.lineWidth = 4; c.strokeStyle = '#b98142'; c.beginPath(); c.arc(0, -41, 6, 0, 2 * PI); c.stroke(); c.lineWidth = 3; c.strokeStyle = f; c.beginPath(); c.moveTo(-31, 27); c.quadraticCurveTo(0, 33, 31, 27); c.stroke(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = k * 0.75; c.fillStyle = f; weg(); c.fill(); c.restore();
  }
}
