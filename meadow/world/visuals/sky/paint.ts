import { Color, FrontSide, NoColorSpace, RepeatWrapping, ShaderMaterial, Vector3, type IUniform, type ShaderMaterialParameters, type Texture } from 'three';
import { assets } from 'clay';
import { SUN, air, hex } from '../../../game/src/field/air';
import { NOISE } from '../../../game/src/field/wave';
import { HEAD } from '../../logic/sky/cat';

export { NOISE, SUN, hex };

/** What every shader of this level is given: the meadow's sun and shade, the hour of the clock, and where the visitor is. */
export const shared = {
  uTime: { value: 0 }, uSun: air.uSun, uSunTint: air.uSunTint, uShade: air.uShade,
  /** How far the cat's breath stretches it upward; 1 is its own height. */
  uBreath: { value: 1 },
  uHero: { value: new Vector3() },
  /** The brush strokes that the meadow's rocks are painted with. */
  uStrokes: { value: null as Texture | null },
};
export function loadStrokes(): void {
  const strokes = assets.texture('assets/textures/field/rock.png');
  strokes.wrapS = strokes.wrapT = RepeatWrapping;
  strokes.colorSpace = NoColorSpace;
  shared.uStrokes.value = strokes;
}
export const HEAD_AT = HEAD;

/** Colours of the air over this sea. The blue overhead is the meadow's. */
export const SKY = `
const vec3 ZENITH = vec3(0.020, 0.225, 0.640);
const vec3 MIDDLE = vec3(0.090, 0.470, 0.870);
const vec3 MIST = vec3(0.62, 0.88, 0.95);
/** The plain sky, without its painted clouds; below the horizon the colour of the far sea. */
vec3 airAt(vec3 d) {
  float up = max(d.y, 0.0), toward = max(0.0, dot(d, uSun));
  vec3 c = mix(ZENITH, MIDDLE, exp(-up * 2.8)); c = mix(c, MIST, exp(-up * 5.2) * 0.95);
  c = mix(c, vec3(1.02, 0.99, 0.88), pow(toward, 7.0) * 0.52 + pow(toward, 60.0) * 0.45);
  return d.y < 0.0 ? mix(MIST, ${hex('#2FB4CC')}, smoothstep(0.0, 0.35, -d.y)) : c;
}
`;
/** `lit` paints a surface as the meadow does: warm paint in the sun, the same paint cooled toward teal in the shade, with a short brushed border. */
const LIGHT = `
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uSunTint;
uniform vec3 uShade;
uniform vec3 uHero;
uniform sampler2D uStrokes;
${NOISE}
${SKY}
vec3 sunlit(vec3 paint, float light) { return paint * mix(uShade, uSunTint, light); }
/** Strokes laid on from the side a spot looks to: broad ones in x, fine ones in y, from -0.5 to 0.5. */
vec2 strokes(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(6.0)); w /= w.x + w.y + w.z;
  return (texture2D(uStrokes, p.zy).rb * w.x + texture2D(uStrokes, p.xz).rb * w.y + texture2D(uStrokes, p.xy + 0.37).rb * w.z) - 0.5;
}
/** \`open\`: how much light a spot gets, 0 in the shadow of something else. */
vec3 lit(vec3 paint, vec3 n, float brush, float open) {
  float d = dot(n, uSun) + brush * 0.12, light = smoothstep(0.03, 0.26, d) * open, up = n.y * 0.5 + 0.5;
  vec3 shade = sunlit(paint, 0.0) * vec3(1.55, 1.42, 1.30) * mix(1.0, 1.7, up * up);
  // The bright sea throws its colour up from below.
  shade += paint * vec3(0.03, 0.13, 0.15) * (1.0 - up);
  return mix(shade, sunlit(paint, 1.0) * mix(0.74, 1.10, smoothstep(0.08, 0.92, d)), light);
}
/** Distance fades into pale blue. */
vec3 misty(vec3 c, vec3 world) {
  vec3 ray = world - cameraPosition; float d = length(ray); vec3 way = ray / max(d, 0.001);
  float thick = 1.0 - exp(-pow(d / 2300.0, 1.35));
  return mix(c, mix(MIST, airAt(vec3(way.x, abs(way.y) * 0.4, way.z)), 0.35), thick);
}
`;
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Painting extends Omit<ShaderMaterialParameters, 'uniforms' | 'vertexShader' | 'fragmentShader'> {
  uniforms?: Record<string, IUniform>;
  /** Attributes, varyings and functions of each half, then what main() does. The second has to set gl_FragColor. */
  vertexHead?: string; vertex: string; head?: string; fragment: string;
}
/** A material of this level. */
export function painting({ uniforms = {}, vertexHead = '', vertex, head = '', fragment, side = FrontSide, ...rest }: Painting): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared, ...uniforms }, side, ...rest,
    vertexShader: `uniform float uTime;\nuniform float uBreath;\nuniform vec3 uHero;\nuniform vec3 uSun;\n${NOISE}\n${vertexHead}\nvoid main() {\n${vertex}\n}`,
    fragmentShader: `${LIGHT}\n${head}\nvoid main() {\n${fragment}\n${END}`,
  });
}
/** A colour as three numbers of linear light. */
export const rgb = (web: string): [number, number, number] => { const { r, g, b } = new Color(web); return [r, g, b]; };
