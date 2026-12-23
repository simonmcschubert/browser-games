import type { Bild, VomHandy } from './regeln.ts';
import { Kitzel } from './raetsel.ts';
import { zeichne } from './zeichen.ts';
/** The piece of a puzzle on the phone: a sign, bells to tap, skin to tickle, or a lever to pull. Only plain 2D drawing, which every phone has. */
const PI = Math.PI, hell = '#fff6e2';
export class StueckBild {
  private c: CanvasRenderingContext2D | null; private o: HTMLCanvasElement; private b: Bild | null = null; private lauf = 0; private an = new Map<number, number>(); private reib = { nr: 0, k: 0, neu: 0, x: 0, y: 0, t: 0, warm: 0 }; private spur: { x: number; y: number; t: number }[] = []; private sende: (m: VomHandy) => void;
  constructor(o: HTMLCanvasElement, sende: (m: VomHandy) => void) { this.o = o; this.c = o.getContext('2d'); this.sende = sende; setInterval(() => this.meldeReiben(), 100); }
  /** Which kind of piece is shown. */
  get art() { const b = this.b; return b?.b === 'glocke' || b?.b === 'haut' || b?.b === 'hebel' ? b.b : b?.b === 'laterne' && b.z ? 'zeichen' : null; }
  zeige(b: Bild) {
    const vor = this.b, war = this.art; this.b = b; const k = document.body.classList, art = this.art; k.toggle('stueck', !!art); k.toggle('haut', art === 'haut'); k.toggle('hebel', art === 'hebel'); if (b.b === 'hebel' && vor?.b !== 'hebel') { this.zug = { y: 0, an: false, y0: 0, fest: 0 }; this.zitter([40, 40, 40]); }
    if (b.b === 'haut' && b.i !== this.reib.nr) { if (this.reib.nr && b.i) this.zitter(20); this.reib = { ...this.reib, nr: b.i, k: 0, neu: 0 }; if (b.i) this.zitter([25, 60, 25]); }
    // A piece is done: the phone answers with light.
    if ((war === 'haut' && b.b !== 'haut') || (war === 'zeichen' && vor?.b === 'laterne' && b.b === 'laterne' && b.z?.[1] !== vor.z?.[1])) { k.remove('gut'); void document.body.offsetWidth; k.add('gut'); this.zitter([30, 50, 60]); }
    if (art && !this.lauf) { const f = (t: number) => { if (!this.art) { this.lauf = 0; return; } this.lauf = requestAnimationFrame(f); this.male(t / 1000); }; this.lauf = requestAnimationFrame(f); }
  }
  private zitter(m: number | number[]) { try { navigator.vibrate?.(m); } catch { /* not offered */ } }
  private mitte() { const w = innerWidth, h = innerHeight, r = Math.min(w * 0.46, h * 0.36); return { x: w / 2, y: h * 0.45, r }; }
  private plaetze(): { i: number; x: number; y: number; k: number }[] { const b = this.b; if (b?.b !== 'glocke') return []; const w = innerWidth, h = innerHeight, n = b.g.length, sp = n < 2 ? 1 : n < 3 && w > h ? 2 : n > 2 ? 2 : 1, z = Math.ceil(n / sp), k = Math.min(w / sp / 120, (h * 0.86) / z / 150, 2.4); return b.g.map((g, j) => { const reihe = Math.floor(j / sp), letzte = reihe === z - 1 && n % sp ? n % sp : sp; return { i: g.i, x: (w * ((j % sp) + 0.5)) / letzte, y: h * (0.07 + (0.86 * (reihe + 0.5)) / z), k: k * (0.62 + 0.38 * g.s) }; }); }
  /** A finger touches the phone. True: the finger tickles and is no stick. */
  unten(e: PointerEvent): boolean {
    const b = this.b; if (b?.b === 'glocke') { const g = this.plaetze().sort((p, q) => Math.hypot(p.x - e.clientX, p.y - e.clientY) - Math.hypot(q.x - e.clientX, q.y - e.clientY))[0]; if (g) { this.an.set(g.i, performance.now()); this.sende({ k: 'laeut', i: g.i }); this.zitter(25); } return false; }
    if (b?.b === 'hebel') { this.zug.an = true; this.zug.y0 = e.clientY - this.zug.y * this.schlitz().l; return true; }
    if (b?.b !== 'haut') return false; this.reib.x = e.clientX; this.reib.y = e.clientY; this.reib.t = performance.now(); return true;
  }
  /** Where the itch sits on this screen, and how large it is. */
  private juckt() { const b = this.b; return b?.b === 'haut' && b.i ? { x: innerWidth * b.x, y: innerHeight * b.y, r: Math.min(innerWidth, innerHeight) * 0.24 } : null; }
  private zug = { y: 0, an: false, y0: 0, fest: 0 };
  /** The slot in the painted panel, which covers the whole screen. */
  private schlitz() { const w = innerWidth, h = innerHeight, k = Math.max(w / 1000, h / 1800); return { x: w / 2, y: h / 2 - 0.27 * 1800 * k, l: 0.54 * 1800 * k, b: 140 * k }; }
  /** The lever follows the finger. Near the bottom it snaps in, and whatever it does happens on the TV. */
  private ziehe(e: PointerEvent) { const z = this.zug, s = this.schlitz(); if (!z.an || z.fest > performance.now()) return; z.y = Math.max(0, Math.min(1, (e.clientY - z.y0) / Math.min(s.l, innerHeight * 0.5))); if (z.y > 0.72) { z.y = 1; z.an = false; z.fest = performance.now() + 650; this.zitter([60, 30, 110]); this.sende({ k: 'hebel' }); } else if (Math.random() < 0.3) this.zitter(6); }
  /** Only a finger that moves tickles. Any finger counts, also one that was a stick a moment ago. */
  bewegt(e: PointerEvent) {
    if (this.b?.b === 'hebel') { if (!document.body.classList.contains('pause') && (e.pointerType !== 'mouse' || e.buttons)) { if (!this.zug.an && this.zug.fest < performance.now() && this.zug.y < 0.1) this.unten(e); this.ziehe(e); } return; } if (this.b?.b !== 'haut' || document.body.classList.contains('pause') || (e.pointerType === 'mouse' && !e.buttons)) return; const q = this.reib, n = performance.now(), weg = Math.hypot(e.clientX - q.x, e.clientY - q.y), dt = Math.min(0.09, (n - q.t) / 1000); if (weg < 3) return; q.x = e.clientX; q.y = e.clientY; q.t = n; this.spur.push({ x: q.x, y: q.y, t: n }); if (this.spur.length > 24) this.spur.shift();
    const j = this.juckt(); if (j && Math.hypot(q.x - j.x, q.y - j.y) < j.r * 1.15) { q.neu += dt; q.k = Math.min(1, q.k + dt / Kitzel.REIB); q.warm = 1; if (Math.random() < 0.2) this.zitter(8); }
  }
  pausiere() { this.reib.neu = 0; }
  oben(_e: PointerEvent) { this.zug.an = false; this.meldeReiben(); }
  private meldeReiben() { const q = this.reib; if (q.neu <= 0 || this.b?.b !== 'haut' || !this.b.i) return; this.sende({ k: 'kitzel', i: q.nr, w: +Math.min(0.35, q.neu).toFixed(3) }); q.neu = 0; }

