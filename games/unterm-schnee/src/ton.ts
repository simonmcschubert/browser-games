import { TON } from './dateien.ts';
import { melde } from './netz.ts';
/** Music in layers, wind, breath and all small sounds. Only on the TV. */
let ctx: AudioContext | null = null, aus: GainNode, hall: ConvolverNode; const clips = new Map<string, AudioBuffer>(); let offen = 0; const schleifen = new Map<string, { g: GainNode; q: AudioBufferSourceNode }>(), soll = new Map<string, number>(), zuletzt = new Map<string, number>();
export function start() {
  if (ctx) { void ctx.resume(); return; }
  try {
    ctx = new AudioContext(); const k = ctx.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 4; k.connect(ctx.destination); aus = ctx.createGain(); aus.connect(k);
    // A wide, cold echo for everything small.
    const n = Math.round(ctx.sampleRate * 3.2), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let t = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1, a = i / n; t += (w - t) * (0.5 - a * 0.4); d[i] = t * (1 - a) ** 3.2; } } hall = ctx.createConvolver(); hall.buffer = b; const h = ctx.createGain(); h.gain.value = 0.5; hall.connect(h).connect(k); void ctx.resume();
    for (const n of Object.keys(TON)) void lade(n);
  } catch (e) { ctx = null; melde('Ton', e); }
}
async function lade(n: string) { offen++; try { const r = await fetch(TON[n]); if (!r.ok) throw new Error(String(r.status)); clips.set(n, await ctx!.decodeAudioData(await r.arrayBuffer())); } catch (e) { console.warn('Klang fehlt', n, e); } offen--; if (!offen) pflege(); }
/** The music layers must start together; the breath runs with the world's clock. */
function pflege() { if (!ctx || offen) return; const t0 = ctx.currentTime + 0.1; for (const [n, v] of soll) if (!schleifen.has(n) && clips.has(n) && (v > 0 || /^m\d-/.test(n))) { const q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = clips.get(n)!; q.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(v, t0, 1.5); q.connect(g).connect(aus); q.start(t0); schleifen.set(n, { g, q }); } }
export function schleife(n: string, v: number, s = 1.6) { if (soll.get(n) === v) return; soll.set(n, v); const l = schleifen.get(n); if (l && ctx) l.g.gain.setTargetAtTime(v, ctx.currentTime, s); else pflege(); }
export function klang(n: string, vol = 1, o: { rate?: number; seite?: number; echo?: number; abstand?: number } = {}) {
  const b = clips.get(n); if (!ctx || !b) return; const t = ctx.currentTime; if (o.abstand && t - (zuletzt.get(n) ?? -9) < o.abstand) return; zuletzt.set(n, t); const q = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); q.buffer = b; q.playbackRate.value = o.rate ?? 1; g.gain.value = vol; p.pan.value = Math.max(-0.9, Math.min(0.9, o.seite ?? 0)); q.connect(g).connect(p); p.connect(aus); if (o.echo !== 0) { const e = ctx.createGain(); e.gain.value = o.echo ?? 0.35; p.connect(e).connect(hall); } q.start();
}
/** Fades out every loop that does not belong to this place. */
export function nur(re: RegExp) { for (const [n, v] of soll) if (v > 0 && !re.test(n)) schleife(n, 0, 1); }
export const laenge = (n: string) => clips.get(n)?.duration ?? 0;
export const lautstaerke = (v: number, s = 2) => { if (ctx) aus.gain.setTargetAtTime(v, ctx.currentTime, s); };
