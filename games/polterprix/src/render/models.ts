import * as THREE from 'three';
import { Geo, poly, star } from './geo.ts';

/** All models face -z. Their feet stand on y = 0. */
const INK = '#1a0b2e', CREAM = '#fff3dc', GOLD = '#ffc233', BRASS = '#d98e1f';
type LegStyle = 'claw' | 'turned' | 'peg' | 'metal';
export interface RideModel { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; hips: [number, number, number][]; seat: [number, number, number]; spin?: { geo: THREE.BufferGeometry; p: [number, number, number]; axis: 'z' | 'x'; swing?: boolean }; color: string }

function leg(style: LegStyle, L: number, c: string, c2: string) {
  const g = new Geo();
  if (style === 'claw') g.lathe([[0.02, -0.02], [0.17, 0], [0.15, -0.14], [0.09, -L * 0.6], [0.11, -L + 0.1], [0.16, -L + 0.02], [0.1, -L]], { c }).sph(0.13, { p: [0, -L + 0.08, -0.1], s: [1.1, 0.7, 1.3], c: c2 }, 10);
  if (style === 'turned') g.lathe([[0.02, 0], [0.15, 0], [0.15, -0.1], [0.08, -0.16], [0.13, -L * 0.42], [0.07, -L * 0.62], [0.11, -L * 0.7], [0.06, -L * 0.86], [0.12, -L + 0.06], [0.1, -L]], { c }).torus(0.09, 0.035, { p: [0, -L * 0.66, 0], r: [Math.PI / 2, 0, 0], c: c2 }, undefined, 10);
  if (style === 'peg') g.cyl(0.14, 0.08, L, { p: [0, -L / 2, 0], c }, 12).cyl(0.1, 0.1, 0.1, { p: [0, -L + 0.05, 0], c: c2 }, 12);
  if (style === 'metal') g.cyl(0.055, 0.055, L * 0.9, { p: [0, -L * 0.45, 0], c }, 8).sph(0.13, { p: [0, -L + 0.12, 0], c: c2 }, 10);
  return g.build();
}

