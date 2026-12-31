import { landHeight } from '../game/src/field/land';
import { DRIFTS } from '../game/src/field/flowers';
import { ROCKS, TREES } from '../game/src/field/plan';
import { LEVEL, POND, pondAt } from '../game/src/field/pond';
import { CLEARING, MESAS, PATH, SIDES, pathX, seed, title } from '../game/src/field/scenery';
import { hillTrees } from '../game/src/field/trees';
import characters from './data/characters.json';
import effects from './data/effects.json';
import models from './data/models.json';
import daytime from './data/daytime.json';
import weather from './data/weather.json';
import { hourNow } from './daytime';
import { placed } from './index';
import { weatherNow } from './weather';

const KINDS = ['broad', 'broad, two storeys', 'broad, leaning', 'upright', 'conifer', 'birch'];
const FLOWERS = ['meadow mix', 'daisies', 'buttercups', 'blue', 'orange spikes', 'cream'];
const round = (value: number) => Math.round(value * 1000) / 1000;
const degrees = (radians: number) => round((radians * 180) / Math.PI);
const on = (x: number, z: number) => ({ x: round(x), y: round(landHeight(x, z)), z: round(z) });

/** The edge of the water as 48 points, x and z. */
function shore(): [number, number][] {
  if (!POND) return [];
  const { x, z, r } = POND;
  return Array.from({ length: 48 }, (_, i) => {
    const way = [Math.cos((i / 48) * Math.PI * 2), Math.sin((i / 48) * Math.PI * 2)];
    const far = r / pondAt(x + way[0] * r, z + way[1] * r);
    return [round(x + way[0] * far), round(z + way[1] * far)];
  });
}

/** The whole scene as plain data that another engine can read. */
export function layout() {
  const step = 2.5;
  const across = 129;
  const from = (-step * (across - 1)) / 2;
  const heights: number[] = [];
  for (let row = 0; row < across; row++) for (let column = 0; column < across; column++) heights.push(round(landHeight(from + column * step, from + row * step)));

  return {
    scene: seed,
    name: title,
    units: {
      length: 'metres', angles: 'degrees, counter-clockwise from above', axes: 'right-handed, x right, y up, looking toward -z',
      unity: 'position (x, y, -z), rotation about y: -turn',
      unreal: 'centimetres: X = -z * 100, Y = x * 100, Z = y * 100, yaw: -turn',
    },
    ground: { from, step, across, order: 'rows from -z to +z, each from -x to +x', heights },
    path: Array.from({ length: 81 }, (_, i) => on(pathX(i * 2 - 80), i * 2 - 80)),
    pathWaves: PATH,
    clearing: CLEARING,
    sidePaths: SIDES,
    trees: TREES.map((tree) => ({ ...on(tree.x, tree.z), kind: KINDS[tree.kind], size: round(tree.size), turn: degrees(tree.turn), leaves: tree.leaves })),
    hillTrees: hillTrees.map((tree) => ({ ...on(tree.x, tree.z), kind: KINDS[tree.kind], size: round(tree.size), leaves: tree.leaves })),
    rocks: ROCKS.map((rock, i) => ({ ...on(rock.x, rock.z), shape: `Near${rock.shape ?? i}`, radius: round(rock.r), height: round(rock.h), turn: seed === 0 ? 0 : degrees(rock.turn) })),
    flowers: DRIFTS.map(([x, z, wide, deep, turn, count, mix]) => ({ ...on(x, z), wide: round(wide), deep: round(deep), turn: -degrees(turn), count, mix: FLOWERS[mix] })),
    mountains: MESAS.map(([way, distance, breadth, height]) => ({ way: round(way), distance: round(distance), breadth: round(breadth), height: round(height) })),
    pond: POND && { ...on(POND.x, POND.z), water: LEVEL, radius: round(POND.r), shore: shore() },
    placed,
    time: hourNow(),
    hours: daytime,
    weather: weatherNow(),
    weathers: weather,
    effects,
    models: models.models,
    characters: characters.characters,
  };
}

export function saveLayout(): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(layout(), null, 1)], { type: 'application/json' }));
  link.download = `meadow-scene-${seed}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
