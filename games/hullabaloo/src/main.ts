import { Game } from './game.ts';

async function boot() {
  // The paper letters are drawn once, so their font has to be there first.
  try { await Promise.race([Promise.all([document.fonts.load("400 40px 'Abril Fatface'"), document.fonts.load('600 20px Figtree')]), new Promise(r => setTimeout(r, 1500))]); } catch { /* system fonts are fine */ }
  const game = new Game(document.getElementById('view') as HTMLCanvasElement);
  // For the automatic checks: ?test makes the game reachable from outside.
  if (new URLSearchParams(location.search).has('test')) (window as any).game = game; game.boot();
}
void boot();