const RIDE: Record<string, () => RideModel> = {
  tub() {
    const g = new Geo(), y = 0.45;
    g.group({ p: [0, y, 0], s: [1, 1, 1.42] }, q => {
      q.lathe([[0.0, 0], [0.45, 0.02], [0.72, 0.16], [0.86, 0.42], [0.92, 0.72], [1.0, 0.8]], { c: '#ff5d73' }, 26);
      q.lathe([[0.88, 0.8], [0.84, 0.55]], { c: CREAM }, 26); q.torus(0.94, 0.075, { p: [0, 0.8, 0], r: [Math.PI / 2, 0, 0], c: CREAM }, undefined, 30);
      q.cyl(0.86, 0.86, 0.02, { p: [0, 0.62, 0], c: '#7ae7ff', g: 0.3 }, 24);
    });
    for (const [x, z, r] of [[0.5, 0.75, 0.2], [-0.45, 0.85, 0.24], [0.1, 1.0, 0.2], [-0.55, 0.3, 0.17], [0.58, 0.2, 0.15], [0.45, -0.7, 0.2], [-0.4, -0.8, 0.22], [0.05, -0.95, 0.16]]) g.sph(r, { p: [x, y + 0.7, z], c: '#ffffff', g: 0.25 }, 10);
    g.tube([[0, y + 0.7, -1.38], [0, y + 1.15, -1.42], [0, y + 1.25, -1.15], [0, y + 1.05, -1.02]], 0.075, { c: GOLD }); g.sph(0.1, { p: [0.28, y + 0.95, -1.3], c: GOLD }, 8).sph(0.1, { p: [-0.28, y + 0.95, -1.3], c: GOLD }, 8);
    g.ext(star(5, 0.2, 0.09), 0.05, { p: [0, y + 0.42, 1.25], r: [-0.25, 0, 0], c: GOLD });
    return { body: g.build(), leg: leg('claw', 0.62, GOLD, BRASS), hips: [[0.62, 0.6, -0.72], [-0.62, 0.6, -0.72], [0.62, 0.6, 0.72], [-0.62, 0.6, 0.72]], seat: [0, 0.92, 0.15], color: '#ff5d73' };
  },
  chair() {
    const g = new Geo(), c = '#0f9d6b', d = '#0b7a55';
    g.box(1.5, 0.34, 1.5, { p: [0, 0.72, 0], c: d }, 0.1).box(1.15, 0.22, 1.15, { p: [0, 0.96, -0.08], c: '#ffb703' }, 0.1);
    g.box(1.35, 1.0, 0.34, { p: [0, 1.32, 0.66], r: [0.12, 0, 0], c }, 0.15);
    const top = new THREE.Shape(); top.moveTo(-0.72, 0); top.bezierCurveTo(-0.72, 0.42, -0.2, 0.3, 0, 0.5); top.bezierCurveTo(0.2, 0.3, 0.72, 0.42, 0.72, 0); top.closePath(); g.ext(top, 0.26, { p: [0, 1.72, 0.72], r: [0.12, 0, 0], c });
    for (const s of [-1, 1]) {
      g.box(0.26, 0.85, 0.7, { p: [s * 0.72, 1.36, 0.42], r: [0.08, s * 0.16, 0], c }, 0.12); g.box(0.3, 0.42, 1.25, { p: [s * 0.74, 0.98, -0.12], c }, 0.12);
      g.cyl(0.21, 0.21, 1.3, { p: [s * 0.76, 1.2, -0.14], r: [Math.PI / 2, 0, 0], c }, 14).cyl(0.13, 0.13, 0.04, { p: [s * 0.76, 1.2, -0.81], r: [Math.PI / 2, 0, 0], c: '#ffb703' }, 12);
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2 + (i % 2); j++) g.sph(0.065, { p: [(j - (1 + (i % 2)) / 2) * 0.42, 1.12 + i * 0.27, 0.87 + 0.02 * i], c: '#ffb703' }, 8);
    for (let i = 0; i < 7; i++) g.sph(0.045, { p: [-0.63 + i * 0.21, 0.66, 0.77], c: '#ffd76a' }, 6);
    return { body: g.build(), leg: leg('turned', 0.62, '#6b2d0f', '#ffb703'), hips: [[0.58, 0.6, -0.58], [-0.58, 0.6, -0.58], [0.58, 0.6, 0.58], [-0.58, 0.6, 0.58]], seat: [0, 1.02, -0.08], color: c };
  },
  piano() {
    const g = new Geo(), c = '#4a1fb8', d = '#2f1180'; const s = new THREE.Shape();
    s.moveTo(-0.98, -0.6); s.lineTo(0.98, -0.6); s.lineTo(0.98, 0.3); s.bezierCurveTo(0.98, 1.0, 0.35, 0.8, 0.2, 1.3); s.bezierCurveTo(0.05, 1.8, -0.98, 1.9, -0.98, 1.1); s.closePath();
    g.ext(s, 0.42, { p: [0, 0.98, 0.35], r: [-Math.PI / 2, 0, 0], c }); g.ext(s, 0.05, { p: [-0.5, 1.72, 0.3], r: [-Math.PI / 2, 0.62, 0], s: [0.98, 0.98, 1], c: d }); g.cyl(0.03, 0.03, 0.75, { p: [0.5, 1.45, -0.3], r: [0, 0, 0.25], c: GOLD }, 6);
    g.box(1.96, 0.16, 0.5, { p: [0, 0.98, 1.16], c: d }, 0.05); g.box(1.76, 0.1, 0.38, { p: [0, 1.09, 1.2], c: '#ffffff', g: 0.2 }, 0.02);
    for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) g.box(0.075, 0.08, 0.22, { p: [-0.8 + i * 0.146, 1.17, 1.11], c: INK }, 0.01);
    for (let i = 1; i < 12; i++) g.box(0.014, 0.012, 0.36, { p: [-0.88 + i * 0.146, 1.145, 1.21], c: INK }, 0);
    for (const x of [-0.93, 0.93]) g.box(0.13, 0.26, 0.5, { p: [x, 1.08, 1.17], c }, 0.05);
    g.box(0.9, 0.07, 0.5, { p: [0, 1.25, 0.6], c: '#ff3d7f' }, 0.03);
    return { body: g.build(), leg: leg('turned', 0.78, d, GOLD), hips: [[0.8, 0.76, 0.9], [-0.8, 0.76, 0.9], [0.55, 0.76, -0.55], [-0.6, 0.76, -0.85]], seat: [0, 1.24, 0.6], color: c };
  },
  throne() {
    const g = new Geo(), c = '#9ff0e0', w = '#f7fffb';
    g.lathe([[0.0, 0.42], [0.42, 0.42], [0.34, 0.6], [0.46, 0.86], [0.7, 1.02], [0.74, 1.12], [0.56, 1.12], [0.42, 0.9]], { s: [1, 1, 1.2], p: [0, 0, -0.18], c: w }, 24);
    g.torus(0.6, 0.11, { p: [0, 1.15, -0.18], r: [Math.PI / 2, 0, 0], s: [1, 1.2, 1], c: '#ff8a3c' }, undefined, 26);
    g.box(1.35, 0.85, 0.5, { p: [0, 1.22, 0.86], c }, 0.1).box(1.46, 0.14, 0.6, { p: [0, 1.7, 0.86], c: w }, 0.06); g.box(0.5, 0.4, 0.5, { p: [0, 0.65, 0.62], c: w }, 0.1);
    g.cyl(0.05, 0.05, 0.3, { p: [0.45, 1.5, 1.16], r: [0, 0, Math.PI / 2], c: GOLD }, 8).sph(0.08, { p: [0.6, 1.5, 1.16], c: GOLD }, 8);
    const crown = poly([[-0.42, 0], [0.42, 0], [0.5, 0.42], [0.22, 0.2], [0, 0.52], [-0.22, 0.2], [-0.5, 0.42]]); g.ext(crown, 0.08, { p: [0, 1.08, 1.15], c: GOLD });
    g.cyl(0.17, 0.17, 0.34, { p: [0.86, 1.2, 0.5], r: [0, 0, Math.PI / 2], c: '#ffffff' }, 14); g.box(0.3, 0.02, 0.95, { p: [0.86, 1.32, 1.02], r: [0.35, 0, 0], c: '#ffffff' }, 0).box(0.3, 0.02, 0.6, { p: [0.86, 1.22, 1.75], r: [-0.15, 0, 0], c: '#ffffff' }, 0);
    return { body: g.build(), leg: leg('peg', 0.56, GOLD, '#ff8a3c'), hips: [[0.42, 0.52, -0.5], [-0.42, 0.52, -0.5], [0.48, 0.52, 0.72], [-0.48, 0.52, 0.72]], seat: [0, 1.0, -0.1], color: c };
  },
  bed() {
    const g = new Geo(), wood = '#7a2e12', b = '#e63946';
    g.box(1.75, 0.26, 2.7, { p: [0, 0.68, 0], c: wood }, 0.06).box(1.62, 0.32, 2.5, { p: [0, 0.94, 0], c: CREAM }, 0.12).box(1.74, 0.3, 1.5, { p: [0, 1.0, 0.45], c: b }, 0.13).box(1.76, 0.12, 0.3, { p: [0, 1.12, -0.32], c: '#ffffff' }, 0.05);
    g.box(1.2, 0.24, 0.5, { p: [0, 1.2, -0.9], r: [-0.2, 0, 0], c: '#ffffff' }, 0.12);
    for (const x of [-0.45, 0.02, 0.48]) for (const z of [0.15, 0.6, 1.02]) g.ext(star(5, 0.13, 0.055), 0.02, { p: [x + (z === 0.6 ? 0.22 : 0), 1.17, z], r: [-Math.PI / 2, 0, 0], c: '#ffd23f' }, 0.01);
    const hb = new THREE.Shape(); hb.moveTo(-0.85, 0); hb.lineTo(0.85, 0); hb.lineTo(0.85, 0.5); hb.quadraticCurveTo(0, 1.15, -0.85, 0.5); hb.closePath(); g.ext(hb, 0.1, { p: [0, 0.75, -1.36], c: wood }); const fb = new THREE.Shape(); fb.moveTo(-0.85, 0); fb.lineTo(0.85, 0); fb.lineTo(0.85, 0.35); fb.quadraticCurveTo(0, 0.68, -0.85, 0.35); fb.closePath(); g.ext(fb, 0.1, { p: [0, 0.7, 1.36], c: wood }).ext(star(4, 0.2, 0.08), 0.05, { p: [0, 0.98, 1.44], c: GOLD });
    for (const x of [-0.88, 0.88]) for (const z of [-1.34, 1.34]) { g.lathe([[0.1, 0.6], [0.1, 0.9], [0.055, 1.0], [0.08, 1.4], [0.05, 1.8], [0.09, 1.86], [0.02, 1.95]], { p: [x, 0, z], c: wood }, 10).sph(0.12, { p: [x, 2.0, z], c: GOLD }, 10); g.ext(poly([[0, 0], [0.42, -0.13], [0, -0.26]]), 0.02, { p: [x, 1.85, z], r: [0, -Math.PI / 2, 0], c: b }, 0.005); }
    return { body: g.build(), leg: leg('turned', 0.6, wood, GOLD), hips: [[0.78, 0.58, -1.15], [-0.78, 0.58, -1.15], [0.78, 0.58, 1.15], [-0.78, 0.58, 1.15]], seat: [0, 1.05, -0.05], color: b };
  },
  clock() {
    const g = new Geo(), w = '#c2571a', d = '#8a3410';
    g.box(0.95, 0.72, 1.7, { p: [0, 0.98, 0.1], c: w }, 0.06).box(1.3, 0.85, 0.42, { p: [0, 0.98, 1.05], c: d }, 0.07).box(1.35, 0.98, 0.85, { p: [0, 1.05, -1.05], c: d }, 0.08);
    g.cyl(0.56, 0.56, 0.1, { p: [0, 1.06, -1.5], r: [Math.PI / 2, 0, 0], c: CREAM, g: 0.35 }, 24).torus(0.56, 0.06, { p: [0, 1.06, -1.52], c: GOLD }); g.ext(poly([[-0.7, 0], [0.7, 0], [0.5, 0.24], [0.16, 0.2], [0, 0.46], [-0.16, 0.2], [-0.5, 0.24]]), 0.3, { p: [0, 1.52, -1.1], c: w }).sph(0.12, { p: [0, 2.02, -1.1], c: GOLD }, 10);
    g.box(0.98, 0.62, 0.03, { p: [0, 0.98, 1.27], c: INK }, 0.01).torus(0.42, 0.035, { p: [0, 0.98, 1.29], s: [1.08, 0.7, 1], c: GOLD });
    g.box(0.6, 0.03, 1.3, { p: [0, 1.35, 0.1], c: '#ffe0a3' }, 0); for (let i = 0; i < 6; i++) g.box(0.4, 0.03, 0.05, { p: [0, 1.37, -0.45 + i * 0.22], c: d }, 0);
    for (const s of [-1, 1]) g.cone(0.13, 0.55, { p: [s * 0.55, 0.98, 1.5], r: [Math.PI / 2, 0, 0], c: GOLD }, 10);
    const p = new Geo().box(0.045, 0.36, 0.03, { p: [0, -0.14, 0], c: GOLD }, 0).cyl(0.13, 0.13, 0.05, { p: [0, -0.34, 0], r: [Math.PI / 2, 0, 0], c: '#ffe27a', g: 0.6 }, 16).build();
    return { body: g.build(), leg: leg('claw', 0.66, w, GOLD), hips: [[0.5, 0.68, -0.85], [-0.5, 0.68, -0.85], [0.48, 0.68, 0.75], [-0.48, 0.68, 0.75]], seat: [0, 1.38, 0.2], spin: { geo: p, p: [0, 1.22, 1.31], axis: 'z', swing: true }, color: w };
  },
  trolley() {
    const g = new Geo(), c = '#ff7eb6', m = GOLD;
    for (const y of [0.62, 1.12]) g.box(1.35, 0.1, 1.9, { p: [0, y, 0], c: y > 1 ? '#ffffff' : c }, 0.05).box(1.45, 0.07, 2.0, { p: [0, y - 0.05, 0], c: y > 1 ? c : '#ffffff' }, 0.03);
    for (const x of [-0.66, 0.66]) for (const z of [-0.92, 0.92]) g.cyl(0.045, 0.045, 0.8, { p: [x, 0.9, z], c: m }, 8);
    g.tube([[-0.66, 1.2, 0.95], [-0.66, 1.5, 1.2], [0.66, 1.5, 1.2], [0.66, 1.2, 0.95]], 0.05, { c: m });
    g.group({ p: [0.42, 0.68, 0.5] }, q => q.lathe([[0, 0], [0.2, 0.02], [0.3, 0.16], [0.24, 0.32], [0.12, 0.38], [0.04, 0.46]], { c: '#19b5fe' }).tube([[0, 0.12, 0.25], [0, 0.2, 0.44], [0, 0.36, 0.5]], 0.05, { c: '#19b5fe' }).sph(0.05, { p: [0, 0.47, 0], c: GOLD }, 8));
    g.group({ p: [-0.32, 0.68, 0.55] }, q => q.cyl(0.33, 0.33, 0.18, { p: [0, 0.1, 0], c: '#ffb3d1' }).cyl(0.23, 0.23, 0.16, { p: [0, 0.26, 0], c: CREAM }).sph(0.08, { p: [0, 0.4, 0], c: '#e63946' }, 8));
    for (const [x, z, k] of [[0.48, -0.65, '#7fe0b0'], [-0.48, -0.65, '#ffd23f'], [0.5, 0.72, '#ffd23f'], [-0.5, 0.72, '#7fe0b0']] as [number, number, string][]) g.group({ p: [x, 1.17, z] }, q => q.lathe([[0.06, 0], [0.1, 0.03], [0.17, 0.2], [0.15, 0.2], [0.1, 0.08]], { c: k }, 12).torus(0.06, 0.02, { p: [0.18, 0.12, 0], c: k }, undefined, 10).cyl(0.2, 0.2, 0.02, { c: '#ffffff' }, 14));
    return { body: g.build(), leg: leg('metal', 0.6, m, c), hips: [[0.56, 0.58, -0.8], [-0.56, 0.58, -0.8], [0.56, 0.58, 0.8], [-0.56, 0.58, 0.8]], seat: [0, 1.18, 0.02], color: c };
  },
  washer() {
    const g = new Geo(), c = '#f4f1ff', b = '#2f6bff';
    g.box(1.6, 1.2, 1.6, { p: [0, 1.06, 0], c }, 0.12).box(1.64, 0.26, 1.64, { p: [0, 1.6, 0], c: b }, 0.08); g.cyl(0.52, 0.52, 0.06, { p: [0, 1.73, 0], c: INK }, 20).torus(0.54, 0.07, { p: [0, 1.74, 0], r: [Math.PI / 2, 0, 0], c });
    g.torus(0.52, 0.1, { p: [0, 0.98, 0.84], c: b }).cyl(0.48, 0.48, 0.04, { p: [0, 0.98, 0.81], r: [Math.PI / 2, 0, 0], c: '#0b2a6b' }, 22);
    for (let i = 0; i < 3; i++) g.cyl(0.07, 0.07, 0.07, { p: [0.28 + i * 0.2, 1.6, 0.84], r: [Math.PI / 2, 0, 0], c: ['#ff4d2e', '#ffd23f', '#a4e02a'][i], g: 0.6 }, 12); g.box(0.5, 0.13, 0.05, { p: [-0.42, 1.6, 0.83], c: '#9df7ff', g: 0.7 }, 0.02);
    g.tube([[-0.8, 0.8, 0.3], [-1.05, 0.9, 0.5], [-1.0, 1.3, 0.8], [-0.7, 1.75, 0.6]], 0.07, { c: '#8d99ae' });
    const s = new Geo(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; s.sph(0.17, { p: [Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0], s: [1, 0.8, 0.25], c: ['#ff4d2e', '#ffd23f', '#19b5fe', '#ff7eb6', '#a4e02a'][i], g: 0.35 }, 8); }
    return { body: g.build(), leg: leg('peg', 0.5, b, INK), hips: [[0.55, 0.48, -0.55], [-0.55, 0.48, -0.55], [0.55, 0.48, 0.55], [-0.55, 0.48, 0.55]], seat: [0, 1.62, 0], spin: { geo: s.build(), p: [0, 0.98, 0.86], axis: 'z' }, color: b };
  },
};

