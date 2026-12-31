import { Color, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial } from 'three';
import { LAND } from '../../game/src/field/land';
import { NOISE } from '../../game/src/field/wave';
import type { DaytimeSettings } from '../logic/types';

/** Small lights that wander over the meadow at night, each glowing and going out in its own time. */
export class FirefliesView {
  readonly object: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly count: number;

  constructor({ count, size, color, low, high }: DaytimeSettings['fireflies']) {
    this.count = count;
    const card = new PlaneGeometry(1, 1);
    card.setAttribute('aSpot', new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
    this.object = new InstancedMesh(card, new ShaderMaterial({
      uniforms: { uClock: { value: 0 }, uMuch: { value: 0 }, uSize: { value: size }, uColor: { value: new Color(color) }, uLow: { value: low }, uHigh: { value: high } },
      vertexShader: `
attribute vec4 aSpot;
uniform float uClock;
uniform float uSize;
uniform float uLow;
uniform float uHigh;
${NOISE}
${LAND}
varying vec2 vAt;
varying float vGlow;
void main() {
  float s = aSpot.w * 6.2832, t = uClock, r = 21.0 * sqrt(aSpot.x), a = aSpot.y * 6.2832;
  vec2 at = vec2(cos(a), sin(a)) * r + vec2(sin(t * 0.23 + s) + 0.5 * sin(t * 0.61 + s * 3.0), cos(t * 0.19 + s * 2.0) + 0.5 * cos(t * 0.53 + s)) * 1.3;
  vec3 p = vec3(at.x, landHeight(at) + mix(uLow, uHigh, aSpot.z * aSpot.z) + 0.25 * sin(t * 0.8 + s * 4.0), at.y);
  vGlow = pow(max(0.0, sin(t * (0.7 + 0.5 * aSpot.z) + s * 7.0)), 1.6);
  vAt = position.xy * 2.0;
  vec4 view = viewMatrix * vec4(p, 1.0);
  view.xy += position.xy * max(uSize, -view.z * 0.004) * 5.0;
  gl_Position = projectionMatrix * view;
}`,
      fragmentShader: `
uniform vec3 uColor;
uniform float uMuch;
varying vec2 vAt;
varying float vGlow;
void main() {
  float d = length(vAt), light = smoothstep(0.24, 0.10, d) * 2.4 + pow(max(0.0, 1.0 - d), 2.6) * 0.42;
  gl_FragColor = vec4(uColor * light * vGlow * uMuch, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, premultipliedAlpha: true, depthWrite: false,
    }), count);
    this.object.name = 'Fireflies';
    this.object.frustumCulled = false;
    this.object.renderOrder = 6;
  }

  update(dt: number, much: number): void {
    const { uniforms } = this.object.material;
    uniforms.uClock.value += dt;
    uniforms.uMuch.value = much;
    this.object.visible = much > 0.02;
    this.object.count = this.count;
  }
}
