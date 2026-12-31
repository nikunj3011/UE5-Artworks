import { AdditiveBlending, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE } from '../../game/src/field/wave';
import type { FeatherLevel } from '../logic/types';

/** How many times its own radius a black hole is drawn wide to each side, with its disc and glow. */
const ROOM = 4.4;

/** One black hole of `size` metres from its middle to the rim of the ball. `much`, 0 to 1, lets it grow. Belongs on a card 2 wide. */
export function paintHole(clock: { value: number }, much: { value: number }, own: number, glow: string, size: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uClock: clock, uMuch: much, uOwn: { value: own }, uGlow: { value: new Color(glow) }, uRadius: { value: size } },
    vertexShader: `
uniform float uRadius;
uniform float uMuch;
varying vec2 vAt;
void main() {
  vAt = position.xy * ${ROOM.toFixed(1)};
  // Flat before the eye, whichever way the blade is turned.
  vec4 at = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  at.xy += vAt * uRadius * uMuch;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `
${NOISE}
uniform float uClock;
uniform float uOwn;
uniform vec3 uGlow;
varying vec2 vAt;
/** The glowing disc at a spot of the picture, seen aslant. */
float disc(vec2 p) {
  vec2 q = vec2(p.x, p.y / 0.27); float d = length(q), a = atan(q.y, q.x);
  // It turns faster the closer it is, and its near side comes toward one and is brighter.
  float turn = a + uClock * (9.0 / max(d, 1.0)) + uOwn, swirl = noise2(vec2(cos(turn), sin(turn)) * d * 1.5 + 7.0) * 0.65 + noise2(vec2(cos(turn), sin(turn)) * d * 4.0) * 0.35;
  return smoothstep(1.25, 1.55, d) * smoothstep(3.9, 1.7, d) * (0.35 + 1.3 * smoothstep(0.3, 0.75, swirl)) * (1.0 + 0.55 * cos(a));
}
void main() {
  float lean = 0.45 * sin(uClock * 0.7 + uOwn), c0 = cos(lean + uOwn), s0 = sin(lean + uOwn), r = length(vAt);
  vec2 p = mat2(c0, s0, -s0, c0) * vAt;
  float ball = 1.0 - smoothstep(0.94, 1.02, r), front = step(p.y, 0.0);
  float ring = exp(-(r - 1.13) * (r - 1.13) / 0.005625) * 1.5;
  // Light from the far side of the disc is bent up over the ball.
  float arc = exp(-(r - 1.42) * (r - 1.42) / 0.0256) * smoothstep(-0.2, 0.8, p.y) * 0.8;
  float seen = disc(p) * mix(1.0 - ball, 1.0, front), halo = exp(-r * 1.1) * 0.32 * (1.0 - ball);
  float light = seen * 1.25 + (ring + arc) * (1.0 - ball * 0.9) + halo;
  vec3 c = mix(uGlow, vec3(1.35, 1.28, 1.2), smoothstep(0.7, 1.9, light)) * light;
  float edge = smoothstep(${ROOM.toFixed(1)}, ${(ROOM * 0.75).toFixed(1)}, r);
  // The light is laid over what lies behind; only the ball hides it.
  gl_FragColor = vec4(c * edge, ball * (1.0 - front * clamp(seen, 0.0, 1.0)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
  });
}

/** A tiny one of a swarm: how it goes round, each in a way of its own. */
interface Tiny { hole: Mesh; turn: number; fast: number; tilt: number; wide: number }

/** So many tiny black holes. */
function swarm(count: number, size: number, glow: string, clock: { value: number }, much: { value: number }): Tiny[] {
  const card = new PlaneGeometry(2, 2);
  return Array.from({ length: count }, (_, i) => {
    // Spread evenly without a pattern that shows.
    const lot = (n: number) => (i * n + 0.5 * n) % 1;
    const hole = new Mesh(card, paintHole(clock, much, i * 2.3, glow, size * (0.65 + 0.7 * lot(0.618))));
    hole.frustumCulled = false;
    hole.renderOrder = 9;
    return { hole, turn: lot(0.618) * Math.PI * 2, fast: (0.6 + 0.8 * lot(0.414)) * (i % 3 === 0 ? -1 : 1), tilt: (lot(0.732) - 0.5) * 2, wide: lot(0.236) };
  });
}

