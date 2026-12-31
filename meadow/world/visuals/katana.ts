import { AdditiveBlending, Color, DoubleSide, Group, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { NOISE } from '../../game/src/field/wave';
import type { FeatherLevel, Place } from '../logic/types';
import type { Loaded } from './model';

/** The katana as it stands in the ground, with a glint and a thin column of light so that it is found. */
export class StandingKatana {
  readonly object = new Group();
  private readonly glow: ShaderMaterial;
  private readonly column: Mesh;
  private clock = 0;

  constructor({ object }: Loaded, place: Place, settings: FeatherLevel['katana']) {
    // Point down, handle up, leaning a little.
    const sword = new Group().add(object.clone());
    sword.rotation.x = Math.PI;
    sword.position.y = settings.length - settings.sunk;
    const lean = new Group().add(sword);
    lean.rotation.set(0, (settings.turn * Math.PI) / 180, (settings.lean * Math.PI) / 180, 'YXZ');
    this.glow = new ShaderMaterial({
      uniforms: { uClock: { value: 0 }, uTint: { value: new Color(settings.color) } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float uClock; uniform vec3 uTint; varying vec2 vAt;
void main() {
  float x = abs(vAt.x - 0.5) * 2.0, y = vAt.y * 5.0, beat = 0.75 + 0.25 * sin(uClock * 2.0);
  float beam = exp(-x * x * 40.0) * smoothstep(0.0, 0.25, y) * smoothstep(5.0, 0.8, y) * 0.34;
  // A star at the end of the handle.
  vec2 q = vec2((vAt.x - 0.5) * 1.6, y - ${(settings.length - settings.sunk).toFixed(2)});
  float wink = pow(max(0.0, sin(uClock * 1.7)), 6.0), star = exp(-abs(q.x) * 34.0 - abs(q.y) * 9.0) + exp(-abs(q.y) * 34.0 - abs(q.x) * 9.0);
  gl_FragColor = vec4(uTint, (beam + star * wink * 0.9) * beat);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    });
    this.column = new Mesh(new PlaneGeometry(1.6, 5).translate(0, 2.5, 0), this.glow);
    this.column.renderOrder = 5;
    this.object.add(lean, this.column);
    this.object.position.set(place.x, place.y, place.z);
    this.object.name = 'Katana';
  }

  update(dt: number, there: boolean, eye: Vector3): void {
    this.object.visible = there;
    if (!there) return;
    this.clock += dt;
    this.glow.uniforms.uClock.value = this.clock;
    this.column.rotation.y = Math.atan2(eye.x - this.object.position.x, eye.z - this.object.position.z);
  }
}

/** The way a slash runs at angle 0, seen from behind it: from up on the right down to the left. This points to where it begins. */
export const SLANT = new Vector3(0.57, 0.82, 0).normalize();

const AXIS = new Vector3(0, 0, 1);

/** The blade of air: a bright crescent that flies ahead and grows as it goes. */
export class AirBladeView {
  readonly object: Mesh;
  private readonly uniforms = { uAge: { value: 0 }, uTint: { value: new Color() } };
  private readonly from = new Vector3();
  private readonly way = new Vector3();
  private readonly turn = new Quaternion();
  private readonly roll = new Quaternion();
  private readonly wide: number;
  private readonly plain = new Color();
  private much = 1;

  constructor(settings: FeatherLevel['katana']) {
    this.wide = settings.wide;
    this.plain.set(settings.color);
    this.uniforms.uTint.value.set(settings.color);
    // u runs along the crescent, v across it. It bows away from whoever sent it.
    const shape = new PlaneGeometry(2, 1, 40, 4);
    const at = shape.getAttribute('position');
    const across = new Vector3(0, 0, -1).cross(SLANT);
    const spot = new Vector3();
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i);
      const v = at.getY(i) * 2;
      const angle = u * 1.25;
      spot.copy(SLANT).multiplyScalar(Math.sin(angle)).addScaledVector(across, v * 0.17 * (1 - u * u));
      // The middle is ahead, and so is its keen edge.
      spot.z = (1 - Math.cos(angle)) * 0.75 + Math.abs(v) * 0.22 * (1 - u * u);
      at.setXYZ(i, spot.x, spot.y, spot.z);
    }
    this.object = new Mesh(shape, new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
${NOISE}
uniform float uAge; uniform vec3 uTint; varying vec2 vAt;
void main() {
  float side = abs(vAt.y), ends = 1.0 - vAt.x * vAt.x, torn = noise2(vec2(vAt.x * 9.0, vAt.y * 3.0 - uAge * 14.0));
  float core = smoothstep(0.42, 0.0, side), glow = smoothstep(1.0, 0.1, side + (torn - 0.5) * 0.7);
  gl_FragColor = vec4(mix(uTint, vec3(1.5), core), (core + glow * 0.55) * smoothstep(0.0, 0.35, ends));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    }));
    this.object.frustumCulled = false;
    this.object.renderOrder = 7;
    this.object.name = 'Air blade';
    this.object.visible = false;
  }

  /** `angle` turns it, in radians, counter-clockwise as seen from behind. `much` makes it larger, `tint` gives it another colour. */
  start(from: Vector3, look: Quaternion, angle: number, much = 1, tint?: string): void {
    this.much = much;
    if (tint) this.uniforms.uTint.value.set(tint);
    else this.uniforms.uTint.value.copy(this.plain);
    this.from.copy(from);
    this.turn.copy(look);
    this.way.set(0, 0, -1).applyQuaternion(look);
    this.turn.multiply(this.roll.setFromAxisAngle(AXIS, angle));
    this.uniforms.uAge.value = 0;
  }

  /** `far`: metres flown, below 0 when there is none. */
  update(dt: number, far: number): void {
    this.object.visible = far >= 0;
    if (far < 0) return;
    this.uniforms.uAge.value += dt;
    this.object.position.copy(this.from).addScaledVector(this.way, 0.9 + far);
    this.object.quaternion.copy(this.turn);
    this.object.scale.setScalar(this.wide * this.much * (0.3 + 0.7 * Math.min(1, far / 9)));
  }
}
