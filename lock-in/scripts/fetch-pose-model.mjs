// Puts the form-check pose model next to the app: public/mediapipe/{wasm,models}.
// The wasm runtime comes from node_modules; the models are downloaded once (Google's
// MediaPipe model storage) and kept. Runs before `vite build` and `vite dev`.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'mediapipe');
const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const MODELS = {
  heavy: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
};

mkdirSync(path.join(out, 'wasm'), { recursive: true });
mkdirSync(path.join(out, 'models'), { recursive: true });

for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(path.join(wasmSrc, f), path.join(out, 'wasm', f));
}

async function download(url, dest) {
  const tmp = `${dest}.part`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  } catch (err) {
    // Node's fetch ignores HTTPS_PROXY; curl doesn't.
    try {
      execFileSync('curl', ['-fsSL', '--retry', '3', '-o', tmp, url], { stdio: 'inherit' });
    } catch {
      throw new Error(`Could not download ${url}: ${err instanceof Error ? err.message : err}`);
    }
  }
  if (statSync(tmp).size < 1_000_000) throw new Error(`${url} came back too small`);
  renameSync(tmp, dest);
}

let failed = false;
for (const [name, url] of Object.entries(MODELS)) {
  const dest = path.join(out, 'models', `pose_landmarker_${name}.task`);
  if (existsSync(dest) && statSync(dest).size > 1_000_000) continue;
  try {
    await download(url, dest);
    console.log(`form check: downloaded pose_landmarker_${name}.task`);
  } catch (err) {
    failed = true;
    console.warn(`form check: ${err.message}. The form check will show "model not available" until this succeeds.`);
  }
}
if (!failed) console.log('form check: pose model ready in public/mediapipe');
