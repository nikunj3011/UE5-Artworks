import {
  BufferAttribute, CanvasTexture, Color, DataTexture, DoubleSide, FloatType, GLSL3, InstancedBufferGeometry, Mesh, BufferGeometry, NearestFilter, NoBlending,
  OrthographicCamera, RedFormat, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, HalfFloatType, LinearFilter,
} from 'three';
import { renderer } from 'clay';
import { FOG, air, weather } from '../../game/src/field/air';
import type { FeatherLevel } from '../logic/types';
import { RINGS } from './tornado';

/** What moves the feathers at a moment. */
export interface Air {
  amount: number;
  wind: number;
  wild: number;
  pull: number;
}

/** How many notes can ring at once. */
const NOTES = 8;
/** Random numbers that belong to a feather for good, and the tumbling of the air. */
const CHANCE = `
vec4 lots(vec2 at) { vec4 q = fract(vec4(at.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }`;

/**
 * The notes of the piano that still ring. Each runs outward as a ripple. A feather only hears notes near a pitch of its own.
 * `heard` gives how strongly note `i` reaches a feather, and in `since` the seconds since it arrived.
 */
const LISTEN = `
uniform vec4 uNotes[${NOTES}]; // where it began, x and z, how long ago, and its pitch, 0 to 1
uniform float uLoud[${NOTES}];
uniform vec2 uRipple; // how far, how fast
float heard(int i, vec2 spot, float own, out float since) {
  float far = distance(spot, uNotes[i].xy); since = uNotes[i].z - far / uRipple.y;
  return uLoud[i] * step(0.0, since) * smoothstep(0.32, 0.12, abs(own - uNotes[i].w)) * exp(-far / uRipple.x);
}`;

/**
 * Every feather is one pixel of two pictures: where it is and how far it has swung, and how fast it goes and its state.
 * State: below 0 it is not there; 0 to 1 it is growing in; 1 it flies; above 2 it has lain on the ground for state - 2 seconds.
 */
