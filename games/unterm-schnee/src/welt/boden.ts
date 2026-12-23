import * as T from 'three';
import { EIS_Y, FELL, SEE, hoehe, rausch } from '../regeln.ts';
import { G, HOEHE_M, KARTE_M, LAMPEN, SPUR_M, glanz, stoff } from './glsl.ts';
/** Snow, lake and grass, plus two hidden pictures: footprints and the light of woken things. */
export class Boden {
  private clear = new T.Color();
  o = new T.Group(); private spurRt = new T.WebGLRenderTarget(2048, 2048, { depthBuffer: false }); private spurS = new T.Scene(); private spurC: T.OrthographicCamera; private tritt: T.InstancedMesh; private offen: { x: number; z: number; a: number; l: number; b: number; k: number }[] = []; private leer = true;
  private karteRt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, depthBuffer: false }); private karteS = new T.Scene(); private karteC: T.OrthographicCamera; private licht: T.InstancedMesh; private lichter: { x: number; z: number; r: number; c: T.Color; k: number }[] = []; eisLicht = new T.Vector4(0, 0, 0, 0); halme!: T.InstancedMesh; fellAn = { value: 0 }; private wer = { value: Array.from({ length: 8 }, () => new T.Vector3(0, 0, -1)) };
  constructor(tex: { sn: T.Texture; sh: T.Texture; eis: T.Texture; fell: T.Texture }) {
    G.uSchneeN.value = tex.sn; G.uSchneeH.value = tex.sh; G.uSpur.value = this.spurRt.texture; G.uKarte.value = this.karteRt.texture;
    const nah = new T.PlaneGeometry(260, 260, 288, 288), fern: T.BufferGeometry[] = []; nah.rotateX(-Math.PI / 2);
    const ring = new T.RingGeometry(1, 2, 200, 44); { const p = ring.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), k = 126 * (1000 / 126) ** (r - 1); p.setXYZ(i, Math.cos(a) * k, 0, Math.sin(a) * k); } const q = ring.index!.array as any; for (let i = 0; i < q.length; i += 3) { const t = q[i]; q[i] = q[i + 1]; q[i + 1] = t; } fern.push(ring); }
    const m = stoff(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0 }), {
      weich: 0.22, vertex: 'w.y += atem(w.xz);', kopf: `varying float vFell;
        float spurH(vec2 p) { vec2 u = p / ${SPUR_M.toFixed(1)} + .5; return textureLod(uSpur, vec2(u.x, 1. - u.y), 0.).r; }`, vorn: 'varying float vFell;',
      farbe: `float entf = length(cameraPosition - vW); float fk = (1. - smoothstep(uFell.z * .55, uFell.z, length(vW.xz - uFell.xy) + (fbm(vW.xz * .5) - .5) * 7.)); float spurT = entf < 70. ? spurH(vW.xz) : 0.;
        diffuseColor.rgb = mix(vec3(.80, .86, .95), vec3(.70, .79, .93), fbm(vW.xz * .13)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .072, .05), fk); diffuseColor.rgb *= 1. - spurT * .38;`,
      normale: `{ vec3 nWe = inverseTransformDirection(normal, viewMatrix); vec2 p = vW.xz; float nahe = exp(-entf * .028), mitt = exp(-entf * .009); vec2 e = vec2(.35, 0.);
        vec2 flug = vec2(dot(p, vec2(.80, .60)), dot(p, vec2(-.60, .80)));
        p += vec2(.87, .64) * sin(flug.y * .37 + sin(flug.x * .21)) + vec2(.64, -.42) * sin(flug.x * .46);
        vec2 g = vec2(texture2D(uSchneeH, (p + e.xy) * .052).r - texture2D(uSchneeH, (p - e.xy) * .052).r, texture2D(uSchneeH, (p + e.yx) * .052).r - texture2D(uSchneeH, (p - e.yx) * .052).r) * .86 * mitt; vec2 e2 = vec2(2.2, 0.);
        g += vec2(texture2D(uSchneeH, (p + e2.xy) * .011).r - texture2D(uSchneeH, (p - e2.xy) * .011).r, texture2D(uSchneeH, (p + e2.yx) * .011).r - texture2D(uSchneeH, (p - e2.yx) * .011).r) * .38;
        vec3 d1 = texture2D(uSchneeN, p * .33).xyz * 2. - 1., d2 = texture2D(uSchneeN, p.yx * 1.1).xyz * 2. - 1.; g -= (d1.xy * .23 + d2.xy * .14) * nahe;
        p = vW.xz; if (entf < 70.) { float s = .10; g -= vec2(spurH(p + vec2(s, 0.)) - spurH(p - vec2(s, 0.)), spurH(p + vec2(0., s)) - spurH(p - vec2(0., s))) * 1.5 * exp(-entf * .02); }
        nWe = normalize(nWe - vec3(g.x, 0., g.y) * (1. - fk)); normal = normalize((viewMatrix * vec4(nWe, 0.)).xyz); }`,
      licht: `{ vec3 V = richtung(cameraPosition - vW); float gegen = pow(max(dot(-V, uMond), 0.), 3.); outgoingLight += vec3(.016, .028, .048) * gegen * (1. - fk) * uHell; outgoingLight += diffuseColor.rgb * aurora(normalize(vec3(nW.x * .5, .75, -.45 + nW.z * .4))) * .24;
        // Light breaks on the windward crests, with a blue shadow in the troughs.
        vec3 halb = richtung(uMond + V);
        float glanz = pow(max(dot(halb, nW), 0.), 46.);
        float rand = 1. - clamp(dot(V, nW), 0., 1.);
        outgoingLight += vec3(.044, .064, .093) * (glanz * .46 + rand * rand * .13) * (1. - fk) * uHell * (1. - spurT);
        vec3 gl = vec3(0.);
        if (entf < 20.) {
          vec3 licht = lampen(vW, nW, .6);
          for (int k = 0; k < 2; k++) { float s = k == 0 ? 60. : 30.; vec3 q = vec3(vW.xz * s, 0.), i = floor(q), h = hsh3(i + float(k) * 13.); vec2 f = fract(q.xy) - .5 - (h.xy - .5) * .6; vec3 mn = normalize(vec3(h.x - .5, .75, h.y - .5)); float an = pow(max(dot(reflect(-V, mn), uMond), 0.), 34.); gl += vec3(.75, .88, 1.) * an * (1. - smoothstep(.05, .34, length(f))) * (1. - smoothstep(2., k == 0 ? 9. : 20., entf)) * step(.80, h.z) * 1.6;
            gl += licht * (1. - smoothstep(.05, .3, length(f))) * (1. - smoothstep(3., 13., entf)) * step(.93, h.z) * pow(max(0., sin(dot(V, h * 90.) + h.x * 30.)), 8.) * 3.5;
          }
        }
        outgoingLight += gl * (1. - fk) * (1. - spurT); }`,
    });
    for (const g of [nah, ...fern]) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, hoehe(x, z)); } g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = 0.6, v = new T.Vector3(hoehe(x - e, z) - hoehe(x + e, z), 2 * e, hoehe(x, z - e) - hoehe(x, z + e)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } const o = new T.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; this.o.add(o); }
    // The two meshes overlap a little; the far one lies slightly deeper there.
    { const p = ring.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); if (r < 190) p.setY(i, p.getY(i) - 1.2 * Math.max(0, 1 - (r - 126) / 60)); } }
    this.baueEis(tex.eis); this.baueFell(tex.fell);
    const ortho = (s: number) => { const c = new T.OrthographicCamera(-s / 2, s / 2, s / 2, -s / 2, 0.1, 10); c.position.y = 5; c.up.set(0, 0, -1); c.lookAt(0, 0, 0); return c; }; this.spurC = ortho(SPUR_M); this.karteC = ortho(KARTE_M);
    const q = new T.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2); this.tritt = new T.InstancedMesh(q, new T.ShaderMaterial({ transparent: true, depthTest: false, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: 'varying vec2 u; varying float k; void main() { u = uv * 2. - 1.; k = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; varying float k; void main() { vec2 p = vec2(u.x * (1.26 + .18 * u.y), u.y); float r = length(vec2(p.x, max(abs(p.y) - .32, 0.) * 1.32)); float heel = smoothstep(.08, .18, abs(p.y - .26)); gl_FragColor = vec4((1. - smoothstep(.43, .97, r)) * (.72 + .28 * heel) * k, 0., 0., 1.); }' }), 64); this.tritt.instanceColor = new T.InstancedBufferAttribute(new Float32Array(192), 3); this.tritt.frustumCulled = false; this.spurS.add(this.tritt);
    this.licht = new T.InstancedMesh(q.clone(), new T.ShaderMaterial({ transparent: true, depthTest: false, blending: T.AdditiveBlending, uniforms: { m: { value: glanz() } }, vertexShader: 'varying vec2 u; varying vec3 c; void main() { u = uv * 2. - 1.; c = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; varying vec3 c; void main() { float r = dot(u, u); gl_FragColor = vec4(c * pow(max(0., 1. - r), 2.) / (1. + r * 7.), 1.); }' }), 256); this.licht.instanceColor = new T.InstancedBufferAttribute(new Float32Array(768), 3); this.licht.frustumCulled = false; this.karteS.add(this.licht);
  }
  private baueEis(tex: T.Texture) {
    const g = new T.CircleGeometry(SEE.r + 6, 72); g.rotateX(-Math.PI / 2); const m = stoff(new T.MeshStandardMaterial({ color: '#05080d', roughness: 0.3 }), { vertex: 'w.y += atem(uSee.xy);', uni: { uEis: { value: tex }, uTief: { value: this.eisLicht } }, kopf: 'uniform sampler2D uEis; uniform vec4 uTief;', weich: 0.1,
      licht: `{ vec3 V = richtung(cameraPosition - vW), N = normalize(vec3((texture2D(uSchneeN, vW.xz * .09).xy - .5) * .06, 1.).xzy); vec3 e1 = texture2D(uEis, vW.xz * .055).rgb, e2 = texture2D(uEis, (vW.xz + V.xz / max(V.y, .25) * -.55) * .031 + .37).rgb; float fr = .05 + .95 * pow(1. - clamp(dot(N, V), 0., 1.), 4.2); vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 tief = vec3(.004, .012, .022); float w = exp(-dot(vW.xz + V.xz / max(V.y, .25) * -2.5 - uTief.xy, vW.xz + V.xz / max(V.y, .25) * -2.5 - uTief.xy) / (uTief.z * uTief.z + .01)) * uTief.w; tief += vec3(.068, .56, .57) * w * (.53 + 1.34 * e2.g) + vec3(.9, .7, .35) * pow(max(w, 0.), 4.) * .7;
        vec3 L = lampen(vW, vec3(0., 1., 0.), .8); float r1 = smoothstep(.009, .12, dot(e1, vec3(.33))), r2 = smoothstep(.014, .19, dot(e2, vec3(.33))); vec3 sp = himmel(R); for (int i = 0; i < ${LAMPEN}; i++) if (uKap[i].w > 0.) { vec3 a = uKap[i].xyz - vW, b = vec3(0., 1.2, 0.); float k = clamp(dot(R.xz, a.xz) / max(dot(R.xz, R.xz), .001), 0., 30.); vec3 q = R * k; float dh = length(q.xz - a.xz), y = q.y; sp *= 1. - .92 * (1. - smoothstep(.2, .36, dh)) * (1. - smoothstep(1.5, 1.75, y)); }
        outgoingLight = tief + (r1 * vec3(.55, .75, .85) + r2 * vec3(.16, .26, .32)) * (vec3(.03, .05, .08) * uHell + L * .8 + aurora(vec3(0., .8, -.6)) * .4) + L * vec3(.010, .016, .02) + sp * fr * 1.2;
        for (int i = 0; i < ${LAMPEN}; i++) if (uL[i].w > 0.) { vec3 l = richtung(uL[i].xyz - vW); vec3 rr = normalize(vec3(R.x, R.y * .55, R.z)), ll = normalize(vec3(l.x, l.y * .55, l.z)); outgoingLight += uLC[i] * uL[i].w * pow(max(dot(rr, ll), 0.), 900.) * 2.2 * exp(-distance(uL[i].xyz, vW) * .08); }
        float rand = smoothstep(uSee.z - 9., uSee.z - 3.5, length(vW.xz - uSee.xy));
        float wolke = fbm(vW.xz * .28 + 4.);
        float s = smoothstep(.58, .92, wolke * .85 + (.54 + .46 * e1.r) * rand);
        outgoingLight += vec3(.066,.14,.21) * (r1 + r2 * .39) * (.25 + w + .45 * rand);
        outgoingLight += vec3(.009,.021,.028) * wolke * (.76 + .54 * w);
        outgoingLight += vec3(.021,.036,.055) * (1. - smoothstep(.015,.13,abs(wolke + .49 * rand - .75))) * rand;
        outgoingLight = mix(outgoingLight, vec3(.72, .8, .92) * (vec3(.016, .028, .048) * uHell + L + aurora(vec3(0., .8, -.6)) * .34), s * .85); }` });
    const o = new T.Mesh(g, m); o.position.set(SEE.x, EIS_Y, SEE.z); o.receiveShadow = true; this.o.add(o);
  }
  /** Long hair that melts out of the snow and sways with the breath. People think it is grass. */
  private baueFell(tex: T.Texture) {
    const n = 21000, g = new T.PlaneGeometry(0.036, 1, 1, 5); g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) * 0.85));
    const m = stoff(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, side: T.DoubleSide }), { weich: 0.8, uni: { uWer: this.wer, uSchauer: this.fellAn, uFellT: { value: tex } }, vorn: 'uniform vec3 uWer[8]; uniform float uSchauer; varying float vH; varying float vR;',
      vertex: `{ vec2 b = instanceMatrix[3].xz; float h = position.y; vH = h; vR = hsh(b * 7.1); vec2 k = vec2(.5, .86) * (.32 + .30 * (uZug - .5) + .10 * sin(uT * .7 + b.x * .25 + b.y * .18)); k += uWind * (ns(b * .22 - uWind * uT * .9) - .4) * .35; for (int i = 0; i < 8; i++) if (uWer[i].z >= 0.) { vec2 d = b - uWer[i].xy; float e = length(d); k += d / max(e, .1) * (1. - smoothstep(.2, 2.1, e)) * 1.1; } k += uSchauer * vec2(sin(uT * 31. + b.x * 2.), cos(uT * 27. + b.y * 2.)) * .22; float s = h * h * instanceMatrix[1].y; w.xz += k * s; w.y -= dot(k, k) * s * .34; w.y += atem(b); }`,
      kopf: 'varying float vH; varying float vR; uniform sampler2D uFellT;', farbe: 'diffuseColor.rgb = mix(vec3(.050, .030, .018), vec3(.30, .20, .125) * (.6 + vR * .8), vH); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .68, .76), smoothstep(.80, 1., vH) * .55);', normale: 'normal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .75));', licht: 'outgoingLight += diffuseColor.rgb * (vec3(.03, .045, .07) * uHell * pow(max(dot(normalize(vW - cameraPosition), uMond), 0.), 2.) * 4. * vH);' });
    this.halme = new T.InstancedMesh(g, m, n); const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), Y = new T.Vector3(0, 1, 0); let k = 0; for (let i = 0; k < n && i < n * 4; i++) { const a = i * 2.39996, r = Math.sqrt(i / (n * 1.25)) * FELL.r, x = FELL.x + Math.cos(a) * r + rausch(i * 0.7, 3) * 0.2, z = FELL.z + Math.sin(a) * r + rausch(i * 0.7, 9) * 0.2, rand = 1 - r / FELL.r + rausch(x * 0.5, z * 0.5) * 0.28; if (rand < 0.05) continue; const h = (0.45 + 0.75 * Math.min(1, rand * 2.2)) * (0.75 + rausch(i * 3.1, 1) * 0.3); M.compose(P.set(x, hoehe(x, z) - 0.05, z), Q.setFromAxisAngle(Y, a * 3), S.set(1.1, h, 1)); this.halme.setMatrixAt(k++, M); } this.halme.count = k; this.halme.frustumCulled = false; this.halme.receiveShadow = true; this.o.add(this.halme);
  }
  stapfe(x: number, z: number, a: number, l = 0.52, b = 0.3, k = 1) { if (this.offen.length < 64) this.offen.push({ x, z, a, l, b, k }); }
  leuchte(l: { x: number; z: number; r: number; c: T.Color; k: number }[]) { this.lichter = l; }
  leute(p: { x: number; z: number }[]) { this.wer.value.forEach((v, i) => { if (p[i]) v.set(p[i].x, p[i].z, 0); else v.z = -1; }); }
  zeichne(gl: T.WebGLRenderer) {
    gl.getClearColor(this.clear); const alpha = gl.getClearAlpha();
    const alt = gl.getRenderTarget(), auto = gl.autoClear, M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0); gl.autoClear = false;
    if (this.offen.length || this.leer) { gl.setRenderTarget(this.spurRt); if (this.leer) { gl.setClearColor(0, 1); gl.clear(); this.leer = false; } this.offen.forEach((s, i) => { this.tritt.setMatrixAt(i, M.compose(new T.Vector3(s.x, 0, s.z), Q.setFromAxisAngle(Y, s.a), new T.Vector3(s.b, 1, s.l))); this.tritt.instanceColor!.setX(i, s.k); }); this.tritt.count = this.offen.length; this.tritt.instanceMatrix.needsUpdate = true; this.tritt.instanceColor!.needsUpdate = true; gl.render(this.spurS, this.spurC); this.offen = []; }
    gl.setRenderTarget(this.karteRt); gl.setClearColor(0, 1); gl.clear(); const l = this.lichter.slice(0, 256); l.forEach((s, i) => { this.licht.setMatrixAt(i, M.makeScale(s.r * 2, 1, s.r * 2).setPosition(s.x, 0, s.z)); this.licht.instanceColor!.setXYZ(i, s.c.r * s.k, s.c.g * s.k, s.c.b * s.k); }); this.licht.count = l.length; this.licht.instanceMatrix.needsUpdate = true; this.licht.instanceColor!.needsUpdate = true; if (l.length) gl.render(this.karteS, this.karteC); gl.setRenderTarget(alt); gl.setClearColor(this.clear, alpha); gl.autoClear = auto;
  }
}
export const HOEHE = HOEHE_M;
