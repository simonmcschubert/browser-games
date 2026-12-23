import { Game } from './game.ts';
import { h } from './ui/dom.ts';
import { getTrack } from './sim/tracks.ts';

async function boot() {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  try { await Promise.race([Promise.all([document.fonts.load('400 40px Chango'), document.fonts.load('800 20px "Bricolage Grotesque"')]), new Promise(r => setTimeout(r, 1500))]); } catch { /* system fonts are fine */ }
  let game: Game;
  try { game = new Game(canvas); } catch (e) { console.error(e); document.body.append(h('div', { cls: 'fail' }, h('h1', null, 'No 3D graphics'), h('p', null, 'Polterprix needs WebGL 2. Update your browser or graphics driver, or turn on hardware acceleration.'))); return; }
  const q = new URLSearchParams(location.search);
  // Test hook for automated screenshots: ?test&track=manor&p=2&t=20
  if (q.has('test')) { (window as any).game = game; (window as any).getTrack = getTrack; }
  game.boot();
}
void boot();
