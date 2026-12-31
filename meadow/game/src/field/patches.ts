import { Color } from "three";
import feathers from "../../../world/data/feathers.json";

/**
 * Groups of grass in other colours, for the feather level. Everywhere else these texts are empty, and the shaders of the meadow stay as they are.
 * The ground and the grass on it both ask `patchAt`, so that they agree.
 */
const { share, size, colors } = feathers.grass;
const on = new URLSearchParams(location.search).get("level") === "feathers" && colors.length > 0 && share > 0;
const n = (v: number): string => v.toFixed(4);
const color = (web: string): string => { const c = new Color(web); return `vec3(${n(c.r)}, ${n(c.g)}, ${n(c.b)})`; };

/** Needs NOISE. rgb is the colour of the group that a spot belongs to, a how much of it there is: 0 is plain meadow. */
export const PATCHES = !on ? "" : `
vec4 patchAt(vec2 p) {
    // Groups of all shapes: each spot belongs to the nearest of some scattered middles, and the borders wander.
    vec2 q = (p + (vec2(noise2(p * 0.31 + 7.0), noise2(p * 0.31 + 57.0)) - 0.5) * ${n(size * 0.7)} + (noise2(p * 1.9 + 3.0) - 0.5) * 0.9) / ${n(size)}, home = vec2(0.0), base = floor(q);
    float first = 9.0, second = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 cell = base + vec2(float(x), float(y)); float d = distance(q, cell + 0.15 + 0.7 * hash2(cell + 13.0));
        if (d < first) { second = first; first = d; home = cell; } else if (d < second) second = d;
    }
    if (hash1(home + 71.0) > ${n(share)}) return vec4(0.0);
    int which = int(hash1(home + 29.0) * ${n(colors.length)});
    vec3 c = ${color(colors[0])};
${colors.slice(1).map((web, i) => `    if (which == ${i + 1}) c = ${color(web)};`).join("\n")}
    // Groups thin out at their border, and on the far hills.
    return vec4(c, smoothstep(0.02, 0.16, second - first) * (1.0 - smoothstep(70.0, 130.0, length(p))));
}`;
/** Inside `greenAt`: the turf, and the feet of the grass. */
export const PATCH_GREEN = !on ? "" : `
    vec4 group = patchAt(p); c = mix(c, group.rgb * (0.62 + 0.55 * tone), group.a * 0.86);`;
/** The tips of the grass: lighter, and paler still where a gust bends them. */
export const PATCH_TIP = !on ? "" : `
    vec4 group = patchAt(at);
    vTip = mix(vTip, mix(group.rgb * (1.05 + 0.35 * seed), vec3(1.0), 0.14 + 0.24 * gust), group.a * step(seed * 0.7, group.a) * 0.94);`;
