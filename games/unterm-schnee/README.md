# Lanternfall

A quiet adventure for 1 to 8 people in one room. The world is on the TV or a laptop, every phone is a lantern and steers one traveller. Between the places the TV shows the code for whoever wants to join. During a place there is no voice, no text and no explanation: the group finds out together. **Spoilers below.**

## Keys on the TV

- Space pauses and goes on: world, sound and phones wait. A break between two places already waits.
- Esc exits to the start page; there it leads to all games. The browser's back button returns to the place the group was in.
- In Firefox and Safari the first Esc only leaves full screen.

The source folder still has the working title `unterm-schnee` (`folder` in games.json); the former address leads to the new one (`was`).

## State

All seven places are playable, with a break before each. The full journey takes about 30 minutes: snowfield, fur forest, the ear, the dreams, Santa the planet, the broken game, the awakening. It starts almost ordinary and ends completely mad.

## Breaks between the places

- After every place the next one appears with the code, like at the start, and waits without a time limit. One tap on “Go on” on any phone, or N on the TV, starts its story. The button comes only when the new place is fully visible.
- Whoever has left disappears at the break and makes room. They can join again at any time, during a place too, and get their old color back if it is free.
- A break is the phase `lobby`. `betrete` in [welt.ts](src/welt/welt.ts) sets it for every place. The group falls into places 5 and 6 (`static faellt = true`): these set it themselves when everybody has landed, so the fall and the melting play in full before.

## Puzzles: everybody holds one piece

In places 1, 3 and 4 the TV shows a riddle and every phone shows one piece of it that nobody else sees. The group gets on by talking. In place 5 the phones are ticklish skin, in place 6 they are levers. The rules of the riddles and of the tickling are pure functions with tests in [raetsel.ts](src/raetsel.ts); [stueckwerk.ts](src/welt/stueckwerk.ts) draws the riddles on the TV, [stueck.ts](src/stueck.ts) on the phone, with nothing but a 2D canvas.

- A place answers `stueck(p)` with what the phone of a traveller shows right now, and gets taps, rubbing and pulls in `vom(p, m)`. tv.ts asks every 120 ms and sends only changes.
- Nobody loses and nothing gets stuck. One person alone holds all pieces, one after the other or side by side. Pieces of a sleeping phone move on, a latecomer takes one from somebody who has several, whoever does nothing is no longer waited for, and at last each puzzle solves itself.
- There is no text. Help comes as light: the next stone glimmers, the next bell glows, the sound beats time.

## Guests and lost presents

Creatures are background. Most of the time none is in the picture; each place has one small moment for them, and they get stranger from place to place. They never block the way, give a hint or make the group wait.

[wesen.ts](src/welt/wesen.ts) puts Christmas things and the ordinary guests into places 1, 2 and 4. A place only hands over a plan: what lies where, where a snowman may stand, where the family hides.

- One snowman stands in the snowfield now and then, far off the way. It comes and goes only where the camera does not look, and after 11 seconds in the picture it sinks into the snow. The second time it wears the scarf of a traveller, whose own is gone until the next place.
- One gingerbread family lives in the forest. It runs away screaming when somebody comes within 7.5 m, and the first one loses a leg, which bounces onto the way in front of the group. Whoever walks over it carries it along, and near the clearing its owner comes to fetch it. Elsewhere in the forest a single one runs off between the hairs now and then.
- In the dreams the things float, and two gingerbread people cross the water in a slipper. After one look at it, it is gone.

[fremde.ts](src/welt/fremde.ts) holds what became of them later:

- Place 3: snowmen as snails with peppermint shells on the wall of the ear. They pull their heads in when a sound passes or somebody comes near.
- Place 4: snowmen on legs of 25 metres wade along the horizon once, after the first whale wakes. Their mirror image does something else than they do.
- Place 5: a gingerbread centipede crawls out of one nostril into the other, once. A headless snowman rises beside the hat, once, with its heads circling it as moons.

- Nobody can walk through the larger things, and nothing lies on the way.

## Place 1, the snowfield

