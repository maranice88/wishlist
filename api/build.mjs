// Bundles the Lambda (including the AWS SDK) into dist/index.mjs.
import { build } from 'esbuild';
await build({
  entryPoints: ['src/handler.ts'],
  outfile: 'dist/index.mjs',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  minify: true,
  sourcemap: false,
  // Bundle the SDK too, so we don't depend on which helper packages the runtime ships.
  external: [],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
});
console.log('built dist/index.mjs');
