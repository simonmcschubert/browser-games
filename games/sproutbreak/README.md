# Sproutbreak

One to four players cook Christmas dinner on one screen, from five o'clock to midnight. The dinner is alive and disagrees: potatoes roll away, sprouts bite, a goose steals from the counters, and at midnight the Goose Queen sits down at the table.

Each player scans the code on the title page with their phone. Up to two players can use the keyboard instead, also together with phones.

| | Phone | Left keyboard half | Right keyboard half |
| --- | --- | --- | --- |
| Walk | left thumb | W, A, S, D | arrows |
| Grab: take, put down, serve | Grab | Space | Enter |
| Whack: hit, chop, put out fires, throw, dash | Whack | E | / (`-` on German keyboards) |

Esc pauses. If a phone locks or loses its connection, the kitchen pauses until it is back.

## How a kitchen works

1. Take an ingredient from its crate. It wriggles out of the hand after a few seconds, and runs off if it lies around raw.
2. Whack it on a board. A goose skips this.
3. Cook it in the pot, the pan or the oven. Forgotten food burns, then the stove does. Carrots stay raw.
4. Put it on a plate, together with everything else on the order, and serve it at the red hatch. Ready food can also be carried to the pile of plates.

Nobody has to read this. The first kitchen offers a first dinner without a clock: a carrot, then a potato, with one sentence at a time. In every kitchen a picture above each cook shows the next step, an arrow in the player's colour the place, and the phone the sentence and the right button.

Eight kitchens open one after the other, each with one more trouble: slippery floor, thieves, wandering furniture, gravy, a flying house. One star opens the next kitchen, on every difficulty. Stars and best scores stay in the browser, for each difficulty. Those of medium are where all scores were before there was a choice.

## Difficulty

Very easy, easy, medium, hard or very hard: how fast orders come, how long guests wait, how soon food burns or escapes, and how many points the stars need (`RULES` in [data.ts](src/sim/data.ts)). The first dinner is always the same.

Only the primary player chooses the kitchen and the difficulty, on the title page or with the second button of the phone. That is whoever joined first and has the small crown. When that player leaves, the next one takes over. The mouse, and a keyboard half that nobody plays with, may always choose.

## Code

- [sim/](src/sim) holds the rules without any graphics, at 60 steps per second. The same seed and input give the same evening.
  - [levels.ts](src/sim/levels.ts): maps, dishes and star limits. [data.ts](src/sim/data.ts): ingredients, dishes and all timings. [kitchen.ts](src/sim/kitchen.ts): everything that happens.
  - [guide.ts](src/sim/guide.ts): what each cook should do next, and how to say it. The help on the screen and the phones shows it.
  - [bot.ts](src/sim/bot.ts): computer cooks. They follow the same advice, behind the menus and in the tests, so the tests prove that the help leads to three stars. The star limits come from their scores, so run the tests after changing a map or a timing. `node --test --test-name-pattern="^veryHard:" games/sproutbreak/test/beatable.test.ts` plays only one difficulty.
- [render/](src/render) builds every model and room from code with three.js: felt, clay, wood. No picture files are loaded. Everything moves in 14 poses a second, like stop motion, except where a cook stands.
- [audio/](src/audio) plays the carols and all voices from code. The melodies are in the public domain.
- [ui/](src/ui) has the menus, the display and the signs in the kitchen. [icons.ts](src/render/icons.ts) photographs the models for it.
- [game.ts](src/game.ts) connects the parts and lowers the resolution when pictures take too long.
- [phone.html](phone.html) with [phone.ts](src/phone.ts) is the controller page, [phones.ts](src/phones.ts) the game's side of it, and [pads.ts](src/pads.ts) the rules both share. Phones use the same rooms and the same [direct line](../../shared/link.ts) as Polterprix. The controller page must keep working without 3D, sound, web fonts and WebRTC.

`?test` in the address puts the game into `window.game`. With `game.auto = true`, computer cooks play the next kitchen.
