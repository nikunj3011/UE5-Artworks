import { Audio, Vector3 } from 'three';
import { assets, audio, scene } from 'clay';
import { landHeight } from '../game/src/field/land';
import { original, sequence } from '../game/src/field/scenery';
import { SKY_DONE } from '../game/src/field/sky';
import { wave } from '../game/src/field/wave';
import { camera, listener } from '../game/src/view';
import data from './data/weather.json';
import { updateDaytime } from './daytime';
import { Lightning, flashAt, thunderOf } from './logic/lightning';
import type { Weather, WeatherSettings } from './logic/types';
import { WeatherRun, pickWeather } from './logic/weather';
import { hearClimate, showClimate } from './visuals/climate';
import { FallingView } from './visuals/falling';
import { LightningView } from './visuals/lightning';
import { RainbowView } from './visuals/rainbow';
import { TornadoView } from './visuals/tornado';

const settings = data as unknown as WeatherSettings;
const SOUNDS = ['weather/rain.wav', 'weather/thunder.wav'];
export const weatherKinds = Object.entries(settings.types).map(([kind, { name }]) => ({ kind, name }));

/** What the address asks for, or else what belongs to the scene. The original meadow opens with its own clear sky. */
function first(): string {
  const asked = new URLSearchParams(location.search).get('weather') ?? '';
  if (Object.hasOwn(settings.types, asked)) return asked;
  return original ? 'clear' : pickWeather(settings, sequence(50)());
}
let kind = first();
export const weatherNow = (): string => kind;

const run = new WeatherRun(settings);
run.turnTo(kind);
const lightning = new Lightning(settings.lightning);
const falling = new FallingView(settings);
const bolt = new LightningView(settings.lightning);
const tornado = new TornadoView(settings.tornado);
const rainbow = new RainbowView(settings.rainbow);
scene.add(...falling.objects, bolt.object, tornado.object, rainbow.object);
/** Small flying things take shelter. */
const shy = ['Butterflies', 'Butterfly glitter', 'Drift'].map((name) => scene.getObjectByName(name));

const pour = new Audio(listener).setBuffer(assets.audio(SOUNDS[0])).setLoop(true).setVolume(0);
pour.play();

/** Some people are harmed or upset by flashes. If their computer says so, lightning only shows as a soft glow. */
const gentle = matchMedia('(prefers-reduced-motion: reduce)');
const struck = new Vector3(0, 0.3, -1);
const foot = new Vector3();
const look = new Vector3();
const thunder: { left: number; loud: number }[] = [];

export function turnWeather(to: string): void {
  if (to === kind || !Object.hasOwn(settings.types, to)) return;
  kind = to;
  run.turnTo(kind);
}

/** Kinds that only one level knows. They are not in the list on the page. */
export function learnWeather(types: Record<string, Weather>): void {
  Object.assign(settings.types, types);
}
/** Another kind at once, without waiting for the sky to change. */
export function jumpWeather(to: string): void {
  kind = to;
  run.restart(kind);
  run.update(60);
}

export function updateWeather(dt: number): void {
  // The reveal always ends under the clear sky, and then the weather comes in.
  if (wave.uWave.value < SKY_DONE) run.restart(kind);
  else run.update(dt);
  const { now } = run;
  const hour = updateDaytime(dt, now);

  camera.getWorldDirection(look);
  if (lightning.update(dt, now.strikes, (Math.atan2(look.x, -look.z) * 180) / Math.PI) && lightning.strike) {
    const { strike } = lightning;
    const way = (strike.way * Math.PI) / 180;
    foot.set(Math.sin(way) * strike.distance, 0, -Math.cos(way) * strike.distance);
    foot.y = strike.bolt ? landHeight(foot.x, foot.z) : 60;
    struck.set(foot.x - camera.position.x, strike.distance * 0.3, foot.z - camera.position.z).normalize();
    if (strike.bolt) bolt.strike(strike, foot, camera.position);
    const { after, loud } = thunderOf(strike);
    thunder.push({ left: after, loud });
  }
  const flash = lightning.strike && now.clouds > 0 ? flashAt(lightning.strike.age) : 0;
  bolt.update(lightning.strike, flash);
  showClimate(now, hour, flash * settings.lightning.flash * (lightning.strike?.bolt ? 1 : 0.6) * (gentle.matches ? 0.15 : 1), struck);
  falling.update(dt, now, hour, camera);
  tornado.update(dt, now.tornado);
  rainbow.update(now.rainbow * (1 - hour.stars) * hour.disc, camera.position);
  for (const thing of shy) if (thing) thing.visible = now.rain + now.snow + now.tornado < 0.35 && hour.stars < 0.5;

  hearClimate(now, hour, settings.sound.wind);
  pour.setVolume(settings.sound.rain * now.rain);
  for (let i = thunder.length - 1; i >= 0; i--) {
    thunder[i].left -= dt;
    if (thunder[i].left > 0) continue;
    if (now.clouds > 0.5) audio.playOneShot(assets.audio(SOUNDS[1]), settings.sound.thunder * thunder[i].loud);
    thunder.splice(i, 1);
  }
}
/** The weather of this moment. */
export const climate = () => run.now;
