import { Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Camera, type Object3D } from 'three';
import { AIR, weather } from '../../game/src/field/air';
import { breeze } from '../../game/src/field/grass';
import { COVER, LAND } from '../../game/src/field/land';
import { NOISE } from '../../game/src/field/wave';
import { settings as quality } from '../../game/src/settings';
import type { Hour, WeatherSettings } from '../logic/types';
import type { Climate } from '../logic/weather';

/** The way the author's wind blows. */
export const WIND = { x: 0.93, z: 0.37 };

/**
 * Rain, snow and leaves in a box that goes along with the visitor. Whatever leaves the box on one side comes in at the other,
 * always at the same spots in the world, so nothing is dragged along as one walks.
 */
const BOX = `
attribute vec4 aSpot; // place in the box, 0 to 1; seed
uniform vec3 uBox;
uniform vec3 uMiddle;
uniform vec3 uGone; // how far everything has been carried
varying vec2 vAt;
varying float vShow;
varying float vSeed;
/** Where it is now, and how near the side of the box, 0 at the side. */
vec3 carried(vec3 gone, out float rim) {
  vec3 in1 = fract((aSpot.xyz * uBox + gone - uMiddle) / uBox + 0.5) - 0.5;
  vec3 side = 0.5 - abs(in1);
  rim = smoothstep(0.0, 0.08, min(side.x, side.z)) * smoothstep(0.0, 0.05, side.y);
  return uMiddle + in1 * uBox;
}`;

const RAIN_VERTEX = `
${BOX}
uniform vec3 uFalls;
uniform vec2 uShape; // length and width
void main() {
  float rim; vec3 at = carried(uGone * (0.9 + 0.2 * aSpot.w), rim), look = at - cameraPosition;
  float away = length(look);
  vec3 down = normalize(uFalls), side = normalize(cross(down, look));
  // Never thinner than about a pixel, only fainter.
  float wide = max(uShape.y, away * 0.0011);
  vAt = vec2(position.x * 2.0, position.y + 0.5); vSeed = aSpot.w;
  vShow = rim * smoothstep(0.7, 2.2, away) * mix(1.0, 0.45, smoothstep(4.0, 15.0, away));
  gl_Position = projectionMatrix * viewMatrix * vec4(at + down * position.y * uShape.x * (0.7 + 0.6 * aSpot.w) + side * position.x * wide * 2.0, 1.0);
}`;
const RAIN_FRAGMENT = `
uniform vec3 uColor;
uniform vec3 uLight;
uniform float uStrength;
varying vec2 vAt;
varying float vShow;
varying float vSeed;
void main() {
  gl_FragColor = vec4(uColor * uLight, uStrength * vShow * smoothstep(0.0, 0.6, vAt.y) * smoothstep(1.0, 0.85, vAt.y) * (1.0 - vAt.x * vAt.x * 0.6));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SNOW_VERTEX = `