- Five stars fall one after the other: near the start, in the fir grove, in the stone circle, on the lake, in the tall grass. Whoever touches a star carries it, on the TV and on the phone.
- The stone circle's star falls only when all seven stones are awake. Each stone carries a sign that shows when a lantern is near. Each phone shows one sign and dots for its turn. A stone wakes when the owner of its sign stands there and it is its turn, otherwise it only flares. If it is the turn of somebody who has not walked for 20 seconds, their signs move to the others. After 30 seconds the next stone glimmers from afar, after 60 seconds anybody can wake it, after 100 seconds it wakes by itself. The star in the grass hops away twice.
- When at least 60 % of the group is near the great tree, the stars fly into it and it lights up.
- Drifting sparks point the way when nothing happens for a while. Glass baubles light up near a lantern and take on some of its color.
- The land rises and falls with a breath of nine seconds. This is the first hint of the secret.

## Place 2, the fur forest

- A forest without branches: every stem is a hair, up to 45 metres tall. They bend aside for the group and for the camera, lead the light of a lantern upwards and lose their snow when somebody touches them.
- Moths of light sleep on a thick stem in thousands. The first lantern wakes them; from then on they fly ahead as a river of light to wherever the group should go.
- An old bell hangs frozen between three stems. Lanterns thaw it, the more the faster. It tolls once, and a ring of light runs through the forest.
- Three crystal flowers dissolve into drifting seeds when a lantern touches them. Glass baubles and a paper star along the way light up by themselves.
- When everybody stands in the clearing (after 45 seconds, half is enough), the forest holds its breath for ten seconds. Then a shiver runs to the horizon: all hairs rise, the snow flies up, the stars appear.
- The way ends in a dark opening. Behind it the walls turn into folds of mother-of-pearl, lit from the ear that comes next.
- Frost crystals on the stems light up as lanterns pass. Nobody can get lost: the middle of the forest is free to cross, and `abS` and `bisS` in fellland.ts keep the group's place on the way within the current part of the story.

## Place 3, the ear

- A passage grown like a shell, 330 metres of mother-of-pearl. Every sound from outside (wind, bells, an owl) runs through it as a wave of light; fibres and walls answer.
- A sleeping sound is a knot of light. Touching the wind wakes it, and it flies ahead of the group. Five small bells hide in the meadow of fibres; together they become the second sound.
- Then every phone is a bell. When all ring at the same moment, the iris opens a little; the third time it opens fully. Hurried taps are muffled. After 12 seconds the sound beats time, after 20 and 40 seconds less precision is enough. Whoever has not tapped for 15 seconds is not waited for.
- Three sculptures of ivory hang over an abyss. Each one tips when everybody has walked past its middle (after 26 seconds, 60 % of the group is enough), and then its far end touches the next one. The owl waits on the other side.
- The spiral hall: a path winds up around a moon in which whales swim. When 60 % of the group stands at the moon, waves climb the shell, at second 22 all of it shines, and everybody sinks through the skin of the moon into the dreams.
- Christmas grows here too: old golden bells, glass baubles with frost, garlands of sleigh bells, lights in cups of ice that the passing sound lights up (`bauFest` in [ohr.ts](src/welt/ohr.ts)). A sleigh passes far away now and then.
- On a slow computer `sparen` takes away hairs, threads, crystals and layers of mist, and renews the reflections less often.
- The place is one line: `S` in [ohrweg.ts](src/welt/ohrweg.ts) holds the stations, `s` is the distance on that line and `d` the distance to its side. Walls, floor, light, camera and the limits for walking all use it.

## Place 4, the dreams

- An endless mirror of water. A town hangs upside down from the clouds, three sleeping whales carry dark lanterns, bells ring when somebody stands below.
- A carol wakes the first two whales: the two halves of the first line of “Silent Night”. Bells hang in a bow around the whale, with rings of light on the water below. Whoever stands in a ring is that bell and rings it with a tap. Lights in the sky show the melody, high notes high, in the colors of the bells. Wrong notes do no harm. Bells that nobody can reach are also on the phones of those who stand. After 6 seconds the next bell glows, after 14 seconds it rings by itself.
- A whale that is awake swims up to the town and lights a third of the windows.
- The third whale flees off the edge of the TV and swims across the phones, one after the other. Whoever touches it there brings it back. After three rounds it comes back by itself.
- When the town is lit, light appears under the water. When at least 60 % of the group stands there, the great whale rises below them, the world rolls over, and everybody glides above the town.

