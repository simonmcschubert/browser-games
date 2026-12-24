import * as T from 'three';
import { BAUM, FARBEN, STEINE, hebt, hoehe, rausch, wald } from '../regeln.ts';
import { G, stoff } from './glsl.ts';
import { Funken } from './funken.ts';
import { stufen, huelle, type Auslese } from './auslese.ts';
import { BLENDE, FERN, Fernbaum, zweigStufen } from './fernbaum.ts';
const BERNSTEIN = new T.Color('#ffa24a');
export interface Kugel { x: number; y: number; z: number; c: T.Color; k: number; ziel: number; ab: number; nr: number }
interface Tanne { x: number; z: number; r: number; an: number; kugeln: Kugel[]; c: T.Color; licht: number }
const flach = (o: T.Object3D) => { const m = o as T.Mesh, g = m.geometry.clone(); m.updateWorldMatrix(true, false); return g.applyMatrix4(m.matrixWorld); };
/** Firs with glass baubles, seven stones and the great dead tree. */
export class Wald {
  o = new T.Group(); hart: { x: number; z: number; r: number }[] = []; tannen: Tanne[] = []; steine: { x: number; z: number; an: number; ziel: number; m: { value: number }; da: { value: number }; y: number }[] = []; onKugel: (nr: number, x: number, z: number) => void = () => {}; onStein: (i: number) => void = () => {}; onSchnee: (x: number, z: number) => void = () => {};
  private kAn!: T.InstancedBufferAttribute; private kFarbe!: T.InstancedBufferAttribute; private schein!: Funken; private alle: Kugel[] = []; baum = { front: { value: 0 }, puls: { value: 0 }, licht: null as unknown as Funken, y: 0 }; mitte = new T.Vector3();
  /** Grows the forest, piece by piece. */
  *baue(m: Record<string, T.Object3D>, tex: Record<string, T.Texture>, px: { value: number }, gl: T.WebGLRenderer, auslese: Auslese, mond: T.DirectionalLight, liste = wald()): Generator<void> {
    const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
    const farbe = `
        // The texture has snow already. Extend it in patches so neighbouring
        // trees carry different amounts and needles show through the frost.
        float hell = dot(diffuseColor.rgb, vec3(.33));
        float weiss = smoothstep(.16, .53, min(diffuseColor.r, diffuseColor.b));
        vec3 gruen = mix(vec3(hell), diffuseColor.rgb, .63) * vec3(.44, .77, .77);
        float flocke = fbm(vW.xz * 1.27 + vW.y * .83);
        float eis = smoothstep(.36, .68, flocke) * smoothstep(.032, .18, hell);
        diffuseColor.rgb = mix(gruen, vec3(.73, .84, .98) * (.63 + .43 * hell), max(weiss, eis));`, licht = `{
        vec3 V = richtung(vW - cameraPosition);
        float rand = pow(max(dot(V, uMond), 0.), 4.);
        vec3 kante = vec3(.048, .071, .105) * rand * uHell;
        outgoingLight += diffuseColor.rgb * (aurora(vec3(0., .75, -.66)) * .39
          + vec3(.019, .032, .055) * (.64 + .36 * nW.y) + kante) * ao;
      }`;
    const nadel = stoff(new T.MeshStandardMaterial({ map: tex['tanne-ast'], alphaTest: 0.42, side: T.DoubleSide, roughness: 0.82, vertexColors: true }), { atem: true, weich: 0.7,
      ...BLENDE, vertex: BLENDE.vertex + '{ float h = max(w.y - instanceMatrix[3].y, 0.); w.xz += uWind * (sin(uT * .9 + instanceMatrix[3].x * .3 + h * .25) * .012 + ns(w.xz * .5 - uWind * uT) * .012) * h; }',
      farbe: `if (imWeg(vW, gl_FragCoord.xy)) discard; ${BLENDE.farbe} float ao = vColor.r; ${farbe}`, licht });
    const rinde = (o: Parameters<typeof stoff>[1] = {}) => stoff(new T.MeshStandardMaterial({ map: tex.rinde, normalMap: tex['rinde-normal'], roughness: 0.92, vertexColors: true }), { atem: true, weich: 0.35, ...o });
    const stammM = rinde({ ...BLENDE, farbe: 'if (imWeg(vW, gl_FragCoord.xy)) discard; ' + BLENDE.farbe + ' diffuseColor.rgb *= vec3(.42, .40, .42);' }), punkte: Kugel[] = [];
    const arten = [1, 2, 3].map((a) => { const t = m['tanne-' + a]; t.updateWorldMatrix(true, true); return { stamm: flach(t.getObjectByName('stamm')!), zweige: flach(t.getObjectByName('zweige')!) }; });
    yield; const fern = (this.fern = new Fernbaum()); yield* fern.baue(gl, arten, tex['tanne-ast'], tex.rinde, licht, farbe);
    for (let a = 0; a < 3; a++) {
      yield; const t = m['tanne-' + (a + 1)], l = liste.filter((b) => b.art === a), ko: T.Vector3[] = []; t.updateWorldMatrix(true, true); t.traverse((o) => { if (/^kugel_/.test(o.name)) ko.push(o.getWorldPosition(new T.Vector3())); });
      const wo = l.map((b) => { const s = b.s * (a === 1 ? 1.12 : 1); return new T.Matrix4().compose(P.set(b.x, hoehe(b.x, b.z) - 0.12, b.z), Q.setFromAxisAngle(Y, b.dreh), new T.Vector3(s, s, s)); }), z = zweigStufen(arten[a].zweige), st = stufen(arten[a].stamm), ende = FERN[1] + 4, rand = 4;
      // Near firs in three versions, far ones as pictures; the shadow gets the simplest version of all.
      this.o.add(auslese.stelle(wo, [{ geo: z[0], mat: nadel, bis: 15 }, { geo: z[1], mat: nadel, von: 15, bis: 32 }, { geo: z[2], mat: nadel, von: 32, bis: ende }, { geo: fern.geo[a], mat: fern.mat, von: FERN[0] - 6 }], { rand, sortiert: true, schattig: true }),
        auslese.stelle(wo, [{ geo: st[0].geo, mat: stammM, bis: 15 }, { geo: st[st.length - 1].geo, mat: stammM, von: 15, bis: ende }], { rand, schattig: true }),
        auslese.stelle(wo, [{ geo: z[3], mat: nadel }], { rand, lampe: mond }), auslese.stelle(wo, [{ geo: st[st.length - 1].geo, mat: stammM }], { rand, lampe: mond }));
      l.forEach((b) => { const s = b.s * (a === 1 ? 1.12 : 1); this.hart.push({ x: b.x, z: b.z, r: 0.75 * s }); M.compose(P.set(b.x, hoehe(b.x, b.z) - 0.12, b.z), Q.setFromAxisAngle(Y, b.dreh), new T.Vector3(s, s, s)); if (!b.kugeln) return; const tn: Tanne = { x: b.x, z: b.z, r: 0, an: -1, kugeln: [], c: BERNSTEIN.clone(), licht: 0 };
        ko.forEach((k, i) => { const q = k.clone().applyMatrix4(M), z = { x: q.x, y: q.y - 0.16, z: q.z, c: BERNSTEIN.clone(), k: 0, ziel: 0, ab: 0, nr: i % 8 }; tn.kugeln.push(z); punkte.push(z); }); this.tannen.push(tn); });
    }
    yield; this.alle = punkte; const kg = stoff(new T.MeshStandardMaterial({ color: '#0a0f16', roughness: 0.15 }), { atem: true, vorn: 'attribute float an; attribute vec3 kf; varying float vAn; varying vec3 vKf;', vertex: 'vAn = an; vKf = kf;', kopf: 'varying float vAn; varying vec3 vKf;', farbe: 'if (imWeg(vW, gl_FragCoord.xy)) discard;', weich: 0.6,
      licht: '{ vec3 V = richtung(cameraPosition - vW); float nv = max(dot(nW, V), 0.), fr = .06 + .94 * pow(max(1. - nv, 0.), 3.); vec3 R = reflect(-V, nW); outgoingLight = himmel(R) * fr * 1.6 + vec3(.012, .02, .03) + lampen(vW, nW, .2) * .10; float fro = smoothstep(.45, .8, fbm(nW.xy * 5. + vKf.xy * 9.) + nW.y * .35); outgoingLight = mix(outgoingLight, vec3(.10, .13, .18) + lampen(vW, nW, .5) * .4, fro * .6); outgoingLight += mix(vKf, vec3(1.,.51,.17),.16) * vAn * (pow(max(nv, 0.), 2.2) * 1.55 + .35); outgoingLight += vec3(1., .86, .65) * pow(max(dot(R, uMond),0.), 72.) * (.36 + vAn); }' });
    this.kAn = new T.InstancedBufferAttribute(new Float32Array(punkte.length), 1); this.kFarbe = new T.InstancedBufferAttribute(new Float32Array(punkte.length * 3), 3); const kugel = (a: number, b: number) => new T.SphereGeometry(0.11, a, b); this.o.add(auslese.stelle(punkte.map((k) => new T.Matrix4().makeTranslation(k.x, k.y, k.z)), [{ geo: kugel(12, 9), mat: kg, bis: 16 }, { geo: kugel(8, 5), mat: kg, von: 16, bis: 36 }, { geo: kugel(5, 3), mat: kg, von: 36, bis: 85 }], { rand: 4, felder: [{ quelle: this.kAn, name: 'an' }, { quelle: this.kFarbe, name: 'kf' }] })); this.schein = new Funken(punkte.length, px); this.o.add(this.schein.o);
    // Stones. Their carved spirals stay hidden: every stone has its own sign, see stueckwerk.ts.
    STEINE.forEach((s, i) => { const o = m.steine?.getObjectByName('stein_' + (i + 1)); if (!o) return; const an = { value: 0 }, da = { value: 1 }, y = hoehe(s.x, s.z), g = new T.Group(); g.position.set(s.x, y - 0.15, s.z); g.rotation.y = s.dreh;
      const c = o.clone(true); c.position.set(0, 0, 0); c.traverse((q) => { const e = q as T.Mesh; if (!e.isMesh) return; const ri = /rille/.test((e.material as T.Material).name); e.visible = !ri; e.material = stoff(new T.MeshStandardMaterial({ map: tex.stein, normalMap: tex['stein-normal'], roughness: 0.9, vertexColors: true, transparent: true }), { weich: 0.3, uni: { uAn: an, uDa: da }, kopf: 'uniform float uAn, uDa;', vertex: `w.y += atem(vec2(${s.x.toFixed(2)}, ${s.z.toFixed(2)}));`, farbe: 'diffuseColor.a = uDa; diffuseColor.rgb *= vec3(.40, .45, .52);', normale: '', licht: `{ float sn = smoothstep(.45, .75, nW.y + (fbm(vW.xz * 2.3 + vW.y) - .5) * .5); outgoingLight = mix(outgoingLight, vec3(.72, .8, .92) * (vec3(.016, .028, .048) * uHell + lampen(vW, nW, .5) + aurora(vec3(0., .8, -.6)) * .34), sn * .9); ${ri ? 'outgoingLight *= .5; outgoingLight += vec3(1., .62, .25) * uAn * (2.6 + .8 * sin(uT * 1.3 + vW.y * 2.));' : 'outgoingLight += vec3(1., .55, .2) * uAn * .035;'} }` }); (e.material as any).customProgramCacheKey = () => 'stein' + i + ri; e.castShadow = e.receiveShadow = true; e.customDepthMaterial = undefined as any; }); g.add(c); this.o.add(g); this.hart.push({ x: s.x, z: s.z, r: 1.35 }); this.steine.push({ x: s.x, z: s.z, an: 0, ziel: 0, m: an, da, y }); });
    yield;
    // The great tree
    const by = hoehe(BAUM.x, BAUM.z) - 0.6; this.baum.y = by; m.baum.updateWorldMatrix(true, true); const bg = flach(m.baum.getObjectByName('baum')!), bm = stoff(new T.MeshStandardMaterial({ map: tex.rinde, normalMap: tex['rinde-normal'], roughness: 0.9, vertexColors: true }), { weich: 0.4, uni: { uFront: this.baum.front, uPuls: this.baum.puls }, kopf: 'uniform float uFront, uPuls; varying float vG;', vorn: 'varying float vG;', vertex: `\n#ifdef USE_COLOR\n vG = color.g;\n#endif\n w.y += atem(vec2(${BAUM.x}., ${BAUM.z}.)); { float h = max(position.y - 12., 0.); w.xz += uWind * sin(uT * .6 + position.x * .12) * h * h * .00016; }`,
      farbe: '', licht: `{ vec3 holz = texture2D(map, vMapUv).rgb; float ao = vColor.r; float l = dot(holz, vec3(.33)); outgoingLight = outgoingLight * .40; float sn = smoothstep(.5, .8, nW.y + (l - .5) * .7) * step(.1, ao); outgoingLight = mix(outgoingLight, vec3(.72, .8, .92) * (vec3(.016, .028, .048) * uHell + lampen(vW, nW, .5) + aurora(vec3(0., .8, -.6)) * .3) * ao, sn * .85);
        float an = smoothstep(vG - .02, vG + .10, uFront) * smoothstep(0., .08, uFront), rand = an * (1. - smoothstep(vG + .10, vG + .32, uFront)); float ader = (1. - smoothstep(.05, .20, l)) * .9 + .03; float fl = .6 + .4 * sin(vG * 60. - uT * 2.2 + fbm(vW.xy * .5) * 6.); vec3 gold = mix(vec3(1., .42, .10), vec3(1., .80, .48), vG); outgoingLight += gold * (an * ader * (1.1 + vG * 1.8) * fl + rand * (.8 + ader * 3.)); outgoingLight += vec3(1., .5, .16) * uPuls * ader * (1. - smoothstep(.0, .45, vG)) * .9; }` });
    const col = bg.getAttribute('color') as T.BufferAttribute, nur = new T.BufferAttribute(new Float32Array(col.count * 3), 3); for (let i = 0; i < col.count; i++) nur.setXYZ(i, col.getX(i), col.getY(i), col.getZ(i)); bg.setAttribute('color', nur);
    yield; const bo = new T.Mesh(bg, bm); bo.position.set(BAUM.x, by, BAUM.z); bo.castShadow = true; bo.receiveShadow = true; huelle(bo, 9); auslese.nimm(bo); bo.customDepthMaterial = (bm as any).userData.tiefe(); this.o.add(bo);
    // Lights at the branch ends, and fine sparks along the boughs
    yield; const pos = bg.getAttribute('position') as T.BufferAttribute, L = new Funken(4200, px), warm = [new T.Color('#ffb45e'), new T.Color('#ffd9a0'), new T.Color('#ff8f3c'), new T.Color('#fff0d8')]; let n = 0;
    const enden: T.Object3D[] = []; m.baum.traverse((o) => { if (/^licht_/.test(o.name)) enden.push(o); }); for (const o of enden) { yield; const p = o.getWorldPosition(new T.Vector3()); let best = 1, bd = 1e9; for (let i = 0; i < pos.count; i += 3) { const d = (pos.getX(i) - p.x) ** 2 + (pos.getY(i) - p.y) ** 2 + (pos.getZ(i) - p.z) ** 2; if (d < bd) { bd = d; best = nur.getY(i); } } L.setze(n, p.x + BAUM.x, p.y + by - 0.25, p.z + BAUM.z, warm[n % 4], 0.62, 1.25 + (n % 5) * 0.16, Math.min(0.9, best * 0.9), (n * 0.618) % 1); n++; }
    for (let i = 0; i < pos.count && n < 4200; i++) { const g = nur.getY(i); if (g < 0.35 || (rausch(i * 0.77, 5) + 1) / 2 > 0.12 + g * 0.16) continue; L.setze(n, pos.getX(i) + BAUM.x + rausch(i, 1) * 0.25, pos.getY(i) + by + rausch(i, 2) * 0.25, pos.getZ(i) + BAUM.z + rausch(i, 3) * 0.25, warm[i % 4], 0.40, 0.30 + 0.25 * ((i * 0.37) % 1), Math.min(0.92, g * 0.92), (i * 0.618) % 1); n++; }
    L.fertig(n); L.front = this.baum.front; (L.o.material as T.ShaderMaterial).uniforms.uFront = this.baum.front; this.baum.licht = L; this.o.add(L.o); this.hart.push({ x: BAUM.x, z: BAUM.z, r: 5 });
  }
  private fern!: Fernbaum; dispose() { this.fern.dispose(); }
  /** Lanterns wake baubles. Which stone wakes is decided by the puzzle. */
  weckeStein(i: number) { const s = this.steine[i]; if (s.ziel) return; s.ziel = 1; this.onStein(i); }
  schritt(dt: number, t: number, leute: { x: number; z: number; c: T.Color }[]) {
    let neu = false; for (const b of this.tannen) { if (b.an < 0) { for (const p of leute) if (Math.hypot(p.x - b.x, p.z - b.z) < 5.6) { b.an = t; b.c.copy(BERNSTEIN).lerp(p.c, 0.45); b.kugeln.map((k) => ({ k, d: Math.hypot(k.x - p.x, k.z - p.z) + k.y * 0.35 })).sort((a, c) => a.d - c.d).forEach(({ k }, i) => { k.ab = t + 0.12 + i * 0.17; k.ziel = 1; k.c.copy(BERNSTEIN).lerp(p.c, 0.10 + 0.5 * ((i * 0.618) % 1)); }); this.onSchnee(b.x, b.z); break; } if (b.an < 0) continue; }
      if (t - b.an > 12 && b.licht > 0.99) continue; b.licht = Math.min(1, Math.max(0, (t - b.an) / 3.2)); neu = true; for (const k of b.kugeln) { if (t < k.ab) continue; if (k.k === 0) this.onKugel(k.nr, k.x, k.z); const s = t - k.ab; k.k = Math.min(1, s / 0.25) * (1 + 1.6 * Math.exp(-s * 2.2)); } }
    if (neu) { this.alle.forEach((k, i) => { this.kAn.setX(i, k.k); this.kFarbe.setXYZ(i, k.c.r, k.c.g, k.c.b); this.schein.setze(i, k.x, k.y, k.z, k.c, k.k * 0.26, k.k > 0 ? 1.3 : 0); }); this.kAn.needsUpdate = this.kFarbe.needsUpdate = true; this.schein.fertig(this.alle.length); }
    this.steine.forEach((s) => { s.an += (s.ziel - s.an) * Math.min(1, dt * 1.4); s.m.value = s.an; }); this.baum.puls.value *= Math.exp(-dt * 0.55);
  }
  lichter(): { x: number; z: number; r: number; c: T.Color; k: number }[] {
    const l = this.tannen.filter((b) => b.licht > 0).map((b) => ({ x: b.x, z: b.z, r: 9, c: b.c, k: b.licht * 0.20 })); const st = new T.Color('#ff9a40'); for (const s of this.steine) if (s.an > 0.01) l.push({ x: s.x, z: s.z, r: 6, c: st, k: s.an * 0.2 }); const f = this.baum.front.value; if (f > 0.02 || this.baum.puls.value > 0.02) l.push({ x: BAUM.x, z: BAUM.z, r: 18 + f * 44, c: BERNSTEIN, k: Math.min(1, f * 1.1) * 0.55 + this.baum.puls.value * 0.07 }); return l;
  }
  baumY() { return this.baum.y + hebt(BAUM.x, BAUM.z) * G.uZug.value; }
}
export const SPIELER = FARBEN.map((f) => new T.Color(f));
