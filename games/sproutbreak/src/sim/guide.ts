import { FOODS, ready, type Food } from './data.ts';
import { alive, heats, inFront, type Cook, type Item, type Kitchen, type Spot } from './kitchen.ts';

/**
 * What a cook should do next. The help on the screen and on the phones shows it, and the computer cooks follow it,
 * so the tests prove that whoever follows the help can win every kitchen.
 */
export type Do = 'take' | 'board' | 'chop' | 'heat' | 'dish' | 'plate' | 'serve' | 'store' | 'get' | 'whack' | 'grab' | 'bin' | 'fire' | 'wait';
/** Go to `spot` or `item`, then press `b`. Without a button there is only waiting left. */
export interface Step { do: Do; spot: Spot | null; item: Item | null; food: Food | null; b: 'a' | 'b' | '' }
const at = (what: Do, spot: Spot, b: Step['b'] = 'a'): Step => ({ do: what, spot, item: null, b, food: spot.item?.kind === 'food' ? spot.item.food : spot.food });
const loose = (what: Do, item: Item, b: Step['b'] = 'a'): Step => ({ do: what, spot: null, item, b, food: item.kind === 'food' ? item.food : null });

/**
 * `was` is the advice from a moment ago. Its target counts as a bit nearer, so the advice does not jump between two equal boards.
 * `mates` are the steps of the other cooks: nobody is sent for something that somebody else is already getting.
 */
