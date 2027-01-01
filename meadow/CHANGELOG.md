# Changelog

## Unreleased

### Added

- A new level, The giant cat: press K or the button. You fall slowly from the sky toward a giant cat curled up in a painted sea, past clouds, great fish, bubbles and birds.
- A glowing blue and purple jellyfish in that level: press F to sit on top of it and fly up, down and around the whole map. Small fish hover round it.
- The wild jellyfish in that level are trampolines: come down on top of one and it flashes and throws you up, higher with every bounce in a row.
- Superhero flight in that level: press T and fly wherever you look, in a red cape, with Shift for a great burst of speed.
- A dash in that level: press C, or Dash on a touch screen, and glowing wings carry you along at great speed for 3 seconds.
- A Fast button on touch screens, which does what Shift does: tap it to go faster, tap it again to stop.
- The cat's eyes follow you, glance about and blink. It has eyebrows and whiskers.
- About 110 houses that fall slowly from the sky in that level, each one different: from tiny huts to castles, towns and giants 180 metres wide. You can land on their roofs. One that touches the sea or the cat turns into a cloud, and a new one sets out at the top.
- Grass, flowers, stones, trees and glowing butterflies on the cat's back, which rises and falls as it breathes. You can hear it purr.
- The cat level's numbers and words can be changed in `world/data/sky.json`.
- A menu on Escape, or the Menu button, that pauses the game and its sounds. It turns the sound off and on and holds everything the bar does. On phones and tablets the menu pauses the game as well.
- Controls for phones and tablets: a stick to walk and run, buttons to rise and sink, and in the feather level to jump, dash, fly, punch and slash. A drag looks around at the same time.
- A menu on touch screens that holds the scenes, time, weather, sound and the rest, so that they no longer cover the picture.
- A GitHub workflow that builds the meadow and puts it on GitHub Pages whenever a push to `main` changes it. Pages must be switched on once in the repository's settings.
- Smoke rises from the cottage's chimney and the windmill's sails turn in the feather level. Set both under `props` in `world/data/feathers.json`.
- A stone cottage, a windmill, two plane trees, three cypresses and a stone pine in the feather level. Move them or add more under `props` in `world/data/feathers.json`.
- A library of 144 `.glb` models for later use, from the film Magic Girl: cars, a train, ships, a farm, city props, trees, wild flowers and animals. Their licence is not settled; see `library/magic-girl/README.md`.
- The feathers and the tornado of the new level are switched off for now; `world/data/feathers.json` switches them on.
- A new level, Black feathers: press L or the button. Feathers from black to light gray fall in the mist, a wind brings thousands more, and they form a tornado.
- Your own hand in that level: walk up to the tornado and click, or press F, to punch it apart and reach through. A punch in the air blows away the feathers far ahead of you.
- A katana in the feather level, with a polished blade that mirrors the sky: pick it up from the path and slash the tornado from a distance. Five slashes, each in a random direction, cut it apart.
- Punches and slashes shake the view, the katana vibrates when you pick it up, and every hit on the tornado zooms in with a glowing, anime-style burst of rings and beams. Its removal plays in slow motion for 2.6 seconds.
- Groups of rose, violet, gold, rust, teal and straw-coloured grass in the feather level.
- Soft piano music in the feather level. Each note makes some of the feathers glow.
- A great black hole and a floating stone in the feather level that never seem to come closer, however near you go.
- Slimes in the feather level that hop toward you from all sides and use the pads and rails to follow you. Punches and slashes destroy them.
- Glowing orbs that enchant the blade for 12 seconds: three small black holes circle it, their gravity draws slimes in, and a slash blasts slimes away.
- Floating cubes in the feather level that throw you back from whichever side you come near.
- The top stone in the feather level takes your weight away: you float 4 metres above it for as long as you like.
- Flying in the feather level: hold E in the air to glide for up to 6 seconds and steer with the walking keys.
- Two long railings in the feather level: press Space anywhere beside or below one to leap onto it and ride, press Space to jump off and E to go faster.
- Dash in the feather level: press E, on the ground or up to twice in the air.
- Jumping in the feather level: press Space, climb the floating stones, and step on a glowing one to be thrown up to 16 metres high. R now starts the level again.
- The feather level's timing, wind, tornado, punch, katana and colours can be changed in `world/data/feathers.json`.
- A button, or I, opens a page inside the game that shows which effects the meadow has and what is still to do.
- Day, sunset, night and dawn, or time that passes by itself. Press T or use the list. Stars, a moon, fireflies and crickets come out at night.
- A pond in every new scene, with lilies, lotuses and reeds. It mirrors the sky and trees, shows rings in the rain and freezes over in snow.
- A deer and a rabbit that graze, wander and run away from you.
- Two people, Meera and Kabir, who stroll, wave, talk to you, shelter from the rain and sit by the fire at night.
- Logs to sit on round the campfire, and a campfire that lights up the dark.
- The animals and people are ordinary `.glb` files with skeletons and movements. Swap in your own in `world/data/characters.json`.
- Eight kinds of weather: clear, windy, fog, rain, thunderstorm, snow, tornado and sun shower with a rainbow. Press C or use the list; each new scene opens with one of its own.
- Puddles and snow that build up on the ground, trees and rocks, and go again when the weather turns.
- Sounds of rain and thunder. Birds fall silent in bad weather, and the wind grows louder.
- The weather is kept in the address and in the saved layout. Its settings are in `world/data/weather.json`.
- A campfire in every new scene, with flames, sparks and flickering light. Its settings are in `world/data/effects.json`.
- Your own `.glb` models can be added by listing them in `world/data/models.json`. They are sized, set on the ground and shaded to match.
- X, or the button, saves the layout of a scene as a file that Unity or Unreal can use.
- Random scenes: every visit opens a new layout of path, trees, rocks, flowers, hills and mountains. Press N or the button for another, and O for the original meadow.
- Each scene has a number in the address, so it can be kept and shared.
- Anime Meadow runs in the browser: the reveal, the whole landscape, walking and sound, without Clay Engine.
- A lighter picture on touch screens.
- The licence notices of Anime Meadow and three.js, included in the build.

### Changed

- On a phone held upright one sees more of the meadow from left to right.
- The meadow is now a project of its own, with its own packages. Run `npm install` once in its folder, then `npm run dev`.

### Fixed

- A second finger on the screen no longer makes the view jump.
