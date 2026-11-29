const { chromium } = require('playwright');
const fs = require('fs');
const mode = process.argv[2]; // 'keys' or 'all'
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })).newPage();
  await p.goto('file://' + __dirname + '/story.html');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  if (mode === 'keys') {
    for (const t of [1.2, 2.7, 4.6, 6.6, 8.2, 9.9, 11.3, 12.9, 14.7]) {
      await p.evaluate((x) => window.render(x), t);
      await p.screenshot({ path: `key-${t}.png` });
    }
  } else {
    fs.mkdirSync('frames', { recursive: true });
    const fps = 30, dur = 15;
    for (let i = 0; i < fps * dur; i++) {
      await p.evaluate((x) => window.render(x), i / fps);
      await p.screenshot({ path: `frames/f${String(i).padStart(4, '0')}.png` });
    }
  }
  await b.close();
  console.log('ok');
})();