export function advise(k: Kitchen, c: Cook, was: Step | null = null, mates: Step[] = []): Step {
  if (c.work) return at(c.work.fire ? 'fire' : 'chop', c.work, '');
  const closest = <X extends { x: number; z: number }>(l: X[]): X | null => { let best: X | null = null, d = 1e9; for (const s of l) { const q = Math.hypot(s.x - c.x, s.z - c.z) - (was && (s as unknown === was.spot || s as unknown === was.item) ? 1.2 : 0); if (q < d) { d = q; best = s; } } return best; };
  const theirs = (o: Spot | Item) => mates.some(m => m.b && (m.spot === o || m.item === o)), others = k.cooks.filter(o => o !== c), spots = k.spots.filter(s => !s.fire && !s.hop && k.open(s)), free = (t: string) => spots.filter(s => s.type === t && !s.item && !theirs(s)), hold = c.hold, orders = [...k.orders].sort((a, b) => a.left - b.left), far = (i: { x: number; z: number }) => Math.hypot(i.x - c.x, i.z - c.z), wild = (i: Item) => alive(i) && i.stun <= 0 && !k.lesson;
  const wait = (): Step => { const s = k.spots.filter(s => heats(s.type) && s.item && !s.fire && s.item.stage !== 'done').sort((a, b) => FOODS[a.item!.food].cook - a.heat - (FOODS[b.item!.food].cook - b.heat))[0]; return s ? at('wait', s, '') : { do: 'wait', spot: null, item: null, food: null, b: '' }; };
  const bin = () => { const s = closest(spots.filter(s => s.type === 'bin')); return s ? at('bin', s) : wait(); }, store = () => { const s = closest(free('counter')); return s && at('store', s); }, chase = (i: Item) => (wild(i) ? loose('whack', i, 'b') : loose('grab', i));

  if (hold?.kind === 'plate') {
    if (k.match(hold)) { const s = closest(spots.filter(s => s.type === 'hatch')); return s ? at('serve', s) : wait(); }
    const o = orders.find(o => hold.parts.every(f => o.dish.parts.includes(f)) && hold.parts.length < o.dish.parts.length);
    if (o) { const s = closest(spots.filter(s => s.item && (s.item.kind === 'food' ? o.dish.parts.includes(s.item.food) : hold.parts.length > 0 && s.item.parts.every(f => o.dish.parts.includes(f))) && k.wants(s, hold))); if (s) return at('plate', s); const f = closest(k.items.filter(i => i.at === 'floor' && o.dish.parts.includes(i.food) && k.fits(hold, i))); if (f && !alive(f)) return loose('grab', f); }
    return (!o && hold.parts.length ? bin() : store()) ?? wait();
  }
  if (hold) {
    const f = FOODS[hold.food]; if (hold.stage === 'burnt') return bin();
    if (hold.stage === ready(hold.food)) {
      const p = closest(spots.filter(s => s.item?.kind === 'plate' && k.fits(s.item, hold) && orders.some(o => [...s.item!.parts, hold.food].every(q => o.dish.parts.includes(q))))); if (p) return at('plate', p);
      const d = orders.some(o => o.dish.parts.includes(hold.food)) && closest(spots.filter(s => k.dishUp(s, hold))); if (d) return at('plate', d); if (hold.food === 'dough') return bin();
    } else {
      const board = hold.stage === 'raw' && f.board, s = closest(free(board ? 'board' : f.heat!)); if (s) return { ...at(board ? 'board' : 'heat', s), food: hold.food };
      if (alive(hold)) { const crate = spots.find(s => s.type === 'crate' && s.food === hold.food); if (crate) return at('store', crate); }
    }
    return store() ?? bin();
  }
  const fire = closest(k.spots.filter(s => s.fire && k.open(s) && !theirs(s) && !others.some(o => o.work === s))); if (fire) return at('fire', fire, 'b');
  // Thieves, and whatever attacks. What only runs around is left alone until somebody needs it.
  const pest = closest(k.items.filter(i => i.at === 'floor' && wild(i) && i.mode !== 'under' && far(i) < (i.loot ? 7 : i === was?.item ? 2.4 : 1.8) && !(theirs(i) && far(i) > 1.8))); if (pest) return chase(pest);
  const coal = closest(spots.filter(s => s.item?.stage === 'burnt' && s.item.kind === 'food' && !theirs(s))); if (coal) return at('get', coal);
  const raw = closest(spots.filter(s => s.type === 'board' && s.item?.stage === 'raw' && !theirs(s) && !others.some(o => o.work === s))); if (raw) return at('chop', raw, 'b');
  // A finished plate that somebody parked.
  const full = closest(spots.filter(s => s.item?.kind === 'plate' && k.match(s.item) && !theirs(s))); if (full) return at('get', full);
  // What do the open orders need, what is there already?
  const have = new Map<Food, number>(); for (const i of k.items) if (i.kind === 'food' && i.stage !== 'burnt' && !(i.at === 'floor' && alive(i))) have.set(i.food, (have.get(i.food) ?? 0) + 1); for (const p of k.items) if (p.kind === 'plate') for (const f of p.parts) have.set(f, (have.get(f) ?? 0) + 1);
  for (const m of mates) if (m.do === 'take' || (m.item && m.food && m.item.at === 'floor' && alive(m.item))) have.set(m.food!, (have.get(m.food!) ?? 0) + 1);
  const done = (f: Food) => spots.some(s => s.item?.kind === 'food' && s.item.food === f && s.item.stage === ready(f));
  // An order whose parts are all ready gets its plate.
  for (const o of orders) { const s = spots.find(s => s.item?.kind === 'plate' && s.item.parts.length && s.item.parts.every(f => o.dish.parts.includes(f)) && o.dish.parts.every(f => s.item!.parts.includes(f) || done(f) || spots.some(q => q.item?.kind === 'plate' && q.item.parts.includes(f) && k.fits(s.item!, q.item))) && !theirs(s)); if (s) return at('get', s); }
  // One plate for every order that can be put together now, minus the plates that others are getting.
  const stock = new Map<Food, number>(); for (const s of spots) if (s.item?.kind === 'food' && s.item.stage === ready(s.item.food)) stock.set(s.item.food, (stock.get(s.item.food) ?? 0) + 1); let plates = -others.filter(o => o.hold?.kind === 'plate' && !k.match(o.hold)).length - mates.filter(m => m.do === 'dish').length;
  for (const o of orders) { const has = (f: Food) => (stock.get(f) ?? 0) > 0; if (!o.dish.parts.every(has) && !(o.dish.parts.includes('dough') && has('dough'))) continue; for (const f of o.dish.parts) stock.set(f, (stock.get(f) ?? 0) - 1); plates++; }
  if (plates > 0) { const s = closest([...spots.filter(s => s.item?.kind === 'plate' && !s.item.parts.length && !theirs(s)), ...spots.filter(s => s.type === 'plates')]); if (s) return at('dish', s); }
  // Rescue what is about to burn.
  const hot = closest(spots.filter(s => heats(s.type) && s.item?.stage === 'done' && s.over > 5 && !theirs(s))); if (hot && hot.item!.food !== 'dough' && free('counter').length) return at('get', hot);
  // Raw things that somebody put on a counter wake up soon.
  const raws = closest(spots.filter(s => s.type === 'counter' && s.item?.kind === 'food' && s.item.stage === 'raw' && !theirs(s) && free(FOODS[s.item.food].board ? 'board' : FOODS[s.item.food].heat!).length > 0)); if (raws) return at('get', raws);
  // Cut things that wait on a board or counter.
  const cut = closest(spots.filter(s => s.item?.kind === 'food' && s.item.stage === 'cut' && !heats(s.type) && (s.item.food === 'carrot' ? s.type === 'board' && free('board').length < 1 : free(FOODS[s.item.food].heat!).length > 0) && !theirs(s))); if (cut) return at('get', cut);
  for (const o of orders) for (const f of [...o.dish.parts].sort((a, b) => FOODS[b].cook - FOODS[a].cook)) {
    const n = have.get(f) ?? 0; if (n > 0) { have.set(f, n - 1); continue; } const info = FOODS[f]; if (!free(info.board ? 'board' : info.heat!).length || (info.heat && !free(info.heat).length)) continue;
    const l = closest(k.items.filter(i => i.at === 'floor' && i.food === f && i.kind === 'food' && alive(i) && i.mode !== 'under' && !i.loot && !theirs(i))); if (l && far(l) < 4) return chase(l);
    const s = closest(spots.filter(s => s.type === 'crate' && s.food === f)); if (s) return at('take', s);
  }
  const lost = closest(k.items.filter(i => i.at === 'floor' && !alive(i) && i.mode !== 'under' && !theirs(i))); return lost ? loose('grab', lost) : wait();
}

