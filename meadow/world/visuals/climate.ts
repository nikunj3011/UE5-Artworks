import { Color, Vector3 } from 'three';
import { SUN, air, weather } from '../../game/src/field/air';
import { shadows } from '../../game/src/field/daylight';
import { dome, roof } from '../../game/src/field/sky';
import { heard } from '../../game/src/sound';
import type { Hour } from '../logic/types';
import type { Climate } from '../logic/weather';

const mixed = (from: number, to: number, part: number) => from + (to - from) * part;
const paint = (color: Color, [r, g, b]: number[]) => color.setRGB(r, g, b);
const put = (place: Vector3, [x, y, z]: number[]) => place.set(x, y, z);
/** The blue white that a flash throws on everything. */
const FLASH = [0.75, 0.88, 1.25];
/** Under a closed sky light and shade lie close together. */
const UNDER = [0.5, 0.58, 0.66];

/** Hands the weather and the hour to the shaders of the meadow. At noon under a clear sky every value is the author's own. */
export function showClimate(now: Climate, hour: Hour, flash: number, struck: Vector3): void {
  const g = now.clouds;
  // Clouds are as bright as the hour lets them be.
  const dim = (color: number[]) => color.map((c, i) => c * hour.day[i]);
  const far = dim(now.air);
  // Behind clouds the light has no direction and little colour of its own.
  const soft = now.light.map((c, i) => c * mixed(hour.tint[i], hour.day[i], 0.6));
  paint(air.uSunTint.value, hour.tint.map((c, i) => mixed(c, soft[i], g) + FLASH[i] * flash * 0.55));
  paint(air.uShade.value, hour.shade.map((c, i) => mixed(c, now.light[i] * UNDER[i] * hour.day[i], g) + FLASH[i] * flash * 0.28));
  paint(air.uHaze.value, hour.haze.map((c, i) => mixed(c, far[i], g)));
  paint(air.uMist.value, hour.mist.map((c, i) => mixed(c, far[i], g)));
  SUN.set(hour.toward[0], hour.toward[1], hour.toward[2]).normalize();

  weather.uGloom.value.set(g, now.lying, now.wet, flash);
  weather.uFog.value.set(far[0], far[1], far[2], now.fog);
  weather.uBlow.value = now.wind;
  weather.uHour.value.set(hour.disc, hour.level, hour.stars, hour.moon);
  put(weather.uDay.value, hour.day);
  put(weather.uBeam.value, hour.beam);
  put(weather.uEdge.value, hour.mist);
  shadows.much = hour.shadow;
  put(dome.zenith, hour.zenith);
  put(dome.middle, hour.middle);
  put(dome.disc, hour.discColor);
  put(roof.dark, dim(now.dark));
  put(roof.pale, dim(now.pale));
  roof.flashAt.copy(struck);
}

/** Birds fall silent in bad weather and at night, and the wind grows louder. */
export function hearClimate(now: Climate, hour: Hour, windiest: number): void {
  heard.birds = Math.max(0, 1 - now.rain * 1.3 - now.snow * 0.85 - now.fog * 18 - now.tornado - hour.stars * 1.4);
  heard.wind = windiest * Math.max(0, Math.min(1, (now.wind - 1) / 2.4));
}
