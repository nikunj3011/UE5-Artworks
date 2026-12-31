import { AdditiveBlending, BackSide, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { NOISE } from '../../game/src/field/wave';

/** How long it is seen. */
const SECONDS = 1.1;

/** The blow: a flash where the fist lands, a shell of air that runs out from it, and a ring of dust along the ground. */
export class ShockView {
  readonly object = new Group();
  private readonly age = { value: 9 };
  private readonly shell: Mesh;
  private readonly ring: Mesh;
  private readonly flash: Mesh;
  private wide = 1;

  constructor() {
    const draw = (fragment: string, extra = '') => ({
      uniforms: { uAge: this.age }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `varying vec2 vAt; varying vec3 vUp; varying vec3 vLook; void main() { vAt = uv; vec4 w = modelMatrix * vec4(position, 1.0); vUp = normalize(mat3(modelMatrix) * normal); vLook = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; ${extra} }`,
      fragmentShader: `${NOISE}\nuniform float uAge; varying vec2 vAt; varying vec3 vUp; varying vec3 vLook;\nvoid main() { float left = max(0.0, 1.0 - uAge / ${SECONDS.toFixed(2)}); vec3 c = vec3(0.0); float a = 0.0; ${fragment} gl_FragColor = vec4(c, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    });
    this.shell = new Mesh(new SphereGeometry(1, 48, 32), new ShaderMaterial({
      ...draw('float rim = pow(1.0 - abs(dot(vUp, vLook)), 5.0); c = vec3(0.80, 0.86, 1.10); a = rim * left * left * 0.8;'), side: BackSide,
    }));
    this.ring = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial(
      draw('vec2 q = vAt * 2.0 - 1.0; float d = length(q), n = noise2(vec2(atan(q.y, q.x) * 7.0, d * 5.0 - uAge * 3.0)); c = vec3(0.74, 0.76, 0.90); a = smoothstep(0.62, 0.95, d) * smoothstep(1.0, 0.96, d) * (0.35 + 0.9 * n) * left * 0.45;'),
    ));
    this.flash = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      ...draw('vec2 q = vAt * 2.0 - 1.0; float d = length(q), w = atan(q.y, q.x), ray = pow(noise2(vec2(cos(w), sin(w)) * 7.0 + 9.0), 2.4) * 0.95 + 0.10, k = max(0.0, 1.0 - uAge / 0.34); c = vec3(1.5, 1.45, 1.8); a = (smoothstep(ray, 0.0, d) * 0.7 + exp(-d * d * 26.0)) * k * k;'), depthTest: false,
    }));
    this.object.add(this.ring, this.shell, this.flash);
    this.object.name = 'Shock';
    this.object.visible = false;
    for (const part of this.object.children) {
      part.frustumCulled = false;
      part.renderOrder = 6;
    }
  }

  /** `wide`: how far it runs, in metres. Only a hit has a flash. */
  strike(at: Vector3, ground: number, wide: number, hit: boolean): void {
    this.age.value = 0;
    this.wide = wide;
    this.flash.visible = hit;
    this.shell.position.copy(at);
    this.flash.position.copy(at);
    this.ring.position.set(at.x, ground + 0.25, at.z);
  }

  update(dt: number, eye: Vector3): void {
    this.age.value += dt;
    this.object.visible = this.age.value < SECONDS;
    if (!this.object.visible) return;
    const t = this.age.value / SECONDS;
    const wide = 0.6 + this.wide * (1 - (1 - t) ** 2.4);
    this.shell.scale.setScalar(wide);
    this.ring.scale.set(wide, 1, wide);
    this.flash.lookAt(eye);
    this.flash.scale.setScalar(5.5 + 7 * t);
  }
}
