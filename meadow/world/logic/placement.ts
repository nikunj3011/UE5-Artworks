import type { Place, Rule } from './types';

/** What placement has to know about a scene. */
export interface Ground {
  /** Metres into the bare ground; negative on grass. */
  bare(x: number, z: number): number;
  height(x: number, z: number): number;
  pathX(z: number): number;
  /** Round things that already stand there. */
  taken: { x: number; z: number; r: number }[];
  /** Where the visitor first stands, looking toward -z. */
  eye: { x: number; z: number };
}

/** Finds spots for something `radius` metres wide. It may find fewer than asked for when there is no room. */
export function findPlaces(rule: Rule, radius: number, ground: Ground, chance: () => number): Place[] {
  const turn = () => rule.turn ?? chance() * 360;
  const stand = (x: number, z: number): Place => {
    ground.taken.push({ x, z, r: radius });
    return { x, y: ground.height(x, z), z, turn: turn() };
  };
  if (rule.at) return [stand(rule.at[0], rule.at[1])];

  const onGrass = rule.where === 'grass';
  const near = onGrass ? (rule.near ?? 9) : 0;
  const far = onGrass ? (rule.far ?? 21) : 11;
  const places: Place[] = [];
  for (let tries = 0; places.length < (rule.count ?? 1) && tries < 600; tries++) {
    const angle = chance() * Math.PI * 2;
    const distance = Math.sqrt(near * near + (far * far - near * near) * chance());
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const ahead = ground.eye.z - z;
    const aside = Math.abs(x - ground.eye.x);
    const bare = ground.bare(x, z);

    if (onGrass ? bare > -radius : bare < Math.min(radius, 1.2)) continue;
    // Keep the path walkable, the first view open and the visitor's own place free.
    if (Math.abs(x - ground.pathX(z)) < radius + 0.9) continue;
    if (Math.hypot(x - ground.eye.x, ahead) < radius + 6) continue;
    if (onGrass && ahead > 0 && aside < radius + 0.8 + ahead * 0.08) continue;
    if (ground.taken.some((other) => Math.hypot(other.x - x, other.z - z) < other.r + radius + 0.3)) continue;
    places.push(stand(x, z));
  }
  return places;
}
