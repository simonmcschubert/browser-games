import type { Difficulty } from '../../../../shared/difficulty.ts';
/** What can be cooked, how, and what the guests order. No browser features in sim/, so tests can run it. */
export type Food = 'carrot' | 'potato' | 'sprout' | 'cabbage' | 'carp' | 'goose' | 'dough';
export type Heat = 'pot' | 'pan' | 'oven';
/** raw: alive and wild. cut: tamed on the board. done: ready to eat. burnt: only good for the bin. */
export type Stage = 'raw' | 'cut' | 'done' | 'burnt';
/** How an ingredient behaves once it is loose. */
export type Nature = 'run' | 'roll' | 'bite' | 'ram' | 'flop' | 'steal' | 'dance';

export interface FoodInfo { name: string; /** Whether it goes on the board first. */ board: boolean; heat: Heat | null; cook: number; nature: Nature; speed: number; /** Seconds until it wriggles out of a hand. */ grip: number; col: string; /** Pitch of its voice. */ voice: number }
export const FOODS: Record<Food, FoodInfo> = {
  carrot: { name: 'Carrot', board: true, heat: null, cook: 0, nature: 'run', speed: 3, grip: 7, col: '#ff8a2a', voice: 720 },
  potato: { name: 'Potato', board: true, heat: 'pot', cook: 8, nature: 'roll', speed: 4.6, grip: 7, col: '#d9a860', voice: 300 },
  sprout: { name: 'Sprout', board: true, heat: 'pan', cook: 6, nature: 'bite', speed: 2.9, grip: 6, col: '#7fc24a', voice: 1000 },
  cabbage: { name: 'Red cabbage', board: true, heat: 'pot', cook: 9, nature: 'ram', speed: 5.2, grip: 6.5, col: '#a2348f', voice: 200 },
  carp: { name: 'Carp', board: true, heat: 'pan', cook: 7, nature: 'flop', speed: 3.4, grip: 4.5, col: '#7fb3c8', voice: 420 },
  goose: { name: 'Goose', board: false, heat: 'oven', cook: 13, nature: 'steal', speed: 3.6, grip: 7, col: '#f6efe2', voice: 520 },
  dough: { name: 'Gingerbread', board: true, heat: 'oven', cook: 7, nature: 'dance', speed: 3.3, grip: 5.5, col: '#b06a35', voice: 860 },
};
export const FOOD_IDS = Object.keys(FOODS) as Food[];
/** The stage in which a food belongs on a plate. */
export const ready = (f: Food): Stage => (FOODS[f].heat ? 'done' : 'cut');

export interface Dish { id: string; name: string; parts: Food[] }
const dish = (id: string, name: string, ...parts: Food[]): Dish => ({ id, name, parts });
export const DISHES: Record<string, Dish> = Object.fromEntries([
  dish('confetti', 'Carrot Confetti', 'carrot'),
  dish('bathers', 'Bathed Potatoes', 'potato'),
  dish('garden', 'Garden in Shock', 'carrot', 'potato'),
  dish('teeth', 'Toothless Sprouts', 'sprout'),
  dish('ceasefire', 'Sprout Ceasefire', 'sprout', 'potato'),
  dish('carp', 'Carp, Dried Off', 'carp'),
  dish('tub', 'Tub for Two', 'carp', 'potato'),
  dish('spa', 'Spa Weekend', 'carp', 'carrot'),
  dish('blush', 'Blushing Cabbage', 'cabbage', 'potato'),
  dish('thief', 'Convicted Goose', 'goose', 'cabbage'),
  dish('verdict', 'The Full Verdict', 'goose', 'cabbage', 'potato'),
  dish('crumbs', 'Gingerbread, Still', 'dough'),
  dish('disguise', 'Man in Disguise', 'dough', 'carrot'),
  dish('truce', 'Bite and Crumb', 'dough', 'sprout'),
  dish('flood', 'Flotsam Plate', 'carp', 'cabbage'),
  dish('turbulence', 'Light Turbulence', 'sprout', 'carrot'),
  dish('midnight', 'Midnight Feast', 'goose', 'potato', 'sprout'),
].map(d => [d.id, d]));

export const T = {
  dt: 1 / 60, cookR: 0.34, speed: 4.3, dash: 11, dashTime: 0.16, dashWait: 0.55, reach: 0.95, whackR: 1.35, stun: 3.4,
  chop: 2.1, douse: 1.3, counterWait: 4.5, boardWait: 4, burn: 11, spread: 9, throwV: 9, hands: 2,
};
/** What a difficulty changes, each as a factor. `every`: time between orders. `patience`: how long guests wait. `burn`: how long ready food may stay on the stove. `grip`: how long living food holds still. `stars`: points for the stars. */
export interface Rules { every: number; patience: number; burn: number; grip: number; stars: number }
export const RULES: Record<Difficulty, Rules> = {
  veryEasy: { every: 1.35, patience: 1.6, burn: 1.8, grip: 1.6, stars: 0.5 }, easy: { every: 1.15, patience: 1.3, burn: 1.35, grip: 1.25, stars: 0.75 }, medium: { every: 1, patience: 1, burn: 1, grip: 1, stars: 1 },
  hard: { every: 0.92, patience: 0.87, burn: 0.8, grip: 0.85, stars: 1.05 }, veryHard: { every: 0.85, patience: 0.75, burn: 0.65, grip: 0.7, stars: 1.1 },
};
/** Points for a dish, without the tip. */
export const worth = (d: Dish) => d.parts.reduce((n, f) => n + (f === 'goose' ? 30 : FOODS[f].heat ? 20 : 12), 8);
