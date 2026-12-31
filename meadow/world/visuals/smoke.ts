import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { AIR, air, weather } from '../../game/src/field/air';
import { NOISE } from '../../game/src/field/wave';
import { puffAt, type Puff } from '../logic/smoke';
import type { Smoke } from '../logic/types';

const VERTEX = `
attribute vec4 aPuff; // place, size
attribute vec3 aLook; // how thick, how old, its own number
varying vec2 vAt;
varying vec3 vLook;
varying vec3 vPlace;
void main() {
  vAt = position.xy * 2.0; vLook = aLook;
  vec4 at = modelMatrix * vec4(aPuff.xyz, 1.0);
  vPlace = at.xyz;
  vec4 v = viewMatrix * at;
  v.xy += position.xy * aPuff.w * 2.0;
  gl_Position = projectionMatrix * v;
}`;
/** Round billows with an edge that frays as they thin out: light on the side of the sun, cool on the other. */
const FRAGMENT = `
uniform vec3 uPaint;
uniform float uStrength;
varying vec2 vAt;
varying vec3 vLook;
varying vec3 vPlace;
${NOISE}
${AIR}
void main() {
  float d = length(vAt), torn = fbm2(vAt * 1.7 + vLook.z * 37.0 + vec2(0.0, -vLook.y * 1.5));
  float cover = smoothstep(1.0, 0.45, d + (torn - 0.5) * (0.7 + 0.9 * vLook.y));
  float seen = cover * vLook.x * uStrength;
  if (seen < 0.004) discard;
  // The card counts as a ball, so that it has a lit side.
  vec3 ball = vec3(vAt, sqrt(max(0.0, 1.0 - d * d))), up = normalize((vec4(ball, 0.0) * viewMatrix).xyz);
  float light = smoothstep(-0.25, 0.75, dot(up, uSun) + (torn - 0.5) * 0.9);
  vec3 c = sunlit(uPaint, 0.45 + 0.55 * light) * mix(uDay, uBeam, 0.5) * (1.0 - 0.15 * uGloom.x);
  gl_FragColor = vec4(inHaze(c, vPlace), seen);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Smoke that rises from a chimney. Where its puffs are is worked out in logic/smoke.ts. */
export class SmokeView {
  readonly object: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly settings: Smoke;
  private readonly spots: InstancedBufferAttribute;
  private readonly looks: InstancedBufferAttribute;
  private readonly puff: Puff = { x: 0, y: 0, z: 0, size: 0, thick: 0, age: 0 };
  private clock = 0;

  /** `mouth`: the top of the chimney, in the world. */
  constructor(settings: Smoke, mouth: Vector3) {
    this.settings = settings;
    const card = new PlaneGeometry(1, 1);
    this.spots = new InstancedBufferAttribute(new Float32Array(settings.count * 4), 4).setUsage(DynamicDrawUsage);
    this.looks = new InstancedBufferAttribute(new Float32Array(settings.count * 3), 3).setUsage(DynamicDrawUsage);
    card.setAttribute('aPuff', this.spots);
    card.setAttribute('aLook', this.looks);
    this.object = new InstancedMesh(card, new ShaderMaterial({
      uniforms: { ...air, ...weather, uPaint: { value: new Color(settings.color) }, uStrength: { value: settings.strength } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
    }), settings.count);
    this.object.position.copy(mouth);
    this.object.renderOrder = 4;
    this.object.frustumCulled = false;
    this.object.name = 'Smoke';
  }

  update(dt: number): void {
    this.clock += dt;
    const { settings, puff } = this;
    for (let i = 0; i < settings.count; i++) {
      const { x, y, z, size, thick, age } = puffAt(i, this.clock, settings, weather.uBlow.value, puff);
      this.spots.setXYZW(i, x, y, z, size);
      this.looks.setXYZ(i, thick, age, i / settings.count);
    }
    this.spots.needsUpdate = this.looks.needsUpdate = true;
  }
}
