// Run: node tests/future-test.js [screenshot folder]
// "If the rules change" what-ifs (Christian, Dec 7 2026): the math, the ready-made futures, the ways to cover it,
// the not-a-prediction framing, the lesson, and that staff don't see the money screens.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
  const txt = () => page.locator('main').innerText();

  // the math, checked by hand: 40 staff hours a week at $13 -> $15 is $4,160 a year in wages before taxes
  const m = await page.evaluate(() => { const K = window.Ripple.KINDS.future, s = Object.assign({}, window.Ripple.DEFAULTS, {cardFee:2.7});
    const base = {rate:13, teamHours:40, workers:2, sales:150000, newMin:15, payTax:0, benefit:0, sick:0, autoSpend:100, autoTax:0, autoHours:0};
    const a = K.calc(base, s), today = K.calc(Object.assign({}, base, {newMin:7.25}), s), all = K.calc(Object.assign({}, base, {payTax:2, benefit:100, sick:1, autoTax:10}), s);
    return {wages:a.wage.wages, total:a.total, today:today.total, allTotal:all.total, autoTax:all.autoTax, benefit:all.benefit}; });
  ok(Math.abs(m.wages - 4160) < 1, 'minimum wage $13 -> $15 on 40 hrs/wk = $4,160 in wages (' + m.wages + ')');
  ok(m.total > m.wages * 1.07 && m.total < m.wages * 1.2, 'payroll taxes and workers\' comp added on top (' + Math.round(m.total) + ')');
  ok(m.today === 0, 'today\'s rules cost nothing extra');
  ok(Math.abs(m.autoTax - 120) < 0.01 && m.benefit === 2400 && m.allTotal > m.total + 2400, 'automation tax, benefits and the rest add up');

  await view('owner', '#/ripple/future'); await page.waitForSelector('.rp-presets'); let t = await txt();
  ok(/If the rules change/.test(t) && /what-ifs, not predictions/i.test(t), 'tab opens with the not-a-prediction framing');
  ok(/Way 1: sell more/.test(t) && /Way 2: raise prices/.test(t) && /Way 3: fewer paid hours/.test(t), 'shows the ways to cover it');
  await page.locator('.rp-pre', { hasText: 'Today' }).click(); await page.waitForTimeout(150); t = await txt();
  ok(/nothing changes for your store/.test(t), 'today preset: nothing changes');
  await page.locator('.rp-pre', { hasText: 'Big shift' }).click(); await page.waitForTimeout(150); t = await txt();
  ok(/Tax on automation/.test(t) && /Paid sick time/.test(t) && /Required benefits/.test(t), 'big-shift preset turns on every cost');
  await page.locator('.rp-box').screenshot({ path: path.join(OUT, 'future-ripple-phone.png') });
  await page.fill('input[aria-label^="Staff hours a week automation"]', '10'); await page.waitForTimeout(150); t = await txt();
  ok(/Way 4: let machines take the drudge work/.test(t), 'automation trade-off appears when hours are set');
  await page.locator('.rp-pre', { hasText: '$15' }).click(); await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'future-ripple-15-phone.png'), fullPage: false });

  await view('owner', '#/lesson/rulechange'); t = await txt();
  // Gem first (Dec 6): today's numbers sit under "Tell me more".
  const deep = await page.$eval('.bas-more', e => e.textContent).catch(() => '');
  ok(/When the rules change/.test(t) && /\$7\.25/.test(t + deep), 'lesson opens with today\'s baseline');
  await page.screenshot({ path: path.join(OUT, 'future-lesson-phone.png'), fullPage: true });
  await view('staff', '#/ripple/future'); t = await txt();
  ok(!/Way 1: sell more/.test(t), 'staff do not see the money what-ifs');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
