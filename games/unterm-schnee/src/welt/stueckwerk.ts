import * as T from 'three';
import { G } from './glsl.ts';
import { hebt, stufe } from '../regeln.ts';
import { LIEDER, SteinRaetsel, type Lied } from '../raetsel.ts';
import { zeichne } from '../zeichen.ts';
import { GOLD, V, misch, type Person, type Schein, type Welt } from './welt.ts';
/** What the puzzles look like on the TV: signs on the stones, the carol above the water. */
const KALT = new T.Color('#a9c8ff'), zeichenBild = (nr: number) => { const o = document.createElement('canvas'); o.width = o.height = 256; const c = o.getContext('2d')!; c.shadowColor = 'rgba(255,255,255,.8)'; c.shadowBlur = 22; c.strokeStyle = 'rgba(255,255,255,.3)'; zeichne(c, nr, 128, 128, 80, 0.15); c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.75)'; zeichne(c, nr, 128, 128, 80, 0.07); /* Frost breaks the lines into grains. */ c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.75})`; c.beginPath(); c.arc(Math.random() * 256, Math.random() * 256, 0.6 + Math.random() * 2.2, 0, 7); c.fill(); } const t = new T.CanvasTexture(o); t.colorSpace = T.SRGBColorSpace; return t; };

/** Signs that only show when a lantern is near. They always face the camera, like frost that catches the light. */
export class SteinZeichen {
  o = new T.Group(); private s: { o: T.Sprite; m: T.SpriteMaterial; a: number; falsch: number; an: number }[]; private steine: { x: number; z: number; y: number; da: { value: number } }[];
  constructor(steine: { x: number; z: number; y: number; da: { value: number } }[]) { this.steine = steine; this.s = steine.map((_, i) => { const m = new T.SpriteMaterial({ map: zeichenBild(i), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }), o = new T.Sprite(m); o.renderOrder = 7; o.scale.setScalar(1.75); o.visible = false; this.o.add(o); return { o, m, a: 0, falsch: 0, an: 0 }; }); }
  flacker(i: number) { this.s[i].falsch = 2.2; }
  schritt(dt: number, w: Welt, r: SteinRaetsel, offen: boolean, wach: Person[]) {
    const cam = w.cam.position, due = r.fertig ? -1 : r.folge[r.dran]; this.s.forEach((s, i) => {
      const q = this.steine[i], wacht = r.folge.indexOf(i) < r.dran, d = Math.min(99, ...wach.map((p) => Math.hypot(p.x - q.x, p.z - q.z))), nah = 1 - stufe(4.2, 8.8, d); s.falsch = Math.max(0, s.falsch - dt); s.an += ((wacht ? 1 : 0) - s.an) * Math.min(1, dt * 1.6);
      let a = wacht ? (offen ? 0.8 : 0.8 * nah) : offen ? nah * 0.75 : 0; if (offen && i === due) a = Math.max(a, r.wink * (0.55 + 0.35 * Math.sin(w.t * 3.2))); if (s.falsch > 0) a = s.falsch > 1.7 ? 2.4 : 0.05; s.a += (a - s.a) * Math.min(1, dt * (s.falsch > 1.7 ? 14 : 4)); s.o.visible = s.a > 0.01; if (!s.o.visible) return;
      const dx = cam.x - q.x, dz = cam.z - q.z, l = Math.hypot(dx, dz) || 1; s.o.position.set(q.x + (dx / l) * 1.15, q.y + 1.75 + hebt(q.x, q.z) * G.uZug.value, q.z + (dz / l) * 1.15); s.m.color.copy(KALT).lerp(GOLD, s.an).multiplyScalar(s.a * 1.7 * misch(0.35, 1, q.da.value)); s.m.rotation = Math.sin(w.t * 0.5 + i) * 0.03;
    });
  }
}

