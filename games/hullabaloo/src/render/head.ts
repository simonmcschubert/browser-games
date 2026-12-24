import { HALL, HALLS, HEAD, ROOMS, type Station } from '../sim/data.ts';
import { CREAM, cut, eye, fill, hatch, INK, line, oval, poly, print, shade, TAU, type G } from './paper.ts';

export const SKIN = '#e9a184', SEATS = ['#f4bf3f', '#36b3a8', '#f0705c', '#a98bea'], ZED = '#cfe3ff';
export const NAMES = ['Thimble', 'Button', 'Teabag', 'Plug'];
/** The colour of each station, on the big screen and on the phones. */
export const HUE: Record<Station, string> = { ears: '#f4bf3f', mouth: '#f0705c', lids: '#5cc4e8', nose: '#8fd07a' };

/** The outline of the sleeper, looking right. The nose and the lips are extra parts, because they move. */
const profile = (g: G) => {
  g.moveTo(-60, -262); g.bezierCurveTo(90, -290, 226, -210, 250, -110); g.bezierCurveTo(256, -84, 262, -66, 270, -40); g.bezierCurveTo(300, 0, 300, 24, 276, 44); g.bezierCurveTo(290, 70, 280, 92, 262, 104); g.bezierCurveTo(272, 128, 262, 140, 244, 148);
  g.bezierCurveTo(250, 200, 200, 252, 120, 262); g.bezierCurveTo(70, 268, 34, 276, 20, 330); g.lineTo(-20, 316); g.lineTo(-52, 338); g.lineTo(-92, 312); g.lineTo(-130, 334); g.bezierCurveTo(-140, 270, -190, 236, -226, 180); g.bezierCurveTo(-300, 70, -296, -90, -220, -176); g.bezierCurveTo(-180, -226, -120, -254, -60, -262); g.closePath();
};
const box: [number, number, number, number] = [-300, -290, 620, 640];
function face(g: G) {
  fill(g, SKIN, profile); const glow = g.createRadialGradient(150, 60, 10, 150, 60, 110); glow.addColorStop(0, 'rgba(226,74,84,.55)'); glow.addColorStop(1, 'rgba(226,74,84,0)'); fill(g, glow, oval(150, 60, 110));
  hatch(g, profile, box, { turn: 2.3, gap: 8, color: 'rgba(122,45,62,.5)', from: 0.52, width: 3, bend: 60 }); hatch(g, profile, box, { turn: 1.2, gap: 9, color: 'rgba(122,45,62,.35)', from: 0.66, width: 2.4, bend: -50 });
}
/** The shut face, as it looks from outside. `awake`: with its eye open. */
export const shut = (awake: boolean) => cut(640, 690, g => {
  g.translate(-6, -26); face(g); const ink = '#5b2136';
  if (awake) { eye(g, 176, -62, 40, '#2f8f8b', 0.5, 0.1); line(g, ink, 7, g => g.arc(176, -62, 46, Math.PI * 1.08, Math.PI * 1.92)); } else { line(g, ink, 8, g => g.arc(176, -84, 50, 0.15 * Math.PI, 0.88 * Math.PI)); for (let i = 0; i < 9; i++) { const a = (0.17 + i * 0.085) * Math.PI; line(g, ink, 5, g => { g.moveTo(176 + Math.cos(a) * 50, -84 + Math.sin(a) * 50); g.quadraticCurveTo(176 + Math.cos(a) * 66, -84 + Math.sin(a) * 70, 176 + Math.cos(a - 0.12) * 80, -84 + Math.sin(a - 0.12) * 82); }); } line(g, 'rgba(91,33,54,.45)', 4, g => g.arc(176, -92, 58, 1.2 * Math.PI, 1.85 * Math.PI)); }
  line(g, ink, 13, g => { g.moveTo(118, -148); g.quadraticCurveTo(170, -186, 232, -148); }); for (let i = 0; i < 12; i++) line(g, ink, 3, g => { const x = 120 + i * 9.5; g.moveTo(x, -152 - Math.sin((i / 11) * Math.PI) * 18); g.lineTo(x + 10, -170 - Math.sin((i / 11) * Math.PI) * 18); });
  line(g, ink, 6, g => { g.moveTo(258, 104); g.quadraticCurveTo(214, 112, 190, 88 - (awake ? 14 : 0)); }); line(g, 'rgba(91,33,54,.5)', 3, g => { g.moveTo(244, 42); g.quadraticCurveTo(228, 34, 236, 14); });
  // A dotted line, as if somebody was going to cut here.
  g.setLineDash([2, 15]); line(g, 'rgba(91,33,54,.7)', 5, oval(0, 0, 226, 206)); g.setLineDash([]);
}, { edge: 7 });

