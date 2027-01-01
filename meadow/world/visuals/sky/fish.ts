import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector3, type IUniform } from 'three';
import { between, type Chance } from '../../logic/sky/chance';
import { swimAt, type FishPlan } from '../../logic/sky/fish';
import type { Sea } from '../../logic/sky/sea';
import { SWELL } from './ocean';
import { hex, painting, rgb } from './paint';

/** The shape of a fish 1 long that looks along +x: a body of rings, and fins. `aSkin` is how far along and round the body, and how much of a fin it is. */
function body(plan: Omit<FishPlan, 'length' | 'round' | 'colors' | 'pattern'>, rings: number, sides: number): BufferGeometry {
  const at: number[] = [], skin: number[] = [], index: number[] = [], { tall, wide, nose, stem, tail, fork, back, fins } = plan;
  // Full in front, slender toward the tail.
  const full = (t: number) => Math.sin(Math.PI * Math.min(1, t ** nose)) ** 0.62 * (1 - t) ** 0.25 + stem * t * t;
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= sides; s++) {
    const t = r / rings, a = (s / sides) * Math.PI * 2, k = Math.max(0.02, full(t)), y = Math.cos(a), z = Math.sin(a);
    at.push(0.5 - t * 0.82, y * k * tall * 0.5 * (y > 0 ? 1 : 0.88), z * k * wide * 0.5); skin.push(t, y, 0);
    if (r < rings && s < sides) { const i = r * (sides + 1) + s, j = i + sides + 1; index.push(i, i + 1, j, i + 1, j + 1, j); }
  }
  /** A fin as a sheet: `edge` gives for u from 0 to 1 a root and a tip. */
  const fin = (edge: (u: number) => [number[], number[]], steps = 10) => {
    const from = at.length / 3;
    for (let u = 0; u <= steps; u++) { const [root, tip] = edge(u / steps); for (let v = 0; v <= 4; v++) { const k = v / 4; at.push(root[0] + (tip[0] - root[0]) * k, root[1] + (tip[1] - root[1]) * k, root[2] + (tip[2] - root[2]) * k); skin.push(0.5 - at[at.length - 3], u / steps, 0.15 + 0.85 * k); if (u < steps && v < 4) { const i = from + u * 5 + v; index.push(i, i + 1, i + 5, i + 1, i + 6, i + 5); } } }
  };
  const ridge = (t: number) => full(t) * tall * 0.5;
  fin((u) => { const h = (u - 0.5) * 2, long = tail * (0.45 + (1 - fork * 0.75) * 0.55 * (1 - Math.abs(h)) + Math.abs(h) * 0.55); return [[-0.30, h * stem * tall * 0.4, 0], [-0.32 - long, h * tail * (0.75 + 0.25 * fork) * 1.05, 0]]; }, 14);
  fin((u) => { const t = 0.24 + u * 0.46; return [[0.5 - t * 0.82, ridge(t) * 0.9, 0], [0.5 - t * 0.82 - 0.07 - u * 0.05, ridge(t) * 0.9 + back * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12)) ** 0.7, 0]]; });
  fin((u) => { const t = 0.60 + u * 0.22; return [[0.5 - t * 0.82, -ridge(t) * 0.8, 0], [0.5 - t * 0.82 - 0.06, -ridge(t) * 0.8 - back * 0.6 * Math.sin(Math.PI * (u * 0.8 + 0.1)), 0]]; }, 6);
  for (const side of [-1, 1]) fin((u) => [[0.20 - u * 0.09, -ridge(0.35) * 0.35, side * full(0.35) * wide * 0.44], [0.16 - u * fins * 0.95, -ridge(0.35) * 0.5 - fins * 0.28 * (1 - u), side * (full(0.35) * wide * 0.44 + fins * (0.95 - 0.55 * u))]], 7);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aSkin', new BufferAttribute(new Float32Array(skin), 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
