import type { Kind } from './data.ts';
/** right, left, top, bottom, or from everywhere */
export type From = 'r' | 'l' | 't' | 'b' | 'a';
export type Mood = 'dusk' | 'storm' | 'calm' | 'fever' | 'theatre' | 'morning';
export interface Part { mood: Mood; name: string; /** How far to fly. 0: until the boss is gone. */ length: number; /** After which distance who comes, how many, from where. */ wave: [number, Kind, number, From][]; /** Where flocks of sheep float: distance, height, how many. */ sheep: [number, number, number][] }

/** The first dream. The night has one so far; more can follow in the same form. */
export const DREAM: Part[] = [
  { mood: 'dusk', name: 'Falling asleep', length: 5250, sheep: [[600, 0, 4], [2050, -220, 4], [3650, 200, 5]], wave: [
    [1100, 'brolly', 1, 'r'], [1850, 'brolly', 2, 'r'], [2750, 'brolly', 2, 'r'], [3300, 'door', 1, 'r'], [3650, 'brolly', 3, 'r'], [4250, 'cup', 1, 'r'],
  ] },
  { mood: 'storm', name: 'Umbrella weather', length: 10500, sheep: [[1100, -260, 5], [3800, 260, 5], [6850, -120, 6], [9250, 180, 4]], wave: [
    [200, 'brolly', 4, 'r'], [1100, 'cup', 1, 't'], [1600, 'brolly', 4, 'b'], [2200, 'glove', 2, 'r'], [2800, 'door', 2, 'r'], [3300, 'brolly', 5, 'r'], [4050, 'cup', 2, 'r'], [4500, 'glove', 2, 'l'],
    [5100, 'stairs', 1, 'r'], [6100, 'brolly', 4, 't'], [6700, 'door', 2, 'r'], [7100, 'glove', 3, 'a'], [7700, 'brolly', 6, 'r'], [8300, 'cup', 2, 'a'], [8900, 'glove', 2, 'r'], [9400, 'brolly', 5, 'l'],
  ] },
  { mood: 'calm', name: 'The garden of moons', length: 2900, wave: [], sheep: [] },
  { mood: 'fever', name: 'Everything has hands', length: 12450, sheep: [[850, 240, 5], [3550, -260, 5], [6350, 100, 6], [9750, -200, 6]], wave: [
    [100, 'glove', 3, 'a'], [850, 'brolly', 5, 'r'], [1450, 'cup', 2, 'a'], [2050, 'door', 2, 'r'], [2450, 'brolly', 5, 'l'], [3050, 'stairs', 1, 'r'], [3800, 'glove', 3, 'a'], [4500, 'brolly', 7, 'a'],
    [5250, 'cup', 3, 'a'], [5850, 'door', 3, 'r'], [6350, 'glove', 4, 'a'], [7100, 'brolly', 6, 'r'], [7700, 'stairs', 1, 'r'], [8400, 'cup', 2, 'l'], [8900, 'brolly', 7, 'a'], [9650, 'glove', 4, 'a'], [10250, 'cup', 3, 'a'], [10850, 'brolly', 8, 'a'],
  ] },
  { mood: 'theatre', name: 'The Upright', length: 0, sheep: [], wave: [] },
  { mood: 'morning', name: 'Morning', length: 0, sheep: [], wave: [] },
];
