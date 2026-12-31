import { Audio, Mesh, Vector3 } from 'three';
import { assets, audio, input, renderer, scene } from 'clay';
import { landHeight } from '../game/src/field/land';
import { ROCKS, SOLIDS, TREES, trunkRadius } from '../game/src/field/plan';
import { LEVEL, pondAt } from '../game/src/field/pond';
import { GLOW, STAR, WARM, spark, spread } from '../game/src/fx/magic';
import { mute } from '../game/src/fx/atmosphere';
import { flare, impact } from '../game/src/fx/screen';
import { finish } from '../game/src/reveal';
import { settings } from '../game/src/settings';
import { heard, toggleSound } from '../game/src/sound';
import { camera, listener, lookFrom, steering, swept, walker } from '../game/src/view';
import data from './data/feathers.json';
import { jumpHour, turnHour } from './daytime';
import { Cubes } from './logic/cubes';
import { Dash } from './logic/dash';
import { Flight } from './logic/flight';
import { FeatherRun, Punch, feltAt, inReach } from './logic/feathers';
import { Burst, Shake } from './logic/impact';
import { Jumper } from './logic/jumping';
import { Piano } from './logic/piano';
import { sideOf } from './logic/props';
import { Rider } from './logic/rails';
import { AirBlade, Katana, cutsAt } from './logic/katana';
import { Orbs, Slimes } from './logic/slimes';
import type { FeatherLevel } from './logic/types';
import { CubesView } from './visuals/cubes';
import { FeathersView } from './visuals/feathers';
import { FieldView } from './visuals/holes';
import { HandView } from './visuals/hand';
import { AirBladeView, SLANT, StandingKatana } from './visuals/katana';
import { ModelView, loadModel } from './visuals/model';
import { IllusionsView } from './visuals/illusions';
import { MODEL_HEIGHT, PlatformsView } from './visuals/platforms';
import { RailsView } from './visuals/rails';
import { ShockView } from './visuals/shock';
import { SmokeView } from './visuals/smoke';
import { OrbsView, SlimesView } from './visuals/slimes';
import { enchantIn, enchanted, steel } from './visuals/steel';
import { TornadoView } from './visuals/tornado';
import { touch } from './touch';
import { jumpWeather, learnWeather, turnWeather } from './weather';

/** The level of the black feathers. `data/feathers.json` says how much of everything, `logic/feathers.ts` what happens when. */
const written = data as unknown as FeatherLevel;
// With the tornado switched off there is only the calm.
const level: FeatherLevel = written.tornado.on ? written : { ...written, stages: [written.quiet] };
const EYES = 1.62;
learnWeather(level.weather);

const arm = { file: 'hand.glb', height: level.punch.arm, place: {} };
const run = new FeatherRun(level);
const punch = new Punch(level.punch);
const tornado = new TornadoView(level.tornado);
const feathers = new FeathersView(level, settings.rich ? level.feathers.count : level.feathers.fewer, tornado.rings, (x, z) => (pondAt(x, z) < 1 ? LEVEL : landHeight(x, z)));
const shock = new ShockView();
const [armModel, stoneModel, slimeModel, swordModel] = await Promise.all([
  loadModel(arm, true),
  loadModel({ file: 'platform.glb', height: MODEL_HEIGHT, place: {} }),
  loadModel({ file: 'slime.glb', height: 1, place: {} }),
  loadModel({ file: 'katana.glb', height: level.katana.length, place: {} }, true),
]);
const polished = steel();
swordModel.object.traverse((part) => {
  if (part instanceof Mesh && part.name === 'Blade') part.material = polished;
});
const hand = new HandView(armModel, swordModel, level.power);
const katana = new Katana(level.katana);
const airBlade = new AirBlade(level.katana);
const [swordX, swordZ] = level.katana.at;
const standing = new StandingKatana(swordModel, { x: swordX, y: landHeight(swordX, swordZ), z: swordZ, turn: 0 }, level.katana);
const flight = new AirBladeView(level.katana);
const platforms = new PlatformsView(stoneModel, level.jump);
const jumper = new Jumper(level.jump);
const dash = new Dash(level.dash);
const flying = new Flight(level.fly);
const cubes = new Cubes(level.cubes);
const cubesView = new CubesView(level.cubes);
scene.add(cubesView.object);
const illusions = new IllusionsView(stoneModel, level.illusions);
scene.add(illusions.object);
/** Where the keys carry whoever flies, x and z in metres a second; how much they fly, 0 to 1; and how far they lean. */
const glide = new Vector3();
let soars = 0;
let banks = 0;
let flaps = 0;
/** How much they float above a platform, 0 to 1. */
let hangs = 0;
const rider = new Rider(level.rails);
const rails = new RailsView(rider.rails, level.rails);
scene.add(rails.object);
const scrape = new Audio(listener).setBuffer(assets.audio('feathers/rail.wav')).setLoop(true).setVolume(0);
scrape.play();
/** The speed one keeps after leaving a rail, x and z in metres a second. */
const carry = new Vector3();
/** Which way the rail ran in the last picture, as an angle, and how far the view leans in its bend. */
let railWay = 0;
let bend = 0;
/** Whether they are on their way up to a rail. */
let leaping = false;
/** Their sides, for the visitor to bump into. Below 0 a platform is above their head or under their feet. */
const sides = level.jump.platforms.map((platform) => ({ platform, x: platform.x, z: platform.z, r: -9 }));
SOLIDS.push(...sides);
scene.add(platforms.object);
/** The buildings and trees, and their sides. A file that several share is read once. One that is missing does not keep the level from opening. */
const files = new Map<string, ReturnType<typeof loadModel>>();
const props = (await Promise.all(level.props.map(async (prop) => {
  const file = files.get(prop.file) ?? loadModel(prop);
  files.set(prop.file, file);
  try {
    const [x, z] = prop.place.at ?? [0, 0];
    const y = landHeight(x, z);
    const loaded = await file;
    const { object } = new ModelView({ ...loaded, model: prop }, { x, y, z, turn: prop.place.turn ?? 0 });
    object.scale.setScalar(prop.height / loaded.model.height);
    scene.add(object);
    const { smoke, turns } = prop;
    const plume = smoke && new SmokeView(smoke, new Vector3(...smoke.at).applyAxisAngle(new Vector3(0, 1, 0), object.rotation.y).add(object.position));
    if (plume) scene.add(plume.object);
    const wheel = turns && object.getObjectByName(turns.part);
    if (turns && !wheel) console.warn(`${prop.file} has no part called ${turns.part}.`);
    return [{ prop, x, y, z, r: prop.solid ?? 0, plume, wheel }];
  } catch (error) {
    console.error(`${prop.file} could not be used. Is it in public/models?`, error);
    return [];
  }
}))).flat();
SOLIDS.push(...props);
/** How many slashes the tornado has taken. */
let slashes = 0;
scene.add(feathers.object, tornado.object, shock.object, standing.object, flight.object);
camera.add(hand.object);

