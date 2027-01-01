# Anime Meadow in the browser

[Anime Meadow](https://github.com/andrewtdiz/anime-meadow) by Andrew DiZenzo, running in a web page. The original needs Clay Engine, a native program. Here three.js draws it, with a small stand-in for the parts of Clay that the meadow uses.

It also makes new scenes. Each has its own path, clearing, hills, trees, rocks, flowers and mountains, made of the same parts as the original, in one of five moods: mixed wood, high summer, golden autumn, birch grove or pine hills.

## Run it

It needs [Node.js](https://nodejs.org). In this folder, once:

```
npm install
```

Then, each time:

```
npm run dev
```

Open the address it prints, usually http://localhost:5174. Ctrl+C stops it.

`npm run build` writes the finished page to `dist`, about 29 MB. It needs a web server, such as `npm run preview`; it does not open straight from disk. `npm run typecheck` checks the types; it still reports some known errors, which do not keep the game from building.

## Put it online

`.github/workflows/meadow.yml`, in the repository's main folder, builds the meadow and puts it on GitHub Pages at https://nikunj3011.github.io/UE5-Artworks/ whenever a push to `main` changes something in `meadow`. It can also be started by hand on GitHub under Actions > Deploy meadow > Run workflow. Once, before the first time: on GitHub, set Settings > Pages > Source to "GitHub Actions".

Both the page and the repository are public. The licence of the Magic Girl models is not settled yet; see `library/magic-girl/README.md`.

## Keys

| Key | |
| --- | --- |
| W A S D or arrows | Walk |
| Shift | Run |
| Drag | Look around |
| Wheel, or Q and E | Lower and higher |
| Space | Play the reveal again; in the feather level, jump |
| E | In the feather level: dash, on the ground or twice in the air. Held in the air: fly |
| R | In the feather level: start again |
| Click, or F | In the feather level: punch, pick up the katana, or slash with it |
| Esc | The menu, which pauses the game. Esc again, Continue or a click beside it carries on |
| M | Sound off and on, also in the menu |
| T | The next time of day |
| C | The next kind of weather |
| N | A new random scene |
| O | The original meadow |
| L | The black feathers, a level |
| K | The giant cat, a level |
| X | Save the layout of this scene as a file |
| I | The effects the meadow has, and the to-do list |

There are buttons for the last six and the menu as well, and lists for the time and the weather.

## On a phone or tablet

| | |
| --- | --- |
| Stick, lower left | Walk; push it to its edge to run |
| Drag anywhere else | Look around, also while walking |
| Fast | Tap to go faster, as with Shift, and tap again to stop. Opening the menu turns it off |
| Higher, Lower | Hold to rise or sink. Not in the feather level |
| Jump | In the feather level: jump, leap onto a rail or off it |
| Dash | In the feather level: dash. Held in the air: fly |
| Punch | In the feather level: punch. It turns into Take before the katana and Slash with it. A tap on the meadow does the same |
| Menu, upper left | Pauses the game and holds everything else: scenes, the level, time, weather, sound, the reveal or the level again |

A laptop with a touch screen shows them from the first touch on. They are in `world/touch.ts` and `index.html`, and the words that name them in the level under `wordsOnTouch` and `strikeButton` in `world/data/feathers.json`.

## Scenes

The page opens with a random scene and puts its number in the address, as in `?scene=404`. The same number always gives the same layout, so copy the address to keep or share a scene. `?scene=0` is the original: nothing stands in it that its author did not put there, and it opens by day under its own clear sky.

## The black feathers

A level of its own, at `?level=feathers`, by the button or L.

**For now the feathers and the tornado are switched off.** What follows about them is still in the code; set `"on": true` under `feathers` and under `tornado` in `world/data/feathers.json` to have them back.

Slimes come out of the ground at nine places around the meadow and hop toward the visitor, up to 18 at once and faster as time goes on. One that touches the visitor knocks them back; there is no way to lose. A punch or a slash destroys them. Glowing orbs enchant the blade for 12 seconds, and three small black holes circle it for that long, inside a faint gravity field. It draws every slime within 8 metres in and leads it round the visitor, where it cannot knock anybody back. A slash reaches wider meanwhile: it throws slimes away with great force, and those take others along. Pads, rails, cubes and stones do to slimes what they do to the visitor, and slimes use pads and rails to follow someone who is high up. `slimes` and `power` in the same file hold the numbers; with `swallows` on, the blade destroys the slimes it draws in.

With the tornado switched on: A few feathers, black and in shades of gray, fall in the mist. Then a wind comes up with thousands more, and they gather into a tornado. Walk to it against the wind and punch it: it bursts, the colours come back and the feathers sink down in the evening sun. A punch thrown elsewhere blows away the feathers in a wide cone ahead of the fist.

A katana stands in the path under a thin column of light, its blade mirroring the sky. Pick it up, and each slash sends a blade of air up to 24 metres ahead. Five of them remove the tornado: the first four each open a gash and leave it thinner, and the fifth cuts it in two. Every slash runs in a direction of its own. Whoever holds the katana cannot punch; starting again puts it back in the path.

The grass there grows in groups of colours: rose, violet, gold, rust, teal and pale straw among the green. They are muted while the storm lasts and come out in full once the tornado is gone. `grass` in `world/data/feathers.json` sets the colours, how wide the groups are and how much of the meadow they cover.

Soft piano music plays through the level, a dark song until the tornado is gone and a bright one after it. Every note runs outward from the visitor as a ripple: the feathers that listen to its pitch light up. The notes are written out under `piano` in `world/data/feathers.json`, with how brightly they glow (`shine`) and for how long. `hop` makes them hop as well; it is 0, which is off.

Space jumps. Floating stones beside the path lead up in steps, and the two with a glowing ring throw you up: 16 metres high from the one on the ground left of the path, 14 from the one at the end of the steps. Two stones high above the path look out over the tornado, and one can slash it from there. The upper one, with a tall violet column, takes one's weight away: one floats 4 metres above it, gently up and down, for as long as one likes, and drifts back to its middle. Walk out of the column to leave it, or press Space to be pushed out at the top. A great black hole at the end of the path and a stone floating on the right never seem to come closer: from 32 and 20 metres on they look just as large as from there, however near one goes. `illusions` lists them.

A stone cottage stands to the right of the path near the start, with two cypresses, and a windmill at the far end. Smoke rises from the cottage's chimney and drifts off with the wind, and the windmill's sails turn once in about 14 seconds; `smoke` and `turns` set how. Two plane trees grow beside the start, and a stone pine and another cypress far off. One can walk up to them but not through them, and slides off their roofs. `props` lists them with their spots, heights and how wide they are to walk against; any `.glb` file in `public/models` can be added.

Dark cubes with glowing red edges let nobody near: whoever comes close is thrown back the way they came, from the side, from above or from below. There are two at the ground and two in the air; `cubes` says where and how hard they push.

Hold E in the air to fly for up to 6 seconds: one sinks only very slowly, a little faster toward the end, and the walking keys steer. A bar shows how much is left. When it is used up one falls as usual, and landing or stepping on a rail fills it again. The numbers are under `fly`.

Two railings float through the level, 43 and 40 metres long. Press Space anywhere beside or below one, up to 15 metres down, and you leap onto it; it then carries you along by itself: the first begins left of the start and climbs over the pond to the high stones, the second runs from there down past the tornado. Space jumps off at any place and keeps the speed, and you are led back onto the rail unless you steer away, and E goes faster. The points they run through are listed under `rails`.

E dashes about 6 metres the way you are walking, or straight ahead. In the air it holds you up for that moment, and there are two before you have to land. Falling does no harm. The stones are listed under `jump` in `world/data/feathers.json`; give one a `bounce` in metres to make it throw, or a `float` to make one hang above it.

There are up to 65,536 feathers, moved by the graphics card, and 16,384 on touch screens. The view shakes with every punch and slash, and the katana vibrates when it is picked up. Whenever the tornado is hit, time slows for a moment, the camera zooms in, tilts and blurs, and the picture turns dark with a white burst of rings and beams. The blow that removes it plays in slow motion for 2.6 seconds, with that burst growing through it. Touch screens leave out the burst, the glow and the blur. If a computer is set to reduce motion, the camera keeps still and the burst is fainter. Whoever keeps running against the tornado can slide round its side and past it.

`world/data/feathers.json` holds everything: how long each part lasts, how many feathers there are, their size, their shades and how many there are of each, the wind, the tornado, the punch, the katana and how many slashes it takes, the slow motion, the shaking, the lens, the burst of light and its colours, the weather of the level and the words on the screen. `world/logic/types.ts` explains it.

## The giant cat

Another level, at `?level=sky`, by the button or K. One sees the visitor from behind here.

One falls slowly from high in the sky toward a giant cat that lies curled up in the sea and covers about 60% of the map. Its eyes follow the visitor, glance about and blink. Houses fall alongside, more slowly, and each is built anew from a number: no two visits have the same ones. There are about 110 at a time, from tiny huts to castles, towns and towers up to 180 metres wide; `buildings` in `world/data/sky.json` sets how many there are and how the sizes are shared out. One can land on their roofs and ride down. One that touches the sea or the cat turns into a cloud that drifts off, and at that moment a new one sets out at the top. Whoever comes down on top of a wild jellyfish is thrown up again, higher with each one in a row, and it lights up; `bounce` in the same file sets how high. Great fish, each with its own build and pattern, swim through the air.

| Key | |
| --- | --- |
| W A S D or arrows | Steer, walk or swim |
| Shift | Faster |
| F | Call the jellyfish and sit on it, or jump off |
| T | Fly like a superhero, or stop: W goes where you look, up and down too, and Shift goes much faster |
| C | Dash for 3 seconds on glowing wings, where you look or steer. It takes off from anywhere, and one flies on after it |
| Space or E | With the jellyfish: up. Space jumps when one stands or swims |
| Q | With the jellyfish: down |
| Drag, wheel | Look around; nearer and farther |
| R | Start again in the sky |

On touch screens the buttons Up, Fly, Jelly, Dash and Down do the same, and Fast stands for Shift. The cat's sides are too steep to climb out of the sea: call the jellyfish.

`?level=sky&seed=7` always opens with the same houses, fish and rocks. `world/data/sky.json` holds how fast one falls, flies and dashes, how many houses, fish, clouds, bubbles and butterflies there are, the size of the cat and the words on the screen. Touch screens get fewer of everything and no glow. Nobody throws a true shadow there: soft round ones lie under the houses and the visitor.

## Day and night

Day, sunset, night and dawn, or passing time, where a whole day takes six minutes. Pick one from the list or press T: time runs on to that hour, never back. At night there are stars, a moon and fireflies, and fires light up what is round them. The address keeps the choice, as in `?scene=404&time=night`.

## Who and what is there

Every scene but the original has a pond, a campfire with logs to sit on, a deer, a rabbit and two people, Meera and Kabir. The deer grazes in the grass and the rabbit hops along the edge of it; both run away from whoever comes close. The two people stroll about, wave and say something when one walks up to them, stand under a tree in the rain, and sit by the fire at night. The pond mirrors the sky and the trees, shows rings in the rain and freezes over in snow.

## Weather

Clear, windy, fog, rain, thunderstorm, snow, tornado and sun shower, which has a rainbow. Each scene opens with one of them, clear most often, once the reveal is over. Pick another from the list or press C: the sky changes over some seconds, puddles and snow take longer to come and go. The address keeps your choice, as in `?scene=404&weather=snow`.

If a computer is set to reduce motion, lightning only shows as a faint glow.

## Add things

What stands on top of the meadow is listed in two files. Reload the page after a change.

**Weather** is in `world/data/weather.json`. Each kind is a mix of the same parts: clouds, light, fog, wind, rain, snow, leaves, wet ground, lying snow, lightning, tornado and rainbow. Change the numbers, or copy a kind under a new name to get another; it appears in the list by itself. `chance` says how often new scenes open with it, 0 for never. Below the kinds are the settings of each part, such as the size of the raindrops or the height of the tornado. `world/logic/types.ts` explains them all.

**Time of day** is in `world/data/daytime.json`: the light, the sky and the place of the sun or moon at ten hours, mixed for those between, and the fireflies. `minutesForWholeDay` sets how fast time passes.

**Animals and people** are in `world/data/characters.json`: the file, the height, where each lives, how fast it goes, how close one may come, and what the people say in which weather. Take one out of the list to remove it. To use a model of your own, put its `.glb` file in `public/models`, give its name as `file`, and name the movements it has, such as `Walk` and `Idle`. `stride` is how many metres a second its walk covers when played at its own speed.

**The pond and the campfire** are in `world/data/effects.json`, with their sizes and colours. `"on": false` removes either.

**3D models**: put a `.glb` file in `public/models` and add it to `world/data/models.json`:

```json
{
  "models": [
    { "file": "mandap.glb", "height": 4, "place": { "where": "clearing" } },
    { "file": "deer.glb", "height": 1.4, "place": { "where": "grass", "count": 3 }, "play": "Idle" }
  ]
}
```

| Setting | |
| --- | --- |
| `file`, `height` | The file, and how high it stands in metres. Its own size and position do not matter |
| `place` | `"where"` is `"clearing"` or `"grass"` for a new spot in every scene, with `count` for more than one. Or `"at": [x, z]` for a fixed spot. `turn` sets which way it faces, in degrees |
| `facing` | Turns the file itself, when its front is not where it should be |
| `lift` | Metres to raise it, or below 0 to sink it |
| `solid` | How close people can walk to its middle. 0 lets them walk through |
| `play` | The name of its animation. Without it, the first one plays |
| `look` | `"own"` keeps its own materials. Otherwise it is shaded like the meadow |

`library/magic-girl` holds 144 more models that are ready to use: vehicles, ships, a farm, a city, plants and animals. Copy one to `public/models` and list it as above. Its [README](library/magic-girl/README.md) shows them all. **Whether they may be published is not settled**: read it there first.

A model that cannot be read is left out, and the browser's console says why. Models with more than 100,000 triangles get a warning there.

## Moving to Unity or Unreal

| Part | What happens to it |
| --- | --- |
| `public/models`, `public/assets`, `public/weather`, `public/feathers` | Import as they are |
| `world/data` | Read the same files |
| The layout saved with X | Says where everything stands, with the heights of the ground, and how to convert the directions for both engines |
| `world/logic` | Plain calculations, to be rewritten line by line. The build stops if a file here uses three.js or the page |
| `world/visuals`, `game`, `clay` | Belong to the browser. Rebuild these with the engine's own tools |

Keep to this when adding an effect: its numbers in `data`, what it does in `logic`, how it looks in `visuals`.

## Where things are

| | |
| --- | --- |
| `game` | The meadow's own code, from commit `2b8ebe1`, changed to take its layout from a plan and to show the hour and the weather |
| `game/src/field/scenery.ts` | Plans a scene from its number: where everything stands, and the moods |
| `game/src/field/ground.ts` | Paints the ground of a new scene and finds the edges of its paths |
| `world` | Everything added on top: `data`, `logic` and `visuals`, put together in `index.ts`. `layout.ts` saves a scene |
| `public/models` | Your own 3D models |
| `library/magic-girl` | Models for later, made by `tools/import-magic-girl.mjs` from the film Magic Girl. The feather level uses copies of six; the rest is not loaded and not in the build |
| `public/assets` | Its textures, sounds and rocks, unchanged |
| `public/effects` | The page behind the button "Effects and to-do": one HTML file with its lists at the end, and its pictures |
| `public/weather` | The sounds of rain, thunder and crickets, made by `tools/make-weather-sounds.mjs` |
| `public/feathers` | The sounds of the punch, the hit, the katana, the rails and the tornado, made by `tools/make-feather-sounds.mjs`, and of the piano, by `tools/make-piano-sounds.mjs` |
| `tools/make-katana.mjs`, `tools/make-platform.mjs`, `tools/make-slime.mjs` | Model the katana, the floating stone and the slime and write their `.glb` files |
| `world/sky.ts` | Runs the level of the giant cat. Its plain calculations are in `world/logic/sky`, where `cat.ts` gives the cat its shape and `buildings.ts` plans the houses, and what it draws is in `world/visuals/sky` |
| `world/feathers.ts` | Runs the feather level. The feathers are drawn and moved in `world/visuals/feathers.ts` |
| `tools/make-characters.mjs` | Models the deer, the rabbit, the two people and the visitor's hand, with skeletons and movements, and writes their `.glb` files |
| `game/src/field/patches.ts` | The groups of coloured grass in the feather level |
| `game/src/field/pond.ts` | Finds the place for the pond and shapes the ground for it |
| `clay/index.ts` | The stand-in for Clay: files, input, sound, shaders, shadows and the frame loop |
| `clay/modeling.ts` | The few shapes the gray arena is made of |
| `world/touch.ts` | The stick and the buttons on touch screens |
| `world/menu.ts` | The menu on every screen, the pause and the sound switch |
| `start.ts` | Loads everything, builds the arena and starts |
| `package.json` | The packages and commands. The versions are fixed, because `clay` and `vite.config.ts` change parts of three.js's shaders and the meadow's |
| `vite.config.ts` | Points `clay` at the stand-in, adjusts two shaders for browsers without reversed depth, and keeps `world/logic` portable |

## Differences from the original

- In new scenes the gray arena, the sun and the painted clouds stay the same; the clouds are only turned a little.
- The small size labels on the arena's blocks are missing.
- Shadows reach about 65 metres ahead of the visitor. Clay also draws them farther off.
- Browsers keep the sound off until the first key or tap.
- Touch screens get the author's lighter version, without bloom, and a stick and buttons to walk with. In a tall, narrow window the view opens up, so that one sees at least 42 degrees from left to right.
- On an RTX 3070 laptop it takes about 6 milliseconds to draw a picture at 1280 × 720 and about 9 at 1920 × 1080, which leaves room at 60 frames a second. In a window behind others the browser may draw far fewer. For slower computers, set `settings.rich` to `false` in `start.ts`.

## Licence

Anime Meadow and three.js are both under the MIT licence, which allows using and changing them as long as their notices stay. `public/LICENSES.txt` holds both and is copied into the build: keep it there. The models in `library/magic-girl` are not under this licence; see the README there. The stand-in was written from Clay's public documentation and contains no code from Clay Engine.
