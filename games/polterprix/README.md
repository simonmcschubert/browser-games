# Polterprix

Two-player split-screen racing with possessed, galloping furniture. Pick a ghost, pick a bathtub, and race through eight impossible rooms.

One hand per player is enough. Gamepads work too.

| | Player 1 | Player 2 |
| --- | --- | --- |
| Steer | A, D | ←, → |
| Hop, hold to drift | W or Space | ↑ or / (`-` on German keyboards) |
| Cast a spell | S or E | ↓ or . |

The furniture gallops on its own and has no brake. **Settings** has classic controls with a gas key for each player, all keys, and the picture quality.

## Code

- [sim/](src/sim) holds the rules without any graphics: tracks, racing, computer drivers. It runs at 60 steps per second.
- [render/](src/render) builds all models and rooms from code with three.js and prints them in ink. No picture files are loaded.
- [audio/](src/audio) plays music and effects from code. [ui/](src/ui) has the menus and the race display.
- [game.ts](src/game.ts) connects the parts and lowers the resolution when pictures take too long.

[play.mjs](test/play.mjs) plays the game with real key presses. Start `npm run dev`, then run `node games/polterprix/test/play.mjs`, or add part names such as `keys menus`.
