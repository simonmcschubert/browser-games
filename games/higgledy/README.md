# Higgledy

One to four players stack odd animals into wobbly towers. One screen, and a phone for everyone.

Each player scans the code on the title page. Whoever picks a game before anybody has joined sees the code in large, and the first phone goes straight on to practising. One player can use the keyboard instead, also together with phones, but only by choosing it: Space on the title page or “Play with the keyboard”. “Use a phone instead” frees that place again for the next phone. Tab reaches every button, also while the arrow keys are being tried out. Keys: A and D or arrows to move, W or ↑ to turn, S or ↓ to sink faster.

## The phone

Made for people who don't use smartphones: there is nothing to aim at.

- **Slide** a finger anywhere to move the animal, **tap** anywhere to turn it.
- A finger has to travel 16 pixels sideways before anything moves. Everything else counts as a tap, also a trembling, long or crooked touch.
- Before a game everyone tries out both, without a clock. Who has played before only taps when ready. “Play again” starts at once, unless somebody new has joined.
- Menus are a few buttons that fill the phone. They appear on every phone, and anyone may press them. Only the game and the difficulty are up to the primary player.

## The primary player

Whoever joined first gets a small crown and alone chooses the game and the difficulty: very easy, easy, medium, hard or very hard. When that player leaves, the next one takes over. The mouse, and the keyboard while nobody plays with it, may always choose.

A difficulty changes how fast animals sink, how high the tower must get, how many animals must stay up, how many may fall, and how much a grip bears: `RULES` in [sim.ts](src/sim/sim.ts).
- Animals sink slowly by themselves. A dashed outline shows where they will land.

## The four games

| Game | Players | Goal |
| --- | --- | --- |
| Tower | against each other | Hold the finish for three seconds. After two minutes the finish slowly comes down, and after five and a half the highest tower wins, so every race ends. With one player: as high as possible, until the third fall (on medium). |
| Big scale | together | Get 14 to 25 animals (on medium) onto a plank that a walrus balances. |
| Tiny planet | together | Pile animals around a planet that turns in its sleep, until they have touched all twelve stars. The number of animals is limited. |
| Upside down | together | Hang animals from a giant sloth down to the line. Each one grips whatever it touches, and a grip rips under too much weight. |

- Nobody is knocked out. Animals that fall shortly after each other cost the group one chance.
- Four animals have a habit: the octopus sticks, the hedgehog bounces, the hippo is heavy, the cat falls asleep and then hardly moves.
- Best stars and the highest solo tower stay in the browser (`higgledy.save.v1`), for each difficulty. Those of medium are where all scores were before there was a choice.

## Code

- [sim/](src/sim) holds the rules without any graphics, at 60 steps per second, on the physics library [Planck](https://github.com/piqnt/planck.js). The same seed and input give the same game.
  - [creatures.ts](src/sim/creatures.ts): the animals and their shapes. [sim.ts](src/sim/sim.ts): all sizes, timings and rules. An animal in the air is not part of the physics yet, so it can't knock anything over.
  - [bot.ts](src/sim/bot.ts): computer players for the small pictures on the title page and the tests. The tests let them play whole games, so run the tests after changing a shape or a number. `node --test --test-name-pattern="^veryHard:" games/higgledy/test/games.test.ts` plays only one difficulty.
- [render/](src/render) draws a linocut on a 2D canvas. No picture files are loaded. [animals.ts](src/render/animals.ts) holds the animals, [scenes.ts](src/render/scenes.ts) the four stages, [stage.ts](src/render/stage.ts) puts everything together.
- [audio/](src/audio/audio.ts) plays all music and voices from code.
- [ui/](src/ui) has the menus and the display. [game.ts](src/game.ts) connects the parts and lowers the resolution when pictures take too long.
- [phone.html](phone.html) with [phone.ts](src/phone.ts) is the controller page, [phones.ts](src/phones.ts) the game's side of it, and [pads.ts](src/pads.ts) the rules both share. Phones use the same rooms and the same [direct line](../../shared/link.ts) as the other games. The controller page must keep working without sound, web fonts and WebRTC.

`?test` in the address puts the game into `window.game`. With `game.auto = true`, computer players play the next game.
