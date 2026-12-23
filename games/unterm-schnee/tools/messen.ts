import type { WebGLRenderer, WebGLRenderTarget } from 'three';

/** Read the resolved RGBA16F scene before any bloom or colour correction. */
export function pruefe(gl: WebGLRenderer, rt: WebGLRenderTarget) {
  const { width, height } = rt, data = new Uint16Array(width * height * 4);
  gl.readRenderTargetPixels(rt, 0, 0, width, height, data);
  const error = gl.getContext().getError();
  if (error || !data.some(Boolean)) throw new Error('HDR readback failed, GL error ' + error);
  let nan = 0, inf = 0, negativ = 0;
  for (let i = 0; i < data.length; i += 4) {
    let n = false, f = false, m = false;
    for (let j = i; j < i + 3; j++) {
      const bits = data[j], abs = bits & 0x7fff;
      n ||= abs > 0x7c00;
      f ||= abs === 0x7c00;
      m ||= bits > 0x8000 && abs < 0x7c00;
    }
    if (n) nan++;
    if (f) inf++;
    if (m) negativ++;
  }
  return { nan, inf, negativ };
}

/** Warm median including reflections, shadows and postprocessing. Read one pixel to wait for the GPU. */
export function messe(gl: WebGLRenderer, male: () => void, frames: number) {
  const ctx = gl.getContext(), pixel = new Uint8Array(4), times: number[] = [];
  gl.info.autoReset = false;
  for (let i = 0; i <= frames; i++) {
    gl.info.reset();
    const t = performance.now();
    male();
    ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, pixel);
    if (i) times.push(performance.now() - t);
  }
  const { calls, triangles } = gl.info.render;
  return { calls, triangles, textures: gl.info.memory.textures, ms: Math.round(times.sort((a, b) => a - b)[frames >> 1]) };
}