const piano = new Piano(level.piano);
const STRINGS = ['low', 'mid', 'high'].map((name) => assets.audio(`feathers/piano-${name}.wav`));

const howl = new Audio(listener).setBuffer(assets.audio('feathers/howl.wav')).setLoop(true).setVolume(0);
howl.play();
/** Where feet stand: on the ground, or on the water of the pond. */
const floorAt = (x: number, z: number): number => (pondAt(x, z) < 1 ? LEVEL : landHeight(x, z));
const slimes = new Slimes(level, {
  ground: floorAt, rails: rider.rails, chance: Math.random,
  solid: [...TREES.map((tree) => ({ x: tree.x, z: tree.z, r: trunkRadius(tree) })), ...ROCKS.map(({ x, z, r }) => ({ x, z, r: r * 0.9 })), ...props.map(({ x, z, r }) => ({ x, z, r }))],
});
const slimesView = new SlimesView(slimeModel, level.slimes, floorAt);
const orbs = new Orbs(level.power);
const orbsView = new OrbsView(level.power);
const fieldView = new FieldView(level.power);
enchantIn(level.power.color);
scene.add(slimesView.object, orbsView.object, fieldView.object);
const score = document.getElementById('score');

/** Birds and butterflies have left this place. */
const shy = ['Butterflies', 'Butterfly glitter', 'Drift'].map((name) => scene.getObjectByName(name));
/** Whoever has asked their computer for less movement gets no shaking. */
const gentle = matchMedia('(prefers-reduced-motion: reduce)');
const wall = { x: level.tornado.at[0], z: level.tornado.at[1], r: level.tornado.solid };

const words = document.getElementById('words');
/** On touch screens the words name the buttons there, not the keys. */
const wordsOnTouch = { ...level.words, ...level.wordsOnTouch };
const strikeButton = document.getElementById('strike');
let said = '';
function say(text: string): void {
  if (!words || text === said) return;
  said = text;
  if (text) words.textContent = text;
  words.classList.toggle('shown', text !== '');
}

const look = new Vector3();
const fist = new Vector3();
const before = new Vector3();
let clock = 0;
const jolts = new Shake(level.shake.seconds);
const buzzing = new Shake(level.shake.buzzSeconds);
const burst = new Burst();
/** What each hit does to the lens; how close it has gone in on the tornado as it ends; and to which side it tilts. */
const struck = new Shake(level.lens.seconds);
let focus = 0;
let tilts = 1;
impact.uLight.value.set(level.burst.light);
impact.uDark.value.set(level.burst.dark);
impact.uScene.value = level.burst.scene;
let walking = 0;
let grown = 0;

function solid(there: boolean): void {
  const at = SOLIDS.indexOf(wall);
  if (there && at < 0) SOLIDS.push(wall);
  if (!there && at >= 0) SOLIDS.splice(at, 1);
}

