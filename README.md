# Browser games

One website for all browser games: https://games.simonmcschubert.workers.dev

- [Polterprix](games/polterprix/README.md): split-screen racing with possessed furniture
- [Thornkeep](games/thornkeep/README.md): tower defense
- [Overcommit](games/overcommit/README.md): real-time strategy

One Cloudflare Worker named `games` serves everything as plain files, so requests are free and unlimited.

## Commands

```sh
npm ci
npm run dev        # local site, rebuilds when a file changes
npm test           # types and rules of all games
npm run test:site  # opens every game in a browser and plays it
npm run deploy     # build and publish, needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
node test/site.mjs https://games.simonmcschubert.workers.dev/   # the same checks on the live site
```

The browser checks need Chromium once: `npx playwright install chromium-headless-shell`.

## Structure

- `games/<id>/`: one folder per game. Every `*.html` file directly in it becomes a page. The page names its script, style and pictures with relative addresses, for example `src/page.js`.
- `home/`: the page that shows all games. [games.json](games.json) sets their order and texts.
- [build.mjs](build.mjs): packs everything into `dist`. File names there change with their content, so browsers keep the files and ask only for new pages. Fonts are cut down to the letters the game uses.

Pictures are stored ready for the web (AVIF, or WebP where it is smaller). The larger originals and the older history are in the archived repositories [polterprix](https://github.com/simonmcschubert/polterprix), [thornkeep](https://github.com/simonmcschubert/thornkeep) and [overcommit](https://github.com/simonmcschubert/overcommit).

## Add a game

1. Create `games/<id>/` with an `index.html` and add the game to `games.json`.
2. Add `home/art/<id>.avif` and `home/art/<id>-logo.avif` or `.svg`, and a color block for the id in [style.css](home/style.css).
3. Add a check to [test/site.mjs](test/site.mjs).

Quitting a game opens `../`. All games share one browser storage, so each game's keys need their own prefix.
