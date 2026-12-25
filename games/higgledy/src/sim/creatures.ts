/** The animals that are stacked. Sizes are in units; an animal is about two units wide. y points up. */
export type Pt = [number, number];
export type Kind = 'cat' | 'hippo' | 'dachshund' | 'crocodile' | 'toad' | 'penguin' | 'snail' | 'giraffe' | 'goat' | 'hedgehog' | 'octopus';
export interface Part { pts: Pt[]; /** How round the corners are. */ r: number }
/** `habit` is the one thing this animal does differently. */
export interface Species { kind: Kind; name: string; parts: Part[]; density: number; bounce: number; habit: 'sleeps' | 'heavy' | 'bounces' | 'sticks' | '' }

const box = (x: number, y: number, w: number, h: number, r: number): Part => ({ pts: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r });
const poly = (r: number, ...pts: Pt[]): Part => ({ pts, r });
const make = (kind: Kind, name: string, parts: Part[], more: Partial<Species> = {}): Species => ({ kind, name, parts, density: 1, bounce: 0.02, habit: '', ...more });

export const SPECIES: Record<Kind, Species> = {
  cat: make('cat', 'Cat', [box(0, 0, 2.4, 1.3, 0.4)], { habit: 'sleeps' }),
  hippo: make('hippo', 'Hippo', [box(0, 0, 2.6, 1.8, 0.45)], { habit: 'heavy', density: 1.6 }),
  dachshund: make('dachshund', 'Dachshund', [box(-0.35, -0.2, 3.1, 0.95, 0.25), box(1.25, 0.2, 1.0, 1.75, 0.28)]),
  crocodile: make('crocodile', 'Crocodile', [poly(0.14, [-2, -0.4], [2, -0.4], [2, 0.05], [0.4, 0.5], [-1.1, 0.5], [-2, 0.15])]),
  toad: make('toad', 'Toad', [poly(0.22, [-1.2, -0.6], [1.2, -0.6], [0.75, 0.6], [-0.75, 0.6])]),
  penguin: make('penguin', 'Penguin', [poly(0.3, [-0.6, -1.1], [0.6, -1.1], [0.7, 0], [0.5, 1.05], [-0.5, 1.05], [-0.7, 0])]),
  snail: make('snail', 'Snail', [box(0.1, -0.7, 2.6, 0.45, 0.14), poly(0.62, [-1.05, -0.65], [0.7, -0.65], [0.7, 1.0], [-1.05, 1.0])]),
  giraffe: make('giraffe', 'Giraffe', [box(-0.25, -0.75, 2.2, 1.1, 0.25), box(0.6, 0.35, 0.65, 2.2, 0.2)]),
  goat: make('goat', 'Goat', [box(0, 0.35, 2.4, 0.95, 0.25), box(-0.85, -0.45, 0.6, 1.0, 0.1), box(0.85, -0.45, 0.6, 1.0, 0.1)]),
  hedgehog: make('hedgehog', 'Hedgehog', [poly(0.16, [-1.05, -0.5], [1.05, -0.5], [1.05, -0.05], [0.55, 0.62], [-0.55, 0.62], [-1.05, -0.05])], { habit: 'bounces', bounce: 0.32 }),
  octopus: make('octopus', 'Octopus', [poly(0.2, [-1.2, -0.65], [1.2, -0.65], [0.85, 0.1], [0.55, 0.8], [-0.55, 0.8], [-0.85, 0.1])], { habit: 'sticks' }),
};
export const KINDS = Object.keys(SPECIES) as Kind[];

/** Cuts the corners of a shape in `n` steps, so what rolls and rests is what the picture shows. */
export function rounded({ pts, r }: Part, n = 1): Pt[] {
  const out: Pt[] = [];
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la * 0.48, lb * 0.48);
    const s: Pt = [p[0] + ((a[0] - p[0]) / la) * k, p[1] + ((a[1] - p[1]) / la) * k], e: Pt = [p[0] + ((b[0] - p[0]) / lb) * k, p[1] + ((b[1] - p[1]) / lb) * k];
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  });
  return out;
}
/** Corners used by the physics. Physics allows at most twelve per part. */
export const solid = (p: Part): Pt[] => p.pts.length > 6 ? p.pts : rounded(p, p.pts.length <= 4 ? 2 : 1);
