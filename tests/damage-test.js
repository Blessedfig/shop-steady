// Run: node tests/damage-test.js [screenshot folder]
// "Report a damaged shipment", in the demo served from disk, using the store's real Dec 4 2026 case
// (2 dirty Screwtape Letters from HarperCollins via Faire, order R8TBBUURDN, UPS ref K4Q9ZJDCA3):
//   A. reading the Faire order email and the UPS "delivered" email fills one shipment (vendor, order, items, delivered day)
//   B. the claim screen shows Faire's 14-day window, its steps, and claim text with the order and carton notes
//   C. marking it sent, then the replacement arriving, closes it; staff only see "set it aside"
//   D. the helper extension's fillClaim types into a textarea and never submits
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '/tmp';
const FX = n => fs.readFileSync(path.join(__dirname, 'fixtures', 'damage', n), 'utf8');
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
  const page = await ctx.newPage();
  const errs = [];
  // The Faire deadline text depends on today's date: pin the clock to two days after the Dec 4 delivery.
  await page.clock.setFixedTime(new Date('2026-12-06T15:00:00'));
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

  // A
  await go('#/damage');
  const e1 = await page.evaluate(t => window.SSApp.readOrderEmail(t), FX('faire-ship-date.html'));
  ok(
    e1.ref === 'R8TBBUURDN' && e1.token === 'K4Q9ZJDCA3' && e1.ven === 'Faire: HarperCollins' && e1.items.length === 3,
    'Faire email: order, token, maker and 3 items',
  );
  const e2 = await page.evaluate(t => window.SSApp.readOrderEmail(t), FX('ups-delivered.html'));
  ok(
    e2.token === 'K4Q9ZJDCA3' && e2.delivered === '2026-12-04' && e2.tracking === '1Z100R760396514504',
    'UPS email: reference, delivered day, tracking',
  );
  await page.click('summary:has-text("Paste the order")');
  await page.fill('textarea[aria-label="Order or delivery email"]', FX('faire-ship-date.html'));
  await page.click('button:has-text("Read it")');
  await page.fill('textarea[aria-label="Order or delivery email"]', FX('ups-delivered.html'));
  await page.click('button:has-text("Read it")');
  const ships = await page.evaluate(() => window.SSApp.state().receiving.filter(x => x.token === 'K4Q9ZJDCA3'));
  ok(
    ships.length === 1 &&
      ships[0].arrivedAt === '2026-12-04' &&
      ships[0].lines.length === 3 &&
      ships[0].ven === 'Faire: HarperCollins',
    'both emails land on one shipment',
  );
  await page.screenshot({ path: path.join(OUT, 'damage-1-find.png'), fullPage: true });

  // B
  await page.click('a:has-text("Report damage on this order")');
  await page.waitForTimeout(250);
  // The window is fixed to the delivery day, so after Dec 18 the chip says it closed.
  ok(
    /Report to Faire by Dec 18|Faire's window closed Dec 18/.test(await page.innerText('main')),
    'Faire window: 14 days from Dec 4 = Dec 18',
  );
  await page.selectOption('select[aria-label="Which item"]', { label: 'The Screwtape Letters' });
  await page.fill('input[name="n"]', '2');
  await page.selectOption('select[name="why"]', 'dirty');
  await page.fill('input[name="box"]', 'invoice 1605541, carton 1 of 2');
  await page.fill('input[name="note"]', 'The carton was torn near the label and crushed at one corner');
  await page.click('button:has-text("Next: photos and the claim")');
  await page.waitForTimeout(250);
  const pre = await page.innerText('pre');
  ok(
    /^2 copies of The Screwtape Letters arrived dirty or stained/.test(pre) &&
      /order R8TBBUURDN \(invoice 1605541, carton 1 of 2\)/.test(pre) &&
      /send 2 replacement copies/.test(pre),
    'claim text: what, order, carton, ask',
  );
  ok(
    /Report issue/.test(await page.innerText('main')) && /Faire pays the shipping/.test(await page.innerText('main')),
    "Faire's own steps and the replacement terms show",
  );
  await page.screenshot({ path: path.join(OUT, 'damage-2-claim.png'), fullPage: true });

  // C
  await page.fill('input[aria-label="Claim number or who you talked to"]', 'Faire report, Dec 4');
  await page.click('button:has-text("I sent it")');
  await page.waitForTimeout(250);
  ok(/maker has 10 days/.test(await page.innerText('main')), 'after sending: what happens next');
  await page.click('button:has-text("Replacement arrived")');
  await page.waitForTimeout(250);
  const c = await page.evaluate(() => window.SSApp.state().receiving.find(x => x.token === 'K4Q9ZJDCA3').claims[0]);
  ok(c.sent && c.outcome && c.outcome.k === 'replaced', 'claim tracked to the end');
  await page.screenshot({ path: path.join(OUT, 'damage-3-done.png'), fullPage: true });
  await go('#/damage', 'staff');
  ok(
    !/Which order was it/.test(await page.innerText('main')),
    "staff can't file claims (Receiving is for leads and up)",
  );

  // D
  const P = fs.readFileSync(path.join(ROOT, 'extension', 'page.js'), 'utf8');
  const p2 = await ctx.newPage();
  await p2.setContent('<textarea id="d"></textarea><button type="submit" onclick="window.sub=1">Submit</button>');
  await p2.addScriptTag({ content: P });
  const r = await p2.evaluate(() => StubePage.fillClaim('2 copies arrived dirty'));
  ok(
    r.filled && (await p2.inputValue('#d')) === '2 copies arrived dirty' && !(await p2.evaluate(() => window.sub)),
    'helper fills the box and does not submit',
  );

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
