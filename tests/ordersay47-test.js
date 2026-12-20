// Round 47 (Dec 19, zv222, zv219; council r99): "Take an order" says which request ticked it, the full-order count, and why not.

// Run: node tests/ordersay47-test.js [screenshot folder]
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const realRoute = await page.evaluate(() => { window.__r = SSApp.route; return true; });
  await page.evaluate(() => { SSApp.state().tier = 'staff'; (SSApp.state().wants || { list: [] }).list = []; SSRamp.add({ who: SSApp.me(), tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); SSApp.save(); SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  const job = async () => { await page.evaluate(() => { SSApp.route = window.__r; location.hash = '#/ramp'; SSApp.route(); }); await page.waitForTimeout(500);
    const t = await page.evaluate(() => { const li = [...document.querySelectorAll('.ramptasks li')].find(l => /Take an order for a customer/.test(l.textContent)); return li ? li.textContent : ''; });
    await page.evaluate(() => { SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); }); await page.waitForTimeout(200); return t; };
  await box.fill('dune for mom 715-555-0341'); await box.press('Enter'); await page.waitForTimeout(500);
  let t = await job();
  ok(/Not ticked yet: your request dune for mom has no customer name now/.test(t), 'a request with no name says why it is not ticked: ' + t.replace(/\n/g, ' | '));
  await page.evaluate(() => { SSApp.state().wants.list[0].name = 'Amal'; SSApp.save(); });
  t = await job();
  ok(/Ticked by your saved request: dune for mom · Amal\./.test(t) && /For the Day 4 check, add a needed-by date \(No rush does not count\) and a deposit: "Fix name, phone or title" on Customer pickup, or Fix on Saved by you today\./.test(t) && !/use the order form/.test(t) && /Day 4 check \(needed-by date and deposit\): 0 of 3/.test(t), 'a quick request says it ticked it, what a full order adds, and 0 of 3 full orders');
  await page.evaluate(() => { const w = SSApp.state().wants.list; w.unshift({ id: 'f1', site: SSApp.state().site, at: new Date().toISOString(), by: SSApp.me(), text: 'Babel', name: 'Lee', contact: '715-555-0100', status: 'new', needBy: '2026-12-30', paid: 10 }); SSApp.save(); });
  t = await job();
  ok(/Ticked by your saved request: Babel · Lee\./.test(t) && !/not added yet/.test(t) && /1 of 3/.test(t), 'a full order counts 1 of 3 with no missing line');
  ok(!/add a/.test(t) && /It has needed by .* and the \$10\.00 deposit\./.test(t), 'the full order says what it has: ' + t.replace(/\n/g, ' | '));
  // Round 51 (zv235, council r107): a full order saved after a partial one is still the one named
  await page.evaluate(() => { const w = SSApp.state().wants.list; const f = w.shift(); w.push(f); SSApp.save(); });
  t = await job();
  ok(/Ticked by your saved request: Babel · Lee\./.test(t) && /1 of 3/.test(t) && !/add a/.test(t), 'the full order is named, not the newer partial request (zv235)');
  // zv238: a deposit with "No rush": the deposit is said, only the date is missing
  await page.evaluate(() => { SSApp.state().wants.list = [{ id: 'p1', site: SSApp.state().site, at: new Date().toISOString(), by: SSApp.me(), text: 'Wings of Fire 15', name: 'Arnie', contact: '715-555-0102', status: 'new', paid: 10 }]; SSApp.save(); });
  t = await job();
  ok(/It has the \$10\.00 deposit\./.test(t) && /add a needed-by date \(No rush does not count\):/.test(t) && !/and a deposit/.test(t) && /0 of 3/.test(t), 'a deposit with no date says the deposit is there and only the date is missing (zv238): ' + t.replace(/\n/g, ' | '));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
