import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { FARBEN, stufe, type VomHandy } from '../regeln.ts';
import { Fenster } from '../raetsel.ts';
import { FensterBild } from './stueckwerk.ts';
import { G, GLSL, stoff } from './glsl.ts';
import { GOLD, V, misch, type Ort, type Person, type Schein, type Setz, type Welt } from './welt.ts';
const RAD = Math.PI / 180, GLUT = new T.Color('#ff5a1c'), FUNKE = new T.Color('#ffb45a');
/** Directions of the three chapels: right, left, behind the heart. The nine windows stand between them. */
export const KAPELLEN = [60, 300, 180].map((a) => a * RAD), FENSTER = [0, 30, 90, 120, 150, 210, 240, 270, 330].map((a) => a * RAD);
/** Which windows wake with which coal, and which of the six pictures each one shows. */
const WECKT = [[1, 2, 3], [7, 8, 6], [4, 5, 0]], MOTIV = [0, 1, 3, 2, 4, 5, 2, 3, 4], ANFANG = 54.5, HERD = 6.2, KREIS_R = 13;
interface Kohle { o: T.Mesh; a: number; s: number; k: { value: number }; z: 'kalt' | 'taut' | 'rollt' | 'faellt' | 'weg'; t: number; v: number; q: T.Quaternion; klang: boolean }
interface Station { x: number; z: number; wer: Person; an: number }
/** Place 5: a frozen furnace as tall as a cathedral. Three coals bring it back, then everybody stands around it. */
export class Herz implements Ort {
  static bilder = ['eisen', 'eisen-normal', 'knochen', 'knochen-normal', 'hallenstein', 'hallenstein-normal', 'platten', 'platten-normal', 'kohle', 'kohle-normal', 'herzglas', 'glut', 'buntglas']; static modelle = ['herz', 'halle', 'kohle'];
  szene = new T.Scene(); hart: { x: number; z: number; r: number }[] = [{ x: 0, z: 0, r: 5.6 }]; schneefall = 0.5; kohlen: Kohle[] = []; stationen: Station[] = []; rollt = 0; private w: Welt; private fw = { value: FENSTER.map((a, i) => new T.Vector4(Math.sin(a), Math.cos(a), 0, MOTIV[i])) }; private fz = FENSTER.map(() => 0); private rohr = { value: new T.Vector3() }; private rz = [0, 0, 0]; private rinne = { value: new T.Vector3() }; private stat = { value: Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0)) }; private statF = { value: Array.from({ length: 8 }, () => new T.Color()) }; private koerper!: T.Object3D; private glut = 0; private flug = -1; private schlagT = 4; private hoch = 0; private blick = 0; private spaeter: { t: number; f: () => void }[] = []; private strahlK = { value: 1 };
  constructor(w: Welt, m: Record<string, T.Object3D>) {
    this.w = w; const x = w.tex, alles = new T.Group(); this.szene.add(alles); for (const n of ['eisen', 'knochen', 'hallenstein', 'platten', 'kohle', 'herzglas', 'glut']) for (const q of [n, n + '-normal']) if (x[q]) x[q].wrapS = x[q].wrapT = T.RepeatWrapping;
    x.buntglas.wrapS = x.buntglas.wrapT = T.ClampToEdgeWrapping;
    this.szene.add(new T.HemisphereLight('#7f9bc8', '#26202a', 0.34)); const oben = new T.DirectionalLight('#9db8e6', 0.32); oben.position.set(0.25, 1, 0.35); this.szene.add(oben);
    const uni = { uFw: this.fw, uRohr: this.rohr, uRinne: this.rinne, uBunt: { value: x.buntglas }, uGluT: { value: x.glut }, uHerzT: { value: x.herzglas }, uStr: this.strahlK }, frost = (k: string) => `{ float eis = smoothstep(.42, .75, fbm(vW.xz * .7 + vW.y * .55) + ${k} * .22) * (1. - smoothstep(.05, .55, uGlut + herz(vW, nW).r * .5)); outgoingLight = mix(outgoingLight, vec3(.55, .68, .86) * (vec3(.035, .050, .082) * (.45 + .55 * max(nW.y, 0.)) + lampen(vW, nW, .5)), eis * .62); }`;
    const st = (o: T.MeshStandardMaterialParameters, s: Parameters<typeof stoff>[1]) => stoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o }), { schatten: true, weich: 0.35, uni, kopf: 'uniform vec4 uFw[9]; uniform vec3 uRohr, uRinne; uniform float uStr; uniform sampler2D uBunt, uGluT, uHerzT;', ...s });
    const rand = 'vec3 V = richtung(cameraPosition - vW); float rim = pow(1. - clamp(dot(nW, V), 0., 1.), 3.); outgoingLight += himmelWeich(reflect(-V, nW)) * rim * 1.6 * vColor.r;';
    const eisen = st({ map: x.eisen, normalMap: x['eisen-normal'], metalness: 0.35, roughness: 0.5 }, { farbe: 'diffuseColor.rgb = diffuseColor.rgb * .9 + .012 * vColor.r;', licht: `{ ${rand} vec3 L = richtung(vec3(0., 3., 0.) - vW), H = richtung(L + V); outgoingLight += vec3(1., .36, .09) * uGlut * exp(-max(vW.y - 6., 0.) * .10) * (.10 + pow(max(dot(nW, H), 0.), 14.)) * .55 * vColor.r; ${frost('nW.y')} }` });
    const knochen = st({ map: x.knochen, normalMap: x['knochen-normal'] }, { farbe: 'diffuseColor.rgb *= vec3(.80, .78, .80);', licht: `{ ${rand} ${frost('(nW.y + .3)')} float g = vColor.g, ader = pow(max(1. - abs(sin(vMapUv.x * 9. + fbm(vMapUv * vec2(2., 3.)) * 5.)), 0.), 22.); outgoingLight += vec3(1., .46, .12) * ader * smoothstep(g - .05, g + .05, uStr - 1.) * (.35 + .65 * pow(.5 + .5 * sin(g * 22. - uT * 5.), 4.)) * 1.3; }` });
    const stein = st({ map: x.hallenstein, normalMap: x['hallenstein-normal'] }, { farbe: `float hoch = smoothstep(0., 14., vW.y);
      diffuseColor.rgb *= mix(vec3(.38, .41, .51), vec3(.72, .79, .93), hoch);
      diffuseColor.rgb *= .81 + .31 * vColor.r;`, licht: `{ ${rand} ${frost('nW.y')} for (int i = 0; i < 9; i++) { float an = uFw[i].z; if (an < .01) continue; vec2 q = vW.xz - uFw[i].xy * 60.; float d = length(vec3(q, max(0., abs(vW.y - 21.) - 13.))); if (d > 14.) continue; outgoingLight += diffuseColor.rgb * textureLod(uBunt, vec2((uFw[i].w + .5) / 6., clamp((vW.y - 6.) / 30., .05, .95)), 7.).rgb * an * exp(-d * .22) * 1.5; } }` });
    const kupfer = st({ map: x.eisen, normalMap: x['eisen-normal'], color: '#ffffff', metalness: 0.4, roughness: 0.42 }, { farbe: 'diffuseColor.rgb = (diffuseColor.rgb * 1.3 + .05 * vColor.r) * vec3(1.25, .62, .38);', licht: `{ ${rand} float i = floor(vColor.b * 2.999), p = i < .5 ? uRohr.x : i < 1.5 ? uRohr.y : uRohr.z, g = vColor.g, an = smoothstep(g - .01, g + .04, p), kopf = an * exp(-max(p - g, 0.) * 14.) * step(p, 1.25), welle = pow(.5 + .5 * sin(g * 16. - uT * 5.2 + vColor.b * 30.), 8.) * an; outgoingLight += vec3(1., .40, .10) * (kopf * 1.6 + welle * (.10 + .95 * smoothstep(.7, 1.2, uGlut)) + an * (.02 + uSchlag * .05)) * (.10 + .90 * pow(max(dot(nW, V), 0.), 2.2)) * vColor.r + vec3(1., .55, .25) * pow(max(dot(nW, normalize(richtung(vec3(0., 20., 0.) - vW) + V)), 0.), 10.) * uGlut * .16; ${frost('nW.y')} }` });
    const glas = st({ map: x.herzglas, roughness: 0.2 }, { licht: `{ ${rand} vec3 t = texture2D(uHerzT, vMapUv * .7).rgb, t2 = texture2D(uHerzT, vMapUv * .31 + vec2(uT * .004, -uT * .011)).rgb; float g = vColor.g, voll = smoothstep(g - .22, g + .10, uGlut * 1.75), h = dot(t, vec3(.45, .4, .15)) * .7 + dot(t2, vec3(.4)) * .6; vec3 f = mix(vec3(.85, .06, .012), vec3(1., .52, .13), clamp(h * voll * (.6 + uGlut), 0., 1.)); outgoingLight = diffuseColor.rgb * .05 + himmelWeich(reflect(-V, nW)) * (.25 + rim); outgoingLight += f * (voll * h * (.9 + 1.3 * uSchlag + uGlut * 1.3) + h * exp(-g * 5.5) * (.16 + .9 * uSchlag) * (1. - voll)) * 1.25; }` });
    const glut = st({ map: x.glut }, { licht: 'vec3 g1 = texture2D(uGluT, vW.xz * .16 + uT * .006).rgb, g2 = texture2D(uGluT, vW.zx * .11 - uT * .005).rgb; outgoingLight = diffuseColor.rgb * .04 + g1 * g2 * vec3(1., .8, .6) * (.10 + 1.7 * uGlut) * (1. + uSchlag * .6);' });
    const platten = st({ map: x.platten, normalMap: x['platten-normal'], roughness: 0.6 }, { farbe: 'diffuseColor.rgb = texture2D(map, vW.xz * .085).rgb * vec3(.62, .64, .74) * vColor.r;', licht: `{ ${rand}
      // The nave is paved in rings. Dark joints and worn gilt bands pick up the
      // light from the windows. The pattern falls away before it can shimmer.
      float radius = length(vW.xz);
      float detail = 1. - smoothstep(13., 39., distance(cameraPosition, vW));
      float a = winkel(vW.x, vW.z) * 9.54929659;
      float joint = min(abs(fract(radius * .33333333 + .5) - .5) * 3.,
                        abs(fract(a + .5) - .5) * radius * .10471976);
      float ice = smoothstep(.41, .70, fbm(vW.xz * .35)) * (1. - smoothstep(.05, .6, uGlut + herz(vW, nW).r * .4));
      outgoingLight = mix(outgoingLight, vec3(.55, .68, .86) * (vec3(.028, .042, .070) + lampen(vW, nW, .4)), ice * .52);
      float cut = 1. - smoothstep(.004, .031, joint);
      outgoingLight *= 1. - cut * .52 * detail;
      float band = abs(abs(radius - 13.) - .66);
      float gold = (1. - smoothstep(.035,.087,band)) * (.24 + vColor.r * .76);
      outgoingLight += vec3(.28,.136,.04) * gold * (.52 + uGlut + rim) * (.36 + detail * .64);
      for (int i = 0; i < 9; i++) { float an = uFw[i].z; if (an < .01) continue; vec2 d = uFw[i].xy; float l = 60. - dot(vW.xz, d), t = dot(vW.xz, vec2(d.y, -d.x)), v = (l * .62 - 6.) / 30., u = t / 9. + .5; if (u < 0. || u > 1. || v < 0. || v > 1.) continue; float r = smoothstep(0., .06, u) * (1. - smoothstep(.94, 1., u)) * smoothstep(0., .03, v) * (1. - smoothstep(.9, 1., v)); vec3 b = textureLod(uBunt, vec2((uFw[i].w + mix(.02, .98, u)) / 6., v), 2.2).rgb; outgoingLight += b * b * an * r * (.35 + .65 * diffuseColor.g * 6.) * .42; } }` });
    const rinne = st({ map: x.platten, normalMap: x['platten-normal'], roughness: .6 }, {
      farbe: 'diffuseColor.rgb = texture2D(map, vW.xz * .085).rgb * vec3(.62, .64, .74) * vColor.r;',
      licht: `{
      // Follow the model UVs across the channel, including the one crossing +/- pi.
      float r = length(vW.xz), side = abs(vMapUv.x - .5) * 2.;
      float w = vW.z < 0. ? uRinne.z : vW.x > 0. ? uRinne.x : uRinne.y;
      float warm = smoothstep(w - 1.5, w + 1., r);
      vec2 uv = vec2(vMapUv.x * 1.4, r * .19);
      vec3 g = texture2D(uGluT, uv).rgb, fleck = texture2D(uGluT, vW.xz * .23).rgb;
      float lip = smoothstep(.60, .98, side + (fleck.r - .5) * .19);
      float pulse = .63 + .43 * pow(.5 + .5 * sin(r * .55 + uT * 2.2), 5.) + uSchlag * .6;
      float floorHeat = warm * pulse * (1. - lip);
      outgoingLight *= .43 + .57 * lip;
      outgoingLight += (g * fleck * vec3(1., .81, .58) + vec3(.043, .006, .001)) * floorHeat;
      outgoingLight += vec3(.37, .070, .009) * floorHeat * smoothstep(.36, .86, side) * (1. + 2. * g.r);
      // Hammered brass, divided into blocks with a bright chamfer facing the fire.
      float edge = side + (fleck.r - .5) * .015;
      float brass = smoothstep(.74,.82,edge) * (1. - smoothstep(.97,1.,edge));
      float joint = smoothstep(.018, .05, abs(fract(r * .67) - .5));
      float bevel = exp(-quadrat((edge - .93) * 61.));
      vec3 cold = vec3(.047, .035, .034) + vec3(.15, .12, .09) * bevel;
      vec3 hot = vec3(.28, .075, .018) + vec3(1., .53, .15) * (.8 * bevel + .19 * g.r);
      outgoingLight = mix(outgoingLight, (cold + hot * warm) * (.70 + .55 * fleck.r) * (.22 + .78 * joint), brass);
      float ground = quadrat(r - min(w, 54.5)) + quadrat(2.6 * side);
      outgoingLight *= .12 + .88 * smoothstep(.16, 5., ground);
    }` });
    const mats: Record<string, T.Material> = { eisen, knochen, stein, kupfer, glas, glut, platten, rinne };
    const lege = (o: T.Object3D, winkel: number[]) => o.traverse((q) => { const e = q as T.Mesh; if (!e.isMesh || (e.material as T.Material).name === 'buntglas') return; const im = new T.InstancedMesh(e.geometry, mats[(e.material as T.Material).name] ?? stein, winkel.length); winkel.forEach((a, i) => im.setMatrixAt(i, new T.Matrix4().makeRotationY(a))); im.frustumCulled = false; alles.add(im); });
    const ha = (n: string) => m.halle.getObjectByName(n)!; lege(ha('rippe'), Array.from({ length: 12 }, (_, i) => (15 + i * 30) * RAD)); lege(ha('wand'), FENSTER); lege(ha('fenster'), FENSTER); lege(ha('kapelle'), KAPELLEN); lege(ha('boden'), [Math.PI]);
    // Keep the atlas’s thin gold frame behind the stone sill, even at grazing angles.
    ha('fenster').traverse((q) => { const e = q as T.Mesh; if (!e.isMesh || (e.material as T.Material).name !== 'buntglas') return; const g = e.geometry; if (!g.attributes.color) g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); FENSTER.forEach((a, i) => { const s = stoff(new T.MeshStandardMaterial({ color: '#000', map: x.buntglas, vertexColors: true, side: T.DoubleSide }), { schatten: true, uni: { ...uni, uIch: { value: this.fw.value[i] } }, kopf: 'uniform vec4 uIch; uniform sampler2D uBunt;', licht: '{ vec3 b = texture2D(uBunt, vec2((uIch.w + mix(.022, .978, clamp(vMapUv.x, 0., 1.))) / 6., mix(.035, .985, clamp(vMapUv.y, 0., 1.)))).rgb * smoothstep(0., .018, vMapUv.y); float an = smoothstep(0., .25, uIch.z * 1.25 - vMapUv.y); outgoingLight = b * vec3(.020, .032, .060) + b * b * an * (2.1 + .5 * uSchlag * uGlut); }' }); const o = new T.Mesh(g, s); o.rotation.y = a; o.frustumCulled = false; alles.add(o); }); });
    const h = m.herz.clone(true); h.rotation.y = Math.PI; h.traverse((q) => { const e = q as T.Mesh; if (e.isMesh) { e.material = mats[(e.material as T.Material).name] ?? eisen; e.frustumCulled = false; } }); this.koerper = h.getObjectByName('koerper')!; this.koerper.position.y -= .55; alles.add(h);
    KAPELLEN.forEach((a, i) => { const k = { value: 0 }, g = (m.kohle.getObjectByName('kohle_' + (i + 1)) as T.Mesh).geometry, o = new T.Mesh(g, st({ map: x.kohle, normalMap: x['kohle-normal'], roughness: 0.55 }, { uni: { ...uni, uK: k }, vorn: 'varying vec3 vRad;', vertex: 'vRad = mat3(modelMatrix) * position;', kopf: 'uniform float uK; uniform sampler2D uGluT; varying vec3 vRad;', farbe: 'diffuseColor.rgb *= .85;', licht: `{
      ${rand}
      vec3 radial = richtung(vRad);
      vec3 g = texture2D(uGluT, vMapUv * 1.7).rgb;
      float tief = smoothstep(.07, .97, vColor.g + (g.r - .5) * .11);
      float eis = smoothstep(.37, .64, fbm(vMapUv * 4.1) + nW.y * .16) * (1. - smoothstep(.0, .6, uK));
      outgoingLight = mix(outgoingLight, vec3(.59, .73, .94) * (vec3(.05, .07, .11) + lampen(vW, nW, .5)), eis * .72);
      float fl = .87 + .13 * sin(uT * 4. + vMapUv.x * 20.);
      float facing = smoothstep(0., .95, dot(radial, V)), base = smoothstep(-1.9, .8, vRad.y);
      float facet = clamp(dot(nW, vec3(-.6,.72,.35)) * .55 + .45, 0., 1.);
      float crust = (.16 + .84 * facing) * (.25 + .75 * base) * (.5 + .7 * facet);
      vec3 split = mix(vec3(1.,.112,.014), vec3(1.,.61,.14), tief * tief * (.25 + .75 * g.r));
      outgoingLight = outgoingLight * (.32 + .68 * base) * (1. - .43 * uK) + vec3(.045, .011, .004) * uK * crust;
      outgoingLight += vec3(.082,.106,.166) * facet * (1. - facing) * base * vColor.r;
      outgoingLight += vec3(1.,.13,.027) * tief * (.06 + .15 * uSchlag + .10 * quadrat(sin(uT * .7)));
      outgoingLight += (split * tief * (1.4 + 2.5 * crust) * (.58 + .84 * g.r)
        + vec3(1.,.48,.21) * g * g * (.64 * crust + .018)
        + vec3(.34,.046,.006) * smoothstep(.018,.28,vColor.g) * (.3 + g.r)) * uK * uK * fl;
    }` })); o.frustumCulled = false; alles.add(o); this.kohlen.push({ o, a, s: ANFANG, k, z: 'kalt', t: 0, v: 0, q: new T.Quaternion(), klang: false }); });
    this.bild = new FensterBild(x.buntglas); this.szene.add(this.bild.o); this.baueSpiegel(alles, uni); this.baueStrahlen(alles, x.buntglas); this.baueFlammen(alles);
    const kuppel = new T.Mesh(new T.SphereGeometry(900, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { ...G }, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = vec4(p.xy, 0., p.w); }', fragmentShader: `varying vec3 vD; ${GLSL} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(nebel(himmelWeich(d) * .7, cameraPosition + d * 160., cameraPosition), 1.); }` })); kuppel.frustumCulled = false; kuppel.renderOrder = -10; this.szene.add(kuppel);
  }
  /** The floor is polished by age: a soft mirror lies over the slabs, and in it the circles of light. */
  private spiegel!: T.WebGLRenderTarget;
  private baueSpiegel(o: T.Object3D, uni: Record<string, { value: any }>) {
    const gr = this.w.leicht ? 256 : 1024, g = new T.CircleGeometry(57.5, 96), r = new Reflector(g, { textureWidth: Math.round(gr * 1.78), textureHeight: gr, multisample: this.w.leicht ? 0 : 4, clipBias: 0.0001, shader: { name: 'halle', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: 'uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW; void main() { vU = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec4 vU; varying vec3 vW; uniform sampler2D tDiffuse, uPl, uPn; uniform vec4 uStat[8]; uniform vec3 uStatF[8]; ${GLSL}
      void main() { vec3 V = richtung(cameraPosition - vW); float e = distance(cameraPosition, vW), r0 = length(vW.xz); vec2 n = texture2D(uPn, vW.xz * .085).xy * 2. - 1.; float gl = texture2D(uPl, vW.xz * .085).g; vec4 u = vU; u.w = max(u.w, .001); u.xy += n * .035 * u.w; vec2 b = vec2(.0035, .006) * u.w; vec3 sp = texture2DProj(tDiffuse, u).rgb * .34 + (texture2DProj(tDiffuse, u + vec4(b.x, b.y, 0., 0.)).rgb + texture2DProj(tDiffuse, u + vec4(-b.x, b.y * 2., 0., 0.)).rgb + texture2DProj(tDiffuse, u + vec4(b.x * .5, -b.y, 0., 0.)).rgb) * .22;
        float fr = .10 + .62 * pow(1. - clamp(V.y, 0., 1.), 3.), k = 1.; for (int i = 0; i < 3; i++) { float w = i == 0 ? 1.0472 : i == 1 ? -1.0472 : 3.14159; vec2 d = vec2(sin(w), cos(w)); if (dot(vW.xz, d) > 0.) k *= smoothstep(1.9, 2.15, abs(dot(vW.xz, vec2(d.y, -d.x)))); } k *= smoothstep(4.6, 5.4, r0);
        vec3 c = sp * fr * k * (.55 + .8 * smoothstep(.02, .20, gl));
        for (int i = 0; i < 8; i++) { if (uStat[i].w <= 0.) continue; vec2 q = vW.xz - uStat[i].xy; float d = length(q), an = uStat[i].z, p = .55 + .45 * sin(uT * 2.4 + float(i)); vec3 f = uStatF[i]; float ring = exp(-quadrat((d - 1.35) * 7.)) * (.7 + .5 * p) + exp(-quadrat((d - 1.0) * 12.)) * .3; ring += exp(-d * d * .55) * (.10 + .55 * an); c = mix(c, c * .25, exp(-d * d * .22) * uStat[i].w); c += f * ring * uStat[i].w * (1.5 + 1.6 * an);
          vec2 z = -normalize(uStat[i].xy); float l = dot(q, z), s = abs(dot(q, vec2(z.y, -z.x))); if (l > 0. && l < 8.) c += f * an * exp(-s * s * 9.) * (.35 + .65 * pow(.5 + .5 * sin(l * 2.2 - uT * 7.), 3.)); }
        gl_FragColor = vec4(c * exp(-e * .006), 1.); }` } as any });
    const m = r.material as T.ShaderMaterial; Object.assign(m.uniforms, G, { uPl: { value: this.w.tex.platten }, uPn: { value: this.w.tex['platten-normal'] }, uStat: this.stat, uStatF: this.statF }); m.transparent = true; m.blending = T.AdditiveBlending; m.depthWrite = false; r.rotation.x = -Math.PI / 2; r.position.y = 0.082; // The raised stones reach 0.055.
    r.renderOrder = 1; o.add(r); this.spiegel = r.getRenderTarget(); void uni;
  }
  /** Coloured light falling from the windows through the misty air. */
  private baueStrahlen(o: T.Object3D, tex: T.Texture) {
    const L = this.w.leicht ? 4 : 11, H = 8, p: number[] = [], d: number[] = [], ix: number[] = []; for (let j = 0; j < L; j++) { const u = (j + 0.5) / L, b = p.length / 3; for (let v = 0; v <= H; v++) for (let s = 0; s <= 1; s++) { const y0 = 6 + (30 * v) / H; p.push((u - 0.5) * 9, y0 * (1 - s), 59.4 - (s * y0) / 0.62); d.push(u, v / H, s); } for (let v = 0; v < H; v++) { const a = b + v * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('d', new T.Float32BufferAttribute(d, 3)); g.setIndex(ix);
    const im = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { ...G, uBunt: { value: tex }, uFw: this.fw }, vertexShader: 'attribute vec3 d; uniform vec4 uFw[9]; varying vec3 vd, vW; varying vec2 vF; void main() { vd = d; vF = uFw[gl_InstanceID].zw; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying vec3 vd, vW; varying vec2 vF; uniform sampler2D uBunt; ${GLSL} void main() { if (vF.x < .01) discard; vec3 b = textureLod(uBunt, vec2((vF.y + vd.x) / 6., vd.y), 3.2).rgb; float st = .55 + .75 * fbm(vW.xz * .16 + vec2(uT * .05, vW.y * .12 - uT * .04)), rnd = smoothstep(0., .12, vd.y) * (1. - smoothstep(.86, 1., vd.y)); gl_FragColor = vec4(b * (b + .15) * vF.x * st * rnd * pow(max(1. - vd.z, 0.), .55) * smoothstep(2., 14., distance(cameraPosition, vW)) * ${(0.40 / L).toFixed(3)}, 1.); }` }), 9);
    FENSTER.forEach((a, i) => im.setMatrixAt(i, new T.Matrix4().makeRotationY(a))); im.frustumCulled = false; im.renderOrder = 4; o.add(im);
  }
  private baueFlammen(o: T.Object3D) {
    const g = new T.CylinderGeometry(1, 1, 1, 40, 12, true); g.translate(0, 0.5, 0); for (const [r, h, s] of [[3.1, 6.6, 1], [2.1, 7.6, 1.6], [1.1, 8.6, 2.3]]) { const f = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { ...G }, vertexShader: `varying vec2 u; varying vec3 vL; uniform float uT; void main() { u = uv; vec3 p = position; float e = 1. - uv.y * .55; p.xz *= e * ${r.toFixed(1)}; p.y *= ${h.toFixed(1)}; vL = p; p.x += sin(uT * 3. + p.y * 1.3) * .22 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`, fragmentShader: `varying vec2 u; varying vec3 vL; ${GLSL} void main() { float a = winkel(vL.x, vL.z), n = fbm(vec2(cos(a), sin(a)) * 2.2 * ${s.toFixed(1)} + vec2(0., -uT * 1.7) + vL.y * .5) + .35 * fbm(vL.xz * 1.6 + vec2(0., vL.y * 1.3 - uT * 4.)), k = clamp(uGlut * 1.4, 0., 1.); float f = smoothstep(.40 + u.y * .54, 1., n + k * .45 - (1. - k) * .25) * (1. - smoothstep(.60, 1., u.y)) * k; gl_FragColor = vec4(mix(vec3(1., .16, .02), vec3(1., .70, .28), f) * f * (.42 + .4 * uSchlag), 1.); }` })); f.position.y = 0.2; f.frustumCulled = false; f.renderOrder = 5; o.add(f); }
  }
  start() { const w = this.w; w.gl.setClearColor('#05070d'); w.mitte.set(0, 0, 44); G.uOrt.value = 5; G.uDreh.value.identity(); G.uZug.value = 0; G.uAurK.value = 0; G.uWarm.value = 0; G.uFrei.value.w = 0; G.uKarte.value = null; G.uGlut.value = 0; G.uSchlag.value = 0; this.rinne.value.set(99, 99, 99); }
  platz(nr: number) { const a = [0, -1.5, 1.4, -2.8, 2.7, -0.8, 0.7, 2][nr], b = [0, 0.5, 0.2, 1, 0.9, -1.6, -1.8, -1.2][nr]; return this.w.phaseT < 5 || this.w.phase === 'lobby' ? { x: a, z: 44 + b } : { x: this.w.mitte.x + a, z: this.w.mitte.z + b }; }
  y(x: number, z: number) { if (this.hoch > 0) return this.hoch; const r = Math.hypot(x, z); if (r < 6 || r > 62) return 0; let t = 0; for (const a of KAPELLEN) { const s = Math.sin(a), c = Math.cos(a); if (x * s + z * c > 0) t = Math.max(t, 1 - stufe(1.3, 2.1, Math.abs(x * c - z * s))); } return -0.46 * t; }
  frei() { return this.w.phase !== 'lobby' && this.w.phase !== 'ende'; }
  begrenze(p: Person) { const r = Math.hypot(p.x, p.z), max = this.hoch > 0 ? 17 : 55.5; if (r > max) { const k = this.hoch > 0 ? misch(r, max, 0.06) / r : max / r; p.x *= k; p.z *= k; } }
  tritt(p: Person, x: number) { if (this.hoch <= 0) this.w.on('tritt', 0, p, x); }
  schlaeft() { /* nothing is carried here */ }
  vorher() {
    // Limit the reflection to the working resolution. Leave room between
    // levels so a small fluctuation in frame time cannot reallocate it.
    if (this.w.leicht) return;
    const h = this.spiegel.height, q = this.w.q;
    const ziel = q < .59 ? 384 : q > .88 ? 1024 : q < .79 && q > .65 ? 640 : h;
    if (ziel !== h) this.spiegel.setSize(Math.round(ziel * 1.78), ziel);
  }
  private ort(k: Kohle) { return V(Math.sin(k.a) * k.s, 0, Math.cos(k.a) * k.s); }
  /** The coal the group should care for now. */
  aktiv() { return this.kohlen.find((k) => k.z === 'taut' || k.z === 'rollt') ?? this.kohlen.find((k) => k.z === 'kalt') ?? null; }
  zielOrt() { const k = this.aktiv(); return k ? this.ort(k) : V(0, 0, 0); }
  /** Where one person should stand at the end. */
  platzFuer(p: Person) { return this.stationen.find((s) => s.wer === p) ?? null; }
  hell() { return this.glut; }
  private spaet(t: number, f: () => void) { this.spaeter.push({ t: this.w.t + t, f }); }
  private schlag(k: number) { G.uSchlag.value = Math.max(G.uSchlag.value, k); this.w.on('schlag', k); }

  schritt(dt: number, wach: Person[]) {
    const w = this.w, u = G.uSchlag; u.value *= Math.exp(-dt * 2.6); this.rollt = Math.max(0, this.rollt - dt * 2); this.koerper.scale.setScalar(1 + u.value * 0.018); for (const s of this.spaeter.filter((q) => q.t <= w.t)) s.f(); this.spaeter = this.spaeter.filter((q) => q.t > w.t);
    const fertig = this.kohlen.filter((k) => k.z === 'weg').length; if (this.flug < 0 && (this.schlagT -= dt) < 0) { this.schlagT = [9, 6, 4.2, 2.6][fertig]; this.schlag([0.35, 0.5, 0.65, 0.8][fertig]); } if (w.phase === 'lobby') return;
    const mind = Math.max(1, Math.ceil(wach.length * 0.5));
    this.kohlen.forEach((k, i) => {
      k.t += dt; const p = this.ort(k), nah = wach.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 6.4).length, aktiv = this.aktiv() === k, anteil = nah / Math.max(1, wach.length); let v = 0;
      if ((k.z === 'kalt' && aktiv) || k.z === 'taut') { const k0 = k.k.value; k.k.value = Math.min(1, Math.max(0, k0 + (nah ? dt / (7.5 - 2.5 * anteil) : -dt * 0.03))); if (nah && k.z === 'kalt') { k.z = 'taut'; if (!k.klang) { k.klang = true; w.on('taut', i, null, p.x); } this.w.ruhe = 0; } if (nah && Math.random() < dt * 26) w.funke(p.clone().add(V(Math.random() * 4 - 2, 2 + Math.random() * 2, Math.random() * 4 - 2)), V(0, 1.4, 0), new T.Color('#9fc4e8'), 2.2, 0.16, 0.35 * (1 - k.k.value)); if (k.k.value >= 1) { k.z = 'rollt'; k.t = 0; w.blitz(p.clone().setY(2.4), 90, FUNKE, 5); w.on('gluht', i, null, p.x); } }
      else if (k.z === 'rollt') { if (nah >= mind) v = 1.3 + 1.5 * anteil; if (k.s <= HERD) { k.z = 'faellt'; k.t = 0; this.blick = 9; w.on('faelltRein', i); w.blitz(V(p.x, 2, p.z), 160, FUNKE, 8); this.schlag(1); this.spaet(1.4, () => this.erwacht(i)); } }
      else if (k.z === 'faellt') { k.s = Math.max(0, k.s - dt * 5); if (k.t > 1.4) { k.z = 'weg'; k.o.visible = false; } }
      k.v += (v - k.v) * Math.min(1, dt * 1.8); if (k.z === 'rollt') { k.s -= k.v * dt; if (k.v > 0.2) { this.rollt = Math.max(this.rollt, k.v / 2.8); w.ruhe = 0; if (Math.random() < dt * 40 * k.v) w.funke(p.clone().add(V(Math.random() * 3 - 1.5, 0.3, Math.random() * 3 - 1.5)), V(Math.random() * 2 - 1, 1 + Math.random() * 2, Math.random() * 2 - 1), GLUT, 1.6, 0.10, 1.1); } this.rinne.value.setComponent(i, k.s); }
      const q = this.ort(k); k.q.premultiply(new T.Quaternion().setFromAxisAngle(V(Math.cos(k.a), 0, -Math.sin(k.a)), (-k.v * dt) / 2.15)); k.o.position.set(q.x, k.z === 'faellt' ? 1.75 - stufe(0.2, 1.4, k.t) * 2.6 : 1.72 + (k.z === 'taut' ? Math.sin(w.t * 38) * 0.012 * k.k.value : 0), q.z); k.o.quaternion.copy(k.q); if (k.z === 'faellt') k.o.scale.setScalar(1 - stufe(0.5, 1.4, k.t) * 0.55);
    });
    this.hart = [{ x: 0, z: 0, r: this.hoch > 0 ? 9.5 : 5.6 }, ...this.kohlen.filter((k) => k.z !== 'weg' && k.z !== 'faellt').map((k) => ({ ...this.ort(k), r: 2.75 }))];
    this.fz.forEach((z, i) => { const f = this.fw.value[i]; f.z += (z - f.z) * Math.min(1, dt * 0.55); }); this.rz.forEach((z, i) => this.rohr.value.setComponent(i, Math.min(1.3, this.rohr.value.getComponent(i) + z * dt * 0.2)));
    const soll = this.flug >= 24 ? 1.05 : [0, 0.16, 0.29, 0.42][this.rz.filter(Boolean).length] + (this.flug > 0 ? this.flug * 0.009 : 0); this.glut += (soll - this.glut) * Math.min(1, dt * (this.flug >= 24 ? 1.6 : 0.5)); G.uGlut.value = this.glut; if (Math.random() < dt * 60 * this.glut) w.funke(V(Math.random() * 6 - 3, 2 + Math.random() * 3, Math.random() * 6 - 3), V(Math.random() * 3 - 1.5, 2 + Math.random() * 3, Math.random() * 3 - 1.5), FUNKE, 3, 0.10, 1.2);
    if (this.kohlen.every((k) => k.z === 'weg') && this.flug < 0) this.kreis(dt, wach); if (this.flug >= 0) this.brennt(dt, wach);
    this.bild.schritt(dt, w, this.fenster, this.mitteK, this.flug, (i) => { const id = this.fenster?.teil.wer(i), p = id === undefined ? undefined : w.leute.get(id); return p && this.hand(p)?.i === i ? p.farbe : null; });
    this.stat.value.forEach((s, i) => { const q = this.stationen[i]; if (!q) { s.w = 0; return; } s.set(q.x, q.z, q.an, Math.min(1, s.w + dt * 0.7) * (this.flug > 24 ? Math.max(0, 1 - (this.flug - 24) / 6) : 1)); this.statF.value[i].copy(q.wer.farbe); });
    const k = this.aktiv(); if (k && k.z !== 'taut') { const z = this.ort(k); w.weise(z, stufe(k.z === 'rollt' ? 6 : 4, 20, w.ruhe) * stufe(7, 16, Math.hypot(z.x - w.mitte.x, z.z - w.mitte.z)), dt); }
  }
  /** A third of the hall wakes: pipes sound, three windows light up. */
  private erwacht(i: number) { this.rz[i] = 1; this.rinne.value.setComponent(i, 0); this.w.on('rohr', i); WECKT[i].forEach((f, n) => this.spaet(2.4 + n * 1.5, () => { this.fz[f] = 1; this.w.on('glas', n, null, Math.sin(FENSTER[f]) * 30); })); }
  /** One circle of light for every traveller, in their colour, on the side where everybody is. A reached circle stays lit until its traveller really leaves. */
  private kreis(dt: number, wach: Person[]) {
    const w = this.w; if (w.phase === 'reise') { w.phase = 'baum'; w.phaseT = 0; } if (w.phaseT < 6) return; const mitte = Math.atan2(-Math.sin(w.gier), Math.cos(w.gier));
    if (this.stationen.length !== wach.length || wach.some((p) => !this.platzFuer(p))) { const alt = this.stationen.length ? this.mitteK : mitte, n = wach.length, reihe = [...wach].sort((a, b) => a.nr - b.nr); this.mitteK = alt; this.stationen = reihe.map((wer, i) => { const a = alt + (n > 1 ? (i / (n - 1) - 0.5) * Math.min(150, 34 * (n - 1)) * RAD : 0); return { x: Math.sin(a) * KREIS_R, z: Math.cos(a) * KREIS_R, wer, an: this.stationen.find((s) => s.wer === wer)?.an ?? 0 }; }); w.on('kreise'); }
    for (const s of this.stationen) { const vor = s.an, d = Math.hypot(s.wer.x - s.x, s.wer.z - s.z) < (vor > 0.4 ? 4 : 1.9); s.an += ((d ? 1 : 0) - s.an) * Math.min(1, dt * 3); if (d && vor < 0.4 && s.an >= 0.4) { w.on('steht', this.stationen.indexOf(s), s.wer, s.x); w.blitz(V(s.x, 0.3, s.z), 24, s.wer.farbe, 2); } }
    const f = (this.fenster ??= new Fenster(wach.length)); for (const i of f.schritt(dt, wach.map((p) => p.id))) { w.on('ringt', i); this.bild.fest(i); G.uSchlag.value = Math.max(G.uSchlag.value, 0.5); w.ruhe = 0; }
    this.wartet = f.fertig ? this.wartet + dt : 0; if (this.wartet > 1.6) { this.flug = 0; w.phase = 'finale'; w.phaseT = 0; w.on('finale5'); }
  }
  /** The great round window: whoever stands in their circle turns one ring of it on the phone. */
  fenster: Fenster | null = null; private bild!: FensterBild;
  private hand(p: Person) { const s = this.platzFuer(p), i = this.flug < 0 && s && s.an > 0.4 ? this.fenster?.ring(p.id) : undefined; return i === undefined || !this.fenster ? null : { i, r: this.fenster.ringe[i], n: this.fenster.ringe.length }; }
  stueck(p: Person) { const h = this.hand(p); return h && { b: 'ring' as const, c: FARBEN[p.nr], i: h.i, n: h.n, w: +h.r.soll.toFixed(h.r.ruhe > 12 ? 1 : 2) }; }
  /** A late message can still mean the ring before. */
  vom(p: Person, m: VomHandy) { if (m.k === 'dreh' && this.hand(p)?.i === m.i) { this.fenster!.dreh(p.id, m.w); this.w.ruhe = 0; } }
  private mitteK = 0; private wartet = 0; private gez = false; private leicht = false;
  /** Beat, ignition at second 24, everybody is lifted from second 60. The music sets the times. */
  private brennt(dt: number, wach: Person[]) {
    const w = this.w, a = this.flug, t = (this.flug += dt), bei = (s: number) => a < s && t >= s; if (bei(2) || bei(5)) G.uSchlag.value = 0.9; if (t > 7.5 && t < 60 && Math.floor(t) !== Math.floor(a)) G.uSchlag.value = t < 24 ? 0.55 + t * 0.018 : 1; for (const s of this.stationen) s.an = Math.max(s.an, stufe(0, 1, t));
    if (t < 24 && Math.random() < dt * t * 1.6) for (const s of this.stationen) { const p = V(s.x, 1.4, s.z); w.funke(p, V(-s.x * 0.22, 1.3 + Math.random(), -s.z * 0.22), s.wer.farbe, 3.2, 0.13, 1.4); }
    if (t >= 24 && !this.gez) { this.gez = true; this.fz.fill(1.5); this.rz.fill(3); G.uSchlag.value = 1.6; w.on('zuendet'); for (let i = 0; i < 260; i++) { const q = Math.random() * 6.28, h = Math.random(); w.funke(V(Math.sin(q) * 8, 8 + h * 22, Math.cos(q) * 8), V(Math.sin(q) * (6 + Math.random() * 14), Math.random() * 7 - 1, Math.cos(q) * (6 + Math.random() * 14)), FUNKE, 4 + Math.random() * 3, 0.2, 1.6); } }
    if (t > 24) { this.strahlK.value = 1 + stufe(24, 38, t) * 1.15; if (Math.random() < dt * 50) { const q = Math.random() * 6.28, r = 8 + Math.random() * 34; w.funke(V(Math.sin(q) * r, 0.2, Math.cos(q) * r), V(0, 3 + Math.random() * 4, 0), Math.random() < 0.5 ? FUNKE : GOLD, 6, 0.13, 1.3); } } this.schneefall = 0.5 - stufe(23, 30, t) * 2.4 - stufe(58, 70, t) * 5; this.warm();
    if (t > 60) { if (!this.leicht) { this.leicht = true; w.on('hebt'); } const h = t - 60; this.hoch = 0.02 + 0.16 * h * h * stufe(0, 5, h) + h * 0.35; } if (t > 75.5) w.schwarz = 1; if (t > 79 && !w.fertig) { w.fertig = true; w.phase = 'ende'; w.on('ende'); } void wach;
  }
  private warm() { G.uWarm.value = 0; }
  lichter(setz: Setz, schein: Schein) {
    this.kohlen.forEach((k) => { if (k.z === 'weg') return; const p = this.ort(k).setY(2.3), h = k.k.value * k.k.value; if (h > 0.02) { setz(p, GLUT, h * 7, null); schein(p, GLUT, h * 0.30, 11); } else schein(p, GLUT, 0.03 + 0.10 * G.uSchlag.value, 7); }); const g = this.glut, p = G.uSchlag.value; if (g > 0.02) { setz(V(0, 3, 0), GLUT, g * 9, null); schein(V(0, 3.2, 0), GLUT, g * (0.07 + 0.08 * p), 13); } schein(V(0, 20, 0), GLUT, 0.012 + 0.03 * p + g * (0.035 + 0.06 * p), 62);
  }
  kamera(dt: number) {
    const w = this.w, M = w.mitte, k = this.aktiv(), z = this.zielOrt(), d = Math.hypot(z.x - M.x, z.z - M.z), innen = Math.atan2(-M.x, M.z); let dreh = w.gier; this.blick = Math.max(0, this.blick - dt); const r = Math.hypot(M.x, M.z);
    if (w.phase === 'lobby') dreh = Math.sin(w.t * 0.06) * 0.06; else if (this.flug >= 0) dreh = Math.atan2(-Math.sin(this.mitteK), Math.cos(this.mitteK)) + Math.sin(Math.max(0, this.flug - 26) * 0.085) * 0.6; else if (this.blick > 0 || k?.z === 'rollt' || !k) { if (r > 3) dreh = innen; } else if (d > 5 && w.phaseT > 5) dreh = Math.atan2(z.x - M.x, -(z.z - M.z)); let dg = dreh - w.gier; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); w.gier += Math.max(-0.5, Math.min(0.5, dg * 0.8)) * dt; if (!w.camOk) w.gier = dreh;
    const fx = Math.sin(w.gier), fz = -Math.cos(w.gier), ring = !k ? 1 : 0, fl = Math.max(0, this.flug), zu = stufe(0, 9, fl), auf = stufe(20, 34, fl), heb = stufe(58, 66, fl), wd = w.phase === 'lobby' ? 9.5 + w.weit * 0.7 : Math.max(12.5, Math.min(30, 9.5 + w.weit * 1.5)) + ring * 5 + zu * 9 + auf * 5 - heb * 3 + (this.blick > 0 ? 5 : 0); w.dist += (wd - w.dist) * Math.min(1, dt * 0.8);
    const O = V(misch(M.x, 0, zu), M.y, misch(M.z, 0, zu)), von = V(O.x - fx * w.dist, O.y + (w.phase === 'lobby' ? 1.6 : 1.7 + w.dist * 0.09), O.z - fz * w.dist); if (w.phase === 'lobby') von.x += 1.9; const R = Math.hypot(von.x, von.z), max = 55; if (R > max && this.hoch <= 0) { von.x *= max / R; von.z *= max / R; von.y += (R - max) * 0.16; }
    const echt = Math.hypot(von.x - O.x, von.z - O.z), steil = w.phase === 'lobby' ? 0.20 : 0.235 + (this.blick > 0 ? 0.11 : 0) + (k?.z === 'rollt' ? 0.03 : 0) + ring * 0.06 + auf * 0.09 + heb * 0.03, neig = Math.atan2(O.y + 0.9 - von.y, Math.max(5, echt)) + steil, a = V(von.x + fx * 20, von.y + Math.tan(neig) * 20, von.z + fz * 20); if (w.phase === 'lobby') a.x += 2.3; w.stelle(dt, von, a, this.hoch > 0 ? 3 : 1.9, this.flug >= 24 ? 56 : 50);
  }
  weiter() { const w = this.w, l = w.wach(), k = this.aktiv(), hin = (x: number, z: number) => { l.forEach((p, i) => { p.x = x + (i - l.length / 2) * 1.1; p.z = z; }); w.mitte.set(x, 0, z); }; if (this.flug >= 0) { this.flug = Math.max(this.flug, this.flug < 22 ? 22 : 70); return; } if (!k) { w.phaseT = Math.max(w.phaseT, 6); for (const s of this.stationen) { s.wer.x = s.x; s.wer.z = s.z; } for (const r of this.fenster?.ringe ?? []) r.soll = 0; return; } if (k.z === 'rollt') { k.s = HERD + 1; const p = this.ort(k); hin(p.x * 1.6, p.z * 1.6); } else { k.k.value = Math.max(k.k.value, 0.9); const p = this.ort(k); hin(p.x * 0.93, p.z * 0.93); } }
}
