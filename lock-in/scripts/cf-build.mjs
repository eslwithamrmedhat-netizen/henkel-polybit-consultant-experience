// Runs before every `wrangler deploy` / `wrangler dev` (wrangler.jsonc → build.command), so deploying
// from GitHub needs only `npx wrangler deploy`: it builds the app with the Cloudflare settings first.
// Scripts that have already built (build-cf-pages.mjs) set LOCKIN_SKIP_BUILD=1.
import { execSync } from 'node:child_process';

if (process.env.LOCKIN_SKIP_BUILD === '1') process.exit(0);
execSync('npm run build:cf', { stdio: 'inherit' });