export function restartLevel(): void {
  const { at, turn, tilt } = level.start;
  finish();
  lookFrom(at[0], EYES, at[1], (turn * Math.PI) / 180, (tilt * Math.PI) / 180);
  jumpHour(level.hour);
  jumpWeather(level.stages[0].weather);
  run.restart();
  piano.restart();
  slimes.restart();
  slimesView.clear();
  orbs.restart();
  // The view only moves with the next picture; until then they must not count as standing where they were.
  walker.set(at[0], 0, at[1]);
  jumper.stand(landHeight(...at));
  swept.feet = jumper.feet;
  dash.stop();
  if (rider.rides) rider.leave();
  flying.refill();
  glide.set(0, 0, 0);
  soars = banks = hangs = 0;
  swept.place = null;
  carry.set(0, 0, 0);
  guide.set(0, 0, 0);
  leaping = false;
  bend = 0;
  punch.stop();
  enchanted.value = 0;
  katana.drop();
  airBlade.stop();
  tornado.mend();
  slashes = 0;
  grown = jolts.now = buzzing.now = struck.now = focus = 0;
  burst.stop();
  before.set(at[0], 0, at[1]);
  swept.push.set(0, 0, 0);
  // The first feather falls right before the visitor's eyes.
  const way = (turn * Math.PI) / 180;
  feathers.clear(new Vector3(at[0] - Math.sin(way) * 2.6 - 0.25, landHeight(...at) + 2.75, at[1] - Math.cos(way) * 2.6));
  say('');
}

/* A click punches; a drag looks round. */
let wanted = false;
const press = { x: 0, y: 0, when: 0 };
renderer.domElement.addEventListener('pointerdown', (event) => Object.assign(press, { x: event.clientX, y: event.clientY, when: performance.now() }));
renderer.domElement.addEventListener('pointerup', (event) => {
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 7 && performance.now() - press.when < 350) wanted = true;
});

const seen = new Vector3();
/** What the picture does when a blow lands here: a burst of light, and a lens that goes in, tilts, blurs and glows. */
function impactAt(place: Vector3, kind: 'hit' | 'last'): void {
  seen.copy(place).project(camera);
  impact.uBlow.value.set(Math.max(0.25, Math.min(0.75, seen.x * 0.5 + 0.5)), Math.max(0.3, Math.min(0.7, seen.y * 0.5 + 0.5)));
  burst.start(level.burst[kind]);
  struck.add(1);
  // Now to one side, now to the other.
  tilts = -tilts;
}
function showImpact(dt: number): void {
  const { much, gone, count } = burst;
  impact.uBurst.value.set(much * (gentle.matches ? 0.45 : 1), gone, count % 97, innerWidth / Math.max(1, innerHeight));
  burst.update(dt);
}

function strike(): void {
  camera.getWorldDirection(look);
  fist.copy(camera.position).addScaledVector(look, 0.9);
  const { stage } = run;
  if ((stage.kind === 'whirl' || stage.kind === 'gather') && grown > 0.8 && inReach(camera.position, look, level)) {
    // Where the fist meets the side of the tornado.
    fist.copy(camera.position).addScaledVector(look, Math.max(1.4, Math.hypot(wall.x - camera.position.x, wall.z - camera.position.z) - 2.6));
    punch.land();
    run.burst();
    feathers.blast(fist, level.punch.blast);
    shock.strike(fist, landHeight(fist.x, fist.z), level.punch.blastArea * 1.3, true);
    audio.playOneShot(assets.audio('feathers/burst.wav'), level.sound.burst);
    jolts.add(level.shake.last);
    impactAt(fist, 'last');
    solid(false);
  } else {
    const met = level.slimes.on ? slimes.strike(camera.position.x, camera.position.y - 0.3, camera.position.z, look.x, look.y, look.z, 3.4, orbs.left > 0) : 0;
    if (met && orbs.left > 0) run.stagger();
    feathers.gust(fist, look, level.punch.gust);
    shock.strike(fist, landHeight(fist.x, fist.z), level.punch.gustLong, false);
    jolts.add(level.shake.punch);
  }
}

/** The blade of air sets off from the sword. */
function release(): void {
  camera.getWorldDirection(look);
  fist.copy(camera.position);
  fist.y -= 0.15;
  const { kind } = run.stage;
  airBlade.start((kind === 'whirl' || kind === 'gather') && grown > 0.8 ? cutsAt(camera.position, look, level) : -1);
  const magic = orbs.left > 0;
  flight.start(fist, camera.quaternion, katana.hold.angle, magic ? level.power.wider : 1, magic ? level.power.color : undefined);
  // Whatever stands close is hit by the blade itself.
  sliceFrom.copy(fist);
  sliceWay.copy(look);
  sliceSide.copy(SLANT).applyAxisAngle(AHEAD, katana.hold.angle).applyQuaternion(camera.quaternion);
  sliced = 0;
  if (level.slimes.on && slimes.strike(fist.x, fist.y, fist.z, look.x, look.y, look.z, 3.6, magic) > 0 && magic) run.stagger();
  feathers.gust(fist, look, level.punch.gust);
  flownAt = katana.hold.angle;
  jolts.add(level.shake.slash);
}

