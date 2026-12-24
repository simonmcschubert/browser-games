import * as T from 'three';
import { EIS_Y, FELL, SEE, hoehe, rausch } from '../regeln.ts';
import { huelle, type Auslese } from './auslese.ts';
import { G, HOEHE_M, KARTE_M, SPUR_M, glanz, stoff } from './glsl.ts';
const zufall = (m: T.Matrix4) => { const k = Math.sin(m.elements[12] * 91.7 + m.elements[14] * 37.3) * 4375.85; return k - Math.floor(k); };
let hoehen: Float32Array | null = null;
/** Heights of a square of land, `breit` metres wide with `n` cells a side, plus one more corner all around for the slopes. */
export function* gitter(breit: number, n: number, y: (x: number, z: number) => number): Generator<void, Float32Array> { const k = n + 3, s = breit / n, H = new Float32Array(k * k); for (let j = 0; j < k; j++, j % 24 === 0 && (yield)) for (let i = 0; i < k; i++) H[j * k + i] = y((i - 1) * s - breit / 2, (j - 1) * s - breit / 2); return H; }
/** Heights of the near ground. Two places stand on it, so they are computed once. */
function* messe(): Generator<void, Float32Array> { return (hoehen ??= yield* gitter(260, 288, hoehe)); }
/** Land in FELDER x FELDER square pieces, from the heights of `gitter`. Each has two coarser versions for the distance; a skirt hangs from every edge, so that no gap shows between fine and coarse. */
export function felder(H: Float32Array, BREIT: number, FELDER: number): T.BufferGeometry[] {
  const n = Math.sqrt(H.length), ECKEN = (n - 3) / FELDER, s = BREIT / (n - 3), k = ECKEN + 1, rand: number[] = []; for (let i = 0; i < ECKEN; i++) rand.push(i); for (let i = 0; i < ECKEN; i++) rand.push(i * k + ECKEN); for (let i = ECKEN; i > 0; i--) rand.push(ECKEN * k + i); for (let i = ECKEN; i > 0; i--) rand.push(i * k);
  const index = [1, 2, 4].map((q) => { const l: number[] = []; for (let j = 0; j < ECKEN; j += q) for (let i = 0; i < ECKEN; i += q) { const a = j * k + i, b = a + q, c = a + q * k, d = c + q; l.push(a, c, b, b, c, d); } for (let i = 0; i < rand.length; i += q) { const e = (i + q) % rand.length, a = rand[i], b = rand[e], c = k * k + i, d = k * k + e; l.push(a, b, c, b, d, c); } return new T.BufferAttribute(new Uint16Array(l), 1); });
  const l: T.BufferGeometry[] = []; for (let fz = 0; fz < FELDER; fz++) for (let fx = 0; fx < FELDER; fx++) {
    const g = new T.BufferGeometry(), p = new Float32Array((k * k + rand.length) * 3), N = new Float32Array(p.length), v = new T.Vector3(); for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const e = j * k + i, a = fx * ECKEN + i + 1, b = fz * ECKEN + j + 1, h = b * n + a; p.set([(a - 1) * s - BREIT / 2, H[h], (b - 1) * s - BREIT / 2], e * 3); v.set(H[h - 1] - H[h + 1], 2 * s, H[h - n] - H[h + n]).normalize().toArray(N, e * 3); }
    rand.forEach((e, i) => { const o = (k * k + i) * 3; for (let q = 0; q < 3; q++) { p[o + q] = p[e * 3 + q] - (q === 1 ? 0.9 : 0); N[o + q] = N[e * 3 + q]; } }); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(index[0]); // How far a coarser version is off: the corners it leaves out against the middle of their neighbours.
    const ab = (q: number) => { let f = 0.01; for (let j = 0; j < ECKEN; j += q) for (let i = 0; i < ECKEN; i += q) { const y = (a: number, b: number) => p[((j + b) * k + i + a) * 3 + 1], h = q / 2; f = Math.max(f, Math.abs(y(h, 0) - (y(0, 0) + y(q, 0)) / 2), Math.abs(y(0, h) - (y(0, 0) + y(0, q)) / 2), Math.abs(y(h, h) - (y(q, 0) + y(0, q)) / 2)); } return f; };
    g.userData.stufen = [{ index: index[1], f: ab(2) }, { index: index[2], f: ab(4) }]; l.push(g);
  } return l;
}
/** Snow, lake and grass, plus two hidden pictures: footprints and the light of woken things. */
export class Boden {
  private clear = new T.Color(); private m: T.MeshStandardMaterial; private gras: { x: number; z: number }; private stoffe: { eis: T.Texture; fell: T.Texture };
  o = new T.Group(); private spurRt = new T.WebGLRenderTarget(2048, 2048, { depthBuffer: false }); private spurS = new T.Scene(); /** Slope of the snow picture for wide (xy) and very wide waves (zw), so that the ground reads it twice instead of eight times. */ private gefaelle = new T.WebGLRenderTarget(1024, 1024, { type: T.HalfFloatType, depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 4 }); private spurC: T.OrthographicCamera; private tritt: T.InstancedMesh; private offen: { x: number; z: number; a: number; l: number; b: number; k: number }[] = []; private leer = true;
  private karteRt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, depthBuffer: false }); private karteS = new T.Scene(); private karteC: T.OrthographicCamera; private licht: T.InstancedMesh; private lichter: { x: number; z: number; r: number; c: T.Color; k: number }[] = []; eisLicht = new T.Vector4(0, 0, 0, 0); fellAn = { value: 0 }; private auslese: Auslese; private wer = { value: Array.from({ length: 8 }, () => new T.Vector3(0, 0, -1)) };
  constructor(tex: { sn: T.Texture; sh: T.Texture; eis: T.Texture; fell: T.Texture }, auslese: Auslese, gras: { x: number; z: number } = FELL) { this.auslese = auslese;
    G.uSchneeN.value = tex.sn; G.uSchneeH.value = tex.sh; G.uSpur.value = this.spurRt.texture; G.uKarte.value = this.karteRt.texture;
    this.stoffe = tex; this.gras = gras; this.m = stoff(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0 }), {
      weich: 0.22, vertex: 'w.y += atem(w.xz);', uni: { uGefaelle: { value: this.gefaelle.texture } }, kopf: `uniform sampler2D uGefaelle;
        float spurH(vec2 p) { vec2 u = p / ${SPUR_M.toFixed(1)} + .5; return textureLod(uSpur, vec2(u.x, 1. - u.y), 0.).r; }`, 
      farbe: `float entf = length(cameraPosition - vW); float fd = length(vW.xz - uFell.xy), fk = fd > uFell.z + 4. ? 0. : (1. - smoothstep(uFell.z * .55, uFell.z, fd + (fbm(vW.xz * .5) - .5) * 7.)); float spurT = entf < 60. ? spurH(vW.xz) : 0.;
        diffuseColor.rgb = mix(vec3(.80, .86, .95), vec3(.70, .79, .93), fbm(vW.xz * .13)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .072, .05), fk); diffuseColor.rgb *= 1. - spurT * .38;`,
      normale: `{ vec3 nWe = inverseTransformDirection(normal, viewMatrix); vec2 p = vW.xz; float nahe = exp(-entf * .028), mitt = exp(-entf * .009);
        vec2 flug = vec2(dot(p, vec2(.80, .60)), dot(p, vec2(-.60, .80)));
        p += vec2(.87, .64) * sin(flug.y * .37 + sin(flug.x * .21)) + vec2(.64, -.42) * sin(flug.x * .46);
        vec2 g = (texture2D(uGefaelle, p * .052).xy * .86 * mitt + texture2D(uGefaelle, p * .011).zw * .38);
        vec3 d1 = texture2D(uSchneeN, p * .33).xyz * 2. - 1., d2 = texture2D(uSchneeN, p.yx * 1.1).xyz * 2. - 1.; g -= (d1.xy * .23 + d2.xy * .14) * nahe;
        p = vW.xz; if (entf < 60. && nahe > .01) { float s = .10; g -= vec2(spurH(p + vec2(s, 0.)) - spurH(p - vec2(s, 0.)), spurH(p + vec2(0., s)) - spurH(p - vec2(0., s))) * 1.5 * exp(-entf * .02); }
        nWe = normalize(nWe - vec3(g.x, 0., g.y) * (1. - fk)); normal = normalize((viewMatrix * vec4(nWe, 0.)).xyz); }`,
      licht: `{ vec3 V = richtung(cameraPosition - vW); float gegen = pow(max(dot(-V, uMond), 0.), 3.); outgoingLight += vec3(.016, .028, .048) * gegen * (1. - fk) * uHell; outgoingLight += diffuseColor.rgb * aurora(normalize(vec3(nW.x * .5, .75, -.45 + nW.z * .4))) * .24;
        // Light breaks on the windward crests, with a blue shadow in the troughs.
        vec3 halb = richtung(uMond + V);
        float glanz = pow(max(dot(halb, nW), 0.), 46.);
        float rand = 1. - clamp(dot(V, nW), 0., 1.);
        outgoingLight += vec3(.044, .064, .093) * (glanz * .46 + rand * rand * .13) * (1. - fk) * uHell * (1. - spurT);
        vec3 gl = vec3(0.);
        if (entf < 20.) {
          vec3 licht = entf < 13. ? lampen(vW, nW, .6) : vec3(0.);
          for (int k = 0; k < 2; k++) { float s = k == 0 ? 60. : 30.; vec3 q = vec3(vW.xz * s, 0.), i = floor(q), h = hsh3(i + float(k) * 13.); vec2 f = fract(q.xy) - .5 - (h.xy - .5) * .6; vec3 mn = normalize(vec3(h.x - .5, .75, h.y - .5)); float an = pow(max(dot(reflect(-V, mn), uMond), 0.), 34.); gl += vec3(.75, .88, 1.) * an * (1. - smoothstep(.05, .34, length(f))) * (1. - smoothstep(2., k == 0 ? 9. : 20., entf)) * step(.80, h.z) * 1.6;
            gl += licht * (1. - smoothstep(.05, .3, length(f))) * (1. - smoothstep(3., 13., entf)) * step(.93, h.z) * pow(max(0., sin(dot(V, h * 90.) + h.x * 30.)), 8.) * 3.5;
          }
        }
        outgoingLight += gl * (1. - fk) * (1. - spurT); }`,
    });
    const ortho = (s: number) => { const c = new T.OrthographicCamera(-s / 2, s / 2, s / 2, -s / 2, 0.1, 10); c.position.y = 5; c.up.set(0, 0, -1); c.lookAt(0, 0, 0); return c; }; this.spurC = ortho(SPUR_M); this.karteC = ortho(KARTE_M);
    const q = new T.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2); this.tritt = new T.InstancedMesh(q, new T.ShaderMaterial({ transparent: true, depthTest: false, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: 'varying vec2 u; varying float k; void main() { u = uv * 2. - 1.; k = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; varying float k; void main() { vec2 p = vec2(u.x * (1.26 + .18 * u.y), u.y); float r = length(vec2(p.x, max(abs(p.y) - .32, 0.) * 1.32)); float heel = smoothstep(.08, .18, abs(p.y - .26)); gl_FragColor = vec4((1. - smoothstep(.43, .97, r)) * (.72 + .28 * heel) * k, 0., 0., 1.); }' }), 64); this.tritt.instanceColor = new T.InstancedBufferAttribute(new Float32Array(192), 3); this.tritt.frustumCulled = false; this.spurS.add(this.tritt);
    this.licht = new T.InstancedMesh(q.clone(), new T.ShaderMaterial({ transparent: true, depthTest: false, blending: T.AdditiveBlending, uniforms: { m: { value: glanz() } }, vertexShader: 'varying vec2 u; varying vec3 c; void main() { u = uv * 2. - 1.; c = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; varying vec3 c; void main() { float r = dot(u, u); gl_FragColor = vec4(c * pow(max(0., 1. - r), 2.) / (1. + r * 7.), 1.); }' }), 256); this.licht.instanceColor = new T.InstancedBufferAttribute(new Float32Array(768), 3); this.licht.frustumCulled = false; this.karteS.add(this.licht);
  }
  /** The land itself, piece by piece. */
  *baue(): Generator<void> {
    const m = this.m; for (const g of felder(yield* messe(), 260, 8)) { const o = new T.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 2; huelle(o, 9); this.auslese.nimm(o); this.o.add(o); }
    // The hills behind, in eight pieces. The two overlap a little; the far one lies slightly deeper there.
    for (let a = 0; a < 8; a++) { yield; const g = new T.PlaneGeometry(1, 1, 20, 30), p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { const w = ((a + p.getX(i) + 0.5) / 8) * Math.PI * 2, r = 126 * (1000 / 126) ** (p.getY(i) + 0.5), x = Math.cos(w) * r, z = Math.sin(w) * r, e = 0.6 + r * 0.01; p.setXYZ(i, x, hoehe(x, z) - (r < 190 ? 1.2 * Math.max(0, 1 - (r - 126) / 60) : 0), z); v.set(hoehe(x - e, z) - hoehe(x + e, z), 2 * e, hoehe(x, z - e) - hoehe(x, z + e)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
      const q = g.index!.array as Uint16Array; for (let i = 0; i < q.length; i += 3) { const t = q[i]; q[i] = q[i + 1]; q[i + 1] = t; } const o = new T.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 3; huelle(o, 9); this.o.add(o); }
    this.baueEis(this.stoffe.eis); yield; yield* this.baueFell(this.stoffe.fell, this.gras);
  }
  private baueEis(tex: T.Texture) {
    const g = new T.CircleGeometry(SEE.r + 6, 72); g.rotateX(-Math.PI / 2); const m = stoff(new T.MeshStandardMaterial({ color: '#05080d', roughness: 0.3 }), { vertex: 'w.y += atem(uSee.xy);', uni: { uEis: { value: tex }, uTief: { value: this.eisLicht } }, kopf: 'uniform sampler2D uEis; uniform vec4 uTief;', weich: 0.1,
      licht: `{ vec3 V = richtung(cameraPosition - vW), N = normalize(vec3((texture2D(uSchneeN, vW.xz * .09).xy - .5) * .06, 1.).xzy); vec3 e1 = texture2D(uEis, vW.xz * .055).rgb, e2 = texture2D(uEis, (vW.xz + V.xz / max(V.y, .25) * -.55) * .031 + .37).rgb; float fr = .05 + .95 * pow(1. - clamp(dot(N, V), 0., 1.), 4.2); vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 tief = vec3(.004, .012, .022); float w = exp(-dot(vW.xz + V.xz / max(V.y, .25) * -2.5 - uTief.xy, vW.xz + V.xz / max(V.y, .25) * -2.5 - uTief.xy) / (uTief.z * uTief.z + .01)) * uTief.w; tief += vec3(.068, .56, .57) * w * (.53 + 1.34 * e2.g) + vec3(.9, .7, .35) * pow(max(w, 0.), 4.) * .7;
        vec3 L = lampen(vW, vec3(0., 1., 0.), .8); float r1 = smoothstep(.009, .12, dot(e1, vec3(.33))), r2 = smoothstep(.014, .19, dot(e2, vec3(.33))); vec3 sp = himmel(R); for (int i = 0; i < uLN; i++) if (uKap[i].w > 0.) { vec3 a = uKap[i].xyz - vW, b = vec3(0., 1.2, 0.); float k = clamp(dot(R.xz, a.xz) / max(dot(R.xz, R.xz), .001), 0., 30.); vec3 q = R * k; float dh = length(q.xz - a.xz), y = q.y; sp *= 1. - .92 * (1. - smoothstep(.2, .36, dh)) * (1. - smoothstep(1.5, 1.75, y)); }
        outgoingLight = tief + (r1 * vec3(.55, .75, .85) + r2 * vec3(.16, .26, .32)) * (vec3(.03, .05, .08) * uHell + L * .8 + aurora(vec3(0., .8, -.6)) * .4) + L * vec3(.010, .016, .02) + sp * fr * 1.2;
        for (int i = 0; i < uLN; i++) if (uL[i].w > 0.) { vec3 l = richtung(uL[i].xyz - vW); vec3 rr = normalize(vec3(R.x, R.y * .55, R.z)), ll = normalize(vec3(l.x, l.y * .55, l.z)); outgoingLight += uLC[i] * uL[i].w * pow(max(dot(rr, ll), 0.), 900.) * 2.2 * exp(-distance(uL[i].xyz, vW) * .08); }
        float rand = smoothstep(uSee.z - 9., uSee.z - 3.5, length(vW.xz - uSee.xy));
        float wolke = fbm(vW.xz * .28 + 4.);
        float s = smoothstep(.58, .92, wolke * .85 + (.54 + .46 * e1.r) * rand);
        outgoingLight += vec3(.066,.14,.21) * (r1 + r2 * .39) * (.25 + w + .45 * rand);
        outgoingLight += vec3(.009,.021,.028) * wolke * (.76 + .54 * w);
        outgoingLight += vec3(.021,.036,.055) * (1. - smoothstep(.015,.13,abs(wolke + .49 * rand - .75))) * rand;
        outgoingLight = mix(outgoingLight, vec3(.72, .8, .92) * (vec3(.016, .028, .048) * uHell + L + aurora(vec3(0., .8, -.6)) * .34), s * .85); }` });
    const o = new T.Mesh(g, m); o.position.set(SEE.x, EIS_Y, SEE.z); o.receiveShadow = true; o.renderOrder = 1; huelle(o, 9); this.o.add(o);
  }
  /** Long hair that melts out of the snow and sways with the breath. People think it is grass. */
  private *baueFell(tex: T.Texture, bei: { x: number; z: number }): Generator<void> {
    const n = 21000, halm = (b: number, k: number) => { const g = new T.PlaneGeometry(b, 1, 1, k); g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) * 0.85)); return g; }, formen = [{ geo: halm(0.036, 4), bis: 13, anteil: 1 }, { geo: halm(0.052, 3), bis: 26, anteil: 0.6 }, { geo: halm(0.10, 2), bis: 48, anteil: 0.26 }, { geo: halm(0.20, 1), bis: 999, anteil: 0.11 }];
    const m = stoff(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, side: T.DoubleSide }), { weich: 0.8, uni: { uWer: this.wer, uSchauer: this.fellAn, uFellT: { value: tex } }, vorn: 'uniform vec3 uWer[8]; uniform float uSchauer; varying float vH; varying float vR;',
      vertex: `{ vec2 b = instanceMatrix[3].xz; float h = position.y; vH = h; vR = hsh(b * 7.1); vec2 k = vec2(.5, .86) * (.32 + .30 * (uZug - .5) + .10 * sin(uT * .7 + b.x * .25 + b.y * .18)); k += uWind * (ns(b * .22 - uWind * uT * .9) - .4) * .35; for (int i = 0; i < 8; i++) if (uWer[i].z >= 0.) { vec2 d = b - uWer[i].xy; float e = length(d); k += d / max(e, .1) * (1. - smoothstep(.2, 2.1, e)) * 1.1; } k += uSchauer * vec2(sin(uT * 31. + b.x * 2.), cos(uT * 27. + b.y * 2.)) * .22; float s = h * h * instanceMatrix[1].y; w.xz += k * s; w.y -= dot(k, k) * s * .34; w.y += atem(b); }`,
      kopf: 'varying float vH; varying float vR; uniform sampler2D uFellT;', farbe: 'diffuseColor.rgb = mix(vec3(.050, .030, .018), vec3(.30, .20, .125) * (.6 + vR * .8), vH); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .68, .76), smoothstep(.80, 1., vH) * .55);', normale: 'normal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .75));', licht: 'outgoingLight += diffuseColor.rgb * (vec3(.03, .045, .07) * uHell * pow(max(dot(normalize(vW - cameraPosition), uMond), 0.), 2.) * 4. * vH);' });
    const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), Y = new T.Vector3(0, 1, 0), stuecke = new Map<string, T.Matrix4[]>(); let k = 0; for (let i = 0; k < n && i < n * 4; i++) { if (i % 5000 === 4999) yield; const a = i * 2.39996, r = Math.sqrt(i / (n * 1.25)) * FELL.r, x = FELL.x + Math.cos(a) * r + rausch(i * 0.7, 3) * 0.2, z = FELL.z + Math.sin(a) * r + rausch(i * 0.7, 9) * 0.2, rand = 1 - r / FELL.r + rausch(x * 0.5, z * 0.5) * 0.28; if (rand < 0.05) continue; const h = (0.45 + 0.75 * Math.min(1, rand * 2.2)) * (0.75 + rausch(i * 3.1, 1) * 0.3), X = x - FELL.x + bei.x, Z = z - FELL.z + bei.z, o = Math.floor(X / 5) + ',' + Math.floor(Z / 5); if (!stuecke.has(o)) stuecke.set(o, []); stuecke.get(o)!.push(M.compose(P.set(X, hoehe(X, Z) - 0.05, Z), Q.setFromAxisAngle(Y, a * 3), S.set(1.1, h, 1)).clone()); k++; }
    // Patches of grass: fewer and wider blades, the further away they stand.
    yield; for (const l of stuecke.values()) { l.sort((a, b) => zufall(a) - zufall(b)); const im = new T.InstancedMesh(formen[0].geo, m, l.length); l.forEach((q, i) => im.setMatrixAt(i, q)); im.computeBoundingSphere(); im.boundingSphere!.radius += 2 + 7; im.receiveShadow = true; this.auslese.teppich(im, formen, 9); this.o.add(im); }
  }
  private hang = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { h: G.uSchneeH }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D h; float q(float x, float y) { return texture2D(h, u + vec2(x, y)).r; } void main() { gl_FragColor = vec4(q(.0182, 0.) - q(-.0182, 0.), q(0., .0182) - q(0., -.0182), q(.0242, 0.) - q(-.0242, 0.), q(0., .0242) - q(0., -.0242)); }' })); get nebenher(): [T.Object3D, T.Camera][] { return [[this.spurS, this.spurC], [this.karteS, this.karteC], [this.hang, new T.Camera()]]; }
  private neige(gl: T.WebGLRenderer) { const o = this.hang; o.frustumCulled = false; gl.setRenderTarget(this.gefaelle); gl.render(o, new T.Camera()); o.material.dispose(); o.geometry.dispose(); }
  dispose() { this.gefaelle.dispose(); this.spurRt.dispose(); this.karteRt.dispose(); }
  stapfe(x: number, z: number, a: number, l = 0.52, b = 0.3, k = 1) { if (this.offen.length < 64) this.offen.push({ x, z, a, l, b, k }); }
  leuchte(l: { x: number; z: number; r: number; c: T.Color; k: number }[]) { this.lichter = l; }
  leute(p: { x: number; z: number }[]) { this.wer.value.forEach((v, i) => { if (p[i]) v.set(p[i].x, p[i].z, 0); else v.z = -1; }); }
  zeichne(gl: T.WebGLRenderer) {
    gl.getClearColor(this.clear); const alpha = gl.getClearAlpha();
    const alt = gl.getRenderTarget(), auto = gl.autoClear, M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0); gl.autoClear = false;
    if (this.offen.length || this.leer) { gl.setRenderTarget(this.spurRt); if (this.leer) { gl.setClearColor(0, 1); gl.clear(); this.leer = false; this.neige(gl); gl.setRenderTarget(this.spurRt); } this.offen.forEach((s, i) => { this.tritt.setMatrixAt(i, M.compose(new T.Vector3(s.x, 0, s.z), Q.setFromAxisAngle(Y, s.a), new T.Vector3(s.b, 1, s.l))); this.tritt.instanceColor!.setX(i, s.k); }); this.tritt.count = this.offen.length; this.tritt.instanceMatrix.needsUpdate = true; this.tritt.instanceColor!.needsUpdate = true; gl.render(this.spurS, this.spurC); this.offen = []; }
    gl.setRenderTarget(this.karteRt); gl.setClearColor(0, 1); gl.clear(); const l = this.lichter.slice(0, 256); l.forEach((s, i) => { this.licht.setMatrixAt(i, M.makeScale(s.r * 2, 1, s.r * 2).setPosition(s.x, 0, s.z)); this.licht.instanceColor!.setXYZ(i, s.c.r * s.k, s.c.g * s.k, s.c.b * s.k); }); this.licht.count = l.length; this.licht.instanceMatrix.needsUpdate = true; this.licht.instanceColor!.needsUpdate = true; if (l.length) gl.render(this.karteS, this.karteC); gl.setRenderTarget(alt); gl.setClearColor(this.clear, alpha); gl.autoClear = auto;
  }
}
export const HOEHE = HOEHE_M;
