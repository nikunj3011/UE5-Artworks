import { Color, Vector3, Vector4 } from "three";

/** A colour as painters write it, `#RRGGBB`, for a shader: there it is linear light. */
export function hex(web: string): string { const c = new Color(web); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; }
/**
 * Light and air for everything in the field, in the manner of a painted anime landscape: sunlit colour is the paint itself,
 * shade is the same paint cooled toward teal, and distance fades into pale blue haze.
 *
 * Colours are linear light.
 */
export const SUN = new Vector3(-0.60, 0.70, 0.38).normalize();
export const HAZE = new Color().setRGB(0.34, 0.60, 0.72);
/** The bright mist on the horizon, where land and sky meet. */
export const MIST = new Color().setRGB(0.62, 0.85, 0.95);

export const air = {
    /** Toward the sun, in world space. */
    uSun: { value: SUN },
    uSunTint: { value: new Color().setRGB(1.06, 1.0, 0.90) },
    /** What is left of a colour in full shade. */
    uShade: { value: new Color().setRGB(0.15, 0.27, 0.38) },
    uHaze: { value: HAZE },
    uMist: { value: MIST },
};

/** The weather and the hour, set by the world folder. As it stands here it changes nothing. */
export const weather = {
    /** How far clouds hide the sun, how much snow lies, how wet it is, and how bright a flash of lightning is. */
    uGloom: { value: new Vector4(0, 0, 0, 0) },
    /** The colour of the air under clouds and in fog, and how thick the fog is, per metre. */
    uFog: { value: new Vector4(0.5, 0.6, 0.65, 0) },
    /** How hard the wind blows; 1 is the author's breeze. */
    uBlow: { value: 1 },
    /** The hour: how strong the disc of the sun is, how light it is, how many stars there are, and whether the disc is the moon. */
    uHour: { value: new Vector4(1, 1, 0, 0) },
    /** What the hour leaves of the light from everywhere, and of the light straight from the sun or moon. */
    uDay: { value: new Vector3(1, 1, 1) },
    uBeam: { value: new Vector3(1, 1, 1) },
    /** The mist where land and sky meet. */
    uEdge: { value: new Vector3(MIST.r, MIST.g, MIST.b) },
};
/** Fog lies a little thicker in the low places. */
export const FOG = `
uniform vec4 uGloom;
uniform vec4 uFog;
uniform vec4 uHour;
uniform vec3 uDay;
uniform vec3 uBeam;
uniform vec3 uEdge;
float fogAt(vec3 world) { return 1.0 - exp(-pow(uFog.a * distance(world, cameraPosition), 1.25) * mix(0.55, 1.0, exp(-max(0.0, world.y) / 22.0))); }
vec3 inFog(vec3 c, vec3 world) { return uFog.a > 0.0 ? mix(c, uFog.rgb * (1.0 + 0.5 * uGloom.w), fogAt(world)) : c; }
`;

/** `sunlit` paints a surface, `snowed` lays snow on it and `inHaze` fades it with distance. Uses the uniforms of `air` and `weather`. */
export const AIR = `
uniform vec3 uSun;
uniform vec3 uSunTint;
uniform vec3 uShade;
uniform vec3 uHaze;
${FOG}
/** light: 0 full shade, 1 full sun. */
vec3 sunlit(vec3 paint, float light) { return paint * mix(uShade, uSunTint, light); }
/** Snow on a lit surface that looks \`up\` so much, 0 to 1. \`rough\`, about 0 to 1, decides what is covered first. */
vec3 snowed(vec3 c, float up, float rough, float light) {
    if (uGloom.y <= 0.0) return c;
    float k = smoothstep(0.0, 0.16, uGloom.y * 1.25 - rough * 0.75 - (1.0 - up) * 0.9);
    return mix(c, sunlit(mix(vec3(0.92, 0.97, 1.05), vec3(0.62, 0.75, 0.94), smoothstep(0.35, 0.75, rough) * 0.75 + (1.0 - up) * 0.5), 0.30 + 0.70 * light), k * 0.95);
}
/** Haze lies low, so far hills stand clear at the top and melt at the foot. */
vec3 inHaze(vec3 c, vec3 world) {
    vec3 ray = world - cameraPosition; float d = length(ray);
    float thick = 1.0 - exp(-pow(d / 150.0, 1.35) * mix(0.55, 1.25, exp(-max(0.0, world.y) / 26.0)));
    float glow = pow(max(0.0, dot(ray / max(d, 0.001), uSun)), 6.0) * (1.0 - uGloom.x);
    c = mix(c, uHaze + vec3(0.30, 0.22, 0.10) * uBeam * glow, clamp(thick, 0.0, 1.0));
    // The last of the land melts into the mist on the horizon.
    c = mix(c, mix(uEdge, uFog.rgb, uGloom.x) + vec3(0.30, 0.22, 0.10) * uBeam * glow, smoothstep(165.0, 228.0, length(world.xz)) * 0.9);
    return inFog(c, world);
}
`;

/** Needs `lights: true`, <common> and <lights_pars_begin>. The lamps of the graybox and of the wave on a surface; both arguments are in view space. */
export const LAMPS = `
vec3 lamplight(vec3 at, vec3 n) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
        vec3 l = pointLights[i].position - at; float d = max(0.25, length(l)), far = max(0.01, pointLights[i].distance);
        float cut = clamp(1.0 - pow(d / far, 4.0), 0.0, 1.0);
        sum += pointLights[i].color * pow(d, -pointLights[i].decay) * cut * cut * (0.4 + 0.6 * max(0.0, dot(n, l / d)));
    }
    // By day a lamp only tints the ground; a strong one must not bleach it to neon.
    sum *= 0.13;
    return sum / (1.0 + 0.9 * max(sum.r, max(sum.g, sum.b)));
}
`;