const slant = new Vector3();
const ran = new Vector3();
const AHEAD = new Vector3(0, 0, 1);
/** The angle of the slash that is on its way. */
let flownAt = 0;
/** Where the blade of air set off, its way, the line it cuts along, and how far it had come in the last picture. */
const sliceFrom = new Vector3();
const sliceWay = new Vector3();
const sliceSide = new Vector3();
let sliced = 0;
/** It has reached the tornado. The last slash parts it; those before wound it and leave it thinner. */
function cut(): void {
  slashes += 1;
  const last = slashes >= level.katana.slashes;
  // On the side that faces the visitor, at the height of the eyes.
  const far = Math.max(0.1, Math.hypot(camera.position.x - wall.x, camera.position.z - wall.z));
  const ground = landHeight(wall.x, wall.z);
  fist.set(wall.x + ((camera.position.x - wall.x) / far) * 2.4, Math.max(ground + 1.5, camera.position.y + 0.4), wall.z + ((camera.position.z - wall.z) / far) * 2.4);
  // The gash runs the way the slash ran. How far it climbs from the middle of the funnel to its side, in metres; an upright cut is steep, not endless.
  ran.copy(SLANT).applyAxisAngle(AHEAD, flownAt);
  const steepest = last ? 6 : 11;
  const climb = Math.max(-steepest, Math.min(steepest, (2.4 * ran.y) / (Math.abs(ran.x) < 0.05 ? 0.05 : ran.x)));
  slant.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize().multiplyScalar(climb);
  tornado.cut(last ? 7 : 3 + 1.8 * slashes, slant, last, Math.max(0.2, 1 - level.katana.thinner * slashes));
  feathers.blast(fist, last ? level.katana.blast : level.katana.nick);
  shock.strike(fist, ground, last ? level.punch.blastArea * 1.3 : 20, true);
  audio.playOneShot(assets.audio('feathers/burst.wav'), level.sound.burst * (last ? 1 : 0.4));
  jolts.add(last ? level.shake.last : level.shake.nick);
  impactAt(fist, last ? 'last' : 'hit');
  if (last) {
    run.burst();
    solid(false);
  } else run.stagger();
}

/** A dash goes the way one is walking, or straight ahead. */
function rush(): void {
  camera.getWorldDirection(look).setY(0).normalize();
  const { ahead, aside } = steering();
  const still = ahead === 0 && aside === 0;
  if (rider.rides) {
    // On a rail there is only one way to go: faster.
    if (dash.start(look.x, look.z, true)) {
      rider.boost();
      audio.playOneShot(assets.audio('feathers/punch.wav'), level.sound.punch * 0.7, 1.45);
    }
    return;
  }
  if (!dash.start(look.x * (still ? 1 : ahead) - look.z * aside, look.z * (still ? 1 : ahead) + look.x * aside, jumper.stands)) return;
  look.set(dash.x, 0, dash.z);
  fist.copy(camera.position);
  fist.y -= 0.4;
  feathers.gust(fist, look, level.dash.wake);
  if (burst.much <= 0) impact.uBlow.value.set(0.5, 0.5);
  audio.playOneShot(assets.audio('feathers/punch.wav'), level.sound.punch * 0.7, 1.45);
}

const ease = (now: number, goal: number, dt: number, fast: number): number => goal + (now - goal) * Math.exp(-fast * dt);
const bar = document.getElementById('air');
const filled = bar?.firstElementChild as HTMLElement | null;
/** Flying: the keys carry one along, the view leans that way, and the feathers behind are stirred up. */
function soar(dt: number): void {
  const { speed, turn, lean, wake, seconds } = level.fly;
  const { ahead, aside } = steering();
  camera.getWorldDirection(look).setY(0).normalize();
  const long = Math.max(1, Math.hypot(ahead, aside));
  const { flies } = flying;
  const goalX = flies ? ((look.x * ahead - look.z * aside) / long) * speed : 0;
  const goalZ = flies ? ((look.z * ahead + look.x * aside) / long) * speed : 0;
  // On the ground or on a rail nothing is left of it. Falling, it fades slowly.
  const fast = jumper.stands || jumper.floats ? 14 : flies ? turn : 0.8;
  glide.set(ease(glide.x, goalX, dt, fast), 0, ease(glide.z, goalZ, dt, fast));
  soars = ease(soars, flies ? 1 : 0, dt, 4);
  banks = ease(banks, flies && !gentle.matches ? -aside * lean : 0, dt, 3);
  flaps -= dt;
  if (flies && flaps <= 0) {
    flaps = 0.22;
    fist.copy(camera.position);
    fist.y -= 1.2;
    look.multiplyScalar(-1).setY(-0.25).normalize();
    feathers.gust(fist, look, wake);
  }
  bar?.classList.toggle('shown', flies || (!jumper.stands && !rider.rides && flying.left < seconds));
  if (filled) filled.style.transform = `scaleX(${flying.left / seconds})`;
}

