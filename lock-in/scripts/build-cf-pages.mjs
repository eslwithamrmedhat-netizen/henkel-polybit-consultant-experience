// Builds dist-cf/: one folder (and lock-in-cloudflare.zip) to upload in the Cloudflare dashboard
// (Workers & Pages → Create → Pages → Upload assets). The app's API runs from _worker.js in the folder
// (Pages "advanced mode"); _routes.json sends only /api/* to it, so the app's files are served directly.
// Bindings and secrets are added in the dashboard afterwards — see docs/CLOUDFLARE.md.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = 'dist-cf';
const env = {
  ...process.env,
  VITE_COACH_URL: '/api/coach',
  VITE_POSE_HEAVY_URL: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task',
};
rmSync(out, { recursive: true, force: true });
execSync(`npx tsc -b && npx vite build --outDir ${out}`, { stdio: 'inherit', env });

// Wrangler bundles the Worker exactly as `wrangler deploy` would (web-push needs the nodejs_compat flag).
const tmp = mkdtempSync(join(tmpdir(), 'lockin-cf-'));
execSync(`npx wrangler deploy --dry-run --outdir ${tmp}`, { stdio: 'inherit', env: { ...env, WRANGLER_SEND_METRICS: 'false', LOCKIN_SKIP_BUILD: '1' } });
copyFileSync(join(tmp, 'worker.js'), `${out}/_worker.js`);
rmSync(tmp, { recursive: true, force: true });
// Cloudflare serves files of at most 25 MiB; the heavy pose model loads from Google (VITE_POSE_HEAVY_URL).
rmSync(`${out}/mediapipe/models/pose_landmarker_heavy.task`, { force: true });
rmSync(`${out}/.assetsignore`, { force: true });
writeFileSync(`${out}/_routes.json`, JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }, null, 2));

if (existsSync('lock-in-cloudflare.zip')) rmSync('lock-in-cloudflare.zip');
execSync(`cd ${out} && zip -qr ../lock-in-cloudflare.zip .`);
// The reminder clock is a separate Worker pasted into the dashboard (Pages has no cron of its own).
copyFileSync('scripts/reminder-clock.js', 'lock-in-reminder-clock.js');
console.log(`\n${out}/ and lock-in-cloudflare.zip are ready to upload; lock-in-reminder-clock.js is the reminder clock.`);
