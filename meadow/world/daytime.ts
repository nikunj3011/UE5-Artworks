import { Audio } from 'three';
import { assets, scene } from 'clay';
import { original, sequence } from '../game/src/field/scenery';
import { SKY_DONE } from '../game/src/field/sky';
import { wave } from '../game/src/field/wave';
import { listener } from '../game/src/view';
import data from './data/daytime.json';
import { DayRun, pickHour } from './logic/daytime';
import type { DaytimeSettings, Hour } from './logic/types';
import type { Climate } from './logic/weather';
import { FirefliesView } from './visuals/fireflies';

const settings = data as unknown as DaytimeSettings;
export const hourKinds = Object.entries(settings.kinds).map(([kind, { name }]) => ({ kind, name }));

/** What the address asks for, or else what belongs to the scene. The original meadow opens by day. */
function first(): string {
  const asked = new URLSearchParams(location.search).get('time') ?? '';
  if (Object.hasOwn(settings.kinds, asked)) return asked;
  return original ? 'day' : pickHour(settings, sequence(51)());
}
let kind = first();
export const hourNow = (): string => kind;

const run = new DayRun(settings);
run.turnTo(kind);
let now: Hour = run.update(0);
export const daylight = (): Hour => now;

const fireflies = new FirefliesView(settings.fireflies);
scene.add(fireflies.object);
const crickets = new Audio(listener).setBuffer(assets.audio('weather/crickets.wav')).setLoop(true).setVolume(0);
crickets.play();

export function turnHour(to: string): void {
  if (to === kind || !Object.hasOwn(settings.kinds, to)) return;
  kind = to;
  run.turnTo(kind);
}

/** Another hour at once. */
export function jumpHour(to: string): void {
  kind = to;
  run.restart(kind);
  now = run.update(60);
}

/** The reveal always ends on a clear morning. Then time runs on to the hour that was asked for. */
export function updateDaytime(dt: number, climate: Climate): Hour {
  if (wave.uWave.value < SKY_DONE) run.restart(kind);
  now = run.update(dt);
  const quiet = Math.max(0, 1 - climate.rain * 1.6 - climate.snow * 1.4 - climate.lying * 1.2 - climate.tornado);
  fireflies.update(dt, now.stars * quiet);
  crickets.setVolume(settings.sound.crickets * now.stars * quiet);
  return now;
}
