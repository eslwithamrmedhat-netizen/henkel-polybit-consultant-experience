// App icons from one mark: corner brackets locked onto a red point.
//   public/favicon.svg, public/icons/*      web app (dark), plus a monochrome glyph for Android themed icons
//   ios/.../AppIcon.appiconset              iOS light (default), dark and tinted, chosen by the system
//   ios/icon-layers/*.svg                   the same mark in layers, for Apple's Icon Composer (Liquid Glass)
// Launch screens: scripts/make-intro.py and scripts/make-splash.mjs.
// Uses the preinstalled Playwright Chromium.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BRACKETS = ['M140 212 V140 H212', 'M300 140 H372 V212', 'M372 300 V372 H300', 'M212 372 H140 V300'];
const glyph = (ink, pt) =>
  `<g fill="none" stroke="${ink}" stroke-width="36" stroke-linecap="square">${BRACKETS.map((d) => `<path d="${d}"/>`).join('')}</g>` + `<rect x="224" y="224" width="64" height="64" fill="${pt}"/>`;
const bg = (top, bottom, rx) =>
  `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
  `<rect width="512" height="512" rx="${rx}" fill="url(#g)"/>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;

const NIGHT = (rx) => svg(bg('#141417', '#060608', rx) + glyph('#eeece7', '#d42a37'));
const DAY = svg(bg('#f8f7f4', '#e6e4df', 0) + glyph('#111214', '#c4222f'));
const DARK = svg(glyph('#eeece7', '#e0323f')); // transparent: iOS draws its own dark backdrop
const TINTED = svg('<rect width="512" height="512" fill="#000"/>' + glyph('#b4b4b4', '#ffffff')); // grayscale; iOS tints it
const MONO = svg(glyph('#fff', '#fff'));

writeFileSync(path.join(root, 'public/favicon.svg'), NIGHT(112) + '\n');

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(markup, size, file, opaque) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: file, omitBackground: !opaque });
}
const web = (f) => path.join(root, 'public/icons', f);
await png(NIGHT(112), 192, web('icon-192.png'), false);
await png(NIGHT(112), 512, web('icon-512.png'), false);
await png(NIGHT(0), 180, web('apple-touch-icon.png'), true);
await png(NIGHT(0), 512, web('icon-maskable-512.png'), true);
await png(MONO, 512, web('icon-monochrome-512.png'), false);

const ios = (f) => path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset', f);
await png(DAY, 1024, ios('AppIcon-512@2x.png'), true); // the default (light) icon must be opaque
await png(DARK, 1024, ios('AppIcon-dark.png'), false);
await png(TINTED, 1024, ios('AppIcon-tinted.png'), true);
await browser.close();

const img = (filename, appearance) => ({
  ...(appearance ? { appearances: [{ appearance: 'luminosity', value: appearance }] } : {}),
  filename,
  idiom: 'universal',
  platform: 'ios',
  size: '1024x1024',
});
writeFileSync(
  ios('Contents.json'),
  JSON.stringify({ images: [img('AppIcon-512@2x.png'), img('AppIcon-dark.png', 'dark'), img('AppIcon-tinted.png', 'tinted')], info: { author: 'xcode', version: 1 } }, null, 2) + '\n',
);

// Layers for Icon Composer (Xcode 26): background, brackets, point. Drop them in as three groups.
const layers = path.join(root, 'ios/icon-layers');
mkdirSync(layers, { recursive: true });
writeFileSync(path.join(layers, '1-background.svg'), svg(bg('#f8f7f4', '#e6e4df', 0)) + '\n');
writeFileSync(path.join(layers, '2-brackets.svg'), svg(`<g fill="none" stroke="#111214" stroke-width="36" stroke-linecap="square">${BRACKETS.map((d) => `<path d="${d}"/>`).join('')}</g>`) + '\n');
writeFileSync(path.join(layers, '3-point.svg'), svg('<rect x="224" y="224" width="64" height="64" fill="#c4222f"/>') + '\n');
console.log('icons written');
