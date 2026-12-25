import type { Difficulty } from '../../../../shared/difficulty.ts';
import { RULES, type Food } from './data.ts';
/**
 * The eight courses of the evening. Letters in a map:
 * # counter, B board, P pot, F pan, O oven, D plates, S hatch to the dining room, X bin, _ wall,
 * p c s k f g d crates with potatoes, carrots, sprouts, cabbage, carp, geese, dough,
 * . floor, w wet floor, ~ low floor that the gravy floods, 1-4 where the cooks start.
 */
export type Trouble = 'wake' | 'teeth' | 'wet' | 'thief' | 'swap' | 'tide' | 'tilt' | 'queen';
export type Look = 'home' | 'garden' | 'bath' | 'hall' | 'parlour' | 'cellar' | 'sky' | 'table';
export interface Level { id: string; clock: string; name: string; map: string[]; dishes: string[]; trouble: Trouble[]; look: Look; time: number; /** Seconds between orders for one cook. */ every: number; patience: number; /** Points for 1, 2, 3 stars with 1, 2, 3, 4 cooks on medium. */ stars: [number, number, number][]; warn: string; tip: string; after: string }
export const LEVELS: Level[] = [
  {
    id: 'wake', clock: '17:00', name: 'The Salad Wakes Up', look: 'home', trouble: ['wake'], time: 170, every: 21, patience: 75, dishes: ['confetti', 'bathers', 'garden'],
    map: ['###P##SS##P###', '#............#', 'p............D', 'p..1.B##B.2..D', '#..3.B##B.4..#', 'c............#', 'c............#', '#####X########'],
    stars: [[80, 200, 300], [120, 270, 420], [140, 340, 520], [170, 400, 620]],
    warn: 'The vegetables have opinions.', tip: 'Loose food runs away. Whack it, then grab it.', after: 'The guests ask why the soup is crying.',
  }, {
    id: 'teeth', clock: '18:00', name: 'Sprouts Have Teeth', look: 'garden', trouble: ['wake', 'teeth'], time: 180, every: 23, patience: 80, dishes: ['teeth', 'bathers', 'ceasefire'],
    map: ['##F##SS##F##', 's..........#', 's..1....2..D', '#...B##B...D', '#...#__#...#', '#...B##B...#', 'p..3....4..#', 'p..........X', '###P####P###'],
    stars: [[80, 180, 280], [120, 270, 420], [150, 350, 540], [180, 420, 650]],
    warn: 'Sprouts bite ankles. You drop what you hold.', tip: 'Hit first. A stunned sprout is a polite sprout.', after: 'Somebody at the table bit back.',
  }, {
    id: 'carp', clock: '19:00', name: 'The Carp Lives in the Tub', look: 'bath', trouble: ['wake', 'wet'], time: 190, every: 24, patience: 85, dishes: ['carp', 'tub', 'spa'],
    map: ['#p##SS###F##F#', '#..1.......2.#', 'p....wwwww...D', '#.B..wwwww.B.D', '#.B..wffww.B.#', 'c....wffww...#', 'c....wwwww...X', '#..3.......4.#', '##P##P########'],
    stars: [[80, 180, 280], [120, 280, 430], [160, 380, 580], [190, 450, 700]],
    warn: 'Wet floor. The carp likes it that way.', tip: 'You slide on water. Throw things across with Whack.', after: 'The tub has started humming.',
  }, {
    id: 'goose', clock: '20:00', name: 'The Goose Has a Plan', look: 'hall', trouble: ['wake', 'thief'], time: 200, every: 30, patience: 105, dishes: ['blush', 'thief', 'verdict'],
    map: ['##O##SS###O##', '#...........#', 'g..1.....2..D', '#...##B##...D', '#...........#', 'k..3.....4..#', 'k....#B#....X', 'p...........#', '#...........#', '###P##P##P###'],
    stars: [[90, 220, 330], [150, 340, 520], [190, 440, 680], [220, 520, 800]],
    warn: 'A goose steals from your counters. It is also on the menu.', tip: 'Whack the thief to get your dinner back, then roast it.', after: 'The goose left a one-star review.',
  }, {
    id: 'parlour', clock: '21:00', name: 'The Furniture Moves Out', look: 'parlour', trouble: ['wake', 'teeth', 'swap'], time: 200, every: 25, patience: 90, dishes: ['crumbs', 'disguise', 'truce'],
    map: ['#O###SS###O#', 'd..........#', 'd..1....2..D', '#..........D', '##B#....#B##', '#..........#', 's..3....4..c', '#..........c', '#F##X###F###'],
    stars: [[100, 230, 350], [130, 310, 480], [160, 380, 590], [200, 460, 700]],
    warn: 'Stoves and counters get bored and swap places.', tip: 'Baked gingerbread wakes up again. Plate it fast.', after: 'The sofa would like to order, too.',
  }, {
    id: 'gravy', clock: '22:00', name: 'High Tide of Gravy', look: 'cellar', trouble: ['wake', 'tide'], time: 200, every: 27, patience: 100, dishes: ['flood', 'blush', 'tub'],
    map: ['#F##SS###F###', 'D..1.....2..#', 'D...........#', '#..B##.##B..#', '~~~~~~~~~~~~~', '~~~~~~~~~~~~~', '#...........p', 'k..3.....4..p', 'k.B.......B.#', '#fff#PP#P##X#'],
    stars: [[80, 190, 290], [140, 320, 490], [180, 410, 630], [200, 470, 730]],
    warn: 'The gravy comes and goes. It takes you along.', tip: 'Cross while it is low, or throw the food over it.', after: 'The cellar tastes wonderful now.',
  }, {
    id: 'sky', clock: '23:00', name: 'The House Takes Off', look: 'sky', trouble: ['wake', 'teeth', 'tilt'], time: 200, every: 25, patience: 95, dishes: ['turbulence', 'crumbs', 'tub', 'truce'],
    map: ['##F##SS##O###', '#...........#', 'd..1.....2..D', 's....B#B....D', '#...........#', 'f....B#B....p', 'c..3.....4..p', '#...........X', '##P##F##O####'],
    stars: [[90, 210, 330], [130, 310, 480], [160, 380, 590], [200, 460, 710]],
    warn: 'The house is flying. It is not good at it.', tip: 'When the house leans, everything loose slides.', after: 'Santa asked you to stay in your lane.',
  }, {
    id: 'queen', clock: '00:00', name: 'Midnight Belongs to the Goose', look: 'table', trouble: ['wake', 'teeth', 'swap', 'queen'], time: 230, every: 29, patience: 110, dishes: ['midnight', 'verdict', 'ceasefire', 'crumbs'],
    map: ['##F#O##SS##O#P##', 'g..............D', '#..1........2..D', 's...##B..B##...#', 's..............p', 'd...##B..B##...p', '#..3........4..k', '#..............X', '###P##F##F##P###'],
    stars: [[80, 200, 300], [140, 330, 510], [200, 470, 730], [240, 560, 860]],
    warn: 'The Goose Queen has taken the table. She pecks.', tip: 'Run out of her shadow. Feed her until she is full.', after: '',
  },
];
/** Points for 1, 2, 3 stars. */
export const goals = (l: Level, cooks: number, d: Difficulty) => l.stars[cooks - 1].map(s => Math.round((s * RULES[d].stars) / 10) * 10);
export const CRATES: Record<string, Food> = { p: 'potato', c: 'carrot', s: 'sprout', k: 'cabbage', f: 'carp', g: 'goose', d: 'dough' };
