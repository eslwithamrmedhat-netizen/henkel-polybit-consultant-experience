// Bundles the coach edge function (src/coach/edge.ts + the Anthropic SDK) into one file
// that Netlify deploys as an Edge Function. Run by `npm run build:edge`.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
await build({
  entryPoints: [`${root}src/coach/edge.ts`],
  outfile: `${root}netlify/edge-functions/coach.js`,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'info',
});