const MOVE = `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outPlace;
layout(location = 1) out vec4 outSpeed;
uniform sampler2D uPlace;
uniform sampler2D uSpeed;
uniform sampler2D uGround;
uniform vec4 uField; // middle x and z, how far to each side there are feathers, side of the ground map
uniform int uSide;
uniform float uDt;
uniform float uClock;
uniform float uShow; // how many are about
uniform float uFalling; // of those, how many go on falling from the sky
uniform float uWind;
uniform float uWild;
uniform float uPull;
uniform float uGusts;
uniform float uCeiling;
uniform vec2 uWay;
uniform vec2 uFall;
uniform float uSway;
uniform float uDown;
uniform vec4 uRings[${RINGS + 1}];
uniform float uTall;
uniform vec2 uTwist; // round and up
uniform vec4 uBlast; // a push from here, metres a second
uniform vec4 uGust; // the same along a line, in front of a fist
uniform vec3 uGustWay;
uniform vec3 uArea; // how far the hit carries, and the punch in the air ahead and to its sides
uniform vec2 uEye; // where the visitor stands
uniform vec3 uFirst; // where the very first feather begins
uniform float uHop;
${CHANCE}
${LISTEN}
float cell(vec3 p) { vec3 q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cell(i), cell(i + vec3(1, 0, 0)), f.x), mix(cell(i + vec3(0, 1, 0)), cell(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cell(i + vec3(0, 0, 1)), cell(i + vec3(1, 0, 1)), f.x), mix(cell(i + vec3(0, 1, 1)), cell(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** The curl of noise: it swirls, and never blows everything into one heap. */
vec3 swirl(vec3 p) {
  const float e = 0.35;
  float ax = noise3(p + vec3(0, e, 0)) - noise3(p - vec3(0, e, 0)), ay = noise3(p + vec3(0, 0, e)) - noise3(p - vec3(0, 0, e));
  vec3 q = p + vec3(31.4, 17.2, 5.7);
  float bx = noise3(q + vec3(0, 0, e)) - noise3(q - vec3(0, 0, e)), by = noise3(q + vec3(e, 0, 0)) - noise3(q - vec3(e, 0, 0));
  vec3 r = p + vec3(-9.1, 44.3, 23.9);
  float cx = noise3(r + vec3(e, 0, 0)) - noise3(r - vec3(e, 0, 0)), cy = noise3(r + vec3(0, e, 0)) - noise3(r - vec3(0, e, 0));
  return vec3(cx - by, ay - cy, bx - ax) / (2.0 * e);
}
float groundAt(vec2 at) { return texture(uGround, (at - uField.xy) / uField.w + 0.5).r; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  float number = float(at.y * uSide + at.x), own = number / float(uSide * uSide);
  vec4 place = texelFetch(uPlace, at, 0), speed = texelFetch(uSpeed, at, 0);
  vec4 r = lots(vec2(at) + 0.5), s = lots(vec2(at.yx) + 71.5);
  vec3 p = place.xyz, v = speed.xyz; float turn = place.w, state = speed.w;
  bool fluff = r.x < uDown;
  if (own >= uShow) { outPlace = vec4(p, turn); outSpeed = vec4(0.0, 0.0, 0.0, -1.0); return; }

  // A new one, or one that has lain long enough: from the sky in still air, from upwind in the wind, and from the ground about for the tornado.
  bool lain = state > 2.0 + 7.0 + 16.0 * r.y && uWind < 1.0 && uPull < 0.1 && own < uFalling;
  if (state < 0.0 || lain) {
    vec4 n = lots(vec2(at) * 1.37 + fract(uClock * 0.137) * 311.0);
    vec2 side = n.xy * 2.0 - 1.0, way = normalize(uWay);
    float blown = smoothstep(1.0, 8.0, uWind);
    // Upwind, or anywhere.
    vec2 upwind = -way * (0.35 + 0.65 * n.x) + vec2(-way.y, way.x) * side.y;
    p.xz = uField.xy + mix(side, clamp(upwind, -1.0, 1.0), step(r.z, blown)) * uField.z;
    p.y = groundAt(p.xz) + mix(1.2 + n.z * 20.0, 0.2 + n.z * n.z * 16.0, blown);
    // In still air most of them fall where they can be seen.
    if (blown < 0.5 && r.w < 0.7) { p.xz = uEye + side * (4.0 + 20.0 * s.w); p.y = groundAt(p.xz) + 1.2 + n.z * 12.0; }
    if (lain) p.y = groundAt(p.xz) + 9.0 + 12.0 * n.z;
    if (number < 0.5 && !lain) p = uFirst;
    v = vec3(uWay.x, 0.0, uWay.y) * uWind * 0.6;
    turn = n.w * 6.2832; state = 0.0;
  }

  float ground = groundAt(p.xz), high = p.y - ground;
  float light = fluff ? 0.55 : 1.0; // down floats

  /* what the air does here */
  float gust = noise3(vec3(p.xz * 0.045 - uWay * uClock * 0.5, uClock * 0.12));
  float blow = uWind * (1.0 - uGusts + uGusts * 2.0 * smoothstep(0.25, 0.75, gust));
  vec3 tumble = swirl(vec3(p * 0.13) + vec3(-uWay.x, 0.12, -uWay.y) * uClock * 0.35) * uWild + swirl(p * 0.42 + uClock * 0.3) * uWild * 0.35;
  vec3 flow = vec3(uWay.x, 0.0, uWay.y) * blow * smoothstep(-0.3, 2.2, high + 0.4) + tumble;
  // Near the ground the wind picks them up again; too high up it lets them go.
  flow.y += blow * 0.16 * exp(-max(high, 0.0) / 3.5) - max(0.0, high - uCeiling) * 0.5 * (1.0 - uPull);

  float held = 0.0;
  if (uPull > 0.001) {
    float t = clamp((p.y - uRings[0].y) / uTall, 0.0, 0.9999), k = t * ${RINGS}.0;
    vec4 ring = mix(uRings[int(k)], uRings[min(int(k) + 1, ${RINGS})], fract(k));
    vec2 off = p.xz - ring.xz; float far = max(length(off), 0.3); vec2 out2 = off / far, round = vec2(out2.y, -out2.x);
    // Most hug the wall. A few fly wide of it.
    float orbit = ring.w * (0.92 + 0.35 * r.z + 1.6 * pow(r.w, 5.0)) + 0.4 * r.w;
    held = uPull * (1.0 - smoothstep(orbit + 12.0 + 45.0 * uPull, orbit + 20.0 + 70.0 * uPull, far));
    float spin = uTwist.x * (0.8 + 0.4 * s.x) * (far < orbit ? 0.35 + 0.65 * far / orbit : pow(orbit / far, 0.62));
    float inward = clamp((orbit - far) * 1.7, -7.5, 9.0);
    float wall = smoothstep(orbit * 2.6 + 3.0, orbit * 1.15, far), top = 0.10 + 0.90 * pow(s.y, 1.35);
    float rise = uTwist.y * (0.55 + 0.9 * s.z) * wall * smoothstep(top, top - 0.10, t) * mix(0.30, 1.0, smoothstep(0.0, 0.30, t));
    // What reaches its height is thrown out and sinks back down outside.
    float thrown = smoothstep(top - 0.07, top, t);
    vec3 whirl = vec3(round.x, 0.0, round.y) * spin + vec3(out2.x, 0.0, out2.y) * mix(inward, 7.0, thrown);
    whirl.y = rise - thrown * 5.0 + (1.0 - wall) * 0.9 * smoothstep(2.0, 0.0, high);
    flow = mix(flow, whirl + tumble * 0.45, held);
    // Going round takes a pull toward the middle, or they would all fly off.
    float going = dot(v.xz, round);
    v.xz -= out2 * going * going / far * uDt * held * (1.0 - thrown) * step(orbit * 0.4, far);
  }

  /* what the feather does in it */
  float calm = 1.0 - smoothstep(1.5, 6.0, length(flow));
  turn += uDt * mix(3.0 + 5.0 * r.y + length(v) * 0.35, uSway * (1.4 + 0.9 * r.y), calm);
  float swing = sin(turn), heading = r.z * 6.2832 + uClock * 0.12 * (r.w - 0.5);
  float drop = mix(uFall.x, uFall.y, r.y) * light;
  // In still air it swings from side to side: slow at the ends, dropping fastest through the middle.
  vec3 goal = flow + vec3(cos(heading), 0.0, sin(heading)) * swing * 0.95 * calm * light;
  goal.y -= drop * mix(1.0, 0.45 + 1.1 * cos(turn) * cos(turn), calm);
  // What a blow has thrown keeps flying for a while, instead of stopping short in the air.
  float thrownFar = mix(1.0, 0.3, smoothstep(12.0, 36.0, length(v - goal)));
  v += (goal - v) * (1.0 - exp(-(fluff ? 7.0 : 3.2 + 2.0 * r.w) * thrownFar * uDt));

  /* pushes: from the hit, and from a punch in the air */
  if (uBlast.w > 0.0) {
    vec3 off = p - uBlast.xyz; float far = length(off) + 0.01;
    v += (off / far + vec3(0.0, 0.35, 0.0)) * uBlast.w * exp(-far / uArea.x) * (0.45 + 0.9 * s.w);
    if (state > 2.0) state = 1.0;
  }
  if (uGust.w > 0.0) {
    vec3 off = p - uGust.xyz; float along = dot(off, uGustWay), wide = length(off - uGustWay * along);
    float k = uGust.w * smoothstep(-0.3, 0.4, along) * exp(-max(along, 0.0) / uArea.y) * exp(-pow(wide / (uArea.z + max(along, 0.0) * 0.55), 2.0));
    v += (uGustWay + (off - uGustWay * along) * 0.5) * k;
    if (k > 1.0 && state > 2.0) state = 1.0;
  }

  /* the piano: a small hop as a note passes, and in the tornado a step out of the ring */
  float mine = lots(vec2(at) + 211.3).y, rung = 0.0;
  for (int i = 0; i < ${NOTES}; i++) if (uLoud[i] > 0.0) { float since, k = heard(i, p.xz, mine, since); rung += k * smoothstep(0.28, 0.08, since); }
  if (rung > 0.001) {
    rung = min(rung, 1.6) * uHop;
    v += vec3(cos(turn) * 7.0, 15.0, sin(turn) * 7.0) * rung * uDt;
    if (held > 0.0) { vec2 aside = p.xz - uRings[0].xz; v.xz += aside / max(length(aside), 0.3) * rung * held * 34.0 * uDt; }
    if (state > 2.0 && rung > 0.12) { state = 1.0; v = vec3(0.0, 1.0 + 1.8 * rung, 0.0); }
  }

  /* lying on the ground until the wind is strong enough */
  if (state > 2.0) {
    if (length(flow.xz) > 1.6 + 3.0 * r.w) { state = 1.0; v = flow * 0.4 + vec3(0.0, 1.2 + 1.8 * s.x, 0.0); }
    else { state += uDt; v = vec3(0.0); p.y = ground + 0.02 + 0.03 * r.w; }
  } else {
    p += v * uDt;
    state = min(1.0, state + uDt * 1.6);
    ground = groundAt(p.xz);
    if (p.y < ground + 0.03) {
      p.y = ground + 0.03;
      if (length(flow.xz) < 1.4) { state = 2.001; v = vec3(0.0); }
      else { v.y = abs(v.y) * 0.3 + 0.8 * r.y; v.xz *= 0.8; }
    }
  }
  // What the wind carries off on one side comes in on the other.
  vec2 off = p.xz - uField.xy;
  if (abs(off.x) > uField.z || abs(off.y) > uField.z) {
    float over = p.y - ground;
    off -= sign(off) * step(uField.z, abs(off)) * uField.z * 2.0;
    p.xz = uField.xy + off; p.y = groundAt(p.xz) + over;
  }
  outPlace = vec4(p, turn);
  outSpeed = vec4(v, state);
}`;

