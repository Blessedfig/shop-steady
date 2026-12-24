// Round 24 (Dec 19, zv129, council r42): counter shorthand ("$15 dep pd") reads as a deposit, and an unfinished order shows on Today.
// Run: node tests/shorthand24-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; localStorage.removeItem('ss-wantdraft'); });
  const of = s => page.evaluate(s => SSApp.orderFrom(s), s);
  let o = await of('Dune paperback $15 dep pd Maria Lopez 715-555-0101');
  ok(o.paid === 15 && !/\b(dep|pd|deposit)\b/i.test(o.ask) && /Dune/.test(o.ask), '"$15 dep pd" is a $15 deposit and leaves the title: ' + JSON.stringify(o));
  o = await of('Dune paperback, Maria Lopez, 715-555-0101, $15 dep pd'); ok(o.paid === 15 && o.name === 'Maria Lopez' && o.ask === 'Dune paperback', 'a name after the title (between commas, before the phone) is the name: ' + JSON.stringify(o));
  o = await of('Dune, Part One, 715-555-0101'); ok(!o.name && /Part One/.test(o.ask), '"Dune, Part One" stays a title, not a name: ' + JSON.stringify(o));
  o = await of('Dune, dep $20'); ok(o.paid === 20 && o.ask === 'Dune', '"dep $20" is a $20 deposit: ' + JSON.stringify(o));
  o = await of('Dune pd 10'); ok(o.paid === 10 && o.ask === 'Dune', '"pd 10" is $10 paid: ' + JSON.stringify(o));
  o = await of('Pride and Prejudice'); ok(!o.paid && o.ask === 'Pride and Prejudice', 'plain words stay a plain title (no money read)');
  ok(await page.evaluate(() => /dep pd/.test('x') || SSApp.jotShorthand('Depot street') === 'Depot street'), 'words like "Depot" are left alone');
  // an unfinished order with a deposit, left with ← Home, shows on Today until it is finished
  await page.evaluate(() => { localStorage.setItem('ss-wantdraft', JSON.stringify({ id: 'x1', ask: 'Dune paperback', name: 'Maria', paid: 15, at: Date.now() })); location.hash = '#/home'; SSApp.route(); });
  await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const card = page.locator('.wantdraft').first();
  const ct = (await card.count()) ? await card.innerText() : '';
  ok(/Unfinished order/.test(ct) && /Dune paperback/.test(ct) && /\$15\.00 deposit taken/.test(ct), 'Today shows the unfinished order and its deposit: ' + ct.replace(/\s+/g, ' '));
  ok((await card.locator('a[href="#/wantbook"]').count()) === 1, 'one tap to finish it');
  await shot('shorthand24-today');
  // finishing it on the form brings the words back
  await card.locator('a[href="#/wantbook"]').click(); await page.waitForTimeout(800);
  ok(/Dune paperback/.test(await page.locator('main').innerText()) || await page.evaluate(() => [...document.querySelectorAll('main input')].some(i => /Dune paperback/.test(i.value))), 'the order form opens with the unfinished order');
  // nothing unfinished: no card
  await page.evaluate(() => { localStorage.removeItem('ss-wantdraft'); });
  ok(!(await page.evaluate(() => !!SSApp.quickJot().querySelector('.wantdraft'))) || await page.evaluate(() => !!(SSApp.wantDraft && SSApp.wantDraft())), 'no card when nothing is unfinished on this device (or only the open form)');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
