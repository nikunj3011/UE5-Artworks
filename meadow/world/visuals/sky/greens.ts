import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Material } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightOn, type CatNet } from '../../logic/sky/cat';
import { between, pick, type Chance } from '../../logic/sky/chance';
import { TURF } from './cat';
import { numbers } from './ocean';
import { hex, painting, rgb } from './paint';

/** The height of the cat's back for the shaders. */
const ground = (net: CatNet) => `
uniform sampler2D uSkin;
float skinAt(vec2 p) { return texture2D(uSkin, ((p - ${net.from.toFixed(3)}) / ${net.cell.toFixed(5)} + 0.5) / ${net.side.toFixed(1)}).r; }
/** How level it is there, 1 for flat. */
float levelAt(vec2 p, float h) { return 1.0 / sqrt(1.0 + (pow(skinAt(p + vec2(3.0, 0.0)) - h, 2.0) + pow(skinAt(p + vec2(0.0, 3.0)) - h, 2.0)) / 9.0); }
${TURF}`;
const GONE = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);';

/** Copies of one shape, each with four random numbers. */
function many(shape: BufferGeometry, count: number): InstancedBufferGeometry {
  const all = new InstancedBufferGeometry();
  for (const [name, values] of Object.entries(shape.attributes)) all.setAttribute(name, values);
  all.setIndex(shape.index);
  const own = new Float32Array(count * 4).map(() => Math.random());
  all.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
  all.instanceCount = count;
  return all;
}
function shape(position: number[], index: number[], extra: Record<string, [number[], number]> = {}): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  for (const [name, [values, size]] of Object.entries(extra)) g.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  g.setIndex(index);
  return g;
}

/** Ragged balls of leaves or stone, a little different on every side. */
export function lump(detail: number, rough: number, chance: Chance): BufferGeometry {
  const ball = mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), at = ball.getAttribute('position');
  const a = between(chance, 0, 6), b = between(chance, 0, 6);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    const k = 1 + rough * (Math.sin(x * 3.1 + a) * Math.cos(z * 2.7 + b) + 0.6 * Math.sin(y * 5.3 + z * 4.1 + a) + 0.35 * Math.sin(x * 9 + y * 8 + b));
    at.setXYZ(i, x * k, y * k, z * k);
  }
  ball.computeVertexNormals();
  return ball;
}

/** What grows and lies on the cat: blades of grass and flowers round the visitor, stones and small trees all over, and butterflies that glow. */
export class Greens {
  readonly object = new Group();
  private readonly eye = { value: new Vector3() };