${BOX}
uniform vec2 uShape; // size and sway
uniform float uClock;
void main() {
  float own = fract(aSpot.w * 7.31), s = aSpot.w * 6.2832, rim;
  vec3 sway = vec3(sin(uClock * (0.7 + 0.6 * own) + s), 0.25 * sin(uClock * 1.3 + s * 2.0), cos(uClock * (0.6 + 0.5 * own) + s * 3.0)) * uShape.y * (0.4 + 0.6 * own);
  vec3 at = carried(uGone * (0.7 + 0.6 * own) + sway, rim);
  vec4 view = viewMatrix * vec4(at, 1.0); float away = length(view.xyz);
  vAt = position.xy * 2.0; vSeed = aSpot.w;
  vShow = rim * smoothstep(0.4, 1.4, away);
  view.xy += position.xy * max(uShape.x * (0.45 + 1.1 * own * own), away * 0.0022);
  gl_Position = projectionMatrix * view;
}`;
const SNOW_FRAGMENT = `
uniform vec3 uColor;
uniform vec3 uLight;
uniform float uStrength;
varying vec2 vAt;
varying float vShow;
void main() {
  float d = length(vAt);
  if (d > 1.0) discard;
  gl_FragColor = vec4(uColor * uLight, uStrength * vShow * smoothstep(1.0, 0.45, d));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LEAF_VERTEX = `
${BOX}
uniform vec2 uShape;
uniform float uClock;
varying vec3 vWorld;
varying float vLit;
void main() {
  float own = fract(aSpot.w * 7.31), s = aSpot.w * 6.2832, t = uClock, rim;
  // Gusts lift them and let them drop, and they wheel as they go.
  vec3 toss = vec3(0.6 * sin(t * 1.1 + s), 0.75 * sin(t * (0.9 + own) + s * 2.0), 0.7 * cos(t * 1.3 + s));
  vec3 at = carried(uGone * (0.65 + 0.7 * own) + toss, rim); float away = distance(at, cameraPosition);
  float a = t * (2.5 + 3.0 * own) + s, b = t * (1.7 + 2.2 * own) + s * 3.0;
  vec3 along = vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b)), across = normalize(cross(along, vec3(sin(s), 0.4, cos(s))));
  vec3 up = cross(across, along);
  vAt = position.xy * 2.0; vSeed = aSpot.w; vShow = rim;
  vLit = 0.62 + 0.38 * abs(up.y);
  vWorld = at + (along * position.y + across * position.x * 0.55 + up * position.y * position.y * 0.5) * uShape.x * (0.6 + 0.8 * own) * rim * smoothstep(0.8, 2.0, away) * 1.6;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
const LEAF_FRAGMENT = `
${AIR}
uniform vec3 uColors[3];
varying vec2 vAt;
varying float vShow;
varying float vSeed;
varying vec3 vWorld;
varying float vLit;
void main() {
  // A pointed oval with a paler vein.
  float half1 = 0.95 * (1.0 - vAt.y * vAt.y) * (0.75 + 0.25 * vAt.y);
  if (abs(vAt.x) > half1) discard;
  vec3 c = uColors[int(floor(fract(vSeed * 13.7) * 2.999))] * (0.8 + 0.4 * fract(vSeed * 29.1));
  c = mix(c * 1.3, c, smoothstep(0.04, 0.12, abs(vAt.x)));
  gl_FragColor = vec4(inHaze(sunlit(c, vLit), vWorld), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Drops that burst on bare ground: a small ring that widens, each time somewhere else. */
const SPLASH_VERTEX = `
attribute vec4 aSpot;
uniform vec3 uMiddle;
uniform float uClock;
${NOISE}
${LAND}
${COVER}
varying vec2 vAt;
varying float vAge;
void main() {
  float t = uClock * 2.6 + aSpot.w * 91.0, turn = floor(t);
  vAge = t - turn; vAt = position.xy * 2.0;
  const float SPAN = 17.0;
  vec2 at = hash2(vec2(aSpot.x * 53.0 + turn * 0.71, aSpot.y * 71.0 + turn * 0.37)) * SPAN;
  at = uMiddle.xz + (fract((at - uMiddle.xz) / SPAN + 0.5) - 0.5) * SPAN;
  float size = 0.045 + 0.13 * vAge * (0.6 + 0.8 * aSpot.z);
  gl_Position = coverAt(at).x < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at.x + position.x * size, landHeight(at) + 0.012, at.y + position.y * size, 1.0);
}`;
const SPLASH_FRAGMENT = `
uniform vec3 uColor;
uniform vec3 uLight;
uniform float uStrength;
varying vec2 vAt;
varying float vAge;
void main() {
  float d = length(vAt), ring = smoothstep(0.55, 0.80, d) * smoothstep(1.0, 0.88, d);
  gl_FragColor = vec4(uColor * uLight, uStrength * ring * (1.0 - vAge) * 1.3);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function scatter(count: number, vertexShader: string, fragmentShader: string, uniforms: ShaderMaterial['uniforms'], name: string, solid = false): InstancedMesh<PlaneGeometry, ShaderMaterial> {
  const card = new PlaneGeometry(1, 1, 1, solid ? 4 : 1);
  card.setAttribute('aSpot', new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
  const mesh = new InstancedMesh(card, new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: !solid, depthWrite: solid, side: DoubleSide }), count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}

export class FallingView {
  readonly objects: Object3D[];
  private readonly clock = { value: 0 };
  /** What the hour leaves of the light on drops and flakes. */
  private readonly light = { value: new Vector3(1, 1, 1) };
  private readonly parts: { mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>; most: number; amount: (now: Climate) => number; speed: (now: Climate) => Vector3; box: Vector3; low: number }[];
  private readonly look = new Vector3();

  constructor(settings: WeatherSettings) {
    const { rain, snow, leaves } = settings;
    const speed = new Vector3();
    const own = (box: Vector3) => ({ uBox: { value: box }, uMiddle: { value: new Vector3() }, uGone: { value: new Vector3() }, uClock: this.clock, uLight: this.light });
    const part = (mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>, most: number, box: Vector3, low: number, amount: (now: Climate) => number, moves: (now: Climate) => Vector3) => ({ mesh, most, box, low, amount, speed: moves });

    const falls = new Vector3(0, -1, 0);
    const wide = new Vector3(28, 14, 28);
    const drops = scatter(rain.count, RAIN_VERTEX, RAIN_FRAGMENT, { ...own(wide), uFalls: { value: falls }, uShape: { value: new Vector2(rain.length, rain.width) }, uColor: { value: new Color(rain.color) }, uStrength: { value: rain.strength } }, 'Rain');
    const splashes = scatter(rain.splashes, SPLASH_VERTEX, SPLASH_FRAGMENT, { ...breeze, ...own(wide), uColor: { value: new Color(rain.color) }, uStrength: { value: 0.55 } }, 'Splashes');
    const soft = new Vector3(26, 13, 26);
    const flakes = scatter(snow.count, SNOW_VERTEX, SNOW_FRAGMENT, { ...own(soft), uShape: { value: new Vector2(snow.size, snow.sway) }, uColor: { value: new Color(snow.color) }, uStrength: { value: 0.95 } }, 'Snow');
    const open = new Vector3(36, 9, 36);
    const blown = scatter(leaves.count, LEAF_VERTEX, LEAF_FRAGMENT, { ...breeze, ...own(open), uShape: { value: new Vector2(leaves.size, 0) }, uColors: { value: leaves.colors.map((c) => new Color(c)) } }, 'Blown leaves', true);

    this.parts = [
      part(drops, rain.count, wide, 3.6, (now) => now.rain, (now) => falls.set(WIND.x * (now.wind - 0.6) * 1.7, -rain.speed, WIND.z * (now.wind - 0.6) * 1.7)),
      part(splashes, rain.splashes, wide, 0, (now) => now.rain, () => speed.set(0, 0, 0)),
      part(flakes, snow.count, soft, 3.2, (now) => now.snow, (now) => speed.set(WIND.x * now.wind * 0.75, -snow.speed, WIND.z * now.wind * 0.75)),
      part(blown, leaves.count, open, 2.6, (now) => now.leaves, () => speed.set(WIND.x * leaves.speed, -0.25, WIND.z * leaves.speed)),
    ];
    this.objects = this.parts.map(({ mesh }) => mesh);
  }

  update(dt: number, now: Climate, hour: Hour, camera: Camera): void {
    this.light.value.set(hour.day[0], hour.day[1], hour.day[2]).addScalar(weather.uGloom.value.w * 0.6);
    this.clock.value += dt;
    camera.getWorldDirection(this.look);
    for (const { mesh, most, amount, speed, box, low } of this.parts) {
      const much = amount(now);
      mesh.visible = much > 0.004;
      if (!mesh.visible) continue;
      mesh.count = Math.max(1, Math.round(most * Math.min(1, much) * (quality.rich ? 1 : 0.5)));
      const { uGone, uMiddle } = mesh.material.uniforms;
      uGone.value.addScaledVector(speed(now), dt);
      uMiddle.value.set(camera.position.x + this.look.x * box.x * 0.34, camera.position.y + low, camera.position.z + this.look.z * box.z * 0.34);
    }
  }
}