## Place 5, Santa the planet

- The group falls out of the dreams onto a sleeping Santa as big as a planet: only his head, floating in space on his back. He snores every nine seconds; the ground, the beard and everything light move with it.
- His beard is a jungle. Tiny wild Santas live in it like monkeys ([bande.ts](src/welt/bande.ts)): nine at most, they hang on the hairs far from the group, stare, rarely throw a biscuit, flee when somebody comes close, and sit down in a circle when there is something to see.
- He has three ticklish spots: chin, cheek, below the nose. A spot blushes. When most of the group stands there, itches hop from phone to phone; whoever has one rubs it with a finger. An itch that nobody rubs moves on after 6 seconds, somebody who lets two pass is not asked again while others are there, and after 35 seconds it tickles by itself (`Kitzel` in raetsel.ts).
- The chin makes him giggle: beardquake. The cheek swells and throws everybody in front of the nose. The nose: he breathes in, silence, a sneeze, he opens his eyes, squints at the group and laughs until everybody floats in space. He has a ring of presents, like Saturn.
- [santa.ts](src/welt/santa.ts) tells the story, [santaland.ts](src/welt/santaland.ts) holds the way and where things grow (pure functions) and reads the height of the ground from the model (`Relief`, once at rest and once smiling). `f` in santa.ts is the clock of the music `ms-lachen`.

## Place 6, the game breaks

- The picture melts and runs down the TV. Behind it stands a dusty stage, and a bored elf turns the world with a crank: a painted canvas, whales on ropes, a tin moon, snow from a sieve.
- He notices the players (sooner when somebody comes close), panics and pulls his levers. Now every phone is a lever too. Each pull breaks the next thing in `PANNEN` ([bruch.ts](src/welt/bruch.ts)): snow becomes popcorn, the moon a pot of fondue, the whales slippers, and so on. Pulls in between throw something from above. If nobody pulls, the elf does it alone.
- When everything is broken the big red lever glows. Whoever pulls it (or the elf, after 9 seconds) stops the world: silence, the elf shrugs, the TV switches off like an old tube.
- A place with `static schmilzt = true` is entered by melting: `Welt` keeps the last picture of the place before and lets it run down in the last screen pass. The place before does not go dark, it only calls `on('ende')`. `welt.bunt` turns the colors, `welt.aus` switches the picture off.
- [elf.ts](src/welt/elf.ts) moves the jointed elf: `pose` for the joints, `greif` lays a hand on a point of the world.

## Place 7, the awakening

- After the silence the travellers stand in the night of the first place. The frozen lake waits in the hill ahead.
- When at least 60 % of the group stands at the lake (after a while, one person is enough), everything goes quiet. The lake was a closed eyelid. The eye opens, mirrors the forest, the northern lights and every lantern, and its gaze goes from one traveller to the next. The pupil narrows when somebody comes close.
- The head rises above the clouds. Every traveller finds an antler branch in their own color and walks out to light a star at its tip. Any free branch works; it takes on the color of whoever comes. After 45 seconds, half of the group is enough; after 90 seconds, the stars light by themselves.
- Stars fill the antlers, the northern lights flow from them, and the giant walks through the dawn, seen as a whole for the first time. It carries the stars of the travellers.
- The last picture stays as long as somebody watches: the giant breathes and looks over from time to time. Each phone shows its own star. There is no text; Esc leads back to the start page.
- The place is one scene with three parts that take turns behind snow and clouds: [auge.ts](src/welt/auge.ts), [krone.ts](src/welt/krone.ts), [weite.ts](src/welt/weite.ts). [erwachen.ts](src/welt/erwachen.ts) tells the story. One unit in `weite.ts` is about 12 metres. The number of lights never changes, so no shader compiles during the story. [stege.ts](src/welt/stege.ts) holds the walkable branches as pure functions with tests.
- When the automatic quality goes down, `fein()` also takes away hairs around the eye and on the head, and layers of the giant's coat. They do not come back while the place runs.
- `augeT` and `finT` in erwachen.ts are the clocks of the music `m6-auge` and `m6-finale`. Move both together.

