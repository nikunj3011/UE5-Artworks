import { Audio, AudioListener, HalfFloatType, MathUtils, NeutralToneMapping, PerspectiveCamera, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { assets, audio, input, renderer, scene } from 'clay';
import { held, steering } from '../game/src/steering';
import level from './data/sky.json';
import { buildCat, heightOn } from './logic/sky/cat';
import { between, chances, damp } from './logic/sky/chance';
import { FallingBuildings, type Falling } from './logic/sky/falling';
import { planFish } from './logic/sky/fish';
import { Sea, waveAt } from './logic/sky/sea';
import { Visitor, type Around } from './logic/sky/visitor';
import { touch } from './touch';
import { makeSky } from './visuals/sky/air';
import { BuildingsView } from './visuals/sky/buildings';
import { CatView } from './visuals/sky/cat';
import { CloudsView } from './visuals/sky/clouds';
import { FishView } from './visuals/sky/fish';
import { Greens } from './visuals/sky/greens';
import { HeroView } from './visuals/sky/hero';
import { JellyfishView } from './visuals/sky/jellyfish';
import { BubblesView, SeaThings, makeBirds } from './visuals/sky/life';
import { OceanView, shadows } from './visuals/sky/ocean';
import { loadStrokes, shared } from './visuals/sky/paint';

/**
 * The giant cat: a level in the sky. One falls slowly past houses, great fish and clouds toward a cat that lies in the sea and watches,
 * and can call a jellyfish to ride on. It has a world of its own and uses nothing of the meadow's but its light, its strokes and its clouds.
 */
const rich = !matchMedia('(pointer: coarse)').matches;
// Every visit has other houses and fish, unless the address holds a number.
const seed = Number(new URLSearchParams(location.search).get('seed')) || 1 + Math.floor(Math.random() * 999999);
const chance = chances(seed);
loadStrokes();

/* ---------- the world ---------- */
const net = buildCat(level.cat.size, rich ? 170 : 130);
const sea = new Sea(level.cat.size, level.sea.rocks, level.sea.lilies, chance);
let time = 0;
const breath = () => 1 + level.cat.breath * Math.sin((time * Math.PI * 2) / level.cat.breathSeconds);
const skin = (x: number, z: number): number => { const h = heightOn(net, x, z); return h > 0 ? h * breath() : -99; };
const water = (x: number, z: number): number => waveAt(x, z, time, sea.coast(x, z));
export const falling = new FallingBuildings(level.buildings, level.buildings.reach, rich ? level.buildings.count : level.buildings.fewer, seed * 7, (x, z) => { const y = skin(x, z); return y > 0 ? { y, sea: false } : { y: 0, sea: true }; }, { x: level.start.at[0], z: level.start.at[2] });
const around: Around = {
  skin, water,
  keepOut: (at, wide) => falling.keepOut(at, wide),
  floor(x, y, z) {
    const cat = skin(x, z), roof = falling.floor(x, y, z);
    if (roof && roof.y > cat) return { y: roof.y, cat: false };
    return cat > -50 ? { y: cat, cat: true } : undefined;
  },
};
export const visitor = new Visitor(level);

const ocean = new OceanView(sea), coast = ocean.uniforms.uCoast;
const grass = level.grass, flies = level.butterflies;
export const cat = new CatView(net, level.cat.size);
const greens = new Greens(net, { count: rich ? grass.count : grass.fewer, reach: grass.reach, stones: grass.stones, trees: grass.trees, near: rich ? flies.near : 90, butterflies: rich ? flies.all : flies.fewer }, chance);
const clouds = new CloudsView(level.clouds, level.map.radius + 130, chance, rich ? 1 : 0.5);
const houses = new BuildingsView();
const many = rich ? level.fish.count : level.fish.fewer;
const fish = new FishView(Array.from({ length: many }, (_, i) => planFish(seed * 31 + i * 17, level.fish.length, i, many)), rich ? level.fish.school : level.fish.schoolFewer, sea, coast, chance);
const bubbles = new BubblesView(rich ? level.bubbles.count : level.bubbles.fewer);
const things = new SeaThings(sea, coast, chance);
const hero = await HeroView.load(level.visitor, 1.7);
const jellyfish = new JellyfishView(0, 0.45);
scene.add(makeSky(), ocean.object, cat.object, greens.object, things.object, houses.object, fish.object, makeBirds(level.birds, chance), clouds.object, bubbles.object, hero.object, jellyfish.object);
/** Wild jellyfish that drift about, some of them very large. */
export const wild = Array.from({ length: rich ? level.jellyfish.wild : 8 }, (_, i) => {
  const a = chance() * 6.28, far = Math.sqrt(chance()) * 330, view = new JellyfishView(chance() * 6, chance()), at = { x: Math.cos(a) * far, y: between(chance, 205, 430), z: Math.sin(a) * far };
  view.object.scale.setScalar(i % 2 === 0 ? between(chance, 7, 15) : between(chance, 2, 5));
  scene.add(view.object);
  return { view, at, own: chance() * 9 };
});

/* ---------- the eye ---------- */
const FOV = 56, NARROWEST = 42;
const camera = new PerspectiveCamera(FOV, 1, 0.25, 9000);
scene.add(camera);
renderer.camera = camera;
export const look = { yaw: 0, pitch: level.start.pitch, yawGoal: 0, pitchGoal: level.start.pitch, far: level.start.distance, farGoal: level.start.distance };
const middle = new Vector3(), ahead = new Vector3();
let rush = 0, kick = 0, free = level.start.distance, raised = 0;
const over = new Vector3();
function turnEye(dt: number): void {
  const { pointer } = input;
  if (pointer.isDown(0) || pointer.isDown(2)) {
    const k = 2.4 / Math.max(300, Math.min(innerWidth, innerHeight));
    look.yawGoal -= pointer.movementX * k;
    look.pitchGoal = MathUtils.clamp(look.pitchGoal - pointer.movementY * k, -1.45, 1.1);
  }
  look.farGoal = MathUtils.clamp(look.farGoal * Math.exp(pointer.wheelDeltaY * 0.0011), 3.5, 70);
  look.yaw = damp(look.yaw, look.yawGoal, 14, dt); look.pitch = damp(look.pitch, look.pitchGoal, 14, dt); look.far = damp(look.far, look.farGoal, 7, dt);
}
function placeEye(dt: number): void {
  const { at, speed, jelly, bob } = visitor, fast = Math.hypot(speed.x, speed.y, speed.z);
  // With the jellyfish there is more to see, so the eye steps back.
  let far = look.far + jelly * 4.5 + Math.min(4, fast * 0.05) - rush * 3;
  middle.set(at.x, at.y + 1.45 - jelly * 0.55 + bob * 0.5, at.z);
  camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  camera.getWorldDirection(ahead);
  // It stays in front of walls. What is right behind the visitor does not count, or a doorstep would blind one.
  for (let d = 1.2; d < far; d += 0.6) if (falling.inside(middle.x - ahead.x * d, middle.y - ahead.y * d, middle.z - ahead.z * d)) { far = Math.max(1.6, d - 0.8); break; }
  free = far < free ? far : damp(free, far, 4, dt);
  camera.position.copy(middle).addScaledVector(ahead, -free);
  // Flying like a hero one is seen a little from above, or there would be nothing but shoes.
  raised = damp(raised, visitor.state === 'soars' ? Math.min(1, fast / 14) : 0, 3, dt);
  camera.position.addScaledVector(over.set(0, 1, 0).applyQuaternion(camera.quaternion), (raised + rush * 0.75) * free * 0.42);
  camera.rotation.x -= (raised + rush * 0.75) * 0.27;
  // Above the fur and the water, however one turns it.
  const { x, z } = camera.position, low = Math.max(skin(x, z), water(x, z)) + 0.9;
  if (camera.position.y < low) camera.position.y = low;
  rush = damp(rush, visitor.dashes > 0 ? 1 : 0, 4, dt);
  kick = damp(kick, 0, 7, dt);
  camera.position.y -= kick * 0.35;
  camera.aspect = innerWidth / Math.max(1, innerHeight);
  camera.fov = Math.max(FOV, 2 * MathUtils.RAD2DEG * Math.atan(Math.tan((NARROWEST / 2) * MathUtils.DEG2RAD) / camera.aspect)) + Math.min(18, fast * 0.17) + rush * 12;
  camera.updateProjectionMatrix();
}

/* ---------- sound ---------- */
const listener = new AudioListener();
camera.add(listener);
const loop = (buffer: AudioBuffer) => {
  const sound = new Audio(listener);
  sound.setBuffer(buffer);
  sound.setLoop(true);
  sound.setVolume(0);
  sound.play();
  return sound;
};
/** The cat purrs: a low hum in beats, louder on the breath out. */
function purr(): AudioBuffer {
  const rate = listener.context.sampleRate, long = level.cat.breathSeconds / 2, buffer = listener.context.createBuffer(1, Math.floor(rate * long), rate), to = buffer.getChannelData(0), beats = Math.round(25 * long);
  let low = 0;
  for (let i = 0; i < to.length; i++) {
    const t = i / to.length, beat = Math.max(0, Math.sin(t * beats * Math.PI * 2)) ** 2;
    low += (Math.random() * 2 - 1 - low) * 0.06;
    to[i] = (low * 2.6 + 0.35 * Math.sin(t * beats * Math.PI * 4)) * beat * (0.55 + 0.45 * Math.sin(t * Math.PI) ** 2);
  }
  return buffer;
}
const wind = loop(assets.audio('assets/audio/wind.wav')), purring = loop(purr());
const play = (name: string, volume: number, rate = 1) => audio.playOneShot(assets.audio(`feathers/${name}.wav`), volume, rate);
/** Single soft notes of one scale that always sound well together. */
const TONES = [0, 2, 4, 7, 9, 12, 14, 16];
let rest = 2;
function music(dt: number): void {
  rest -= dt;
  if (rest > 0) return;
  rest = [0.55, 1.1, 1.1, 2.2][Math.floor(Math.random() * 4)];
  play(Math.random() < 0.3 ? 'piano-low' : 'piano-mid', level.sound.piano * (0.5 + Math.random() * 0.5), 2 ** ((TONES[Math.floor(Math.random() * TONES.length)] + 3) / 12));
}

/* ---------- the picture ---------- */
renderer.toneMapping = NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
const composer = new EffectComposer(renderer, new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new Vector2(innerWidth, innerHeight), 0.75, 0.55, 1.12));
composer.addPass(new OutputPass());
let wide = 0, tall = 0;
function draw(dt: number): void {
  const fine = Math.min(rich ? 1.5 : 1.25, devicePixelRatio);
  if (renderer.getPixelRatio() !== fine) { renderer.setPixelRatio(fine); wide = 0; }
  if (!rich) return;
  if (wide !== innerWidth || tall !== innerHeight) {
    wide = innerWidth; tall = innerHeight;
    composer.setPixelRatio(fine);
    composer.setSize(wide, tall);
  }
  composer.render(dt);
}

