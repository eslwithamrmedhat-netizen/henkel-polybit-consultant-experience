const { chromium } = require('playwright');
const fs = require('fs');
const [,, v, mode, dur] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('file://' + __dirname + '/teasers.html?v=' + v);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  if (mode === 'keys') {
    const ts = { 1: [1.25, 2.9, 3.6, 6.0, 8.0], 2: [2.0, 4.7, 5.7, 6.8, 8.2], 3: [0.9, 1.6, 2.7, 3.45, 5.5] }[v];
    for (const t of ts) { await p.evaluate((x) => window.render(x), t); await p.screenshot({ path: `t${v}-key-${t}.png` }); }
  } else {
    const dir = `frames${v}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
    for (let i = 0; i < 30 * Number(dur); i++) { await p.evaluate((x) => window.render(x), i / 30); await p.screenshot({ path: `${dir}/f${String(i).padStart(4, '0')}.png` }); }
  }
  console.log(v, 'ok', errs);
  await b.close();
})();
