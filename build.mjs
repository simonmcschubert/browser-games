// Builds the whole site into dist: the home page plus every game in games.json at its pinned commit.
// `node build.mjs home` rebuilds only the home page.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import sharp from 'sharp';
import subset from 'subset-font';

const run = promisify(execFile), games = JSON.parse(readFileSync('games.json', 'utf8'));
const text = file => readFileSync('site/' + file, 'utf8').trim();
const digest = (data, how = 'hex') => createHash('sha256').update(data).digest(how);

// Each game keeps its own repository. A build is reused until its commit changes.
async function game({ id, repo, commit, folder, output }) {
  const home = `.games/${id}`, stamp = `${home}.built`;
  if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== commit) {
    const git = (...a) => run('git', ['-C', home, ...a]);
    mkdirSync(home, { recursive: true });
    if (!existsSync(home + '/.git')) await git('init', '-q');
    await git('fetch', '-q', '--depth', '1', repo, commit);
    await git('checkout', '-q', '-f', 'FETCH_HEAD');
    const cwd = `${home}/${folder}`, options = { cwd, maxBuffer: 1 << 26, env: { ...process.env, ELECTRON_SKIP_BINARY_DOWNLOAD: '1', PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1' } };
    await run('npm', ['ci', '--no-audit', '--no-fund'], options);
    await run('npm', ['run', 'build'], options);
    writeFileSync(stamp, commit);
  }
  rmSync(`dist/${id}`, { recursive: true, force: true });
  cpSync(`${home}/${output}`, `dist/${id}`, { recursive: true });
}

async function home() {
  rmSync('dist/assets', { recursive: true, force: true });
  mkdirSync('dist/assets', { recursive: true });
  const save = (name, data) => { const [stem, ext] = name.split('.'), file = `assets/${stem}-${digest(data).slice(0, 8)}.${ext}`; writeFileSync('dist/' + file, data); return file; };
  const picture = async name => { const data = readFileSync('art/' + name), { width, height } = await sharp(data).metadata(); return `src="${save(name, data)}" width="${width}" height="${height}"`; };
  const safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
  const cards = await Promise.all(games.map(async g => `<a id="${g.id}" href="${g.id}/">
<img class="view" ${await picture(g.id + '.avif')} alt="">
<img class="logo" ${await picture(g.id + (existsSync(`art/${g.id}-logo.svg`) ? '-logo.svg' : '-logo.avif'))} alt="${safe(g.title)}">
<span class="info"><span class="pitch">${safe(g.pitch)}</span><span>${safe(g.players)}</span><span class="play">Play</span></span></a>`));
  const letters = [...new Set(text('index.html') + JSON.stringify(games) + 'Play')].join('');
  const font = await subset(readFileSync('node_modules/@fontsource/figtree/files/figtree-latin-600-normal.woff2'), letters, { targetFormat: 'woff2' });
  const style = `@font-face{font-family:Figtree;font-weight:600;src:url(data:font/woff2;base64,${font.toString('base64')})}` + text('style.css').replace(/\n\s*/g, '');
  const script = text('script.js');
  // The browser gets a game ready as soon as the pointer or finger settles on it.
  const rules = JSON.stringify({ prerender: [{ where: { href_matches: games.map(g => `/${g.id}/`) }, eagerness: 'moderate' }] });
  const parts = { ICON: save('icon.svg', text('icon.svg')), STYLE: style, RULES: rules, GAMES: cards.join('\n'), SCRIPT: script };
  writeFileSync('dist/index.html', text('index.html').replace(/\b(ICON|STYLE|RULES|GAMES|SCRIPT)\b/g, (_, k) => parts[k]));
  writeFileSync('dist/404.html', text('404.html'));
  writeFileSync('dist/robots.txt', 'User-agent: *\nAllow: /\n');
  const policy = `default-src 'self'; script-src 'self' 'sha256-${digest(script, 'base64')}' 'sha256-${digest(rules, 'base64')}' 'inline-speculation-rules'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  const forever = path => `${path}\n  Cache-Control: public, max-age=31536000, immutable\n`;
  // Names in assets/ change with their content, so browsers keep those files and only ask for new pages.
  writeFileSync('dist/_headers', `/*\n  Content-Security-Policy: ${policy}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Cross-Origin-Opener-Policy: same-origin\n\n${['', ...games.map(g => '/' + g.id)].map(p => forever(p + '/assets/*')).join('\n')}`);
}

if (process.argv[2] !== 'home') rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
await Promise.all([home(), ...(process.argv[2] === 'home' ? [] : games.map(game))]);
for (const name of ['assets', ...games.map(g => g.id)]) if (existsSync('dist/' + name)) {
  const files = readdirSync('dist/' + name, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
  console.log(`${name.padEnd(12)}${String(files.length).padStart(4)} files ${(files.reduce((n, f) => n + statSync(`${f.parentPath}/${f.name}`).size, 0) / 1e6).toFixed(2).padStart(6)} MB`);
}