/** How the air carries the visitor to the rail they are jumping onto, x and z in metres a second. */
const guide = new Vector3();
/** Space beside or below a rail leaps up to it, however high it is there. Near one in the air, one is led onto it, unless one steers away. */
function reachRail(): void {
  guide.set(0, 0, 0);
  const { reach, highest } = level.rails;
  const { x, z } = walker;
  const { feet } = jumper;
  if (input.keyboard.justPressed('Space')) {
    const above = rider.find(x, z, feet + 0.3, feet + highest, reach);
    if (above) {
      // A little higher than the rail, to come down on it.
      jumper.leap(above.y - feet + 0.5);
      leaping = true;
      audio.playOneShot(assets.audio('feathers/punch.wav'), level.sound.punch * 0.6, 1.2);
    }
  }
  if (jumper.stands) leaping = false;
  if (jumper.stands || flying.flies) return;
  const spot = leaping ? rider.find(x, z, feet - 1.5, feet + highest + 1, reach * 1.6) : rider.find(x, z, feet - 4, feet + 0.5, reach * 0.7);
  if (!spot) return;
  const toX = spot.x - x;
  const toZ = spot.z - z;
  const off = Math.hypot(toX, toZ);
  if (off < 0.02) return;
  if (!leaping) {
    camera.getWorldDirection(look).setY(0).normalize();
    const { ahead, aside } = steering();
    if (((look.x * ahead - look.z * aside) * toX + (look.z * ahead + look.x * aside) * toZ) / off < -0.5) return;
  }
  const fast = Math.min(9, off / 0.16);
  guide.set((toX / off) * fast, 0, (toZ / off) * fast);
}

/** Getting onto a rail, riding along it, and leaving it by a jump or at its end. */
function ride(dt: number): void {
  if (!rider.rides) {
    const ended = rider.update(dt);
    // What is left of the ride fades in the air, and quickly on the ground.
    carry.multiplyScalar(jumper.stands || jumper.floats ? Math.exp(-14 * dt) : level.rails.keep ** dt);
    bend = ease(bend, 0, dt, 5);
    if (jumper.floats) {
      // Without weight one drifts back to the middle, unless one walks out.
      const { ahead, aside } = steering();
      const still = ahead === 0 && aside === 0;
      guide.set((jumper.floats.x - walker.x) * (still ? 1.1 : 0), 0, (jumper.floats.z - walker.z) * (still ? 1.1 : 0));
      return;
    }
    reachRail();
    if (ended || jumper.stands || jumper.rising > 2.5) return;
    camera.getWorldDirection(look);
    const goX = (walker.x - before.x) / Math.max(dt, 0.001);
    const goZ = (walker.z - before.z) / Math.max(dt, 0.001);
    const moves = Math.hypot(goX, goZ) > 1;
    if (!rider.mount(walker.x, jumper.feet, walker.z, moves ? goX : look.x, moves ? goZ : look.z)) return;
    carry.set(0, 0, 0);
    guide.set(0, 0, 0);
    leaping = false;
    jolts.add(0.5);
    audio.playOneShot(assets.audio('feathers/take.wav'), level.sound.rail * 1.4, 0.8);
    if (rider.spot) railWay = Math.atan2(-rider.spot.alongX * rider.way, -rider.spot.alongZ * rider.way);
  }
  const ends = rider.update(dt);
  const { spot, way, speed } = rider;
  if (!spot) return;
  jumper.stand(spot.y);
  swept.place = { x: spot.x, z: spot.z };
  // The view turns along with the rail, and one can still look round freely.
  const heads = Math.atan2(-spot.alongX * way, -spot.alongZ * way);
  const turned = Math.atan2(Math.sin(heads - railWay), Math.cos(heads - railWay));
  railWay = heads;
  swept.turn += turned;
  bend = ease(bend, gentle.matches ? 0 : Math.max(-1.6, Math.min(1.6, turned / Math.max(dt, 0.001))) * level.rails.lean, dt, 6);
  // Sparks fly back from the feet.
  for (let i = 0; i < 3; i++) {
    fist.set(spot.x + spot.alongX * way * 0.9, spot.y + 0.03, spot.z + spot.alongZ * way * 0.9);
    spark(i === 0 ? GLOW : STAR, fist, -spot.alongX * way * spread(0, 4) + spread(-1.6, 1.6), spread(0.6, 3.2), -spot.alongZ * way * spread(0, 4) + spread(-1.6, 1.6), spread(0.25, 0.6), spread(0.04, 0.11), WARM, -7, 1.2);
  }
  const jumps = input.keyboard.justPressed('Space');
  if (!jumps && !ends) return;
  carry.set(spot.alongX * way * speed, 0, spot.alongZ * way * speed);
  // At its end one only drops off, so as to land on what lies ahead; a jump goes higher, and more so uphill.
  jumper.leap(jumps ? level.rails.hop + Math.max(0, spot.alongY * way) * 1.2 : 0);
  rider.leave();
  swept.place = null;
}

