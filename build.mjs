// Builds the whole site into dist: the home page plus every game in games.json.
// Each *.html file directly in a game's folder becomes a page of that game.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { build } from 'esbuild';
import subset from 'subset-font';

const games = JSON.parse(readFileSync('games.json', 'utf8'));
const digest = (data, how = 'hex') => createHash('sha256').update(data).digest(how);
const used = new Set(['@fontsource/figtree']); // packages whose notices belong on the site

// Names in assets/ change with their content, so a file never gets stale.
function save(folder, name, data) {
  const ext = extname(name), file = `assets/${basename(name, ext)}-${digest(data).slice(0, 8)}${ext}`;
  mkdirSync(`dist/${folder}/assets`, { recursive: true });
  writeFileSync(`dist/${folder}/${file}`, data);
  return file;
}

// Fonts keep plain letters plus every other character that the game's own files contain.
const plain = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).join('');
function fonts(source) {
  const letters = [...new Set(plain + globSync(source + '/**/*.{html,js,ts}').map(f => readFileSync(f, 'utf8')).join(''))].join('');
  return {
    name: 'fonts',
    setup(b) {
      b.onLoad({ filter: /\.woff2$/ }, async ({ path }) => ({ contents: await subset(readFileSync(path), letters, { targetFormat: 'woff2' }), loader: 'file' }));
      // Every browser that runs the games reads woff2, so the older copies stay out.
      b.onLoad({ filter: /@fontsource.*\.css$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, ''), loader: 'css' }));
    },
  };
}

