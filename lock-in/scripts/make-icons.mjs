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

// iPhone home-screen launch images (PWA). iOS doesn't build these from the manifest, so without
// them the app opens on a blank screen. One per screen size, logo and wordmark on black.
{
  const SCREENS = [
    [375, 667, 2],
    [414, 896, 2],
    [375, 812, 3],
    [414, 896, 3],
    [390, 844, 3],
    [428, 926, 3],
    [393, 852, 3],
    [430, 932, 3],
    [402, 874, 3],
    [440, 956, 3],
    [420, 912, 3],
  ];
  const font = readFileSync(path.join(root, 'node_modules/@fontsource-variable/tektur/files/tektur-latin-wght-normal.woff2')).toString('base64');
  const b = await chromium.launch();
  const tags = [];
  for (const [w, h, dpr] of SCREENS) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    await p.setContent(`<html><head><style>@font-face{font-family:T;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}
      body{margin:0;height:100vh;background:#08080a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px}
      span{font:700 22px T;letter-spacing:.32em;color:#eeece7;padding-left:.32em}</style></head>
      <body>${svg.replace('<svg ', '<svg width="112" height="112" ')}<span>LOCK IN</span></body></html>`);
    await p.evaluate(() => document.fonts.ready);
    const name = `splash-${w * dpr}x${h * dpr}.png`;
    await p.screenshot({ path: path.join(root, 'public/splash', name) });
    tags.push(
      `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" href="./splash/${name}" />`,
    );
    await p.close();
  }
  await b.close();
  console.log('launch images written; head tags:\n' + tags.join('\n'));
}