  constructor(net: CatNet, settings: { count: number; reach: number; stones: number; trees: number; butterflies: number; near: number }, chance: Chance) {
    const uniforms = { uSkin: { value: numbers(net.heights, net.side) }, uMid: this.eye }, skin = ground(net), box = (settings.reach * 2).toFixed(1), half = settings.reach.toFixed(1);
    const add = (thing: Mesh, name: string) => { thing.name = name; thing.frustumCulled = false; this.object.add(thing); };
    /** Where copy number so-and-so stands. They walk along with the visitor in a square that repeats. */
    const place = `vec2 at = (floor((uMid.xz - aOwn.xy * ${box}) / ${box} + 0.5) + aOwn.xy) * ${box}; float h = skinAt(at), rim = max(abs(at.x - uMid.x), abs(at.y - uMid.z)) / ${half};`;

    /* grass: five blades to a tuft */
    const blades: number[] = [], index: number[] = [];
    for (let b = 0; b < 5; b++) {
      const turn = b * 2.5, x = Math.cos(turn), z = Math.sin(turn), from = blades.length / 3;
      for (const [s, y] of [[-1, 0], [1, 0], [-0.7, 0.5], [0.7, 0.5], [0, 1]]) blades.push(x * s * 0.05 + z * (0.06 + b * 0.05), y * (1 - b * 0.09), z * s * 0.05 - x * (0.06 + b * 0.05));
      index.push(from, from + 1, from + 2, from + 1, from + 3, from + 2, from + 2, from + 3, from + 4);
    }
    add(new Mesh(many(shape(blades, index), settings.count), painting({
      uniforms, side: DoubleSide,
      vertexHead: `attribute vec4 aOwn;\nuniform vec3 uMid;\nvarying vec3 vPaint;\nvarying vec3 vWorld;\n${skin}`,
      vertex: `
  ${place}
  float face1 = step(${(-net.from * 0.33).toFixed(1)}, at.y) * step(abs(at.x + ${(-net.from * 0.12).toFixed(1)}), ${(-net.from * 0.33).toFixed(1)}), turf = turfAt(at) - face1, level = levelAt(at, h), size = smoothstep(0.49, 0.58, turf + (level - 0.95) * 0.5) * smoothstep(1.0, 0.75, rim) * smoothstep(0.7, 0.8, level) * step(2.0, h);
  vWorld = vec3(0.0); vPaint = vec3(0.0); if (size < 0.05) { ${GONE} return; }
  float c = cos(aOwn.z * 6.28), s = sin(aOwn.z * 6.28), t = position.y, high = (0.34 + 0.50 * aOwn.w) * size * (0.7 + 0.6 * noise2(at * 0.3));
  float gust = smoothstep(0.40, 0.85, noise2(at * 0.085 - vec2(uTime * 0.62, uTime * 0.24))); vec2 off = at - uHero.xz; float step1 = length(off);
  vec2 push = vec2(0.86, 0.34) * (0.12 + gust * 0.6) + vec2(sin(uTime * 2.3 + at.x * 1.3), cos(uTime * 2.0 + at.y * 1.5)) * 0.07 + off / max(step1, 0.05) * smoothstep(1.1, 0.1, step1) * 1.2 * smoothstep(2.0, 0.3, abs(uHero.y - h));
  vec3 p = vec3(mat2(c, s, -s, c) * position.xz * (0.8 + 0.5 * aOwn.w), 0.0).xzy; p.xz += push * t * t * high; p.y = t * high * (1.0 - 0.2 * dot(push, push) * t) * 1.15;
  vWorld = vec3(at.x, h * uBreath - 0.04, at.y) + p;
  vec3 root = mix(${hex('#4E9A3A')}, ${hex('#A4D653')}, noise2(at * 0.09)) * 0.82, tip = mix(${hex('#95CE4D')}, ${hex('#D2F56C')}, clamp(aOwn.w * 0.6 + gust * 0.5, 0.0, 1.0));
  vPaint = mix(root, tip, smoothstep(0.0, 0.95, t));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec3 vPaint;\nvarying vec3 vWorld;',
      fragment: `vec3 way = normalize(vWorld - cameraPosition); gl_FragColor = vec4(misty(sunlit(vPaint, 0.92) + vPaint * pow(max(0.0, dot(way, uSun)), 3.0) * 0.8, vWorld), 1.0);`,
    })), 'Grass');

    /* flowers: a stalk and a flat head of five petals */
    const head: number[] = [0, 1, 0], petal: number[] = [0], fan: number[] = [];
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, r = 0.10 + 0.09 * Math.abs(Math.sin(a * 2.5)); head.push(Math.cos(a) * r, 1.04, Math.sin(a) * r); petal.push(1); fan.push(0, 1 + ((i + 1) % 20), 1 + i); }
    head.push(-0.012, 0, 0, 0.012, 0, 0, 0, 1, 0); petal.push(-1, -1, -1); fan.push(21, 22, 23);
    add(new Mesh(many(shape(head, fan, { aPetal: [petal, 1] }), Math.round(settings.count / 12)), painting({
      uniforms, side: DoubleSide,
      vertexHead: `attribute vec4 aOwn;\nattribute float aPetal;\nuniform vec3 uMid;\nvarying vec3 vPaint;\nvarying vec3 vWorld;\n${skin}`,
      vertex: `
  ${place}
  float turf = turfAt(at) - step(${(-net.from * 0.33).toFixed(1)}, at.y) * step(abs(at.x + ${(-net.from * 0.12).toFixed(1)}), ${(-net.from * 0.33).toFixed(1)}), bed = noise2(at * 0.07 + 90.0), size = smoothstep(0.50, 0.54, turf) * smoothstep(1.0, 0.8, rim) * step(0.44, bed) * step(2.0, h) * step(0.8, levelAt(at, h)) * (0.7 + 0.7 * aOwn.w);
  vWorld = vec3(0.0); vPaint = vec3(0.0); if (size < 0.05) { ${GONE} return; }
  vec3 p = position * vec3(size, size * 0.85, size); p.xz += vec2(0.16 + 0.1 * sin(uTime * 1.7 + at.x), 0.08 * cos(uTime * 1.5 + at.y)) * p.y;
  vWorld = vec3(at.x, h * uBreath, at.y) + p; float kind = fract(bed * 9.0 + aOwn.z * 0.3);
  vec3 own = kind < 0.25 ? ${hex('#FFF8EE')} : kind < 0.5 ? ${hex('#FFD54A')} : kind < 0.75 ? ${hex('#FF8FB2')} : ${hex('#A78BF0')};
  vPaint = aPetal < 0.0 ? ${hex('#5E9E3A')} : mix(${hex('#FFC63C')}, own, aPetal * 1.35);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec3 vPaint;\nvarying vec3 vWorld;', fragment: `gl_FragColor = vec4(misty(sunlit(vPaint, 0.95), vWorld), 1.0);`,
    })), 'Flowers');

    /* stones, bushes and trees, all over the cat */
    const matrix = new Matrix4(), at = new Vector3(), turn = new Quaternion(), size = new Vector3(), up = new Vector3(0, 1, 0), tint = new Color();
    const solid = (leafy: boolean): Material => painting({
      vertexHead: `attribute vec3 aTint;\nvarying vec3 vPaint;\nvarying vec3 vUp;\nvarying vec3 vWorld;\n`,
      vertex: `
  vec4 w = modelMatrix * vec4(position, 1.0); float foot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y; vWorld = w.xyz; vWorld.y += foot * (uBreath - 1.0);
  ${leafy ? 'vWorld.xz += vec2(sin(uTime * 1.1 + w.x), cos(uTime * 0.9 + w.z)) * 0.03 * max(0.0, w.y - foot);' : ''}
  mat3 m = mat3(modelMatrix); vUp = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))); vPaint = ${leafy ? 'aTint.r > 0.99 ? instanceColor : aTint' : 'instanceColor'};
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec3 vPaint;\nvarying vec3 vUp;\nvarying vec3 vWorld;',
      fragment: leafy
        ? `
  // Leaves: small dabs that each catch the light in their own way, and an edge that frays into them.
  vec3 n = normalize(vUp), eye = cameraPosition - vWorld; float away = length(eye), face = abs(dot(n, eye / away)); vec2 b = strokes(vWorld * 0.13, n);
  vec2 q = (abs(n.y) > 0.6 ? vWorld.xz : vec2(vWorld.x + vWorld.z * 0.9, vWorld.y)) * 3.2; vec2 cell = floor(q + noise2(q * 0.7) * 1.5); float dab = hash1(cell), leaf1 = length(fract(q + noise2(q * 0.7) * 1.5) - 0.5), close = 1.0 - smoothstep(70.0, 190.0, away), ragged = mix(0.5, dab * 0.6 + noise2(q * 1.9) * 0.4, close);
  bool crown = vPaint.g + vPaint.b > 0.62 || vPaint.g > vPaint.r; if (crown && face < ragged * 0.62 * close + leaf1 * 0.18 * close) discard;
  vec3 c = vPaint * (1.0 + b.x * 0.50) * (crown ? 1.0 + (dab - 0.5) * 0.45 * close : 1.0); gl_FragColor = vec4(misty(lit(c, normalize(n + (vec3(dab, ragged, fract(dab * 7.0)) - 0.5) * (crown ? 1.0 : 0.2) * close + b.y * 0.5), b.x * 2.0, 1.0) + (crown ? c * 0.10 : vec3(0.0)), vWorld), 1.0);`
        : `vec3 n = normalize(vUp); vec2 b = strokes(vWorld * 0.2, n); vec3 c = vPaint * (1.0 + b.x * 0.45); c = mix(c, mix(${hex('#4B8033')}, ${hex('#88B64C')}, 0.5 + b.y), smoothstep(0.80, 0.92, n.y + b.x * 0.5)); gl_FragColor = vec4(misty(lit(c, n, b.x * 1.6, 1.0), vWorld), 1.0);`,
    });
    const spot = (flat: number): boolean => {
      for (let tries = 0; tries < 60; tries++) {
        const x = between(chance, net.from, -net.from), z = between(chance, net.from, -net.from), h = heightOn(net, x, z), e = heightOn(net, x + 4, z), s = heightOn(net, x, z + 4);
        // Not on the face.
        if (h < 6 || e < -50 || s < -50 || Math.hypot(e - h, s - h) / 4 > flat || (z > -net.from * 0.36 && x < -net.from * 0.24 && x > net.from * 0.5)) continue;
        at.set(x, h, z);
        return true;
      }
      return false;
    };
    const scatter = (form: BufferGeometry, count: number, paint: Material, flat: number, colors: string[], sized: () => number, sink: number, name: string) => {
      const all = new InstancedMesh(form, paint, count);
      for (let i = 0; i < count; i++) {
        const s = spot(flat) ? sized() : 0.0001;
        at.y -= s * sink;
        all.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(up, chance() * 6.28), size.set(s * between(chance, 0.8, 1.25), s, s)));
        all.setColorAt(i, tint.set(pick(chance, colors)));
      }
      add(all, name);
    };
    const stone = solid(false), leaf = solid(true), fitted = (g: BufferGeometry, color: string) => {
      const n = g.getAttribute('position').count, [r, gg, b] = rgb(color);
      g.setAttribute('aTint', new BufferAttribute(new Float32Array(n * 3).map((_, i) => [r, gg, b][i % 3]), 3));
      return g;
    };
    scatter(lump(2, 0.14, chance).scale(1, 0.7, 1), settings.stones, stone, 0.9, ['#9B9F9F', '#CDC3AD', '#B7B2A6', '#A9A3A8'], () => 0.25 + 2.3 * chance() ** 4, 0.2, 'Stones');
    for (let kind = 0; kind < 3; kind++) {
      // A trunk and a few balls of leaves: each of the three kinds is heaped up differently.
      const trunk = mergeVertices(new IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal')).scale(0.13, 0.75, 0.13).translate(0, 0.5, 0);
      trunk.computeVertexNormals();
      const parts = [fitted(trunk, '#B58F70')];
      for (let i = 0; i < 5; i++) { const r = between(chance, 0.42, 0.72) * (i === 0 ? 1.15 : 1); parts.push(fitted(lump(3, 0.1, chance).scale(r, r * 0.86, r).translate(i === 0 ? 0 : between(chance, -0.55, 0.55), 1.3 + kind * 0.15 + i * (kind === 2 ? 0.34 : 0.1), i === 0 ? 0 : between(chance, -0.55, 0.55)), '#ffffff')); }
      scatter(mergeGeometries(parts), Math.round(settings.trees / 3), leaf, 0.55, [['#7FBF45', '#5FA63F', '#9CCB4A'], ['#F59BB8', '#F7B7C7', '#F48DA0'], ['#58A04A', '#8CC152', '#3F8F57']][kind], () => between(chance, 1.6, 4.4), 0.08, 'Trees');
    }
    scatter(fitted(lump(3, 0.14, chance), '#ffffff'), settings.trees, leaf, 0.8, ['#6DB044', '#8CC152', '#4F9A45', '#B4D65A'], () => between(chance, 0.5, 1.7), 0.15, 'Bushes');

    /* butterflies: two wings that fold along the middle */
    const wings: number[] = [], sheet: number[] = [];
    for (const side of [-1, 1]) wings.push(0, 0, -1, side, 0, -1, 0, 0, 1, side, 0, 1);
    sheet.push(0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6);
    const flying = (count: number, wide: boolean) => add(new Mesh(many(shape(wings, sheet), count), painting({
      uniforms, side: DoubleSide, transparent: true, depthWrite: false,
      vertexHead: `attribute vec4 aOwn;\nuniform vec3 uMid;\nvarying vec2 vWing;\nvarying vec3 vPaint;\nvarying vec3 vWorld;\n${skin}`,
      vertex: `
  ${wide ? `vec2 at = (aOwn.xy - 0.5) * ${(-net.from * 1.9).toFixed(1)}; float rim = 0.0;` : `vec2 at = (floor((uMid.xz - aOwn.xy * 60.0) / 60.0 + 0.5) + aOwn.xy) * 60.0; float rim = max(abs(at.x - uMid.x), abs(at.y - uMid.z)) / 30.0;`}
  float t = uTime * (0.35 + 0.3 * aOwn.z) + aOwn.w * 60.0; at += vec2(sin(t) + 0.5 * sin(t * 2.3), cos(t * 0.9) + 0.5 * cos(t * 2.7)) * ${wide ? '9.0' : '2.2'};
  float h = skinAt(at); vWing = position.xz; vPaint = vec3(0.0); vWorld = vec3(0.0); if (h < 3.0 || rim > 1.0) { ${GONE} return; }
  float size = ${wide ? '(0.9 + 1.3 * aOwn.z) * smoothstep(620.0, 260.0, distance(cameraPosition, vec3(at.x, h, at.y)))' : '(0.10 + 0.13 * aOwn.z) * smoothstep(1.0, 0.8, rim)'}, flap = sin(uTime * (${wide ? '7.0' : '13.0'} + 5.0 * aOwn.z) + aOwn.w * 40.0) * 0.95 + 0.25;
  vec3 p = vec3(position.x * cos(flap), abs(position.x) * sin(flap), position.z * 0.8) * size;
  float way = atan(cos(t) + 1.15 * cos(t * 2.3), -0.9 * sin(t * 0.9) - 1.35 * sin(t * 2.7)); p.xz = mat2(cos(way), -sin(way), sin(way), cos(way)) * p.xz;
  vWorld = vec3(at.x, h * uBreath + ${wide ? '4.0 + 10.0 * aOwn.w' : '0.5 + 3.0 * aOwn.w'} + (sin(t * 3.1) + 0.06 * flap) * ${wide ? '1.6' : '0.35'}, at.y) + p;
  float kind = fract(aOwn.w * 7.0); vPaint = kind < 0.55 ? vec3(0.12, 1.15, 2.7) : kind < 0.85 ? vec3(1.15, 0.45, 2.7) : vec3(2.1, 1.3, 0.3);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec2 vWing;\nvarying vec3 vPaint;\nvarying vec3 vWorld;',
      fragment: `
  vec2 w = vec2(abs(vWing.x), vWing.y); float fore = length((w - vec2(0.50, -0.32)) * vec2(1.0, 1.55) * mat2(0.9, 0.35, -0.35, 0.9)) - 0.50, hind = length((w - vec2(0.36, 0.40)) * vec2(1.15, 1.2)) - 0.40, d = min(fore, hind);
  float body = smoothstep(0.02, 0.0, length(w * vec2(2.2, 0.28)) - 0.16), a = smoothstep(0.03, -0.03, d), vein = smoothstep(0.05, 0.0, abs(fract(atan(w.y, w.x) * 3.2) - 0.5)) * 0.35;
  vec3 c = vPaint * (0.75 + 0.9 * smoothstep(-0.05, -0.32, d)) * (1.0 - vein) + vec3(1.0) * smoothstep(-0.11, -0.05, d) * smoothstep(0.0, -0.05, d) * 0.5; c = mix(c, vec3(0.10, 0.06, 0.16), body);
  float glow = smoothstep(0.35, 0.0, d) * 0.30; a = max(a, body); if (a + glow < 0.02) discard;
  gl_FragColor = vec4(mix(vPaint, c, a), max(a * 0.95, glow));`,
    })), wide ? 'Butterflies' : 'Butterflies near');
    flying(settings.near, false);
    flying(settings.butterflies, true);
  }
  update(at: { x: number; y: number; z: number }): void { this.eye.value.set(at.x, at.y, at.z); }
}