/** The slimes and the orbs. */
function hunt(dt: number, slow: number): void {
  const { sound, power, words: tell } = level;
  const taken = orbs.update(dt, walker.x, jumper.feet + 1, walker.z);
  if (taken >= 0) {
    audio.playOneShot(assets.audio('feathers/power.wav'), sound.power);
    buzzing.add(0.8);
    fist.set(...power.at[taken]);
    shock.strike(fist, fist.y - 1, 14, false);
    jolts.add(0.6);
  }
  orbsView.update(dt, orbs.rest, camera.position);
  enchanted.value = ease(enchanted.value, orbs.left > 0 ? 1 : 0, dt, 5);
  if (enchanted.value < 0.002) enchanted.value = 0;
  // The gravity belongs to the blade, so it needs the katana in the hand. Its mark on the ground fades when one is high up.
  const lies = floorAt(walker.x, walker.z);
  const gravity = katana.taken ? enchanted.value : 0;
  fieldView.update(dt, gravity * Math.max(0, 1 - Math.max(0, jumper.feet - lies) / 3), walker.x, lies + 0.07, walker.z);
  if (!level.slimes.on) return;
  if (gravity > 0.5) slimes.attract(slow, walker.x, walker.z, jumper.feet, hand.bladeAt(fist).toArray());

  for (const { kind, x, y, z, size, shade, cube, pushX, pushZ } of slimes.update(slow, walker.x, jumper.feet, walker.z)) {
    // What happens far off is quieter.
    const near = 1 / (1 + Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z) * 0.09);
    if (kind === 'pop') {
      slimesView.burst(x, y, z, size, shade, sliceWay.x * 3, sliceWay.z * 3);
      audio.playOneShot(assets.audio('feathers/pop.wav'), sound.pop * near, 1.25 - size * 0.25);
      jolts.add(0.35 * near);
    } else if (kind === 'eaten') {
      // The blade hums as it takes one in, and a small ring of air closes the hole behind it.
      buzzing.add(0.55);
      jolts.add(0.3);
      fist.set(x, y, z);
      shock.strike(fist, landHeight(x, z), 2.5, false);
      audio.playOneShot(assets.audio('feathers/pop.wav'), sound.pop * 0.7, 0.5);
      audio.playOneShot(assets.audio('feathers/punch.wav'), sound.punch * 0.5, 0.6);
    } else if (kind === 'blown') {
      fist.set(x, y + size * 0.5, z);
      shock.strike(fist, y, 12, false);
      jolts.add(0.9);
      audio.playOneShot(assets.audio('feathers/burst.wav'), sound.burst * 0.35 * near, 1.5);
    } else if (kind === 'pad') {
      fist.set(x, y, z);
      platforms.push(fist);
      audio.playOneShot(assets.audio('feathers/punch.wav'), sound.punch * 0.5 * near);
    } else if (kind === 'cube') {
      cubesView.push(cube);
      audio.playOneShot(assets.audio('feathers/punch.wav'), sound.punch * 0.7 * near, 0.7);
    } else if (kind === 'touch' && !rider.rides) {
      // It knocks the visitor back.
      carry.set(pushX, 0, pushZ);
      jumper.hurl(3.4);
      jolts.add(0.8);
      audio.playOneShot(assets.audio('feathers/pop.wav'), sound.pop, 0.6);
    }
  }
  slimesView.update(slow, slimes.list);
  if (score) {
    const text = `${tell.score.replace('{gone}', String(slimes.gone))}${orbs.left > 0 ? `   ·   ${tell.power.replace('{left}', String(Math.ceil(orbs.left)))}` : ''}`;
    if (score.textContent !== text) score.textContent = text;
    score.classList.toggle('magic', orbs.left > 0);
  }
}

