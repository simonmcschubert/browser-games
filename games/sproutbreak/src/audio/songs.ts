/** Old carols and classics, all in the public domain, arranged for a slightly broken toy band. */
export interface Song { bpm: number; /** Eighths in a bar. */ bar: number; key: number; tune: string; /** One chord per bar: root in semitones, m for minor. */ chords: string; lead: 'box' | 'kazoo' | 'toy' | 'organ' | 'pizz'; beat: 'oompah' | 'waltz' | 'march' | 'sneak' | 'none' }
/** Tunes: note/eighths. c to b is the middle octave, ' one higher, , one lower, # sharp, . rest. */
export const SONGS: Record<string, Song> = {
  title: { bpm: 92, bar: 6, key: 0, lead: 'box', beat: 'none', chords: '0 0 0 0 7 7 0 0 5 5 0 0 5 5 0 0 7 7 0 0 0 7 0 0',
    tune: "g/3 a/1 g/2 e/6 g/3 a/1 g/2 e/6 d'/4 d'/2 b/6 c'/4 c'/2 g/6 a/4 a/2 c'/3 b/1 a/2 g/3 a/1 g/2 e/6 a/4 a/2 c'/3 b/1 a/2 g/3 a/1 g/2 e/6 d'/4 d'/2 f'/3 d'/1 b/2 c'/6 e'/6 c'/2 g/2 e/2 g/3 f/1 d/2 c/12" },
  home: { bpm: 176, bar: 8, key: -1, lead: 'toy', beat: 'oompah', chords: '0 0 0 5 5 7 7 0 0 0 0 5 5 7 7 0 0 0 0 0 5 0 2 7 0 0 0 0 5 0 7 0',
    tune: "g,/2 e/2 d/2 c/2 g,/6 g,/1 g,/1 g,/2 e/2 d/2 c/2 a,/8 a,/2 f/2 e/2 d/2 b,/8 g/2 g/2 f/2 d/2 e/8 g,/2 e/2 d/2 c/2 g,/6 g,/1 g,/1 g,/2 e/2 d/2 c/2 a,/6 a,/2 a,/2 f/2 e/2 d/2 g/2 g/2 g/2 g/2 a/2 g/2 f/2 d/2 c/4 g/4 e/2 e/2 e/4 e/2 e/2 e/4 e/2 g/2 c/3 d/1 e/8 f/2 f/2 f/3 f/1 f/2 e/2 e/2 e/1 e/1 e/2 d/2 d/2 e/2 d/4 g/4 e/2 e/2 e/4 e/2 e/2 e/4 e/2 g/2 c/3 d/1 e/8 f/2 f/2 f/3 f/1 f/2 e/2 e/2 e/1 e/1 g/2 g/2 f/2 d/2 c/8" },
  garden: { bpm: 152, bar: 8, key: 0, lead: 'pizz', beat: 'march', chords: '0 0 7 0 0 0 7 0 7 0 2 7 0 0 5 0',
    tune: "g/3 f/1 e/2 d/2 c/2 d/2 e/2 c/2 d/1 e/1 f/1 d/1 e/3 d/1 c/2 b,/2 c/4 g/3 f/1 e/2 d/2 c/2 d/2 e/2 c/2 d/1 e/1 f/1 d/1 e/3 d/1 c/2 b,/2 c/4 d/3 e/1 f/2 d/2 e/3 f/1 g/2 d/2 e/1 f#/1 g/2 a/1 b/1 c'/2 b/2 a/2 g/4 g/3 f/1 e/2 d/2 c/2 d/2 e/2 c/2 a/1 a/1 a/1 a/1 g/3 f/1 e/2 d/2 c/4" },
  bath: { bpm: 148, bar: 8, key: 0, lead: 'box', beat: 'sneak', chords: '4m 4m 9m 11 4m 4m 9m 4m',
    tune: "g'/1 e'/1 g'/2 f#'/2 d#'/2 e'/2 d'/1 d'/1 d'/2 c#'/1 c#'/1 c#'/2 c'/1 c'/1 c'/2 ./2 b/1 e'/1 c'/1 e'/1 b/2 ./2 g'/1 e'/1 g'/2 f#'/2 d#'/2 e'/2 d'/1 d'/1 d'/2 c#'/1 c#'/1 c#'/2 c'/1 c'/1 b/1 g/1 e/2 b/2 b,/2 e/2 ./2" },
  hall: { bpm: 196, bar: 6, key: -2, lead: 'pizz', beat: 'waltz', chords: '9m 9m 7 7 5 5 4 4 9m 9m 7 7 5 5 4 9m',
    tune: "c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 c'/2 b/1 c'/1 a/2 e'/2 d'/1 e'/1 c'/2 e'/2 d'/1 e'/1 c'/2 e'/2 d'/1 e'/1 c'/2 e'/2 d'/1 e'/1 c'/2 a'/2 a'/1 a'/1 g'/1 f'/1 e'/2 e'/1 e'/1 d'/1 c'/1 d'/2 d'/1 d'/1 e'/1 d'/1 a/4 ./2" },
  parlour: { bpm: 138, bar: 6, key: 2, lead: 'kazoo', beat: 'waltz', chords: '0 0 7 0 0 0 7 0 0 7 7 0 0 0 7 0',
    tune: "c/1 c/1 c/3 d/1 e/1 e/1 e/3 e/1 d/1 e/1 f/2 b,/2 d/2 c/2 ./1 g,/1 c/1 c/1 c/3 d/1 e/1 e/1 e/3 e/1 d/1 e/1 f/2 b,/2 d/2 c/2 ./1 g/1 g/1 e/1 a/3 g/1 g/1 f/1 f/3 f/1 f/1 d/1 g/3 f/1 f/1 e/1 e/3 g,/1 c/1 c/1 c/3 d/1 e/1 e/1 e/3 e/1 d/1 e/1 f/2 b,/2 d/2 c/2 ./1 g,/1" },
  gravy: { bpm: 158, bar: 8, key: -4, lead: 'organ', beat: 'oompah', chords: '4m 0 4m 11 4m 0 4m 11 9m 7 0 2 7 9m 4m 2 7 9m 4m 4m',
    tune: "e/2 b/2 b/2 a/2 g/2 f#/2 e/2 d/2 e/2 f#/2 g/2 a/2 b/6 e/2 e/2 b/2 b/2 a/2 g/2 f#/2 e/2 d/2 e/2 f#/2 g/2 a/2 b/6 b/2 c'/2 a/2 b/2 c'/2 d'/2 e'/2 b/2 a/2 g/2 e/2 f#/2 g/2 a/4 g/2 a/2 b/4 c'/2 b/2 b/2 a/2 g/2 f#/2 e/4 g/1 f#/1 e/2 a/4 g/2 a/2 b/2 c'/2 d'/2 e'/2 b/2 a/2 g/2 f#/2 e/6 ./2 ./8" },
  sky: { bpm: 166, bar: 8, key: 2, lead: 'toy', beat: 'march', chords: '0 5 7 0 5 7 0 0 0 0 0 0 0 7 7 0 0 7 0 0',
    tune: "c'/4 b/3 a/1 g/6 f/2 e/4 d/4 c/6 g/2 a/6 a/2 b/6 b/2 c'/6 c'/2 c'/2 b/2 a/2 g/2 g/3 f/1 e/2 c'/2 c'/2 b/2 a/2 g/2 g/3 f/1 e/2 e/2 e/2 e/2 e/2 e/1 f/1 g/6 f/1 e/1 d/2 d/2 d/2 d/1 e/1 f/6 e/1 d/1 c/2 c'/4 a/2 g/3 f/1 e/2 f/2 e/4 d/4 c/6 ./2 ./8" },
  queen: { bpm: 172, bar: 8, key: -3, lead: 'pizz', beat: 'sneak', chords: '9m 11 9m 0 9m 11 9m 9m 4m 6 4m 7 4m 6 4m 4m',
    tune: "a/1 b/1 c'/1 d'/1 e'/1 c'/1 e'/2 d#'/1 b/1 d#'/2 d'/1 a#/1 d'/2 a/1 b/1 c'/1 d'/1 e'/1 c'/1 e'/1 a'/1 g'/1 e'/1 c'/1 e'/1 g'/4 a/1 b/1 c'/1 d'/1 e'/1 c'/1 e'/2 d#'/1 b/1 d#'/2 d'/1 a#/1 d'/2 a/1 b/1 c'/1 d'/1 e'/1 c'/1 e'/1 a'/1 g'/1 e'/1 c'/1 e'/1 a/4 e'/1 f#'/1 g'/1 a'/1 b'/1 g'/1 b'/2 a#'/1 f#'/1 a#'/2 a'/1 f'/1 a'/2 e'/1 f#'/1 g'/1 a'/1 b'/1 g'/1 b'/1 e''/1 d''/1 b'/1 g'/1 b'/1 d''/4 e'/1 f#'/1 g'/1 a'/1 b'/1 g'/1 b'/2 a#'/1 f#'/1 a#'/2 a'/1 f'/1 a'/2 e'/1 f#'/1 g'/1 a'/1 b'/1 g'/1 b'/1 e''/1 d''/1 b'/1 g'/1 b'/1 e'/4" },
};
const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** Notes with their start and length in eighths. */
export function parse(s: Song): { notes: { at: number; len: number; m: number }[]; len: number; chords: { r: number; minor: boolean }[] } {
  let at = 0; const notes = s.tune.split(' ').flatMap(q => { const [n, l] = q.split('/'), len = +l, start = at; at += len; if (n === '.') return []; const m = 72 + s.key + STEP[n[0]] + (n.includes('#') ? 1 : 0) + 12 * (n.match(/'/g)?.length ?? 0) - 12 * (n.match(/,/g)?.length ?? 0); return [{ at: start, len, m }]; });
  return { notes, len: at, chords: s.chords.split(' ').map(c => ({ r: parseInt(c) + s.key, minor: c.endsWith('m') })) };
}
