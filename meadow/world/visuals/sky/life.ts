import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3, Vector4, type IUniform } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { between, pick, type Chance } from '../../logic/sky/chance';
import type { Sea } from '../../logic/sky/sea';
import { lump } from './greens';
import { SWELL } from './ocean';
import { hex, painting, rgb } from './paint';

const cards = (count: number, size = 4): InstancedBufferGeometry => {
  const all = new InstancedBufferGeometry(), card = new PlaneGeometry(2, 2);
  all.setAttribute('position', card.getAttribute('position')); all.setIndex(card.index);
  all.setAttribute('aOwn', new InstancedBufferAttribute(new Float32Array(count * size).map(() => Math.random()), size));
  all.instanceCount = count;
  return all;
};

/** Soap bubbles that mirror the sky, the sea and the cat, in all the colours of a thin film. Some drift round the visitor; bursts of them rise from what falls or dissolves. */
export class BubblesView {
  readonly object = new Group();
  private readonly bursts: { at: Vector4; big: { value: number }; mesh: Mesh }[] = [];
  private next = 0;
  private readonly moved = { value: new Vector3() };
  constructor(count: number) {
    this.object.name = 'Bubbles';
    const head = `varying vec2 vAt;\nvarying vec3 vMid;\nvarying float vOwn;\nvarying float vLives;`;
    const make = (many: number, where: string, uniforms: Record<string, IUniform>) => {
      const mesh = new Mesh(cards(many), painting({
        transparent: true, depthWrite: false, uniforms,
        vertexHead: `attribute vec4 aOwn;\nuniform vec3 uMoved;\nuniform vec4 uFrom;\nuniform float uBig;\n${head}`,
        vertex: `
  vAt = position.xy; vOwn = aOwn.w; vLives = 1.0; float size; vec3 at; ${where}
  vMid = at; vec3 to = normalize(cameraPosition - at), right = normalize(cross(vec3(0.0, 1.0, 0.0), to)), over = cross(to, right);
  float wobble = 0.05 * sin(uTime * 3.0 + aOwn.x * 40.0); gl_Position = projectionMatrix * viewMatrix * vec4(at + (right * position.x * (1.0 + wobble) + over * position.y * (1.0 - wobble)) * size, 1.0);`,
        head,
        fragment: `
  float r = length(vAt); if (r > 1.0 || vLives <= 0.0) discard;
  vec3 eye = normalize(cameraPosition - vMid), right = normalize(cross(vec3(0.0, 1.0, 0.0), eye)), over = cross(eye, right), n = right * vAt.x + over * vAt.y + eye * sqrt(1.0 - r * r);
  // The world in it: once on its front, and once more upside down on the inside of its back.
  vec3 back = reflect(-eye, n), inner = reflect(-eye, normalize(n * vec3(-1.0, -1.0, -1.0) + eye * 1.6)); vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    vec3 d = k == 0 ? back : inner; vec3 s = airAt(d); vec2 q = d.xz / (abs(d.y) + 0.25);
    if (d.y > 0.0) s = mix(s, vec3(1.25, 1.24, 1.18), smoothstep(0.48, 0.66, noise2(q * 1.9 + 4.0) * 0.7 + noise2(q * 4.3) * 0.3) * smoothstep(0.9, 0.2, d.y));
    else s = mix(s, ${hex('#F3A25A')}, smoothstep(0.85, 0.60, length(q + uHero.xz * 0.004)) * 0.85);
    c += s * (k == 0 ? 0.75 : 0.45);
  }
  float rim = pow(r, 3.5), thick = r * 7.0 + 1.4 * noise2(vAt * 2.2 + vOwn * 30.0 + uTime * 0.25) + vOwn * 5.0 - vAt.y * 1.4; vec3 film = 0.5 + 0.5 * cos(thick * vec3(1.0, 1.22, 1.45) + vec3(0.0, 2.0, 4.1));
  c = mix(c, film * 1.5, 0.28 + 0.34 * rim);
  float spark = smoothstep(0.16, 0.04, length((vAt - vec2(-0.42, 0.48)) * mat2(0.8, 0.6, -0.6, 0.8) * vec2(0.55, 1.2))) + 0.5 * smoothstep(0.08, 0.02, length(vAt - vec2(0.45, -0.50)));
  c += vec3(1.5) * spark; float a = (0.10 + 0.62 * rim + 0.85 * spark) * smoothstep(1.0, 0.96, r);
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.95) * vLives * smoothstep(0.5, 2.5, distance(cameraPosition, vMid)));`,
      }));
      mesh.frustumCulled = false; mesh.renderOrder = 7; this.object.add(mesh);
      return mesh;
    };
    make(count, `vec3 box = vec3(90.0, 70.0, 90.0); vec3 run = aOwn.xyz * box + uMoved * (0.7 + 0.6 * aOwn.w) + vec3(sin(uTime * 0.5 + aOwn.w * 30.0), 0.0, cos(uTime * 0.4 + aOwn.w * 50.0)) * 1.6;
  vec3 off = mod(run - uHero, box) - box * 0.5; at = uHero + off; vec3 far = abs(off) / (box * 0.5); vLives = smoothstep(1.0, 0.8, max(far.x, max(far.y, far.z))); size = 0.10 + 1.25 * pow(aOwn.x, 3.0);`, { uMoved: this.moved, uFrom: { value: new Vector4() }, uBig: { value: 1 } });
    for (let i = 0; i < 5; i++) {
      const at = new Vector4(0, 0, 0, -99), big = { value: 1 }, mesh = make(130, `float age = uTime - uFrom.w, t = age * (0.5 + 0.6 * aOwn.z) - aOwn.y * 1.2; vec2 way = vec2(cos(aOwn.x * 6.283), sin(aOwn.x * 6.283));
  at = uFrom.xyz + vec3(way * (3.0 + 15.0 * aOwn.w) * uBig * (1.0 - exp(-t * 0.9)), 0.0).xzy + vec3(sin(t + aOwn.w * 9.0), 0.0, cos(t * 1.1 + aOwn.z * 9.0)) * 1.2; at.y += t * (3.0 + 5.0 * aOwn.z) * mix(0.35, 1.0, uBig);
  size = (0.3 + 1.7 * aOwn.w * aOwn.w) * uBig * smoothstep(0.0, 0.7, t); vLives = t > 0.0 ? smoothstep(7.0, 4.5, t) : 0.0; if (vLives <= 0.0) size = 0.0;`, { uMoved: this.moved, uFrom: { value: at }, uBig: big });
      mesh.visible = false; this.bursts.push({ at, big, mesh });
    }
  }
  /** `big`: 1 for a house, less for a person. */
  burst(x: number, y: number, z: number, time: number, big = 1): void {
    this.bursts[this.next].big.value = big;
    this.bursts[this.next].at.set(x, y, z, time);
    this.next = (this.next + 1) % this.bursts.length;
  }
  update(dt: number, time: number): void {
    // They rise slowly and go with the wind.
    this.moved.value.x += dt * 1.3; this.moved.value.y += dt * 0.8; this.moved.value.z += dt * 0.5;
    for (const { at, mesh } of this.bursts) mesh.visible = time - at.w < 16;
  }
}

