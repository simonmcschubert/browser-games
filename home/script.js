// The card in the middle is the selected one. aria-current marks it, the style builds on that.
const row = document.querySelector('main'), games = [...row.children], dots = document.querySelector('nav');
const calm = matchMedia('(prefers-reduced-motion:reduce)');
let now = -1, moving = 0;
dots.append(...games.map((_, i) => { const dot = document.createElement('button'); dot.tabIndex = -1; dot.onclick = () => go(i); return dot; }));

function mark(i) {
  if (i === now) return;
  for (const list of [games, dots.children]) { list[now]?.removeAttribute('aria-current'); list[i].setAttribute('aria-current', 'true'); }
  now = i;
  document.body.style.backgroundColor = `color-mix(in srgb,${getComputedStyle(games[i]).getPropertyValue('--shade')} 50%,#0d0914)`;
}
const middle = game => game.offsetLeft + game.offsetWidth / 2 - row.clientWidth / 2;
const nearest = () => games.reduce((best, game, i) => (Math.abs(middle(game) - row.scrollLeft) < Math.abs(middle(games[best]) - row.scrollLeft) ? i : best), 0);
// The page moves the row itself: right after loading, browsers sometimes drop their own smooth scrolling.
function stop() { cancelAnimationFrame(moving); moving = 0; row.style.scrollSnapType = ''; }
function go(i) {
  stop(); mark(i);
  games[i].focus({ preventScroll: true });
  row.style.scrollSnapType = 'none'; // Snapping would pull every step back.
  const from = row.scrollLeft, start = performance.now(), time = calm.matches ? 0 : 380;
  const step = () => {
    const left = Math.max(0, 1 - (performance.now() - start) / time) || 0;
    row.scrollLeft = middle(games[i]) + (from - middle(games[i])) * left ** 3;
    if (left) moving = requestAnimationFrame(step); else stop();
  };
  moving = requestAnimationFrame(step);
}

// Cards that pass by on the way are not selected.
row.addEventListener('scroll', () => { if (!moving) mark(nearest()); });
row.addEventListener('touchstart', stop, { passive: true });
row.addEventListener('wheel', e => {
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return stop(); // Sideways, the browser scrolls the row.
  const next = now + Math.sign(e.deltaY);
  // An ordinary mouse wheel moves one card, unless it zooms or the page itself has to scroll.
  if (!moving && !e.ctrlKey && games[next] && document.documentElement.scrollHeight <= innerHeight) go(next);
}, { passive: true });
games.forEach((game, i) => {
  // A click on a card at the side brings it to the middle. Clicks without a pointer, such as from a screen reader, open it.
  game.addEventListener('click', e => { if (i !== now && e.detail && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go(i); } });
  game.addEventListener('focus', () => { if (i !== now && game.matches(':focus-visible')) go(i); });
});
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step) { e.preventDefault(); go((now + step + games.length) % games.length); }
  else if (e.key === 'Enter') { e.preventDefault(); games[now].click(); } // Scrolling selects without moving the focus.
});
mark(nearest());