export interface GhostModel { body: THREE.BufferGeometry; face: THREE.BufferGeometry; hat: THREE.BufferGeometry; scale: number }
/** Sits with its hem at y = 0. The face is a separate piece so it can blink. */
function ghost(id: string, c: string): GhostModel {
  const b = new Geo(), dark = new THREE.Color(c).multiplyScalar(0.72).getHexString();
  const g = new THREE.LatheGeometry([[0.0, 1.28], [0.2, 1.25], [0.36, 1.12], [0.44, 0.9], [0.45, 0.62], [0.5, 0.35], [0.6, 0.12], [0.66, 0.0], [0.5, 0.03], [0, 0.1]].reverse().map(p => new THREE.Vector2(p[0], p[1])), 32), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), k = 1 + Math.max(0, 0.5 - y) * 0.28 * Math.sin(a * 7); pos.setXYZ(i, x * k, y - Math.max(0, 0.2 - y) * 0.5 * (1 + Math.sin(a * 7)), z * k); }
  g.computeVertexNormals(); b.add(g, { c });
  for (const s of [-1, 1]) b.sph(0.16, { p: [s * 0.5, 0.62, -0.18], s: [1.25, 0.7, 0.8], r: [0, 0, s * -0.5], c }, 10).sph(0.12, { p: [s * 0.63, 0.55, -0.32], c }, 8);
  const f = new Geo();
  for (const s of [-1, 1]) f.sph(0.105, { p: [s * 0.15, 0.93, -0.38], s: [0.85, 1.35, 0.5], c: INK }, 10).sph(0.032, { p: [s * 0.15 + 0.03, 0.99, -0.43], c: '#ffffff', g: 1 }, 6);
  f.sph(0.09, { p: [0, 0.71, -0.42], s: [1.1, 1, 0.4], c: INK }, 10).sph(0.05, { p: [0, 0.675, -0.445], s: [1, 0.7, 0.4], c: '#ff5470' }, 8); for (const s of [-1, 1]) f.sph(0.06, { p: [s * 0.3, 0.8, -0.35], s: [1, 0.6, 0.4], c: '#ff8fa3' }, 8);
  const h = new Geo();
  switch (id) {
    case 'boo': h.group({ p: [0, 1.2, 0.02], r: [-0.12, 0, 0.12] }, q => q.dome(0.34, { s: [1, 1.05, 1], c: INK }).cyl(0.5, 0.5, 0.05, { c: INK }, 24).cyl(0.35, 0.35, 0.1, { p: [0, 0.06, 0], c: '#e63946' }, 20)); h.torus(0.14, 0.022, { p: [0.15, 0.93, -0.44], c: GOLD }).ext(poly([[0, 0], [0.2, 0.12], [0.2, -0.12]]), 0.05, { p: [0, 0.52, -0.5], c: '#e63946' }).ext(poly([[0, 0], [-0.2, 0.12], [-0.2, -0.12]]), 0.05, { p: [0, 0.52, -0.5], c: '#e63946' }); break;
    case 'mildew': h.group({ p: [0, 1.12, 0.08], r: [-0.2, 0, 0] }, q => { q.torus(0.33, 0.13, { r: [Math.PI / 2, 0, 0], c: '#ff7eb6' }).torus(0.2, 0.13, { p: [0, 0.17, 0], r: [Math.PI / 2, 0, 0], c: '#ff9ac8' }).sph(0.16, { p: [0, 0.3, 0.02], c: '#ff7eb6' }, 10); }); for (const s of [-1, 1]) h.cyl(0.075, 0.075, 0.26, { p: [s * 0.4, 0.95, 0.05], r: [0, 0, 0.2 * s], c: '#ffd23f' }, 10); h.box(0.3, 0.06, 0.03, { p: [0, 0.86, 0.47], c: '#ffd23f' }, 0.01); break;
    case 'crumb': h.cyl(0.3, 0.32, 0.22, { p: [0, 1.25, 0], c: '#ffffff' }, 18); for (let i = 0; i < 6; i++) h.sph(0.2, { p: [Math.cos(i * 1.047) * 0.22, 1.5, Math.sin(i * 1.047) * 0.22], c: '#ffffff' }, 10); h.sph(0.24, { p: [0, 1.6, 0], c: '#ffffff' }, 10); h.ext(poly([[-0.42, 0.55], [0.42, 0.55], [0.75, -0.5], [0.35, -0.38], [0, -0.55], [-0.35, -0.38], [-0.75, -0.5]]), 0.04, { p: [0, 0.5, 0.52], r: [0.2, 0, 0], c: '#b5179e' }); break;
    case 'waylon': h.group({ p: [0, 1.17, 0.02], r: [-0.1, 0, 0] }, q => { q.lathe([[0.62, 0.12], [0.66, 0.1], [0.4, 0.0], [0.3, 0.02], [0.28, 0.34], [0.18, 0.42], [0, 0.34]], { s: [1.12, 1, 0.92], c: '#8a3410' }, 24).torus(0.3, 0.035, { p: [0, 0.07, 0], r: [Math.PI / 2, 0, 0], c: CREAM }); }); for (const s of [-1, 1]) h.sph(0.13, { p: [s * 0.13, 0.8, -0.44], s: [1.3, 0.55, 0.6], r: [0, 0, s * -0.4], c: '#5a2008' }, 8); h.torus(0.44, 0.08, { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0], c: '#e63946' }).ext(poly([[-0.2, 0.1], [0.2, 0.1], [0, -0.34]]), 0.04, { p: [0, 0.5, 0.52], c: '#e63946' }); break;
    case 'ohm': for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.1 + (i % 3) * 0.12; h.cone(0.1, 0.55, { p: [Math.cos(a) * r, 1.35 + (i % 2) * 0.05, Math.sin(a) * r + 0.05], r: [Math.sin(a) * r * 2.6, 0, -Math.cos(a) * r * 2.6], c: '#ffffff' }, 6); } h.torus(0.42, 0.05, { p: [0, 0.96, 0], r: [Math.PI / 2, 0, 0], c: INK }); for (const s of [-1, 1]) h.torus(0.14, 0.045, { p: [s * 0.16, 0.95, -0.43], c: '#ffd23f' }, undefined, 14); h.ext(poly([[0.02, 0.3], [0.2, 0.3], [0.06, 0.05], [0.2, 0.05], [-0.12, -0.32], [-0.02, -0.02], [-0.16, -0.02]]), 0.03, { p: [0, 0.6, 0.48], c: '#ffd23f', g: 0.8 }); break;
    case 'pip': h.dome(0.4, { p: [0, 1.02, 0.02], c: '#19b5fe' }).torus(0.4, 0.05, { p: [0, 1.02, 0.02], r: [Math.PI / 2, 0, 0], c: '#ffd23f' }).cyl(0.03, 0.03, 0.2, { p: [0, 1.5, 0.02], c: INK }, 6).box(0.8, 0.04, 0.14, { p: [0, 1.6, 0.02], r: [0, 0.5, 0.05], c: '#e63946' }, 0.02).box(0.8, 0.04, 0.14, { p: [0, 1.6, 0.02], r: [0, 2.07, -0.05], c: '#ffd23f' }, 0.02); break;
    case 'drape': h.lathe([[0.3, 0], [0.42, 0.14], [0.36, 0.34], [0.4, 0.48], [0.3, 0.66], [0.3, 0.76], [0, 0.92]], { p: [0, 1.05, 0.06], c: '#fff3dc' }, 14); for (const s of [-1, 1]) for (const y of [0.92, 0.72]) h.sph(0.12, { p: [s * 0.42, y, 0.05], c: '#fff3dc' }, 8); h.cyl(0.2, 0.16, 0.14, { p: [0, 2.0, 0.06], c: GOLD }, 8); for (let i = 0; i < 5; i++) h.cone(0.05, 0.16, { p: [Math.cos(i * 1.257) * 0.17, 2.13, 0.06 + Math.sin(i * 1.257) * 0.17], c: GOLD }, 5); h.torus(0.46, 0.09, { p: [0, 0.52, 0], r: [Math.PI / 2, 0, 0], c: '#ffffff' }, undefined, 12); break;
    case 'grumbles': h.tube([[0, 1.1, 0], [0, 1.45, 0.06], [0.1, 1.68, 0.3], [0.25, 1.5, 0.62]], 0.1, { c: '#2f6bff' }).cone(0.42, 0.62, { p: [0, 1.32, 0.04], r: [0.12, 0, 0], c: '#2f6bff' }).torus(0.38, 0.08, { p: [0, 1.06, 0.01], r: [Math.PI / 2, 0, 0], c: '#ffffff' }).sph(0.14, { p: [0.27, 1.43, 0.68], c: '#ffffff' }, 8); for (const s of [-1, 1]) h.box(0.24, 0.07, 0.07, { p: [s * 0.16, 1.08, -0.42], r: [0, 0, s * 0.42], c: INK }, 0.02); break;
  }
  void dark;
  return { body: b.build(), face: f.build(), hat: h.build(), scale: id === 'pip' ? 0.86 : id === 'grumbles' ? 1.08 : 1 };
}