async function game({ id, folder = id }) {
  const source = `games/${folder}`, pages = readdirSync(source).filter(f => f.endsWith('.html')).map(name => ({ name, html: readFileSync(join(source, name), 'utf8') }));
  const refs = [...new Set(pages.flatMap(p => [...p.html.matchAll(/\b(?:src|href)="((?!https?:|data:)[^"#]+\.\w+)"/g)].map(m => m[1])))];
  const code = refs.filter(f => /\.(js|ts|css)$/.test(f)), names = new Map();
  const { metafile } = await build({
    entryPoints: code.map(f => join(source, f)), outdir: `dist/${id}/assets`, publicPath: `/${id}/assets/`, entryNames: '[name]-[hash]', assetNames: '[name]-[hash]',
    bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none', metafile: true, logLevel: 'warning', plugins: [fonts(source)],
    loader: Object.fromEntries(['avif', 'webp', 'svg', 'png', 'mp3', 'ogg', 'opus', 'm4a', 'glb'].map(e => ['.' + e, 'file'])),
  });
  for (const [file, { entryPoint }] of Object.entries(metafile.outputs)) if (entryPoint) names.set(entryPoint.slice(source.length + 1), 'assets/' + basename(file));
  for (const file of Object.keys(metafile.inputs)) { const pack = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(file); if (pack) used.add(pack[1]); }
  for (const file of refs) if (!names.has(file)) names.set(file, save(id, file, readFileSync(join(source, file))));
  for (const { name, html } of pages) writeFileSync(`dist/${id}/${name}`, html.replace(/\b(src|href)="([^"]+)"/g, (all, how, file) => (names.has(file) ? `${how}="${names.get(file)}"` : all)).replace(/>\s+</g, '>\n<'));
}

// Width and height of a picture, so the page doesn't jump while it loads.
function size(name, data) {
  if (name.endsWith('.svg')) return /viewBox="\S+ \S+ (\S+) (\S+)"/.exec(data).slice(1);
  const at = data.indexOf('ispe'); return [data.readUInt32BE(at + 8), data.readUInt32BE(at + 12)];
}
async function home() {
  const text = file => readFileSync('home/' + file, 'utf8').trim(), safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
  const picture = name => { const data = readFileSync('home/art/' + name), [width, height] = size(name, data); return `src="${save('', name, data)}" width="${width}" height="${height}"`; };
  const shown = games.filter(g => !g.hidden); // hidden: online, but without a card on the home page
  const cards = shown.map((g, i) => `<a id="${g.id}" href="${g.id}/"${i ? '' : ' aria-current="true"'}>
<span class="view"><img class="art" ${picture(g.id + '.avif')} alt=""><img class="logo" ${picture(g.id + (existsSync(`home/art/${g.id}-logo.svg`) ? '-logo.svg' : '-logo.avif'))} alt="${safe(g.title)}"></span>
<span class="info"><span class="text"><span class="pitch">${safe(g.pitch)}</span><span class="players">${safe(g.players)}</span></span><span class="play">Play</span></span></a>`);
  const letters = [...new Set(text('index.html') + JSON.stringify(shown) + 'Play')].join('');
  const font = await subset(readFileSync('node_modules/@fontsource/figtree/files/figtree-latin-600-normal.woff2'), letters, { targetFormat: 'woff2' });
  const style = `@font-face{font-family:Figtree;font-weight:600;src:url(data:font/woff2;base64,${font.toString('base64')})}` + text('style.css').replace(/\n\s*/g, ''), script = text('script.js');
  // The browser gets the selected game ready as soon as the pointer or finger settles on it.
  const rules = JSON.stringify({ prerender: [{ where: { selector_matches: 'main a[aria-current]' }, eagerness: 'moderate' }] });
  const parts = { ICON: save('', 'icon.svg', text('icon.svg')), STYLE: style, RULES: rules, GAMES: cards.join('\n'), SCRIPT: script };
  writeFileSync('dist/index.html', text('index.html').replace(/\b(ICON|STYLE|RULES|GAMES|SCRIPT)\b/g, (_, k) => parts[k]));
  writeFileSync('dist/404.html', text('404.html'));
  writeFileSync('dist/robots.txt', 'User-agent: *\nAllow: /\n');
  const policy = `default-src 'self'; script-src 'self' 'sha256-${digest(script, 'base64')}' 'sha256-${digest(rules, 'base64')}' 'inline-speculation-rules'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob: wss://games.simonmcschubert.workers.dev; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  // was: the former address of a renamed game, so old links keep working.
  writeFileSync('dist/_redirects', games.filter(g => g.was).map(g => `/${g.was} /${g.id}/ 301\n/${g.was}/* /${g.id}/:splat 301\n`).join(''));
  // Browsers use their copy at once and check it in the background. "immutable" would be wrong here: right after
  // publishing, a new file can be missing for a few seconds, and browsers would remember that for a year.
  const keep = path => `${path}/assets/*\n  Cache-Control: public, max-age=60, stale-while-revalidate=31536000\n`;
  writeFileSync('dist/_headers', `/*\n  Content-Security-Policy: ${policy}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Cross-Origin-Opener-Policy: same-origin\n\n${['', ...games.map(g => '/' + g.id)].map(keep).join('\n')}`);
}

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
await Promise.all([home(), ...games.map(game)]);
// Tells publish.mjs which state is online.
writeFileSync('dist/version.txt', execFileSync('git', ['rev-parse', 'HEAD']));
// The libraries and fonts inside the build ask for their notices to come along.
const notice = pack => { const file = readdirSync(`node_modules/${pack}`).find(f => /^licen[sc]e/i.test(f)); if (!file) throw new Error(`No notice found for ${pack}`); return `${pack}\n${'='.repeat(pack.length)}\n${readFileSync(`node_modules/${pack}/${file}`, 'utf8').trim()}\n`; };
writeFileSync('dist/third-party.txt', 'The games use this third-party work:\n\n' + [...used].sort().map(notice).join('\n\n'));
for (const name of ['assets', ...games.map(g => g.id)]) {
  const files = readdirSync('dist/' + name, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
  console.log(`${name.padEnd(12)}${String(files.length).padStart(4)} files ${(files.reduce((n, f) => n + statSync(`${f.parentPath}/${f.name}`).size, 0) / 1e6).toFixed(2).padStart(6)} MB`);
}
