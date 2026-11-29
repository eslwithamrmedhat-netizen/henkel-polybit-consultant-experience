const { chromium } = require('playwright');
const fs = require('fs');
const [,, mode, dur] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('file://' + __dirname + '/cold-end.html');
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  if (mode === 'keys') {
    for (const t of [1.2, 2.2, 3.0, 4.8]) { await p.evaluate((x) => window.render(x), t); await p.screenshot({ path: `c-key-${t}.png` }); }
  } else {
    fs.rmSync('framesC', { recursive: true, force: true }); fs.mkdirSync('framesC');
    for (let i = 0; i < 30 * Number(dur); i++) { await p.evaluate((x) => window.render(x), i / 30); await p.screenshot({ path: `framesC/f${String(i).padStart(4, '0')}.png` }); }
  }
  console.log('ok', errs);
  await b.close();
})();
