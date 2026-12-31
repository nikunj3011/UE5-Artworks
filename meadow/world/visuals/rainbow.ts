import { DoubleSide, Mesh, RingGeometry, ShaderMaterial, Vector3 } from 'three';
import type { WeatherSettings } from '../logic/types';

/** It stands behind the hills and in front of the mountains. */
const AWAY = 210;
const RAD = Math.PI / 180;

/** A rainbow keeps its place in the sky however far one walks. */
export class RainbowView {
  readonly object: Mesh<RingGeometry, ShaderMaterial>;
  private readonly toward: Vector3;
  private readonly settings: WeatherSettings['rainbow'];

  constructor(settings: WeatherSettings['rainbow']) {
    this.settings = settings;
    const { way, size, middle, width } = settings;
    this.toward = new Vector3(Math.sin(way * RAD) * Math.cos(middle * RAD), Math.sin(middle * RAD), -Math.cos(way * RAD) * Math.cos(middle * RAD));
    const inner = Math.tan((size - width) * RAD) * AWAY;
    const outer = Math.tan((size + width * 0.2) * RAD) * AWAY;
    this.object = new Mesh(new RingGeometry(inner, outer, 160, 1), new ShaderMaterial({
      uniforms: { uInner: { value: inner }, uOuter: { value: outer }, uStrength: { value: 0 } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float uInner;
uniform float uOuter;
uniform float uStrength;
varying vec2 vAt;
void main() {
  float t = (length(vAt) - uInner) / (uOuter - uInner);
  // Violet inside, red outside.
  vec3 c = clamp(vec3(1.5 - abs(t - 0.86) * 4.2, 1.45 - abs(t - 0.55) * 4.4, 1.4 - abs(t - 0.28) * 4.4), 0.0, 1.0);
  c.r += 0.45 * smoothstep(0.20, 0.06, t);
  float a = uStrength * smoothstep(0.0, 0.22, t) * smoothstep(1.0, 0.82, t);
  gl_FragColor = vec4(c * 1.15, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, side: DoubleSide,
    }));
    this.object.name = 'Rainbow';
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
    this.object.visible = false;
  }

  update(much: number, eye: Vector3): void {
    this.object.visible = much > 0.01;
    this.object.material.uniforms.uStrength.value = much * this.settings.strength;
    this.object.position.copy(eye).addScaledVector(this.toward, AWAY);
    this.object.lookAt(eye);
  }
}
