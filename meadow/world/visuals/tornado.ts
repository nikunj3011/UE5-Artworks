import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import { FOG, air, weather } from '../../game/src/field/air';
import { landHeight } from '../../game/src/field/land';
import { roof } from '../../game/src/field/sky';
import { NOISE } from '../../game/src/field/wave';
import { funnelBend, funnelWidth, tornadoAt } from '../logic/tornado';
import type { Tornado } from '../logic/types';

export const RINGS = 36;
const SIDES = 48;

/** Reads where the funnel is at a height of 0 to 1. logic/tornado.ts decides that, ring by ring. */
const AT = `
uniform vec4 uRings[${RINGS + 1}]; // middle, and how far to its side
uniform float uGrown;
uniform float uClock;
uniform vec4 uCut; // where it is cut, 0 to 1, how wide the gap is, and which way the cut slants
vec4 ringAt(float t) { float k = clamp(t, 0.0, 0.9999) * ${RINGS}.0; int i = int(k); return mix(uRings[i], uRings[i + 1], fract(k)); }`;

const FUNNEL_VERTEX = `
${AT}
attribute vec2 aTube; // angle, height 0 to 1
uniform float uLayer;
varying vec3 vWorld;
varying vec3 vOut;
varying vec2 vTube;
void main() {
  vec4 ring = ringAt(aTube.y);
  vOut = vec3(cos(aTube.x), 0.0, sin(aTube.x));
  vTube = aTube;
  vWorld = ring.xyz + vOut * ring.w * uLayer * (0.55 + 0.45 * uGrown);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
/** Bands of paint that wind round it, faster toward the foot. Its sides are ragged, and its head melts into the cloud. */
const FUNNEL_FRAGMENT = `
${NOISE}
${FOG}
uniform float uGrown;
uniform float uClock;
uniform float uLayer;
uniform float uSpin;
uniform vec4 uCut;
uniform vec3 uLow;
uniform vec3 uHigh;
uniform vec3 uRoof;
uniform vec3 uSunTint;
varying vec3 vWorld;
varying vec3 vOut;
varying vec2 vTube;
float wound(float turn, float rise, float wide) { return noise2(vec2(cos(turn), sin(turn)) * wide + vec2(rise * 1.7 + 11.0, rise * 0.6 + 5.0)); }
void main() {
  float t = vTube.y, fast = uClock * uSpin * 2.4;
  float coil = vTube.x + fast + t * 11.0;
  float broad = wound(coil, t * 5.0, 1.5), fine = wound(coil * 1.0 + 1.3 + t * 9.0, t * 16.0 - uClock * 0.6, 3.4);
  float band = broad * 0.62 + fine * 0.38;
  vec3 look = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vec3(look.x, 0.0, look.z)), vOut));
  float side = dot(vOut, normalize(vec3(-0.845, 0.0, 0.535))) * 0.5 + 0.5;
  vec3 c = mix(uLow, uHigh, smoothstep(0.34, 0.42, band) * 0.4 + smoothstep(0.52, 0.60, band) * 0.6);
  c *= mix(0.62, 1.18, smoothstep(0.15, 0.85, side + (fine - 0.5) * 0.3)) * (uSunTint + 0.35);
  float edge = facing + (fine - 0.5) * 0.55;
  float solid = uLayer > 1.0 ? smoothstep(0.35, 0.95, edge) * smoothstep(0.48, 0.62, band) * 0.42 : smoothstep(0.06, 0.42, edge) * 0.97;
  if (uCut.y > 0.0) solid *= smoothstep(uCut.y * 0.7, uCut.y, abs(t - uCut.x - dot(vOut.xz, uCut.zw)) + (fine - 0.5) * min(0.06, uCut.y * 0.6));
  // It lets itself down out of the cloud.
  float down = smoothstep(0.0, 0.14, uGrown * 1.2 - (1.0 - t) + (broad - 0.5) * 0.12);
  c = mix(c, uRoof, smoothstep(0.55, 1.0, t) * 0.9);
  gl_FragColor = vec4(inFog(c, vWorld), solid * down * smoothstep(1.0, 0.80, t + (broad - 0.5) * 0.12));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LOOSE_VERTEX = `
${AT}
attribute vec4 aSpot; // three random numbers; 1 for dust, 0 for debris
uniform float uSpin;
varying vec2 vAt;
varying vec3 vWorld;
varying vec3 vWhat; // dust, seed, how thick
void main() {
  float dust = aSpot.w, own = aSpot.x, s = own * 6.2832;
  float climb = fract(aSpot.y + uClock * (dust > 0.5 ? 0.10 : 0.07) * (0.6 + 0.8 * own));
  float t = climb * (dust > 0.5 ? 0.17 : 0.62);
  vec4 ring = ringAt(t);
  float out1 = dust > 0.5 ? ring.w * (0.8 + 3.0 * aSpot.z * (0.35 + climb)) : ring.w * (1.05 + 1.5 * aSpot.z) + 0.6;
  float turn = s * 3.0 - uClock * uSpin * (dust > 0.5 ? 1.8 : 2.6) * (0.7 + 0.6 * own);
  vec3 at = ring.xyz + vec3(cos(turn), 0.0, sin(turn)) * out1;
  float there = smoothstep(0.80, 1.0, uGrown) * (1.0 - smoothstep(0.1, 0.5, uCut.y));
  float size = dust > 0.5 ? (3.2 + 4.5 * aSpot.z) * (0.45 + 0.8 * climb) : 0.22 + 0.55 * own * own;
  float roll = dust > 0.5 ? s + turn * 0.3 : uClock * (3.0 + 4.0 * own) + s;
  vec2 q = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * (position.xy * vec2(dust > 0.5 ? 1.0 : 0.45, 1.0));
  vec4 view = viewMatrix * vec4(at, 1.0);
  view.xy += q * size * there;
  vAt = position.xy * 2.0; vWorld = at;
  // Close by, dust would only be a grey veil before the eyes.
  vWhat = vec3(dust, own, there * smoothstep(0.0, 0.18, climb) * smoothstep(1.0, 0.45, climb) * mix(1.0, smoothstep(5.0, 24.0, -view.z), dust));
  gl_Position = projectionMatrix * view;
}`;
const LOOSE_FRAGMENT = `
${NOISE}
${FOG}
uniform vec3 uDust;
uniform vec3 uSunTint;
varying vec2 vAt;
varying vec3 vWorld;
varying vec3 vWhat;
void main() {
  float d = length(vAt);
  if (vWhat.x > 0.5) {
    float puff = noise2(vAt * 2.1 + vWhat.y * 40.0) * 0.65 + noise2(vAt * 5.0 + vWhat.y * 70.0) * 0.35, body = 1.0 - d + (puff - 0.5) * 0.7;
    float a = smoothstep(0.05, 0.42, body) * 0.55 * vWhat.z * smoothstep(1.0, 0.8, d);
    if (a < 0.004) discard;
    gl_FragColor = vec4(inFog(uDust * (0.72 + 0.5 * puff + 0.18 * vAt.y) * (uSunTint + 0.3), vWorld), a);
  } else {
    if (d > 0.9) discard;
    gl_FragColor = vec4(inFog(mix(vec3(0.045, 0.040, 0.034), vec3(0.10, 0.13, 0.05), vWhat.y), vWorld), min(1.0, vWhat.z * 2.0));
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class TornadoView {
  readonly object = new Group();
  private readonly settings: Tornado;
  /** The middle of the funnel and how far it is to its side, from the foot up. */
  readonly rings = Array.from({ length: RINGS + 1 }, () => new Vector4());
  private readonly grown = { value: 0 };
  private readonly clock = { value: 0 };
  private readonly gap = { value: new Vector4() };
  /** Seconds since the last cut, and whether that one goes right through. */
  private since = 99;
  private through = false;
  /** How wide it is against its own width, now and soon. */
  private wide = 1;
  private wideGoal = 1;

  constructor(settings: Tornado) {
    this.settings = settings;
    const shared = { uRings: { value: this.rings }, uGrown: this.grown, uClock: this.clock, uCut: this.gap, uSpin: { value: settings.spin }, uSunTint: air.uSunTint, ...weather };

    const tube: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= SIDES; k++) {
      tube.push((k / SIDES) * Math.PI * 2, i / RINGS);
      if (i < RINGS && k < SIDES) {
        const a = i * (SIDES + 1) + k;
        index.push(a, a + 1, a + SIDES + 1, a + 1, a + SIDES + 2, a + SIDES + 1);
      }
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array((tube.length / 2) * 3), 3));
    shape.setAttribute('aTube', new BufferAttribute(new Float32Array(tube), 2));
    shape.setIndex(index);
    [1, 1.4].forEach((layer, i) => {
      const funnel = new Mesh(shape, new ShaderMaterial({
        uniforms: { ...shared, uLayer: { value: layer }, uLow: { value: new Color(settings.colors[0]) }, uHigh: { value: new Color(settings.colors[1]) }, uRoof: { value: roof.dark } },
        vertexShader: FUNNEL_VERTEX, fragmentShader: FUNNEL_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
      }));
      funnel.frustumCulled = false;
      funnel.renderOrder = 2 + i * 2;
      this.object.add(funnel);
    });

    const puffs = 70;
    const card = new PlaneGeometry(1, 1);
    const spots = new Float32Array((puffs + settings.debris) * 4);
    for (let i = 0; i < spots.length / 4; i++) spots.set([Math.random(), Math.random(), Math.random(), i < puffs ? 1 : 0], i * 4);
    card.setAttribute('aSpot', new InstancedBufferAttribute(spots, 4));
    const loose = new InstancedMesh(card, new ShaderMaterial({ uniforms: { ...shared, uDust: { value: new Color(settings.dust ?? '#B9A98A') } }, vertexShader: LOOSE_VERTEX, fragmentShader: LOOSE_FRAGMENT, transparent: true, depthWrite: false }), spots.length / 4);
    loose.frustumCulled = false;
    loose.renderOrder = 3;
    this.object.add(loose);
    this.object.name = 'Tornado';
    this.object.visible = false;
  }

  /** A cut at a height in metres above its foot, slanting up toward x and z. One that goes `through` parts it for good; any other closes again and leaves it `wide` as before. */
  cut(height: number, slant: { x: number; z: number }, through: boolean, wide: number): void {
    this.gap.value.set(height / this.settings.height, 0.001, slant.x / this.settings.height, slant.z / this.settings.height);
    this.since = 0;
    this.through = through;
    this.wideGoal = wide;
  }

  /** Whole again. */
  mend(): void {
    this.since = 99;
    this.through = false;
    this.wide = this.wideGoal = 1;
    this.gap.value.y = 0;
  }

  /** Whether the last cut has parted it altogether. */
  get gone(): boolean {
    return this.through && this.gap.value.y >= 1.45;
  }

  /** `grown` runs from 0, nothing, to 1, when it touches the ground. */
  update(dt: number, grown: number): void {
    this.object.visible = grown > 0.02;
    if (!this.object.visible) return;
    this.clock.value += dt;
    if (this.since < 90) {
      this.since += dt;
      const t = this.since;
      // Parted: the halves draw back from the cut, slowly at first. Wounded: a gash that opens at once and closes.
      this.gap.value.y = this.through ? 0.03 + 0.12 * Math.min(1, t / 0.12) + 1.35 * Math.min(1, Math.max(0, t - 0.1) / 1.1) ** 1.6 : 0.075 * Math.min(1, t / 0.06) * Math.max(0, 1 - Math.max(0, t - 0.25) / 0.9);
      if (!this.through && t > 1.3) {
        this.since = 99;
        this.gap.value.y = 0;
      }
    }
    if (this.wide !== this.wideGoal) this.wide += (this.wideGoal - this.wide) * (1 - Math.exp(-dt * 3));
    this.grown.value = grown;
    const seconds = this.clock.value;
    const { height } = this.settings;
    const foot = tornadoAt(seconds, this.settings);
    const ground = landHeight(foot.x, foot.z);
    this.rings.forEach((ring, i) => {
      const t = i / RINGS;
      const bend = funnelBend(t, seconds);
      ring.set(foot.x + bend.x * height, ground - 0.5 + t * height, foot.z + bend.z * height, funnelWidth(t, this.settings) * this.wide);
    });
  }

  /** Where its foot is, for the sound. */
  foot(out: Vector3): Vector3 {
    return out.set(this.rings[0].x, this.rings[0].y, this.rings[0].z);
  }
}
