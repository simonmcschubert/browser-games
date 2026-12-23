import { C, CORK, LOOP, Track, type TrackShape } from './track.ts';

export interface TrackInfo { id: string; name: string; tag: string; level: 1 | 2 | 3; laps: number; grip?: number; gravity?: number; shape: TrackShape }

/** A climbing spiral. The road enters heading north on the west side and turns right. */
const spiral = (cx: number, cz: number, r: number, turns: number, y0: number, y1: number) => {
  const n = Math.round(turns * 8), out = [];
  for (let i = 0; i <= n; i++) { const a = (i / 8) * Math.PI * 2; out.push(C(cx - Math.cos(a) * r, y0 + ((y1 - y0) * i) / n, cz - Math.sin(a) * r)); }
  return out;
};
const N: [number, number] = [0, -1], W: [number, number] = [-1, 0];

export const TRACKS: TrackInfo[] = [
  {
    id: 'manor', name: 'Midnight Manor', tag: 'The furniture is getting out', level: 1, laps: 3,
    shape: {
      width: 16, edge: 'soft', cmds: [
        C(0, 0, 0), C(0, 2, -165, 45), C(100, 6, -220, 38), C(187, 8, -165, 34), C(132, 5, -77, 27), C(236, 6, -22, 34), C(236, 8, 100, 28), C(143, 6, 66, 27), C(77, 3, 143, 28), C(0, 0, 121, 34)],
      build: f => f.runeRow(0, 75).runeRow(1, 90, 4).runeRow(3, 60, 4).runeRow(5, 45, 4).runeRow(7, 45, 4).runeRow(9, 60)
        .pad(0, 110, -4).pad(2, 60, 3).pad(6, 55, 0).pad(9, 90, 3.5)
        .ramp(0, 130, { h: 1.9, len: 10, x0: -4.5, x1: 4.5 }).ramp(5, 70, { h: 2, len: 9 })
        .hazard('ghost', 2, 40, { amp: 5, period: 5 }).hazard('ghost', 8, 24, { amp: 5, period: 4.6 })
        .voidRune(4, 55, 0).portal(3, 12, 9.6, 4, 6, -3),
    },
  },
  {
    id: 'kitchen', name: 'Soup of the Day', tag: 'You are the special ingredient', level: 1, laps: 3,
    shape: {
      width: 15, edge: 'rail', cmds: [
        C(0, 0, 0), C(0, 0, -165, 34), C(115, 4, -185, 32), C(150, 11, -72, 30), C(60, 16, -66, 0, { edge: 'open' }), C(-45, 16, -62, 0), C(-112, 14, -58, 26), C(-106, 11, 22, 24), C(-190, 8, 42, 26), C(-186, 4, 150, 30), C(-72, 1, 150, 26), C(-72, 0, 84, 26), C(0, 0, 84, 27)],
      build: f => f.runeRow(0, 40).runeRow(2, 0, 4).runeRow(3, 45, 4).runeRow(6, 45, 4).runeRow(8, 55, 4).runeRow(10, 45, 4)
        .pad(0, 12, 0).pad(1, 60, 3).pad(9, 60, -3).pad(4, 60, 0)
        .ramp(0, 78, { h: 2.2, gap: 12 }).ramp(4, 20, { h: 2.2, gap: 13 })
        .hazard('stomper', 2, 40, { x: -3.4, period: 3.2 }).hazard('stomper', 2, 58, { x: 3.4, period: 3.2, phase: 0.5 })
        .hazard('roller', 9, 35, { amp: 60, period: 4.5, skin: 'pea' }).hazard('roller', 9, 35, { x: 4, amp: 60, period: 5.2, phase: 0.4, skin: 'pea' })
        .voidRune(7, 40, -5).portal(8, 10, 5.6, 9, -16),
    },
  },
  {
    id: 'library', name: 'Library of Loud Whispers', tag: 'Silence was never an option', level: 2, laps: 3,
    shape: {
      width: 14, edge: 'rail', cmds: [
        C(0, 0, 0), C(0, 0, -70), ...spiral(40, -152, 40, 1.5, 2, 40), CORK(1), C(80, 27, 50, 25), C(162, 22, 50, 28), C(162, 15, 148, 27), C(72, 10, 148, 24), C(72, 5, 222, 26), C(0, 0, 222, 28)],
      build: f => { const e = 15; f.runeRow(0, 40).runeRow(4, 10, 4).runeRow(8, 0, 4).runeRow(12, 10, 4).runeRow(e, 50, 4).runeRow(e + 3, 45, 4).runeRow(e + 5, 60)
        .pad(3, 10, 3).pad(7, 0, 3).pad(11, 0, 3).pad(14, 10, 0, 6).pad(e + 5, 85, 0)
        .ramp(e + 5, 115, { h: 2.4, gap: 14 }).ramp(e + 1, 46, { h: 2, x0: -7, x1: 0 })
        .hazard('stomper', e + 2, 50, { x: 0, period: 3 }).hazard('ghost', 9, 0, { amp: 4, period: 4 }).hazard('stomper', e + 4, 45, { x: -3, period: 2.7, phase: 0.3 }).hazard('stomper', e, 25, { x: 3, period: 2.7 })
        .voidRune(14, 60, 0).voidRune(7, 12, -5); },
    },
  },
  {
    id: 'carnival', name: 'Carnival Carnivore', tag: 'The rides ride you', level: 2, laps: 3,
    shape: {
      width: 15, edge: 'rail', cmds: [
        C(0, 0, 0), LOOP(0, 0, -80, N, 18, 26, { w: 13 }), C(26, 0, -200, 30), C(118, 2, -200, 28), C(118, 4, -118, 24), C(200, 6, -118, 28), C(200, 9, 8, 28), C(118, 9, 8, 25), C(118, 5, 118, 28), LOOP(30, 4, 118, W, 17, -26, { w: 13 }), C(-75, 1, 144, 30), C(-75, 0, 72, 25), C(0, 0, 72, 26)],
      build: f => f.runeRow(0, 25).runeRow(2, -30).runeRow(3, 35, 4).runeRow(5, 40, 4).runeRow(7, 30, 4).runeRow(9, 125, 4).runeRow(11, 30, 4)
        .pad(0, 42, 0, 6).pad(8, 48, 0, 6).pad(4, 40, 3)
        .ramp(2, 50, { h: 2.2, x0: -7.5, x1: -1 }).ramp(5, 58, { h: 2.4, gap: 13 })
        .hazard('geyser', 7, 45, { x: -3.5, period: 2.6 }).hazard('geyser', 7, 62, { x: 3.5, period: 2.6, phase: 0.5 })
        .hazard('pendulum', 3, 58, { amp: 5.5, period: 3.4 }).hazard('roller', 10, 34, { amp: 55, period: 4, x: 3, skin: 'ball' })
        .voidRune(6, 50, 0).portal(4, 14, -5.7, 5, 6),
    },
  },
  {
    id: 'clockwork', name: 'Clockwork Thunder', tag: 'Late is late', level: 2, laps: 3,
    shape: {
      width: 15, edge: 'rail', cmds: [
        C(0, 0, 0), C(0, 0, -96, 24), C(64, 0, -96, 24), C(64, 2, -182, 25), C(-24, 4, -182, 25), C(-24, 7, -270, 28), C(118, 11, -270, 32), C(118, 13, -160, 25), C(196, 13, -160, 27), C(196, 10, -30, 26), C(118, 8, -30, 24), C(118, 4, 92, 28), C(0, 0, 92, 30)],
      build: f => f.runeRow(0, 40).runeRow(2, 45, 4).runeRow(4, 45, 4).runeRow(5, 90).runeRow(7, 40, 4).runeRow(9, 40, 4).runeRow(11, 60)
        .pad(0, 55, 0).pad(5, 70, 0).pad(8, 85, 3).pad(11, 90, -3)
        .hazard('pendulum', 1, 38, { amp: 5.5, period: 3 }).hazard('pendulum', 3, 50, { amp: 5.5, period: 3, phase: 0.3 }).hazard('pendulum', 5, 110, { amp: 5.5, period: 3, phase: 0.6 })
        .hazard('stomper', 8, 45, { x: -3.2, period: 2.4 }).hazard('stomper', 8, 62, { x: 3.2, period: 2.4, phase: 0.5 })
        .hazard('roller', 11, 25, { amp: 70, period: 4.6, skin: 'gear' })
        .ramp(6, 52, { h: 2.3, gap: 12 })
        .voidRune(6, 20, -5.5).portal(9, 10, -5.8, 10, 4),
    },
  },
  {
    id: 'ballroom', name: 'The Drowned Ballroom', tag: 'Last dance, 200 metres down', level: 2, laps: 3, gravity: 0.5,
    shape: {
      width: 17, edge: 'rail', cmds: [
        C(0, 30, 0), C(0, 30, -160, 55), C(150, 26, -160, 50, { edge: 'open' }), C(150, 21, -20, 36), C(62, 17, -20, 32), C(62, 12, 92, 42), C(190, 8, 92, 36), C(190, 5, 196, 42), CORK(-1), C(-86, 18, 196, 42), C(-86, 26, 88, 32), C(0, 30, 88, 32)],
      build: f => f.runeRow(0, 40).runeRow(1, 90, 4).runeRow(3, 45, 4).runeRow(5, 60).runeRow(7, 60, 4).runeRow(9, 60).runeRow(10, 45, 4)
        .pad(0, 60, 0).pad(4, 45, 0).pad(7, 75, 0, 6).pad(9, 85, 3)
        .ramp(0, 78, { h: 2.4, gap: 18 }).ramp(2, 78, { h: 2.4, gap: 19 })
        .hazard('geyser', 1, 40, { x: -4, period: 3 }).hazard('geyser', 1, 56, { x: 4, period: 3, phase: 0.5 }).hazard('geyser', 9, 30, { x: 0, period: 2.8 })
        .hazard('ghost', 5, 30, { amp: 6, period: 5 }).hazard('pendulum', 6, 50, { amp: 6, period: 4 })
        .voidRune(8, 100, 0).voidRune(4, 20, 6),
    },
  },
  {
    id: 'freezer', name: 'Frostbite Pantry', tag: 'Best before 1893', level: 3, laps: 3, grip: 0.62,
    shape: {
      width: 18, edge: 'soft', cmds: [
        C(0, 0, 0), C(0, 0, -170, 45), C(-104, 4, -190, 32), C(-104, 9, -92, 32), C(-215, 13, -92, 42), C(-215, 15, 62, 36), C(-124, 12, 62, 32), C(-124, 6, 176, 40), C(0, 0, 176, 48)],
      build: f => f.runeRow(0, 45).runeRow(1, 80, 4).runeRow(3, 45, 4).runeRow(4, 80).runeRow(6, 45, 4).runeRow(7, 75).runeRow(8, 90, 4)
        .pad(0, 65, -4).pad(4, 65, 4).pad(5, 60, 4).pad(8, 75, 0)
        .ramp(0, 90, { h: 2, len: 10, x0: -9, x1: 0 }).ramp(4, 108, { h: 2.4, gap: 12 }).ramp(6, 65, { h: 2.2, len: 10 })
        .hazard('pillar', 2, 60, { x: -3 }).hazard('pillar', 2, 74, { x: 3.5 }).hazard('pillar', 5, 40, { x: 1 })
        .hazard('roller', 8, 40, { amp: 75, period: 5, x: -3, skin: 'snow', r: 2 }).hazard('roller', 8, 40, { amp: 75, period: 6, x: 4, phase: 0.5, skin: 'snow', r: 2 })
        .voidRune(5, 25, -7).portal(3, 14, -10.4, 4, 4),
    },
  },
  {
    id: 'attic', name: 'Attic of Stars', tag: 'Mind your head. And your feet', level: 3, laps: 3,
    shape: {
      width: 15, edge: 'rail', cmds: [
        C(0, 0, 0), LOOP(0, 0, -75, N, 19, 27, { w: 13 }), C(27, 0, -225, 32), C(135, 6, -225, 30), C(135, 12, -140, 25), C(218, 16, -140, 30), CORK(0.5), C(218, 25, 30, 34, { inv: true }), C(118, 25, 30, 30, { inv: true }),
        CORK(0.5, 0.5), C(118, 12, 190, 32), C(38, 8, 190, 0, { edge: 'open' }), C(-62, 4, 190, 30), C(-62, 1, 84, 27), C(0, 0, 84, 27)],
      build: f => f.runeRow(0, 25).runeRow(2, -28).runeRow(3, 38, 4).runeRow(5, 35, 4).runeRow(7, 50, 4).runeRow(9, 40).runeRow(12, 45, 4).runeRow(14, 42, 4)
        .pad(0, 38, 0, 6).pad(2, 75, 3).pad(6, 60, 0, 6).pad(12, 70, 0)
        .ramp(1, 145, { h: 2.4, gap: 13 }).ramp(11, 5, { h: 2.4, gap: 14 })
        .hazard('ghost', 7, 34, { amp: 5, period: 4 }).hazard('pendulum', 8, 40, { amp: 5.5, period: 3.2 }).hazard('stomper', 4, 38, { x: 0, period: 2.8 })
        .hazard('roller', 14, 36, { amp: 75, period: 5, x: -3, skin: 'star' })
        .voidRune(3, 55, 0).voidRune(9, 70, -5).portal(5, 12, 5.8, 5, 62),
    },
  },
];
const cache = new Map<string, Track>();
export function getTrack(id: string): Track { let t = cache.get(id); if (!t) { t = new Track(TRACKS.find(q => q.id === id)!.shape); cache.set(id, t); } return t; }
