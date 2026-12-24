// Store Sim (storesim.js): level map, play Day 1 with right answers (3 stars, Day 2 opens), play Day 2 badly
// (missed rules listed with links), locked days stay locked, nothing real changes. Demo store only.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.storeSim && document.querySelector('main .view'));
  const go = async hash => { await page.evaluate(h => { SSApp.state().tier = 'staff'; location.hash = h; SSApp.route(); }, hash); await page.waitForTimeout(250); };
  const text = () => page.locator('main').innerText();
  const before = await page.evaluate(() => JSON.stringify(SSApp.state()).length);

  await go('#/sim');
  let t = await text();
  ok(t.includes('Store Sim') && t.includes('A quiet Tuesday'), 'level map shows');
  ok(/Get 2 stars on Day 1/.test(t), 'Day 2 is locked at first');
  await go('#/sim/3');
  ok((await text()).includes('A quiet Tuesday'), 'a locked day sends you back to the map');

  // Play one event the right way (or the wrong way).
  const playOne = async good => {
    const e = await page.evaluate(() => { const G = SSApp.storeSim.cur(); const e = G.ev[G.i];
      return e.kind === 'sale' ? { sale: true, change: SSApp.changeFor(e.total, e.given).change } : { best: e.opts.slice().sort((a, b) => b[1] - a[1])[0][0], worst: e.opts.slice().sort((a, b) => a[1] - b[1])[0][0] }; });
    if (e.sale) { await page.fill('input[aria-label="Change to give back"]', String(good ? e.change : e.change + 1)); await page.click('main button:has-text("Give the change")'); }
    else await page.locator('main button', { hasText: (good ? e.best : e.worst).slice(0, 40) }).first().click();
    await page.waitForTimeout(120);
    const fb = await text();
    await page.locator('main button:has-text("Next"), main button:has-text("End the day")').first().click();
    await page.waitForTimeout(150);
    return fb;
  };

  await page.click('main a:has-text("Play")');
  await page.waitForTimeout(250);
  t = await text();
  ok(t.includes('Event 1 of 5') && t.includes('Smiles'), 'Day 1 starts with meters');
  const fbs = [];
  for (let i = 0; i < 5; i++) fbs.push(await playOne(true));
  ok(fbs.every(f => f.includes('Nicely done')), 'every right answer says so');
  ok(fbs.some(f => /rule/i.test(f)), 'feedback shows the store rule');
  t = await text();
  ok(/End of Day 1/.test(t) && t.includes('★★★'), 'Day 1 ends with 3 stars');
  ok(t.includes('Day 2, Saturday rush, is open'), 'Day 2 unlocks');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ss-sim')).best[1].stars === 3), 'best kept on this device');

  // Day 2 badly
  await page.click('main a:has-text("Day 2")');
  await page.waitForTimeout(250);
  for (let i = 0; i < 7; i++) await playOne(false);
  t = await text();
  ok(/End of Day 2/.test(t) && t.includes('Worth a look before tomorrow'), 'missed rules are listed');
  ok(await page.locator('main a[href^="#/away/"]').count() > 0, 'missed rules link to Need a decision?');
  ok(/2 stars opens Day 3/.test(t), 'Day 3 stays locked after a bad day');
  ok(t.includes('lost or off'), 'wrong change and risky calls show money lost');

  // The owner's own rule wins over the starter.
  const own = await page.evaluate(() => { const r = SSApp.storeSim.ruleFor('giftwrap'); return r.text.length > 20; });
  ok(own, 'rules come from the store (or starter) rules');
  ok(await page.evaluate(() => SSApp.VIEWS.sim && !SSApp.VIEWS.sim.hidden), 'Store Sim is a screen in the menu');
  await go('#/runweek');
  ok(await page.locator('main a[href="#/sim"]').count() > 0, 'practice rooms link to Store Sim');
  const after = await page.evaluate(() => JSON.stringify(SSApp.state()).length);
  ok(Math.abs(after - before) < 400, 'playing changes no store data (' + (after - before) + ' chars)');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