  private schein(x: number, y: number, r: number, f: string, a: number) { const c = this.c!; c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, f); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = Math.max(0, Math.min(1, a)); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore(); }
  private male(t: number) {
    const c = this.c, b = this.b; if (!c || !b) return; const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; if (this.o.width !== Math.round(w * d) || this.o.height !== Math.round(h * d)) { this.o.width = Math.round(w * d); this.o.height = Math.round(h * d); } c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    if (b.b === 'laterne' && b.z) { const [z, nr] = b.z, m = this.mitte(), r = m.r * 0.62, p = 0.88 + 0.12 * Math.sin(t * 2); this.schein(m.x, m.y, m.r * 1.9, b.c, 0.42 * p); c.strokeStyle = b.c; c.globalAlpha = 0.5; zeichne(c, z, m.x, m.y, r, 0.2); c.globalAlpha = 1; c.strokeStyle = hell; zeichne(c, z, m.x, m.y, r, 0.1); for (let k = 0; k <= nr; k++) { const x = m.x + (k - nr / 2) * 32, y = m.y + m.r * 1.12; this.schein(x, y, 26, b.c, 0.7); c.fillStyle = hell; c.beginPath(); c.arc(x, y, 7, 0, 2 * PI); c.fill(); } }
    else if (b.b === 'glocke') { const jetzt = performance.now(), P = this.plaetze(); b.g.forEach((g, j) => { const p = P[j], s = Math.max(0, 1 - (jetzt - (this.an.get(g.i) ?? -9e9)) / 1600), ruf = g.ruft ? 0.35 + 0.3 * Math.sin(t * 5) : 0; this.schein(p.x, p.y, 120 * p.k, g.c, 0.16 + 0.6 * Math.max(s, ruf)); this.glocke(p.x, p.y, p.k, g.c, Math.max(s, ruf), s); if (s > 0) { c.save(); c.strokeStyle = g.c; c.globalAlpha = s * 0.6; c.lineWidth = 3; for (const q of [0, 26]) { c.beginPath(); c.arc(p.x, p.y, (52 + (1 - s) * 90 + q) * p.k, 0, 2 * PI); c.stroke(); } c.restore(); } }); }
    else if (b.b === 'hebel') {
      const z = this.zug, s = this.schlitz(), jetzt = performance.now(); if (!z.an && z.fest < jetzt) z.y *= 0.86; const y = s.y + s.b * 0.5 + z.y * (s.l - s.b), rot = b.r, f = rot ? '#ff2a1c' : b.c, p = 0.5 + 0.5 * Math.sin(t * (rot ? 9 : 4)), gr = s.b * (rot ? 0.98 : 0.86); this.schein(s.x, y, gr * 3.4, f, 0.35 + 0.35 * p + (z.fest > jetzt ? 0.5 : 0));
      // Rod, shadow and ball. Small arrows of light run down the slot as long as nobody pulls.
      for (let i = 0; i < 4; i++) { const q = (t * 0.55 + i / 4) % 1, a = Math.sin(q * PI) * (z.an || z.y > 0.1 ? 0 : 0.8); c.globalAlpha = a; c.strokeStyle = f; c.lineWidth = s.b * 0.1; c.lineCap = c.lineJoin = 'round'; const yy = y + gr * 0.9 + q * (s.l * 0.62); c.beginPath(); c.moveTo(s.x - s.b * 0.22, yy - s.b * 0.14); c.lineTo(s.x, yy + s.b * 0.08); c.lineTo(s.x + s.b * 0.22, yy - s.b * 0.14); c.stroke(); } c.globalAlpha = 1;
      const m = c.createLinearGradient(s.x - s.b * 0.16, 0, s.x + s.b * 0.16, 0); m.addColorStop(0, '#4a3516'); m.addColorStop(0.4, '#f3d58c'); m.addColorStop(1, '#5a3f18'); c.fillStyle = m; c.fillRect(s.x - s.b * 0.15, s.y + s.b * 0.4, s.b * 0.3, Math.max(0, y - s.y - s.b * 0.4)); c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(s.x + gr * 0.12, y + gr * 0.2, gr * 0.98, gr * 0.95, 0, 0, 2 * PI); c.fill();
      const k = c.createRadialGradient(s.x - gr * 0.35, y - gr * 0.4, gr * 0.05, s.x, y, gr); k.addColorStop(0, '#fff'); k.addColorStop(0.16, f); k.addColorStop(0.75, f); k.addColorStop(1, '#120404'); c.fillStyle = k; c.beginPath(); c.arc(s.x, y, gr * 0.92, 0, 2 * PI); c.fill(); const d2 = c.createRadialGradient(s.x, y, gr * 0.45, s.x, y, gr * 0.95); d2.addColorStop(0, 'rgba(0,0,0,0)'); d2.addColorStop(1, 'rgba(0,0,0,.55)'); c.fillStyle = d2; c.beginPath(); c.arc(s.x, y, gr * 0.93, 0, 2 * PI); c.fill();
      const K = Math.max(w / 1000, h / 1800); for (let i = 0; i < 12; i++) { const an = i < b.i || rot, x = w / 2 + (i % 2 ? 1 : -1) * 347 * K, yy = h / 2 + (-546 + Math.floor(i / 2) * 215) * K; if (an) this.schein(x, yy, 120 * K, Math.floor(i / 2) % 2 ? '#ff3a4a' : '#ffb23a', 0.55 + 0.45 * Math.sin(t * 7 + i * 1.7)); }
    }
    else if (b.b === 'haut') {
      const j = this.juckt(), q = this.reib, n = performance.now(); q.warm *= 0.95;
      if (j) {
        // The itch: a blushing, trembling patch whose little hairs stand on end.
        const p = 0.5 + 0.5 * Math.sin(t * (5 + q.k * 9)), z = q.warm * 5, x = j.x + Math.sin(t * 47) * z, y = j.y + Math.cos(t * 53) * z, r = j.r * (1 + 0.06 * p + q.k * 0.25); c.save(); const g = c.createRadialGradient(x, y, 0, x, y, r * 1.35); g.addColorStop(0, `rgba(255,40,60,${0.6 + 0.3 * q.k})`); g.addColorStop(0.55, `rgba(255,60,80,${0.34 + 0.2 * p})`); g.addColorStop(1, 'rgba(255,60,80,0)'); c.fillStyle = g; c.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
        c.lineCap = 'round'; for (let i = 0; i < 46; i++) { const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 46) * r * 0.95, hx = x + Math.cos(a) * d, hy = y + Math.sin(a) * d, l = r * (0.13 + 0.05 * Math.sin(i * 7)), w2 = Math.sin(t * (9 + q.k * 22) + i) * (0.25 + q.k * 0.5 + q.warm * 0.5); c.strokeStyle = 'rgba(60,10,10,.35)'; c.lineWidth = 5; c.beginPath(); c.moveTo(hx + 2, hy + 3); c.quadraticCurveTo(hx + w2 * l * 0.4 + 2, hy - l * 0.6 + 3, hx + w2 * l + 2, hy - l + 3); c.stroke(); c.strokeStyle = '#fff4e4'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(hx, hy); c.quadraticCurveTo(hx + w2 * l * 0.4, hy - l * 0.6, hx + w2 * l, hy - l); c.stroke(); }
        for (let i = 0; i < 3; i++) { const f = (t * 0.55 + i / 3) % 1; c.globalAlpha = (1 - f) * 0.75; c.strokeStyle = b.c; c.lineWidth = 5; c.beginPath(); c.arc(x, y, r * (0.75 + f * 0.75), 0, 2 * PI); c.stroke(); } c.restore(); this.schein(x, y, r * 1.6, b.c, 0.18 + q.warm * 0.5);
      }
      this.spur = this.spur.filter((s) => n - s.t < 500); for (const s of this.spur) this.schein(s.x, s.y, 44, b.c, 0.5 * (1 - (n - s.t) / 500));
    }
  }
  private glocke(x: number, y: number, s: number, f: string, k: number, schw: number) {
    const c = this.c!, weg = () => { c.beginPath(); c.moveTo(-36, 34); c.bezierCurveTo(-24, 18, -26, -32, 0, -36); c.bezierCurveTo(26, -32, 24, 18, 36, 34); c.closePath(); }; c.save(); c.translate(x, y - 40 * s); c.rotate(Math.sin(performance.now() / 75) * schw * 0.3); c.translate(0, 40 * s); c.scale(s, s); const g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, '#6b3f1c'); g.addColorStop(0.4, '#f0b566'); g.addColorStop(1, '#5a3015'); c.fillStyle = g; weg(); c.fill(); c.beginPath(); c.arc(Math.sin(performance.now() / 75) * schw * 7, 41, 8, 0, 2 * PI); c.fill(); c.lineWidth = 4; c.strokeStyle = '#b98142'; c.beginPath(); c.arc(0, -41, 6, 0, 2 * PI); c.stroke(); c.lineWidth = 3; c.strokeStyle = f; c.beginPath(); c.moveTo(-31, 27); c.quadraticCurveTo(0, 33, 31, 27); c.stroke(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = k * 0.75; c.fillStyle = f; weg(); c.fill(); c.restore();
  }
}
