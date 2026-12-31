import { AnimationMixer, Box3, Group, Mesh, MeshStandardMaterial, Vector3, type AnimationClip, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Model, Place } from '../logic/types';
import { painted } from './painted';

/** More triangles than this in one model slow the page down. */
const HEAVY = 100_000;

export interface Loaded {
  model: Model;
  object: Object3D;
  clips: AnimationClip[];
  /** Half its width once it stands at its height. */
  radius: number;
}

function asPainted(material: Material, soft: boolean): Material {
  if (!(material instanceof MeshStandardMaterial)) return material;
  const { color, map, vertexColors, flatShading, side, alphaTest, transparent, opacity } = material;
  const paint = painted({ color, map, vertexColors, flatShading, side, alphaTest, transparent, opacity, soft, leaves: alphaTest > 0 });
  paint.emissive.copy(material.emissive).multiplyScalar(material.emissiveIntensity);
  paint.emissiveMap = material.emissiveMap;
  return paint;
}

/** Reads a file, brings it to its height and stands it on the ground with its middle over the spot. */
export async function loadModel(model: Model, soft = false): Promise<Loaded> {
  const { scene: object, animations: clips } = await new GLTFLoader().loadAsync(`models/${model.file}`);
  let triangles = 0;
  object.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    triangles += (part.geometry.index ?? part.geometry.getAttribute('position')).count / 3;
    part.castShadow = part.receiveShadow = true;
    if (model.look === 'own') return;
    part.material = Array.isArray(part.material) ? part.material.map((one) => asPainted(one, soft)) : asPainted(part.material, soft);
  });
  if (triangles > HEAVY) console.warn(`${model.file} has ${Math.round(triangles).toLocaleString('en')} triangles. Reduce it to keep the page fast.`);

  object.rotation.y += ((model.facing ?? 0) * Math.PI) / 180;
  object.updateMatrixWorld(true);
  const box = new Box3().setFromObject(object, true);
  const size = box.getSize(new Vector3());
  if (!(size.y > 0)) throw new Error('it has no height');
  const scale = model.height / size.y;
  const middle = box.getCenter(new Vector3());
  object.position.sub(new Vector3(middle.x, box.min.y, middle.z)).multiplyScalar(scale);
  object.scale.multiplyScalar(scale);
  const holder = new Group().add(object);
  return { model, object: holder, clips, radius: (Math.max(size.x, size.z) / 2) * scale };
}

/** One copy of a model, standing somewhere. */
export class ModelView {
  readonly object = new Group();
  private readonly mixer: AnimationMixer | undefined;

  constructor({ model, object, clips }: Loaded, place: Place) {
    const copy = clone(object);
    this.object.add(copy);
    this.object.position.set(place.x, place.y + (model.lift ?? 0), place.z);
    this.object.rotation.y = (place.turn * Math.PI) / 180;
    this.object.name = model.file;
    const clip = clips.find(({ name }) => name === model.play) ?? clips[0];
    if (clip) {
      this.mixer = new AnimationMixer(copy);
      this.mixer.clipAction(clip).play();
    }
  }

  update(dt: number, grown: number): void {
    this.object.scale.setScalar(Math.max(0.0001, grown));
    this.mixer?.update(dt);
  }
}
