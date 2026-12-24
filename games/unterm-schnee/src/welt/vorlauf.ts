import * as T from 'three';
import { NUR_SCHATTEN } from './auslese.ts';
/** So many milliseconds of one picture the preparation of the next place may take. Where a picture takes long anyway, it is a tenth of that. */
const ANTEIL = 5, HOECHSTENS = 40;
/** Does long work in small pieces between the pictures, so that the game never stands still. While nothing is shown, it hurries. */
export class Haeppchen {
  private seit = 0; anteil = ANTEIL; private eilig: () => boolean;
  constructor(eilig: () => boolean) { this.eilig = eilig; this.seit = performance.now(); }
  /** Waits until the graphics chip has done everything asked of it so far. What piles up there would stop the game later. */
  async leer(gl: T.WebGLRenderer) { const g = gl.getContext() as WebGL2RenderingContext, f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0), s = performance.now(); g.flush(); do await this.luft(true); while (f && performance.now() - s < 4000 && g.clientWaitSync(f, 0, 0) === g.TIMEOUT_EXPIRED); if (f) g.deleteSync(f); }
  /** Waits for the next picture if this one has had its share. `sofort` always waits. */
  async luft(sofort = false) { const e = this.eilig(); if (!sofort && performance.now() - this.seit < (e ? HOECHSTENS : this.anteil)) return; const vor = performance.now(); await new Promise<void>((r) => { if (e || document.hidden) { setTimeout(r, 0); return; } let da = false; const f = () => { if (!da) { da = true; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 200); }); this.seit = performance.now(); if (!e) this.anteil = Math.max(ANTEIL, Math.min(HOECHSTENS, (this.seit - vor) / 10)); }
}
/** Loads a picture and unpacks it beside the game. Browsers that cannot do that take the slow way. */
export async function ladeBild(url: string): Promise<T.Texture> {
  try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); const b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new T.Texture(b as unknown as HTMLImageElement); t.flipY = false; t.needsUpdate = true; t.addEventListener('dispose', () => b.close()); return t; } catch { return new T.TextureLoader().loadAsync(url); }
}
type Ding = T.Mesh & { isInstancedMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSkinnedMesh?: boolean; count: number; instanceColor?: T.InstancedBufferAttribute | null };
/** What three.js draws a shadow with when a thing brings nothing of its own. Kept, so that its shader stays. */
const TIEFE = new T.MeshDepthMaterial();
const zeichenbar = (o: T.Object3D): Ding[] => { const l: Ding[] = []; o.traverse((q) => { const d = q as Ding; if ((d.isMesh || d.isPoints || d.isLine) && d.geometry && d.material) l.push(d); }); return l; }, KEHRT: Record<number, T.Side> = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide };
const bilder = (o: T.Object3D) => { const l = new Set<T.Texture>(); for (const d of zeichenbar(o)) for (const m of [d.material, d.customDepthMaterial].flat()) if (m) { for (const x of Object.values(m)) if (x instanceof T.Texture) l.add(x); for (const u of Object.values((m as T.ShaderMaterial).uniforms ?? {})) if (u?.value instanceof T.Texture) l.add(u.value); } return l; };
/**
 * Brings everything a place needs to the graphics chip while the place before is still running: shaders, pictures and shapes, a little with every picture.
 * `ziel` is the picture the world is drawn into. Shaders depend on it, so without it all of them would be compiled once more on arrival. `gaeste` come along from place to place.
 */
