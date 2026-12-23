// Still pictures of the world without phones: node games/unterm-schnee/tools/bilder.mjs <folder> [filter] [width]
import { build } from 'esbuild'; import { chromium } from 'playwright'; import { mkdir, readFile } from 'node:fs/promises'; import { createServer } from 'node:http'; import { join, extname, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const hier = dirname(fileURLToPath(import.meta.url)), [out, filter = '.', B = '1280'] = process.argv.slice(2); await mkdir(out, { recursive: true });
await build({ entryPoints: [join(hier, 'bank.ts')], bundle: true, format: 'esm', outdir: join(out, 'js'), publicPath: '/', logLevel: 'error', loader: { '.webp': 'file', '.glb': 'file', '.mp3': 'empty' } });
const srv = createServer(async (q, s) => { try { if (q.url === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><style>body{margin:0;background:#000}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script type=module src=/bank.js></script>'); return; } s.setHeader('content-type', { '.js': 'text/javascript', '.webp': 'image/webp', '.glb': 'model/gltf-binary' }[extname(q.url)] ?? 'text/plain'); s.end(await readFile(join(out, 'js', q.url))); } catch { s.statusCode = 404; s.end(); } }).listen(0);
const list = Object.entries(JSON.parse(await readFile(join(hier, 'bilder.json'), 'utf8'))).filter(([n]) => new RegExp(filter).test(n));
const messen = Number(process.env.MESSEN || 0), pruefen = !!process.env.HDR;
if (!list.length || !Number.isInteger(messen) || messen < 0 || (messen && pruefen)) throw new Error('Select scenes and use either HDR=1 or MESSEN=<frames>');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let i = 0;
await Promise.all(Array.from({ length: messen ? 1 : 4 }, async () => {
  while (i < list.length) {
    const [n, o] = list[i++], p = await b.newPage({ viewport: { width: +B, height: Math.round((+B * 9) / 16) } }), err = [], t = Date.now();
    p.on('pageerror', (e) => err.push(e.message));
    p.on('console', (m) => {
      if (m.type() !== 'error' && (!/THREE/.test(m.text()) || m.text().includes('KHR_parallel_shader_compile'))) return;
      err.push(...(m.text().match(/^(ERROR.*|> .*|.*Uncaught.*)$/gm) ?? [m.text().slice(0, 300)]).map((x) => x.slice(0, 260)));
    });
    try {
      await p.goto(`http://localhost:${srv.address().port}/`);
      await p.waitForFunction(() => window.still);
      const r = await p.evaluate((o) => window.still(o), { ...o, pruefen, messen });
      await p.screenshot({ path: join(out, n + '.jpg'), type: 'jpeg', quality: 90 });
      if (r.nan || r.inf || r.negativ || err.length) process.exitCode = 1;
      console.log(n, JSON.stringify(r), ((Date.now() - t) / 1000).toFixed(1) + 's', [...new Set(err)].join('\n   '));
    } catch (e) {
      process.exitCode = 1;
      console.log(n, 'FEHLER', e.message.slice(0, 500), err.join('|'));
    } finally { await p.close(); }
  }
}));
await b.close();
srv.close();
