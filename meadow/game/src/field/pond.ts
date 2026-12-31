import effects from "../../../world/data/effects.json";
import { ROCKS, TREES, trunkRadius } from "./plan";
import { original, sequence, worn } from "./scenery";

/**
 * Where the pond of a scene lies. It is found last, in the room that path, trees and rocks leave, so it moves none of them. Scene 0 has none.
 * The ground, the grass and the bushes all ask this file.
 */
export type Pond = { x: number; z: number; r: number; p: number; q: number };
/** How far below the meadow its water stands, in metres. */
export const LEVEL = -0.17;
const DEEP = effects.pond.depth, SHORE = 1.25;

function find(): Pond | null {
    if (original || !effects.pond.on) { return null; }
    const c = sequence(31), [small, large] = effects.pond.radius;
    let best: Pond | null = null, most = -1e9;
    for (let i = 0; i < 5000; i++) {
        const x = -20 + 40 * c(), z = -17 + 27 * c(), eye = Math.hypot(x - 0.4, z - 19);
        // Its shore is wavy and has a bank, so it needs more room than its radius.
        let room = Math.min(-worn(x, z) - 0.3, 23.5 - Math.hypot(x, z), eye - 5);
        for (const t of TREES) { room = Math.min(room, Math.hypot(t.x - x, t.z - z) - trunkRadius(t) - 0.7); }
        for (const k of ROCKS) { room = Math.min(room, Math.hypot(k.x - x, k.z - z) - k.r - 0.4); }
        const r = Math.min(large, room / 1.28);
        if (r < small) { continue; }
        // Large, and in sight of the first view.
        const score = r * 1.6 - Math.abs(eye - 15) * 0.22 - Math.max(0, Math.abs(Math.atan2(x - 0.4, 19 - z)) - 0.5) * 7;
        if (score > most) { most = score; best = { x, z, r, p: 0, q: 0 }; }
    }
    return best && { ...best, p: c() * 6.28, q: c() * 6.28 };
}
export const POND = find();

/** How far out a spot lies: 0 in the middle, 1 at the water's edge. */
export function pondAt(x: number, z: number): number {
    if (POND === null) { return 99; }
    const dx = x - POND.x, dz = z - POND.z, a = Math.atan2(dz, dx);
    return Math.hypot(dx, dz) / (POND.r * (1 + 0.12 * Math.sin(2 * a + POND.p) + 0.06 * Math.sin(3 * a + POND.q)));
}
/** Metres into the pond and its sandy rim; negative outside. */
export function pondSoil(x: number, z: number): number { return POND === null ? -99 : (1.07 - pondAt(x, z)) * POND.r; }
/** How far the ground dips, for the meadow's own height to be lowered by. */
export function dip(x: number, z: number): number {
    if (POND === null || Math.abs(x - POND.x) > POND.r * 1.6 || Math.abs(z - POND.z) > POND.r * 1.6) { return 0; }
    const t = Math.min(1, Math.max(0, (SHORE - pondAt(x, z)) / (SHORE - 0.35)));
    return DEEP * t * t * (3 - 2 * t);
}
const n = (v: number): string => v.toFixed(5);
/** The same for shaders. */
export const POND_AT = POND === null ? "" : `
float pondAt(vec2 p) {
    vec2 d = p - vec2(${n(POND.x)}, ${n(POND.z)}); float a = atan(d.y, d.x + 0.00001);
    return length(d) / (${n(POND.r)} * (1.0 + 0.12 * sin(2.0 * a + ${n(POND.p)}) + 0.06 * sin(3.0 * a + ${n(POND.q)})));
}
float dip(vec2 p) {
    if (abs(p.x - ${n(POND.x)}) > ${n(POND.r * 1.6)} || abs(p.y - ${n(POND.z)}) > ${n(POND.r * 1.6)}) return 0.0;
    float t = clamp((${n(SHORE)} - pondAt(p)) / ${n(SHORE - 0.35)}, 0.0, 1.0);
    return ${n(DEEP)} * t * t * (3.0 - 2.0 * t);
}`;
