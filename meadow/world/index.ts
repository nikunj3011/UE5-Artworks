import { scene } from 'clay';
import { landHeight } from '../game/src/field/land';
import { ROCKS, SOLIDS, TREES, trunkRadius } from '../game/src/field/plan';
import { POND } from '../game/src/field/pond';
import { original, pathX, sequence, worn } from '../game/src/field/scenery';
import { drawn, wave } from '../game/src/field/wave';
import { START } from '../game/src/graybox/layout';
import effects from './data/effects.json';
import models from './data/models.json';
import { secondsSinceWave, sprung } from './logic/arrival';
import { findPlaces, type Ground } from './logic/placement';
import type { Campfire, Model, Place, PondSettings } from './logic/types';
import { CampfireView } from './visuals/campfire';
import { ModelView, loadModel } from './visuals/model';
import { addCharacters, seatsAt, updateCharacters } from './characters';
import { PondView } from './visuals/pond';
import { daylight } from './daytime';
import { climate, updateWeather } from './weather';

/** Everything added on top of the meadow. The files in `data` say what there is, `logic` decides and `visuals` draws. */
const ground: Ground = {
  bare: worn,
  height: landHeight,
  pathX,
  taken: [
    ...TREES.map((tree) => ({ x: tree.x, z: tree.z, r: trunkRadius(tree) + 0.5 })),
    ...ROCKS.map(({ x, z, r }) => ({ x, z, r })),
    { ...START, r: 1.5 },
    ...(POND ? [{ x: POND.x, z: POND.z, r: POND.r * 1.3 }] : []),
  ],
  eye: { x: 0.4, z: 19 },
};

interface Standing {
  place: Place;
  update(dt: number, seconds: number, grown: number): void;
  object: { visible: boolean };
}
const standing: Standing[] = [];
/** What stands where in this scene, for saving. */
export const placed: { kind: string; file?: string; height?: number; place: Place }[] = [];

function addCampfires(settings: Campfire): void {
  if (!settings.on) return;
  const chance = sequence(30);
  for (const place of findPlaces(settings.place, 1.0 * settings.size, ground, chance)) {
    const view = new CampfireView(settings, place, chance());
    scene.add(view.object);
    SOLIDS.push({ x: place.x, z: place.z, r: 0.75 * settings.size });
    placed.push({ kind: 'campfire', place });
    for (const seat of seatsAt(place, settings.size, ground)) placed.push({ kind: 'log', place: seat });
    standing.push({ place, object: view.object, update: (_, seconds, grown) => view.update(seconds, grown, climate().rain, daylight().fire) });
  }
}

function addPond(settings: PondSettings): void {
  if (!POND) return;
  const view = new PondView(POND, settings, sequence(32));
  scene.add(view.object);
  // One can stand at the water, not in it.
  SOLIDS.push({ x: POND.x, z: POND.z, r: POND.r * 0.92 });
  const place = { x: POND.x, y: 0, z: POND.z, turn: 0 };
  placed.push({ kind: 'pond', place });
  standing.push({ place, object: view.object, update: (_, _seconds, grown) => view.update(grown, climate().rain, climate().lying) });
}

async function addModels(list: Model[]): Promise<void> {
  // One broken file must not keep the rest of the meadow from opening.
  const loaded = await Promise.all(list.map((model) => loadModel(model).catch((error: unknown) => void console.error(`${model.file} could not be used. Is it in public/models, and a .glb file?`, error))));
  loaded.forEach((item, index) => {
    if (!item) return;
    const { model, radius } = item;
    for (const place of findPlaces(model.place, radius, ground, sequence(40 + index))) {
      const view = new ModelView(item, place);
      scene.add(view.object);
      const solid = model.solid ?? radius * 0.8;
      if (solid > 0) SOLIDS.push({ x: place.x, z: place.z, r: solid });
      placed.push({ kind: 'model', file: model.file, height: model.height, place });
      standing.push({ place, object: view.object, update: (dt, _, grown) => view.update(dt, grown) });
    }
  });
}

/** Scene 0 stays as its author made it. A level that brings its own things only wants the water. */
export async function furnish(everything = true): Promise<void> {
  if (original) return;
  addPond(effects.pond as PondSettings);
  if (!everything) return;
  await addModels(models.models as Model[]);
  addCampfires(effects.campfire as Campfire);
  for (const character of await addCharacters(ground)) placed.push({ kind: 'character', ...character });
}

let seconds = 0;
export function updateWorld(dt: number): void {
  seconds += dt;
  updateWeather(dt);
  const there = drawn();
  const grownAt = (x: number, z: number) => sprung(secondsSinceWave(wave.uWave.value, Math.hypot(x - START.x, z - START.z)));
  for (const { place, object, update } of standing) {
    object.visible = there;
    if (there) update(dt, seconds, grownAt(place.x, place.z));
  }
  updateCharacters(dt, there, grownAt);
}
