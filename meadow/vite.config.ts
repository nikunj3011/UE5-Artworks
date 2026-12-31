import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Clay stores depth reversed, and two of the meadow's shaders rely on it. This adds the other way round for browsers that cannot. */
const eitherDepth = {
  name: 'either-depth',
  transform(code: string, id: string) {
    const change = (from: string, to: string) => {
      if (!code.includes(from)) throw new Error(`${id} changed: update eitherDepth.`);
      return { code: code.replace(from, to), map: null };
    };
    if (id.endsWith('/field/sky.ts')) {
      const far = 'gl_Position = vec4(position.xy, 0.0, 1.0);';
      return change(far, `\n#ifdef USE_REVERSED_DEPTH_BUFFER\n${far}\n#else\n${far.replace('0.0, 1.0', '1.0, 1.0')}\n#endif\n`);
    }
    if (id.endsWith('/fx/atmosphere.ts')) {
      const read = 'float d = texture2D(tDepth, at).r;';
      return change(read, `${read}\n#ifndef USE_REVERSED_DEPTH_BUFFER\nd = 1.0 - d;\n#endif\n`);
    }
    return null;
  },
};

/** Keeps world/logic free of three.js and the browser's parts, so that it can move to another engine. */
const portableLogic = {
  name: 'portable-logic',
  // Before TypeScript is compiled, which drops imports that are only used as types.
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/\/world\/logic\//.test(id)) return null;
    const outside = /(?:from|import)\s*\(?\s*['"](?!\.\/)([^'"]+)['"]/.exec(code) ?? /\b(document|window|THREE)\s*\./.exec(code);
    if (outside) throw new Error(`${id} uses ${outside[1]}. Files in world/logic may only use each other.`);
    return null;
  },
};

export default defineConfig({
  root: file('.'),
  base: './',
  plugins: [eitherDepth, portableLogic],
  resolve: {
    alias: [
      { find: /^clay\/modeling$/, replacement: file('clay/modeling.ts') },
      { find: /^clay$/, replacement: file('clay/index.ts') },
    ],
  },
  build: { target: 'esnext', chunkSizeWarningLimit: 1500 },
});
