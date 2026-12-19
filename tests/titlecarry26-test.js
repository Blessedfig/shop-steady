// Round 26 (Dec 19, zv136/zv137/zv138, council r50): the title carries from Do we have it? to the order form; Waiting for an OK shows phone and deposit.
// Run: node tests/titlecarry26-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'manager'; localStorage.removeItem('ss-wantdraft'); location.hash = '#/cwant'; SSApp.route(); }); await page.waitForTimeout(600);
  const box = page.locator('input[aria-label^="Do we have it?"]').first();
  await box.fill('Zzqx Mango Street'); await box.press('Enter'); await page.waitForTimeout(500);
  const link = page.locator('a', { hasText: "A book we don't have: order it" }).first();
  ok(await link.count() === 1, 'not found: "A book we don\'t have: order it"');
  await link.click(); await page.waitForTimeout(900);
  ok(/#\/wantbook/.test(await page.evaluate(() => location.hash)), 'it opens the order form');
  const carried = await page.evaluate(() => [...document.querySelectorAll('main input, main textarea')].some(i => /Zzqx Mango Street/.test(i.value)) || /Zzqx Mango Street/.test(document.querySelector('main').innerText));
  ok(carried, 'the title typed in Do we have it? is already in the order form');
  ok(!/mentions a deposit or a date/.test(await page.locator('main').innerText()), 'round 27: no "you typed a deposit or a date" warning when nothing like that came over');
  // round 27 (zv141): a title before "special order" is the title, not the customer
  const o1 = await page.evaluate(() => SSApp.orderFrom('Demon Copperhead special order $15 dep pd'));
  ok(o1.name === '' && o1.ask === 'Demon Copperhead' && o1.paid === 15, 'the book is the title, not the name: ' + JSON.stringify(o1));
  ok(await page.evaluate(() => ['Dune special order $10 dep', 'Educated special order'].every(t => { const o = SSApp.orderFrom(t); return !o.name && /Dune|Educated/.test(o.ask); })), 'one-word titles before "special order" stay titles');
  await page.evaluate(() => { localStorage.removeItem('ss-wantdraft'); SSApp.startWant(SSApp.orderFrom('Demon Copperhead special order $15 dep pd')); }); await page.waitForTimeout(800);
  ok(await page.evaluate(() => { const n = document.querySelector('input[aria-label="Customer name"]'); return !!n && n.value === '' && /Name needed/.test(n.placeholder) && n.getAttribute('aria-invalid') === 'true'; }), 'council r51: the blank name box says "Name needed" when a deposit came over');
  const o2 = await page.evaluate(() => SSApp.orderFrom('Tou Vang special order Wings of Fire 3, 10 deposit'));
  ok(o2.name === 'Tou Vang' && /Wings of Fire 3/.test(o2.ask), 'a real name before "special order" with a title after it still reads as the name: ' + JSON.stringify(o2));
  // the Waiting for an OK line shows the phone and the deposit
  await page.evaluate(() => { const s = SSApp.state(); s.wants = s.wants || { list: [] }; s.wants.list.unshift({ id: 'q1', site: s.site, by: 'Jayden', via: 'order request', status: 'request', text: 'The Hobbit', title: 'The Hobbit', name: 'Tom', contact: '715-555-0199', paid: 5, price: 18, at: new Date().toISOString() }); SSApp.save(true); localStorage.removeItem('ss-wantdraft'); location.hash = '#/home'; SSApp.route(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/wantbook'; SSApp.route(); }); await page.waitForTimeout(700);
  const q = await page.locator('main .card', { hasText: 'Waiting for an OK' }).first().innerText().catch(() => '');
  ok(/Phone: 715-555-0199/.test(q) && /Deposit: \$5\.00 taken/.test(q), 'Waiting for an OK shows the phone and the deposit: ' + q.replace(/\s+/g, ' ').slice(0, 160));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
