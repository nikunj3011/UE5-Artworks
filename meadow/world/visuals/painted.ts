import { FrontSide, MeshLambertMaterial, type Color, type Side, type Texture } from 'three';
import { AIR, LAMPS, air, weather } from '../../game/src/field/air';

interface Look {
  color?: Color | string;
  map?: Texture | null;
  vertexColors?: boolean;
  flatShading?: boolean;
  side?: Side;
  alphaTest?: number;
  transparent?: boolean;
  opacity?: number;
  /** For faces and fur: more light from all sides, so that nobody is a dark shape against the sun. */
  soft?: boolean;
  /** For leaves on flat cards: both sides are lit as the crown is round, so that no card is dark because one sees its back. */
  leaves?: boolean;
}

/**
 * A surface shaded as the meadow paints its rocks: warm where the sun falls, the same colour cooled toward teal in the shade,
 * and faded by the haze. It is built on one of three.js's own materials, so textures, skeletons and shadows keep working.
 */
export function painted({ color = '#ffffff', map = null, side = FrontSide, soft = false, leaves = false, ...look }: Look): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color, map, side, fog: false, ...look });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSun: air.uSun, uSunTint: air.uSunTint, uShade: air.uShade, uHaze: air.uHaze, ...weather });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <fog_vertex>', 'vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    if (leaves) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\nvarying vec3 vPlace;\n${AIR}\n${LAMPS}`)
      .replace(
        '#include <opaque_fragment>',
        `vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 paint = diffuseColor.rgb;
        float toSun = dot(up, uSun), sky = up.y * 0.5 + 0.5;
        float light = getShadowMask() * smoothstep(0.02, 0.30, toSun);
        vec3 shade = sunlit(paint, 0.0) * vec3(1.42, 1.26, 1.06) * mix(0.92, 1.62, sky * sky);
        outgoingLight = mix(shade, sunlit(paint, 1.0) * mix(0.72, 1.08, smoothstep(0.08, 0.92, toSun)), light);
${soft ? 'outgoingLight = outgoingLight * 1.12 + paint * (uDay * 0.15 + uSunTint * 0.07);' : ''}
        outgoingLight = snowed(outgoingLight, clamp(up.y * 1.1, 0.0, 1.0), ${soft ? '1.3' : '0.4'}, light) * (1.0 - ${soft ? '0.1' : '0.22'} * uGloom.z);
        outgoingLight += paint * lamplight(-vViewPosition, normal) * 1.4 + totalEmissiveRadiance;
        outgoingLight = inHaze(outgoingLight, vPlace);
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `painted${soft ? ' soft' : ''}${leaves ? ' leaves' : ''}`;
  return material;
}
