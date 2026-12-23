import { RUNES } from '../sim/data.ts';

const GLYPH = ['<path d="M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-3 1-6 1-10z"/>', '<path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>', '<circle cx="12" cy="6.4" r="4"/><circle cx="17.6" cy="10.6" r="4"/><circle cx="15.4" cy="17" r="4"/><circle cx="8.6" cy="17" r="4"/><circle cx="6.4" cy="10.6" r="4"/><circle cx="12" cy="12" r="2.6" fill="#1a0b2e"/>', '<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>'];
export const runeSvg = (t: number) => `<svg viewBox="0 0 24 24" fill="${RUNES[t].color}" stroke="#1a0b2e" stroke-width="1.6" stroke-linejoin="round">${GLYPH[t]}</svg>`;
