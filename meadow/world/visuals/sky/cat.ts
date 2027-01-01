import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, Mesh, TubeGeometry, Vector2, Vector3 } from 'three';
import { HEAD, type CatNet } from '../../logic/sky/cat';
import { Gaze } from '../../logic/sky/gaze';
import { SHADE, shadows } from './ocean';
import { hex, painting } from './paint';

/** Where grass grows on the cat: the same in the shader of its fur and in that of the blades. */
export const TURF = `float turfAt(vec2 p) { return noise2(p * 0.021 + 5.0) * 0.62 + noise2(p * 0.055 + 31.0) * 0.28 + noise2(p * 0.17) * 0.10; }`;

/** The giant cat: orange fur with darker stripes and a cream face, laid on in strokes, with turf growing in it. */
export class CatView {
  readonly object = new Group();
  /** Which way the eyes look, across and up, from -1 to 1; how far they are open; how wide the pupils are. */
  private readonly eyes = { uLook: { value: new Vector2() }, uOpen: { value: 1 }, uWide: { value: 0.5 } };
  private readonly gaze = new Gaze();
  private readonly size: number;
  constructor(net: CatNet, size: number) {
    this.size = size;
    const skin = new BufferGeometry();
    skin.setAttribute('position', new BufferAttribute(net.positions, 3));
    skin.setAttribute('normal', new BufferAttribute(net.normals, 3));
    skin.setIndex(new BufferAttribute(net.indices, 1));
    const body = new Mesh(skin, painting({
      uniforms: { ...shadows, ...this.eyes },
      vertexHead: 'varying vec3 vAt;\nvarying vec3 vWorld;\nvarying vec3 vUp;',
      vertex: `vAt = position / ${size.toFixed(1)}; vUp = normal; vWorld = position; vWorld.y *= uBreath; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head: `varying vec3 vAt;\nvarying vec3 vWorld;\nvarying vec3 vUp;\nuniform vec2 uLook;\nuniform float uOpen;\nuniform float uWide;\n${SHADE}\n${TURF}
float line1(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }`,
      fragment: `
  vec3 n = normalize(vUp), a = vAt; float away = distance(cameraPosition, vWorld), close = 1.0 - smoothstep(120.0, 420.0, away);
  float r = length(a.xz), turn = atan(a.z, a.x), ragged = noise2(a.xz * 15.0) - 0.5, fine = noise2(a.xz * 52.0 + a.y * 30.0) - 0.5;
  vec3 h = a - vec3(${HEAD.x}, ${HEAD.y}, ${HEAD.z}); float side = abs(h.x);
  float head = smoothstep(1.24, 1.06, length(h / vec3(${HEAD.rx}, ${HEAD.ry}, ${HEAD.rz})) + ragged * 0.05), ear = smoothstep(0.50, 0.55, a.y);
  head = max(head, ear);
  float tail = smoothstep(0.735, 0.765, r + fine * 0.02) * smoothstep(0.24, 0.36, turn) * smoothstep(2.15, 2.0, turn) * smoothstep(0.17, 0.14, a.y);
  // Ginger fur, lighter low down.
  vec3 ginger = mix(${hex('#F0964A')}, ${hex('#F7B469')}, smoothstep(0.25, 0.75, noise2(a.xz * 5.0) + ragged * 0.4)), dark = ${hex('#C9602C')}, cream = ${hex('#FFF0D8')};
  vec3 c = mix(ginger, cream, smoothstep(0.17, 0.06, a.y + ragged * 0.07) * 0.85 * (1.0 - tail));
  // Stripes across the back, in pairs, that thin out down the sides.
  float across = (r - 0.52) / 0.36, beat = sin(turn * 17.0 + sin(r * 16.0) * 0.45 + ragged * 1.5), thin = 0.30 + 0.55 * across * across;
  float stripes = smoothstep(thin, thin + 0.22, beat) * smoothstep(0.13, 0.24, a.y + ragged * 0.08) * smoothstep(0.10, 0.24, r);
  c = mix(c, dark, stripes * 0.82 * (1.0 - head) * (1.0 - tail));
  c = mix(c, mix(ginger, dark, smoothstep(-0.05, 0.30, sin(turn * 21.0 + ragged))), tail);
  vec4 eyes = vec4(0.0);
  if (head > 0.0) {
    vec3 f = ginger;
    // Three strokes on the forehead, and two on each cheek.
    float brow = smoothstep(0.016, 0.006, abs(side - 0.062 * smoothstep(-0.3, 0.2, -h.z)) - 0.004 + fine * 0.014) * smoothstep(0.10, 0.02, h.z) * smoothstep(-0.26, -0.14, h.z);
    brow = max(brow, smoothstep(0.016, 0.006, abs(side - 0.135 - h.z * 0.10) + fine * 0.014) * smoothstep(0.02, -0.06, h.z) * smoothstep(-0.24, -0.14, h.z));
    brow = max(brow, smoothstep(0.014, 0.005, abs(h.z - 0.02 - (side - 0.2) * 0.5) + fine * 0.012) * smoothstep(0.215, 0.255, side));
    brow = max(brow, smoothstep(0.014, 0.005, abs(h.z - 0.085 - (side - 0.2) * 0.35) + fine * 0.012) * smoothstep(0.205, 0.245, side));
    f = mix(f, dark, brow * 0.85 * (1.0 - ear));
    // Cream round the mouth and up the nose.
    float muzzle = smoothstep(1.04, 0.94, length(vec2(side, h.y + 0.095) / vec2(0.165, 0.125)) + ragged * 0.07) * smoothstep(0.05, 0.12, h.z);
    f = mix(f, cream, max(muzzle, smoothstep(0.03, 0.012, side + fine * 0.01) * smoothstep(0.06, 0.16, h.z)));
    // Cheeks blush.
    f = mix(f, ${hex('#FF8F86')}, smoothstep(0.070, 0.0, length(vec2(side - 0.250, (h.y + 0.030) * 1.2))) * smoothstep(0.0, 0.05, h.z) * 0.55);
    // The eyes lie on the slope of the brow: e.x runs outward, e.y up along it.
    vec2 e = vec2(side - 0.145, (h.y - 0.112) * 0.873 - (h.z - 0.242) * 0.490);
    float here = step(0.0, h.z) * step(0.0, h.y), t = e.x / 0.088, bow1 = max(0.0, 1.0 - t * t), low = -0.046 * bow1 + e.x * 0.12, high = mix(low + 0.002, 0.066 * pow(bow1, 0.62) + e.x * 0.16, uOpen);
    float edge = 0.0022, within = smoothstep(edge, -edge, e.y - high) * smoothstep(-edge, edge, e.y - low) * smoothstep(1.0, 0.985, abs(t)) * smoothstep(0.03, 0.12, uOpen);
    // Both look the same way, though one is the mirror of the other.
    vec2 ball = vec2(uLook.x * sign(h.x) * 0.030, uLook.y * 0.018 + 0.006), q = e - ball; float r1 = length(q);
    vec3 white = mix(${hex('#FFFDF2')}, ${hex('#BFD3DA')}, smoothstep(0.02, -0.012, high - e.y - 0.022)), iris = mix(${hex('#1F8C74')}, ${hex('#C9F06A')}, smoothstep(0.030, -0.040, q.y)); iris = mix(iris, ${hex('#F7D65A')}, smoothstep(0.030, 0.012, r1) * 0.7); iris *= 0.88 + 0.24 * noise2(vec2(atan(q.y, q.x) * 9.0, r1 * 40.0));
    vec3 look = mix(white, mix(iris, ${hex('#123B44')}, smoothstep(0.040, 0.047, r1)), smoothstep(0.0500, 0.0475, r1));
    look = mix(look, ${hex('#0B1526')}, smoothstep(0.003, -0.002, length(q * vec2(1.0 / mix(0.24, 0.85, uWide), 1.0)) - 0.033));
    // Two sparks, which stay on the side of the light in both eyes.
    vec2 g = vec2(e.x * sign(h.x), e.y) - vec2(uLook.x * 0.022, uLook.y * 0.014); look = mix(look, vec3(1.25), smoothstep(0.0145, 0.0125, length(g - vec2(-0.019, 0.026)))); look = mix(look, vec3(1.1), smoothstep(0.0070, 0.0055, length(g - vec2(0.018, -0.016))));
    // The lid: a dark line that comes down, its shadow, and lashes at the outer end.
    look *= 1.0 - 0.30 * smoothstep(0.022, 0.0, high - e.y);
    float lid = smoothstep(0.0025, 0.0, abs(e.y - high) - 0.0052 * (0.55 + 0.45 * bow1)) * smoothstep(1.06, 1.0, abs(t)), under = smoothstep(0.0020, 0.0, abs(e.y - low) - 0.0016) * smoothstep(1.0, 0.9, abs(t)) * 0.8;
    vec2 tip = vec2(0.086, 0.014); lid = max(lid, smoothstep(0.0035, 0.0, line1(e, tip, tip + vec2(0.030, 0.014 * (uOpen * 2.0 - 1.0))) - 0.0030)); lid = max(lid, smoothstep(0.0035, 0.0, line1(e, tip - vec2(0.012, -0.010 * uOpen), tip + vec2(0.016, 0.030 * (uOpen * 2.0 - 1.0))) - 0.0026));
    // Eyebrows: a soft brushed stroke over each eye, thick inside and thin outside, that sinks a little as the eye shuts.
    float over = e.x + 0.004, arch = e.y - (0.096 + 0.012 * uOpen + 0.10 * over - 5.0 * over * over), stroke = 0.0125 * smoothstep(0.072, -0.02, over) * smoothstep(-0.062, -0.040, over);
    f = mix(f, ${hex('#7A3218')}, smoothstep(0.003, -0.003, abs(arch) - stroke + fine * 0.007) * step(0.0005, stroke) * step(0.0, h.z) * 0.92);
    // Three dots on each side of the muzzle, where the whiskers grow.
    float dots = min(length(vec2(side - 0.070, h.y + 0.078)), min(length(vec2(side - 0.095, h.y + 0.098)), length(vec2(side - 0.070, h.y + 0.115)))); f = mix(f, ${hex('#A8603C')}, smoothstep(0.0065, 0.0045, dots) * step(0.2, h.z));
    eyes = vec4(look, within * here); f = mix(f, look, eyes.a); float ink = max(lid, under) * here; f = mix(f, ${hex('#4A2436')}, ink); eyes.a *= 1.0 - ink;
    // Nose.
    f = mix(f, ${hex('#E8697A')}, smoothstep(0.006, -0.002, length(vec2(side, h.z - 0.335) / vec2(1.0, 0.75)) - 0.030) * smoothstep(-0.05, -0.03, h.y));
    // The inside of the ears.
    f = mix(f, ${hex('#F6A3A0')}, ear * smoothstep(0.35, 0.65, n.z) * 0.9);
    c = mix(c, f, head);
  }
  // Fur: strokes that run along the body, fine ones only close by.
  vec2 way = normalize(vec2(-a.z, a.x) + 0.0001), flow = vec2(dot(vWorld.xz, way), r * ${size.toFixed(1)});
  float hair = noise2(flow * vec2(0.10, 0.9) + vWorld.y * 0.3) - 0.5, hair2 = noise2(flow * vec2(0.5, 4.2) + vWorld.y) - 0.5;
  vec2 brush = strokes(vWorld * 0.018, n);
  c *= 1.0 + brush.x * 0.30 + hair * 0.26 * close + hair2 * 0.20 * (1.0 - smoothstep(20.0, 90.0, away)) + fine * 0.10;
  // Turf and moss in soft cushions where the back is level.
  float turf = turfAt(vWorld.xz) + brush.x * 0.12 + (n.y - 0.9) * 0.55, grown = smoothstep(0.50, 0.56, turf) * smoothstep(0.52, 0.74, n.y) * (1.0 - ear) * (1.0 - head * smoothstep(-0.12, -0.02, h.z));
  vec3 green = mix(${hex('#4E9A3A')}, ${hex('#A4D653')}, clamp(noise2(vWorld.xz * 0.09) + brush.y * 0.6, 0.0, 1.0));
  c = mix(c, c * vec3(0.66, 0.74, 0.55), smoothstep(0.455, 0.52, turf) * (1.0 - grown) * smoothstep(0.52, 0.74, n.y) * 0.6 * (1.0 - head));
  c = mix(c, green, grown * 0.94);
  // Wet at the edge of the sea.
  c *= mix(vec3(0.55, 0.60, 0.72), vec3(1.0), smoothstep(0.5, 3.5, vWorld.y + ragged * 2.0));
  float open = openAt(vWorld); open *= mix(1.0, 0.45, smoothstep(0.02, -0.04, a.y - 0.16) * smoothstep(0.24, 0.10, length(a.xz - vec2(0.05, 0.10))));
  float blob = 1.0 - 0.55 * smoothstep(1.3, 0.2, length(vWorld.xz - uHero.xz)) * smoothstep(40.0, 0.0, uHero.y - vWorld.y) * step(vWorld.y - 2.0, uHero.y);
  // The eyes shine by themselves, a little.
  c = mix(c, eyes.rgb, eyes.a);
  vec3 o = lit(c, n, brush.x * 1.4 + hair * close * 0.6, open * blob);
  o = mix(o, eyes.rgb * mix(0.72, 1.0, open), eyes.a * 0.8);
  // Light comes through the fur at its rim.
  vec3 eye = (cameraPosition - vWorld) / away; float rim = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 3.0);
  o += c * rim * vec3(0.55, 0.42, 0.28) * (0.4 + 0.6 * smoothstep(-0.2, 0.6, dot(n, uSun)));
  gl_FragColor = vec4(misty(o, vWorld), 1.0);`,
    }));
    body.name = 'Cat'; body.frustumCulled = false;
    this.object.add(body);
    // Whiskers.
    const paint = painting({
      vertexHead: 'varying vec3 vWorld;', vertex: 'vWorld = position; vWorld.y = vWorld.y * uBreath + sin(uTime * 0.9 + position.z * 0.03) * 0.012 * abs(position.x + 34.0); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);',
      head: 'varying vec3 vWorld;', fragment: `gl_FragColor = vec4(misty(vec3(1.02, 0.98, 0.90), vWorld), 1.0);`,
    });
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const at = (out: number, up: number, on: number) => new Vector3((HEAD.x + side * out) * size, up * size, on * size);
      const hair = new Mesh(new TubeGeometry(new CatmullRomCurve3([at(0.085, 0.222 - i * 0.018, 0.70 + i * 0.008), at(0.25, 0.250 - i * 0.034, 0.73 + i * 0.03), at(0.44, 0.190 - i * 0.050, 0.70 + i * 0.07)]), 18, 0.42, 5), paint);
      hair.frustumCulled = false;
      this.object.add(hair);
    }
  }

  /** `at`: where the visitor is, whom the cat likes to watch. */
  update(dt: number, at: { x: number; y: number; z: number }): void {
    const { gaze, eyes, size } = this, x = at.x - HEAD.x * size, y = at.y - (HEAD.y + 0.112) * size, z = at.z - (HEAD.z + 0.242) * size, far = Math.hypot(x, y, z) || 1;
    // Up along the brow is partly up and partly back.
    gaze.update(dt, Math.max(-1, Math.min(1, (x / far) * 1.5)), Math.max(-1, Math.min(1, ((y * 0.873 - z * 0.490) / far) * 1.3)), far);
    eyes.uLook.value.set(gaze.x, gaze.y); eyes.uOpen.value = gaze.open; eyes.uWide.value = gaze.wide;
  }
}