export function updateLevel(dt: number): void {
  if (input.keyboard.justPressed('KeyR')) restartLevel();
  if (input.keyboard.justPressed('KeyM')) toggleSound();
  clock += dt;
  const slow = dt * run.speed;

  run.update(dt);
  const { stage, now } = run;
  if (run.began) {
    turnWeather(stage.weather);
    if (stage.hour) turnHour(stage.hour);
  }

  if (input.keyboard.justPressed('KeyE')) rush();
  // Being thrown up counts as having landed.
  dash.update(dt, jumper.stands || jumper.thrown || rider.rides || jumper.floats !== undefined);
  // A short press of E dashes. Held in the air, it goes over into flying.
  flying.update(dt, input.keyboard.isDown('KeyE') && !dash.busy, !jumper.stands && !jumper.thrown && !rider.rides && !jumper.floats);
  soar(dt);
  ride(dt);
  if (!rider.rides) jumper.update(dt, walker.x, walker.z, landHeight(walker.x, walker.z), input.keyboard.justPressed('Space'), dash.busy, flying.flies ? flying.sinks : undefined);
  swept.feet = jumper.feet;
  const { floats } = jumper;
  if (floats && hangs < 0.02) audio.playOneShot(assets.audio('feathers/take.wav'), level.sound.take * 0.5, 0.5);
  hangs = ease(hangs, floats ? 1 : 0, dt, 3);
  if (floats && flaps <= 0) {
    // The feathers around rise along with them.
    flaps = 0.3;
    fist.set(floats.x, floats.y, floats.z);
    look.set(0, 1, 0);
    feathers.gust(fist, look, level.fly.wake);
  }
  for (const side of sides) side.r = jumper.blocks(side.platform) ? side.platform.r : -9;
  for (const side of props) side.r = sideOf(side.prop, jumper.feet - side.y) || -9;
  if (jumper.landed > 5) jolts.add(Math.min(1.1, jumper.landed / 22));
  if (jumper.thrown) {
    // Up they go, and the feathers around with them.
    platforms.push(walker);
    fist.set(walker.x, jumper.feet, walker.z);
    shock.strike(fist, jumper.feet - 0.2, 9, false);
    feathers.blast(fist, 14);
    jolts.add(0.6);
    audio.playOneShot(assets.audio('feathers/punch.wav'), level.sound.punch);
  }
  platforms.update(dt);
  rails.update(dt, rider.rides);
  const thrust = rider.rides ? undefined : cubes.update(dt, walker.x, jumper.feet, walker.z);
  if (thrust) {
    // Whatever they were doing in the air is over.
    dash.stop();
    glide.set(0, 0, 0);
    guide.set(0, 0, 0);
    leaping = false;
    carry.set(thrust.x, 0, thrust.z);
    jumper.hurl(thrust.y);
    cubesView.push(thrust.cube);
    const [x, y, z] = level.cubes.at[thrust.cube];
    fist.set(x, y, z);
    shock.strike(fist, landHeight(x, z), 8, false);
    feathers.blast(fist, 20);
    jolts.add(0.9);
    audio.playOneShot(assets.audio('feathers/punch.wav'), level.sound.punch, 0.7);
    audio.playOneShot(assets.audio('feathers/burst.wav'), level.sound.burst * 0.25, 1.4);
  }
  cubesView.update(dt);
  illusions.update(dt, camera.position);
  for (const { prop: { turns }, plume, wheel } of props) {
    plume?.update(slow);
    // The wind is never quite even.
    if (turns && wheel) wheel.rotation.z += ((slow * Math.PI * 2) / turns.seconds) * (1 + turns.gusts * Math.sin(clock * 0.37) * Math.sin(clock * 0.23 + 1));
  }
  hunt(dt, slow);
  scrape.setVolume(level.sound.rail * (rider.rides ? 0.5 + (0.5 * rider.speed) / level.rails.fastest : 0));

  // It lets itself down as it gathers feathers, and is torn off at once when it is hit.
  const over = stage.kind === 'after';
  // Cut in two, it goes from the cut outward, up and down.
  const parted = over && slashes >= level.katana.slashes;
  grown = !over ? now.pull : parted && !tornado.gone ? grown : Math.max(0, grown - slow * (parted ? 99 : 2.2));
  tornado.update(slow, grown);
  solid(grown > 0.5 && !over);

  const far = Math.hypot(wall.x - camera.position.x, wall.z - camera.position.z);
  const felt = feltAt(far, level.tornado) * grown;
  camera.getWorldDirection(look);

  /* the arm */
  if (input.keyboard.justPressed('KeyF')) wanted = true;
  const nearSword = !katana.taken && Math.hypot(camera.position.x - swordX, camera.position.z - swordZ) < level.katana.near;
  if (wanted && katana.taken) {
    if (!katana.busy) {
      katana.slash(Math.random());
      if (katana.busy) audio.playOneShot(assets.audio('feathers/slash.wav'), level.sound.slash);
    }
  } else if (wanted && nearSword && !punch.busy) {
    katana.take();
    // It hums in the hand, and the feathers around start back from it.
    buzzing.add(1);
    fist.set(swordX, landHeight(swordX, swordZ) + 0.9, swordZ);
    shock.strike(fist, landHeight(swordX, swordZ), 11, false);
    feathers.blast(fist, 16);
    audio.playOneShot(assets.audio('feathers/take.wav'), level.sound.take);
  } else if (wanted && !punch.busy) {
    punch.start();
    audio.playOneShot(assets.audio('feathers/punch.wav'), level.sound.punch);
  }
  wanted = false;
  walking += ((Math.hypot(walker.x - before.x, walker.z - before.z) > dt * 0.8 ? 1 : 0) - walking) * Math.min(1, dt * 6);
  before.copy(walker);
  const close = !over && far < level.punch.reach * 1.9 ? grown : 0;
  // In slow motion the arm is slow too, but not as slow.
  const pace = Math.max(run.speed, 0.35);
  punch.update(dt * pace, katana.taken ? 0 : close);
  katana.update(dt * pace);
  if (katana.released) release();
  if (airBlade.update(slow) && !over) cut();
  if (level.slimes.on && airBlade.flying) {
    const magic = orbs.left > 0;
    const wide = level.katana.wide * (magic ? level.power.wider : 1) * (0.45 + 0.55 * Math.min(1, airBlade.far / 9));
    const met = slimes.slice(sliceFrom.toArray(), sliceWay.toArray(), sliceSide.toArray(), sliced, airBlade.far, wide, magic ? 2.4 : 1.1, magic);
    sliced = airBlade.far;
    if (met > 0 && magic) run.stagger();
  }
  standing.update(dt, !katana.taken, camera.position);
  flight.update(slow, airBlade.far);
  if (punch.struck) strike();
  hand.update(dt * pace, punch.pose, walking, felt * (gentle.matches ? 0 : 1), katana.taken ? katana.hold : undefined, gentle.matches ? 0 : buzzing.now * buzzing.now * level.shake.buzz);

  /* what the wind does to the visitor */
  const push = ((floats ? 0.1 : 1) * level.tornado.against * felt * (0.65 + 0.35 * Math.sin(clock * 1.3) * Math.sin(clock * 0.53 + 1))) / Math.max(far, 0.1);
  swept.push.set((camera.position.x - wall.x) * push, 0, (camera.position.z - wall.z) * push);
  swept.push.x += dash.x * dash.much * level.dash.speed + carry.x + guide.x + glide.x;
  swept.push.z += dash.z * dash.much * level.dash.speed + carry.z + guide.z + glide.z;
  const jolt = gentle.matches ? 0 : jolts.update(dt) * level.shake.strength;
  const buzz = buzzing.update(dt) * level.shake.buzz;
  const hum = gentle.matches ? 0 : buzz * 0.0085;
  // A hit draws the lens in for a moment. The last one holds it there for as long as time runs slowly.
  const hit = gentle.matches ? 0 : struck.update(dt);
  focus += ((over && !gentle.matches ? 1 - run.speed : 0) - focus) * (1 - Math.exp(-dt * 8));
  if (focus < 0.001) focus = 0;
  const closer = Math.max(hit, focus);
  const rushing = gentle.matches ? 0 : Math.max(dash.much, rider.rides ? (rider.speed / level.rails.fastest) * 0.5 : 0);
  swept.wide = 1 - level.lens.zoom * closer + level.dash.wider * rushing + (gentle.matches ? 0 : level.fly.wider * soars);
  impact.uShock.value = Math.max(level.lens.blur * Math.max(hit, focus * 0.35), level.dash.blur * rushing);
  flare.value = level.lens.bloom * Math.max(hit, focus * 0.6);
  const tilt = level.lens.tilt * closer * tilts;
  // The head goes along with the cut.
  const lean = gentle.matches ? 0 : katana.hold.slash * katana.hold.swing * level.shake.lean;
  ran.copy(SLANT).applyAxisAngle(AHEAD, katana.hold.angle);
  const shake = gentle.matches ? 0 : felt * 0.0045 * level.tornado.shake;
  swept.jolt.set(
    Math.sin(clock * 31) * shake + Math.sin(clock * 17.3) * shake * 0.6 - Math.max(0, punch.pose.out) * 0.012 + Math.sin(clock * 71) * jolt + Math.sin(clock * 181) * hum - lean * ran.y,
    Math.sin(clock * 27 + 2) * shake + Math.sin(clock * 59 + 1) * jolt * 0.9 + Math.sin(clock * 163 + 2) * hum + lean * ran.x,
    Math.sin(clock * 23 + 1) * shake * 0.7 + Math.sin(clock * 47 + 2) * jolt * 0.8 + Math.sin(clock * 197) * hum * 0.8 + lean * ran.x + tilt + bend + banks + (gentle.matches ? 0 : Math.sin(clock * 0.9) * 0.014 * hangs),
  );

  mute.value = now.mute;
  // Slow motion slows the music as well.
  for (const { sound, rate, loud, pitch } of piano.update(slow, stage.kind)) {
    audio.playOneShot(STRINGS[sound], level.piano.volume * loud, rate);
    feathers.note(camera.position, pitch, loud);
  }
  feathers.update(slow, now, camera.position);
  shock.update(slow, camera.position);
  showImpact(dt);
  if (level.tornado.on) {
    for (const thing of shy) if (thing) thing.visible = false;
    heard.birds = over ? heard.birds : 0;
  }
  heard.wind += level.fly.wind * soars;
  howl.setVolume(level.sound.howl * (over ? 0 : grown) * (0.15 + 0.85 * felt));

  const tell = touch.on ? wordsOnTouch : level.words;
  if (strikeButton) {
    const text = level.strikeButton[katana.taken ? 'slash' : nearSword ? 'take' : 'punch'];
    if (strikeButton.textContent !== text) strikeButton.textContent = text;
  }
  if (over) say(punch.busy || katana.busy ? '' : tell.after);
  else if (nearSword) say(tell.take);
  else if (grown < 0.8 && !rider.rides && jumper.stands && rider.find(walker.x, walker.z, jumper.feet + 0.3, jumper.feet + level.rails.highest, level.rails.reach)) say(tell.rail);
  else if (grown < 0.8) say(level.jump.platforms.some((stone) => stone.y > jumper.feet + 0.4 && stone.y < jumper.feet + level.jump.height && Math.hypot(stone.x - walker.x, stone.z - walker.z) < stone.r + 1.8) ? tell.jump : '');
  else if (katana.taken) say(far < level.katana.range ? tell.slash.replace('{left}', String(level.katana.slashes - slashes)) : tell.go);
  else say(far < level.punch.reach ? tell.punch : tell.find);
}
