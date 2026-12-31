import { AnimationMixer, Euler, Group, MathUtils, Matrix4, Object3D, Quaternion, Vector3, type AnimationAction } from 'three';
import type { Pose } from '../logic/feathers';
import type { Hold } from '../logic/katana';
import type { FeatherLevel } from '../logic/types';
import type { Loaded } from './model';
import { HolesView } from './holes';
import { enchanted, humming } from './steel';

const { lerp } = MathUtils;

/** How the arm holds the sword: thumb up, the blade leaning in over the middle of the view. */
const HELD = new Quaternion().setFromEuler(new Euler(0.05, 0.14, -1.15, 'YXZ'));
/** In a slash the arm turns over and swings about this line, from up on the right, through ahead, down to the left. */
const ROLLED = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -2.18);
const ABOUT = new Vector3(-0.82, 0.57, 0).normalize();
const AHEAD = new Vector3(0, 0, 1);

/** The visitor's right arm, seen through their own eyes. It hangs on the camera, so everything here is in metres before the eyes. */
export class HandView {
  readonly object = new Group();
  private readonly mixer: AnimationMixer;
  private readonly shapes: Record<'Rest' | 'Fist' | 'Open' | 'Grip', AnimationAction>;
  private readonly sword = new Group();
  private readonly holes: HolesView;
  private readonly bladeLength: number;
  private readonly swung = new Quaternion();
  private readonly aslant = new Quaternion();
  /** How far the vibration has turned the sword in the hand just now. */
  private hummed = 0;
  private clock = 0;

  constructor({ model, object, clips }: Loaded, katana: Loaded, power: FeatherLevel['power']) {
    // The file stands upright on its elbow. Here it points ahead, with the back of the hand up.
    object.rotation.x = -Math.PI / 2;
    // It turns about the elbow, which is this far along the arm.
    object.position.z = model.height * 0.45;
    this.object.add(object);
    object.traverse((part) => {
      part.frustumCulled = false;
      // It has no body to belong to, so its shadow would look odd.
      part.castShadow = false;
    });
    this.mixer = new AnimationMixer(object);
    const shape = (name: string) => {
      const clip = clips.find((one) => one.name === name);
      if (!clip) throw new Error(`the hand has no movement called ${name}`);
      return this.mixer.clipAction(clip).play();
    };
    this.shapes = { Rest: shape('Rest'), Fist: shape('Fist'), Open: shape('Open'), Grip: shape('Grip') };
    this.takeSword(object, katana);
    this.bladeLength = katana.model.height;
    this.holes = new HolesView(power, katana.model.height);
    this.sword.add(this.holes.object);
    this.object.name = 'Hand';
    this.object.visible = false;
  }

