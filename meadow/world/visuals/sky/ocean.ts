import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RedFormat, Vector4, type IUniform } from 'three';
import { WAVES, type Sea } from '../../logic/sky/sea';
import { hex, painting } from './paint';

/** How far the map of the coast reaches to each side, and how fine it is. */
const REACH = 640, SIDE = 320;
export function numbers(values: ArrayLike<number>, side: number): DataTexture {
  const half = new Uint16Array(values.length);
  for (let i = 0; i < values.length; i++) half[i] = DataUtils.toHalfFloat(values[i]);
  const texture = new DataTexture(half, side, side, RedFormat, HalfFloatType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
/** The same swell as logic/sky/sea.ts. Needs uTime and uCoast. */
export const SWELL = `
uniform sampler2D uCoast;
float coastAt(vec2 p) { return texture2D(uCoast, p / ${(REACH * 2).toFixed(1)} + 0.5).r; }
float waveAt(vec2 p, float coast) {
  float sum = 0.0;
${WAVES.map(({ x, z, long, high, fast }) => `  sum += ${high.toFixed(3)} * sin((dot(p, vec2(${x.toFixed(3)}, ${z.toFixed(3)})) - ${fast.toFixed(3)} * uTime) * ${((Math.PI * 2) / long).toFixed(6)});`).join('\n')}
  return sum * (0.25 + 0.75 * clamp(coast / 50.0, 0.0, 1.0));
}
`;
/** Everything that throws a soft shadow straight along the sun: x, height of its foot, z, radius. */
export const SHADOWS = 30;
export const shadows = { uThrows: { value: Array.from({ length: SHADOWS }, () => new Vector4(0, 0, 0, 0)) } };
export const SHADE = `
uniform vec4 uThrows[${SHADOWS}];
float openAt(vec3 p) {
  float k = 1.0;
  for (int i = 0; i < ${SHADOWS}; i++) {
    vec4 t = uThrows[i]; float high = t.y - p.y; if (t.w <= 0.0 || high < -t.w) continue;
    vec2 at = t.xz - uSun.xz / uSun.y * max(high, 0.0) - p.xz; float d = length(at) / t.w, soft = 0.25 + high * 0.006;
    k *= 1.0 - (1.0 - smoothstep(1.0 - soft, 1.0 + soft, d)) * 0.85 / (1.0 + max(high, 0.0) * 0.008);
  }
  return k;
}
`;

/** The sea as a painter sees it from above: turquoise over blurred stones, pale plants, lines of light along every shore, glints and white crests. */
export class OceanView {
  readonly object: Mesh;
  readonly uniforms: Record<string, IUniform>;
  constructor(sea: Sea) {
    const coast = new Float32Array(SIDE * SIDE);
    for (let k = 0; k < SIDE; k++) for (let i = 0; i < SIDE; i++) coast[i + k * SIDE] = Math.min(999, sea.coast(((i + 0.5) / SIDE) * REACH * 2 - REACH, ((k + 0.5) / SIDE) * REACH * 2 - REACH));
    this.uniforms = { uCoast: { value: numbers(coast, SIDE) }, ...shadows };
    // Rings round the eye, close together near it and far apart at the horizon.
    const around = 200, rings = 150, position = new Float32Array(around * rings * 3), index: number[] = [];
    for (let r = 0; r < rings; r++) for (let a = 0; a < around; a++) {
      const far = 1.5 * (1.052 ** r - 1) * 2.1 + r * 0.6, angle = ((a + (r % 2) * 0.5) / around) * Math.PI * 2, at = (r * around + a) * 3;
      position[at] = Math.cos(angle) * far; position[at + 2] = Math.sin(angle) * far;
      if (r === rings - 1) continue;
      const here = r * around + a, next = r * around + ((a + 1) % around);
      if (r % 2) index.push(here, next, next + around, here, next + around, here + around);
      else index.push(here, next, here + around, next, next + around, here + around);
    }
    const net = new BufferGeometry();
    net.setAttribute('position', new BufferAttribute(position, 3)); net.setIndex(index);
    this.object = new Mesh(net, painting({
      uniforms: this.uniforms,
      vertexHead: `varying vec3 vWorld;\nvarying float vHigh;\n${SWELL}`,
      vertex: `
  vec2 at = position.xz + cameraPosition.xz; float away = length(position.xz);
  vHigh = waveAt(at, coastAt(at)) * smoothstep(1500.0, 500.0, away);
  vWorld = vec3(at.x, vHigh, at.y); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: `
varying vec3 vWorld;
varying float vHigh;
${SWELL}${SHADE}
/** Round blurred stones on the ground: how much of one, and a number of its own. */
vec2 stones(vec2 p, float cell, float salt) {
  vec2 q = p / cell, i = floor(q), best = vec2(0.0); float ragged = (noise2(q * 2.7 + salt) - 0.5) * 0.22;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    vec2 c = i + vec2(float(a), float(b)), h = hash2(c + salt); float own = hash1(c + salt * 1.7), turn = own * 3.1; vec2 o = q - c - 0.15 - 0.7 * h;
    o = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * o * vec2(1.0, 1.0 + 0.5 * h.x);
    float k = smoothstep(0.0, 0.07, 0.24 + 0.34 * own - length(o) + ragged); if (k > best.x) best = vec2(k, hash1(c + salt + 9.0));
  }
  return best;
}
/** A pale plant under water: leaves that fan out from a middle. */
float plants(vec2 p) {
  vec2 q = p / 23.0, c = floor(q), h = hash2(c + 61.0), o = (q - c - 0.3 - 0.4 * h) * 23.0; if (hash1(c + 5.0) > 0.34) return 0.0;
  float r = length(o), a = atan(o.y, o.x) + h.x * 6.0, size = 3.0 + 4.0 * h.y, leaf = abs(sin(a * 3.5)) * 0.75 + 0.25;
  return smoothstep(0.08, -0.08, r / size - leaf) * (0.45 + 0.55 * smoothstep(0.0, 0.8, r / size));
}`,
      fragment: `
  vec2 p = vWorld.xz; float coast = coastAt(p), away = distance(cameraPosition, vWorld), near = 1.0 - smoothstep(350.0, 1100.0, away), t = uTime;
  vec3 eye = (cameraPosition - vWorld) / away;
  // The water bends what lies under it.
  vec2 bend = vec2(noise2(p * 0.11 + t * 0.22), noise2(p * 0.11 + 40.0 - t * 0.19)) - 0.5, g = p + bend * 5.0;
  float wide = noise2(g * 0.0052 + 3.0) * 0.65 + noise2(g * 0.013 + 8.0) * 0.35, mid = noise2(g * 0.021 + 30.0), shore = exp(-max(coast, 0.0) / 42.0);
  vec3 c = mix(${hex('#1F8FD0')}, ${hex('#27BFD0')}, smoothstep(0.28, 0.52, wide));
  c = mix(c, ${hex('#4FDDA9')}, smoothstep(0.52, 0.76, wide) * 0.85);
  c = mix(c, ${hex('#58D5E2')}, shore * 0.55);
  // Stones in loose heaps, more of them by the shore: teal, deep blue and violet, one over the other.
  float heaps = smoothstep(0.40, 0.66, mid + shore * 0.42);
  if (near > 0.0) {
    vec2 s1 = stones(g, 46.0, 3.0), s2 = stones(g, 25.0, 17.0), s3 = stones(g, 13.0, 29.0);
    c = mix(c, mix(${hex('#1B86B4')}, ${hex('#2C5BB0')}, s1.y), s1.x * heaps * 0.62 * near);
    c = mix(c, mix(${hex('#245C9E')}, ${hex('#5A4C9C')}, s2.y), s2.x * heaps * 0.60 * near);
    c = mix(c, mix(${hex('#1FA0A6')}, ${hex('#3D4A94')}, s3.y), s3.x * smoothstep(0.35, 0.8, heaps) * 0.50 * near);
    c = mix(c, ${hex('#A6F1EE')}, plants(g) * (1.0 - 0.5 * heaps) * 0.38 * near);
  }
  // Broad strokes of the brush.
  vec2 brush = texture2D(uStrokes, p * 0.011 + bend * 0.05).rb - 0.5;
  c *= 1.0 + brush.x * 0.30 * near;
  // Close by, small ripples: thin bright lines and darker hollows between them.
  float by = 1.0 - smoothstep(25.0, 130.0, away);
  if (by > 0.0) {
    vec2 r = p + bend * 2.0; float small1 = noise2(r * vec2(0.55, 1.1) + t * vec2(0.5, 0.3)) * 0.6 + noise2(r * vec2(1.5, 2.6) - t * vec2(0.4, 0.6)) * 0.4;
    c *= 1.0 + (small1 - 0.5) * 0.55 * by; c = mix(c, ${hex('#BDF7F4')}, smoothstep(0.045, 0.0, abs(small1 - 0.56)) * smoothstep(0.35, 0.7, noise2(p * 0.16 + 9.0)) * 0.5 * by);
  }
  // Light on the swell: bright on its back, deep in its troughs.
  float lift = vHigh / 2.0; c = mix(c, ${hex('#7BE7E6')}, smoothstep(0.1, 1.0, lift) * 0.34); c *= 1.0 + min(lift, 0.0) * 0.20;
  float open = openAt(vWorld) * mix(0.62, 1.0, smoothstep(0.0, 34.0, coastAt(p + uSun.xz * 52.0)));
  c *= mix(vec3(0.34, 0.52, 0.74), vec3(1.0), open);
  // The sky lies on it where one looks along it.
  float face = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.5); vec3 back = reflect(-eye, normalize(vec3(bend.x * 0.22, 1.0, bend.y * 0.22))); back.y = abs(back.y);
  c = mix(c, airAt(back), face * 0.72);
  // A net of light, and lines that run along every shore.
  float web = abs(noise2(g * 0.16 + vec2(t * 0.20, 3.0)) - 0.5) + abs(noise2(g * 0.19 - vec2(5.0, t * 0.17)) - 0.5);
  c += ${hex('#9FF6EE')} * smoothstep(0.10, 0.0, web) * 0.16 * near * open;
  float torn = noise2(p * 0.17 + t * 0.10), run = coast + (torn - 0.5) * 5.0 + 1.2 * sin(t * 0.8 + mid * 20.0);
  float lines = smoothstep(2.4, 1.2, run) + 0.75 * smoothstep(0.9, 0.3, abs(run - 6.0)) * step(0.38, torn) + 0.5 * smoothstep(0.8, 0.2, abs(run - 11.5 - 2.0 * torn)) * step(0.50, torn);
  c = mix(c, mix(${hex('#8FC9F2')}, vec3(1.0, 1.02, 1.0), open), clamp(lines, 0.0, 1.0) * 0.86 * (1.0 - smoothstep(900.0, 1600.0, away)));
  // White crests, and glints like short dabs of paint.
  float crest = smoothstep(0.55, 1.05, lift + (noise2(p * vec2(0.10, 0.22) + t * 0.15) - 0.5) * 1.1) * smoothstep(0.50, 0.62, noise2(p * 0.42 - t * 0.2));
  c = mix(c, vec3(1.0, 1.03, 1.02), crest * 0.75 * open);
  vec2 d = p * vec2(0.20, 0.52) + bend; vec2 dab = floor(d); float patchy = smoothstep(0.55, 0.72, noise2(p * 0.012 + 70.0 + t * 0.01));
  float glint = step(0.90, hash1(dab + floor(t * 0.7 + hash1(dab) * 4.0))) * smoothstep(0.34, 0.20, length((fract(d) - 0.5) * vec2(0.75, 1.5)));
  c = mix(c, vec3(1.15, 1.18, 1.12), glint * patchy * 0.85 * (1.0 - smoothstep(250.0, 700.0, away)) * open);
  c += vec3(1.1, 1.0, 0.8) * pow(max(0.0, dot(back, uSun)), 90.0) * 0.9;
  gl_FragColor = vec4(misty(c, vWorld), 1.0);`,
    }));
    this.object.name = 'Sea'; this.object.frustumCulled = false;
  }
}
