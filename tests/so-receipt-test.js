// Run: node tests/so-receipt-test.js [screenshot folder]
// Special-order receipts (Christian, Dec 19 2026: "send receipts to people who are ordering through us, to their numbers"):
//   in the demo app, the owner sets sales tax, saves a special order, and the receipt opens ready to text with the right
//   total; a customer with no cell gets a box to add one; "Text receipt" is an sms: link with the receipt typed in;
//   the receipt link opens receipt.html with the same numbers, from the link alone; a cut-short link says so.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };

  await go('owner', '#/pricing');
  await page.fill('input[name=tax]', '5.5'); await page.locator('form', { has: page.locator('input[name=tax]') }).locator('button[type=submit]').click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.peopleData().tax) === 5.5, 'Owner sets sales tax for receipts (5.5%)');

  await go('owner', '#/customers');
  await page.evaluate(() => { const c = SSApp.peopleData().customers[SSApp.state().site]; c.push({ id: 'cx1', n: 'Pat Reader', email: '', phone: '', orders: [], consent: false, likes: '', bday: '' }); SSApp.save(); SSApp.route(); });
  await page.waitForTimeout(200);
  const f = page.locator('form', { has: page.locator('input[name=item]') });
  await f.locator('select[name=c]').selectOption('cx1');
  await f.locator('input[name=item]').fill('Practical Thai Cooking (hardcover)');
  await f.locator('select[name=ven]').selectOption({ index: 0 });
  await f.locator('input[name=cost]').fill('6.51');
  await f.locator('input[name=paid]').fill('5');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(400);
  const row = page.locator('.receipt-row.fresh');
  ok(await row.count() === 1 && await row.evaluate(e => e.open), 'The saved order opens with its receipt ready to send');
  const txt = await row.locator('.receipt-text').textContent();
  const o = await page.evaluate(() => SSApp.peopleData().customers[SSApp.state().site].find(c => c.id === 'cx1').orders[0]);
  const total = +(o.price + Math.round(o.price * 5.5) / 100).toFixed(2);
  ok(txt.includes('Practical Thai Cooking') && txt.includes('$' + total.toFixed(2)) && txt.includes('Paid $5.00') && txt.includes('$' + (total - 5).toFixed(2)), 'Receipt text: item, total with tax, paid and due (' + txt.split('\n').slice(3, 5).join(' / ') + ')');
  ok(await row.locator('a', { hasText: 'Text receipt' }).count() === 0 && await row.locator('input[name=cell]').count() === 1, 'No cell on file: a box asks for it instead of a dead Text button');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'receipt-1-no-cell.png'), fullPage: false });
  await row.locator('input[name=cell]').fill('(715) 555-0123'); await row.locator('button', { hasText: 'Save number' }).click(); await page.waitForTimeout(300);
  const sms = await page.locator('.receipt-row.fresh a', { hasText: 'Text receipt' }).getAttribute('href');
  ok(/^sms:7155550123\?&body=/.test(sms) && decodeURIComponent(sms).includes('receipt #'), 'Text receipt is an sms: link to their cell with the receipt typed in');
  const link = await page.locator('.receipt-row.fresh a', { hasText: 'Print' }).getAttribute('href');
  ok(/receipt\.html#r=[A-Za-z0-9_-]+$/.test(link) && decodeURIComponent(sms).includes(link), 'The text carries a link to the printable receipt');
  if (OUT) { await page.locator('.receipt-row.fresh').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'receipt-2-ready.png'), fullPage: false }); }
  await page.evaluate(() => { document.querySelector('.receipt-row.fresh a[href^="sms:"]').addEventListener('click', e => e.preventDefault()); });
  await page.locator('.receipt-row.fresh a', { hasText: 'Text receipt' }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const o = SSApp.peopleData().customers[SSApp.state().site].find(c => c.id === 'cx1').orders[0]; return o.receipt && o.receipt.how === 'text'; }) && await page.locator('.receipt-row .chip', { hasText: 'Texted' }).count() >= 1, 'Tapping it marks the receipt as texted');

  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(link); await p2.waitForTimeout(300);
  const slip = await p2.locator('#slip').textContent();
  ok(slip.includes('Pat Reader') && slip.includes('Practical Thai Cooking') && slip.includes('$' + total.toFixed(2)) && slip.includes('Sales tax (5.5%)'), 'receipt.html shows the same receipt from the link alone');
  if (OUT) await p2.screenshot({ path: path.join(OUT, 'receipt-3-page.png'), fullPage: true });
  await p2.goto('https://shop.test/shop-steady/app/receipt.html#r=bad'); await p2.reload(); await p2.waitForTimeout(200);
  ok(/not found/.test(await p2.locator('#slip').textContent()), 'A cut-short link says so instead of showing a broken receipt');
  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
