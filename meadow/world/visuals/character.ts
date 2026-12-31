import { AnimationMixer, CylinderGeometry, Group, Mesh, Vector3, type AnimationAction, type PerspectiveCamera } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Loaded } from './model';
import { painted } from './painted';

/** Seconds to pass from one movement into the next. */
const FADE = 0.35;

/** Draws one animal or person, with the movement that logic/roaming.ts asks for. */
export class CharacterView {
  readonly object = new Group();
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private playing: AnimationAction | undefined;
  private readonly height: number;

  constructor({ model, object, clips }: Loaded) {
    const copy = clone(object);
    copy.traverse((part) => { part.frustumCulled = false; });
    this.object.add(copy);
    this.object.name = model.file;
    this.height = model.height;
    this.mixer = new AnimationMixer(copy);
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
  }

  has(clip: string): boolean {
    return this.actions.has(clip);
  }

  update(dt: number, grown: number, at: { x: number; y: number; z: number; turn: number }, clip: string, pace: number): void {
    const next = this.actions.get(clip);
    if (next && next !== this.playing) {
      next.reset().play();
      if (this.playing) next.crossFadeFrom(this.playing, FADE, false);
      // Two of a kind never move in step.
      else next.time = Math.random() * next.getClip().duration;
      this.playing = next;
    }
    if (this.playing) this.playing.timeScale = pace;
    this.object.position.set(at.x, at.y, at.z);
    this.object.rotation.y = at.turn;
    this.object.scale.setScalar(Math.max(0.0001, grown));
    this.mixer.update(dt);
  }

  /** A little above its head. */
  above(out: Vector3): Vector3 {
    return out.copy(this.object.position).setY(this.object.position.y + this.height + 0.22);
  }
}

/** A log to sit on. */
export function log(): Group {
  const seat = new Group();
  const trunk = new Mesh(new CylinderGeometry(0.17, 0.185, 0.95, 12), painted({ color: '#7A6250' }));
  const ends = new Mesh(new CylinderGeometry(0.15, 0.165, 0.956, 12), painted({ color: '#D8BC92' }));
  for (const part of [trunk, ends]) {
    part.rotation.z = Math.PI / 2;
    part.position.y = 0.15;
    part.castShadow = part.receiveShadow = true;
    seat.add(part);
  }
  seat.name = 'Log';
  return seat;
}

/** Nobody is heard from farther off than this, in metres. */
const HEARD = 9;

/** Words over somebody's head. They stay the size of the page's own text, however far off the speaker is. */
export class SpeechView {
  private readonly bubble: HTMLParagraphElement;
  private left = 0;
  private readonly spot = new Vector3();

  constructor() {
    this.bubble = document.createElement('p');
    this.bubble.className = 'speech';
    this.bubble.setAttribute('role', 'status');
    document.body.appendChild(this.bubble);
  }

  say(who: string, words: string): void {
    const name = document.createElement('b');
    name.textContent = who;
    this.bubble.replaceChildren(name, words);
    this.left = 3 + words.length * 0.05;
  }

  update(dt: number, camera: PerspectiveCamera, above: (out: Vector3) => Vector3): void {
    this.left -= dt;
    above(this.spot).project(camera);
    const { x, y } = this.spot;
    // Behind the lens a point comes out mirrored.
    const ahead = above(this.spot).applyMatrix4(camera.matrixWorldInverse).z < 0;
    const shown = this.left > 0 && ahead && Math.abs(x) < 0.95 && Math.abs(y) < 1.1 && camera.position.distanceTo(above(this.spot)) < HEARD;
    this.bubble.classList.toggle('shown', shown);
    if (!shown) return;
    // Kept whole at the sides of the page.
    const half = this.bubble.offsetWidth / 2 + 8;
    this.bubble.style.left = `${Math.max(half, Math.min(innerWidth - half, ((x + 1) / 2) * innerWidth))}px`;
    this.bubble.style.top = `${Math.max(76, ((1 - y) / 2) * innerHeight)}px`;
  }
}