/* ---------- words ---------- */
const words = document.getElementById('words') as HTMLElement;
let told = '', telling = 0;
/** Says what one can do here, each time for a few seconds. */
function tell(dt: number): void {
  const list = touch.on ? level.wordsOnTouch : level.words, { state, onCat } = visitor;
  const now = state === 'falls' ? (visitor.at.y > 200 ? 'fall' : '') : state === 'hangs' ? 'jellyfish' : state === 'soars' ? 'hero' : state === 'swims' ? 'sea' : onCat ? 'cat' : '';
  if (now && now !== told) { told = now; telling = 7; words.textContent = list[now]; }
  telling -= dt;
  words.classList.toggle('shown', telling > 0);
}

export function restartSky(): void {
  const [x, y, z] = level.start.at;
  visitor.put(x, y, z);
  Object.assign(look, { yaw: 0, yawGoal: 0, pitch: level.start.pitch, pitchGoal: level.start.pitch, far: level.start.distance, farGoal: level.start.distance });
  told = '';
}
restartSky();

export function updateSky(dt: number): void {
  const { keyboard } = input;
  if (keyboard.justPressed('KeyR')) restartSky();
  if (keyboard.justPressed('KeyM')) audio.muted = !audio.muted;
  time += dt;
  falling.update(dt);
  for (const body of falling.touched) {
    clouds.become(body);
    const near = Math.max(0, 1 - camera.position.distanceTo(middle.set(body.x, body.y, body.z)) / 420);
    play('pop', level.sound.splash * near * near * Math.min(1, 0.2 + body.scale * 0.4), 0.35);
  }
  turnEye(dt);
  const { ahead: on, aside } = steering(), long = Math.max(1, Math.hypot(on, aside)), s = Math.sin(look.yaw), c = Math.cos(look.yaw);
  const up = Math.sin(look.pitch), flat = Math.cos(look.pitch);
  const wish = {
    dash: keyboard.justPressed('KeyC'), ahead: { x: -s * flat, y: up, z: -c * flat },
    fly: keyboard.justPressed('KeyT'), aim: { x: (-s * flat * on + c * aside) / long, y: (up * on) / long, z: (-c * flat * on - s * aside) / long },
    x: (-s * on + c * aside) / long, z: (-c * on - s * aside) / long,
    up: Math.max(held('Space', 'KeyE'), held('PageUp', 'PageUp')) - held('KeyQ', 'PageDown'),
    runs: held('ShiftLeft', 'ShiftRight') > 0 || input.stick.runs, jump: keyboard.justPressed('Space'), jellyfish: keyboard.justPressed('KeyF'),
  };
  const before = visitor.dashes, { speed: v } = visitor;
  // In short steps when one is fast, or one would go through the walls of the small houses.
  const steps = Math.min(5, Math.max(1, Math.ceil((Math.hypot(v.x, v.y, v.z) * dt) / 0.7)));
  let landed = 0;
  for (let i = 0; i < steps; i++) {
    visitor.update(dt / steps, i ? { ...wish, dash: false, fly: false, jump: false, jellyfish: false } : wish, around);
    landed = Math.max(landed, visitor.landed);
  }
  if (visitor.dashes > before) { kick = 1; play('power', level.sound.jellyfish * 1.3, 0.7); play('pop', level.sound.splash, 0.4); }
  // Bubbles trail behind the wings.
  if (visitor.dashes > 0 && Math.floor(visitor.dashes * 3) !== Math.floor(before * 3)) bubbles.burst(visitor.at.x, visitor.at.y, visitor.at.z, time, 0.05);
  for (const { view } of wild) {
    if (!visitor.bounce(view.object.position, view.object.scale.x, dt)) continue;
    view.struck();
    kick = 0.8;
    // Each bounce in a row sounds a step higher.
    play('piano-mid', level.sound.piano * 1.6, 2 ** ((TONES[Math.min(TONES.length - 1, visitor.row)] + 3) / 12));
    play('power', level.sound.jellyfish, 1.1 + visitor.row * 0.08);
    bubbles.burst(visitor.at.x, visitor.at.y, visitor.at.z, time, 0.25);
    break;
  }
  if (keyboard.justPressed('KeyF') && visitor.state === 'hangs') jellyfish.struck();
  if (keyboard.justPressed('KeyF')) { const on1 = visitor.state === 'hangs'; play(on1 ? 'power' : 'pop', level.sound.jellyfish, on1 ? 1.3 : 0.7); bubbles.burst(visitor.at.x, visitor.at.y + 1, visitor.at.z, time, 0.16); }
  if (keyboard.justPressed('KeyT')) { const on1 = visitor.state === 'soars'; play(on1 ? 'power' : 'pop', level.sound.jellyfish, on1 ? 0.9 : 0.6); if (on1) bubbles.burst(visitor.at.x, visitor.at.y, visitor.at.z, time, 0.16); }
  if (landed > 2) { kick = Math.min(1, landed / 9); if (visitor.state === 'swims') { play('pop', level.sound.splash, 0.5); bubbles.burst(visitor.at.x, 0.5, visitor.at.z, time, 0.2); } }
  tell(dt);
  if (!audio.muted) music(dt);
}