const PAINT = `
vec3 scales(vec3 skin, vec3 own, vec3 top, vec3 belly, vec3 mark, float pattern, float salt, vec3 n, float fine) {
  float t = skin.x, y = skin.y, spots = noise2(own.xy * 7.0 + salt) * 0.65 + noise2(own.xy * 17.0 + salt) * 0.35;
  vec3 c = mix(belly, top, smoothstep(-0.55, 0.25, y + (spots - 0.5) * 0.5));
  if (pattern < 0.5) c = mix(c, mark, smoothstep(0.54, 0.60, spots) * smoothstep(-0.5, 0.0, y)); // patches, as on a koi
  else if (pattern < 1.5) c = mix(c, mark, smoothstep(0.35, 0.60, sin(t * 30.0 + y * 0.8 + spots * 2.0)) * 0.9); // bands
  else if (pattern < 2.5) c = mix(c, mark, smoothstep(0.34, 0.26, length(fract(own.xy * vec2(15.0, 17.0) + vec2(floor(own.y * 17.0) * 0.5, 0.0)) - 0.5)) * smoothstep(-0.3, 0.3, y)); // dots
  else c = mix(c, mark, smoothstep(0.10, 0.04, abs(y - 0.25 + 0.08 * sin(t * 14.0))) + smoothstep(0.75, 0.95, y)); // a line along the side
  // Scales, and a cheek.
  vec2 q = own.xy * vec2(46.0, 52.0); q.x += mod(floor(q.y), 2.0) * 0.5; c *= 1.0 - 0.16 * smoothstep(0.36, 0.52, length(fract(q) - vec2(0.3, 0.5))) * smoothstep(0.22, 0.30, t) * fine;
  c = mix(c, belly, smoothstep(0.20, 0.12, t) * 0.35); c *= 1.0 - 0.28 * smoothstep(0.018, 0.0, abs(t - 0.235 - 0.05 * (1.0 - y * y))) * step(-0.85, y) * step(y, 0.6);
  return c;
}`;
/** How the body swings as it swims: more toward the tail. */
const SWIM = `vec3 swims(vec3 p, float t, float fin) { float back = clamp(0.5 - p.x, 0.0, 1.4); p.z += sin(back * 5.2 - t) * 0.085 * back * back + sin(back * 7.0 - t * 1.1 + p.y * 5.0) * 0.018 * fin; p.y += sin(t * 0.6 + abs(p.z) * 4.0) * 0.06 * smoothstep(0.08, 0.5, abs(p.z)) * fin; return p; }`;

