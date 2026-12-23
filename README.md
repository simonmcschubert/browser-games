# Browser games

One website for all browser games: https://games.simonmcschubert.workers.dev

The home page shows the games. Each game runs below its own address, such as `/thornkeep/`. Everything is served as plain files by one Cloudflare Worker named `games`, so requests are free and unlimited.

Every game stays in its own repository. [games.json](games.json) lists them with the exact commit to publish.

## Commands

```sh
npm ci
npm run build      # home page and all games into dist
npm test           # plays every game on a local copy of the site
npm run deploy     # build and publish, needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
node test.mjs https://games.simonmcschubert.workers.dev/   # the same checks on the live site
```

The tests need Chromium once: `npx playwright install chromium-headless-shell`.

## Update a game

Put the new commit in [games.json](games.json), then build, test and deploy. Unchanged games are reused from `.games/`.

## Add a game

1. Add an entry to `games.json`. `folder` is where `npm ci` and `npm run build` run, `output` is where the build lands in the repository. The build must use relative addresses and put hashed files in `assets/`.
2. Add `art/<id>.avif` and `art/<id>-logo.avif` or `.svg`. [art.mjs](art.mjs) shows how the current ones were made.
3. Add a color block for the id in [style.css](site/style.css) and a check in [test.mjs](test.mjs).

Quitting a game should open `../`. All games share one browser storage, so its keys need a prefix for each game.