/** Whether the button already does what the step asks for. */
export const there = (c: Cook, s: Step) => !!s.b && (s.spot ? c.spot === s.spot && !(s.b === 'a' && !c.hold && c.item) : s.do === 'whack' ? inFront(c, s.item!) : c.item === s.item);

const MANY: Partial<Record<Food, string>> = { potato: 'potatoes', carp: 'carp', goose: 'geese', dough: 'gingerbread' };
const HEAT = { pot: 'pot', pan: 'pan', oven: 'oven' } as Record<string, string>;
/** The step in words: a short one for the picture above the cook, the way there, and what the button does. */
export function words(s: Step, holding: Item | null = null): { verb: string; go: string; act: string } {
  const it = s.food ? FOODS[s.food].name.toLowerCase() : 'plate', w = (verb: string, go: string, act = go) => ({ verb, go, act }), stove = HEAT[s.spot?.type ?? ''] ?? 'stove', full = holding?.kind === 'plate';
  switch (s.do) {
    case 'take': return w('Take', `Go to the crate with the ${MANY[s.food!] ?? it + 's'}`, `take a ${it}`.replace('take a gingerbread', 'take gingerbread'));
    case 'board': return w('Chop', `Bring the ${it} to a board`, `put the ${it} on the board`);
    case 'chop': return s.b ? w('Chop', `Go to the board and chop the ${it}`, `chop the ${it}`) : w('Chopping', 'Stay here until it is chopped');
    case 'heat': return w('Cook', `Bring the ${it} to the ${stove}`, `put the ${it} into the ${stove}`);
    case 'dish': return w('Plate', 'Get a plate', 'take a plate');
    case 'plate': return full && !s.food ? w('Plate', 'Bring the plate to the other plate', 'put both together') : full ? w('Plate', `Bring the plate to the ${it}`, `put the ${it} on the plate`) : w('Plate', s.spot?.item ? 'Bring it to the plate' : 'Bring it to the plates', 'put it on a plate');
    case 'serve': return w('Serve', 'Bring the plate to the red hatch', 'serve the guests');
    case 'store': return s.spot?.type === 'crate' ? w('Put back', 'All boards are taken. Bring it back to its crate', 'put it back') : w('Put down', `Put the ${full ? 'plate' : 'food'} on a free counter for later`, 'put it down');
    case 'get': return s.spot?.item?.stage === 'burnt' && s.food ? w('Take out', `The ${it} is burnt. Get it out of there`, 'take it out') : w('Get', `Get the ${s.food ? (({ done: 'cooked ', cut: 'chopped ' } as Record<string, string>)[s.spot!.item?.stage ?? ''] ?? '') + it : 'plate from the counter'}`, `take the ${it}`);
    case 'whack': return w('Whack!', s.item?.loot ? `The ${it} is stealing. Run after it` : `Catch the ${it}`, `whack the ${it}`);
    case 'grab': return w('Grab', `Pick up the ${it}`, `grab the ${it}`);
    case 'bin': return w('Bin', full ? 'Nobody ordered this. Bring the plate to the bin' : 'Bring it to the bin', full ? 'empty the plate' : 'throw it away');
    case 'fire': return s.b ? w('Fire!', 'Fire! Run there', 'put out the fire') : w('Fire!', 'Stay here until the fire is out');
    case 'wait': return s.spot ? w('Wait', `Wait until the ${it} is done`) : w('Wait', 'Wait for the next order');
  }
}