  /** Puts the sword into the closed hand. It belongs to the wrist, so it goes wherever the hand goes. */
  private takeSword(arm: Object3D, { model, object }: Loaded): void {
    const wrist = arm.getObjectByName('wrist');
    if (!wrist) throw new Error('the hand has no wrist');
    arm.updateMatrixWorld(true);
    // The file of the hand has a size of its own; the sword is in metres.
    const size = 1 / wrist.getWorldScale(new Vector3()).x;
    // The blade leaves on the side of the thumb, its edge forward, a little aslant across the palm.
    const tilt = 0.26;
    const blade = new Vector3(-Math.cos(tilt), Math.sin(tilt), 0);
    const edge = new Vector3(Math.sin(tilt), Math.cos(tilt), 0);
    this.sword.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, -1), blade, edge));
    this.sword.scale.setScalar(size);
    // The hollow of the closed hand, and the place on the handle that lies in it, just below the guard.
    this.sword.position.set(0, 0.34, -0.1).addScaledVector(blade, -model.height * 0.18 * size);
    const own = object.clone();
    own.traverse((part) => {
      part.frustumCulled = false;
      part.castShadow = false;
    });
    this.sword.add(own);
    wrist.add(this.sword);
  }

  /** Where the middle of the blade is in the world, as it was last drawn. */
  bladeAt(out: Vector3): Vector3 {
    return this.sword.localToWorld(out.set(0, this.bladeLength * 0.67, 0));
  }

  /** The arm with the sword in it. */
  private wield(dt: number, { up, slash, swing, angle }: Hold, walking: number, shake: number, buzz: number): void {
    const t = this.clock;
    // Quick and small, like a struck tuning fork.
    const hum = buzz * 0.0075;
    humming.value = buzz;
    this.holes.update(dt, enchanted.value);
    const bob = walking * (1 - slash);
    const k = (swing + 1) / 2;
    // The elbow travels along the slash as well, whichever way that runs.
    const goes = lerp(1, -1, k);
    const elbowX = 0.15 + goes * (0.115 * Math.cos(angle) - 0.05 * Math.sin(angle));
    const elbowY = -0.16 + goes * (0.115 * Math.sin(angle) + 0.05 * Math.cos(angle));
    this.object.position.set(
      lerp(0.21, elbowX, slash) + Math.sin(t * 5.2) * 0.008 * bob + Math.sin(t * 41) * shake + Math.sin(t * 173) * hum,
      lerp(-0.62, lerp(-0.2, elbowY, slash), up) + Math.abs(Math.cos(t * 5.2)) * 0.012 * bob + Math.sin(t * 1.4) * 0.003 + Math.sin(t * 37 + 1) * shake + Math.sin(t * 211 + 2) * hum,
      lerp(-0.13, lerp(-0.1, -0.24, k), slash),
    );
    this.swung.setFromAxisAngle(ABOUT, lerp(-0.95, 0.8, k)).multiply(ROLLED).premultiply(this.aslant.setFromAxisAngle(AHEAD, angle));
    this.object.quaternion.copy(HELD).slerp(this.swung, slash);
    this.sword.rotateX(-this.hummed);
    this.hummed = Math.sin(t * 193) * buzz * 0.035;
    this.sword.rotateX(this.hummed);
    this.shapes.Grip.setEffectiveWeight(1);
    this.shapes.Fist.setEffectiveWeight(0);
    this.shapes.Open.setEffectiveWeight(0);
    this.shapes.Rest.setEffectiveWeight(0);
    this.mixer.update(dt);
  }

  /** `walking`, 0 to 1, makes it bob; `trembling` shakes it in the wind. With `hold` the hand has the sword in it, otherwise it is free to punch. `buzz`, 0 to 1: the sword vibrates. */
  update(dt: number, pose: Pose, walking: number, trembling: number, hold?: Hold, buzz = 0): void {
    this.sword.visible = hold !== undefined;
    if (hold) {
      this.object.visible = hold.up > 0.01;
      this.clock += dt;
      this.wield(dt, hold, walking, trembling * 0.004, buzz);
      return;
    }
    this.shapes.Grip.setEffectiveWeight(0);
    this.object.visible = pose.up > 0.01;
    if (!this.object.visible) return;
    this.clock += dt;
    const t = this.clock;
    const { up, out, fist, open } = pose;
    const back = Math.max(0, -out);
    const forth = Math.max(0, out);
    const shake = trembling * 0.004;
    this.object.position.set(
      lerp(0.2, 0.13, forth) + back * 0.03 + Math.sin(t * 5.2) * 0.008 * walking * (1 - forth) + Math.sin(t * 41) * shake,
      lerp(-0.62, -0.25, up) - forth * 0.03 - back * 0.015 + Math.abs(Math.cos(t * 5.2)) * 0.012 * walking * (1 - forth) + Math.sin(t * 37 + 1) * shake,
      -0.12 - forth * 0.26 + back * 0.07,
    );
    // At rest the arm points in and up; stretched out it points where one looks. The fist turns over as it goes, and the open hand half back.
    this.object.rotation.set(lerp(0.42, 0.34, forth) + (1 - up) * -0.5, lerp(0.2, 0.2, forth), lerp(0.75, 0.05, forth) * (1 - open) - open * 0.35, 'YXZ');
    this.shapes.Fist.setEffectiveWeight(fist);
    this.shapes.Open.setEffectiveWeight(open);
    this.shapes.Rest.setEffectiveWeight(Math.max(0, 1 - fist - open));
    this.mixer.update(dt);
  }
}