export async function waerme(gl: T.WebGLRenderer, szene: T.Scene, cam: T.PerspectiveCamera, ziel: T.WebGLRenderTarget, gaeste: T.Object3D[], h: Haeppchen, extra: T.Texture[] = [], neben: [T.Object3D, T.Camera][] = []) {
  const klein = new T.WebGLRenderTarget(32, 18, { type: ziel.texture.type, samples: ziel.samples }), auge = cam.clone(), mit = <R>(f: () => R): R => { const r = gl.getRenderTarget(), auto = gl.autoClear; gl.setRenderTarget(klein); gl.autoClear = true; try { return f(); } finally { gl.setRenderTarget(r); gl.autoClear = auto; } }; auge.layers.enableAll();
  szene.updateMatrixWorld(true); const alle = [szene, ...gaeste].flatMap(zeichenbar), fertig = new Set<string>(), warten: Promise<unknown>[] = [], nebenher = !!gl.getContext().getExtension('KHR_parallel_shader_compile'), pause = () => (nebenher ? h.luft() : h.leer(gl));
  const uebersetze = (d: Ding, m: T.Material) => { const k = [m.uuid, m.side, d.isInstancedMesh, !!d.instanceColor, d.isSkinnedMesh, d.receiveShadow, Object.keys(d.geometry.attributes).join(), Object.keys(d.geometry.morphAttributes).join()].join(' '); if (fertig.has(k)) return false; fertig.add(k); const alt = d.material, kinder = d.children; d.material = m; d.children = []; try { warten.push(mit(() => gl.compileAsync(d, auge, szene)).catch(() => {})); } finally { d.material = alt; d.children = kinder; } return true; };
  for (const d of alle) {
    if (d.layers.mask !== 1 << NUR_SCHATTEN) for (const m of [d.material].flat()) if (uebersetze(d, m)) await pause();
    // What throws a shadow is drawn once more with this one, set up as three.js does it.
    const t = (d.customDepthMaterial ?? TIEFE) as T.MeshDepthMaterial, m = [d.material].flat()[0] as T.MeshStandardMaterial; if (d.castShadow && gl.shadowMap.enabled) { t.side = m.shadowSide ?? KEHRT[m.side]; t.alphaTest = m.alphaTest; t.map = m.map ?? null; if (uebersetze(d, t)) await pause(); }
  }
  for (const [s, c] of neben) { warten.push(mit(() => gl.compileAsync(s, c)).catch(() => {})); await pause(); }
  await Promise.all(warten);
  for (const t of new Set([...extra, ...bilder(szene)])) { if ((t as any).isRenderTargetTexture || !t.image || (t.image as any).width === 0) continue; gl.initTexture(t); await h.leer(gl); }
  // Draw every thing once, very small. All others wait on a layer nobody looks at.
  const zeigt = szene.onBeforeRender, l = zeichenbar(szene); auge.layers.set(30);
  for (let i = 0; i < l.length; ) {
    await h.leer(gl); const s = performance.now(), sichtbar: T.Object3D[] = [], alt = l.map((d) => d.layers.mask); szene.traverse((q) => { if (!q.visible) { sichtbar.push(q); q.visible = true; } }); szene.onBeforeRender = () => {}; const lampen: [T.Light, number][] = []; szene.traverse((q) => { if ((q as T.Light).isLight) { lampen.push([q as T.Light, q.layers.mask]); q.layers.enable(30); } }); for (const d of l) d.layers.set(29);
    const schatten = lampen.map(([q]) => (q as T.DirectionalLight).shadow?.camera?.layers).filter(Boolean).map((q) => [q, q.mask] as const); for (const [q] of schatten) q.set(30);
    try { let menge = 0; do { const d = l[i++], n = d.count, k = d.frustumCulled, g = d.geometry as T.InstancedBufferGeometry; d.layers.set(30); d.frustumCulled = false; if (d.isInstancedMesh) d.count = 1; const gn = g.isInstancedBufferGeometry ? g.instanceCount : 0; if (gn) g.instanceCount = 1; mit(() => gl.render(szene, auge)); if (gn) g.instanceCount = gn; if (d.isInstancedMesh) d.count = n; d.frustumCulled = k; d.layers.set(29); for (const a of Object.values(g.attributes)) menge += (a.array as Float32Array).byteLength ?? 0; if (menge > 3e6) break; } while (i < l.length && performance.now() - s < h.anteil); } finally { szene.onBeforeRender = zeigt; l.forEach((d, j) => (d.layers.mask = alt[j])); for (const q of sichtbar) q.visible = false; for (const [q, m] of lampen) q.layers.mask = m; for (const [q, m] of schatten) (q as T.Layers).mask = m; }
  }
  await h.leer(gl); klein.dispose();
}