const halls = (g: G, by: number) => { for (const [a, b] of HALLS) { const p = ROOMS[a], q = ROOMS[b]; g.lineWidth = (HALL + by) * 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); } for (const r of ROOMS) { g.beginPath(); g.arc(r.x, r.y, r.r + by, 0, TAU); g.fill(); } };
/** The open head: folds, corridors and rooms. */
export const open = () => cut(640, 690, g => {
  g.translate(-6, -26); face(g); const hole = oval(0, 0, HEAD.rx - 12, HEAD.ry - 12);
  fill(g, CREAM, oval(0, 0, HEAD.rx - 5, HEAD.ry - 5)); const deep = g.createRadialGradient(-20, -20, 30, 0, 0, 260); deep.addColorStop(0, '#a8476c'); deep.addColorStop(1, '#5a2150'); fill(g, deep, hole);
  // Folds of a brain, drawn like an old map.
  g.save(); g.beginPath(); hole(g); g.clip(); for (let k = 0; k < 26; k++) { const a = k * 2.4, d = 24 * Math.sqrt(k) + 30, x = Math.cos(a) * d * 1.75, y = Math.sin(a) * d * 1.55; for (let j = 0; j < 5; j++) line(g, `rgba(255,190,190,${0.3 - j * 0.045})`, 3.2, g => { for (let i = 0; i <= 26; i++) { const b = (i / 26) * TAU, l = 12 + j * 9 + Math.sin(b * 3 + k) * 6 + Math.sin(b * 5 + k * 2) * 3; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(b) * l, y + Math.sin(b) * l); } }); } g.restore();
  g.lineCap = 'round'; g.strokeStyle = g.fillStyle = 'rgba(40,8,40,.5)'; g.save(); g.translate(3, 7); halls(g, 7); g.restore(); g.strokeStyle = g.fillStyle = CREAM; halls(g, 5); g.strokeStyle = g.fillStyle = '#f3d3a6'; halls(g, 0);
  const all = (g: G) => { for (const r of ROOMS) oval(r.x, r.y, r.r)(g); }; g.save(); g.globalAlpha = 0.5; hatch(g, all, [-260, -240, 520, 480], { turn: 0, gap: 7, color: 'rgba(150,80,70,.45)', from: 0, width: 1.6, bend: 0 }); g.restore();
  for (const r of ROOMS) if (r.station) { fill(g, HUE[r.station], oval(r.x, r.y, r.r - 6)); hatch(g, oval(r.x, r.y, r.r - 6), [r.x - r.r, r.y - r.r, r.r * 2, r.r * 2], { gap: 6, color: 'rgba(43,31,58,.35)', from: 0.45 }); line(g, 'rgba(43,31,58,.4)', 2.5, oval(r.x, r.y, r.r - 12)); }
  // The attic is Zed's bed, the cellar is full of old letters, the middle has a rug.
  const [, , , , mid, attic, cellar] = ROOMS; for (let i = 5; i > 0; i--) fill(g, i % 2 ? '#c74f63' : CREAM, oval(mid.x, mid.y, i * 8.6, i * 7)); at2(g, attic.x, attic.y, 0.1, () => { fill(g, '#7d6bc4', poly(-26, -12, 26, -16, 28, 16, -26, 18)); fill(g, CREAM, poly(-26, -12, -8, -14, -8, 17, -26, 18)); hatch(g, poly(-8, -14, 26, -16, 28, 16, -8, 17), [-10, -18, 40, 40], { gap: 5 }); });
  for (let i = 0; i < 6; i++) at2(g, cellar.x - 16 + (i % 3) * 16, cellar.y - 12 + Math.floor(i / 3) * 22, i * 1.3, () => { fill(g, i % 2 ? CREAM : '#e8c08a', poly(-11, -8, 11, -8, 11, 8, -11, 8)); line(g, INK, 1.4, g => { g.moveTo(-11, -8); g.lineTo(0, 2); g.lineTo(11, -8); }); });
}, { edge: 7 });
function at2(g: G, x: number, y: number, r: number, f: () => void) { g.save(); g.translate(x, y); g.rotate(r); f(); g.restore(); }