/** How wide the visitor's jellyfish is from its middle, in metres. */
const BELL = 2;
const seat = new Vector3();
const drag: [number, number, number] = [0, 0, 0];
export function drawSky(dt: number): void {
  const { at, speed, jelly, bob, state } = visitor, fast = Math.hypot(speed.x, speed.y, speed.z);
  placeEye(dt);
  shared.uTime.value = time; shared.uBreath.value = breath(); shared.uHero.value.set(at.x, at.y, at.z);
  // The jellyfish opens under the visitor, who sits on top of its bell.
  jellyfish.object.visible = jelly > 0.02;
  jellyfish.object.scale.setScalar(Math.max(0.001, jelly * (1 + 0.25 * Math.sin(Math.min(1, jelly) * Math.PI))) * BELL);
  drag[0] = damp(drag[0], speed.x * 0.09, 3, dt); drag[1] = damp(drag[1], speed.y * 0.05, 3, dt); drag[2] = damp(drag[2], speed.z * 0.09, 3, dt);
  jellyfish.object.position.set(at.x, at.y - 1.05 + bob, at.z);
  jellyfish.object.rotation.set(drag[2] * 0.09, 0, -drag[0] * 0.09);
  jellyfish.update(dt, 2.6 + Math.min(4, fast * 0.16), drag);
  seat.set(0, jellyfish.crown * BELL, 0).applyEuler(jellyfish.object.rotation).add(jellyfish.object.position);
  hero.update(dt, visitor, time, seat);
  cat.update(dt, at);
  for (const { view, at: w, own } of wild) {
    view.object.position.set(w.x + 26 * Math.sin(time * 0.05 + own), w.y + 9 * Math.sin(time * 0.16 + own * 3), w.z + 26 * Math.cos(time * 0.043 + own * 2));
    view.update(dt, 2.2 / Math.sqrt(view.object.scale.x / 2));
  }
  houses.update(falling.list, falling.going);
  // Only so many can throw a shadow: those that lie largest and darkest, which are the wide and the low ones.
  const dark = (body: Falling) => (body.radius * body.size) / (60 + Math.max(0, body.y));
  const throwing = [...falling.list].sort((a, b) => dark(b) - dark(a));
  shadows.uThrows.value.forEach((to, i) => { const body = throwing[i]; if (body) to.set(body.x, body.y - body.deep * 0.4, body.z, body.radius * 0.95 * body.size); });
  fish.update(time, seat, jelly);
  greens.update(at);
  bubbles.update(dt, time);
  clouds.update(dt, camera.position);
  // The raft goes up and down with the swell and turns slowly.
  const [rx, rz] = level.sea.raft, high = water(rx, rz);
  things.raft.position.set(rx, high + 0.25, rz);
  things.raft.rotation.set(MathUtils.clamp((water(rx, rz + 3) - high) * -0.33, -0.3, 0.3), 0.5 + 0.25 * Math.sin(time * 0.1), MathUtils.clamp((water(rx + 3, rz) - high) * 0.33, -0.3, 0.3));
  wind.setVolume(level.sound.wind * (0.5 + Math.min(1.6, fast / 16)));
  purring.setVolume(level.sound.purr * Math.max(0, 1 - Math.max(0, at.y - Math.max(0, skin(at.x, at.z))) / 90) * (skin(at.x, at.z) > 0 ? 1 : 0.25) * (state === 'swims' ? 0.6 : 1));
  draw(dt);
}
