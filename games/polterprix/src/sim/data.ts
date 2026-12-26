export interface RideDef { id: string; name: string; tag: string; speed: number; accel: number; handling: number; weight: number }
/** Stats run from 1 to 5. Each ride spends the same total of 12. */
export const RIDES: RideDef[] = [
  { id: 'tub', name: 'Sudsy', tag: 'Clawfoot bathtub', speed: 3, accel: 3, handling: 3, weight: 3 },
  { id: 'chair', name: 'Wingback', tag: 'Winged armchair', speed: 2, accel: 4, handling: 4, weight: 2 },
  { id: 'piano', name: 'Grand Slam', tag: 'Concert grand', speed: 5, accel: 1, handling: 1, weight: 5 },
  { id: 'throne', name: 'The Throne', tag: 'Royal flush toilet', speed: 3, accel: 4, handling: 4, weight: 1 },
  { id: 'bed', name: 'Nightmare', tag: 'Four-poster bed', speed: 4, accel: 2, handling: 2, weight: 4 },
  { id: 'clock', name: 'Tick Tock', tag: 'Grandfather clock', speed: 5, accel: 2, handling: 3, weight: 2 },
  { id: 'trolley', name: 'High Tea', tag: 'Runaway tea trolley', speed: 1, accel: 5, handling: 5, weight: 1 },
  { id: 'washer', name: 'Spin Cycle', tag: 'Washing machine', speed: 3, accel: 4, handling: 1, weight: 4 },
];
export interface GhostDef { id: string; name: string; tag: string; color: string }
export const GHOSTS: GhostDef[] = [
  { id: 'boo', name: 'Boo Regard', tag: 'Died of good manners', color: '#fff3dc' },
  { id: 'mildew', name: 'Miss Mildew', tag: 'Haunts damp towels', color: '#7fe0b0' },
  { id: 'crumb', name: 'Count Crumb', tag: 'Baked at midnight', color: '#ff8a3c' },
  { id: 'waylon', name: 'Wailin’ Waylon', tag: 'Last sheriff of nowhere', color: '#ffd23f' },
  { id: 'ohm', name: 'Professor Ohm', tag: 'Touched the wrong wire', color: '#4cc9f0' },
  { id: 'pip', name: 'Pip Squeal', tag: 'Tiny. Extremely loud', color: '#ff7eb6' },
  { id: 'drape', name: 'Duchess Drape', tag: 'Owns the curtains', color: '#b48cff' },
  { id: 'grumbles', name: 'Old Grumbles', tag: 'Was asleep. Is furious', color: '#ff5449' },
];

/** With several players each one owns a colour: the frame around their view, their ghost, the ring under their furniture and their phone. */
export const PLAYER_COLORS = ['#a4e02a', '#19b5fe', '#ff4f9e', '#ff9a1f'], MAX_PLAYERS = PLAYER_COLORS.length;
/** For each of those the ghost whose own colour comes close to it. */
const ALIKE = ['mildew', 'ohm', 'pip', 'crumb'].map(id => GHOSTS.findIndex(g => g.id === id));
export const colorOf = (e: { ghost: number; color?: string }) => e.color ?? GHOSTS[e.ghost].color;
/** Gives all players their colour. A rival who would look alike takes over the colour that a player's ghost left behind, so all racers differ. */
export function dress<T extends { human: number; ghost: number; color?: string }>(entries: T[]): T[] {
  const me = entries.filter(e => e.human >= 0); if (me.length < 2) return entries; const alike = ALIKE.slice(0, me.length), left = me.map(e => e.ghost).filter(g => !alike.includes(g));
  for (const e of entries) if (e.human >= 0) e.color = PLAYER_COLORS[e.human]; else if (alike.includes(e.ghost)) e.color = GHOSTS[left.shift()!].color; return entries;
}

/** What a surprise box can hold. `does` stands next to the picture during the race, `text` in the help. */
export type SpellId = 'tea' | 'quack' | 'giant' | 'moths' | 'comet';
export const SPELLS: Record<SpellId, { name: string; does: string; text: string; /** How likely it is for the first and for the last racer. */ luck: [number, number] }> = {
  tea: { name: 'Spilled Tea', does: 'Drop a puddle', text: 'Leaves a puddle behind you. Whoever drives into it spins', luck: [6, 1] },
  quack: { name: 'Quackery', does: 'Rivals become ducks', text: 'Turns rivals close to you into slow rubber ducks', luck: [1, 1] },
  giant: { name: 'Overgrown', does: 'Grow and squash', text: 'You become enormous and flatten whoever you touch', luck: [1, 3] },
  moths: { name: 'Moth Squad', does: 'Hunt rivals ahead', text: 'Three burning moths chase the racers in front of you', luck: [1, 3] },
  comet: { name: 'Comet', does: 'Speed and smash', text: 'You blaze ahead, and nothing can stop you', luck: [1, 3] },
};
export const SPELL_IDS = Object.keys(SPELLS) as SpellId[];

export type HexId = 'moon' | 'butter' | 'turbo' | 'topsy' | 'tiny' | 'boxes' | 'rain' | 'dark';
export const HEXES: Record<HexId, { name: string; text: string }> = {
  moon: { name: 'Moon Boots', text: 'Gravity left the building' },
  butter: { name: 'Butter Floor', text: 'Slide more. Charge drifts twice as fast' },
  turbo: { name: 'Double Espresso', text: 'Everything is faster' },
  topsy: { name: 'Topsy-Turvy', text: 'The world hangs upside down' },
  tiny: { name: 'Doll House', text: 'Everybody shrinks' },
  boxes: { name: 'Special Delivery', text: 'Surprise boxes come back at once' },
  rain: { name: 'Moving Day', text: 'Furniture falls from the sky' },
  dark: { name: 'Lights Out', text: 'Who paid the electricity bill?' },
};
export const HEX_IDS = Object.keys(HEXES) as HexId[];

export const CLASSES = [
  { name: 'Spooky', speed: 27, ai: 0.895 }, { name: 'Scary', speed: 31, ai: 0.965 }, { name: 'Unhinged', speed: 35.5, ai: 1.005 },
];
export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
