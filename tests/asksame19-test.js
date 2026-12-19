// Round 21 (Dec 19, zv115/zv118, council r33): the asking boxes agree. More room checks deposits/dates, "25% off" offers the
// discount card, and "do we have <title>" is a stock question, not a refund. Run: node tests/asksame19-test.js [shots]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; localStorage.removeItem('ss-wantdraft'); location.hash = '#/jot'; SSApp.route(); }); await page.waitForTimeout(600);
  const n0 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  await page.locator('[aria-label="What do they want"]').fill('Fourth Wing, paid $10 deposit, needed by Friday');
  await page.locator('[aria-label="Customer name (optional)"]').fill('Ann Berg');
  await page.locator('[aria-label="Phone or email (optional)"]').fill('715-555-0177');
  await page.locator('main button', { hasText: /^Save/ }).first().click(); await page.waitForTimeout(400);
  ok(/Looks like a deposit or a date/.test(await page.locator('main').innerText()), 'More room asks first when a deposit or date is typed');
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0, 'and saves nothing yet');
  await shot('asksame19-more');
  await page.locator('main button', { hasText: /^Finish on the order form$/ }).click(); await page.waitForTimeout(700);
  ok(/#\/wantbook/.test(await page.evaluate(() => location.hash)), 'Finish on the order form opens it');
  const dr = await page.evaluate(() => JSON.parse(localStorage.getItem('ss-wantdraft') || '{}'));
  ok(dr.paid === 10 && /^\d{4}-\d\d-\d\d$/.test(dr.needBy || '') && /Ann Berg/.test(JSON.stringify(dr)) && /715-555-0177/.test(JSON.stringify(dr)), 'with name, phone, deposit and date filled in: ' + JSON.stringify(dr).slice(0, 200));
  ok(new Date(dr.needBy + 'T12:00').getDay() === 5, '"by Friday" lands on a Friday');
  const same = await page.evaluate(() => { const d = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date().getDay()]; return SSApp.orderFrom('Iron Flame, paid $5 deposit, by ' + d).needBy; });
  const loc = await page.evaluate(() => { const n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); });
  ok(same && Math.round((new Date(same) - new Date(loc)) / 864e5) === 7, '"by <today\'s weekday>" means next week, not today: ' + same);
  const wk = await page.evaluate(() => SSApp.orderFrom('Iron Flame for Jo 715-555-0101, needed in 2 weeks').needBy);
  ok(Math.round((new Date(wk) - new Date(loc)) / 864e5) === 14, '"in 2 weeks" is 14 days from today (local day)');
  // plain note still works on More room
  await page.evaluate(() => { localStorage.removeItem('ss-wantdraft'); location.hash = '#/jot'; }); await page.waitForTimeout(600);
  await page.locator('[aria-label="What do they want"]').fill('Paid in Full by Tony Brown');
  await page.locator('main button', { hasText: /^Save/ }).first().click(); await page.waitForTimeout(300);
  await page.locator('main button', { hasText: /^Save as a plain note$/ }).click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 1, 'Save as a plain note still saves');
  // discount in the Today box
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('regular wants 25% off a stack of 6 books'); await box.press('Enter'); await page.waitForTimeout(300);
  ok(/A discount\?/.test(await page.locator('main').innerText()), 'a discount typed in the Today box offers the discount card');
  await shot('asksame19-disc');
  await page.locator('main a', { hasText: 'Open the discount card' }).click(); await page.waitForTimeout(500);
  ok(/#\/away\/discount/.test(await page.evaluate(() => location.hash)), 'which opens it');
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 1, 'and nothing was saved as a request');
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(500);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  await page.locator('input[aria-label="A customer wants"]').first().fill('Discount Armageddon by Seanan McGuire, Jo 715-555-0144'); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(300);
  await page.locator('main button:visible', { hasText: /No, save it as a note/ }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 2, 'a title with "Discount" can still be saved');
  // "do we have" in the ? box
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return { t: r.t || '', acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : '']) }; }, q);
  for (const q of ['do we have return of the king', 'Do you carry Refund Wars?', 'is Fourth Wing in stock']) {
    const r = await ask(q);
    ok(/see if we have a book|Not in our stock list|Our stock list says/.test(r.t) && !/^\W*refunds?\b/i.test(r.t) && r.acts.some(a => a[1] === '#/wantbook') && r.acts.some(a => a[1] === '#/away/refund'), 'stock question, not a refund: "' + q + '"');
  }
  const r2 = await ask('customer wants to return a book with receipt');
  ok(!/see if we have a book|stock list/.test(r2.t), 'a real return still goes to returns');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