## Walking together

- Every traveller has a ring of light in their own color under their feet ([ring.ts](src/welt/ring.ts)). It swells once when a thumb moves after a rest, so everybody finds themselves again. After more than four seconds of rest a beam in the same color also rises above the head for two seconds, in front of everything that could hide it.
- While the group waits for players, a touch on the phone (`hier`) answers on the TV: that traveller raises the lantern, with ring and beam. The same happens when somebody joins.
- The eight colors are `FARBEN` in [regeln.ts](src/regeln.ts); a test keeps them apart. Scarf and coat glow a little in that color, because the warm lanterns would otherwise turn yellow into olive and blue into mint.
- While people steer, the camera turns with at most `DREHT` (12 degrees per second) and starts and stops softly. Places set `gier`; `Welt` slows it down. A place that turns the camera along its own way sets `schwenkt` (the ear).
- The stick follows the direction the picture shows, also while the camera is still turning.
- Whoever has not touched the stick for 12 seconds does not hold the group back: the camera stays with those who walk, and the others stroll after them. A place says with `harrt(p)` who stands still for a reason: at a stone, below a bell, on the crown.
- Travellers keep `ABSTAND` between them, so they cover each other less.

## Building a place

- One file in `src/welt/` with a class that implements `Ort` from [welt.ts](src/welt/welt.ts); [santa.ts](src/welt/santa.ts) is the best example. It owns its scene, story and camera (`stelle`), and lists the pictures and models it needs. `start()` sets every shared uniform it depends on, because the place before may have changed it.
- `G.uOrt` tells the shaders where the group is (0 snowfield, 2 forest, 3 ear, 4 dreams, 5 Santa, 6 awakening, 7 broken game). `himmelWeich`, `himmel` and `nebel` in [glsl.ts](src/welt/glsl.ts) have one branch per place for its light and mist.
- `REISE` in [tv.ts](src/tv.ts) holds the order and which sounds belong to a place; `klangbild` mixes its loops. When a place is over it sets `schwarz`, then calls `on('ende')`. Many small figures in still poses are drawn with `Schar` and `bunt` from [schar.ts](src/welt/schar.ts).
- Every place needs: `weiter()` for the N key, `zielOrt()` for the simulated phones, scenes in tools/bilder.json, a way forward for one person alone, and one when a phone falls asleep. Simulated phones also need `stationen` when everybody has to be somewhere else.

## Loading and drawing

The next place is built while the group still plays. Nothing there may take long in one go, or the picture stands still.

- The constructor of a place stays small. The work is in the generator `*baue(m)`, with a `yield` after every step of a few milliseconds. `Welt.bereite` gives it 5 ms per picture (`Haeppchen` in [vorlauf.ts](src/welt/vorlauf.ts)) and hurries only while the TV is black.
- `waerme` then compiles every shader, uploads every picture and draws every thing once, very small, so that nothing is left for the arrival. Extra scenes a place draws (a height map, a sky) go into `nebenher`. Things that appear later must already be in the scene, hidden with `visible = false`.
- `static nr` is the number of the place in the shaders. `static regt` says how many metres its shaders move things. `entsorge()` frees what `Welt` cannot find by itself.
- [auslese.ts](src/welt/auslese.ts) draws only what a camera sees, and far things in simpler versions. It takes over all still `InstancedMesh`es of a finished place by itself. **What the place moves by hand needs `userData.lebt = true`**; `Schar` is recognized. Camera layers 1 and 2 belong to `Stelzen`, 3 to things that only throw a shadow.
- The simpler versions are in the models. After changing a `.glb`, run `tools/stufen.mjs` with its name.
- The world is drawn at most 1280 wide, with smooth edges, and scaled up to the screen. `Guete` in [bild.ts](src/welt/bild.ts) changes that width between 0.5 and 1.5 times.
- The sky is drawn last (`ZULETZT`), only where nothing covers it. Mist and reflections read it from a small picture (`himmelsbild`). The mirrors of the ear renew one side per picture.