/**
 * Small black holes that circle the blade while it is enchanted. Each always faces the eye: a black ball, a thin ring of light bent round it,
 * and a glowing disc that swirls about it, in front of the ball below and behind it above.
 */
export class HolesView {
  readonly object = new Group();
  private readonly holes: { hole: Mesh; much: { value: number } }[];
  private readonly clock = { value: 0 };
  private readonly much = { value: 0 };
  private readonly shell: Mesh;
  private readonly tiny: Tiny[];
  private readonly length: number;
  private readonly settings: FeatherLevel['power']['holes'];

  /** They circle something `length` metres long that points up from here. */
  constructor({ holes, field, color }: FeatherLevel['power'], length: number) {
    this.settings = holes;
    this.length = length;
    const card = new PlaneGeometry(2, 2);
    this.holes = Array.from({ length: holes.count }, (_, i) => {
      const much = { value: 0 };
      const hole = new Mesh(card, paintHole(this.clock, much, i * 1.7, holes.glow, holes.size));
      hole.frustumCulled = false;
      hole.renderOrder = 8;
      this.object.add(hole);
      return { hole, much };
    });
    // Their field: a long shell round the blade, with all of them inside it.
    this.shell = new Mesh(new SphereGeometry(1, 40, 28), new ShaderMaterial({
      uniforms: { uClock: this.clock, uMuch: this.much, uTint: { value: new Color(color) }, uGlow: { value: new Color(holes.glow) }, uStrength: { value: field.strength } },
      vertexShader: 'varying vec3 vOwn; varying vec3 vFace; varying vec3 vLook; void main() { vOwn = position; vec4 at = modelViewMatrix * vec4(position, 1.0); vFace = normalMatrix * normal; vLook = -at.xyz; gl_Position = projectionMatrix * at; }',
      fragmentShader: `
${NOISE}
uniform float uClock; uniform float uMuch; uniform float uStrength; uniform vec3 uTint; uniform vec3 uGlow; varying vec3 vOwn; varying vec3 vFace; varying vec3 vLook;
/** Thin lines, one for every whole number. */
float line(float x, float thin) { float d = abs(fract(x) - 0.5) * 2.0; return smoothstep(1.0 - thin, 1.0, d); }
void main() {
  float facing = abs(dot(normalize(vFace), normalize(vLook))), a = atan(vOwn.z, vOwn.x) / 6.2832;
  // Lines of the field: rings that sink toward the middle, and threads that wind about it, both bent by the gravity.
  float bend = 0.10 * sin(a * 18.85 + uClock * 1.7) * (1.0 - vOwn.y * vOwn.y), depth = sign(vOwn.y) * pow(abs(vOwn.y), 0.7);
  float rings = line(abs(depth + bend) * 5.0 + uClock * 0.5, 0.10), threads = line(a * 9.0 + vOwn.y * 1.1 - uClock * 0.35, 0.09);
  float mist = noise2(vec2(a * 14.0 + uClock * 0.6, vOwn.y * 4.0 - uClock * 0.9));
  float rim = pow(1.0 - facing, 2.6), light = rim * 0.75 + (rings * 0.5 + threads * 0.35) * (0.25 + 0.75 * (1.0 - facing)) + smoothstep(0.55, 0.9, mist) * 0.14;
  gl_FragColor = vec4(mix(uTint, uGlow, smoothstep(0.35, 0.8, mist) * 0.6), light * uStrength * uMuch);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    }));
    this.shell.frustumCulled = false;
    this.shell.renderOrder = 7;
    this.object.add(this.shell);
    // Tiny ones all round the field.
    this.tiny = swarm(holes.tiny, holes.tinySize, holes.glow, this.clock, this.much);
    this.object.add(...this.tiny.map(({ hole }) => hole));
    this.object.name = 'Black holes';
    this.object.visible = false;
  }

  /** `much`, 0 to 1: how far the blade is enchanted. */
  update(dt: number, much: number): void {
    this.object.visible = much > 0;
    if (!this.object.visible) return;
    this.clock.value += dt;
    const t = this.clock.value;
    const { count, speed, away, size } = this.settings;
    this.much.value = much;
    // It breathes a little, and is always wide enough for the holes.
    const breath = 1 + 0.035 * Math.sin(t * 2.2);
    const wide1 = (away * 1.25 + size * 2.4) * breath * (0.4 + 0.6 * much);
    this.shell.scale.set(wide1, this.length * 0.42 * breath, wide1);
    this.shell.position.set(0, this.length * 0.67, 0);
    for (const { hole, turn, fast, tilt, wide } of this.tiny) {
      // Each skims over the shell on a path of its own, a little outside of it.
      const round = turn + t * fast * speed * 0.8;
      const up = Math.max(-0.95, Math.min(0.95, tilt * 0.8 + 0.22 * Math.sin(round * 1.6 + turn)));
      const out1 = Math.sqrt(1 - up * up) * wide1 * (1.06 + 0.22 * wide);
      hole.position.set(Math.cos(round) * out1, this.length * (0.67 + 0.45 * up), Math.sin(round) * out1);
    }
    this.holes.forEach(({ hole, much: own }, i) => {
      // One after the other they spring out of the steel, and fall back into it at the end.
      const out = Math.max(0, Math.min(1, much * 1.6 - (0.6 * i) / count));
      own.value = out * (2 - out);
      const turn = t * speed * (1 + 0.13 * i) + (i / count) * Math.PI * 2;
      const wide = away * own.value * (1 + 0.18 * Math.sin(t * 1.9 + i * 2.3));
      // Spread along the blade, each climbing and sinking a little.
      const high = this.length * (0.42 + (0.46 * (i + 0.5)) / count) + 0.05 * Math.sin(t * 1.3 + i * 1.9);
      hole.position.set(Math.cos(turn) * wide, high, Math.sin(turn) * wide);
    });
  }
}

/** How far the gravity reaches, drawn on the ground round the visitor: arms of light that wind inward. */
export class FieldView {
  readonly object = new Group();
  private readonly ring: Mesh;
  private readonly tiny: Tiny[];
  private readonly reach: number;
  private readonly clock = { value: 0 };
  private readonly much = { value: 0 };

  constructor({ field, holes, color }: FeatherLevel['power']) {
    this.reach = field.reach;
    this.ring = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      uniforms: { uClock: this.clock, uMuch: this.much, uTint: { value: new Color(color) }, uStrength: { value: field.strength } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
${NOISE}
uniform float uClock; uniform float uMuch; uniform float uStrength; uniform vec3 uTint; varying vec2 vAt;
void main() {
  float d = length(vAt), a = atan(vAt.y, vAt.x);
  float wind = a + 2.6 * log(max(d, 0.05)) - uClock * 1.6, arms = pow(0.5 + 0.5 * sin(wind * 5.0), 5.0), rush = smoothstep(0.45, 0.8, noise2(vec2(wind * 3.0, d * 7.0 + uClock * 2.4)));
  float light = (arms * 0.35 + rush * 0.22) * smoothstep(0.16, 0.45, d) * smoothstep(1.0, 0.75, d) + exp(-(d - 0.965) * (d - 0.965) / 0.000144) * 0.8;
  gl_FragColor = vec4(uTint, light * uStrength * uMuch);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    }));
    this.ring.scale.set(field.reach, 1, field.reach);
    this.ring.renderOrder = 4;
    this.ring.frustumCulled = false;
    // Its rim is surrounded as well, by ones that are larger because they are farther off.
    this.tiny = swarm(holes.rim, holes.rimSize, holes.glow, this.clock, this.much);
    this.object.add(this.ring, ...this.tiny.map(({ hole }) => hole));
    this.object.name = 'Gravity field';
    this.object.visible = false;
  }

  update(dt: number, much: number, x: number, y: number, z: number): void {
    this.object.visible = much > 0.01;
    if (!this.object.visible) return;
    this.clock.value += dt;
    this.much.value = much;
    this.object.position.set(x, y, z);
    const t = this.clock.value;
    for (const { hole, turn, fast, tilt, wide } of this.tiny) {
      const round = turn + t * fast * 0.55;
      const out1 = this.reach * (0.9 + 0.16 * wide);
      hole.position.set(Math.cos(round) * out1, 0.95 + 0.55 * tilt + 0.18 * Math.sin(t * 1.4 + turn * 3), Math.sin(round) * out1);
    }
  }
}
