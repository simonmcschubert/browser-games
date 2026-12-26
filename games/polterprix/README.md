# Polterprix

Split-screen racing for one to four players with possessed, galloping furniture. Pick a ghost, pick a bathtub, and race through eight impossible rooms.

With several players, player 1 is lime green, player 2 blue, player 3 pink and player 4 orange. The frame around their view, their ghost, the ring under their furniture and the frame on their phone all have this colour, and no rival looks alike ([data.ts](src/sim/data.ts), `dress`).

Two views lie side by side or on top of each other (**Settings**). Three and four are two by two, and with three the free quarter shows the map.

One hand per player is enough. Two ways to steer, chosen on the title page:

- **Keyboard**: room for two players. Gamepads work too.
- **Smartphones**: each player scans the code on the screen with their phone. The whole screen steers: slide one finger left or right, and tap twice to cast. The phone also moves through the menus. If a phone locks or loses its connection, the race pauses until it is back.

Both can be mixed. Phones take the first players, gamepads the last ones, and the keyboard goes to whoever is left (`keySets` in [input.ts](src/input.ts)). A race with three or four players starts only when everyone has something to steer with; otherwise the game shows the code to scan. A phone that joins on the title page raises the number of players, and one too many is a spare: it can use the menus, but does not race.

| | Player 1 | Player 2 |
| --- | --- | --- |
| Steer | A, D | ←, → |
| Cast a spell | S or Space | ↓ or / (`-` on German keyboards) |

Steering hard through a bend starts a drift by itself, and straightening out gives a boost.

Driving through a surprise box gives one of five spells, ready to cast. A player holds one at a time and drives through further boxes without taking them. What is inside fits the place in the race: mostly Spilled Tea in front, more often Comet, Moth Squad and Overgrown further back ([data.ts](src/sim/data.ts), `luck`).

The furniture gallops on its own and has no brake. **Settings** has classic controls with a gas key and the steering help for each player, all keys, and the picture quality.

## Code

- [sim/](src/sim) holds the rules without any graphics: tracks, racing, computer drivers. It runs at 60 steps per second.
- [render/](src/render) builds all models and rooms from code with three.js and prints them in ink. No picture files are loaded.
  - Every model exists in three levels of detail ([geo.ts](src/render/geo.ts)). Before each view is drawn, [crowd.ts](src/render/crowd.ts) leaves out what it can't see and picks the level by size on screen. Copies of a model belong in a `Crowd`, single things go through `World.solid`.
  - A racer is one mesh and one draw. Its groups only hold the pose.
  - Materials without `near`, `alpha` or `cut` contain no `discard`, so hidden pixels cost nothing. Draw order (`renderOrder`): near things, road, far things, ground, sky.
  - The print pass draws the ink lines from depth and normals, and a last pass smooths them. Only the picture quality "high" uses multisampling, which costs much more.
- [audio/](src/audio) plays music and effects from code. [ui/](src/ui) has the menus, the race display and the messages for new achievements.
- [game.ts](src/game.ts) connects the parts and lowers the resolution when pictures take too long.

- [phone.html](phone.html) with [phone.ts](src/phone.ts) is the controller page for phones, [phones.ts](src/phones.ts) the game's side of it, and [pads.ts](src/pads.ts) the rules both share.

The phones reach the game through a room on the Worker (`/api/pads/*`). Where the phone allows it, the thumb movements take a direct line (WebRTC) to the computer, which answers faster in the same Wi-Fi and costs no Worker requests ([shared/link.ts](../../shared/link.ts), also used by Sproutbreak). The controller page must keep working without 3D, sound, web fonts and WebRTC, because some iPhones block them.

[play.mjs](test/play.mjs) plays the game with real key presses. Start `npm run dev`, then run `node games/polterprix/test/play.mjs`, or add part names such as `keys menus`.
