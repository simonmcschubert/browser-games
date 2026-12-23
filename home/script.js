const games = [...document.querySelectorAll('main a')];
addEventListener('keydown', e => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  const i = games.indexOf(document.activeElement);
  games[i < 0 ? (step > 0 ? 0 : games.length - 1) : (i + step + games.length) % games.length].focus();
});
