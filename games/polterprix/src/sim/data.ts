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

export const EMBER = 0, TIDE = 1, BLOOM = 2, VOID = 3;
export const RUNES = [
  { name: 'Ember', color: '#ff4d2e' }, { name: 'Tide', color: '#19b5fe' }, { name: 'Bloom', color: '#a4e02a' }, { name: 'Void', color: '#c63bff' },
];
export type SpellId = 'hotseat' | 'tea' | 'jar' | 'comet' | 'wave' | 'giant' | 'cloud' | 'moths' | 'quack' | 'switch';
export const SPELLS: Record<SpellId, { name: string; text: string }> = {
  hotseat: { name: 'Hot Seat', text: 'A quick burst of speed' },
  tea: { name: 'Spilled Tea', text: 'A slippery puddle behind you' },
  jar: { name: 'Bell Jar', text: 'A glass dome that blocks one hit' },
  comet: { name: 'Comet', text: 'Blaze through everything' },
  wave: { name: 'Bath Time', text: 'A tidal wave rolls ahead, open on one side' },
  giant: { name: 'Overgrown', text: 'Become enormous and flatten rivals' },
  cloud: { name: 'Hot Potato Cloud', text: 'A storm that jumps to whoever is touched' },
  moths: { name: 'Moth Squad', text: 'Three burning moths hunt the racers ahead' },
  quack: { name: 'Quackery', text: 'Turns nearby rivals into rubber ducks' },
  switch: { name: 'Switcheroo', text: 'Swap places with a rival ahead' },
};
export function spellFor(r: readonly number[]): SpellId | null {
  if (!r.length) return null;
  if (r[0] === VOID) return 'switch';
  if (r.length === 1) return (['hotseat', 'tea', 'jar'] as const)[r[0]];
  const key = [r[0], r[1]].sort().join('');
  return ({ '00': 'comet', '11': 'wave', '22': 'giant', '01': 'cloud', '02': 'moths', '12': 'quack' } as Record<string, SpellId>)[key];
}

export type HexId = 'moon' | 'butter' | 'turbo' | 'topsy' | 'tiny' | 'runes' | 'rain' | 'dark';
export const HEXES: Record<HexId, { name: string; text: string }> = {
  moon: { name: 'Moon Boots', text: 'Gravity left the building' },
  butter: { name: 'Butter Floor', text: 'Slide more. Charge drifts twice as fast' },
  turbo: { name: 'Double Espresso', text: 'Everything is faster' },
  topsy: { name: 'Topsy-Turvy', text: 'The world hangs upside down' },
  tiny: { name: 'Doll House', text: 'Everybody shrinks' },
  runes: { name: 'Rune Storm', text: 'Runes everywhere, and each one counts double' },
  rain: { name: 'Moving Day', text: 'Furniture falls from the sky' },
  dark: { name: 'Lights Out', text: 'Who paid the electricity bill?' },
};
export const HEX_IDS = Object.keys(HEXES) as HexId[];

export const CLASSES = [
  { name: 'Spooky', speed: 27, ai: 0.895 }, { name: 'Scary', speed: 31, ai: 0.965 }, { name: 'Unhinged', speed: 35.5, ai: 1.005 },
];
export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
