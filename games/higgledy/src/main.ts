import { Game } from './game.ts';

async function boot() {
  // Some words are drawn into the picture, so their font has to be there first.
  try { await Promise.race([document.fonts.load("400 40px 'Bowlby One'"), new Promise(r => setTimeout(r, 1500))]); } catch { /* system fonts are fine */ }
  const game = new Game(document.getElementById('view') as HTMLCanvasElement);
  // For the automatic checks: ?test makes the game reachable from outside.
  if (new URLSearchParams(location.search).has('test')) (window as any).game = game; game.boot();
}
void boot();
