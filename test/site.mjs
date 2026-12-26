// Opens the site and plays every game with real key presses: node test/site.mjs [address]
// Without an address it serves dist the way Cloudflare does. ONLY=higgledy checks a single part.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism } from 'node:os';
import { chromium } from 'playwright';
let url = process.argv[2], server, bad = 0;
if (!url) {
  // A free port each time, so two checks at once don't end each other.
  const port = await new Promise(r => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)); }); });
  url = `http://localhost:${port}/`;
  server = spawn('node_modules/.bin/wrangler', ['dev', '--port', String(port)], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) { if (await fetch(url).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 250)); }
}
const games = JSON.parse(readFileSync('games.json', 'utf8')).filter(g => !g.hidden);
const ok = (part, good, what) => { console.log(`${good ? 'ok  ' : 'FAIL'} ${part}: ${what}`); if (!good) bad++; };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// The home page has no 3D. Drawn like the games, without a graphics card, it would wait many seconds for them.
const plain = await chromium.launch();
// One lost connection is not a broken site.
const get = async (address, tries = 3) => { try { return await fetch(address); } catch (e) { if (tries < 2) throw e; await new Promise(r => setTimeout(r, 1500)); return get(address, tries - 1); } };
// Without a graphics card a game needs about two processors. More games at once only run into time limits.
let free = Math.max(1, Math.floor(availableParallelism() / 2)); const queue = [];
async function open(...part) { if (process.env.ONLY && process.env.ONLY !== part[0]) return; if (free > 0) free--; else await new Promise(r => queue.push(r)); await play(...part); const next = queue.shift(); if (next) next(); else free++; }
async function play(part, path, work) {
  const context = await (part === 'home' ? plain : browser).newContext({ viewport: { width: 1280, height: 760 } }), page = await context.newPage(), errors = []; let bytes = 0;
  context.setDefaultTimeout(process.env.CI ? 120000 : 45000); // GitHub's machine has two slow processors.
  page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('requestfinished', async r => { bytes += await r.sizes().then(s => s.responseBodySize, () => 0); });
  try { await page.goto(url + path); await work(page, (good, what) => ok(part, good, what)); } catch (e) { ok(part, false, e.message.split('\n')[0]); }
  ok(part, !errors.length, 'no errors ' + errors.join(' | ').slice(0, 400)); console.log(`     ${part}: ${(bytes / 1e6).toFixed(2)} MB sent`); await context.close();
}
const quit = async (page, ok) => { await page.waitForURL(url, { timeout: process.env.CI ? 30000 : 5000 }).catch(() => {}); ok(page.url() === url, 'quitting returns to all games'); };
const escape = async (page, ok, path, ready) => { await page.goto(url + path); await page.waitForSelector(ready); await page.keyboard.press('Escape'); await page.waitForURL(url, { timeout: process.env.CI ? 30000 : 5000 }).catch(() => {}); ok(page.url() === url, 'Esc on the start page returns to all games'); };
await Promise.all([
  open('home', '', async (page, ok) => {
    ok(await page.locator('main a').count() === games.length, 'all games are there'); const ids = [];
    // The selected game is the only marked one, and it ends up in the middle. While it moves, snapping is off.
    const chosen = () => page.locator('main a[aria-current]').evaluateAll(all => all.map(a => a.id).join()), middle = id => page.waitForFunction(id => { const b = document.getElementById(id).getBoundingClientRect(); return Math.abs(b.x + b.width / 2 - innerWidth / 2) < 3 && !document.querySelector('main').style.scrollSnapType; }, id);
    ok(await chosen() === games[0].id, 'the first game is selected');
    for (let i = 0; i < games.length; i++) { await page.keyboard.press('ArrowRight'); ids.push(await chosen()); await middle(ids[i]); }
    ok(ids.join() === [...games.slice(1), games[0]].map(g => g.id).join(), 'arrow keys choose: ' + ids);
    const side = games[1].id; await page.locator('#' + side).click({ position: { x: 30, y: 200 } }); await middle(side); ok(page.url() === url && await chosen() === side, 'a click at the side selects');
    await page.evaluate(() => { document.querySelector('main').scrollLeft = 1e5; }); await page.waitForSelector(`#${games.at(-1).id}[aria-current]`); await middle(games.at(-1).id); ok(await chosen() === games.at(-1).id, 'scrolling selects'); await page.mouse.move(640, 380); await page.mouse.wheel(0, -100); await middle(games.at(-2).id); ok(await chosen() === games.at(-2).id, 'the mouse wheel selects');
    await page.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); ok(true, 'all pictures load');
    await page.setViewportSize({ width: 390, height: 780 }); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone');
    await page.setViewportSize({ width: 1280, height: 760 }); await page.keyboard.press('ArrowRight'); await middle('thornkeep'); await page.locator('#thornkeep').hover(); await page.waitForTimeout(1500); await page.locator('#thornkeep').click();
    await page.waitForSelector('html[data-ready=yes]'); ok(page.url() === url + 'thornkeep/', 'a click on the selected game opens it');
    await page.goto(url); await page.keyboard.press('ArrowRight'); await middle(games[1].id); await page.evaluate(() => { document.querySelector('main').scrollLeft = 1e5; }); await page.waitForSelector(`#${games.at(-1).id}[aria-current]`); await page.keyboard.press('Enter'); await page.waitForURL(url + games.at(-1).id + '/'); ok(true, 'Enter opens the selected game');
  }),
  open('headers', '', async (page, ok) => {
    const html = await (await get(url)).text(), head = async p => (await get(url + p)).headers;
    ok(/stale-while-revalidate/.test((await head(/assets\/[^"]+\.avif/.exec(html)[0])).get('cache-control')), 'files with a hash stay cached');
    const script = /assets\/page-\w+\.js/.exec(await (await get(url + 'overcommit/')).text())[0]; ok(/stale-while-revalidate/.test((await head('overcommit/' + script)).get('cache-control')), 'also inside the games');
    ok((await get(url + 'overcommit')).url === url + 'overcommit/', 'an address without the slash works'); ok((await get(url + 'nothing')).status === 404, 'unknown pages say so'); ok(!/immutable/.test((await head('overcommit/assets/none.js')).get('cache-control')), 'browsers forget a missing file soon');
  }),
  open('polterprix', 'polterprix/', async (page, ok) => {
    await page.waitForSelector('.menu .btn'); await page.getByRole('button', { name: /Quick race/ }).click(); await page.waitForSelector('.setup'); ok(true, 'the setup opens');
    for (const k of ['Space', 'Space', 'Space', 'Slash', 'Slash', 'Slash']) await page.keyboard.press(k); await page.waitForSelector('.tracks'); ok(true, 'both players join on one keyboard');
    await page.keyboard.press('Space'); await page.waitForTimeout(2500); ok(!await page.locator('.tracks').count(), 'a race starts');
    await page.reload(); await page.getByRole('button', { name: '4 players' }).click(); await page.getByRole('button', { name: /Quick race/ }).click(); await page.waitForSelector('.join .who2 div:nth-child(4)'); ok(/Waiting for 2 more/.test(await page.locator('.join .btn').first().innerText()), 'four players are asked for two more phones or gamepads');
    await page.reload(); await page.getByRole('button', { name: 'Quit' }).click(); await quit(page, ok); await escape(page, ok, 'polterprix/', '.menu .btn');
  }),
  open('polterprix-phone', 'polterprix/', async (page, ok) => {
    await page.click('text=Smartphones'); await page.waitForSelector('.qr svg'); const code = await page.locator('.code').innerText(), phone = await page.context().newPage(); await phone.setViewportSize({ width: 390, height: 760 }); await phone.goto(url + 'polterprix/phone#' + code);
    await phone.waitForSelector('body[data-s=menu]'); ok(true, 'a phone joins'); await phone.locator('[data-a=ok]').click(); await page.waitForSelector('.setup, .title'); ok(true, 'the phone presses OK');
  }),
  open('thornkeep', 'thornkeep/', async (page, ok) => {
    await page.waitForSelector('html[data-ready=yes]'); await page.click('#campaign'); await page.locator('[data-map]').nth(5).click(); await page.click('#begin');
    const box = await page.locator('#ground').boundingBox(), gold = () => page.locator('#gold').innerText(), before = await gold();
    await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.45); await page.waitForTimeout(100); await page.keyboard.press('e'); await page.waitForTimeout(200); ok(await gold() !== before, 'a tower grows');
    await page.keyboard.press('Space'); await page.waitForTimeout(1200); ok(/Pause/.test(await page.locator('#start').innerText()), 'a wave runs');
    await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Quit game' }).first().click(); await quit(page, ok); await escape(page, ok, 'thornkeep/', 'html[data-ready=yes]');
  }),
  open('overcommit', 'overcommit/?test', async (page, ok) => {
    await page.waitForSelector('.ready'); const mode = () => page.evaluate(() => game.ui.mode), title = await mode();
    await page.keyboard.press('Enter'); await page.waitForTimeout(700); ok(await mode() !== title && await page.evaluate(() => game.game.elapsed > 0), 'a battle runs');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200); await page.evaluate(() => { game._action('quit'); game._action('quit'); }); await quit(page, ok); await escape(page, ok, 'overcommit/', '.ready');
  }),
  open('lanternfall', 'lanternfall/?leicht&test=4', async (page, ok) => {
    await page.click('#los'); await page.waitForFunction(() => spiel.code && document.querySelector('#tor.weg')); ok(true, 'the TV opens a room');
    const phone = await page.context().newPage(); await phone.setViewportSize({ width: 390, height: 760 }); await phone.goto(url + 'lanternfall/handy#' + await page.evaluate(() => spiel.code)); await phone.click('#rein'); await phone.waitForSelector('body.drin'); ok(true, 'a phone joins');
    const calls = on => page.waitForFunction(on => { const [p] = spiel.welt.leute.values(); return on ? p.ring.strahl.visible && p.w.hoch > .3 : !p.ring.ruft && p.w.hoch < .1; }, on); await calls(false); const answer = calls(true); await phone.mouse.move(195, 420); await phone.mouse.down(); await phone.mouse.up(); await answer; ok(await page.evaluate(() => spiel.welt.phase === 'lobby'), 'a touch shows who is who while the group waits');
    await phone.click('#rein'); await page.waitForFunction(() => spiel.welt.phase === 'reise'); const place = () => page.evaluate(() => [...spiel.welt.leute.values()][0].z), before = await place();
    await phone.mouse.move(195, 420); await phone.mouse.down(); await phone.mouse.move(195, 360); await page.waitForFunction(z => [...spiel.welt.leute.values()][0].z < z - 2, before); ok(true, 'the phone steers');
    const time = () => page.evaluate(() => spiel.welt.t); await page.keyboard.press('Space'); await phone.waitForSelector('body.pause'); const stop = await time(), text = await page.locator('#pause').innerText(); await page.waitForTimeout(700); ok(await time() === stop && /Paused/.test(text), 'Space pauses');
    await page.keyboard.press('Space'); await phone.waitForSelector('body:not(.pause)'); await page.waitForFunction(t => spiel.welt.t > t, stop); ok(true, 'Space goes on');
    // The end of a place: the next one shows the code and waits. One traveller has left, somebody else joins.
    const count = () => page.evaluate(() => spiel.welt.leute.size), join = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 760 } }), p = await c.newPage(); await p.goto(url + 'lanternfall/handy#' + await page.evaluate(() => spiel.code)); await p.click('#rein'); await p.waitForSelector('body.drin'); return c; };
    const gone = await join(); await page.waitForFunction(() => spiel.welt.leute.size === 2); await gone.close(); await page.waitForFunction(() => [...spiel.handys.values()].some(h => !h.da));
    // The next place appears after a number of pictures. On GitHub's machine that takes one to two minutes.
    await phone.mouse.up(); await page.evaluate(() => { spiel.welt.phase = 'ende'; spiel.welt.schwarz = 1; spiel.welt.on('ende'); }); await phone.getByRole('button', { name: 'Go on' }).waitFor({ timeout: process.env.CI ? 240000 : 45000 }); ok(await page.evaluate(() => spiel.welt.phase === 'lobby' && !document.querySelector('#lobby.weg') && location.search.includes('ort=2')) && await count() === 1, 'the next place waits with the code, without the one who left');
    const late = await join(); await page.waitForFunction(() => spiel.welt.leute.size === 2); ok(await page.evaluate(() => spiel.welt.phase === 'lobby'), 'somebody joins in the break'); await phone.click('#rein'); await page.waitForFunction(() => spiel.welt.phase === 'reise' && document.querySelector('#lobby.weg')); ok(true, 'one tap goes on'); await late.close();
    await phone.goto(url + 'unterm-schnee/handy#ABCD'); ok(phone.url() === url + 'lanternfall/handy#ABCD', 'the old address leads to the new one'); await page.keyboard.press('Escape'); await page.waitForSelector('#los:enabled'); ok(await page.evaluate(() => !location.search), 'Esc exits to the start page'); await page.keyboard.press('Escape'); await quit(page, ok); await escape(page, ok, 'lanternfall/', '#los:enabled');
  }),
  open('sproutbreak', 'sproutbreak/?test', async (page, ok) => {
    await page.evaluate(() => localStorage.setItem('silentbite.save.v1', JSON.stringify({ settings: { quality: 'low' } }))); await page.reload(); await page.waitForSelector('.qr svg'); const code = await page.locator('.code').textContent(), phone = await page.context().newPage(); await phone.setViewportSize({ width: 390, height: 760 }); await phone.goto(url + 'sproutbreak/phone#' + code); await phone.waitForSelector('body[data-s=pad]'); ok(true, 'a phone joins');
    await page.keyboard.press('Space'); await page.waitForFunction(() => game.seats.count === 2); ok(true, 'the keyboard joins'); const tap = async (id, then) => { await phone.locator(id).dispatchEvent('pointerdown', { pointerId: 5 }); await phone.locator(id).dispatchEvent('pointerup', { pointerId: 5 }); await page.waitForSelector(then); };
    await tap('#b', '.settings'); await page.evaluate(() => game.screen.focus(4)); await tap('#a', '.title'); await page.evaluate(() => { game.screen.focus(0); }); await tap('#a', '.courses'); ok(/very hard/.test(await page.locator('.courses .hard').innerText()), 'the phone sets the difficulty'); await page.keyboard.press('Space'); await page.waitForTimeout(200); ok(await page.evaluate(() => game.state === 'menu' && game.seats.lead === 0), 'only the first player chooses the kitchen'); await tap('#a', '.intro'); await tap('#a', '.hud'); ok(true, 'the phone opens a kitchen'); await page.waitForSelector('.bubble img'); ok(/carrots/.test(await page.locator('.lesson .coach').innerText()), 'the first dinner says what to do'); await phone.waitForFunction(() => /carrots/.test(document.getElementById('note2').textContent)); ok(true, 'the phone says it, too'); await page.waitForFunction(() => game.kitchen.time > 0); const at = i => page.evaluate(i => game.kitchen.cooks[i].x, i), [a, b] = [await at(0), await at(1)], box = await phone.locator('#stick').boundingBox();
    await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await phone.mouse.down(); await phone.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2); await page.keyboard.down('KeyD'); await page.waitForFunction(([a, b]) => Math.abs(game.kitchen.cooks[0].x - a) > .3 && Math.abs(game.kitchen.cooks[1].x - b) > .3, [a, b]); ok(true, 'phone and keyboard walk'); await page.keyboard.up('KeyD');
    const old = await page.context().newPage(); await old.goto(url + 'silent-bite/phone#ABCD'); ok(old.url() === url + 'sproutbreak/phone#ABCD', 'the old address leads to the new one'); await old.close();
    await page.evaluate(() => { game.graduate(); game.kitchen.score = 9999; game.finish(); }); await page.waitForSelector('.results'); await phone.mouse.up(); await page.waitForTimeout(200); await page.evaluate(() => game.screen.focus(0)); await page.keyboard.press('Space'); await page.waitForTimeout(200); ok(await page.evaluate(() => game.state === 'results'), 'only the first player goes on to the next course'); await tap('#a', '.intro'); await tap('#a', '.hud');
    await phone.close(); await page.waitForSelector('.pause'); ok(/lost the phone/.test(await page.locator('.pause h2').textContent()), 'a lost phone pauses'); await page.getByRole('button', { name: 'Leave the kitchen' }).click(); await page.waitForSelector('.courses'); await page.keyboard.press('Escape'); await page.waitForSelector('.title'); await page.getByRole('button', { name: 'All games' }).click(); await quit(page, ok); await escape(page, ok, 'sproutbreak/', '.title');
  }),
  open('hullabaloo', 'hullabaloo/?test', async (page, ok) => {
    await page.evaluate(() => localStorage.setItem('hullabaloo.save.v1', JSON.stringify({ settings: { quality: 'low' } }))); await page.reload(); await page.waitForSelector('.qr svg'); const code = await page.locator('.code').textContent(), phone = await page.context().newPage(); await phone.setViewportSize({ width: 390, height: 760 }); await phone.goto(url + 'hullabaloo/phone#' + code); await phone.waitForSelector('body[data-s=menu]'); ok(true, 'a phone joins');
    const tap = async (id, then) => { await phone.locator(id).dispatchEvent('pointerdown', { pointerId: 5 }); await phone.locator(id).dispatchEvent('pointerup', { pointerId: 5 }); await then(); }, me = f => page.evaluate(f); await tap('#b', () => page.waitForSelector('.settings')); await page.keyboard.press('ArrowDown'); await tap('#a', () => page.waitForSelector('.title')); ok(await page.getByRole('button', { name: 'Difficulty: hard' }).count() === 1, 'the phone sets the difficulty'); await tap('#a', () => page.waitForSelector('.hud')); ok(await me(() => game.dream.difficulty === 'hard'), 'the dream is hard'); await phone.waitForSelector('body[data-s=run].zed'); ok(await me(() => game.dream.crew.length === 2), 'one player gets Zed');
    // Run to the right, until the nose is in reach.
    const box = await phone.locator('#stick').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2; await phone.mouse.move(x, y); await phone.mouse.down(); await phone.mouse.move(x + 60, y); await page.waitForFunction(() => game.dream.crew[0].x > 160); await phone.mouse.up(); ok(true, 'the phone runs'); await phone.waitForSelector('#a.go'); await tap('#a', () => phone.waitForSelector('body[data-s=nose]')); ok(await me(() => game.dream.crew[0].at === 'nose'), 'the phone turns into the nose');
    await tap('#a', () => phone.waitForSelector('body[data-s=run]')); await phone.locator('#zed [data-to=lids]').click(); await page.waitForFunction(() => game.dream.crew[1].at === 'lids'); ok(true, 'Zed goes where the phone says');
    await me(() => { const d = game.dream, c = d.crew[0]; c.at = 'mouth'; d.posts.mouth.by = 0; }); await phone.waitForSelector('body[data-s=mouth]'); const w = await phone.locator('#wheel').boundingBox(); await phone.mouse.move(w.x + w.width / 2, w.y + 8); await phone.mouse.down(); await phone.locator('#b').dispatchEvent('pointerdown', { pointerId: 6 }); await page.waitForFunction(() => Math.abs(game.dream.mouth + Math.PI / 2) < .2 && game.dream.crew[0].did.shots > 2); ok(true, 'the wheel aims and Shout shouts'); await phone.mouse.up();
    await phone.close(); await page.waitForSelector('.pause'); ok(/lost the phone/.test(await page.locator('.pause h2').textContent()), 'a lost phone pauses'); const press = name => page.getByRole('button', { name }).click();
    await press('Dream on'); ok(await me(() => game.dream.crew[0].at === null && game.dream.posts.mouth.by < 0), 'without the phone, its station is free'); await page.keyboard.press('Escape'); await press('Start again'); ok(await me(() => game.crew.length === 1 && game.keyboard && game.dream.crew.length === 2), 'a new dream starts without the lost phone');
    await page.keyboard.press('Escape'); await press('Wake up'); await page.waitForSelector('.title'); await page.getByRole('button', { name: 'All games' }).click(); await quit(page, ok); await escape(page, ok, 'hullabaloo/', '.title');
  }),
  open('higgledy', 'higgledy/?test', async (page, ok) => {
    await page.evaluate(() => localStorage.setItem('higgledy.save.v1', JSON.stringify({ settings: { quality: 'low' } }))); await page.reload(); await page.waitForSelector('.qr svg'); const code = await page.locator('.code').textContent(), named = name => page.getByRole('button', { name });
    await page.locator('.mode').nth(1).click(); await page.waitForSelector('.ready.empty .qr svg'); ok(await page.evaluate(() => !game.count) && !await named('Start now').isVisible(), 'the keyboard does not join by itself'); await named('Play with the keyboard').click(); await page.waitForSelector('.ready:not(.empty) .seat'); const typed = await page.evaluate(() => game.keyboard); await named('Use a phone instead').click(); await page.waitForSelector('.ready.empty'); ok(typed && await page.evaluate(() => !game.count), 'the keyboard player can change to a phone');
    const phone = await page.context().newPage(); await phone.setViewportSize({ width: 390, height: 760 }); await phone.goto(url + 'higgledy/phone#' + code); await phone.waitForSelector('body[data-s=ready]'); ok(await page.evaluate(() => game.seats[0]?.src === 'p0' && game.count === 1), 'the first phone is player one and practises'); await named('Back').click();
    await page.keyboard.press('Space'); await named('Use a phone instead').click(); ok(await page.evaluate(() => game.count === 1 && !game.keyboard), 'the title page frees the keyboard place, too'); await phone.waitForSelector('body[data-s=menu]'); ok(await phone.locator('#btns button').count() === 5, 'a phone joins and shows the four games and the difficulty');
    // A button only works once it has been visible for a moment.
    const press = async name => { const b = phone.getByRole('button', { name, exact: true }); await b.waitFor(); await phone.waitForTimeout(600); await b.click(); }, touch = async (dx, dy) => { await phone.mouse.move(180, 420); await phone.mouse.down(); await phone.mouse.move(180 + dx / 2, 420 + dy); await phone.mouse.move(180 + dx, 420 + dy); await phone.mouse.up(); };
    await press('Difficulty: medium'); await press('Hard'); await phone.getByRole('button', { name: 'Difficulty: hard' }).waitFor(); await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); ok(await page.evaluate(() => game.count === 2 && game.state === 'title' && game.lead === 0 && document.querySelectorAll('.crown').length === 1), 'only the first player chooses'); await page.evaluate(() => { game.seats[1] = null; });
    await press('Big scale'); await phone.waitForSelector('body[data-todo=slide]'); await touch(80, 6); await phone.waitForSelector('body[data-todo=tap]'); await touch(7, 9); await page.waitForSelector('.hud'); ok(await page.evaluate(() => game.sim.mode === 'scale' && game.sim.n === 1 && game.sim.difficulty === 'hard'), 'after one slide and one tap the game starts');
    await page.waitForFunction(() => game.sim.players[0].held); await touch(90, 0); await touch(5, 8); await page.waitForFunction(() => { const h = game.sim.players[0].held ?? game.sim.sites[0].beasts[0]; return h && (h.u > 1 ? h.q === 1 : h.body?.getPosition().x > 1); }); ok(true, 'the phone slides and turns an animal'); await page.waitForFunction(() => game.sim.sites[0].beasts.length > 0); ok(true, 'the animal lands');
    await phone.locator('#pause').click(); await page.waitForSelector('.pause'); await press('Go on'); await page.waitForSelector('.pause', { state: 'detached' }); ok(true, 'the phone pauses and goes on');
    for (const mode of ['tower', 'planet', 'ceiling']) { await page.evaluate(m => { game.pause(); game.home(); game.pick(m); game.play(); }, mode); await page.waitForFunction(() => game.sim.sites[0].beasts.length > 0); } ok(true, 'the other three games run');
    await page.evaluate(() => { game.pause(); game.home(); game.keys(true); game.pick('tower'); }); await phone.waitForSelector('body[data-todo=go]'); await touch(5, 8); await page.waitForFunction(() => game.seats[0].ready); await named('Use a phone instead').click(); await page.waitForTimeout(2200); ok(await page.evaluate(() => game.state === 'ready' && game.count === 1), 'nothing starts while somebody fetches a phone'); await named('Start now').click(); await page.waitForSelector('.hud');
    await phone.close(); await page.waitForSelector('.pause'); ok(/phone is gone/.test(await page.locator('.pause h2').textContent()) && await page.getByRole('button', { name: 'Go on' }).isDisabled(), 'a lost phone pauses, and nobody goes on without players'); await named('Start again').click(); await page.waitForSelector('.ready.empty'); await named('Play with the keyboard').click(); await named('Start now').click(); ok(await page.evaluate(() => game.keyboard && game.crew.length === 1), 'without phones the keyboard plays');
    await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Other game' }).click(); await page.waitForSelector('.title'); await page.getByRole('button', { name: 'All games' }).click(); await quit(page, ok); await escape(page, ok, 'higgledy/', '.title');
  }),
]);
await browser.close(); await plain.close(); if (server) process.kill(-server.pid);
console.log(bad ? bad + ' failed' : 'All checks passed'); process.exit(bad ? 1 : 0);
