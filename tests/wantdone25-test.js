// Round 25 (Dec 19, zv133, council r44): "Take an order for a customer" ticks only once an order is saved.
// Run: node tests/wantdone25-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; const p = SSRamp.add({ who: SSApp.me(), tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); SSApp.save(); window.__pid = p.id; });
  const done = () => page.evaluate(() => { const p = SSApp.runWeek.myWeek(), t = SSApp.runWeek.DAYS.flatMap(d => d.tasks).find(x => x.id === 'wwant'); return { auto: !!(t.auto && t.auto({ who: p.who, plan: p })), ticked: !!(p.done || {}).wwant, visit: !!t.visit }; });
  // open the order form and leave without saving (the zv133 path)
  await page.evaluate(() => { location.hash = '#/wantbook'; SSApp.route(); }); await page.waitForTimeout(700);
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(400);
  let d = await done();
  ok(!d.auto && !d.ticked && !d.visit, 'opening the order form does not tick "Take an order": ' + JSON.stringify(d));
  // someone else's order doesn't count
  await page.evaluate(() => { const s = SSApp.state(); s.wants = s.wants || { list: [] }; s.wants.list.unshift({ id: 'o1', site: s.site, by: 'Somebody Else', via: 'order request', status: 'request', text: 'Dune', at: new Date().toISOString() }); SSApp.save(true); });
  d = await done(); ok(!d.auto, "another person's order doesn't tick it");
  // a plain note doesn't count either
  await page.evaluate(() => { const s = SSApp.state(); s.wants.list.unshift({ id: 'o2', site: s.site, by: SSApp.me(), status: 'new', text: 'likes mysteries', at: new Date().toISOString() }); SSApp.save(true); });
  d = await done(); ok(!d.auto, 'a plain note is not an order');
  // round 29 (zv147, zv150): their own hold with a deposit is a hold, not an order
  await page.evaluate(() => { const s = SSApp.state(); s.wants.list.unshift({ id: 'o2h', site: s.site, by: SSApp.me(), status: 'new', hold: true, holdUntil: '2026-12-25', paid: 5, text: 'The Hobbit', at: new Date().toISOString() }); SSApp.save(true); });
  d = await done(); ok(!d.auto, 'a hold (even with a deposit) does not tick "Take an order"');
  // their own saved order: ticks
  await page.evaluate(() => { const s = SSApp.state(); s.wants.list.unshift({ id: 'o3', site: s.site, by: SSApp.me(), via: 'order request', status: 'request', text: 'Wings of Fire 1', needBy: '2026-12-30', at: new Date().toISOString() }); SSApp.save(true); });
  d = await done(); ok(d.auto, 'their own saved order ticks it');
  ok(await page.evaluate(() => /This ticks when you save the order/.test(SSApp.runWeek.DAYS.flatMap(d => d.tasks).find(x => x.id === 'wwant').why)), 'the job says how it ticks');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
