// Puts the site online, but only a state of main that contains everything that is online already.
// Otherwise a deploy from an old or different state would take other games offline.
import { execFileSync } from 'node:child_process';
import { globSync, statSync } from 'node:fs';

const url = 'https://games.simonmcschubert.workers.dev/', git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const stop = why => { console.error('Not published: ' + why); process.exit(1); };
const contains = (older, newer) => { try { git('merge-base', '--is-ancestor', older, newer); return true; } catch { return false; } };
const online = () => fetch(`${url}version.txt?${Date.now()}`).then(async r => (r.ok ? (await r.text()).trim() : ''));

git('fetch', '-q', 'origin', 'main');
const head = git('rev-parse', 'HEAD');
if (git('status', '--porcelain')) stop('there are changes without a commit.');
if (!contains(head, 'origin/main')) stop('this state is not on main. Merge it first.');
const live = (await online()) || process.env.LIVE;
if (!live) stop('the site does not say which commit is online. Name it with LIVE=<commit>.');
if (!contains(live, head)) stop(`${live} is online and has changes that are missing here. Bring them to main first.`);
if (process.argv.includes('--check')) { console.log(`Fine to publish: ${head} contains ${live}`); process.exit(); }

execFileSync('node_modules/.bin/wrangler', ['deploy'], { stdio: 'inherit' });

// New files take a moment to arrive everywhere.
const files = globSync('dist/**/*').filter(f => statSync(f).isFile() && !/^_|^404\.html$/.test(f.slice(5))).map(f => url + f.slice(5).replace(/(index)?\.html$/, ''));
for (let end = Date.now() + 120e3, calm = 0; calm < 3; ) {
  if (Date.now() > end) { console.error('Published, but not everything is reachable after two minutes.'); process.exit(1); }
  const good = (await online()) === head && (await Promise.all(files.map(f => fetch(f, { method: 'HEAD' }).then(r => r.ok, () => false)))).every(Boolean);
  calm = good ? calm + 1 : 0; await new Promise(r => setTimeout(r, 4000));
}
console.log(`Online: ${head}, ${files.length} files`);
