import { rounded, SPECIES, type Kind, type Pt } from '../sim/creatures.ts';
import { canvas, CREAM, curve, cut, dice, grain, INK, oval, path, stroke, type G } from './print.ts';

/** Drawn in the units of the rules, y up, looking to the right. */
interface Look { c: string; dark: string; light: string; /** x, y, size of each eye. */ eyes: [number, number, number][]; /** x, y, width of the mouth. */ mouth: [number, number, number] | null; /** Behind the body. */ back?: (g: G, l: Look) => void; front: (g: G, l: Look) => void }
const line = (g: G, w: number, c: string, ...p: Pt[]) => { curve(g, p); stroke(g, w, c); };
const inked = (g: G, c: string, ...p: Pt[]) => { path(g, p); stroke(g, 0.15, INK); g.fillStyle = c; g.fill(); };
const LOOKS: Record<Kind, Look> = {
  cat: { c: '#f08a2c', dark: '#c95a18', light: '#ffd08a', eyes: [[0.38, 0.16, 0.17], [0.94, 0.16, 0.17]], mouth: [0.66, -0.16, 0.2],
    back: (g, l) => { inked(g, l.c, [0.16, 0.5], [0.24, 0.86], [0.52, 0.62]); inked(g, l.c, [0.8, 0.62], [1.06, 0.86], [1.14, 0.5]); },
    front: (g, l) => { g.fillStyle = l.dark; for (const [x, a] of [[-0.9, 1.3], [-0.55, 1.45], [-0.2, 1.55]]) cut(g, x, 0.36, 0.62, 0.1, a, 0.05); line(g, 0.3, INK, [-1.1, -0.15], [-0.9, -0.44], [-0.3, -0.46], [0.1, -0.4]); line(g, 0.18, l.c, [-1.12, -0.15], [-0.9, -0.44], [-0.3, -0.46], [0.08, -0.4]); oval(g, 0.45, -0.52, 0.2, 0.12, l.light); oval(g, 0.92, -0.52, 0.2, 0.12, l.light); path(g, [[0.57, 0.02], [0.75, 0.02], [0.66, -0.09]]); g.fillStyle = INK; g.fill(); for (const s of [-1, 1]) for (const y of [-0.06, -0.16]) line(g, 0.03, INK, [0.66 + s * 0.2, y], [0.66 + s * 0.46, y + 0.02 + (y + 0.1) * 0.5]); } },
  hippo: { c: '#7f86c9', dark: '#565b9f', light: '#b9bff0', eyes: [[0.12, 0.45, 0.17], [0.82, 0.45, 0.17]], mouth: null,
    back: (g, l) => { for (const x of [-0.05, 0.98]) { oval(g, x, 0.88, 0.2, 0.19, INK); oval(g, x, 0.88, 0.12, 0.11, l.light); } },
    front: (g, l) => { oval(g, 0.48, -0.2, 0.76, 0.46, INK); oval(g, 0.48, -0.2, 0.7, 0.4, l.light); oval(g, 0.22, 0.0, 0.08, 0.11, INK, 0.3); oval(g, 0.74, 0.0, 0.08, 0.11, INK, -0.3); line(g, 0.06, INK, [-0.02, -0.3], [0.48, -0.42], [0.98, -0.3]); inked(g, CREAM, [0.14, -0.37], [0.29, -0.4], [0.25, -0.22], [0.16, -0.2]); inked(g, CREAM, [0.68, -0.4], [0.83, -0.37], [0.81, -0.2], [0.72, -0.22]); for (const x of [-1.02, -0.76, -0.5]) oval(g, x, -0.82, 0.11, 0.12, CREAM); g.fillStyle = l.dark; for (let i = 0; i < 6; i++) cut(g, -1.0 + (i % 3) * 0.28, 0.45 - Math.floor(i / 3) * 0.4, 0.34, 0.05, 1.2, 0.04); } },
  dachshund: { c: '#a8522c', dark: '#6f2f1b', light: '#e59a5b', eyes: [[1.3, 0.66, 0.17]], mouth: [1.5, 0.08, 0.2],
    back: (g, l) => { line(g, 0.26, INK, [-1.7, 0.05], [-1.98, 0.28], [-2.02, 0.5]); line(g, 0.13, l.c, [-1.7, 0.05], [-1.98, 0.28], [-2.02, 0.5]); },
    front: (g, l) => { for (const x of [-1.55, -1.05, 0.35, 0.95]) { oval(g, x, -0.6, 0.23, 0.13, l.light); line(g, 0.05, INK, [x - 0.02, -0.5], [x + 0.06, -0.62]); } oval(g, 1.5, 0.32, 0.26, 0.17, l.light); oval(g, 1.62, 0.42, 0.13, 0.1, INK); oval(g, 0.93, 0.38, 0.21, 0.44, INK, 0.1); oval(g, 0.92, 0.39, 0.15, 0.38, l.dark, 0.1); g.fillStyle = l.dark; for (let i = 0; i < 6; i++) cut(g, -1.6 + i * 0.36, 0.05, 0.3, 0.045, 0.15, 0.03); g.fillStyle = '#2f8fdd'; path(g, [[0.76, -0.2], [1.74, -0.2], [1.74, -0.36], [0.76, -0.36]]); g.fill(); oval(g, 1.25, -0.4, 0.1, 0.1, '#f6b91d'); } },
  crocodile: { c: '#4f9d4c', dark: '#2c6a3b', light: '#a6d66a', eyes: [[0.22, 0.36, 0.17]], mouth: null,
    front: (g, l) => { path(g, [[-2, -0.4], [2, -0.4], [2, -0.2], [0.5, -0.2], [-0.4, -0.26], [-2, -0.12]]); g.fillStyle = l.light; g.fill(); line(g, 0.06, INK, [1.94, -0.12], [1.0, -0.1], [0.32, -0.14], [0.2, -0.02]); g.fillStyle = CREAM; for (let i = 0; i < 7; i++) { const x = 0.55 + i * 0.2; path(g, i % 2 ? [[x, -0.1], [x + 0.16, -0.1], [x + 0.08, -0.27]] : [[x, -0.13], [x + 0.16, -0.13], [x + 0.08, 0.04]]); g.fill(); } oval(g, 1.86, 0.02, 0.05, 0.05, INK); g.fillStyle = l.dark; for (let i = 0; i < 6; i++) { const x = -1.7 + i * 0.27, y = 0.05 + Math.min(0.3, i * 0.12); path(g, [[x, y], [x + 0.24, y + 0.02], [x + 0.12, y + 0.2]]); g.fill(); } for (const x of [-1.05, 0.0]) { oval(g, x, -0.3, 0.25, 0.14, INK); oval(g, x, -0.29, 0.18, 0.08, l.c); } } },
  toad: { c: '#93ad2f', dark: '#5c7420', light: '#dce07a', eyes: [[-0.4, 0.36, 0.23], [0.4, 0.36, 0.23]], mouth: null,
    front: (g, l) => { oval(g, 0, -0.42, 0.62, 0.26, l.light); line(g, 0.07, INK, [-0.7, 0.0], [-0.35, -0.12], [0, -0.14], [0.35, -0.12], [0.7, 0.0]); for (const [x, y, r] of [[-0.85, -0.12, 0.08], [0.82, -0.2, 0.09], [0.66, 0.08, 0.05], [-0.68, 0.14, 0.05], [0, 0.42, 0.06]]) oval(g, x, y, r, r, l.dark); for (const s of [-1, 1]) for (const x of [0.6, 0.78, 0.96]) oval(g, s * x, -0.52, 0.07, 0.09, CREAM); oval(g, -0.08, 0.05, 0.03, 0.03, INK); oval(g, 0.08, 0.05, 0.03, 0.03, INK); } },
  penguin: { c: '#2f4a74', dark: '#1f3152', light: '#7fb2d9', eyes: [[-0.2, 0.58, 0.15], [0.24, 0.58, 0.15]], mouth: null,
    front: (g, l) => { oval(g, 0.03, -0.28, 0.44, 0.68, CREAM); oval(g, -0.2, 0.5, 0.26, 0.26, CREAM); oval(g, 0.24, 0.5, 0.26, 0.26, CREAM); path(g, [[-0.14, 0.42], [0.2, 0.42], [0.03, 0.18]]); g.fillStyle = '#f08a2c'; g.fill(); stroke(g, 0.05, INK); for (const s of [-1, 1]) { g.fillStyle = l.dark; cut(g, s * 0.56, -0.2, 0.9, 0.15, Math.PI / 2 + s * 0.12, 0); oval(g, 0.03 + s * 0.27, -1.0, 0.21, 0.1, '#f08a2c'); } g.fillStyle = l.light; for (let i = 0; i < 3; i++) cut(g, -0.18 + i * 0.2, 0.9, 0.18, 0.03, 1.4); } },
  snail: { c: '#d6452f', dark: '#97261f', light: '#ffb36b', eyes: [], mouth: [1.18, -0.75, 0.16],
    back: g => { for (const [x, y] of [[0.98, -0.02], [1.34, -0.08]]) { line(g, 0.2, INK, [1.08, -0.6], [x, y]); line(g, 0.09, '#f2c48d', [1.08, -0.6], [x, y]); } },
    front: (g, l) => { path(g, rounded(SPECIES.snail.parts[0], 4)); g.fillStyle = '#f2c48d'; g.fill(); const p: Pt[] = []; for (let i = 0; i < 40; i++) { const a = i * 0.36, r = 0.72 * (1 - i / 42); p.push([-0.17 + Math.cos(a) * r, 0.2 + Math.sin(a) * r]); } curve(g, p); stroke(g, 0.13, l.dark); curve(g, p.map(([x, y]): Pt => [x + 0.02, y + 0.05])); stroke(g, 0.035, l.light); line(g, 0.09, INK, [-1.05, -0.5], [-0.2, -0.56], [0.72, -0.5]); g.fillStyle = '#c98d54'; for (let i = 0; i < 7; i++) cut(g, -0.95 + i * 0.3, -0.76, 0.18, 0.035, 0.1); } },
  giraffe: { c: '#f2c230', dark: '#b5601f', light: '#ffe79a', eyes: [[0.5, 1.12, 0.14], [0.82, 1.12, 0.14]], mouth: null,
    back: (g, l) => { for (const x of [0.44, 0.78]) { line(g, 0.2, INK, [x, 1.3], [x, 1.62]); line(g, 0.09, l.dark, [x, 1.3], [x, 1.62]); } line(g, 0.18, INK, [-1.3, -0.5], [-1.48, -0.7], [-1.46, -0.95]); },
    front: (g, l) => { g.fillStyle = l.dark; for (const [x, y, r] of [[-1.0, -0.5, 0.2], [-0.5, -0.45, 0.19], [-0.08, -0.6, 0.18], [-0.75, -0.88, 0.16], [0.36, -0.42, 0.16], [0.45, 0.05, 0.14], [0.78, -0.12, 0.13], [0.74, 0.3, 0.14], [0.42, 0.48, 0.11], [-0.25, -0.98, 0.13]]) { path(g, Array.from({ length: 6 }, (_, i): Pt => [x + Math.cos(i * 1.05 + x) * r * (0.85 + (i % 2) * 0.3), y + Math.sin(i * 1.05 + x) * r])); g.fill(); } oval(g, 0.66, 0.82, 0.29, 0.17, l.light); oval(g, 0.57, 0.86, 0.035, 0.05, INK); oval(g, 0.75, 0.86, 0.035, 0.05, INK); line(g, 0.04, INK, [0.52, 0.76], [0.66, 0.72], [0.8, 0.76]); line(g, 0.06, INK, [-0.72, -1.26], [-0.72, -1.02]); line(g, 0.06, INK, [0.3, -1.26], [0.3, -1.02]); } },
  goat: { c: '#efe3cf', dark: '#b49f87', light: '#ffffff', eyes: [[0.44, 0.42, 0.16], [0.94, 0.42, 0.16]], mouth: [0.69, 0.06, 0.16],
    back: g => { for (const [x, d] of [[0.5, -1], [0.9, 1]]) { line(g, 0.28, INK, [x, 0.75], [x + d * 0.08, 0.98], [x + d * 0.26, 1.04]); line(g, 0.14, '#a8794a', [x, 0.75], [x + d * 0.08, 0.98], [x + d * 0.26, 1.04]); } line(g, 0.2, INK, [-1.15, 0.6], [-1.32, 0.76]); },
    front: (g, l) => { g.fillStyle = l.dark; const r = dice(3); for (let i = 0; i < 13; i++) cut(g, -1.05 + r() * 1.15, 0.05 + r() * 0.6, 0.24, 0.035, -1.2 + r() * 0.5, 0.05); for (const x of [-0.85, 0.85]) { path(g, [[x - 0.29, -0.94], [x + 0.29, -0.94], [x + 0.29, -0.72], [x - 0.29, -0.72]]); g.fillStyle = '#5a4332'; g.fill(); } oval(g, 0.69, 0.17, 0.2, 0.13, '#e8a792'); path(g, [[0.55, -0.02], [0.83, -0.02], [0.69, -0.36]]); g.fillStyle = CREAM; g.fill(); stroke(g, 0.05, INK); } },
  hedgehog: { c: '#8a5a44', dark: '#4d2e2a', light: '#f3cfa0', eyes: [[0.62, 0.02, 0.14]], mouth: [0.76, -0.26, 0.16],
    front: (g, l) => { const r = dice(9); for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) { const x = -0.95 + i * 0.22 + (row % 2) * 0.1, y = -0.32 + row * 0.27; if (x > 0.35 - row * 0.02 && y < 0.3) continue; g.fillStyle = r() < 0.55 ? l.dark : '#d9a066'; cut(g, x, y, 0.36, 0.055, 1.9 - i * 0.1 + r() * 0.3); } curve(g, [[0.36, -0.48], [0.38, 0.0], [0.62, 0.26], [0.94, 0.05], [1.05, -0.2], [1.02, -0.48]], true); g.fillStyle = l.light; g.fill(); stroke(g, 0.06, INK); oval(g, 1.0, -0.1, 0.1, 0.09, INK); for (const x of [-0.6, -0.1, 0.55]) oval(g, x, -0.45, 0.14, 0.07, l.light); } },
  octopus: { c: '#d8487f', dark: '#97285f', light: '#ffa6b8', eyes: [[-0.27, 0.32, 0.2], [0.27, 0.32, 0.2]], mouth: [0, 0.0, 0.18],
    front: (g, l) => { for (const x of [-0.95, -0.5, 0, 0.5, 0.95]) { line(g, 0.055, INK, [x * 0.55, -0.02 - Math.abs(x) * 0.15], [x * 0.85, -0.3], [x, -0.62]); } for (let i = 0; i < 9; i++) oval(g, -1.02 + i * 0.255, -0.5 + (i % 2) * 0.1, 0.06, 0.06, l.light); for (const [x, y] of [[-0.3, 0.68], [0.05, 0.72], [0.4, 0.62]]) oval(g, x, y, 0.06, 0.045, l.dark); } },
};
export const eyesOf = (k: Kind): [number, number, number][] => (k === 'snail' ? [[0.98, 0.0, 0.16], [1.36, -0.06, 0.16]] : LOOKS[k].eyes);
const outline = (g: G, k: Kind) => { for (const p of SPECIES[k].parts) path2(g, rounded(p, 6)); };
const path2 = (g: G, pts: Pt[]) => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