/** The big ear that beats like a wing. It is fixed at its right end. */
export const ear = (back: boolean) => cut(230, 250, g => {
  const c = back ? '#c97a68' : SKIN, p = (g: G) => { g.moveTo(104, 40); g.bezierCurveTo(70, 104, -20, 124, -60, 84); g.bezierCurveTo(-122, 40, -122, -80, -50, -108); g.bezierCurveTo(20, -132, 92, -70, 104, -20); g.closePath(); }; fill(g, c, p); hatch(g, p, [-120, -125, 230, 250], { turn: 2.6, gap: 7, color: 'rgba(122,45,62,.5)', from: 0.4, width: 3, bend: 30 });
  const q = (g: G) => { g.moveTo(76, 24); g.bezierCurveTo(50, 70, -10, 84, -38, 54); g.bezierCurveTo(-80, 16, -80, -54, -32, -74); g.bezierCurveTo(20, -90, 62, -46, 72, -14); g.closePath(); }; fill(g, '#c65f5e', q); hatch(g, q, [-80, -90, 160, 180], { turn: 0.8, gap: 6, color: 'rgba(80,20,50,.55)', from: 0.2 }); line(g, '#7a2d3e', 6, g => { g.moveTo(60, 20); g.bezierCurveTo(20, 40, -30, 10, -20, -30); });
});
export const nose = () => cut(130, 150, g => { const p = (g: G) => { g.moveTo(-54, -66); g.bezierCurveTo(-10, -60, 26, -10, 52, 22); g.bezierCurveTo(66, 54, 34, 70, 10, 58); g.bezierCurveTo(-10, 74, -40, 68, -54, 50); g.closePath(); }; fill(g, '#ee8f76', p); hatch(g, p, [-60, -70, 130, 145], { turn: 1.1, gap: 6, color: 'rgba(122,45,62,.55)', from: 0.45, width: 2.8 }); fill(g, '#5b2136', oval(14, 48, 15, 8, -0.35)); fill(g, 'rgba(255,245,225,.7)', oval(22, 10, 12, 6, 0.8)); });
/** The lips wander along the edge of the head. They look right. */
export const lip = (top: boolean) => cut(92, 60, g => { const s = top ? 1 : -1, p = (g: G) => { g.moveTo(-36, 18 * s); g.bezierCurveTo(-30, -10 * s, 0, -30 * s, 30, -16 * s); g.bezierCurveTo(48, -8 * s, 46, 12 * s, 34, 18 * s); g.closePath(); }; fill(g, '#d8344e', p); hatch(g, p, [-40, -30, 90, 60], { turn: 1.6, gap: 6, color: 'rgba(80,5,40,.5)', from: 0.1 }); fill(g, 'rgba(255,240,230,.65)', oval(14, -10 * s, 14, 4, 0.2 * s)); });
export const gob = () => cut(56, 66, g => { fill(g, '#3d0a26', oval(0, 0, 26, 30)); fill(g, '#fff6e0', poly(-4, -27, 6, -28, 6, -14, -4, -14, -4, -27)); fill(g, '#fff6e0', poly(8, -27, 18, -22, 16, -12, 8, -14)); fill(g, '#fff6e0', poly(0, 27, 11, 25, 10, 14, 0, 15)); fill(g, '#e76a77', oval(-8, 8, 13, 10)); }, { edge: 0 });
/** The eyelid that shields the head. It bulges to the right. */
export const lid = () => cut(150, 400, g => {
  const R = 300, a = 0.6, p = (g: G) => { g.arc(-R + 20, 0, R + 12, -a, a); g.arc(-R + 20 - 60, 0, R + 32, a * 0.86, -a * 0.86, true); g.closePath(); }; for (let i = 0; i < 13; i++) { const b = -a + (i / 12) * 2 * a; line(g, INK, 6.5, g => { g.moveTo(-R + 20 + Math.cos(b) * (R + 8), Math.sin(b) * (R + 8)); g.quadraticCurveTo(-R + 20 + Math.cos(b) * (R + 34), Math.sin(b) * (R + 34), -R + 20 + Math.cos(b * 1.1) * (R + 48), Math.sin(b * 1.1) * (R + 46)); }); }
  fill(g, '#6fb6dc', p); hatch(g, p, [-70, -190, 120, 380], { turn: 1.57, gap: 6, color: 'rgba(30,40,100,.5)', from: 0.3, width: 2.8 }); line(g, INK, 7, g => g.arc(-R + 20, 0, R + 11, -a, a)); line(g, 'rgba(255,255,255,.6)', 4, g => g.arc(-R + 20, 0, R - 6, -a * 0.8, a * 0.5));
});
/** Parts of the nightcap, from the brim to the tip. */
export const brim = () => cut(330, 84, g => { const p = (g: G) => { g.moveTo(-150, 26); g.bezierCurveTo(-90, -46, 80, -52, 152, 4); g.bezierCurveTo(166, 26, 150, 40, 134, 34); g.bezierCurveTo(60, 0, -70, 6, -130, 38); g.bezierCurveTo(-152, 44, -160, 36, -150, 26); }; fill(g, CREAM, p); print(g, p, [-160, -50, 330, 100], 4, 'rgba(43,31,58,.28)'); hatch(g, p, [-160, -50, 330, 100], { turn: 0.1, gap: 5, from: 0.6 }); });
export const cap = (i: number) => { const w = 268 - i * 40; return cut(w, 116, g => { const p = poly(-w / 2, 52, -w / 2 + 28, -52, w / 2 - 28, -52, w / 2, 52); fill(g, i % 2 ? '#f0e2c6' : '#4a57b0', p); hatch(g, p, [-w / 2, -54, w, 108], { turn: 1.57, gap: 7, from: 0.5, color: 'rgba(30,20,60,.5)' }); for (let k = 0; k < 7 - i; k++) fill(g, i % 2 ? '#4a57b0' : '#f4bf3f', oval(-w / 2 + 34 + k * 38, (k % 2) * 26 - 30, 6)); }); };
export const bobble = () => cut(76, 76, g => { fill(g, '#ffe9a8', oval(0, 0, 34)); hatch(g, oval(0, 0, 34), [-36, -36, 72, 72], { from: 0.4, color: 'rgba(150,90,30,.6)' }); fill(g, 'rgba(180,120,50,.4)', oval(-10, -8, 8)); fill(g, 'rgba(180,120,50,.35)', oval(12, 6, 11, 9)); fill(g, 'rgba(180,120,50,.3)', oval(-6, 16, 5)); });