/** `many`: how many shades there are. */
const VERTEX = (many: number) => `
uniform vec4 uShades[${many}]; // colour, and the share of all feathers up to and with this one
varying vec3 vPaint;
uniform highp sampler2D uPlace;
uniform highp sampler2D uSpeed;
uniform int uSide;
uniform vec2 uLong;
uniform float uDown;
varying vec2 vAt;
varying vec3 vPlace;
varying vec3 vUp;
varying vec2 vKind; // fluffy, own shade
varying float vRung; // how brightly a note still glows in it
uniform vec2 uShine; // how brightly, how long
${CHANCE}
${LISTEN}
void main() {
  ivec2 at = ivec2(gl_InstanceID % uSide, gl_InstanceID / uSide);
  vec4 place = texelFetch(uPlace, at, 0), speed = texelFetch(uSpeed, at, 0);
  vec4 r = lots(vec2(at) + 0.5), s = lots(vec2(at.yx) + 71.5);
  vRung = 0.0;
  if (speed.w < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float mine = lots(vec2(at) + 211.3).y;
  for (int i = 0; i < ${NOTES}; i++) if (uLoud[i] > 0.0) { float since, k = heard(i, place.xz, mine, since); vRung += k * smoothstep(0.0, 0.05, since) * exp(-max(since, 0.0) / uShine.y); }
  vRung = min(vRung, 1.2);
  bool fluff = r.x < uDown;
  float lies = step(2.0, speed.w), go = length(speed.xyz), fast = smoothstep(1.2, 7.0, go) * (1.0 - lies);
  float size = (fluff ? 0.32 : 1.0) * mix(uLong.x, uLong.y, s.x * s.x) * smoothstep(0.0, 1.0, speed.w);
  // None may cover the whole view as it flies past the eyes.
  size *= smoothstep(0.35, 2.4, distance(place.xyz, cameraPosition)) * (1.0 - lies) + lies;

  float pick = lots(vec2(at) + 133.7).x;
  vPaint = uShades[0].rgb;
  for (int i = 1; i < ${many}; i++) if (pick > uShades[i - 1].w) vPaint = uShades[i].rgb;

  // Which way the quill points: anywhere in still air, along the flight in the wind.
  float turn = place.w, heading = r.z * 6.2832 + turn * 0.11;
  vec3 idle = vec3(cos(heading), 0.0, sin(heading));
  float swing = sin(turn), rock = cos(turn);
  // The way it swings, its broad side leads and its edge dips.
  vec3 along = normalize(mix(idle + vec3(0.0, -0.95 + 1.15 * s.z + 0.25 * swing, 0.0) * (1.0 - lies), speed.xyz / max(go, 0.01) + (s.xyz - 0.5) * 0.9, fast));
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 across = normalize(cross(along, abs(along.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : up)), face = cross(across, along);
  float roll = mix(rock * 0.7 + (s.w - 0.5) * 2.2, turn * 0.9 + s.w * 6.2832, fast) * (1.0 - lies) + lies * (s.w - 0.5) * 0.35;
  vec3 side = across * cos(roll) + face * sin(roll); face = cross(side, along);

  // The feather bows along its length and cups across it, and flutters at speed.
  float t = position.y - 0.42, bow = (0.05 + 0.15 * s.y) + 0.10 * fast * sin(turn * 5.0 + position.y * 4.0);
  float wide = fluff ? 0.62 : 0.25 + 0.06 * s.w;
  vec3 spot = along * -t + side * position.x * wide * 0.5 + face * (-bow * t * t * 1.6 + 0.10 * wide * position.x * position.x * 1.4);
  vPlace = place.xyz + spot * size;
  vUp = normalize(face + along * (-bow * t * 3.0) - side * position.x * 0.35);
  vAt = vec2(position.x * 0.5 + 0.5, position.y); vKind = vec2(fluff ? 1.0 : 0.0, s.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
}`;
const FRAGMENT = `
${FOG}
uniform sampler2D uShape;
uniform vec3 uSun;
uniform vec3 uSunTint;
varying vec3 vPaint;
uniform vec3 uSheen;
uniform vec3 uRim;
uniform vec3 uNoteGlow;
uniform vec2 uShine;
varying float vRung;
varying vec2 vAt;
varying vec3 vPlace;
varying vec3 vUp;
varying vec2 vKind;
void main() {
  // The picture holds two shapes side by side: a feather and a tuft of down. Red is the barbs, green the quill.
  vec4 shape = texture2D(uShape, vec2(vAt.x * 0.5 + 0.5 * vKind.x, vAt.y));
  // Far off, where a feather is a few pixels wide, it must not wear away.
  float small = clamp(max(fwidth(vAt.x) * 1.6, fwidth(vAt.y) * 2.0), 0.0, 1.0);
  float solid = clamp((shape.a * (1.0 + 1.6 * small) - 0.5) / max(fwidth(shape.a), 0.12) + 0.5, 0.0, 1.0);
  if (solid < 0.08) discard;
  vec3 look = normalize(cameraPosition - vPlace), up = normalize(vUp); if (dot(up, look) < 0.0) up = -up;
  float facing = dot(up, look), sky = up.y * 0.5 + 0.5;
  // Raven black: ink, with a cold blue sheen in one band and violet at the edges.
  float gleam = pow(max(0.0, dot(up, normalize(look + normalize(uSun + vec3(0.0, 0.5, 0.0))))), 14.0);
  float band = smoothstep(0.35, 0.75, sky) * smoothstep(0.98, 0.55, facing);
  vec3 lit = uSunTint * 0.75 + 0.18;
  // Gray ones are softer: a little lighter from above, and darker toward the tip.
  float gray = smoothstep(0.012, 0.16, dot(vPaint, vec3(0.30, 0.59, 0.11)));
  vec3 c = vPaint * mix(0.4 + 1.5 * shape.r + 0.5 * vKind.y, (0.60 + 0.55 * shape.r + 0.18 * vKind.y) * (0.72 + 0.40 * sky) * mix(1.12, 0.50, smoothstep(0.50, 1.0, vAt.y) * (1.0 - vKind.x)), gray) * lit;
  c += uSheen * lit * (gleam * 0.5 + band * 0.06) * shape.r * (1.0 - 0.6 * vKind.x) * (1.0 - 0.8 * gray);
  c += uRim * lit * pow(1.0 - facing, 3.0) * 0.16 * (1.0 - 0.6 * gray) + vPaint * shape.g * mix(5.0, 0.45, gray) * lit;
  // A note lights the quill and the rims first.
  c += uNoteGlow * vRung * uShine.x * (0.16 + 0.30 * shape.r + 1.3 * shape.g + 0.9 * pow(1.0 - facing, 2.0));
  c += vec3(0.30, 0.36, 0.5) * uGloom.w * sky * 0.5;
  gl_FragColor = vec4(inFog(c, vPlace), solid);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The two shapes, drawn here once: a raven's flight feather with a few splits in it, and a tuft of down. */
function drawShapes(): CanvasTexture {
  const canvas = document.createElement('canvas');
  const wide = 128, tall = 512;
  canvas.width = wide * 2;
  canvas.height = tall;
  const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
  let state = 7;
  const chance = () => ((state = (state * 16807) % 2147483647) / 2147483647);
  const quill = (y: number) => wide * 0.5 + 9 * Math.sin((y / tall) * 2.2 - 0.3);
  /** How far the vane goes to either side of the quill, from the tip (0) to the root (1). */
  const vane = (t: number, broad: number) => broad * Math.min(1, Math.sqrt(t / 0.16)) * (t > 0.72 ? Math.max(0, 1 - ((t - 0.72) / 0.17) ** 1.5) : 1) * (1 - 0.18 * t);
  const splits = [-1, 1].map((side) => Array.from({ length: 4 }, () => ({ at: 0.16 + chance() * 0.55, wide: 0.012 + chance() * 0.016, side })));
  pen.lineCap = 'round';
  for (const [k, side] of [-1, 1].entries()) {
    for (let y = 4; y < tall * 0.93; y += 0.8) {
      const t = y / tall, long = vane(t, side < 0 ? 38 : 50) * (0.965 + 0.035 * chance());
      if (long < 1) continue;
      let cut = 1;
      for (const split of splits[k]) { const d = Math.abs(t - split.at) / split.wide; if (d < 1) cut = Math.min(cut, 0.35 + 0.65 * d); }
      const shade = Math.round(90 + 120 * chance());
      pen.strokeStyle = `rgb(${shade},0,0)`;
      pen.lineWidth = 1.7;
      pen.beginPath();
      const x = quill(y), reach = long * cut;
      pen.moveTo(x, y + 14);
      // Barbs leave the quill at a slant and bend toward the tip.
      pen.quadraticCurveTo(x + side * reach * 0.55, y + 9 - reach * 0.12, x + side * reach, y - reach * 0.42);
      pen.stroke();
    }
  }
  for (let y = 6; y < tall - 3; y += 1) {
    pen.fillStyle = 'rgb(120,255,0)';
    const thick = 0.8 + 3.4 * (y / tall);
    pen.fillRect(quill(y) - thick / 2, y, thick, 1.5);
  }
  // Down: soft hairs from one root.
  for (let i = 0; i < 230; i++) {
    const a = (chance() - 0.5) * 2.7, long = tall * (0.45 + 0.42 * chance()) * (1 - 0.32 * Math.abs(a)), x0 = wide * 1.5, y0 = tall * 0.93;
    const x1 = x0 + Math.sin(a) * long * 0.17, y1 = y0 - Math.cos(a) * long;
    pen.strokeStyle = `rgb(${Math.round(80 + 120 * chance())},0,0)`;
    pen.lineWidth = 2.6;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.quadraticCurveTo(x0 + (x1 - x0) * 1.5, y0 + (y1 - y0) * 0.45, x1, y1);
    pen.stroke();
  }
  const picture = new CanvasTexture(canvas);
  picture.anisotropy = 8;
  return picture;
}

const STEP = 1 / 60;
const GROUND = 192;

/** Thousands of feathers, moved by the graphics card. */
export class FeathersView {
  readonly object: Mesh;
  readonly count: number;
  /** Without it there are none, and nothing is worked out. */
  private readonly on: boolean;
  private readonly side: number;
  private readonly targets: WebGLRenderTarget[];
  private readonly stage = new Scene();
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mover: ShaderMaterial;
  private readonly look: ShaderMaterial;
  private readonly shape: InstancedBufferGeometry;
  private now = 0;
  private left = 0;
  private clock = 0;
  private readonly notes = Array.from({ length: NOTES }, () => new Vector4());
  private readonly loud = new Array<number>(NOTES).fill(0);
  private nextNote = 0;

  /** `groundAt` gives the height feathers come to lie at. */
  constructor(level: FeatherLevel, count: number, rings: Vector4[], groundAt: (x: number, z: number) => number) {
    const { feathers, tornado, start } = level;
    this.on = feathers.on;
    this.side = Math.round(Math.sqrt(count));
    this.count = this.side * this.side;
    const exact = renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType;
    const make = () => {
      const target = new WebGLRenderTarget(this.side, this.side, { count: 2, type: exact, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });
      return target;
    };
    this.targets = [make(), make()];

    // The lie of the land round the middle between the visitor and the tornado, as a picture.
    const middle = new Vector2((start.at[0] + tornado.at[0]) / 2, (start.at[1] + tornado.at[1]) / 2);
    const span = feathers.room * 2 + 8;
    const heights = new Float32Array(GROUND * GROUND);
    for (let j = 0; j < GROUND; j++) for (let i = 0; i < GROUND; i++) heights[j * GROUND + i] = groundAt(middle.x + ((i + 0.5) / GROUND - 0.5) * span, middle.y + ((j + 0.5) / GROUND - 0.5) * span);
    const land = new DataTexture(heights, GROUND, GROUND, RedFormat, FloatType);
    const smoothly = renderer.extensions.has('OES_texture_float_linear');
    land.minFilter = land.magFilter = smoothly ? LinearFilter : NearestFilter;
    land.needsUpdate = true;

    const way = new Vector2(...feathers.way).normalize();
    const { piano } = level;
    const ringing = { uNotes: { value: this.notes }, uLoud: { value: this.loud }, uRipple: { value: new Vector2(piano.reach, piano.speed) } };
    this.mover = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        uPlace: { value: null }, uSpeed: { value: null }, uGround: { value: land }, uField: { value: new Vector4(middle.x, middle.y, feathers.room, span) }, uSide: { value: this.side },
        uDt: { value: STEP }, uClock: { value: 0 }, uShow: { value: 0 }, uFalling: { value: level.stages[0].amount }, uWind: { value: 0 }, uWild: { value: 0 }, uPull: { value: 0 },
        uGusts: { value: feathers.gusts }, uCeiling: { value: feathers.ceiling }, uWay: { value: way }, uFall: { value: new Vector2(...feathers.fall) }, uSway: { value: feathers.sway }, uDown: { value: feathers.down },
        uRings: { value: rings }, uTall: { value: tornado.height }, uTwist: { value: new Vector2(tornado.speed, tornado.lift) },
        uBlast: { value: new Vector4() }, uGust: { value: new Vector4() }, uGustWay: { value: new Vector3(0, 0, -1) }, uArea: { value: new Vector3(level.punch.blastArea, level.punch.gustLong, level.punch.gustWide) }, uEye: { value: new Vector2() }, uFirst: { value: new Vector3() }, uHop: { value: piano.hop }, ...ringing,
      },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: MOVE, depthTest: false, depthWrite: false, blending: NoBlending,
    });
    const sheet = new BufferGeometry();
    sheet.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const page = new Mesh(sheet, this.mover);
    page.frustumCulled = false;
    this.stage.add(page);

    // Across: edge, quill, edge. Along: from the root (0) to the tip (1).
    const ROWS = 5;
    const points: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= ROWS; j++) for (let i = -1; i <= 1; i++) {
      points.push(i, j / ROWS, 0);
      if (j < ROWS && i < 1) {
        const a = j * 3 + i + 1;
        index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
    this.shape = new InstancedBufferGeometry();
    this.shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    this.shape.setIndex(index);
    this.shape.instanceCount = 0;
    const all = feathers.shades.reduce((sum, { share }) => sum + share, 0);
    let upTo = 0;
    const shades = feathers.shades.map(({ color, share }) => {
      const { r, g, b } = new Color(color);
      return new Vector4(r, g, b, (upTo += share / all));
    });
    this.look = new ShaderMaterial({
      uniforms: {
        uPlace: { value: null }, uSpeed: { value: null }, uSide: { value: this.side }, uLong: { value: new Vector2(...feathers.length) }, uDown: { value: feathers.down }, uShape: { value: drawShapes() },
        uSun: air.uSun, uSunTint: air.uSunTint, uShades: { value: shades }, uSheen: { value: new Color(feathers.sheen) }, uRim: { value: new Color(feathers.edge) }, uNoteGlow: { value: new Color(piano.glow) }, uShine: { value: new Vector2(piano.shine, piano.shineSeconds) }, ...ringing, ...weather,
      },
      vertexShader: VERTEX(shades.length), fragmentShader: FRAGMENT, side: DoubleSide, alphaToCoverage: true,
    });
    this.object = new Mesh(this.shape, this.look);
    this.object.frustumCulled = false;
    this.object.name = 'Feathers';
    this.object.visible = this.on;
    this.clear(new Vector3());
  }

  /** None at all. The first one will begin its fall at `first`. */
  clear(first: Vector3): void {
    this.mover.uniforms.uFirst.value.copy(first);
    this.clock = 0;
    this.left = 0;
    this.loud.fill(0);
    this.mover.uniforms.uShow.value = 0;
    // With none to show, one step empties each picture.
    this.step();
    this.step();
    this.shape.instanceCount = 0;
  }

  /** A note is struck here. `pitch` and `loud` run from 0 to 1. */
  note(from: Vector3, pitch: number, loud: number): void {
    this.notes[this.nextNote].set(from.x, from.z, 0, pitch);
    this.loud[this.nextNote] = loud;
    this.nextNote = (this.nextNote + 1) % NOTES;
  }

  /** The hit: everything flies away from here. */
  blast(from: Vector3, strength: number): void {
    this.mover.uniforms.uBlast.value.set(from.x, from.y, from.z, strength);
  }

  /** A punch in the air pushes what is in front of it. */
  gust(from: Vector3, way: Vector3, strength: number): void {
    this.mover.uniforms.uGust.value.set(from.x, from.y, from.z, strength);
    this.mover.uniforms.uGustWay.value.copy(way);
  }

  update(dt: number, now: Air, eye: Vector3): void {
    if (!this.on) return;
    const u = this.mover.uniforms;
    u.uEye.value.set(eye.x, eye.z);
    for (const note of this.notes) note.z += dt;
    u.uShow.value = now.amount;
    u.uWind.value = now.wind;
    u.uWild.value = now.wild;
    u.uPull.value = now.pull;
    this.shape.instanceCount = Math.ceil(now.amount * this.count);
    // Steps of one length, so that they fly the same on every screen; a slow computer skips rather than falls behind.
    this.left = Math.min(this.left + dt, STEP * 4);
    if (dt < STEP * 0.5) {
      // Slow motion: small steps, or they would jerk.
      this.left = 0;
      this.step(dt);
    } else for (; this.left >= STEP * 0.98; this.left = Math.max(0, this.left - STEP)) this.step();
  }

  private step(dt = STEP): void {
    const u = this.mover.uniforms;
    const from = this.targets[this.now];
    const to = this.targets[1 - this.now];
    this.clock += dt;
    u.uDt.value = dt;
    u.uClock.value = this.clock;
    u.uPlace.value = from.textures[0];
    u.uSpeed.value = from.textures[1];
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(to);
    renderer.render(this.stage, this.eye as never);
    renderer.setRenderTarget(before);
    this.now = 1 - this.now;
    this.look.uniforms.uPlace.value = to.textures[0];
    this.look.uniforms.uSpeed.value = to.textures[1];
    // A push lasts for one step.
    u.uBlast.value.w = u.uGust.value.w = 0;
  }
}
