# Unterm Schnee

A quiet adventure for 1 to 8 people in one room. The world is on the TV or a laptop, every phone is a lantern and steers one traveller. There is no voice, no text and no explanation: the group finds out together. **Spoilers below.**

## State

Places 1 (snowfield) and 4 (the dreams) of 6 are playable, about five minutes each. After the snowfield the journey goes straight on to the dreams. The full journey is planned for about 30 minutes: snowfield, fur forest, the ear, the dreams, the heart, the awakening. If time runs short, the fur forest and the ear are left out first.

## Place 1, the snowfield

- Five stars fall one after the other: near the start, in the fir grove, in the stone circle, on the lake, in the tall grass. Whoever touches a star carries it, on the TV and on the phone.
- The stone circle's star falls only when lanterns have woken all seven stones. The star in the grass hops away twice.
- When at least 60 % of the group is near the great tree, the stars fly into it and it lights up.
- Drifting sparks point the way when nothing happens for a while. Glass baubles light up near a lantern and take on some of its color.
- The land rises and falls with a breath of nine seconds. This is the first hint of the secret.

## Place 4, the dreams

- An endless mirror of water. A town hangs upside down from the clouds, three sleeping whales carry dark lanterns, bells ring when somebody stands below.
- Touching a lantern wakes its whale. It swims up to the town and lights a third of the windows.
- The third whale flees off the edge of the TV and swims across the phones, one after the other. Whoever touches it there brings it back. After three rounds it comes back by itself.
- When the town is lit, light appears under the water. When at least 60 % of the group stands there, the great whale rises below them, the world rolls over, and everybody glides above the town.

## Code

- [tv.ts](src/tv.ts) runs the game on the TV. [handy.ts](src/handy.ts) is the phone. It needs neither 3D nor sound nor WebAssembly, because locked-down iPhones block them. [netz.ts](src/netz.ts) connects both through `/api/schnee/*`.
- [regeln.ts](src/regeln.ts): landscape, places, walking. Pure functions with tests.
- [welt.ts](src/welt/welt.ts): what all places share: people, lanterns, camera, picture. Each place is a class with its own scene and story: [schneefeld.ts](src/welt/schneefeld.ts), [traum.ts](src/welt/traum.ts). `REISE` in tv.ts lists them in order. [glsl.ts](src/welt/glsl.ts): light, breath and mist shared by all materials. [himmel.ts](src/welt/himmel.ts), [boden.ts](src/welt/boden.ts), [wald.ts](src/welt/wald.ts), [wanderer.ts](src/welt/wanderer.ts), [effekte.ts](src/welt/effekte.ts), [funken.ts](src/welt/funken.ts): what is seen. [ton.ts](src/ton.ts): music in layers and sounds.
- The resolution drops by itself when the computer is too slow. `?leicht` is a lean mode for tests.
- Pictures, models and sounds were made with AI for this game. [dateien.ts](src/dateien.ts) lists them.

## Keys on the TV

**N** jumps to the next thing, **Q** shows the code for latecomers, **Shift+R** opens a new room.

`?ort=4` in the address starts at the dreams.

## Tools

```sh
node games/unterm-schnee/tools/bilder.mjs /tmp/pictures [filter] [width]     # still pictures of the scenes in tools/bilder.json
node games/unterm-schnee/tools/spielen.mjs http://localhost:8787 /tmp/play 3 4  # plays everything with 3 simulated phones at 4x speed; ORT=4 starts at the dreams
```