Check a change with `MESSEN` below.

## Code

- [tv.ts](src/tv.ts) runs the game on the TV. [handy.ts](src/handy.ts) is the phone. It needs neither 3D nor sound nor WebAssembly, because locked-down iPhones block them. [netz.ts](src/netz.ts) connects both through `/api/schnee/*`.
- Place 2: [fellwald.ts](src/welt/fellwald.ts) is story and camera, [fellland.ts](src/welt/fellland.ts) the way, the ground and where every hair grows (pure functions with tests), [haare.ts](src/welt/haare.ts) draws about 12,000 hairs as ribbons in three levels of detail, [felldinge.ts](src/welt/felldinge.ts) ground, down, mist, moths, flowers and the opening. `halmPunkt` and the shader function `punkt` must stay the same curve.
- [regeln.ts](src/regeln.ts): landscape, places, walking. Pure functions with tests.
- [welt.ts](src/welt/welt.ts): what all places share: people, lanterns, camera, picture. Each place is a class with its own scene and story: [schneefeld.ts](src/welt/schneefeld.ts), [traum.ts](src/welt/traum.ts). `REISE` in tv.ts lists them in order. [glsl.ts](src/welt/glsl.ts): light, breath and mist shared by all materials. [himmel.ts](src/welt/himmel.ts), [boden.ts](src/welt/boden.ts), [wald.ts](src/welt/wald.ts), [wanderer.ts](src/welt/wanderer.ts), [effekte.ts](src/welt/effekte.ts), [funken.ts](src/welt/funken.ts): what is seen. [ton.ts](src/ton.ts): music in layers and sounds.
- The resolution drops by itself when the computer is too slow and rises again when it has time. Places 2 and 7 then also draw fewer hairs and blades; place 2 also less mist and fewer moths. `?leicht` is a lean mode for tests.
- Pictures, models and sounds were made with AI for this game. [dateien.ts](src/dateien.ts) lists them.

## Keys on the TV

**N** jumps to the next thing and ends a break, **Q** shows the code for latecomers, **Shift+R** opens a new room.

`?ort=2` in the address starts in the fur forest, `?ort=3` at the ear, `?ort=4` at the dreams, `?ort=5` on Santa, `?ort=6` in the broken game, `?ort=7` at the awakening.

## Tools

```sh
node games/unterm-schnee/tools/bilder.mjs /tmp/pictures [filter] [width]     # still pictures of the scenes in tools/bilder.json
node games/unterm-schnee/tools/stufen.mjs [filter]                          # adds simpler versions for the distance to the models
node games/unterm-schnee/tools/shader.mjs                                 # flag unsafe GLSL powers
HDR=1 node games/unterm-schnee/tools/bilder.mjs /tmp/hdr . 240              # fail on NaN, infinity or negative scene pixels before bloom
MESSEN=5 node games/unterm-schnee/tools/bilder.mjs /tmp/perf 's6-nase|2-gehen' 480  # median warm frame, all passes, one scene at a time
node games/unterm-schnee/tools/roh.mjs /tmp/raw                              # takes over raw pictures, models and sounds
node games/unterm-schnee/tools/irren.mjs /tmp/stray 20                       # place 2 with 1, 3 and 8 people who wander off: 20 games by the real rules, 4 seconds each
node games/unterm-schnee/tools/spielen.mjs http://localhost:8787 /tmp/play 3 4  # plays everything with 3 simulated phones at 4x speed; ORT=4 starts at the dreams; it solves the puzzles, FAUL=3 leaves the first three phones untouched, KLEIN=1 is faster and takes no pictures
```

HDR and MESSEN seed the random numbers for comparisons. HDR counts affected RGB pixels in the resolved half-float scene, with mirrors capped at the test picture size. MESSEN uses the regular mirrors and reports draw calls, triangles, allocated textures and milliseconds. Compare the same camera and width on an equally busy machine. Software times do not predict the TV frame rate.