/** White birds far off and far below, in loose flocks. */
export function makeBirds(count: number, chance: Chance): Mesh {
  const g = new InstancedBufferGeometry(), at: number[] = [], index: number[] = [];
  // Each wing is three strips from the body out to its tip.
  for (const s of [-1, 1]) { const from = at.length / 3; for (const [x, front, back] of [[0.04, -0.26, 0.20], [0.42, -0.30, 0.06], [0.78, -0.16, 0.08], [1.15, 0.10, 0.14]]) at.push(x * s, 0, front, x * s, 0, back); for (let i = 0; i < 3; i++) { const j = from + i * 2; index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }
  const b = at.length / 3; at.push(0, 0.03, -0.52, -0.09, 0, -0.1, 0.09, 0, -0.1, 0, 0.02, 0.34, -0.13, 0, 0.56, 0.13, 0, 0.56); index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4, b + 5);
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); g.instanceCount = count;
  const round = new Float32Array(count * 4), own = new Float32Array(count * 4); let flock = [0, 0, 0, 0], way = 1, from = 0;
  for (let i = 0; i < count; i++) {
    if (i % 9 === 0) { const a = chance() * 6.28, far = between(chance, 60, 380); flock = [Math.cos(a) * far, between(chance, 200, 330), Math.sin(a) * far, between(chance, 120, 330)]; way = chance() < 0.5 ? -1 : 1; from = chance() * 6.28; }
    const k = i % 9; round.set([flock[0], flock[1] + between(chance, -7, 7), flock[2], flock[3] + Math.ceil(k / 2) * (k % 2 ? 8 : -8) + between(chance, -3, 3)], i * 4); own.set([from - (way * Math.ceil(k / 2) * 9) / flock[3], way, between(chance, 2.4, 4), chance()], i * 4);
  }
  g.setAttribute('aRound', new InstancedBufferAttribute(round, 4)); g.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
  const mesh = new Mesh(g, painting({
    side: DoubleSide, vertexHead: 'attribute vec4 aRound;\nattribute vec4 aOwn;\nvarying vec3 vWorld;\nvarying float vOut;',
    vertex: `
  float a = aOwn.x + uTime * 9.0 * aOwn.y / aRound.w, rests = smoothstep(-0.2, 0.5, sin(uTime * 0.4 + aOwn.w * 20.0)), flap = sin(uTime * 6.5 + aOwn.w * 30.0 - abs(position.x) * 0.9) * mix(0.14, 0.62, rests) + 0.16;
  vec3 front = vec3(-sin(a), 0.0, cos(a)) * aOwn.y, side = vec3(-front.z, 0.0, front.x), p = position; p.y += abs(p.x) * flap; p.x *= 1.0 - 0.16 * abs(flap); vOut = abs(position.x);
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) + side * 0.25 * aOwn.y); vWorld = aRound.xyz + vec3(cos(a) * aRound.w, sin(a * 2.0 + aOwn.w) * 5.0, sin(a) * aRound.w) + (front * -p.z + up * p.y + side * p.x) * aOwn.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
    head: 'varying vec3 vWorld;\nvarying float vOut;',
    fragment: `vec3 c = mix(vec3(1.18, 1.17, 1.12), vec3(0.62, 0.76, 0.90), smoothstep(0.8, 1.15, vOut) * 0.7); gl_FragColor = vec4(misty(c, vWorld), 1.0);`,
  }));
  mesh.name = 'Birds'; mesh.frustumCulled = false;
  return mesh;
}

/** What is in the sea: rocks with warm tops, lily pads that ride on the swell, their flowers, and a raft with a leaf for an oar. */
export class SeaThings {
  readonly object = new Group();
  readonly raft = new Group();
  constructor(sea: Sea, coast: IUniform, chance: Chance) {
    const matrix = new Matrix4(), at = new Vector3(), turn = new Quaternion(), size = new Vector3(), up = new Vector3(0, 1, 0), tint = new Color();
    const scatter = <T>(mesh: InstancedMesh, list: T[], put: (one: T) => void, colors: string[]) => { list.forEach((one, i) => { put(one); mesh.setMatrixAt(i, matrix.compose(at, turn, size)); mesh.setColorAt(i, tint.set(pick(chance, colors))); }); mesh.frustumCulled = false; this.object.add(mesh); };
    const stone = painting({
      vertexHead: 'varying vec3 vPaint;\nvarying vec3 vUp;\nvarying vec3 vWorld;',
      vertex: `mat3 m = mat3(modelMatrix); vUp = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))); vPaint = instanceColor; vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: 'varying vec3 vPaint;\nvarying vec3 vUp;\nvarying vec3 vWorld;',
      fragment: `
  // Broken into planes, as a brush would: pale warm tops, brown sides, dark cracks.
  vec3 flat1 = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(flat1, cameraPosition - vWorld) < 0.0) flat1 = -flat1; vec3 n = normalize(mix(normalize(vUp), flat1, 0.75)); vec2 b = strokes(vWorld * 0.045, n), b2 = strokes(vWorld * 0.16, n);
  float tone = hash1(floor(flat1.xz * 5.0) + floor(flat1.y * 5.0)); vec3 c = mix(${hex('#8D7A70')}, ${hex('#E3CDAA')}, clamp(n.y * 0.95 + b.x * 0.7 + (tone - 0.5) * 0.45, 0.0, 1.0)) * mix(vec3(1.0), vPaint, 0.5);
  c *= 1.0 + b2.x * 0.35 + b.y * 0.2; c = mix(c, ${hex('#7FA84A')}, smoothstep(0.90, 0.97, n.y + b.x * 0.3) * 0.75); c *= mix(vec3(0.42, 0.48, 0.62), vec3(1.0), smoothstep(0.3, 2.6, vWorld.y + b.x * 2.0));
  gl_FragColor = vec4(misty(lit(c, n, b.x * 1.5, 1.0), vWorld), 1.0);`,
    });
    for (let kind = 0; kind < 3; kind++) {
      const list = sea.rocks.filter((_, i) => i % 3 === kind);
      // Their outline at the water is a little inside the line of foam.
      scatter(new InstancedMesh(lump(3, 0.16, chance), stone, list.length), list, ({ x, z, r }) => { at.set(x, -r * 0.08, z); turn.setFromAxisAngle(up, chance() * 6.28); size.set(r * 0.98, r * between(chance, 0.4, 0.95), r * 0.98); }, ['#ffffff', '#f2dcc8', '#dfe3ea']);
    }

    /* lily pads: a round leaf with a notch, its edge bent up a little */
    const rim = 26, leaf: number[] = [0, 0.02, 0], fan: number[] = [];
    for (let i = 0; i <= rim; i++) { const a = 0.24 + (i / rim) * (Math.PI * 2 - 0.48), r = 1 + 0.03 * Math.sin(i * 2.1); leaf.push(Math.cos(a) * r, 0.05, Math.sin(a) * r); if (i < rim) fan.push(0, i + 2, i + 1); }
    const pad = new BufferGeometry(); pad.setAttribute('position', new BufferAttribute(new Float32Array(leaf), 3)); pad.setIndex(fan);
    const floats = (flower: boolean) => painting({
      side: DoubleSide, uniforms: { uCoast: coast }, vertexHead: `varying vec3 vPaint;\nvarying vec3 vOwn;\nvarying vec3 vWorld;\n${SWELL}`,
      vertex: `vOwn = position; vPaint = instanceColor; vec3 w = (modelMatrix * vec4(position, 1.0)).xyz; w.y += waveAt(w.xz, coastAt(w.xz)) + 0.22; vWorld = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);`,
      head: 'varying vec3 vPaint;\nvarying vec3 vOwn;\nvarying vec3 vWorld;',
      fragment: flower
        ? `float r = length(vOwn.xz); vec3 c = mix(${hex('#FFD44F')}, vPaint, smoothstep(0.16, 0.24, r)); c *= 0.9 + 0.2 * smoothstep(0.0, 0.6, vOwn.y); gl_FragColor = vec4(misty(sunlit(c, 0.97), vWorld), 1.0);`
        : `float r = length(vOwn.xz), a = atan(vOwn.z, vOwn.x); vec2 b = strokes(vWorld * 0.12, vec3(0.0, 1.0, 0.0)); vec3 c = vPaint * (1.0 + b.x * 0.35); c = mix(c, c * vec3(1.35, 1.22, 0.95), smoothstep(0.05, 0.0, abs(fract(a * 1.75) - 0.5) * r) * 0.5); c = mix(c, c * vec3(0.55, 0.78, 0.62), smoothstep(0.86, 0.98, r)); c = mix(c, c * vec3(1.18, 1.10, 1.0), smoothstep(0.3, -0.8, vOwn.x - vOwn.z * 0.5)); gl_FragColor = vec4(misty(sunlit(c, 0.96), vWorld), 1.0);`,
    });
    scatter(new InstancedMesh(pad, floats(false), sea.lilies.length), sea.lilies, ({ x, z, r }) => { at.set(x, 0, z); turn.setFromAxisAngle(up, chance() * 6.28); size.setScalar(r); }, ['#B8DB3A', '#9CCB3E', '#CFE64E', '#79B648']);
    const petals: number[] = [], sheet: number[] = [];
    for (const [n, long, high] of [[8, 1, 0.28], [6, 0.66, 0.62]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + high, j = petals.length / 3, c = Math.cos(a), s = Math.sin(a); petals.push(0, 0.06, 0, c * long * 0.55 - s * 0.2, high * 0.4, s * long * 0.55 + c * 0.2, c * long * 0.55 + s * 0.2, high * 0.4, s * long * 0.55 - c * 0.2, c * long, high, s * long); sheet.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    const bloom = new BufferGeometry(); bloom.setAttribute('position', new BufferAttribute(new Float32Array(petals), 3)); bloom.setIndex(sheet);
    const open = sea.lilies.filter(({ flower }) => flower);
    scatter(new InstancedMesh(bloom, floats(true), open.length), open, ({ x, z, r }) => { at.set(x + r * 0.3, 0.1, z + r * 0.2); turn.setFromAxisAngle(up, chance() * 6.28); size.setScalar(r * 0.42); }, ['#FFFFFF', '#FFE3EF', '#FFC4DA', '#F4F0FF']);

    /* the raft */
    const log = (x: number, long: number, r: number, color: string, z = 0) => { const g = new CylinderGeometry(r, r, long, 10).rotateX(Math.PI / 2).translate(x, r * 0.5, z).toNonIndexed(), n = g.getAttribute('position').count, c = rgb(color); g.deleteAttribute('uv'); g.setAttribute('aTint', new BufferAttribute(new Float32Array(n * 3).map((_, i) => c[i % 3]), 3)); return g; };
    const parts = [-2, -1, 0, 1, 2].flatMap((i) => { const long = 6.4 + ((i * i * 3) % 4) * 0.35; return [log(i * 1.02, long, 0.55, i % 2 ? '#9A6A48' : '#A97A55'), ...[-1, 1].map((e) => log(i * 1.02, 0.9, 0.58, '#D9523A', e * (long / 2 - 0.4)))]; });
    for (const z of [-1.9, 1.9]) parts.push(log(0, 5.6, 0.16, '#E9D8B4').rotateY(Math.PI / 2).translate(0, 0.72, z));
    const wood = painting({
      side: DoubleSide, vertexHead: 'attribute vec3 aTint;\nvarying vec3 vPaint;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vOwn;', vertex: 'vOwn = position; vPaint = aTint; vUp = normalize(mat3(modelMatrix) * normal); vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);',
      head: 'varying vec3 vPaint;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vOwn;', fragment: 'vec3 n = normalize(vUp); vec2 b = strokes(vOwn * vec3(0.5, 0.5, 0.12), vec3(0.0, 1.0, 0.0)); gl_FragColor = vec4(misty(lit(vPaint * (1.0 + b.x * 0.6), n, b.x, 1.0), vWorld), 1.0);',
    });
    this.raft.add(new Mesh(mergeGeometries(parts), wood));
    // The leaf: ragged along its edge, with a stalk to hold.
    const blade: number[] = [], over: number[] = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16, w = Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.05)) ** 0.8 * 1.5 * (i % 2 ? 0.72 : 1.05); for (const s of [-1, 0, 1]) blade.push(s * w, Math.abs(s) * 0.22 - t * t * 0.7, t * 6); if (i < 16) { const j = i * 3; over.push(j, j + 3, j + 1, j + 1, j + 3, j + 4, j + 1, j + 4, j + 2, j + 2, j + 4, j + 5); } }
    const frond = new BufferGeometry(); frond.setAttribute('position', new BufferAttribute(new Float32Array(blade), 3)); frond.setIndex(over); frond.computeVertexNormals();
    frond.setAttribute('aTint', new BufferAttribute(new Float32Array(blade.length).map((_, i) => rgb(Math.floor(i / 3) % 3 === 1 ? '#A8CF6A' : '#4F8F4A')[i % 3]), 3));
    const oar = new Group(); oar.add(new Mesh(frond, wood), new Mesh(log(0, 4, 0.11, '#7FA85A', -2).deleteAttribute('uv'), wood)); oar.position.set(2.6, 1.5, 0.4); oar.rotation.set(0.14, 1.25, 0); this.raft.add(oar);
    this.object.add(this.raft); this.object.name = 'In the sea';
  }
}
