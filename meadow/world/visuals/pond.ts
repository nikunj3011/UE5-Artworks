import { BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, Group, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { assets } from 'clay';
import { AIR } from '../../game/src/field/air';
import { SWAY } from '../../game/src/field/foliage';
import { breeze } from '../../game/src/field/grass';
import { LEVEL, POND_AT, pondAt, type Pond } from '../../game/src/field/pond';
import { TREES } from '../../game/src/field/plan';
import { CLOUDS } from '../../game/src/field/scenery';
import { dome, roof } from '../../game/src/field/sky';
import { NOISE } from '../../game/src/field/wave';
import { air } from '../../game/src/field/air';
import type { PondSettings } from '../logic/types';

const WATER_VERTEX = `
varying vec3 vWorld;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  // The net of the ground is coarser than the shore, so the water is drawn as if it lay a hand's breadth nearer.
  vec4 near = projectionMatrix * viewMatrix * vec4(vWorld + normalize(cameraPosition - vWorld) * 0.16, 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
}`;
/** Painted water: the sky, its clouds and the crowns of the trees upside down in it, thin bright lines along the shore, rings of rain, and ice. */
const WATER_FRAGMENT = `
${NOISE}
${AIR}
${POND_AT}
uniform float uTime;
uniform float uBlow;
uniform float uRain;
uniform float uWaves;
uniform float uReach;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uIce;
uniform vec3 uZenith;
uniform vec3 uMiddle;
uniform vec3 uMist;
uniform vec3 uDark;
uniform vec3 uPale;
uniform sampler2D uClouds;
uniform vec4 uCrowns[${TREES.length}];
uniform vec3 uLeaves[${TREES.length}];
varying vec3 vWorld;
float swell(vec2 p) {
  float t = uTime;
  return noise2(p * 1.7 + vec2(t * 0.35, t * 0.14)) * 0.55 + noise2(p * 3.9 - vec2(t * 0.30, t * -0.22)) * 0.30 + noise2(p * 8.5 + vec2(t * 0.5, -t * 0.4)) * 0.15;
}
/** Rings where drops fall: how high, and which way they lean. */
vec3 rings(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 1.9 : 2.7) + float(k) * 7.3, cell = floor(q); float t = uTime * 1.25 + hash1(cell + 3.0) * 9.0, turn = floor(t), age = t - turn;
    if (hash1(cell + turn * 1.7) > uRain * 0.95) continue;
    vec2 off = fract(q) - 0.3 - 0.4 * hash2(cell + turn * 3.1); float d = length(off), at = (d - age * 0.42) * 24.0, w = exp(-at * at) * (1.0 - age);
    sum += vec3(off / max(d, 0.001) * w, w);
  }
  return sum;
}
vec3 skyIn(vec3 r) {
  float up = max(r.y, 0.0);
  vec3 c = mix(uZenith, uMiddle, exp(-up * 2.8));
  c = mix(c, uMist, exp(-up * 5.2) * 0.95);
  float az = atan(r.x, -r.z) + ${CLOUDS.toFixed(4)}, el = asin(clamp(r.y, -1.0, 1.0));
  if (az > 3.14159265) az -= 6.2831853;
  if (az < -3.14159265) az += 6.2831853;
  float back = step(1.5708, abs(az));
  vec4 t = textureLod(uClouds, vec2((az - back * sign(az) * 3.14159265) / 3.17649924 + 0.5, (el * 57.29578 + 1.0) / 48.0), 1.5);
  vec2 cloud = mix(t.rg, t.ba, back);
  c = mix(c, mix(vec3(0.46, 0.64, 0.86), vec3(1.10, 1.11, 1.08), smoothstep(0.35, 0.80, cloud.x)) * uDay, smoothstep(0.15, 0.85, cloud.y) * smoothstep(0.84, 0.70, el));
  c = mix(c, mix(uDark, uPale, 0.6), uGloom.x);
  // The hills all round, and then the crowns.
  float ridge = up - 0.10 - 0.05 * sin(az * 3.0 + 1.0) - 0.02 * sin(az * 11.0);
  c = mix(c, inHaze(sunlit(vec3(0.24, 0.44, 0.12), 0.35), vWorld + r * 70.0), smoothstep(0.015, -0.015, ridge));
  float nearest = 1e6;
  for (int i = 0; i < ${TREES.length}; i++) {
    vec3 to = uCrowns[i].xyz - vWorld; float s = dot(to, r); if (s < 0.0) continue;
    float miss = length(to - r * s), ragged = uCrowns[i].w * (0.94 + 0.24 * (noise2(vec2(az * 26.0, el * 26.0) + float(i) * 9.0) - 0.5));
    float k = smoothstep(ragged, ragged * 0.95, miss);
    // Below the crown its trunk.
    vec2 flat1 = to.xz - r.xz * (length(to.xz) / max(length(r.xz), 0.001)); float high = r.y * length(to.xz) / max(length(r.xz), 0.001);
    float trunk = smoothstep(0.42, 0.34, length(flat1)) * step(high, to.y);
    if (max(k, trunk) > 0.01 && s < nearest) {
      vec3 leaf = sunlit(uLeaves[i], 0.18 + 0.45 * smoothstep(-0.4, 0.9, dot(normalize(r * s - to), uSun)));
      c = mix(c, inHaze(mix(sunlit(vec3(0.16, 0.10, 0.07), 0.2), snowed(leaf, 0.4, 0.5, 0.3), k), vWorld + r * s), max(k, trunk)); nearest = s;
    }
  }
  return c;
}
void main() {
  vec2 p = vWorld.xz; float d = pondAt(p), line = max(fwidth(d), 0.002);
  float wet = smoothstep(1.0 + line, 1.0 - line, d + (noise2(p * 2.3) - 0.5) * 0.02);
  if (wet < 0.01) discard;
  float ice = smoothstep(0.25, 0.75, uGloom.y), deep = smoothstep(1.0, 0.40, d);
  vec3 toEye = normalize(cameraPosition - vWorld); float away = distance(cameraPosition, vWorld);
  // Its surface leans with the ripples, less where they would be smaller than a pixel.
  float e = 0.06, calm = uWaves * (0.55 + 0.45 * uBlow) * (1.0 - ice) / (1.0 + away * 0.03), h = swell(p);
  vec2 lean = vec2(swell(p + vec2(e, 0.0)) - h, swell(p + vec2(0.0, e)) - h) / e * 0.034 * calm;
  vec3 drops = uRain > 0.01 ? rings(p) * (1.0 - ice) * smoothstep(26.0, 8.0, away) : vec3(0.0);
  lean += drops.xy * 0.16;
  vec3 n = normalize(vec3(-lean.x, 1.0, -lean.y)), r = reflect(-toEye, n); r.y = abs(r.y) + 0.01; r = normalize(r);
  float face = clamp(toEye.y, 0.0, 1.0), mirror = mix(0.30, 0.94, pow(1.0 - face, 2.4)) * mix(1.0, 0.35, ice);
  vec3 body = sunlit(mix(uShallow, uDeep, smoothstep(0.0, 0.8, deep)), 0.62);
  vec3 c = mix(body, skyIn(r), mirror);
  // The way to the sun or the moon glitters.
  float glint = pow(max(0.0, dot(r, uSun)), 420.0) * 7.0 + pow(max(0.0, dot(r, uSun)), 40.0) * 0.30;
  c += vec3(1.0, 0.95, 0.82) * uBeam * glint * (1.0 - uGloom.x) * uHour.x * (1.0 - ice * 0.7);
  // Lines of light that run in to the shore, broken by the swell.
  float reach1 = (1.0 - d) * uReach, wave1 = sin(reach1 * 7.5 + uTime * 0.9 + (h - 0.5) * 7.0), rim = smoothstep(0.75, 0.05, reach1);
  float foam = (smoothstep(0.80, 0.95, wave1) * rim * 0.55 + smoothstep(0.09, 0.03, reach1 + (h - 0.5) * 0.06)) * (1.0 - ice);
  c = mix(c, sunlit(vec3(0.92, 0.98, 1.0), 0.75), clamp(foam, 0.0, 0.85) * 0.7);
  c += uDay * drops.z * 0.22;
  float a = mix(0.62, 0.97, smoothstep(0.0, 0.55, deep)); a = max(a, mirror);
  if (ice > 0.0) {
    // Ice: milky, with a few cracks and snow blown over it.
    float crack = min(abs(noise2(p * 0.9 + 3.0) - 0.5), abs(noise2(p * 1.6 + 21.0) - 0.5));
    vec3 pane = mix(sunlit(uIce * (0.86 + 0.2 * noise2(p * 0.7)), 0.7), c, 0.35);
    pane = mix(pane, sunlit(vec3(0.95, 0.99, 1.0), 0.9), smoothstep(0.012, 0.004, crack) * 0.6);
    pane = snowed(pane, 0.96, 0.85 + 1.1 * noise2(p * vec2(0.5, 1.1) + 8.0), 0.8);
    c = mix(c, pane, ice); a = mix(a, 1.0, ice);
  }
  gl_FragColor = vec4(inHaze(c, vWorld), a * wet);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PLANT_VERTEX = `
attribute vec3 aPaint;
attribute vec2 aLife; // how far it bends in the wind, and how much it bobs on the water
uniform float uTime;
${NOISE}
${SWAY}
varying vec3 vPaint;
varying vec3 vUp;
varying vec3 vWorld;
void main() {
  vPaint = aPaint; vUp = normal;
  vec3 p = position;
  p.xz += (windAt(p.xz) * 0.32 + vec2(sin(uTime * 1.7 + p.x * 3.0), cos(uTime * 1.4 + p.z * 3.0)) * 0.03) * aLife.x * aLife.x;
  p.y += (noise2(floor(p.xz * 1.2) * 0.0 + p.xz * 0.6 + uTime * 0.4) - 0.5) * 0.035 * aLife.y * (1.0 - smoothstep(0.3, 0.7, uGloomY));
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (aLife.y > 0.5) {
    // What floats lies on the water, which is itself drawn a little nearer than it is.
    vec4 near = projectionMatrix * viewMatrix * vec4(p + normalize(cameraPosition - p) * 0.22, 1.0);
    gl_Position.z = near.z / near.w * gl_Position.w;
  }
}`.replace('attribute vec3 aPaint;', 'attribute vec3 aPaint;\nuniform float uGloomY;');
const PLANT_FRAGMENT = `
${AIR}
varying vec3 vPaint;
varying vec3 vUp;
varying vec3 vWorld;
void main() {
  vec3 n = normalize(vUp); vec3 toEye = cameraPosition - vWorld; if (dot(n, toEye) < 0.0) n = -n;
  float light = smoothstep(-0.2, 0.7, dot(n, uSun)), through = pow(max(0.0, dot(normalize(-toEye), uSun)), 3.0) * (1.0 - uGloom.x);
  vec3 c = sunlit(vPaint, light) + vPaint * uBeam * through * 0.5;
  c = snowed(c, smoothstep(0.45, 0.9, abs(n.y)), 0.45, light);
  gl_FragColor = vec4(inHaze(c, vWorld), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Lily pads, lotuses and reeds in one piece. */
function plants(pond: Pond, settings: PondSettings, chance: () => number, gloomY: { value: number }): Mesh {
  const position: number[] = [];
  const normal: number[] = [];
  const paint: number[] = [];
  const life: number[] = [];
  const index: number[] = [];
  const between = (a: number, b: number) => a + (b - a) * chance();
  const put = (at: number[], up: number[], color: Color, bend: number, bob: number) => {
    position.push(...at); normal.push(...up); paint.push(color.r, color.g, color.b); life.push(bend, bob);
    return position.length / 3 - 1;
  };
  const edge = (angle: number) => {
    // Where the water ends in this direction.
    let far = pond.r;
    for (let i = 0; i < 4; i++) far /= pondAt(pond.x + Math.cos(angle) * far, pond.z + Math.sin(angle) * far);
    return far;
  };

  const greens = ['#4F9A48', '#66AB4C', '#3E8A50', '#83B455'].map((c) => new Color(c));
  const pads: { x: number; z: number; r: number }[] = [];
  const bay = chance() * 6.28;
  for (let tries = 0; pads.length < settings.lilies && tries < 900; tries++) {
    // They gather in two bays and leave open water between.
    const angle = bay + (chance() < 0.65 ? 0 : 2.6) + between(-0.75, 0.75);
    const far = edge(angle) * between(0.35, 0.88);
    const r = between(0.15, 0.32);
    const x = pond.x + Math.cos(angle) * far;
    const z = pond.z + Math.sin(angle) * far;
    if (pads.some((other) => Math.hypot(other.x - x, other.z - z) < (other.r + r) * 0.98)) continue;
    pads.push({ x, z, r });
    const notch = chance() * 6.28;
    const base = greens[Math.floor(chance() * 4)];
    const middle = put([x, LEVEL + 0.012, z], [0, 1, 0], base.clone().multiplyScalar(1.25), 0, 1);
    for (let i = 0; i <= 18; i++) {
      const a = notch + 0.16 + (i / 18) * (6.283 - 0.32);
      const rim = put([x + Math.cos(a) * r, LEVEL + 0.02 + 0.01 * Math.sin(a * 3 + notch), z + Math.sin(a) * r], [Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12], base.clone().multiplyScalar(i % 3 ? 0.82 : 1), 0, 1);
      if (i) index.push(middle, rim, rim - 1);
    }
  }
  const pinks = [new Color('#F6B7CF'), new Color('#FBE3EC'), new Color('#F08FB4')];
  for (let i = 0; i < Math.min(settings.lotuses, pads.length); i++) {
    const { x, z, r } = pads[i * 2 % pads.length];
    const lotus = [x + r * 0.6, LEVEL + 0.03, z + r * 0.5];
    const hue = pinks[Math.floor(chance() * 3)];
    for (const [count, tilt, long] of [[9, 0.45, 0.17], [7, 0.85, 0.15], [5, 1.2, 0.12]]) {
      for (let k = 0; k < count; k++) {
        const a = (k / count) * 6.283 + tilt * 3;
        const out = [Math.cos(a), 0, Math.sin(a)];
        const side = [-Math.sin(a), 0, Math.cos(a)];
        const point = (t: number, s: number) => {
          const lift = tilt + t * 0.5;
          return [lotus[0] + out[0] * Math.cos(lift) * t * long + side[0] * s, lotus[1] + Math.sin(lift) * t * long, lotus[2] + out[2] * Math.cos(lift) * t * long + side[2] * s];
        };
        const up = [-out[0] * Math.sin(tilt), Math.cos(tilt) + 0.4, -out[2] * Math.sin(tilt)];
        const pale = hue.clone().lerp(new Color('#FFFFFF'), 0.55);
        const foot = put(point(0, 0), up, pale, 0, 1);
        const left = put(point(0.6, -long * 0.3), up, hue, 0, 1);
        const right = put(point(0.6, long * 0.3), up, hue, 0, 1);
        const tip = put(point(1, 0), up, hue.clone().multiplyScalar(0.92), 0, 1);
        index.push(foot, left, right, left, tip, right);
      }
    }
    const heart = new Color('#F4C542');
    const top = put([lotus[0], lotus[1] + 0.075, lotus[2]], [0, 1, 0], heart, 0, 1);
    for (let k = 0; k <= 6; k++) {
      const rim = put([lotus[0] + Math.cos(k) * 0.03, lotus[1] + 0.055, lotus[2] + Math.sin(k) * 0.03], [0, 1, 0], heart, 0, 1);
      if (k) index.push(top, rim, rim - 1);
    }
  }

  const stems = ['#5E9A3C', '#78AE48', '#4B8740'].map((c) => new Color(c));
  const brown = new Color('#6B4428');
  // The reeds stand opposite the lilies, in a few clumps.
  const clumps = [0, 1, 2].map(() => ({ angle: bay + 3.6 + between(-1.3, 1.3), wide: between(0.12, 0.3) }));
  for (let i = 0; i < settings.reeds; i++) {
    const clump = clumps[i % 3];
    const angle = clump.angle + (chance() + chance() - 1) * clump.wide;
    const far = edge(angle) * between(0.84, 1.03);
    const x = pond.x + Math.cos(angle) * far;
    const z = pond.z + Math.sin(angle) * far;
    const high = between(0.75, 1.45);
    const turn = chance() * 6.28;
    const cattail = chance() < 0.4;
    const hue = stems[Math.floor(chance() * 3)];
    const lean = cattail ? 0.05 : between(0.1, 0.4);
    const wide = cattail ? 0.008 : 0.019;
    const steps = 5;
    // Two crossed blades, so that none vanishes edge on.
    for (const cross of [0, Math.PI / 2]) {
      const sx = Math.cos(turn + cross);
      const sz = Math.sin(turn + cross);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const w = wide * (cattail ? 1 : 1 - t ** 2.2);
        const cx = x + Math.cos(turn) * lean * t * t * high;
        const cz = z + Math.sin(turn) * lean * t * t * high;
        for (const s of [-1, 1]) {
          const at = put([cx + sx * w * s, LEVEL - 0.1 + t * high * (1 - 0.2 * lean * t), cz + sz * w * s], [-sz, 0.35, sx], hue.clone().multiplyScalar(0.62 + 0.55 * t), t * high, 0);
          if (k && s > 0) index.push(at - 3, at - 2, at - 1, at - 1, at - 2, at);
        }
      }
    }
    if (cattail) {
      const top = LEVEL - 0.1 + high * 0.97;
      const cx = x + Math.cos(turn) * lean * high;
      const cz = z + Math.sin(turn) * lean * high;
      const rows = [[0, 0.006], [0.02, 0.024], [0.17, 0.026], [0.2, 0.008], [0.29, 0.003]];
      rows.forEach(([up, r], row) => {
        for (let k = 0; k <= 7; k++) {
          const a = (k / 7) * 6.283;
          const at = put([cx + Math.cos(a) * r, top - 0.06 + up, cz + Math.sin(a) * r], [Math.cos(a), 0.2, Math.sin(a)], row > 3 ? hue : brown, high, 0);
          if (row && k) index.push(at - 9, at - 8, at - 1, at - 1, at - 8, at);
        }
      });
    }
  }

  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  shape.setAttribute('aPaint', new BufferAttribute(new Float32Array(paint), 3));
  shape.setAttribute('aLife', new BufferAttribute(new Float32Array(life), 2));
  shape.setIndex(index);
  const mesh = new Mesh(shape, new ShaderMaterial({ uniforms: { ...breeze, uGloomY: gloomY }, vertexShader: PLANT_VERTEX, fragmentShader: PLANT_FRAGMENT, side: DoubleSide }));
  mesh.name = 'Pond plants';
  mesh.frustumCulled = false;
  return mesh;
}

/** Middle and radius of the crowns, by the kinds of trees at size 1, as in game/src/fx/atmosphere.ts. */
const CROWN = [[5.3, 3.5], [5.3, 3.5], [5.3, 3.4], [4.9, 2.2], [5.6, 2.0], [5.2, 1.9]];

export class PondView {
  readonly object = new Group();
  private readonly rain = { value: 0 };
  private readonly frost = { value: 0 };
  private readonly water: Mesh;
  private readonly growth: Mesh;

  constructor(pond: Pond, settings: PondSettings, chance: () => number) {
    const { colors } = settings;
    this.water = new Mesh(new CircleGeometry(pond.r * 1.3, 72).rotateX(-Math.PI / 2), new ShaderMaterial({
      uniforms: {
        ...breeze, uMist: air.uMist, uRain: this.rain, uWaves: { value: settings.waves }, uReach: { value: pond.r },
        uShallow: { value: new Color(colors.shallow) }, uDeep: { value: new Color(colors.deep) }, uIce: { value: new Color(colors.ice) },
        uZenith: { value: dome.zenith }, uMiddle: { value: dome.middle }, uDark: { value: roof.dark }, uPale: { value: roof.pale },
        uClouds: { value: assets.texture('assets/textures/field/clouds.png') },
        uCrowns: { value: TREES.map((t) => new Vector4(t.x, CROWN[t.kind][0] * t.size, t.z, CROWN[t.kind][1] * t.size)) },
        uLeaves: { value: TREES.map((t) => { const c = new Color(t.leaves ?? '#569E40'); return new Vector3(c.r, c.g, c.b); }) },
      },
      vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, transparent: true, depthWrite: false,
    }));
    this.water.position.set(pond.x, LEVEL, pond.z);
    this.water.name = 'Pond';
    this.water.renderOrder = 1;
    this.growth = plants(pond, settings, chance, this.frost);
    this.object.add(this.water, this.growth);
  }

  /** `grown`: 0 to 1 as the wave passes. */
  update(grown: number, rain: number, lying: number): void {
    this.object.visible = grown > 0.02;
    this.water.scale.set(Math.min(1, grown), 1, Math.min(1, grown));
    this.growth.visible = grown > 0.9;
    this.rain.value = rain;
    this.frost.value = lying;
  }
}
