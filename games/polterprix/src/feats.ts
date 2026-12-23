/** Achievements. Saves keep their ids. */
export interface Feat { id: string; name: string; text: string }
export const FEATS: Feat[] = [
  { id: 'FIRST_WIN', name: 'Moved out', text: 'Win a race' }, { id: 'CUP_CELLAR', name: 'Cellar dweller', text: 'Win the Cellar Cup' }, { id: 'CUP_ATTIC', name: 'High spirits', text: 'Win the Attic Cup' }, { id: 'CUP_HOUSE', name: 'Landlord', text: 'Win the Whole House cup' },
  { id: 'UNHINGED', name: 'Unhinged', text: 'Win a race at the Unhinged pace' }, { id: 'DRIFT3', name: 'Floor polish', text: 'Release a fully charged drift' }, { id: 'DODGE', name: 'Not my bath', text: 'Hop over a wave or a moth' }, { id: 'QUACK2', name: 'Sitting ducks', text: 'Turn two rivals into ducks with one spell' },
  { id: 'HOT_POTATO', name: 'You keep it', text: 'Pass a storm cloud to a rival' }, { id: 'PORTAL', name: 'Through the looking glass', text: 'Take a mirror shortcut' }, { id: 'CLEAN', name: 'Mint condition', text: 'Win without being hit' }, { id: 'GHOST', name: 'Beat yourself', text: 'Beat your own ghost in a time trial' },
];
