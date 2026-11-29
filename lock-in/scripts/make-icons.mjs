// Renders PWA icons from public/favicon.svg using the preinstalled Playwright Chromium.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // preinstalled globally
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const svg = readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, true],
  ['icon-maskable-512.png', 512, true],
];
for (const [name, size, full] of targets) {
  // full-bleed variants (iOS / maskable) drop the rounded corners
  const body = full ? svg.replace('rx="112"', 'rx="0"') : svg;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${full ? '#08080a' : 'transparent'}">${body.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: path.join(root, 'public/icons', name), omitBackground: !full });
}
await browser.close();
console.log('icons written');

// iOS: 1024 app icon (opaque, full-bleed) and launch images (logo on black).
{
  const b = await chromium.launch();
  const p = await b.newPage();
  const iosDir = path.join(root, 'ios/App/App/Assets.xcassets');
  const full = svg.replace('rx="112"', 'rx="0"');
  await p.setViewportSize({ width: 1024, height: 1024 });
  await p.setContent(`<html><body style="margin:0;background:#08080a">${full.replace('<svg ', '<svg width="1024" height="1024" ')}</body></html>`);
  await p.screenshot({ path: path.join(iosDir, 'AppIcon.appiconset/AppIcon-512@2x.png') });
  await p.setViewportSize({ width: 2732, height: 2732 });
  await p.setContent(`<html><body style="margin:0;background:#08080a;display:grid;place-items:center;height:2732px">${svg.replace('<svg ', '<svg width="360" height="360" ')}</body></html>`);
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await p.screenshot({ path: path.join(iosDir, 'Splash.imageset', f) });
  await b.close();
  console.log('ios assets written');
}
