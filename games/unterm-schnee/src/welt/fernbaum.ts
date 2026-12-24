import * as T from 'three';
import { stoff } from './glsl.ts';
/** From here on a fir is a picture that always faces the camera; both fade into each other over a few metres. */
export const FERN = [50, 58] as const;
const SICHTEN = 8, KACHEL = [160, 320] as const;
/** Every branch is a bent card of three by five corners. The simpler versions leave corners out: 16, 8, 4 or 2 triangles per card. */
export function zweigStufen(g: T.BufferGeometry): T.BufferGeometry[] {
  const n = g.attributes.position.count / 15, art = (z: number[], s: number[]) => { const l: number[] = []; for (let k = 0; k < n; k++) for (let i = 0; i + 1 < z.length; i++) for (let j = 0; j + 1 < s.length; j++) { const e = k * 15, a = e + z[i] * 3 + s[j], b = e + z[i] * 3 + s[j + 1], c = e + z[i + 1] * 3 + s[j], d = e + z[i + 1] * 3 + s[j + 1]; l.push(a, c, b, b, c, d); } const q = new T.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(l); q.boundingSphere = g.boundingSphere; return q; };
  g.computeBoundingSphere(); return [g, art([0, 2, 4], [0, 1, 2]), art([0, 2, 4], [0, 2]), art([0, 4], [0, 2])];
}
/** The fade of the real fir; the picture does the opposite. */
export const BLENDE = { vorn: 'varying float vFern;', vertex: `vFern = smoothstep(${FERN[0]}., ${FERN[1]}., distance(cameraPosition.xz, instanceMatrix[3].xz));`, kopf: 'varying float vFern;', farbe: 'if (vFern > 0. && hsh(floor(gl_FragCoord.xy)) < vFern) discard;' };
/** Pictures of the three firs from eight sides: colour in one, direction of the surface and depth of the shade in the other. */
export class Fernbaum {
  private farbe!: T.WebGLRenderTarget; private form!: T.WebGLRenderTarget; geo!: T.BufferGeometry[]; mat!: T.MeshStandardMaterial;
  *baue(gl: T.WebGLRenderer, arten: { stamm: T.BufferGeometry; zweige: T.BufferGeometry }[], ast: T.Texture, rinde: T.Texture, licht: string, farbe: string): Generator<void> {
    const B = KACHEL[0] * SICHTEN, H = KACHEL[1] * arten.length, rt = () => { const r = new T.WebGLRenderTarget(B, H, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 4 }); r.texture.anisotropy = 4; return r; }; this.farbe = rt(); this.form = rt();
    const s = new T.Scene(), art = { value: 0 }, m = (map: T.Texture, t: number) => new T.ShaderMaterial({ side: T.DoubleSide, vertexColors: true, uniforms: { map: { value: map }, uArt: art }, vertexShader: 'varying vec2 u; varying vec3 n, c; void main() { u = uv; n = normalMatrix * normal; c = color.rgb; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 u; varying vec3 n, c; uniform sampler2D map; uniform float uArt; void main() { vec4 t = texture2D(map, u); if (t.a < ${t.toFixed(2)}) discard; gl_FragColor = uArt < .5 ? vec4(sqrt(t.rgb * c), 1.) : vec4(normalize(gl_FrontFacing ? n : -n) * .5 + .5, c.r); }` }), am = m(ast, 0.42), rm = m(rinde, 0);
    const zu = [...arten.keys()].map((zeile) => { arten[zeile].zweige.computeBoundingBox(); const b = MASS(arten[zeile].zweige); return { k: new T.OrthographicCamera(-b.r, b.r, b.h, 0, 0.1, 40), z: new T.Mesh(arten[zeile].zweige, am), t: new T.Mesh(arten[zeile].stamm, rm) }; });
    // One row of one picture at a time; the game goes on in between.
    for (const [i, r] of [this.farbe, this.form].entries()) for (const [zeile, { k, z, t }] of zu.entries()) {
      yield; const alt = gl.getRenderTarget(), auto = gl.autoClear, grund = gl.getClearColor(new T.Color()), alpha = gl.getClearAlpha(); gl.autoClear = false; art.value = i; s.add(z, t);
      if (!zeile) { gl.setRenderTarget(r); if (i) gl.setClearColor(new T.Color().setRGB(0.5, 0.7, 0.8), 0.2); else gl.setClearColor(new T.Color().setRGB(0.1, 0.13, 0.13), 0); gl.clear(); r.texture.generateMipmaps = false; }
      for (let v = 0; v < SICHTEN; v++) { const w = (v / SICHTEN) * Math.PI * 2; k.position.set(Math.sin(w) * 20, 0, Math.cos(w) * 20); k.lookAt(0, 0, 0); if (v === SICHTEN - 1 && zeile === arten.length - 1) r.texture.generateMipmaps = true; r.viewport.set(v * KACHEL[0], zeile * KACHEL[1], ...KACHEL); gl.setRenderTarget(r); gl.render(s, k); }
      s.remove(z, t); gl.setRenderTarget(alt); gl.setClearColor(grund, alpha); gl.autoClear = auto;
    }
    am.dispose(); rm.dispose();
    this.geo = arten.map((a, zeile) => { const b = MASS(a.zweige), g = new T.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i), zeile); g.boundingSphere = new T.Sphere(new T.Vector3(0, b.h / 2, 0), Math.hypot(b.h / 2, b.r)); g.setAttribute('mass', new T.BufferAttribute(new Float32Array([b.r * 2, b.h, b.r * 2, b.h, b.r * 2, b.h, b.r * 2, b.h]), 2)); return g; });
    this.mat = stoff(new T.MeshStandardMaterial({ map: this.farbe.texture, alphaTest: 0.4, roughness: 0.82 }), { atem: true, weich: 0.7, uni: { uForm: { value: this.form.texture } }, vorn: `attribute vec2 mass; varying float vFern; varying vec2 vVor;`,
      vertex: `{ vec3 r0 = instanceMatrix[3].xyz; vec2 h = normalize(cameraPosition.xz - r0.xz); vVor = h; w.xyz = r0 + (vec3(h.y, 0., -h.x) * position.x * mass.x + vec3(0., position.y * mass.y, 0.)) * length(instanceMatrix[0].xyz);
        float a = atan(h.x, h.y) - atan(-instanceMatrix[0].z, instanceMatrix[0].x), v = mod(floor(a * ${(SICHTEN / Math.PI / 2).toFixed(6)} + .5), ${SICHTEN}.); vMapUv = vec2((v + clamp(position.x + .5, .012, .988)) / ${SICHTEN}., (uv.y + clamp(position.y, .004, .996)) / ${arten.length}.); vFern = smoothstep(${FERN[0]}., ${FERN[1]}., distance(cameraPosition.xz, r0.xz)); }`,
      kopf: 'varying float vFern; varying vec2 vVor; uniform sampler2D uForm;', farbe: `if (vFern < 1. && hsh(floor(gl_FragCoord.xy)) >= vFern) discard; vec4 fm = texture2D(uForm, vMapUv); float ao = fm.a; diffuseColor.rgb *= diffuseColor.rgb; ${farbe}`,
      normale: '{ vec3 q = normalize(fm.xyz * 2. - 1.); normal = normalize((viewMatrix * vec4(vec3(vVor.y, 0., -vVor.x) * q.x + vec3(0., q.y, 0.) + vec3(vVor.x, 0., vVor.y) * q.z, 0.)).xyz); }', licht });
  }
  dispose() { this.farbe.dispose(); this.form.dispose(); }
}
const MASS = (g: T.BufferGeometry) => { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!; const p = g.attributes.position; let r = 0; for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return { r: r * 1.01, h: b.max.y * 1.02 }; };