/** What stands in the rooms, about 60 units wide. Also the pictures on the signs. */
export const PROPS: Record<Station, (g: G) => void> = {
  ears: g => { const p = (g: G) => { g.moveTo(16, 20); g.bezierCurveTo(4, 34, -18, 28, -20, 8); g.bezierCurveTo(-28, -20, -4, -34, 14, -24); g.bezierCurveTo(28, -14, 24, 6, 14, 10); g.closePath(); }; fill(g, SKIN, p); line(g, '#7a2d3e', 4, p); line(g, '#7a2d3e', 4, g => { g.moveTo(10, -10); g.bezierCurveTo(-6, -18, -12, 0, -4, 10); }); },
  mouth: g => { const p = (g: G) => { g.moveTo(-30, 0); g.bezierCurveTo(-14, -24, -6, -18, 0, -12); g.bezierCurveTo(6, -18, 14, -24, 30, 0); g.bezierCurveTo(16, 26, -16, 26, -30, 0); }; fill(g, '#d8344e', p); line(g, '#5b0f2e', 3.5, p); fill(g, '#3d0a26', oval(0, 2, 19, 8)); fill(g, '#fff6e0', poly(-12, -5, 12, -5, 9, 1, -9, 1)); },
  lids: g => { fill(g, '#6fb6dc', g => { g.moveTo(-30, 2); g.quadraticCurveTo(0, -36, 30, 2); g.quadraticCurveTo(0, 16, -30, 2); }); line(g, INK, 5, g => { g.moveTo(-30, 2); g.quadraticCurveTo(0, 18, 30, 2); }); for (let i = 0; i < 6; i++) line(g, INK, 4, g => { const x = -22 + i * 8.8; g.moveTo(x, 8); g.lineTo(x * 1.2, 21); }); },
  nose: g => { const p = (g: G) => { g.moveTo(-8, -30); g.bezierCurveTo(4, -10, 26, 4, 24, 18); g.bezierCurveTo(18, 30, 2, 22, -4, 26); g.bezierCurveTo(-22, 30, -26, 14, -18, 8); g.closePath(); }; fill(g, '#ee8f76', p); line(g, '#7a2d3e', 4, p); fill(g, '#5b2136', oval(6, 19, 6, 3.6)); },
};
export const prop = (s: Station) => cut(66, 66, PROPS[s], { edge: 4 });
export const plaster = () => cut(74, 74, g => { for (const a of [0.78, -0.78]) { g.save(); g.rotate(a); fill(g, '#f3c9a0', g => g.roundRect(-34, -12, 68, 24, 11)); fill(g, '#fff3da', g => g.roundRect(-11, -9, 22, 18, 3)); for (const x of [-26, -18, 18, 26]) for (const y of [-5, 5]) fill(g, '#b9825c', oval(x, y, 1.8)); g.restore(); } }, { edge: 3 });

