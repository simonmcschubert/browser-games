import * as T from 'three';
import { G, GLSL } from './glsl.ts';
import { hebt, stufe } from '../regeln.ts';
import { kante, LIEDER, RAND, SteinRaetsel, type Fenster, type Lied } from '../raetsel.ts';
import { zeichne } from '../zeichen.ts';
import { GOLD, V, misch, type Person, type Schein, type Welt } from './welt.ts';
/** What the puzzles look like on the TV: signs on the stones, the carol above the water, the round window. */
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

/** A great round window in front of the heart. Its rings are turned from the phones until the picture is whole. */
export class FensterBild {
  o = new T.Group(); private ringe: { o: T.Mesh; u: Record<string, { value: any }>; blitz: number }[] = []; private rahmen: { value: number }[] = []; private da = { value: 0 }; private tex: T.Texture; static R = 5.1;
  constructor(tex: T.Texture) { this.tex = tex; this.o.visible = false; this.baueRahmen(); }
  private stueck(a: number, b: number, fest: boolean) {
    const R = FensterBild.R, g = new T.RingGeometry(Math.max(0.001, a * R), b * R, 128, 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (R / RAND), y = p.getY(i) / (R / RAND); uv.setXY(i, (552 + 220 * (1 + x)) / 3072, 1 - (240 + 220 * (1 - y)) / 1536); }
    const u = { ...G, m: { value: this.tex }, uA: this.da, uF: { value: new T.Color('#000') }, uK: { value: fest ? 0.55 : 0.3 }, uB: { value: 0 }, uR: { value: new T.Vector2(a * R, b * R) } }, o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: u, vertexShader: 'varying vec2 u, q; void main() { u = uv; q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 u, q; uniform sampler2D m; uniform vec3 uF; uniform vec2 uR; uniform float uA, uK, uB; ${GLSL}
      void main() { float r = length(q), d = min(uR.x > .02 ? r - uR.x : 9., uR.y - r); vec3 t = texture2D(m, u).rgb; t = t * (.35 + 1.5 * dot(t, vec3(.4))) * 1.9; float blei = smoothstep(.02, .055, d); vec3 c = t * (uK + uB * 1.6) * blei; c += uF * (exp(-quadrat((uR.y - r - .08) * 24.)) * (.8 + .4 * sin(uT * 3.)) + exp(-d * 5.) * .07) * blei; c += vec3(1., .62, .25) * uB * (exp(-d * 6.) * .9 + .12); gl_FragColor = vec4(c, uA * .96); }` })); o.renderOrder = 5; this.o.add(o); return { o, u, blitz: 0 };
  }
  private baueRahmen() { const r = this.stueck(1, 1 / RAND, true); this.rahmen.push(r.u.uK, r.u.uB); const m = new T.Mesh(new T.TorusGeometry(FensterBild.R / RAND + 0.06, 0.16, 10, 128), new T.ShaderMaterial({ transparent: true, uniforms: { uA: this.da }, vertexShader: 'varying vec3 n; void main() { n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 n; uniform float uA; void main() { vec3 q = normalize(n); gl_FragColor = vec4(vec3(.10, .055, .025) * (.25 + .9 * max(q.y, 0.)) + vec3(.9, .42, .14) * pow(max(1. - abs(q.z), 0.), 3.) * .35, uA); }' })); m.renderOrder = 5; this.o.add(m); }
  /** One ring has found its place. */
  fest(i: number) { if (this.ringe[i]) this.ringe[i].blitz = 1.6; }
  schritt(dt: number, w: Welt, f: Fenster | null, richtung: number, flug: number, farbe: (i: number) => T.Color | null) {
    if (!f) return; if (!this.ringe.length) f.ringe.forEach((_, i, l) => this.ringe.push(this.stueck(kante(i, l.length), kante(i + 1, l.length), false))); const weg = stufe(7, 12, flug), y = 8.9 + (1 - stufe(0, 1, this.da.value)) * -2.5; this.da.value = flug >= 0 ? 1 - weg : Math.min(1, this.da.value + dt * 0.45); this.o.visible = this.da.value > 0.003; if (!this.o.visible) return;
    this.o.position.set(Math.sin(richtung) * 8.4, y + Math.sin(w.t * 0.5) * 0.12, Math.cos(richtung) * 8.4); this.o.rotation.set(0, richtung, 0); this.o.scale.setScalar(1 + weg * 0.7); const glanz = flug >= 0 ? stufe(0, 5, flug) : 0;
    this.ringe.forEach((r, i) => { const q = f.ringe[i], c = q.fest ? null : farbe(i); r.o.rotation.z = -q.w + weg * (i % 2 ? 1 : -1) * 0.8; r.blitz = Math.max(0, r.blitz - dt * 1.1); (r.u.uF.value as T.Color).lerp(c ?? new T.Color('#000'), Math.min(1, dt * 4)); r.u.uK.value = misch(r.u.uK.value, q.fest ? 1.0 : c ? 0.62 : 0.34, Math.min(1, dt * 3)); r.u.uB.value = r.blitz * 0.6 + glanz * (0.8 + 0.4 * G.uSchlag.value); }); this.rahmen[0].value = 0.55 + glanz * 0.5; this.rahmen[1].value = glanz * 0.7;
  }
}
