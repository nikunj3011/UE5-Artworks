# Models from Magic Girl

144 models for later use, taken from the film [Magic Girl](https://github.com/drgoldenpants/Magic-Girl) by drgoldenpants (commit `e71db78`, 29 December 2026). The film builds them by code; `tools/import-magic-girl.mjs` turned them into standard `.glb` files. The feather level uses six of them (cottage, windmill, cypress, stone pine and both plane trees); the others are not loaded and not part of the finished page.

## May we use them?

**Not settled. Check before the game is published.** The film's repository has no licence file, which means all rights stay with its author. The owner of this project says that the author called it open source in a post on X. Put the link to that post here, or better, ask the author to add a licence to the repository:

- Link to the post: *missing*

Credit in any case: "Models from Magic Girl by drgoldenpants". The author is also named inside every file.

Left out on purpose: the girl and her black cat (they look like Kiki and Jiji from Studio Ghibli's film, and the cat came from someone else's model), the song, and all lettering. The film rebuilds two video clips by someone else; the sizes of the race car and the steam train were measured in them.

## What is here

| Folder | Models | |
| --- | --- | --- |
| `vehicles` | 13 | Race car, steam train, airliner, seven kinds of car, bus, scooter, bicycle |
| `ships` | 6 | Cruise ship, container ship, tanker, tugboat, sailing yacht, fishing boat |
| `farm` | 9 | Cottage, windmill, fence, washing line, hens, basket, straw bale, milk can |
| `city` | 41 | Lamps, shop front, café, market stalls, goods, benches, signs, glasshouse, fountain, carousel, ferris wheel |
| `nature` | 24 | Trees, hedge, climbing plants, flower beds, fallen trunks, stumps, boulders |
| `nature/meadow` | 46 | Tufts of grass and wild flowers |
| `animals` | 5 | Gull, gannet, puffin, two street cats |

The `preview-….png` pictures show them all, in the order of `models.json`, which lists size, triangles and parts of each.

## Good to know

- Metres, +y up, front towards +z. The colours are in the corners of the shapes (`COLOR_0`); some have a small picture as well.
- Nothing is animated. Things that should move are parts of their own: `Sails` of the windmill (turn them about z), `Wheel` and `Cabins` of the ferris wheel, `Fans` of the airliner, `WingLeft` and `WingRight` of the birds.
- The film draws many surfaces with its own shaders. Here they are simpler: fewer scratches, seams and stains, and the fountain has no water.
- Heavy ones, for one copy at a time: container ship (76,000 triangles), airliner (66,000), cruise ship, race car and steam train (over 40,000 each). Cow parsley has up to 36,000 for one tuft.

To use one, copy it to `meadow/public/models` and list it in `meadow/world/data/models.json`.
