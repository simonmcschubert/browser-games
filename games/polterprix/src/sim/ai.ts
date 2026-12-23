import { clamp, mod } from './math.ts';
import { spellFor, VOID } from './data.ts';
import { hazardPose } from './track.ts';
import { DRIFT_LEVELS, noInput, type Input, type Race, type Racer } from './race.ts';

/** Computer driver. It uses the same inputs as a player, so it obeys the same physics. */
export function drive(race: Race, r: Racer): Input {
  const o = noInput(), tr = race.track, L = race.L;
  if (race.time < 0) { o.gas = race.time > -0.9 + (r.i % 4) * 0.25; return o; }
  o.gas = true;
  const look = 7 + r.v * 0.42, s = mod(r.dist, L), sa = r.dist + look, hw = tr.hwAt(sa);
  r.ai.wob += 1 / 60;
  let x = tr.lineAt(sa) + (r.ai.lane + Math.sin(r.ai.wob * 0.7 + r.i) * 0.12) * hw;

  // Runes, pads and portals worth a small detour
  let best = 1e9;
  if (r.runes.length < 2 && r.runes[0] !== VOID && race.cfg.mode !== 'trial') for (let i = 0; i < tr.f.runes.length; i++) {
    const q = tr.f.runes[i], d = mod(q.s - s, L); if (d > 38 || d < 3 || race.runeCd[i] > 0.4) continue;
    const c = Math.abs(q.x - r.x) + d * 0.02 + ((q.type + r.i) % 3) * 0.8; if (c < best && Math.abs(q.x - r.x) < d * 0.4) { best = c; x = q.x; }
  }
  for (const p of tr.f.pads) { const d = mod(p.s - s, L); if (d < 34 && d > 2 && Math.abs(p.x - r.x) < d * 0.35 && best > 1.5) { x = p.x; best = 1; } }
  if (r.i % 3 === 0) for (const p of tr.f.portals) { const d = mod(p.s - s, L); if (d < 55 && d > 2 && Math.abs(p.x - r.x) < d * 0.3) { x = p.x; best = 0; } }
  for (const g of tr.f.ramps) { const d = mod(g.s - s, L); if (d < 30 && (g.x1 - g.x0) < tr.hwAt(g.s) * 1.7) { const c = (g.x0 + g.x1) / 2, over = tr.inGap(g.s + g.len + 1); if (over) x = clamp(x, g.x0 + 1.4, g.x1 - 1.4) || c; } }

  // Things to avoid
  const dodge = (zs: number, zx: number, rad: number) => { const d = tr.delta(s, zs); if (d > -1 && d < 26 && Math.abs(zx - x) < rad + 1.3) { const side = zx > hw * 0.35 ? -1 : zx < -hw * 0.35 ? 1 : x >= zx ? 1 : -1; x = zx + side * (rad + 1.7); } };
  for (const z of tr.f.hazards) {
    if (z.kind === 'geyser') continue;
    const d = tr.delta(s, z.s); if (Math.abs(d) > 70) continue;
    const eta = clamp(d / Math.max(8, r.v), 0, 2.5), p = hazardPose(z, race.time + eta, L);
    if (z.kind === 'stomper' && !p.on && hazardPose(z, race.time + eta + 0.25, L).h > 2) continue;
    dodge(p.s, p.x, z.r);
  }
  for (const p of race.puddles) dodge(p.s, p.x, 1.2);
  for (const d of race.drops) dodge(d.s, d.x, 1.4);
  if (r.cloudT > 0 && r.cloudCd <= 0) { const q = race.racers.filter(q => q !== r && Math.abs(q.dist - r.dist) < 14).sort((a, b) => Math.abs(a.dist - r.dist) - Math.abs(b.dist - r.dist))[0]; if (q) x = q.x; }
  if (race.candle && !race.candle.free && race.candle.holder !== r.i) { const h = race.racers[race.candle.holder], d = h.dist - r.dist; if (d > -2 && d < 16) x = h.x; if (d < -14) o.brake = r.v > 14; }
  x = clamp(x, -hw + 1.8, hw - 1.8);

  // Steering: follow the bend, then close in on the target line
  const k = tr.kAt(r.dist + r.v * 0.08), want = Math.atan2(x - r.x, look), need = k * r.v * 1.02 + (want - r.a) * 4.2;
  const maxTurn = (1.75 + (1.12 - 1.75) * clamp(r.v / 36, 0, 1)) * r.stats.turn * clamp(r.v / 14, 0.1, 1);
  const bend = (tr.kAt(r.dist + 6) + tr.kAt(r.dist + 14) + tr.kAt(r.dist + 22)) / 3 * r.v / maxTurn;
  if (r.driftDir) {
    o.steer = clamp((need / (maxTurn * r.driftDir) - 1.02) / 0.68, -1, 1) * r.driftDir;
    const enough = r.charge >= DRIFT_LEVELS[race.cfg.cls > 0 ? 1 : 0], stay = bend * r.driftDir > 0.36;
    o.drift = stay || (!enough && bend * r.driftDir > 0.12);
    if (r.a * r.driftDir > 0.55) o.drift = false;
  } else {
    o.steer = clamp(need / maxTurn, -1, 1);
    if (Math.abs(bend) > 0.62 && r.v > 16 && !r.helpless) { if (r.grounded && !r.prevDrift) { o.drift = true; } else o.drift = r.armed || r.prevDrift; if (o.drift) o.steer = Math.sign(bend) * Math.max(0.3, Math.abs(o.steer)); }
    if (Math.abs(bend) > 1.25) o.brake = r.v > 17;
  }
  // Tricks off ramps, and a hop over an incoming wave when skilled enough
  if (r.fromRamp && !r.trick && r.air > 0.12) o.drift = !r.prevDrift;
  if (r.grounded && !r.driftDir && (r.i + race.tick) % 3 === 0) for (const w of race.waves) { const d = tr.delta(w.dist, r.dist); if (w.owner !== r.i && d > 0 && d < 5 && r.ai.skill > 0.99) o.drift = !r.prevDrift; }

  const sp = spellFor(r.runes);
  if (sp && race.time > r.ai.castAt && race.time > 3) {
    const near = race.racers.some(q => q !== r && q.dist < r.dist && r.dist - q.dist < 16), front = r.rank > 0;
    const straight = Math.abs(bend) < 0.4;
    const ok = sp === 'tea' ? near : sp === 'hotseat' || sp === 'comet' ? straight : sp === 'wave' || sp === 'moths' || sp === 'switch' ? front : true;
    if (r.runes.length < 2 && sp !== 'switch' && race.time < r.ai.castAt + 5 && !near) return o;
    if (ok || race.time > r.ai.castAt + 7) o.cast = !r.prevCast;
  }
  return o;
}
