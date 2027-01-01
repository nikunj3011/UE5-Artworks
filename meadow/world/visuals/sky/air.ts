import { Mesh, NoColorSpace, SphereGeometry, BackSide } from 'three';
import { assets } from 'clay';
import { painting } from './paint';

/** The sky round everything: the meadow's blue, its thin brushed wisps and its painted clouds along the horizon. */
export function makeSky(): Mesh {
  const clouds = assets.texture('assets/textures/field/clouds.png');
  clouds.colorSpace = NoColorSpace;
  const sky = new Mesh(new SphereGeometry(4000, 48, 32), painting({
    uniforms: { uClouds: { value: clouds } }, side: BackSide, depthWrite: false, depthTest: false,
    vertexHead: 'varying vec3 vRay;',
    vertex: `vRay = position; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 0.5, 1.0);`,
    head: 'varying vec3 vRay;\nuniform sampler2D uClouds;',
    fragment: `
  vec3 d = normalize(vRay); float up = max(d.y, 0.0), toward = max(0.0, dot(d, uSun)), el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, -d.z);
  vec3 c = airAt(d);
  c = mix(c, vec3(3.2, 2.9, 2.3), smoothstep(0.99900, 0.99950, toward));
  if (d.y > 0.16) {
    vec2 q = d.xz / (d.y + 0.12); q = mat2(0.82, 0.57, -0.57, 0.82) * q + vec2(uTime * 0.0016, 0.0); q.x += (noise2(q * 0.9) - 0.5) * 0.42;
    float strand = noise2(q * vec2(8.0, 0.9) + 4.0) * 0.55 + noise2(q * vec2(26.0, 1.7) + 9.0) * 0.45;
    c = mix(c, vec3(1.0, 1.02, 1.04), smoothstep(0.34, 0.90, strand) * smoothstep(0.50, 0.84, noise2(q * vec2(1.7, 1.0) + 7.7)) * smoothstep(0.16, 0.55, d.y) * 0.55);
  }
  float a = az + 0.10 * sin(uTime * 0.012); a += a > 3.14159265 ? -6.2831853 : a < -3.14159265 ? 6.2831853 : 0.0;
  float back = step(1.5708, abs(a));
  vec4 t = textureLod(uClouds, vec2((a - back * sign(a) * 3.14159265) / 3.17649924 + 0.5, (el * 57.29578 + 1.0) / 48.0), 0.0);
  vec2 cloud = mix(t.rg, t.ba, back);
  float cover = smoothstep(0.15, 0.85, cloud.y) * smoothstep(0.0, 0.05, el);
  vec3 body = mix(vec3(0.36, 0.52, 0.79), vec3(0.64, 0.81, 0.95), smoothstep(0.0, 0.5, cloud.x));
  body = mix(body, vec3(1.08, 1.10, 1.10), smoothstep(0.50, 0.78, cloud.x)); body = mix(body, vec3(1.38, 1.33, 1.22), smoothstep(0.74, 1.0, cloud.x));
  c = mix(c, mix(body, MIST, exp(-up * 11.0) * 0.95), cover);
  c += (hash1(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(c, 1.0);`,
  }));
  sky.name = 'Sky'; sky.frustumCulled = false; sky.renderOrder = -10;
  return sky;
}
