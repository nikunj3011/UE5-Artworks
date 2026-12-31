import { Color, ShaderMaterial } from 'three';
import { FOG, air, weather } from '../../game/src/field/air';
import { breeze } from '../../game/src/field/grass';
import { dome, roof } from '../../game/src/field/sky';
import { NOISE } from '../../game/src/field/wave';

/** How hard the steel hums, 0 to 1. It lights up with it. */
export const humming = { value: 0 };
/** How strongly the blade is enchanted, 0 to 1, and the colour of that. */
export const enchanted = { value: 0 };
const magic = { value: new Color(0.4, 0.9, 1) };
export function enchantIn(color: string): void {
  magic.value.set(color);
}

/**
 * Polished steel, for the blade of the katana. It mirrors the sky of the moment: its colours, the clouds, the line of the trees and the sun or moon.
 * The model's own colours say how: the tempered edge, which is nearly white, is frosted, and the back is darker.
 */
export function steel(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uSun: air.uSun, uZenith: { value: dome.zenith }, uMiddle: { value: dome.middle }, uDarkCloud: { value: roof.dark }, uPaleCloud: { value: roof.pale }, uHum: humming, uMagic: enchanted, uMagicTint: magic, uClock: breeze.uTime, ...weather,
    },
    vertexColors: true,
    vertexShader: `
varying vec3 vPlace;
varying vec3 vFace;
varying vec3 vSteel;
varying float vAlong;
void main() {
  vSteel = color; vAlong = position.y;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vPlace = at.xyz;
  // The sides are ground a little hollow, so the picture in them bends across the blade.
  float t = clamp((position.y - 0.268) / 0.732, 0.0, 1.0), across = position.z + 0.052 * t * t;
  vFace = mat3(modelMatrix) * (normal + vec3(0.0, 0.05 * sin(position.y * 21.0), across * 22.0));
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: `
${NOISE}
${FOG}
uniform vec3 uSun;
uniform vec3 uZenith;
uniform vec3 uMiddle;
uniform vec3 uDarkCloud;
uniform vec3 uPaleCloud;
uniform float uHum;
uniform float uMagic;
uniform vec3 uMagicTint;
uniform float uClock;
varying float vAlong;
varying vec3 vPlace;
varying vec3 vFace;
varying vec3 vSteel;
/** What lies in this direction. */
vec3 around(vec3 d) {
  vec3 clear = mix(mix(uEdge, uMiddle, smoothstep(0.0, 0.35, d.y)), uZenith, smoothstep(0.3, 0.95, d.y));
  float puff = noise2(d.xz / (abs(d.y) + 0.35) * 2.3 + 4.0) * 0.65 + noise2(d.xz / (abs(d.y) + 0.35) * 5.1) * 0.35;
  vec3 sky = mix(clear, mix(uDarkCloud, uPaleCloud, smoothstep(0.25, 0.75, puff)), uGloom.x);
  // A band of brighter sky, which slides along the blade as it turns.
  float band = (d.y - 0.52) / 0.09;
  sky += (0.30 + 0.55 * uPaleCloud) * exp(-band * band) * uHour.y;
  float toward = max(0.0, dot(d, uSun));
  sky += uBeam * uHour.x * (pow(toward, 500.0) * 14.0 + pow(toward, 30.0) * 0.7) * (1.0 - 0.9 * uGloom.x);
  sky += vec3(0.75, 0.88, 1.25) * uGloom.w;
  // Trees along the horizon, and the grass below.
  vec3 land = mix(vec3(0.030, 0.050, 0.040), vec3(0.11, 0.15, 0.07), smoothstep(-0.05, -0.6, d.y)) * uDay;
  float trees = 0.03 + 0.13 * noise2(vec2(atan(d.z, d.x) * 7.0, 2.0));
  return mix(land, sky, smoothstep(trees - 0.012, trees + 0.012, d.y));
}
void main() {
  vec3 look = normalize(vPlace - cameraPosition), up = normalize(vFace);
  if (dot(up, look) > 0.0) up = -up;
  vec3 seen = around(reflect(look, up));
  float rim = pow(1.0 - max(0.0, -dot(up, look)), 5.0), frost = smoothstep(0.62, 0.92, vSteel.g);
  // Steel shows a mirrored picture in its own cool tint; the frosted edge only gathers light.
  vec3 c = seen * mix(mix(vec3(0.42, 0.45, 0.52), vec3(0.88, 0.92, 1.0), smoothstep(0.12, 0.50, vSteel.g)), vec3(1.0), rim) * 1.15;
  vec3 gathered = (around(normalize(up + vec3(0.0, 0.8, 0.0))) * 0.6 + 0.28 * uDay) * vec3(0.95, 0.98, 1.06);
  c = mix(c, gathered + seen * 0.35, frost * 0.6);
  c += vec3(0.55, 0.68, 1.0) * uHum * 1.8;
  if (uMagic > 0.0) {
    // Light runs up the blade in tongues, and signs glow in the steel.
    float tongue = noise2(vec2(vAlong * 9.0 - uClock * 3.2, vSteel.g * 6.0 + uClock)), runes = step(0.62, noise2(vec2(floor(vAlong * 46.0), 3.0))) * step(0.3, fract(vAlong * 46.0)) * smoothstep(0.70, 0.55, vSteel.g);
    c += uMagicTint * uMagic * (0.45 + 1.9 * smoothstep(0.42, 0.75, tongue) + 1.4 * runes + 1.2 * frost);
  }
  gl_FragColor = vec4(inFog(c, vPlace), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
