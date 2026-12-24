import { fail, Game } from './game.ts';

async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('400 40px "Bagel Fat One"'), document.fonts.load('600 20px Figtree')]), new Promise(r => setTimeout(r, 1500))]); } catch { /* system fonts are fine */ }
  let game: Game; try { game = new Game(document.getElementById('view') as HTMLCanvasElement); } catch (e) { console.error(e); return fail(); }
  // For the automatic checks: ?test makes the game reachable from outside.
  if (new URLSearchParams(location.search).has('test')) (window as any).game = game; game.boot();
}
void boot();
