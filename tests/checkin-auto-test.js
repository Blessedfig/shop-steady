// Run: node tests/checkin-auto-test.js [screenshot folder]
// Check in a delivery fills itself from vendor emails (Christian, Dec 9 2026: "There most certainly are, how do we
// auto populate these"), in the demo served from disk:
//   A. a PRH ship notice and a Faire "shipped" email show up as expected boxes, with no one typing them in
//   B. the Faire box says its email list is partial; a manager sees how to paste the Faire order page; staff don't
//   C. pasting the Faire order page fills in every product; opening a box starts its check-in with the list
//   D. scanning an item from an unopened box finds the box it belongs to
// "Report a damaged shipment", in the demo served from disk, using the store's real Dec 4 2026 case
// (2 dirty Screwtape Letters from HarperCollins via Faire, order TESTORD456, UPS ref TESTREF123):
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '/tmp';
const FX = n => fs.readFileSync(path.join(__dirname, 'fixtures', 'allin', n), 'utf8');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  });
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'shop.test') return r.fulfill({ status: 204, body: '' });
    let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  // The sample emails are from December 2026 and a box stops being expected 21 days after it shipped: run on December 14.
  await ctx.clock.install({ time: new Date('2026-12-14T18:00:00Z') });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  const go = async (hash, tier = 'owner') => {
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSApp.VIEWS);
    await page.evaluate(t => {
      const s = window.SSApp.state();
      s.tier = t;
      window.SSApp.save();
    }, tier);
    await page.evaluate(h => {
      location.hash = h;
    }, hash);
    await page.waitForTimeout(250);
  };

  const setup = async () => page.evaluate(([asn, fpage]) => {
    const A = window.SSApp, s = A.state(), X = window.SSAllIn, d = new Date().toISOString().slice(0, 10);
    s.arrivals = []; s.receiving = [];
    X.addNotices(X.readNotices(asn).map(n => Object.assign(n, {date:d})), 'test'); // the fixture is dated Dec 3 2026; boxes older than 21 days drop off the list
    X.addNotices([{kind:'order', ven:'Faire', order:'TESTORD123', ref:'Sample Book Clearance', whole:true, autoCounted:true, size:9,
      lines:[{code:'t:book of bears', t:'Book of Bears', qty:3}], date:d}], 'test');
    X.addNotices([{kind:'ship', ven:'Faire', order:'TESTORD123', ref:'Sample Book Clearance', whole:true, autoCounted:true, lines:[], tracking:'1Z0000000000000003', merge:true, date:d}], 'test');
    A.save(); window._fpage = fpage;
  }, [FX('prh-asn-dolly.html'), FX('faire-order-page.txt')]);

  // A + B (staff)
  await go('#/home', 'staff'); await setup(); await page.evaluate(() => { location.hash = '#/checkin'; }); await page.waitForTimeout(300);
  let t = await page.innerText('main');
  ok(!/No deliveries expected/.test(t) && /Penguin Random House|PRH/.test(t) && /Faire · Sample Book Clearance · TESTORD123/.test(t), 'staff: the emailed boxes are listed (PRH and Faire)');
  ok(/3 items on the list/.test(t) && /Faire emails show only part of this order \(9 items in all\)/.test(t), 'PRH box shows 3 items; Faire box is marked partial');
  ok(!/Faire order: get the whole list/.test(t), 'staff are not asked to paste the Faire page');
  await page.screenshot({ path: path.join(OUT, 'checkin-auto-1-staff.png'), fullPage: true });

  // B (manager)
  await go('#/checkin', 'manager'); await page.waitForTimeout(300);
  t = await page.innerText('main');
  ok(/Faire order: get the whole list/.test(t), 'manager sees how to get the whole Faire list');

  // C
  await page.evaluate(() => { const X = window.SSAllIn; X.addNotices(X.readNotices(window._fpage), 'test'); window.SSApp.save(); location.hash = '#/home'; });
  await page.evaluate(() => { location.hash = '#/checkin'; }); await page.waitForTimeout(300);
  t = await page.innerText('main');
  ok(/9 items on the list/.test(t) && !/show only part/.test(t), 'after pasting the Faire order page: 9 items, no longer partial');
  await page.screenshot({ path: path.join(OUT, 'checkin-auto-2-manager.png'), fullPage: true });
  await page.click('button.item:has-text("TESTORD123")'); await page.waitForTimeout(300);
  t = await page.innerText('main');
  ok(/#\/checkin\/./.test(await page.evaluate(() => location.hash)) && /Book of Bears/.test(t) && /Great Lakes Tarot Deck/.test(t) && /No copies counted yet · the slip says 4/.test(t), 'opening the Faire box starts its check-in with every product');
  await page.screenshot({ path: path.join(OUT, 'checkin-auto-3-box.png'), fullPage: true });
  await page.evaluate(() => { location.hash = '#/checkin'; }); await page.waitForTimeout(300);
  ok((await page.$$('button.item')).length === 1 && (await page.$$('a.item')).length === 1, 'the opened box moved to the started list, the PRH one is still waiting');

  // D
  const before = await page.evaluate(() => window.SSApp.state().receiving.length);
  await page.evaluate(() => { const ev = c => { for (const ch of c) document.dispatchEvent(new KeyboardEvent('keydown', {key:ch, bubbles:true})); document.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true})); }; ev('9780593853979'); });
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({n: window.SSApp.state().receiving.length, h: location.hash}));
  ok(after.n === before + 1 && /#\/checkin\/./.test(after.h), 'scanning a PRH ISBN opens that box (' + JSON.stringify(after) + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
