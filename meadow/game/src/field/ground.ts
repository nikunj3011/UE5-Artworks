import { DataTexture, LinearFilter, Texture } from "three";
import { assets } from "clay";
import theirs from "./edges.json";
import { pondAt, pondSoil } from "./pond";
import { clearing, lane, original, sequence, sidePath, trail } from "./scenery";

/**
 * The cover map of the field and what stands along the border of the turf. Scene 0 has the author's own, painted by tools/make_field.py and
 * tools/make_edges.py of Anime Meadow. For every other scene the same rules are followed here, when the page opens.
 */
const part = (v: number): number => v - Math.floor(v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function step(a: number, b: number, v: number): number { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }

/* ---------- the map: red bare soil (0.5 is the edge), green the tone of the turf, blue the height of the grass ---------- */
const SIZE = 512, SPAN = 128;
function speck(x: number, y: number): number {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) & 0xffff) / 65535;
}
function blur(x: number, y: number): number {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v);
    return mix(mix(speck(i, j), speck(i + 1, j), f), mix(speck(i, j + 1), speck(i + 1, j + 1), f), g);
}
/** Every scene has its own part of the endless noise. */
const shift = original ? 0 : Math.floor(sequence(20)() * 4000);
/** Loose patches of soil, near the middle only: seen edge-on across a hill they flatten into pale ovals. */
export function patches(x: number, z: number): number { return (blur(x * 0.115 + 31 + shift, z * 0.115 + 17) - 0.735) * 15 - 9 * step(24, 34, Math.hypot(x, z)); }

const map = original ? null : new Uint8Array(SIZE * SIZE * 4);
if (map !== null) {
    for (let j = 0; j < SIZE; j++) {
        const z = (j + 0.5) / SIZE * SPAN - SPAN / 2;
        for (let i = 0; i < SIZE; i++) {
            const x = (i + 0.5) / SIZE * SPAN - SPAN / 2, k = (j * SIZE + i) * 4;
            const wander = (blur(x * 0.30 + 9 + shift, z * 0.30) - 0.5) * 2.4 + (blur(x * 0.85 + shift, z * 0.85 + 5) - 0.5);
            const open = Math.max(clearing(x, z), lane(x, z)), narrow = Math.max(trail(x, z), sidePath(x, z), patches(x, z));
            const water = pondSoil(x, z) + wander * 0.12;
            const soil = Math.min(1, Math.max(0, 0.5 + Math.max(Math.max(open, narrow) + wander * (open > narrow ? 0.55 : 1), water * 2) / 3));
            const tone = 0.62 * blur(x * 0.075 + 3 + shift, z * 0.075 + 40) + 0.38 * blur(x * 0.26 + shift, z * 0.26 + 8);
            // Grass is short where feet have worn it.
            const tall = (0.38 + 0.62 * step(0.30, 0.74, blur(x * 0.14 + 70 + shift, z * 0.14))) * (0.42 + 0.58 * step(0.34, 0.02, soil));
            map[k] = Math.round(soil * 255); map[k + 1] = Math.round(tone * 255); map[k + 2] = Math.round(tall * 255); map[k + 3] = 255;
        }
    }
}
export function coverMap(): Texture {
    if (map === null) { return assets.texture("assets/textures/field/cover.png"); }
    const texture = new DataTexture(map, SIZE, SIZE);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

/* ---------- the border: goes through the same noises as the shader of the ground, so that tufts stand on the tongues painted there ---------- */
type Edges = { turf: number[]; sand: number[]; stones: number[] };
function hash1(x: number, y: number): number {
    const a = part(x * 0.1031), b = part(y * 0.1031), d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33);
    return part((a + d + b + d) * (a + d));
}
function noise2(x: number, y: number): number {
    const i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, u = p * p * (3 - 2 * p), v = q * q * (3 - 2 * q);
    return mix(mix(hash1(i, j), hash1(i + 1, j), u), mix(hash1(i, j + 1), hash1(i + 1, j + 1), u), v);
}
function findEdges(red: Uint8Array): Edges {
    const out: Edges = { turf: [], sand: [], stones: [] }, chance = sequence(21), STEP = 0.125;
    const at = (i: number, j: number): number => red[(Math.min(SIZE - 1, Math.max(0, j)) * SIZE + Math.min(SIZE - 1, Math.max(0, i))) * 4] / 255;
    for (let r = 0; r < 66 / STEP; r++) {
        for (let k = 0; k < 56 / STEP; k++) {
            const x = -28 + (k + chance()) * STEP, z = -36 + (r + chance()) * STEP, one = chance(), two = chance(), away = Math.hypot(x, z - 6);
            // Fewer and fewer where nobody comes close.
            if (away > 14 && one > 14 / away) { continue; }
            const u = (x / SPAN + 0.5) * SIZE - 0.5, v = (z / SPAN + 0.5) * SIZE - 0.5, i = Math.floor(u), j = Math.floor(v);
            const c = mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
            if (c < 0.14 || Math.hypot(x - 0.2, z - 8.2) < 1.5 || pondAt(x, z) < 1.02) { continue; }
            const ax = 0.94 * x - 0.34 * z, ay = 0.34 * x + 0.94 * z, bx = 0.42 * x + 0.91 * z, by = -0.91 * x + 0.42 * z, lay = step(0.40, 0.60, noise2(x * 0.42 + 21, z * 0.42 + 21));
            const dab = mix(noise2(ax * 0.9, ay * 2.3), noise2(bx * 0.9 + 7, by * 2.1 + 7), lay), fleck = mix(noise2(ax * 3 + 11, ay * 7 + 11), noise2(bx * 2.8 + 3, by * 6.4 + 3), lay);
            const wide = noise2(x * 0.55 + 4, z * 0.55 + 4), fine = noise2(x * 9 + ax * 3, z * 9), edge = c + (wide - 0.5) * 0.20 + (dab - 0.5) * 0.26 + (fleck - 0.5) * 0.20;
            const border = edge + (fine - 0.5) * 0.10 - 0.24 * step(0.66, 0.80, noise2(x * 1.9 + 61, z * 1.9 + 17) + (fleck - 0.5) * 0.22) * (1 - step(0.62, 0.86, edge));
            const spot = [Math.round(x * 100), Math.round(z * 100)];
            if (border < 0.525 && (border > 0.34 || c > 0.38)) {
                if (two < 0.55 + 0.35 * step(0.36, 0.46, border)) { out.turf.push(...spot); }
            } else if (border > 0.55 && edge < 0.90) {
                if (two < 0.045 * (1 - step(0.56, 0.86, edge))) { out.sand.push(...spot); }
                else if (two > 1 - 0.013 * (0.15 + step(0.42, 0.72, noise2(x * 0.38 + 50, z * 0.38 + 50))) * (1.25 - step(0.60, 0.95, edge))) { out.stones.push(...spot); }
            }
        }
    }
    return out;
}
/** turf: tufts on the last of the turf; sand: a few out on the sand; stones: loose ones, in drifts. Each a flat list of x, z in centimetres. */
export const edges: Edges = map === null ? theirs : findEdges(map);
