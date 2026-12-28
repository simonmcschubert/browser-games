# Browser games

One website for all browser games: https://games.simonmcschubert.workers.dev

- [Polterprix](games/polterprix/README.md): split-screen racing with possessed furniture, for one to four players
- [Hullabaloo](games/hullabaloo/README.md): flying a sleeping head through its own dream, one screen and up to four phones
- [Higgledy](games/higgledy/README.md): stacking odd animals into wobbly towers, one screen and up to four phones
- [Sproutbreak](games/sproutbreak/README.md): cooking a Christmas dinner that bites back, with one to four players
- [Overcommit](games/overcommit/README.md): real-time strategy
- [Thornkeep](games/thornkeep/README.md): tower defense

One Cloudflare Worker named `games` serves everything as plain files, so requests are free and unlimited. Only `/api/*` runs code ([server/index.ts](server/index.ts)): it passes messages between the big screen and the phones of Polterprix, Sproutbreak, Hullabaloo and Higgledy through a Durable Object. The free plan allows 100,000 requests a day for all of them together; 20 messages from a phone count as one request.

## Commands

```sh
npm ci
npm run dev        # local site, rebuilds when a file changes
npm test           # types and rules of all games
npm run test:site  # opens every game in a browser and plays it
ONLY=higgledy npm run test:site  # only one game
node test/site.mjs https://games.simonmcschubert.workers.dev/   # the same checks on the live site
```

The browser checks need Chromium once: `npx playwright install chromium-headless-shell`.
They draw on the graphics card (Linux, needs a Vulkan driver) or, without one and on GitHub, on the processor. `CI=1` does the same here.

## Publishing

`main` is what is online. Nobody publishes by hand:

1. Every change gets its own branch, made from the newest `main`, and a pull request. GitHub runs all tests on it.
2. Merging it into `main` tests again and publishes ([publish.yml](.github/workflows/publish.yml)), then plays the games on the live site.

Merge often, also unfinished work: a game with `"hidden": true` in `games.json` is online without a card on the home page.

[publish.mjs](publish.mjs) refuses a state that lacks something that is online already. `version.txt` on the site names the published commit. To undo a change, revert it on `main`.

Publishing cuts the connection between phones and the big screen for a moment. To hold it back while people play:

```sh
gh variable set PUBLISHING --body paused   # merges are still tested
gh variable delete PUBLISHING && gh workflow run publish.yml   # go on, and publish what has piled up
```

## Structure

- `games/<id>/`: one folder per game. Every `*.html` file directly in it becomes a page. The page names its script, style and pictures with relative addresses, for example `src/page.js`.
- `shared/`: code that several games use, such as the line between phone and big screen, and the [difficulties](shared/difficulty.ts) of Higgledy, Hullabaloo and Sproutbreak.
- `home/`: the page that shows all games. [games.json](games.json) sets their order and texts: games for several players first, Thornkeep last. The card in the middle is the selected one.
- [build.mjs](build.mjs): packs everything into `dist`. File names there change with their content, so browsers use their stored copies at once. Fonts are cut down to the letters the game uses.

Pictures are stored ready for the web (AVIF, or WebP where it is smaller). The larger originals and the older history are in the archived repositories [polterprix](https://github.com/simonmcschubert/polterprix), [thornkeep](https://github.com/simonmcschubert/thornkeep) and [overcommit](https://github.com/simonmcschubert/overcommit).

## Add a game

1. Create `games/<id>/` with an `index.html` and add the game to `games.json`. For a renamed game, `folder` names its source folder and `was` its former address, which then redirects.
2. Add `home/art/<id>.avif` and `home/art/<id>-logo.avif` or `.svg`, and a line for the id in [style.css](home/style.css): the part of the picture that phones show, the colors and the logo's width.
3. Add a check to [test/site.mjs](test/site.mjs).

Quitting a game opens `../`, and so does Esc on its start page. All games share one browser storage, so each game's keys need their own prefix.
