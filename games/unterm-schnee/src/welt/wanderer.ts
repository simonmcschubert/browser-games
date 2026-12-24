import * as T from 'three';
import { SEE, EIS_Y, hebt, hoehe } from '../regeln.ts';
import { G, stoff } from './glsl.ts';
export const boden = (x: number, z: number) => Math.max(hoehe(x, z), Math.hypot(x - SEE.x, z - SEE.z) < SEE.r + 5 ? EIS_Y : -99) + hebt(x, z) * G.uZug.value;
/** A hooded traveller: coat, waving scarf, swinging lantern. */
export class Wanderer {
  /** A snowman may borrow the scarf. */ schal: T.Object3D; o = new T.Group(); licht = new T.Vector3(); hell = 0; an = true; /** Holds the lantern up; `hoch` follows, 0 to 1. */ hebt = false; hoch = 0; dreh = Math.PI; private leib = new T.Group(); private l: T.Object3D; private r: T.Object3D; private stab: T.Object3D; private lampe = new T.Group(); private gang = 0; private tempo = 0; private uSchritt = { value: 0 }; private uW = { value: new T.Vector4() }; private uAn = { value: 0 }; private pend = new T.Vector2(); private pv = new T.Vector2(); private alt = new T.Vector3(); private av = new T.Vector3(); private haken = new T.Vector3(); onSchritt: (x: number, z: number, a: number, seite: number) => void = () => {}; private seite = 1; private lauf = 0;
  constructor(vorlage: T.Object3D, tex: Record<string, T.Texture>, farbe: T.Color, nr: number) {
    const v = vorlage.clone(true), w = this.uW, uAn = this.uAn;
    const uni = { uW: w, uAn, uFaden: { value: farbe.clone() }, uDocht: { value: farbe }, uLicht: { value: this.licht }, uSchritt: this.uSchritt };
    const vorn = 'uniform vec4 uW; uniform float uSchritt; varying vec3 vL;';
    const kopf = 'uniform vec4 uW; uniform float uAn; uniform vec3 uFaden, uDocht, uLicht; varying vec3 vL;';
    const p = (o: T.MeshStandardMaterialParameters, s: Parameters<typeof stoff>[1]) => stoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o }), { uni, vorn, kopf, schatten: true, ...s, vertex: 'vL = position; ' + (s!.vertex ?? '') });
    // The scarf and the coat pick up light from the actual swinging wick.
    const wolle = `
      vec3 V = richtung(cameraPosition - vW), L = uLicht - vW;
      float rim = 1. - clamp(dot(nW, V), 0., 1.);
      float weich = max(0., dot(nW, richtung(L)) * .64 + .36);
      vec3 gold = mix(uDocht, vec3(1., .54, .20), .25);
      vec3 faser = mix(vec3(.24, .33, .50), uFaden, .19);
      outgoingLight += faser * rim * rim * (.12 + .48 * max(nW.y, 0.)) * vColor.r;
      outgoingLight += gold * (.22 * diffuseColor.rgb + .044 + rim * rim * .22) * weich * uAn * vColor.r / (.20 + dot(L, L) * 2.4);
    `;
    const stoffe: Record<string, T.Material> = {
      // The red vertex channel holds baked occlusion, green distinguishes braid,
      // knitted edging, shoulder cape, mittens and the long panels of the coat.
      mantel: p({ map: tex.mantel, normalMap: tex['mantel-normal'], side: T.DoubleSide }, {
        weich: .45, vertex: `
          float saum = 1. - smoothstep(.08, .94, position.y);
          float seite = 1. - smoothstep(-.12, .12, position.x) * 2.;
          vec3 vorne = mat3(modelMatrix) * vec3(0., 0., 1.);
          vec3 rechts = mat3(modelMatrix) * vec3(1., 0., 0.);
          float bein = seite * uSchritt * uW.z;
          // Follow the boot on each side and lift the whole front edge as it passes.
          float schub = abs(uSchritt) * uW.z;
          float falte = smoothstep(-.24, .20, vL.z) * 2. - 1.;
          w.xyz += (vorne * (.19 * bein + .175 * falte * schub - .035 * uW.z) + rechts * sin(uT * 2.5 + uW.w + vL.y * 6.) * .021) * saum * saum;
          w.y += saum * (.046 * schub + .024 * uW.z);
          float zipfel = smoothstep(1.38, 1.53, position.y) * (1. - smoothstep(-.35, -.09, position.z));
          w.xyz += (vorne * .084 * cos(uW.w) + vec3(0., .068 * sin(uW.w), 0.)) * zipfel;
          if (position.x < -.25 && position.y > .65) w.xyz -= vorne * uSchritt * uW.z * (1. - smoothstep(.76, 1.21, position.y)) * .135;
        `,
        farbe: `
          float k = vColor.g;
          vec3 filz = (diffuseColor.rgb * 5. + .029) * mix(vec3(.48, .55, .69), uFaden * 3.2, .9) + uFaden * .022;
          vec3 borte = mix(vec3(.46, .26, .086), vec3(.71, .52, .26), uAn * .65);
          if (k < .2) filz = borte;
          else if (k < .4) filz = mix(filz, uFaden * .7, .52);
          else if (k < .6) filz = filz * 1.25 + .024;
          else if (k < .84) filz = vec3(.065, .032, .019);
          diffuseColor.rgb = filz * vColor.r;
        `,
        licht: `{ ${wolle}
          float sn = smoothstep(.69, 1., nW.y + (fbm(vL.xz * 11. + vL.y * 5.) - .5) * 1.15);
          vec3 reif = vec3(.72, .8, .92) * (vec3(.026, .037, .065) * uHell + lampen(vW, nW, .5) * .46 + aurora(vec3(0., .8, -.6)) * .3);
          outgoingLight = mix(outgoingLight, reif, sn * .64);
          if (vColor.g < .2) outgoingLight += borte * vColor.r * (.084 + .35 * weich * uAn);
        }`
      }),
      innen: new T.MeshBasicMaterial({ color: '#010102', side: T.DoubleSide }),
      schal: p({ map: tex['1-strick'], side: T.DoubleSide }, {
        weich: .6, vertex: `
          float u = 1. - smoothstep(-1., 0., position.y);
          float seite = position.x + .08 * u - .046 * sin(6. * u);
          float wind = uT * 3.8 + uW.w - u * 5. + seite * 5.;
          vec2 zug = -uW.xy * (.48 + .065 * sin(wind)) + uWind * .13;
          w.xz += zug * u - (mat3(modelMatrix) * vec3(0., 0., .077)).xz * u + vec2(uW.y + .15, -uW.x + .075) * sin(wind) * u * .105;
          w.y += dot(zug, zug) * u * u * .83 + sin(wind - .45) * u * .038;
          vMapUv = position.y < .1 ? vec2(uv.x, uv.y * 5.) : vec2(uv.y, uv.x * 11.);
        `,
        farbe: `
          float muster = diffuseColor.r * (vL.y < .1 ? 1. : .40);
          diffuseColor.rgb = mix(uFaden * .62, uFaden * .75 + .2, muster * .9) * vColor.r;
        `,
        licht: `{ ${wolle} outgoingLight += diffuseColor.rgb * .30; }`
      }),
      leder: p({ color: '#543932', roughness: .72 }, { licht: 'outgoingLight += vec3(.022, .017, .015) * vColor.r * smoothstep(.1, .9, nW.y);' }),
      holz: p({ map: tex.rinde, color: '#97765a' }, { licht: 'if (vColor.g < .2) outgoingLight = vec3(.29, .146, .045) * (.25 + .75 * uAn) * vColor.r;' }),
      eisen: p({ color: '#715034', metalness: .48, roughness: .39 }, { licht: 'outgoingLight += vec3(.45, .22, .051) * uAn * (.15 + .72 * abs(nW.y)) * vColor.r;' }),
      glas: p({ color: '#000000', transparent: true, depthWrite: false, blending: T.AdditiveBlending }, { licht: 'outgoingLight = mix(uDocht, vec3(1., .75, .42), .21) * uAn * (.60 + .72 * vColor.r);' }),
      flamme: p({ color: '#000000' }, { vertex: 'w.x += sin(uT * 9. + uW.w) * .009 * smoothstep(-.24, -.18, position.y);', licht: 'outgoingLight = mix(uDocht, vec3(1., .85, .6), .6) * uAn * 9.;' }),
    };
    v.traverse((o) => { const m = o as T.Mesh; if (!m.isMesh) return; const n = (m.material as T.Material).name; m.material = stoffe[n]; m.castShadow = !['glas', 'flamme', 'eisen'].includes(n); m.receiveShadow = !['glas', 'flamme'].includes(n); m.frustumCulled = false; if ((m.material as any).userData.tiefe && m.castShadow) m.customDepthMaterial = (m.material as any).userData.tiefe(); if (n === 'glas') m.renderOrder = 4; });
    const f = (n: string) => v.getObjectByName(n)!; this.l = f('stiefel_l'); this.r = f('stiefel_r'); this.stab = f('stab'); this.haken.copy(f('haken').position); const la = f('laterne'); this.lampe.position.copy(la.position); la.position.set(0, 0, 0); this.lampe.add(la); w.value.w = nr * 1.7;
    this.schal = f('schal'); this.leib.add(f('koerper'), this.schal, this.stab, this.lampe); this.o.add(this.leib, this.l, this.r); const s = [1, 0.96, 1.05, 0.93, 1.03, 0.98, 1.07, 0.95][nr % 8]; this.o.scale.set(s * (1 + .055 * Math.sin(nr * 2.3)), s, s);
  }
  /** Position, wanted direction and speed in m/s. */
  schritt(dt: number, x: number, y: number, z: number, vx: number, vz: number, grund?: (x: number, z: number) => number) {
    const v = Math.hypot(vx, vz), t = G.uT.value; this.tempo += (v - this.tempo) * Math.min(1, dt * 7); if (v > 0.3) { let d = Math.atan2(vx, vz) - this.dreh; d = Math.atan2(Math.sin(d), Math.cos(d)); this.dreh += d * Math.min(1, dt * 6.5); }
    const k = Math.min(1, this.tempo / 4.3); this.gang += dt * (this.tempo > 0.15 ? 2.2 + this.tempo * 1.35 : 0); const s = Math.sin(this.gang), c = Math.cos(this.gang); this.o.position.set(x, y - 0.03, z); this.o.rotation.y = this.dreh;
    // Keep the supporting sole on the ground as the boot swings about the hip.
    // The other heel rises through the middle of the step.
    this.uSchritt.value = s;
    const vor = Math.sin(this.dreh), quer = Math.cos(this.dreh);
    const stiefel = (f: T.Object3D, seite: number) => {
      const luft = Math.max(0, c * seite), a = -s * seite * .485 * k;
      f.rotation.x = a;
      const seiten = f.position.x * this.o.scale.x;
      const schritt = (.048 * Math.cos(a) - .85 * Math.sin(a)) * this.o.scale.z;
      const bodenY = grund?.(x + seiten * quer + schritt * vor, z - seiten * vor + schritt * quer) ?? y;
      const hang = T.MathUtils.clamp((bodenY - y) / this.o.scale.y, -.15, .15);
      f.position.y = hang + .85 * Math.cos(a) + Math.max(.19 * Math.sin(a), -.096 * Math.sin(a)) + luft * luft * .135 * k;
    };
    stiefel(this.l, 1); stiefel(this.r, -1);
    this.leib.position.y = (.012 + c * c * .04) * k + Math.sin(t * 1.4 + this.uW.value.w) * .007;
    this.leib.rotation.set(.025 + .066 * k, s * .058 * k, -c * .028 * k);
    this.hoch += ((this.hebt ? 1 : 0) - this.hoch) * Math.min(1, dt * 6);
    this.stab.rotation.x = -s * .12 * k;
    this.stab.position.y = 1 - this.leib.position.y + Math.max(0, -c) * .06 * k + this.hoch * .5;
    this.lampe.position.copy(this.haken).sub(this.stab.position).applyQuaternion(this.stab.quaternion).add(this.stab.position); this.lampe.position.y += this.hoch * .5;
    if (this.tempo > 0.4) { this.lauf += dt * (2.2 + this.tempo * 1.35); if (this.lauf > Math.PI) { this.lauf -= Math.PI; this.seite *= -1; const q = this.dreh; this.onSchritt(x + Math.cos(q) * 0.14 * this.seite, z - Math.sin(q) * 0.14 * this.seite, q, this.seite); } }
    // The lantern swings like a pendulum behind every change of speed.
    this.o.updateWorldMatrix(true, true); const h = this.lampe.getWorldPosition(new T.Vector3()), nv = h.clone().sub(this.alt).divideScalar(Math.max(dt, 0.001)); if (nv.length() > 20) nv.set(0, 0, 0); const ax = (nv.x - this.av.x) / Math.max(dt, 0.001), az = (nv.z - this.av.z) / Math.max(dt, 0.001); this.av.copy(nv); this.alt.copy(h); const cs = Math.cos(this.dreh), sn = Math.sin(this.dreh), lx = ax * cs - az * sn, lz = ax * sn + az * cs, B = (q: number) => Math.max(-14, Math.min(14, q));
    this.pv.x += (-this.pend.x * 38 - B(lx) * 1.1 - this.pv.x * 1.9 + Math.sin(t * 1.3 + this.uW.value.w) * 0.5) * dt; this.pv.y += (-this.pend.y * 38 - B(lz) * 1.1 - this.pv.y * 1.9) * dt; this.pend.addScaledVector(this.pv, dt); this.pend.clampScalar(-0.7, 0.7); this.lampe.rotation.set(-this.pend.y, 0, this.pend.x);
    this.uW.value.set(Math.sin(this.dreh) * k, Math.cos(this.dreh) * k, k, this.uW.value.w); this.hell += ((this.an ? 1 : 0) - this.hell) * Math.min(1, dt * 2.5); this.uAn.value = this.hell * (0.93 + 0.07 * Math.sin(t * 11 + this.uW.value.w) * Math.sin(t * 6.1)); this.lampe.children[0].localToWorld(this.licht.set(0, -0.2, 0));
  }
}
