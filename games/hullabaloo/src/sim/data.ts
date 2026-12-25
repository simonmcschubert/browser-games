import type { Difficulty } from '../../../../shared/difficulty.ts';
/** Sizes, places and timings. Lengths are in units: the picture is VIEW units high. y points down. */
export const VIEW = 1150;
export type Station = 'ears' | 'mouth' | 'lids' | 'nose';
export const STATIONS: Station[] = ['ears', 'mouth', 'lids', 'nose'];
/** The head seen from the side, facing right, where the journey goes. Everything that touches this ellipse hurts. */
export const HEAD = { rx: 262, ry: 240 };
export interface Room { x: number; y: number; r: number; station?: Station }
/** Rooms inside the head, measured from its middle. */
export const ROOMS: Room[] = [
  { x: -178, y: 4, r: 50, station: 'ears' }, { x: 88, y: 148, r: 50, station: 'mouth' }, { x: 88, y: -148, r: 50, station: 'lids' }, { x: 188, y: 0, r: 48, station: 'nose' },
  { x: 0, y: 0, r: 56 }, { x: -86, y: -136, r: 42 }, { x: -86, y: 138, r: 42 },
];
/** Corridors between two rooms. */
export const HALLS: [number, number][] = [[0, 4], [4, 3], [0, 5], [5, 2], [2, 3], [0, 6], [6, 1], [1, 3], [4, 2], [4, 1]];
export const HALL = 27, FEET = 13;
export const room = (s: Station) => ROOMS.find(r => r.station === s)!;
/** Which side of the head a station feels: hits from there wear it down. */
export const SIDE: Record<Station, number> = { ears: Math.PI, lids: -1.03, nose: 0, mouth: 1.03 };

export const T = {
  dt: 1 / 60, walk: 230, mend: 2.2, wear: 2, /** No second hit for this long. */ safe: 0.7,
  drift: 78, fly: 100, climb: 235, flap: 430, flapRest: 2, top: 400,
  shout: 0.24, shoutSpeed: 920, shoutLife: 0.95, assist: 0.16, turn: 7,
  lid: 0.62, lidGap: 46, blink: 0.4, blinkRest: 1.3,
  tickle: 0.03, tickleMost: 0.115, itch: 1 / 50, sneeze: 8, sneezeBoss: 9,
  sheep: 1, moon: 1, end: 9,
};
/** Sleep left in the morning that earns two and three stars. One is certain. */
export const STARS = [40, 70];

export type Kind = 'brolly' | 'cup' | 'glove' | 'stairs' | 'shoe' | 'door' | 'piano';
export const FOES: Record<Kind, { r: number; hp: number; hurt: number; points: number }> = {
  brolly: { r: 34, hp: 1, hurt: 4, points: 10 }, cup: { r: 42, hp: 3, hurt: 4, points: 25 }, glove: { r: 38, hp: 2, hurt: 3, points: 20 },
  stairs: { r: 92, hp: 16, hurt: 6, points: 80 }, shoe: { r: 24, hp: 1, hurt: 3, points: 5 }, door: { r: 66, hp: 5, hurt: 4, points: 15 }, piano: { r: 140, hp: 105, hurt: 7, points: 500 },
};
/** What a difficulty changes, each as a factor. `crowd`: how many attackers come. `tough`: how much they stand. `hurt`: how much sleep a hit costs. `boss`: how much The Upright stands. */
export interface Rules { crowd: number; tough: number; hurt: number; boss: number }
export const RULES: Record<Difficulty, Rules> = {
  veryEasy: { crowd: 0.5, tough: 0.6, hurt: 0.5, boss: 0.55 }, easy: { crowd: 0.75, tough: 0.8, hurt: 0.75, boss: 0.8 }, medium: { crowd: 1, tough: 1, hurt: 1, boss: 1 },
  hard: { crowd: 1.25, tough: 1.15, hurt: 1.25, boss: 1.2 }, veryHard: { crowd: 1.5, tough: 1.2, hurt: 1.5, boss: 1.4 },
};
/** More players meet more attackers. */
export const CROWD = [0.75, 1, 1.35, 1.7], BOSS = [0.45, 0.75, 1.3, 1.8];
