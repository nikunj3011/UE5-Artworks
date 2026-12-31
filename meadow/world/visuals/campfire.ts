import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Mesh,
  PlaneGeometry, PointLight, ShaderMaterial,
} from 'three';
import { NOISE } from '../../game/src/field/wave';
import { sparkAt, strengthAt, type Spark } from '../logic/campfire';
import type { Campfire, Place } from '../logic/types';
import { painted } from './painted';

const FLAME_VERTEX = `
uniform float uHeight;
uniform float uWidth;
varying vec2 vAt;
void main() {
  // The sheet stays upright and turns to the viewer.
  vAt = position.xy;
  vec3 foot = modelMatrix[3].xyz, away = cameraPosition - foot;
  vec3 side = normalize(vec3(away.z, 0.0, -away.x) + vec3(0.0001, 0.0, 0.0));
  float size = length(modelMatrix[1].xyz);
  vec3 p = foot + side * position.x * uWidth * size + vec3(0.0, position.y * uHeight * size + 0.06, 0.0);
  p += normalize(vec3(away.x, 0.0, away.z)) * 0.12 * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

/** Three flat tones, one inside the other, each with a torn and licking edge. */
const FLAME_FRAGMENT = `
uniform float uTime;
uniform float uPower;
uniform float uSeed;
uniform vec3 uCore;
uniform vec3 uBody;
uniform vec3 uRim;
varying vec2 vAt;
${NOISE}
/** Metres into the flame, for a tongue of some height and breadth that stands off to one side. */
float tongue(vec2 p, float off, float tall, float wide, float own) {
  float y = p.y / tall;
  float sway = (noise2(vec2(y * 1.6 - uTime * 1.3, own)) - 0.5) * 0.75 * y + sin(uTime * 2.1 + own) * 0.10 * y;
  float x = p.x - off * (1.0 - 0.4 * y) - sway;
  float waist = wide * pow(clamp(1.0 - y, 0.0, 1.0), 0.85) * (0.62 + 0.75 * smoothstep(0.0, 0.28, y));
  float torn = (noise2(vec2(x * 4.5 + own, p.y * 3.4 - uTime * 2.6)) - 0.5) * 0.42 * smoothstep(0.05, 0.7, y) * smoothstep(1.0, 0.75, y);
  return waist - abs(x) + torn * wide - step(1.0, y);
}
void main() {
  vec2 p = vec2(vAt.x * 1.35, vAt.y);
  float tall = min(0.82 * uPower, 0.98);
  float d = tongue(p, 0.02, tall, 0.40, uSeed + 3.0);
  d = max(d, tongue(p, -0.30, tall * 0.70, 0.27, uSeed + 11.0));
  d = max(d, tongue(p, 0.32, tall * 0.60, 0.25, uSeed + 23.0));
  d = max(d, tongue(p, -0.52, tall * 0.36, 0.18, uSeed + 37.0));
  d = max(d, tongue(p, 0.54, tall * 0.32, 0.17, uSeed + 41.0));
  float soft = max(fwidth(d), 0.004) * 1.2;
  float cover = smoothstep(0.0, soft, d);
  if (cover < 0.01) discard;
  vec3 c = mix(uRim * 1.15, uBody * 1.35, smoothstep(0.075, 0.075 + soft + 0.02, d));
  c = mix(c, uCore * 1.5, smoothstep(0.20, 0.20 + soft + 0.03, d - p.y * 0.10));
  gl_FragColor = vec4(c, cover * smoothstep(0.0, 0.05, p.y) * 0.96);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SPARK_VERTEX = `
attribute vec4 aSpark; // place, size
attribute float aHeat;
varying vec2 vAt;
varying float vHeat;
void main() {
  vAt = position.xy * 2.0; vHeat = aHeat;
  vec4 v = viewMatrix * modelMatrix * vec4(aSpark.xyz, 1.0);
  v.xy += position.xy * aSpark.w * 2.0;
  gl_Position = projectionMatrix * v;
}`;
const SPARK_FRAGMENT = `
varying vec2 vAt;
varying float vHeat;
void main() {
  float d = length(vAt);
  if (d > 1.0) discard;
  gl_FragColor = vec4(mix(vec3(1.5, 0.38, 0.05), vec3(1.7, 1.15, 0.45), vHeat), smoothstep(1.0, 0.45, d) * vHeat);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SCORCH_FRAGMENT = `
varying vec2 vAt;
void main() { float d = length(vAt); gl_FragColor = vec4(0.030, 0.022, 0.018, 0.80 * smoothstep(1.0, 0.35, d)); }`;

const part = (value: number) => value - Math.floor(value);

/** Stones in a ring and logs leaning together, about 1.5 metres across at size 1. */
function hearth(seed: number): Group {
  const group = new Group();
  const add = (geometry: BufferGeometry, color: string) => {
    const mesh = new Mesh(geometry, painted({ color, flatShading: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const tones = ['#7E8486', '#969287', '#A89F8B', '#6F767B'];
  for (let i = 0; i < 10; i++) {
    const own = part(seed + i * 0.618034);
    const angle = ((i + own * 0.3) / 10) * Math.PI * 2;
    const stone = add(new IcosahedronGeometry(0.15, 1), tones[i % tones.length]);
    stone.position.set(Math.cos(angle) * 0.66, 0.05, Math.sin(angle) * 0.66);
    stone.rotation.set(own * 6, own * 17, own * 11);
    stone.scale.set(1 + own * 0.35, 0.72 + own * 0.3, 0.9);
  }
  for (let i = 0; i < 5; i++) {
    const own = part(seed + i * 0.7548777);
    const log = add(new CylinderGeometry(0.05, 0.068, 0.82, 7), i % 2 ? '#6E5A48' : '#5C4838');
    const angle = ((i + own * 0.4) / 5) * Math.PI * 2;
    log.position.set(Math.cos(angle) * 0.2, 0.27, Math.sin(angle) * 0.2);
    log.rotation.set(0, -angle, 0);
    log.rotateZ(0.72);
  }
  return group;
}

/** Draws one campfire. What it does from moment to moment is worked out in logic/campfire.ts. */
export class CampfireView {
  readonly object = new Group();
  private readonly flame: ShaderMaterial;
  private readonly lamp: PointLight;
  private readonly sparks: InstancedMesh;
  private readonly spots: InstancedBufferAttribute;
  private readonly heats: InstancedBufferAttribute;
  private readonly spark: Spark = { x: 0, y: 0, z: 0, size: 0, heat: 0 };
  private readonly settings: Campfire;
  private readonly seed: number;

  constructor(settings: Campfire, place: Place, seed: number) {
    this.settings = settings;
    this.seed = seed;
    const { flame, sparks, light } = settings;

    const scorch = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: SCORCH_FRAGMENT, transparent: true, depthWrite: false,
      }),
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.y = 0.012;
    scorch.renderOrder = 1;

    const [core, body, rim] = flame.colors;
    this.flame = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uPower: { value: 1 }, uSeed: { value: seed * 50 }, uHeight: { value: flame.height }, uWidth: { value: flame.width },
        uCore: { value: new Color(core) }, uBody: { value: new Color(body) }, uRim: { value: new Color(rim) },
      },
      vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
    });
    const fire = new Mesh(new PlaneGeometry(2, 1).translate(0, 0.5, 0), this.flame);
    fire.renderOrder = 5;
    fire.frustumCulled = false;

    const card = new PlaneGeometry(1, 1);
    this.spots = new InstancedBufferAttribute(new Float32Array(sparks.count * 4), 4).setUsage(DynamicDrawUsage);
    this.heats = new InstancedBufferAttribute(new Float32Array(sparks.count), 1).setUsage(DynamicDrawUsage);
    card.setAttribute('aSpark', this.spots);
    card.setAttribute('aHeat', this.heats);
    this.sparks = new InstancedMesh(card, new ShaderMaterial({ vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, transparent: true, depthWrite: false }), sparks.count);
    this.sparks.renderOrder = 6;
    this.sparks.frustumCulled = false;

    this.lamp = new PointLight(light.color, 0, light.reach, 1.6);
    this.lamp.position.y = 0.7;

    this.object.add(hearth(seed), scorch, fire, this.sparks, this.lamp);
    this.object.position.set(place.x, place.y, place.z);
    this.object.rotation.y = (place.turn * Math.PI) / 180;
    this.object.name = 'Campfire';
  }

  /** `grown` runs from 0 to 1 as the wave brings the fire in. Rain, 0 to 1, keeps it low. In the dark, `dark` times as much of its light is seen. */
  update(seconds: number, grown: number, rain: number, dark: number): void {
    const { settings } = this;
    const strength = strengthAt(seconds, settings.light.flicker, this.seed) * (1 - 0.35 * rain);
    this.object.scale.setScalar(Math.max(0.0001, grown * settings.size));
    this.lamp.intensity = settings.light.strength * dark * strength * Math.min(1, grown);
    this.flame.uniforms.uTime.value = seconds * settings.flame.speed;
    this.flame.uniforms.uPower.value = strength;
    for (let i = 0; i < settings.sparks.count; i++) {
      const { x, y, z, size, heat } = sparkAt(i, seconds, settings.sparks, this.spark);
      this.spots.setXYZW(i, x, y, z, size);
      this.heats.setX(i, heat);
    }
    this.spots.needsUpdate = this.heats.needsUpdate = true;
  }
}