export const HALF = 2.5;
export type Mood = 'calm' | 'worried' | 'scared' | 'asleep' | 'happy';
/** Keeps every animal as a finished print, and adds the living face on top. */
export class Zoo {
  private prints = new Map<string, HTMLCanvasElement>();
  private print(k: Kind, px: number): HTMLCanvasElement {
    const key = `${k}${px}`; let c = this.prints.get(key); if (c) return c; if (this.prints.size > 60) this.prints.clear(); const [cv, g] = canvas(HALF * 2 * px, HALF * 2 * px), l = LOOKS[k]; g.setTransform(px, 0, 0, -px, HALF * px, HALF * px); l.back?.(g, l);
    g.beginPath(); outline(g, k); stroke(g, 0.17, INK); g.fillStyle = INK; g.fill('nonzero'); g.beginPath(); outline(g, k); g.fillStyle = l.c; g.fill('nonzero');
    g.save(); g.beginPath(); outline(g, k); g.clip('nonzero'); g.fillStyle = l.dark; const r = dice(k.length * 13 + k.charCodeAt(0)); g.globalAlpha = 0.5; for (let i = 0; i < 26; i++) cut(g, -2 + i * 0.16, -0.62 - r() * 0.3 + (k === 'penguin' || k === 'giraffe' ? -0.3 : 0), 0.3 + r() * 0.25, 0.03, 0.9, 0.02); g.globalAlpha = 1; l.front(g, l); g.restore(); grain(g, cv.width, cv.height, 0.4); this.prints.set(key, cv); return cv;
  }
  /** Draws an animal at 0,0 with y up. `look`: where it looks. */
  draw(g: G, k: Kind, px: number, t: number, id: number, mood: Mood, look: Pt = [0, 0]) {
    const size = Math.min(160, Math.max(24, Math.ceil(px / 12) * 12)), c = this.print(k, size); g.save(); g.scale(1, -1); g.drawImage(c, -HALF, -HALF, HALF * 2, HALF * 2); g.restore();
    const shut = mood === 'asleep' || (mood !== 'scared' && (t * 0.9 + id * 0.37) % 3.4 < 0.12), l = LOOKS[k];
    for (const [x, y, r0] of eyesOf(k)) {
      const r = r0 * (mood === 'scared' ? 1.25 : mood === 'worried' ? 1.1 : 1); if (shut || mood === 'happy') { oval(g, x, y, r + 0.03, r + 0.03, l.c); g.beginPath(); g.arc(x, y + (mood === 'happy' ? -r * 0.35 : r * 0.35), r * 0.72, mood === 'happy' ? 0.3 : Math.PI + 0.3, mood === 'happy' ? Math.PI - 0.3 : -0.3); stroke(g, 0.075, INK); continue; }
      oval(g, x, y, r + 0.045, r + 0.045, INK); oval(g, x, y, r, r, '#fffdf4'); const d = Math.hypot(...look) || 1, m = Math.min(1, d) * r * 0.42; oval(g, x + (look[0] / d) * m, y + (look[1] / d) * m, r * (mood === 'scared' ? 0.36 : 0.55), r * (mood === 'scared' ? 0.36 : 0.55), INK); oval(g, x + (look[0] / d) * m + r * 0.16, y + (look[1] / d) * m + r * 0.2, r * 0.16, r * 0.16, '#fffdf4');
    }
    if (l.mouth) { const [x, y, w] = l.mouth; g.beginPath(); if (mood === 'scared') { oval(g, x, y - 0.04, w * 0.42, w * 0.55, INK); return; } if (mood === 'worried') g.arc(x, y - w * 0.6, w * 0.6, 0.5, Math.PI - 0.5); else g.arc(x, y + w * 0.45, w * 0.6, Math.PI + 0.4, -0.4); stroke(g, 0.055, INK); }
  }
  /** The outline alone, for the place where an animal will land. */
ghost(g: G, k: Kind, c: string) {
    const parts = SPECIES[k].parts.map(p => rounded(p, 6)); g.beginPath(); outline(g, k); g.globalAlpha = 0.22; g.fillStyle = c; g.fill('nonzero'); g.globalAlpha = 0.95;
    // Each part leaves out what lies inside the others.
    parts.forEach((p, i) => { g.save(); parts.forEach((o, j) => { if (i === j) return; g.beginPath(); g.rect(-9, -9, 18, 18); path2(g, o); g.clip('evenodd'); }); g.setLineDash([0.22, 0.2]); path(g, p); stroke(g, 0.09, c); g.restore(); }); g.globalAlpha = 1;
  }
}
export const colour = (k: Kind) => LOOKS[k].c;