const memo = new Map<string, unknown>();
const once = <T,>(k: string, f: () => T): T => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k) as T; };
export const rideModel = (id: string) => once('r' + id, RIDE[id]);
export const ghostModel = (id: string, c: string) => once('g' + id, () => ghost(id, c));

export const thing = (id: string): THREE.BufferGeometry => once('t' + id, () => {
  const g = new Geo();
  switch (id) {
    case 'ember': return g.lathe([[0, -0.6], [0.34, -0.42], [0.48, -0.08], [0.34, 0.3], [0.12, 0.62], [0, 0.95]], { c: '#ff4d2e', g: 0.5 }, 8).lathe([[0, -0.5], [0.22, -0.36], [0.26, -0.1], [0, 0.42]], { p: [0, -0.02, 0.32], c: '#ffd23f', g: 1 }, 8).lathe([[0, -0.5], [0.22, -0.36], [0.26, -0.1], [0, 0.42]], { p: [0, -0.02, -0.32], c: '#ffd23f', g: 1 }, 8).build(true);
    case 'tide': return g.lathe([[0, -0.62], [0.36, -0.5], [0.52, -0.16], [0.42, 0.18], [0.16, 0.6], [0, 0.9]], { c: '#19b5fe', g: 0.45 }, 18).tube([[-0.24, -0.2, 0.43], [-0.18, -0.36, 0.4], [0, -0.42, 0.4]], 0.06, { c: '#ffffff', g: 1 }, 8).tube([[0.24, -0.2, -0.43], [0.18, -0.36, -0.4], [0, -0.42, -0.4]], 0.06, { c: '#ffffff', g: 1 }, 8).build();
    case 'bloom': for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.31; g.sph(0.34, { p: [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], s: [1, 1, 0.55], c: '#a4e02a', g: 0.4 }, 12); } return g.sph(0.27, { s: [1, 1, 1], c: '#ff2e88', g: 0.8 }, 12).build();
    case 'void': return g.ico(0.5, { c: '#2a0845', g: 0.2 }).torus(0.78, 0.07, { r: [1.2, 0.3, 0], c: '#c63bff', g: 1 }).torus(0.78, 0.07, { r: [1.9, -0.5, 0], c: '#ff2e88', g: 1 }).sph(0.17, { p: [0, 0, 0.44], c: '#ffffff', g: 1 }, 8).sph(0.17, { p: [0, 0, -0.44], c: '#ffffff', g: 1 }, 8).build();
    case 'halo': return g.torus(0.95, 0.05, { r: [Math.PI / 2, 0, 0], c: '#ffffff', g: 1 }, undefined, 20).build();
    case 'puddle': return g.cyl(1.5, 1.6, 0.05, { p: [0, 0.03, 0], s: [1, 1, 0.9], c: '#a1541b' }, 18).cyl(0.7, 0.7, 0.05, { p: [1.0, 0.03, 0.7], c: '#a1541b' }, 12).cyl(0.6, 0.6, 0.05, { p: [-1.1, 0.03, -0.6], c: '#a1541b' }, 12).cyl(1.0, 1.0, 0.03, { p: [-0.2, 0.06, -0.1], c: '#d98032' }, 14)
      .group({ p: [0.2, 0.32, 0.1], r: [0, 0, 1.9] }, q => q.lathe([[0.1, 0], [0.18, 0.05], [0.4, 0.5], [0.36, 0.5], [0.2, 0.12]], { c: '#ffffff' }, 14).torus(0.15, 0.045, { p: [0.42, 0.28, 0], c: '#ffffff' }, undefined, 12).torus(0.39, 0.02, { p: [0, 0.46, 0], r: [Math.PI / 2, 0, 0], c: '#e63946' })).build();
    case 'mothBody': return g.sph(0.24, { s: [0.8, 0.8, 1.7], c: '#5a1a08' }, 10).sph(0.2, { p: [0, 0.05, -0.42], c: '#ff7a1a', g: 0.6 }, 8).sph(0.07, { p: [0.12, 0.1, -0.56], c: '#fff', g: 1 }, 6).sph(0.07, { p: [-0.12, 0.1, -0.56], c: '#fff', g: 1 }, 6).tube([[0.05, 0.2, -0.5], [0.16, 0.42, -0.66], [0.32, 0.46, -0.7]], 0.02, { c: '#ffd23f', g: 1 }, 6).tube([[-0.05, 0.2, -0.5], [-0.16, 0.42, -0.66], [-0.32, 0.46, -0.7]], 0.02, { c: '#ffd23f', g: 1 }, 6).build();
    case 'wing': { const s = new THREE.Shape(); s.moveTo(0, -0.2); s.bezierCurveTo(0.3, -0.9, 1.1, -0.8, 1.0, -0.2); s.bezierCurveTo(0.95, 0.1, 0.6, 0.1, 0.5, 0.12); s.bezierCurveTo(0.85, 0.3, 0.7, 0.75, 0.35, 0.65); s.bezierCurveTo(0.15, 0.6, 0.05, 0.3, 0, 0.2); s.closePath(); return g.ext(s, 0.03, { r: [Math.PI / 2, 0, 0], c: '#ff4d2e', g: 0.7 }, 0.01).cyl(0.16, 0.16, 0.08, { p: [0.68, 0, -0.35], c: '#ffd23f', g: 1 }, 12).build(); }
    case 'jar': return g.lathe([[1.75, 0], [1.75, 1.7], [1.5, 2.4], [0.9, 2.9], [0, 3.1]], {}, 24).build();
    case 'jarBase': return g.torus(1.75, 0.1, { p: [0, 0.12, 0], r: [Math.PI / 2, 0, 0], c: GOLD, g: 0.3 }, undefined, 28).sph(0.24, { p: [0, 3.25, 0], c: GOLD, g: 0.3 }, 10).tube([[-1.2, 2.2, 0.75], [-1.45, 1.6, 0.85], [-1.5, 0.9, 0.85]], 0.06, { c: '#ffffff', g: 1 }, 8).build();
    case 'cloud': for (const [x, y, z, r] of [[0, 0, 0, 0.75], [0.7, -0.05, 0.1, 0.55], [-0.7, -0.02, 0, 0.58], [0.3, 0.35, 0.1, 0.52], [-0.35, 0.32, -0.1, 0.5], [0.1, -0.1, 0.5, 0.5]]) g.sph(r, { p: [x, y, z], c: '#4a3b6b' }, 12); return g.sph(0.1, { p: [0.22, 0.02, 0.98], c: '#ffd23f', g: 1 }, 6).sph(0.1, { p: [-0.12, 0.02, 0.98], c: '#ffd23f', g: 1 }, 6).build();
    case 'bolt': return g.ext(poly([[0.05, 1], [0.5, 1], [0.15, 0.25], [0.5, 0.25], [-0.3, -1], [-0.02, -0.05], [-0.38, -0.05]]), 0.12, { c: '#ffe14d', g: 1 }).build();
    case 'duck': return g.sph(1.05, { p: [0, 0.85, 0.1], s: [1, 0.78, 1.25], c: '#ffd60a' }, 20).cone(0.5, 0.8, { p: [0, 1.25, 1.25], r: [0.9, 0, 0], c: '#ffd60a' }, 12).sph(0.66, { p: [0, 1.95, -0.55], c: '#ffd60a' }, 18).sph(0.34, { p: [0, 1.82, -1.2], s: [1.15, 0.42, 1], c: '#ff6b1a' }, 12).sph(0.12, { p: [0.36, 2.14, -1.02], c: INK }, 8).sph(0.12, { p: [-0.36, 2.14, -1.02], c: INK }, 8).sph(0.5, { p: [0.92, 1.0, 0.25], s: [0.35, 0.7, 1.2], c: '#ffb700' }, 12).sph(0.5, { p: [-0.92, 1.0, 0.25], s: [0.35, 0.7, 1.2], c: '#ffb700' }, 12).build();
    case 'comet': return g.lathe([[0, -2.0], [0.8, -1.75], [1.5, -1.0], [1.7, -0.1], [1.5, 1.1], [1.0, 2.6], [0.4, 4.4], [0, 5.6]], { r: [Math.PI / 2, 0, 0] }, 14).build(true);
    case 'flame': return g.lathe([[0, 0], [0.26, 0.1], [0.32, 0.4], [0.2, 0.9], [0.1, 1.3]], { r: [Math.PI / 2, 0, 0], c: '#ff4d2e', g: 1 }, 9).lathe([[0.15, 0.9], [0.19, 1.15], [0.12, 1.7], [0, 2.3]], { r: [Math.PI / 2, 0, 0], c: '#ffe14d', g: 1 }, 9).build(true);
    case 'candle': g.cyl(0.42, 0.5, 0.1, { c: GOLD }).cyl(0.07, 0.07, 0.7, { p: [0, 0.35, 0], c: GOLD }, 8).tube([[-0.55, 0.75, 0], [-0.45, 0.4, 0], [0, 0.35, 0], [0.45, 0.4, 0], [0.55, 0.75, 0]], 0.06, { c: GOLD }); for (const x of [-0.55, 0, 0.55]) g.cyl(0.1, 0.1, 0.45, { p: [x, 1.0, 0], c: CREAM }, 10).lathe([[0, -0.15], [0.12, 0], [0, 0.32]], { p: [x, 1.38, 0], c: '#ff9f1c', g: 1 }, 8); return g.build();
    case 'frame': g.torus(2.0, 0.24, { s: [1, 1.18, 1], c: GOLD }, undefined, 30); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.sph(i % 3 ? 0.2 : 0.34, { p: [Math.cos(a) * 2.1, Math.sin(a) * 2.46, 0], c: i % 3 ? BRASS : '#ff3d7f', g: i % 3 ? 0 : 0.5 }, 8); } return g.build();
    case 'ghostie': { const m = ghost('', '#8df5ff'); return new Geo().add(m.body.clone(), { c: '#8df5ff', g: 0.25 }).add(m.face.clone(), { c: INK }).build(); }
    case 'pendulum': return g.cyl(0.12, 0.12, 13, { p: [0, 8, 0], c: BRASS }, 8).cyl(1.5, 1.5, 0.5, { p: [0, 1.7, 0], r: [Math.PI / 2, 0, 0], c: GOLD }, 28).cyl(1.15, 1.15, 0.56, { p: [0, 1.7, 0], r: [Math.PI / 2, 0, 0], c: '#e63946' }, 24).ext(star(8, 0.85, 0.35), 0.62, { p: [0, 1.7, 0], c: CREAM }).build();
    case 'roller-pea': return g.sph(1.5, { c: '#7ac74f' }, 22).torus(1.45, 0.06, { c: '#4f9b2f' }).torus(1.45, 0.06, { r: [0, Math.PI / 2, 0], c: '#4f9b2f' }).build();
    case 'roller-ball': for (let i = 0; i < 6; i++) g.add(new THREE.SphereGeometry(1.5, 6, 14, (i / 6) * 6.283, 1.05), { c: i % 2 ? '#ffffff' : ['#ff2e88', '#00d9ff', '#ffe14d'][i / 2] }); return g.build();
    case 'roller-snow': return g.ico(2, { c: '#ffffff' }, 2).build(true);
    case 'roller-star': return g.ico(1.5, { c: '#ffd60a', g: 0.5 }).ico(1.45, { r: [0.6, 0.5, 0.2], c: '#ff9f1c', g: 0.4 }).build(true);
    case 'roller-gear': for (let i = 0; i < 10; i++) g.box(0.9, 0.5, 0.5, { p: [0, Math.cos(i * 0.628) * 1.5, Math.sin(i * 0.628) * 1.5], r: [i * 0.628, 0, 0], c: '#c8642d' }, 0.05); return g.cyl(1.35, 1.35, 0.8, { r: [0, 0, Math.PI / 2], c: '#e88b45' }, 20).cyl(0.5, 0.5, 1.0, { r: [0, 0, Math.PI / 2], c: '#38f2ff', g: 0.7 }, 12).build();
    case 'stomper-kitchen': return g.cyl(0.18, 0.22, 7, { p: [0, 5.6, 0], c: '#ffb703' }, 10).lathe([[0, 0], [1.3, 0.02], [2.0, 0.5], [2.15, 1.3], [1.95, 1.3], [1.2, 0.5]], { c: '#c9d6df' }, 22).cyl(1.8, 1.8, 0.1, { p: [0, 1.05, 0], c: '#ff5a36' }).build();
    case 'stomper-library': return g.box(3.9, 1.1, 3.0, { p: [0, 0.7, 0], c: '#1fd1b9' }, 0.12).box(3.75, 0.8, 2.9, { p: [0.14, 0.7, 0.1], c: CREAM }, 0.02).box(0.5, 1.16, 3.04, { p: [-1.6, 0.7, 0], c: GOLD }, 0.1).ext(star(6, 0.7, 0.3), 0.1, { p: [0.3, 1.28, 0], r: [-Math.PI / 2, 0, 0], c: GOLD }).cyl(0.06, 0.06, 8, { p: [0, 5.2, 0], c: INK }, 6).build();
    case 'stomper-clockwork': return g.cyl(2.1, 1.9, 1.5, { p: [0, 0.75, 0], c: '#38f2ff' }, 24).cyl(2.2, 2.2, 0.3, { p: [0, 1.4, 0], c: '#ffb238' }, 24).cyl(0.5, 0.5, 8, { p: [0, 5.4, 0], c: '#c8642d' }, 14).build();
    case 'stomper-attic': return g.box(3.4, 2.0, 2.4, { p: [0, 1.0, 0], c: '#b5179e' }, 0.1).cyl(1.2, 1.2, 3.4, { p: [0, 2.0, 0], r: [0, 0, Math.PI / 2], c: '#f72585' }, 20).box(0.7, 0.8, 0.2, { p: [0, 1.7, 1.24], c: GOLD }, 0.05).cyl(0.06, 0.06, 8, { p: [0, 6.5, 0], c: GOLD }, 6).build();
    case 'geyser': return g.lathe([[2.3, 0], [2.0, 0.35], [1.5, 0.4], [1.5, 0.1]], { c: '#ff2e88' }, 22).cyl(1.5, 1.5, 0.05, { p: [0, 0.12, 0], c: '#fff', g: 1 }).build();
    case 'jet': return g.lathe([[0, 1], [0.35, 0.94], [0.5, 0.75], [0.36, 0.5], [0.42, 0.25], [0.6, 0]], { c: '#ffffff', g: 0.7 }, 12).build();
    case 'pillar': return g.lathe([[1.2, 0], [1.1, 0.25], [0.7, 0.35], [0.75, 1.9], [1.05, 2.2], [0.9, 2.5], [0, 3.6]], { c: '#e0115f' }, 14).lathe([[1.1, 2.3], [0.85, 2.9], [0, 3.75]], { p: [0, 0.05, 0], c: '#ffffff' }, 12).build();
    case 'drop0': return g.group({ s: 1.35 }, q => q.box(1.3, 0.3, 1.3, { p: [0, 0.85, 0], c: '#ff8a3c' }).box(1.3, 1.4, 0.25, { p: [0, 1.6, 0.6], c: '#ff8a3c' }).cyl(0.09, 0.07, 0.8, { p: [0.5, 0.4, 0.5], c: '#5a2008' }).cyl(0.09, 0.07, 0.8, { p: [-0.5, 0.4, 0.5], c: '#5a2008' }).cyl(0.09, 0.07, 0.8, { p: [0.5, 0.4, -0.5], c: '#5a2008' }).cyl(0.09, 0.07, 0.8, { p: [-0.5, 0.4, -0.5], c: '#5a2008' })).build();
    case 'drop1': return g.box(2.2, 3.4, 1.4, { p: [0, 1.75, 0], c: '#19b5fe' }, 0.1).box(0.95, 2.9, 0.06, { p: [0.52, 1.75, 0.71], c: '#7fdcff' }, 0.03).box(0.95, 2.9, 0.06, { p: [-0.52, 1.75, 0.71], c: '#7fdcff' }, 0.03).sph(0.1, { p: [0.13, 1.7, 0.8], c: GOLD }, 8).sph(0.1, { p: [-0.13, 1.7, 0.8], c: GOLD }, 8).build();
    case 'drop2': return g.cyl(0.8, 0.9, 0.2, { p: [0, 0.1, 0], c: GOLD }).cyl(0.1, 0.1, 2.6, { p: [0, 1.4, 0], c: GOLD }, 8).cyl(0.6, 1.3, 1.2, { p: [0, 2.9, 0], c: '#ff2e88', g: 0.6 }, 18).build();
    case 'drop3': return g.box(2.8, 1.7, 1.9, { p: [0, 0.9, 0], c: '#b48cff' }, 0.1).box(2.4, 0.42, 0.1, { p: [0, 0.55, 0.95], c: '#7a4ae0' }, 0.05).box(2.4, 0.42, 0.1, { p: [0, 1.1, 0.95], c: '#7a4ae0' }, 0.05).sph(0.1, { p: [0, 0.55, 1.05], c: GOLD }, 6).sph(0.1, { p: [0, 1.1, 1.05], c: GOLD }, 6).build();
    case 'disc': return g.cyl(1, 1, 0.02, {}, 22).build();
    case 'ring': return g.torus(1, 0.09, { r: [Math.PI / 2, 0, 0], g: 1 }, undefined, 28).build();
    case 'puff': return g.ico(1, {}, 1).build();
    case 'shard': return g.ext(star(4, 1, 0.34), 0.24, {}, 0.05).build();
    case 'note': return g.sph(0.45, { p: [-0.2, -0.6, 0], s: [1.2, 0.85, 0.6] }, 8).box(0.14, 1.5, 0.14, { p: [0.26, 0.1, 0] }, 0).box(0.5, 0.3, 0.14, { p: [0.48, 0.75, 0], r: [0, 0, -0.4] }, 0).build();
  }
  throw new Error('No model called ' + id);
});
