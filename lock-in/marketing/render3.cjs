const { chromium } = require('playwright');
const fs = require('fs');
const [,, mode, dur] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('file://' + __dirname + '/film-end.html');
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  if (mode === 'keys') {
    for (const t of [0.8, 1.5, 2.3, 3.0, 3.6, 4.35, 5.9, 7.6, 9.2, 11.5]) { await p.evaluate((x) => window.render(x), t); await p.screenshot({ path: `e-key-${t}.png` }); }
  } else {
    fs.rmSync('framesE', { recursive: true, force: true }); fs.mkdirSync('framesE');
    for (let i = 0; i < 30 * Number(dur); i++) { await p.evaluate((x) => window.render(x), i / 30); await p.screenshot({ path: `framesE/f${String(i).padStart(4, '0')}.png` }); }
    fs.writeFileSync('wheel-ticks.json', JSON.stringify(await p.evaluate(() => window.WHEEL_TICKS)));
  }
  console.log('ok', errs);
  await b.close();
})();