export const LIEDFARBEN = ['#ff7d4a', '#ffd45c', '#6be3b4', '#8fb2ff'];
/** Rings of light on the water below the bells, and the melody as lights in the sky: the higher the light, the higher the bell. */
export class LiedBild {
  o = new T.Group(); private r: { m: T.MeshBasicMaterial; o: T.Mesh; an: number; da: number }[]; private f = LIEDFARBEN.map((c) => new T.Color(c)); private sicht = 0; private hell: number[] = []; private orte: { x: number; z: number }[];
  constructor(orte: { x: number; z: number }[]) { this.orte = orte; const g = new T.RingGeometry(1.5, 1.68, 64); g.rotateX(-Math.PI / 2); this.r = orte.map((q) => { const m = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }), o = new T.Mesh(g, m); o.position.set(q.x, 0.06, q.z); o.renderOrder = 4; o.visible = false; this.o.add(o); return { m, o, an: 0, da: 0 }; }); }
  schlaegt(g: number, k: number) { this.r[g].an = Math.max(this.r[g].an, k); }
  /** One light of the melody flares while the bells sound it out. */
  zeigt(n: number) { this.hell[n] = 1; }
  schritt(dt: number, w: Welt, l: Lied, an: boolean, glocken: unknown[]) {
    this.sicht += ((an ? 1 : 0) - this.sicht) * Math.min(1, dt * 1.6); this.hell = this.hell.map((h) => Math.max(0, (h ?? 0) - dt * 1.3)); void glocken;
    this.r.forEach((r, i) => { r.an = Math.max(0, r.an - dt * 0.7); const da = [...w.leute.values()].filter((p) => p.da && Math.hypot(p.x - this.orte[i].x, p.z - this.orte[i].z) < 1.75).length; r.da += ((da ? 1 : 0) - r.da) * Math.min(1, dt * 5); r.o.visible = this.sicht > 0.01; if (!r.o.visible) return; const ruft = !l.fertig && l.noten[l.n] === i ? l.wink * (0.5 + 0.5 * Math.sin(w.t * 5)) : 0; r.m.color.copy(this.f[i]).multiplyScalar(this.sicht * (0.42 + 0.06 * Math.sin(w.t * 2 + i) + r.da * 0.9 + r.an * 1.2 + ruft * 1.1)); r.o.scale.setScalar(1 + r.an * 0.12 + ruft * 0.08); });
  }
  lichter(w: Welt, schein: Schein, l: Lied, nr: number) {
    if (this.sicht < 0.02) return; this.r.forEach((r, i) => { const q = this.orte[i], ruft = !l.fertig && l.noten[l.n] === i ? l.wink : 0; schein(V(q.x, 3.9, q.z), this.f[i], this.sicht * (0.30 + r.an * 0.9 + ruft * (0.4 + 0.3 * Math.sin(w.t * 5))), 3.2); });
    const { noten, laenge, toene } = LIEDER[nr], c = w.cam, vor = V(), re = V(), ho = V(); c.matrixWorld.extractBasis(re, ho, vor); const breit = laenge.reduce((a, b) => a + b, 0), D = 11, h = Math.tan((c.fov * Math.PI) / 360) * D, B = Math.min(h * c.aspect * 0.55, h * 1.15); let x = 0; const hoch = toene[toene.length - 1] - toene[0];
    noten.forEach((g, n) => { const u = (x / (breit - laenge[laenge.length - 1])) * 2 - 1; x += laenge[n]; const p = c.position.clone().addScaledVector(vor, -D).addScaledVector(re, u * B).addScaledVector(ho, h * (0.52 + 0.3 * ((toene[g] - toene[0]) / hoch))), fertig = n < l.n, dran = n === l.n; const k = Math.max(fertig ? 1.7 : dran ? 1 + 0.6 * Math.sin(w.t * 4) : 0.5, (this.hell[n] ?? 0) * 2.4); schein(p, this.f[g], this.sicht * k, fertig ? 1.7 : dran ? 1.5 : 1.05); });
  }
}
