import { scene } from 'clay';
import { landHeight } from '../game/src/field/land';
import { SOLIDS, TREES, trunkRadius } from '../game/src/field/plan';
import { sequence, worn } from '../game/src/field/scenery';
import { camera, walker } from '../game/src/view';
import data from './data/characters.json';
import { daylight } from './daytime';
import { findPlaces, type Ground } from './logic/placement';
import { Roamer, topicOf, type Circle, type Surroundings } from './logic/roaming';
import type { Character, Place } from './logic/types';
import { CharacterView, SpeechView, log } from './visuals/character';
import { loadModel } from './visuals/model';
import { climate } from './weather';

const chance = sequence(60);
const around: Surroundings = {
  solid: [], others: [], visitor: walker, bare: worn, wet: 0, dark: 0, seats: [], shelters: [], chance,
};

/** Logs round a fire, where nothing else stands. */
export function seatsAt(fire: Place, size: number, ground: Ground): Place[] {
  const seats: Place[] = [];
  const first = chance() * Math.PI * 2;
  for (let i = 0; i < 24 && seats.length < data.seats; i++) {
    const angle = first + i * 0.52;
    const x = fire.x + Math.sin(angle) * (0.95 * size + 0.75);
    const z = fire.z + Math.cos(angle) * (0.95 * size + 0.75);
    if (seats.some((other) => Math.hypot(other.x - x, other.z - z) < 1.35)) continue;
    if (ground.taken.some((c) => (c.x !== fire.x || c.z !== fire.z) && Math.hypot(c.x - x, c.z - z) < c.r + 0.6)) continue;
    // Looking back at the fire.
    const turn = angle + Math.PI;
    const place = { x, y: landHeight(x, z), z, turn: (turn * 180) / Math.PI };
    seats.push(place);
    around.seats.push({ x, z, turn });
    const seat = log();
    seat.position.set(x, place.y, z);
    seat.rotation.y = turn;
    scene.add(seat);
    logs.push(seat);
    SOLIDS.push({ x, z, r: 0.3 });
  }
  ground.taken.push(...seats.map(({ x, z }) => ({ x, z, r: 0.5 })));
  return seats;
}
const logs: { visible: boolean; scale: { setScalar(v: number): unknown } }[] = [];

interface Living {
  who: Character;
  roamer: Roamer;
  view: CharacterView;
  speech?: SpeechView;
  met: number;
  body: Circle;
  words: number;
}
const living: Living[] = [];

export async function addCharacters(ground: Ground): Promise<{ file: string; height: number; place: Place }[]> {
  const list = data.characters as unknown as Character[];
  around.solid = ground.taken.filter((c) => !around.seats.some((seat) => seat.x === c.x && seat.z === c.z));
  around.shelters = TREES.filter((tree) => tree.kind < 4).map((tree) => {
    const out = trunkRadius(tree) + 0.95;
    const middle = Math.hypot(tree.x, tree.z);
    return { x: tree.x - (tree.x / middle) * out, z: tree.z - (tree.z / middle) * out };
  });
  // One broken file must not keep the others away.
  const files = await Promise.all(list.map(({ file, height, home }) => loadModel({ file, height, place: home }, true).catch((error: unknown) => void console.error(`${file} could not be used.`, error))));
  const out: { file: string; height: number; place: Place }[] = [];
  list.forEach((who, i) => {
    const file = files[i];
    if (!file) return;
    const taken = [...ground.taken];
    for (const place of findPlaces(who.home, who.width, { ...ground, taken }, sequence(61 + i))) {
      const roamer = new Roamer(who, place, around);
      const view = new CharacterView(file);
      const missing = [...who.rests, who.walk, who.run, who.greets].flatMap((part) => (part && !view.has(part.clip) ? [part.clip] : []));
      if (missing.length) console.warn(`${who.file} has no movement called ${missing.join(' or ')}.`);
      const body = { x: place.x, z: place.z, r: who.width };
      scene.add(view.object);
      // Whoever walks here has to go round them.
      SOLIDS.push(body);
      around.others.push(roamer);
      living.push({ who, roamer, view, speech: who.says && new SpeechView(), met: 0, body, words: Math.floor(chance() * 9) });
      out.push({ file: who.file, height: who.height, place });
    }
  });
  return out;
}

export function updateCharacters(dt: number, there: boolean, grownAt: (x: number, z: number) => number): void {
  const now = climate();
  const hour = daylight();
  around.wet = Math.max(now.rain, now.snow * 0.6, now.tornado);
  around.dark = hour.stars;
  logs.forEach((seat, i) => {
    seat.visible = there;
    seat.scale.setScalar(Math.max(0.0001, grownAt(around.seats[i].x, around.seats[i].z)));
  });
  for (const one of living) {
    const { who, roamer, view, speech, body } = one;
    const grown = grownAt(roamer.x, roamer.z);
    view.object.visible = there;
    if (!there) {
      speech?.update(99, camera, (out) => view.above(out));
      continue;
    }
    if (grown > 0.9) roamer.update(dt);
    body.x = roamer.x;
    body.z = roamer.z;
    view.update(dt, grown, { x: roamer.x, y: landHeight(roamer.x, roamer.z), z: roamer.z, turn: roamer.turn }, roamer.clip, roamer.pace);
    if (!speech) continue;
    if (roamer.greetings !== one.met) {
      one.met = roamer.greetings;
      const lines = who.says?.[topicOf(roamer.mood, now, hour)] ?? who.says?.day ?? [];
      if (lines.length) speech.say(who.name, lines[one.words++ % lines.length]);
    }
    speech.update(dt, camera, (out) => view.above(out));
  }
}