// --- The crew: household things with legs, about 60 units high
const legs = (g: G, c: string, y: number) => { for (const x of [-9, 9]) { line(g, INK, 5, g => { g.moveTo(x, y); g.lineTo(x, y + 13); }); fill(g, c, oval(x + 3, y + 14, 8, 5)); } };
const look = (g: G, y: number, gap = 9) => { for (const x of [-gap, gap]) { fill(g, '#fff8e8', oval(x + 2, y, 7.4)); fill(g, INK, oval(x + 4.5, y + 1, 3.6)); } line(g, INK, 2.6, g => g.arc(3, y + 9, 6, 0.25, Math.PI - 0.25)); };
const CREW: ((g: G, c: string) => void)[] = [
  (g, c) => { const p = (g: G) => { g.moveTo(-20, 16); g.lineTo(-16, -18); g.quadraticCurveTo(0, -34, 16, -18); g.lineTo(20, 16); g.closePath(); }; fill(g, c, p); for (let y = -20; y < 0; y += 6) for (let x = -14; x < 16; x += 6) fill(g, 'rgba(43,31,58,.3)', oval(x + (y % 4 ? 3 : 0), y, 1.6)); hatch(g, p, [-22, -30, 44, 48], { from: 0.55, turn: 1.6 }); fill(g, shade(c, -0.3), poly(-23, 12, 23, 12, 23, 19, -23, 19)); look(g, 0); },
  (g, c) => { fill(g, c, oval(0, -6, 25)); line(g, shade(c, -0.35), 4, oval(0, -6, 19.5)); hatch(g, oval(0, -6, 25), [-25, -31, 50, 50], { from: 0.5 }); for (const x of [-6, 6]) fill(g, INK, oval(x, -21, 2.6)); look(g, -5); },
  (g, c) => { line(g, INK, 2, g => { g.moveTo(0, -20); g.quadraticCurveTo(12, -36, 22, -26); }); fill(g, CREAM, poly(16, -34, 30, -32, 28, -20, 14, -22)); const p = poly(-19, -14, -9, -25, 9, -25, 19, -14, 19, 19, -19, 19); fill(g, c, p); hatch(g, poly(-19, 6, 19, 6, 19, 19, -19, 19), [-19, 2, 38, 18], { from: 0, gap: 3, color: 'rgba(80,30,20,.6)' }); line(g, 'rgba(43,31,58,.4)', 2, g => { g.moveTo(-9, -24); g.lineTo(0, -14); g.lineTo(9, -24); }); look(g, -4); },
  (g, c) => { for (const x of [-8, 8]) fill(g, '#d8d2c8', g => g.roundRect(x - 3, -36, 6, 16, 2)); const p = (g: G) => g.roundRect(-20, -22, 40, 40, 12); fill(g, c, p); hatch(g, p, [-20, -22, 40, 40], { from: 0.45 }); line(g, INK, 4, g => { g.moveTo(-19, 8); g.bezierCurveTo(-34, 8, -24, -14, -36, -12); }); look(g, -4); },
];
export const crew = (i: number) => cut(76, 84, g => { legs(g, shade(SEATS[i], -0.35), 16); CREW[i](g, SEATS[i]); }, { edge: 4 });
/** Zed is a snore that got legs. */
export const zed = () => cut(80, 84, g => { legs(g, '#6a7fc0', 18); const p = poly(-24, -26, 24, -26, 24, -14, 2, 9, 24, 9, 24, 21, -24, 21, -24, 9, -2, -14, -24, -14); fill(g, ZED, p); hatch(g, p, [-24, -26, 48, 48], { from: 0.4, color: 'rgba(50,60,140,.5)' }); line(g, INK, 2.6, g => g.arc(-7, -20, 5, 0, Math.PI)); line(g, INK, 2.6, g => g.arc(9, -20, 5, 0, Math.PI)); }, { edge: 4 });
