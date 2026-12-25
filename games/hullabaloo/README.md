# Hullabaloo

One to four players live inside a sleeping head and fly it through its own dream, from falling asleep to morning. The dream has noticed them. One screen, and a phone for everyone.

Each player scans the code on the title page. One player can use the keyboard instead, also together with phones: W, A, S, D or arrows to run, steer and aim, Space to take or leave a station and to mend (hold), E for the station's action, 1 to 4 to send Zed.

## How a night works

Everyone runs through the corridors of the head and jumps onto a station. The phone then turns into its controls.

| Station | Phone | What it does |
| --- | --- | --- |
| Ears | stick, Flap | Fly and steer. Catch sheep, dodge doors. |
| Mouth | wheel, hold Shout | Wanders around the head and shouts letters. Noise is the only weapon. |
| Eyelid | wheel, Blink | Stops what flies in. A blink throws it back. |
| Nose | rub, Sneeze | Tickling fills it. One sneeze clears the picture. |

- Every hit costs sleep. The second hit on the same side breaks the closest station: it throws its player out and slows the head, until somebody holds Mend there.
- Nobody can lose. The night always ends in the morning, with one star for certain, two from 40 % sleep and three from 70 %.
- With one player, a snore on legs called Zed helps. Zed chooses a station, or goes where the phone sends it. Two players can switch Zed on on the title page.
- The phone and, in the first two parts, the big screen say what to do next.

The first dream has four parts to fly through, one of them without attackers, and a boss: The Upright, a grand piano with far too many knees. Best points and stars stay in the browser, for each difficulty. Those of medium are where all scores were before there was a choice.

## Difficulty

Very easy, easy, medium, hard or very hard: how many attackers come, how much they and the boss stand, and how much sleep a hit costs (`RULES` in [data.ts](src/sim/data.ts)). Even on very hard, nobody can lose.

Only the primary player sets it, on the title page or with the second button of the phone. That is whoever joined first and has the small crown. When that player leaves, the next one takes over. The mouse, and the keyboard while nobody plays with it, may always choose.

## Code

- [sim/](src/sim) holds the rules without any graphics, at 60 steps per second. The same seed and input give the same night.
  - [night.ts](src/sim/night.ts): the parts of the dream and who attacks when. More dreams can follow in the same form. [data.ts](src/sim/data.ts): sizes, rooms, attackers and all timings. [dream.ts](src/sim/dream.ts): everything that happens.
  - [guide.ts](src/sim/guide.ts): what each player should do next.
  - [brain.ts](src/sim/brain.ts): thinks for Zed. In the tests, whole crews of it play the night, so run the tests after changing an attacker or a timing. `node --test --test-name-pattern="^veryHard:" games/hullabaloo/test/night.test.ts` plays only one difficulty.
- [render/](src/render) draws a living paper collage on a 2D canvas. No picture files are loaded: [paper.ts](src/render/paper.ts) cuts shapes out of paper with engraved lines and a pale edge, [head.ts](src/render/head.ts) and [beasts.ts](src/render/beasts.ts) hold the figures, [sky.ts](src/render/sky.ts) the painted skies and what floats there, and [stage.ts](src/render/stage.ts) moves everything.
- [audio/](src/audio/audio.ts) plays all music and voices from code. In the fights, every manned station adds a part to the music.
- [ui/](src/ui) has the menus and the display. [game.ts](src/game.ts) connects the parts and lowers the resolution when pictures take too long.
- [phone.html](phone.html) with [phone.ts](src/phone.ts) is the controller page, [phones.ts](src/phones.ts) the game's side of it, and [pads.ts](src/pads.ts) the rules both share. Phones use the same rooms and the same [direct line](../../shared/link.ts) as Polterprix and Sproutbreak. The controller page must keep working without sound, web fonts and WebRTC.

`?test` in the address puts the game into `window.game`. With `game.auto = true`, computer players take the next night.
