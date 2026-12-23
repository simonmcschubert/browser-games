// Look at the whole first argument, including nested function calls. Even pow(x, 2.)
// is undefined for negative x in GLSL. Catch signed distances before a driver does.
import { readFile, readdir } from 'node:fs/promises';
const dir = new URL('../src/welt/', import.meta.url);
let checked = 0;
for (const file of await readdir(dir)) {
  if (!file.endsWith('.ts')) continue;
  const src = await readFile(new URL(file, dir), 'utf8');
  for (const match of src.matchAll(/(?<![.\w])pow\s*\(/g)) {
    const start = match.index + match[0].length;
    let depth = 0, end = start;
    for (; end < src.length; end++) {
      if (src[end] === '(') depth++;
      if (src[end] === ')') depth--;
      if (src[end] === ',' && !depth) break;
    }
    const base = src.slice(start, end).trim();
    checked++;
    // A conservative review aid, not range analysis. Check variables at their definitions.
    if (/^(max|abs|clamp|fract|length)\(.*\)$/.test(base) || /^1\. - clamp\(.*?, 0\., 1\.\)$/.test(base)) continue;
    if (/^\.5 \+ \.5 \* (sin|cos)\(.*\)$/.test(base) || /^ohneNaht\(.*\)\.rgb$/.test(base)) continue;
    if (/^(h|m|az|fein|l|kante|ost|d \* \.0028|d \* \.0017|d \* mix\(\.0060, \.0014, uSchlag\)|d?l \/ (13|110)\.|length\(p\) \/ 2600\.)$/.test(base)) continue;
    console.error(file + ':' + src.slice(0, start).split('\n').length, 'Check pow base:', base);
    process.exitCode = 1;
  }
}
console.log('Checked', checked, 'GLSL powers');
