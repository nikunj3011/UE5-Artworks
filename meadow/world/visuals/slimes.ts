import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Euler, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { AIR, air, weather } from '../../game/src/field/air';
import { NOISE } from '../../game/src/field/wave';
import type { Slime } from '../logic/slimes';
import type { FeatherLevel } from '../logic/types';
import type { Loaded } from './model';

const DROPS = 220;

/** Jelly: light gathers in it from below, its rim is pale, and it has a wet highlight. */
const VERTEX = `
#include <common>
#include <shadowmap_pars_vertex>
attribute float aPart; // 0 body, 1 eyes, 2 glints
attribute vec4 aLook; // colour, and a number of its own
uniform float uClock;
varying vec3 vPlace;
varying vec3 vFace;
varying vec3 vTint;
varying float vPart;
varying float vHigh;
void main() {
  vec3 p = position;
  // It wobbles, most in the middle.
  float wave = sin(uClock * 7.0 + aLook.w * 40.0 + p.y * 5.0) * 0.022 * sin(clamp(p.y, 0.0, 1.0) * 3.1416);
  p.xz *= 1.0 + wave;
  vPlace = (modelMatrix * vec4(p, 1.0)).xyz;
  vFace = normalize(mat3(modelMatrix) * normal);
  vTint = aLook.rgb; vPart = aPart; vHigh = position.y;
  vec3 transformedNormal = normalize((viewMatrix * vec4(vFace, 0.0)).xyz);
  vec4 mvPosition = viewMatrix * vec4(vPlace, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
}`;
const FRAGMENT = `
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${AIR}
varying vec3 vPlace;
varying vec3 vFace;
varying vec3 vTint;
varying float vPart;
varying float vHigh;
void main() {
  vec3 up = normalize(vFace), look = normalize(cameraPosition - vPlace);
  float light = getShadowMask() * smoothstep(-0.25, 0.75, dot(up, uSun)), facing = max(0.0, dot(up, look));
  vec3 c;
  if (vPart > 1.5) c = vec3(1.1) * uDay;
  else if (vPart > 0.5) c = sunlit(vec3(0.012, 0.009, 0.018), light);
  else {
    vec3 deep = vTint * vTint * 0.9, pale = mix(vTint, vec3(1.0), 0.45);
    c = sunlit(mix(deep, vTint, smoothstep(0.0, 0.85, facing * 0.55 + vHigh * 0.55)), light);
    // Light that went through it comes out at the foot and at the rim.
    c += vTint * uSunTint * (0.30 * (1.0 - vHigh) + 0.12);
    c = mix(c, pale * (uSunTint * 0.7 + 0.2), pow(1.0 - facing, 2.6) * 0.75);
    float wet = pow(max(0.0, dot(up, normalize(look + uSun))), 60.0) + smoothstep(0.93, 0.97, dot(up, normalize(look + vec3(-0.35, 0.75, 0.0)))) * 0.55;
    c += vec3(1.0, 0.98, 0.92) * wet * uDay;
  }
  gl_FragColor = vec4(inHaze(c, vPlace), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** One shape out of the parts of the file, each marked with a number. */
function joined({ object }: Loaded): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const spot = new Vector3();
  object.updateMatrixWorld(true);
  object.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const shape = (mesh.geometry as BufferGeometry).clone().applyMatrix4(mesh.matrixWorld);
    const at = shape.getAttribute('position');
    const way = shape.getAttribute('normal');
    const first = position.length / 3;
    const which = ['Body', 'Eyes', 'Glints'].indexOf(mesh.name);
    for (let i = 0; i < at.count; i++) {
      position.push(...spot.fromBufferAttribute(at, i).toArray());
      normal.push(...spot.fromBufferAttribute(way, i).toArray());
      part.push(Math.max(0, which));
    }
    const order = shape.index;
    for (let i = 0; i < (order?.count ?? at.count); i++) index.push(first + (order ? order.getX(i) : i));
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  shape.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1));
  shape.setIndex(index);
  return shape;
}

interface Drop { at: Vector3; go: Vector3; size: number; left: number; shade: number }

/** All slimes in one go, and the drops they burst into. */
export class SlimesView {
  readonly object = new Group();
  private readonly bodies: InstancedMesh;
  private readonly drops: InstancedMesh;
  private readonly looks: InstancedBufferAttribute;
  private readonly dropLooks: InstancedBufferAttribute;
  private readonly shades: Color[];
  private readonly flying: Drop[] = [];
  private readonly clock = { value: 0 };
  private readonly put = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly spin = new Euler();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly ground: (x: number, z: number) => number;

  constructor(loaded: Loaded, { most, colors }: FeatherLevel['slimes'], ground: (x: number, z: number) => number) {
    this.ground = ground;
    this.shades = colors.map((color) => new Color(color));
    const jelly = () => new ShaderMaterial({
      uniforms: { uClock: this.clock, uSun: air.uSun, uSunTint: air.uSunTint, uShade: air.uShade, uHaze: air.uHaze, ...weather }, lights: true, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    });
    const make = (shape: BufferGeometry, many: number, name: string): [InstancedMesh, InstancedBufferAttribute] => {
      const looks = new InstancedBufferAttribute(new Float32Array(many * 4), 4);
      shape.setAttribute('aLook', looks);
      const mesh = new InstancedMesh(shape, jelly(), many);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.name = name;
      this.object.add(mesh);
      return [mesh, looks];
    };
    [this.bodies, this.looks] = make(joined(loaded), most + 4, 'Slimes');
    this.bodies.castShadow = this.bodies.receiveShadow = true;
    const ball = new IcosahedronGeometry(1, 1);
    ball.setAttribute('aPart', new BufferAttribute(new Float32Array(ball.getAttribute('position').count), 1));
    [this.drops, this.dropLooks] = make(ball, DROPS, 'Slime drops');
  }

  /** It bursts here. `push`: which way the drops fly, x and z in metres a second. */
  burst(x: number, y: number, z: number, size: number, shade: number, pushX: number, pushZ: number): void {
    for (let i = 0; i < 16; i++) {
      if (this.flying.length >= DROPS) this.flying.shift();
      const way = Math.random() * Math.PI * 2;
      const fast = 1.5 + 4 * Math.random();
      this.flying.push({
        at: new Vector3(x + Math.cos(way) * size * 0.3, y + size * (0.2 + 0.6 * Math.random()), z + Math.sin(way) * size * 0.3),
        go: new Vector3(Math.cos(way) * fast + pushX, 2 + 5 * Math.random(), Math.sin(way) * fast + pushZ), size: size * (0.05 + 0.13 * Math.random() ** 2), left: 0.8 + 0.7 * Math.random(), shade,
      });
    }
  }

  update(dt: number, slimes: Slime[]): void {
    this.clock.value += dt;
    const { put, turn, spin, at, size, looks, dropLooks } = this;
    slimes.forEach((slime, i) => {
      const { jumper, flat, blown, age, swallowed } = slime;
      // Long in a jump, flat after it, and out of the ground at first.
      const rise = Math.min(1, age / 0.7);
      const long = Math.max(-0.25, Math.min(0.35, Math.abs(jumper.stands ? 0 : jumper.rising) * 0.035)) - 0.42 * Math.sin(flat * Math.PI) * flat;
      const tall = slime.size * (1 + long) * rise * (2 - rise);
      const wide = slime.size * (1 - long * 0.5) * Math.min(1, rise * 1.4);
      size.set(wide, tall, wide);
      if (swallowed >= 0) {
        // Drawn out long and thin, and ever smaller.
        const left = Math.max(0.02, 1 - Math.min(1, swallowed));
        size.set(wide * left ** 1.5, tall * (1 + 1.5 * (1 - left)) * left ** 0.7, wide * left ** 1.5);
      }
      // Blown away, it tumbles.
      spin.set(blown > 0 ? blown * 11 : swallowed > 0 ? swallowed * 1.3 : 0, slime.turn, blown > 0 ? blown * 7 : 0, 'YXZ');
      put.compose(at.set(slime.x, jumper.feet, slime.z), turn.setFromEuler(spin), size);
      this.bodies.setMatrixAt(i, put);
      const { r, g, b } = this.shades[slime.shade];
      looks.setXYZW(i, r, g, b, (slime.size * 7.31) % 1);
    });
    this.bodies.count = slimes.length;
    this.bodies.instanceMatrix.needsUpdate = looks.needsUpdate = true;

    for (let i = this.flying.length - 1; i >= 0; i--) {
      const drop = this.flying[i];
      drop.left -= dt;
      if (drop.left <= 0) {
        this.flying.splice(i, 1);
        continue;
      }
      drop.go.y -= 15 * dt;
      drop.at.addScaledVector(drop.go, dt);
      const floor = this.ground(drop.at.x, drop.at.z) + drop.size * 0.4;
      if (drop.at.y < floor) {
        drop.at.y = floor;
        drop.go.set(0, 0, 0);
      }
    }
    this.flying.forEach(({ at: spot, go, size: thick, left, shade }, i) => {
      const lies = go.lengthSq() === 0;
      const k = thick * Math.min(1, left * 3);
      put.compose(spot, turn.identity(), size.set(k * (lies ? 1.6 : 1), k * (lies ? 0.45 : 1.15), k * (lies ? 1.6 : 1)));
      this.drops.setMatrixAt(i, put);
      const { r, g, b } = this.shades[shade];
      dropLooks.setXYZW(i, r, g, b, (i * 0.37) % 1);
    });
    this.drops.count = this.flying.length;
    this.drops.instanceMatrix.needsUpdate = dropLooks.needsUpdate = true;
  }

  clear(): void {
    this.flying.length = 0;
  }
}

/** The orbs that enchant the blade: a core of moving light, two rings about it, and a glow. */
export class OrbsView {
  readonly object = new Group();
  private readonly orbs: { orb: Group; rings: Mesh[]; halo: Mesh; y: number }[];
  private readonly clock = { value: 0 };

  constructor({ at, color }: FeatherLevel['power']) {
    const paint = (vertex: string, fragment: string) => new ShaderMaterial({
      uniforms: { uClock: this.clock, uGlow: { value: new Color(color) } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: `varying vec2 vAt; varying vec3 vFace; varying vec3 vLook; varying vec3 vOwn; void main() { vAt = uv; vOwn = position; vec4 at = modelMatrix * vec4(position, 1.0); vFace = mat3(modelMatrix) * normal; vLook = cameraPosition - at.xyz; ${vertex} gl_Position = projectionMatrix * viewMatrix * at; }`,
      fragmentShader: `${NOISE}\nuniform float uClock; uniform vec3 uGlow; varying vec2 vAt; varying vec3 vFace; varying vec3 vLook; varying vec3 vOwn;\nvoid main() { vec3 c = uGlow; float a = 0.0; ${fragment} gl_FragColor = vec4(c, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    });
    const core = paint('', 'float f = abs(dot(normalize(vFace), normalize(vLook))), n = noise2(vOwn.xy * 9.0 + uClock * 1.3) * 0.6 + noise2(vOwn.zy * 17.0 - uClock * 1.9) * 0.4; c = mix(uGlow, vec3(1.4), smoothstep(0.55, 0.8, n) * f); a = 0.35 + 0.75 * smoothstep(0.35, 0.7, n) + pow(1.0 - f, 2.0) * 0.6;');
    const ring = paint('', 'float d = length(vAt * 2.0 - 1.0); a = smoothstep(0.90, 0.94, d) * smoothstep(1.0, 0.97, d);');
    const glow = paint('', 'float d = length(vAt * 2.0 - 1.0); a = pow(max(0.0, 1.0 - d), 2.4) * (0.55 + 0.1 * sin(uClock * 3.0));');
    this.orbs = at.map(([x, y, z]) => {
      const orb = new Group();
      const rings = [0, 1].map(() => new Mesh(new PlaneGeometry(1.15, 1.15), ring));
      const halo = new Mesh(new PlaneGeometry(2.6, 2.6), glow);
      orb.add(new Mesh(new IcosahedronGeometry(0.27, 3), core), ...rings, halo);
      for (const part of orb.children) part.renderOrder = 6;
      orb.position.set(x, y, z);
      this.object.add(orb);
      return { orb, rings, halo, y };
    });
    this.object.name = 'Orbs';
  }

  update(dt: number, rest: number[], eye: Vector3): void {
    this.clock.value += dt;
    const t = this.clock.value;
    this.orbs.forEach(({ orb, rings, halo, y }, i) => {
      orb.visible = rest[i] <= 0;
      if (!orb.visible) return;
      orb.position.y = y + Math.sin(t * 1.6 + i * 2) * 0.12;
      rings[0].rotation.set(t * 1.1, t * 0.7, 0);
      rings[1].rotation.set(1.2 - t * 0.8, 0, t * 1.3);
      halo.lookAt(eye);
    });
  }
}