/** The great fish of the air, each one built by its own plan, and schools of small ones in the sea and the sky. */
export class FishView {
  readonly object = new Group();
  private readonly great: { mesh: Mesh; plan: FishPlan; swims: IUniform<number> }[];
  private readonly before = new Vector3();
  private readonly friends: Mesh;
  private readonly mid = { value: new Vector3() };
  private readonly come = { value: 0 };
  constructor(plans: FishPlan[], school: number, sea: Sea, coast: IUniform, chance: Chance) {
    this.object.name = 'Fish';
    this.great = plans.map((plan) => {
      const swims = { value: 0 }, mesh = new Mesh(body(plan, 40, 20), painting({
        side: DoubleSide,
        uniforms: { uSwims: swims, uTop: { value: rgb(plan.colors[0]) }, uBelly: { value: rgb(plan.colors[1]) }, uMark: { value: rgb(plan.colors[2]) } },
        vertexHead: `attribute vec3 aSkin;\nuniform float uSwims;\nvarying vec3 vSkin;\nvarying vec3 vOwn;\nvarying vec3 vUp;\nvarying vec3 vWorld;\n${SWIM}`,
        vertex: `
  vSkin = aSkin; vOwn = position; vec3 p = swims(position, uSwims, aSkin.z); vec3 n = normal; n.x += cos(clamp(0.5 - position.x, 0.0, 1.4) * 5.2 - uSwims) * 0.3 * n.z * (0.5 - position.x);
  vUp = normalize(mat3(modelMatrix) * n); vWorld = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
        head: `uniform vec3 uTop;\nuniform vec3 uBelly;\nuniform vec3 uMark;\nvarying vec3 vSkin;\nvarying vec3 vOwn;\nvarying vec3 vUp;\nvarying vec3 vWorld;\n${PAINT}`,
        fragment: `
  vec3 n = normalize(vUp), eye = normalize(cameraPosition - vWorld); if (dot(n, eye) < 0.0) n = -n; float fin = step(0.01, vSkin.z), away = distance(cameraPosition, vWorld); vec2 b = strokes(vOwn * 2.4, normalize(vOwn + 0.001));
  vec3 c = scales(vSkin, vOwn, uTop, uBelly, uMark, ${plan.pattern.toFixed(1)}, ${(plan.seed % 97).toFixed(1)}, n, 1.0 - smoothstep(60.0, 260.0, away));
  // Fins: thin, with rays, and the sun comes through them.
  vec3 f = mix(uTop, uBelly, vSkin.z * 0.75) * (0.86 + 0.26 * sin(vSkin.y * 70.0)); f = mix(f, uMark, smoothstep(0.78, 0.95, vSkin.z) * 0.8); c = mix(c, f, fin); c *= 1.0 + b.x * 0.40;
  vec3 o = lit(c, n, b.x * 1.2, 1.0) + c * fin * 0.22;
  // A soft shine on the back, and a pale rim.
  o += vec3(0.9, 1.0, 1.0) * pow(max(0.0, dot(reflect(-eye, n), uSun)), 14.0) * 0.28 * (1.0 - fin) + c * pow(1.0 - max(0.0, dot(n, eye)), 3.0) * vec3(0.35, 0.55, 0.60);
  // The eye, drawn simply: white, a dark pupil and a spark.
  if (fin < 0.5) { vec2 e = vec2(vSkin.x - 0.115, vSkin.y - 0.34) * vec2(1.0, ${(plan.tall * 0.42).toFixed(3)}); float r = length(e); o = mix(o, vec3(1.0, 0.98, 0.92), smoothstep(0.030, 0.027, r)); o = mix(o, ${hex('#1B2440')}, smoothstep(0.021, 0.018, r)); o = mix(o, vec3(1.2), smoothstep(0.008, 0.006, length(e + vec2(0.006, -0.008)))); }
  gl_FragColor = vec4(misty(o, vWorld), 1.0);`,
      }));
      mesh.scale.setScalar(plan.length); mesh.frustumCulled = false; this.object.add(mesh);
      return { mesh, plan, swims };
    });

    /* schools: a middle that they circle, in the water by the rocks or in the air */
    const small = body({ tall: 0.34, wide: 0.24, nose: 0.6, stem: 0.2, tail: 0.3, fork: 0.5, back: 0.16, fins: 0.26, seed: 3 }, 9, 7), all = new InstancedBufferGeometry();
    for (const [name, values] of Object.entries(small.attributes)) all.setAttribute(name, values);
    all.setIndex(small.index); all.instanceCount = school;
    const round = new Float32Array(school * 4), own = new Float32Array(school * 4); let mid = [0, 0, 0], wide = 0, way = 1, color = 0;
    for (let i = 0; i < school; i++) {
      if (i % 20 === 0) {
        const wet = i % 40 === 0; way = chance() < 0.5 ? -1 : 1; color = wet ? 0 : 1 + Math.floor(chance() * 3);
        const rock = sea.rocks[Math.floor(chance() * sea.rocks.length)], a = chance() * 6.28, far = between(chance, 60, 330);
        mid = wet ? [rock.x, 0, rock.z] : [Math.cos(a) * far, between(chance, 220, 400), Math.sin(a) * far]; wide = wet ? rock.r + 12 : between(chance, 14, 34);
      }
      round.set([mid[0], mid[1] + (mid[1] > 0 ? between(chance, -6, 6) : 0), mid[2], wide + between(chance, -6, 7)], i * 4);
      own.set([chance() * 1.9, way * between(chance, 0.85, 1.2), mid[1] > 0 ? between(chance, 1.6, 3) : between(chance, 3.4, 5.6), color + chance() * 0.9], i * 4);
    }
    all.setAttribute('aRound', new InstancedBufferAttribute(round, 4)); all.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
    const schools = new Mesh(all, painting({
      side: DoubleSide, uniforms: { uCoast: coast },
      vertexHead: `attribute vec3 aSkin;\nattribute vec4 aRound;\nattribute vec4 aOwn;\nvarying vec3 vSkin;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vPaint;\nvarying float vWet;\n${SWELL}\n${SWIM}`,
      vertex: `
  vSkin = aSkin; vWet = step(aRound.y, 1.0); float speed = vWet > 0.5 ? 3.0 : 6.5, a = aOwn.x + uTime * speed * aOwn.y / aRound.w, r = aRound.w + 2.0 * sin(uTime * 0.5 + aOwn.w * 9.0), s = sign(aOwn.y);
  vec3 at = aRound.xyz + vec3(cos(a) * r, sin(uTime * 0.6 + aOwn.w * 7.0) * 1.2, sin(a) * r), front = vec3(-sin(a) * s, 0.0, cos(a) * s), side = vec3(-front.z, 0.0, front.x);
  vec3 p = swims(position, uTime * 9.0 + aOwn.w * 20.0, aSkin.z) * aOwn.z;
  // In the sea one sees their backs, just under the top of the water.
  if (vWet > 0.5) at.y = waveAt(at.xz, 30.0) + 0.1;
  vWorld = at + front * p.x + vec3(0.0, 1.0, 0.0) * p.y * mix(1.0, 0.35, vWet) + side * p.z; vUp = normalize(front * normal.x + vec3(0.0, normal.y, 0.0) + side * normal.z);
  float kind = floor(aOwn.w); vPaint = kind < 0.5 ? ${hex('#FF7E36')} : kind < 1.5 ? ${hex('#FFC94D')} : kind < 2.5 ? ${hex('#FF86A8')} : ${hex('#6FD0F0')};
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec3 vSkin;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vPaint;\nvarying float vWet;',
      fragment: `vec3 n = normalize(vUp); vec3 c = mix(vPaint, vec3(1.0, 0.95, 0.85), max(smoothstep(0.0, -0.7, vSkin.y) * (1.0 - step(0.01, vSkin.z)), vSkin.z * 0.5)); gl_FragColor = vec4(misty(mix(lit(c, n, 0.0, 1.0) + c * 0.22, ${hex('#2DB3D0')}, vWet * 0.22), vWorld), 1.0);`,
    }));
    schools.name = 'Schools'; schools.frustumCulled = false; this.object.add(schools);

    /* friends: a few small ones that hover round the visitor's jellyfish */
    const count = 22, near = new InstancedBufferGeometry();
    for (const [name, values] of Object.entries(small.attributes)) near.setAttribute(name, values);
    near.setIndex(small.index); near.instanceCount = count;
    near.setAttribute('aOwn', new InstancedBufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4));
    this.friends = new Mesh(near, painting({
      side: DoubleSide, uniforms: { uMid: this.mid, uCome: this.come },
      vertexHead: `attribute vec3 aSkin;\nattribute vec4 aOwn;\nuniform vec3 uMid;\nuniform float uCome;\nvarying vec3 vSkin;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vPaint;\n${SWIM}`,
      vertex: `
  vSkin = aSkin; float s = aOwn.y < 0.5 ? -1.0 : 1.0, a = aOwn.x * 6.283 + uTime * s * (0.35 + 0.45 * aOwn.z), r = (2.5 + 2.0 * aOwn.w + 0.35 * sin(uTime * 0.9 + aOwn.x * 30.0)) * (2.0 - uCome);
  // Each round is tilted in its own way, and they stop and start a little as small fish do.
  a += 0.35 * sin(uTime * 0.8 + aOwn.z * 20.0); vec3 at = uMid + vec3(cos(a) * r, sin(a + aOwn.z * 6.0) * 0.9 + (fract(aOwn.y * 7.0) - 0.45) * 2.6 + 0.15 * sin(uTime * 1.9 + aOwn.w * 20.0), sin(a) * r);
  vec3 front = normalize(vec3(-sin(a) * s, 0.25 * cos(a + aOwn.z * 6.0) * s, cos(a) * s)), side = normalize(vec3(-front.z, 0.0, front.x)), up = cross(side, front);
  vec3 p = swims(position, uTime * (9.0 + 5.0 * aOwn.z) + aOwn.w * 20.0, aSkin.z) * (0.42 + 0.42 * aOwn.z) * uCome;
  vWorld = at + front * p.x + up * p.y + side * p.z; vUp = normalize(front * normal.x + up * normal.y + side * normal.z);
  float kind = floor(aOwn.w * 4.0); vPaint = kind < 0.5 ? ${hex('#FF7E36')} : kind < 1.5 ? ${hex('#FFC94D')} : kind < 2.5 ? ${hex('#FF86A8')} : ${hex('#63DCF5')};
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec3 vSkin;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vPaint;',
      fragment: `vec3 n = normalize(vUp); float fin = step(0.01, vSkin.z); vec3 c = mix(vPaint, vec3(1.0, 0.95, 0.85), max(smoothstep(0.0, -0.7, vSkin.y) * (1.0 - fin), vSkin.z * 0.55)); c = mix(c, vec3(1.0, 0.97, 0.9), smoothstep(0.03, 0.0, abs(vSkin.x - 0.33) - 0.035) * (1.0 - fin));
  vec3 o = lit(c, n, 0.0, 1.0) + c * 0.28 + vec3(0.10, 0.16, 0.42) * (0.5 - 0.5 * n.y); if (fin < 0.5) { float r = length((vec2(vSkin.x, vSkin.y) - vec2(0.13, 0.30)) * vec2(1.0, 0.16)); o = mix(o, vec3(1.0), smoothstep(0.060, 0.050, r)); o = mix(o, vec3(0.02, 0.03, 0.08), smoothstep(0.042, 0.034, r)); }
  gl_FragColor = vec4(misty(o, vWorld), 1.0);`,
    }));
    this.friends.name = 'Friends'; this.friends.frustumCulled = false; this.object.add(this.friends);
  }
  /** `round`: the middle of the visitor's jellyfish, and how far it has come, 0 to 1. */
  update(time: number, round: Vector3, come: number): void {
    this.mid.value.copy(round); this.come.value = come; this.friends.visible = come > 0.02;
    for (const { mesh, plan, swims } of this.great) {
      const now = swimAt(plan, time), next = swimAt(plan, time + 0.25);
      mesh.position.set(now.x, now.y, now.z);
      this.before.set(next.x - now.x, next.y - now.y, next.z - now.z).normalize();
      mesh.rotation.set(0, Math.atan2(-this.before.z, this.before.x), Math.asin(this.before.y) * 0.8, 'YXZ');
      // Large ones beat slowly.
      swims.value = (time * 9) / Math.sqrt(plan.length / 6) + plan.seed;
    }
  }
}
