// Run: node tests/register-test.js [screenshot folder]
// "Your register" + "Ring up a sale" + "Sales and returns" (app/register.js): the app with no register system.
//   A. rules without a browser: totals with discount and tax, quick cash, change, receipts, returns to the penny,
//      day totals, cash for the drawer, stock moves, search
//   B. in the demo app (needs Playwright): the owner picks "No register"; Shopify screens go and Ring up comes; staff
//      scan an item and add a one-off, pay cash, see the change; stock drops; the drawer count-out fills in; a manager
//      returns everything and the stock comes back; picking Shopify again puts things back; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const G = require(path.join(ROOT, 'app', 'register.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
{
  const lines = [{t:'Novel', qty:2, price:18, tax:true}, {t:'Gift card', qty:1, price:25, tax:false}, {t:'Mug', qty:1, price:16, tax:true}];
  const t = G.totals(lines, 5.5, null, false);
  ok(t.sub === 77 && t.disc === 0 && t.taxable === 52 && t.tax === 2.86 && t.total === 79.86 && t.items === 4, 'totals: gift card not taxed, 5.5% on $52 = $2.86');
  const d = G.totals(lines, 5.5, {kind:'pct', v:10}, false);
  ok(d.disc === 7.7 && Math.abs(d.share.reduce((a, b) => a + b, 0) - 7.7) < 1e-9 && d.taxable === 46.8 && d.tax === 2.57 && d.total === 71.87, '10% off spreads over the lines; tax on what is paid');
  const big = G.totals(lines, 5.5, {kind:'amt', v:500}, false);
  ok(big.disc === 77 && big.total === 0, 'a $ discount never goes past the subtotal');
  ok(G.totals(lines, 5.5, null, true).tax === 0, 'tax exempt: no tax');
  ok(JSON.stringify(G.quickCash(12.34)) === JSON.stringify([12.34, 13, 15, 20, 50]) && G.quickCash(20)[0] === 20 && !G.quickCash(20).includes(20.0001), 'quick cash: exact, next dollar, $15, $20, $50');
  ok(G.change(12.34, 20) === 7.66, 'change from $20 on $12.34 is $7.66');
  const no = G.receiptNo([], new Date(2026, 11, 22, 10), 42);
  ok(no === 'R261222-0042' && G.receiptNo([{no}], new Date(2026, 11, 22, 10), 42) !== no, 'receipt numbers: R + date + 4 digits, never repeated');
  const s = G.makeSale({lines:lines.map((l, i) => Object.assign({code:'C' + i, stock:i !== 1}, l)), disc:{kind:'pct', v:10}}, 5.5, {method:'Cash', tendered:80}, 'sam', new Date(2026, 11, 22, 10, 5), no);
  ok(s.total === 71.87 && s.pay.change === 8.13 && s.lines[0].off > 0 && s.day === '2026-12-22' && s.items === 4, 'a cash sale keeps the change and each line\'s share of the discount');
  ok(/R261222-0042/.test(G.receiptText(s, 'Fig')) && /Discount -\$7\.70/.test(G.receiptText(s, 'Fig')) && /change \$8\.13/.test(G.receiptText(s, 'Fig')), 'text receipt');
  ok(!/<script>/.test(G.receiptHtml(Object.assign({}, s, {lines:[Object.assign({}, s.lines[0], {t:'<script>x</script>'})]}), '<b>Fig</b>')), 'printed receipt escapes names');
  // returns
  const one = G.refundFor(s, {0:1});
  ok(one > 0 && one < 20, 'returning one novel gives back its share: ' + one);
  const r1 = G.applyRefund(s, {0:1}, 'Cash', 'pat', 'gift', new Date(2026, 11, 22, 12));
  ok(r1 && r1.amt === one && s.lines[0].back === 1 && G.left(s)[0] === 1, 'return recorded, one novel left to return');
  const rest = G.refundFor(s, {0:1, 1:1, 2:1});
  ok(Math.abs(rest + one - s.total) < 1e-9, 'returning the rest gives back exactly the rest of the total');
  ok(G.refundFor(s, {0:5}) === G.refundFor(s, {0:1}), 'can\'t return more than is left');
  ok(G.refundFor(s, {}) === 0 && G.applyRefund(s, {}, 'Cash') === null, 'nothing picked, nothing refunded');
  // the day and the drawer
  const card = G.makeSale({lines:[{t:'Map', qty:1, price:10, tax:true}]}, 5.5, {method:'Card', ref:'1234'}, 'sam', new Date(2026, 11, 22, 14), 'R261222-0001');
  const voided = Object.assign(G.makeSale({lines:[{t:'Oops', qty:1, price:5, tax:true}]}, 5.5, {method:'Cash', tendered:10}, 'sam', new Date(2026, 11, 22, 15), 'R261222-0002'), {voided:{at:'x'}});
  const dt = G.dayTotals([s, card, voided], '2026-12-22');
  ok(dt.orders === 2 && dt.pay.Card === 10.55 && dt.pay.Cash === Math.round((71.87 - one) * 100) / 100 && dt.refunded === one, 'day totals: voided left out, refunds come off cash');
  const cash = G.cashBetween([s, card, voided], new Date(2026, 11, 22, 9).toISOString(), new Date(2026, 11, 22, 13).toISOString());
  ok(cash.sales === 71.87 && cash.refunds === one, 'drawer: cash sales and refunds in the shift only');
  // stock and search
  const inv = [{isbn:'9780000000101', t:'Sample Novel', a:'A. Author', have:2, price:18}, {sku:'MUG-1', t:'Mug', have:1}];
  ok(G.moveStock(inv, [{code:'9780000000101', qty:3, stock:true}, {code:'MUG-1', qty:1, stock:false}], -1) === 1 && inv[0].have === 0 && inv[1].have === 1, 'sale takes stock off (never below 0), one-offs don\'t');
  G.moveStock(inv, [{code:'9780000000101', qty:1, stock:true}], 1); ok(inv[0].have === 1, 'a return puts it back');
  ok(G.find(inv, '978-0000000101').length === 1 && G.find(inv, 'sample author').length === 1 && G.find(inv, 'zzz').length === 0, 'search by barcode or words');
}

(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    page.on('dialog', d => d.accept());
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };
    const txt = () => page.locator('main').innerText();
    const have = () => page.evaluate(() => SSApp.state().inv.main.find(x => x.isbn === '9780000000101').have);

    await go('staff', '#/home');
    ok(await page.locator('a[href="#/sell"]').count() === 0, tag + ': a Shopify store has no Ring up button');
    await go('owner', '#/home');
    // a brand-new store sees one quick-start step first; the register pick waits in Needs you (and is step 4 of the quick start)
    ok(await page.evaluate(() => SSAreas.needsList().some(x => x.href === '#/register')), tag + ': owner\'s Needs you list asks where sales ring up');
    await go('owner', '#/register');
    await page.getByRole('button', { name: /No register: use this app/ }).click(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => SSApp.registerKind() === 'none' && !SSApp.viewOn('checkout') && !SSApp.viewOn('posguide') && SSApp.viewOn('sell')), tag + ': No register switches Shopify screens off and Ring up on');
    await page.getByLabel('Sales tax percent').fill('5.5'); await page.getByLabel('Sales tax percent').dispatchEvent('change');
    await page.getByLabel('Card reader').fill('Square Reader'); await page.getByLabel('Card reader').dispatchEvent('change');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'register-0-pick-phone.png'), fullPage: true });

    // cash drawer in (as the front desk person), then a sale
    await go('staff', '#/home');
    await page.evaluate(() => { const s = SSApp.state(); s.till = s.till || {}; s.till.trained = {}; s.till.trained[SSApp.me()] = true;
      s.till.sites = s.till.sites || {}; s.till.sites.main = {float:150, cap:300, allow:5, sessions:[{id:'t1', site:'main', who:SSApp.me(), inAt:new Date(Date.now() - 60000).toISOString(), inTotal:150, inCount:{}, events:[], sales:null, refunds:null}]}; SSApp.save(true); });
    await go('staff', '#/home');
    ok(await page.locator('a[href="#/sell"]').count() > 0, tag + ': front desk home now has Ring up a sale');
    const before = await have();
    await go('staff', '#/sell');
    const q = page.getByLabel('Find an item');
    await q.fill('9780000000101'); await q.press('Enter'); await page.waitForTimeout(150);
    await page.getByLabel('Find an item').fill('9780000000101'); await page.getByLabel('Find an item').press('Enter'); await page.waitForTimeout(150);
    await page.locator('main summary', { hasText: 'Something not in Inventory' }).click();
    await page.getByLabel('One-off item').fill('Bookmark'); await page.getByLabel('Price').fill('2'); await page.getByLabel('Price').press('Enter'); await page.waitForTimeout(150);
    let t1 = await txt();
    ok(/3 items/.test(t1) && /\$38\.00/.test(t1) && /\$2\.09/.test(t1) && /\$40\.09/.test(t1), tag + ': 2 novels + bookmark = $38 + $2.09 tax = $40.09, 3 items shown');
    ok(/Charge \$40\.09 on Square Reader/.test(t1), tag + ': card button names the store\'s reader');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'register-1-sale-phone.png'), fullPage: true });
    await page.getByRole('button', { name: '$50.00' }).click(); await page.waitForTimeout(200);
    t1 = await txt();
    ok(/Change: \$9\.91/.test(t1) && /Next customer/.test(t1), tag + ': cash $50 shows change $9.91 and Next customer');
    ok(await have() === before - 2, tag + ': two novels came off the shelf count');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'register-2-done-phone.png'), fullPage: true });
    await page.getByRole('button', { name: 'Next customer' }).click(); await page.waitForTimeout(150);
    ok(/Ring up a sale/.test(await txt()) && /0 items/.test(await txt()), tag + ': Next customer starts a fresh sale');

    // drawer count-out is filled in
    await go('staff', '#/till');
    ok(await page.locator('input[name="sales"]').inputValue() === '40.09', tag + ': drawer count-out has the cash sales already');

    // the sale feeds the money screens by itself: before tax, once, and a typed total for the day replaces it
    const today = () => page.evaluate(() => { const A = SSApp, d = A.isoDay(new Date()), x = A.daySales.typed(d, A.addDays(d, 1)); return { n: x.length, net: x.length ? x[0].net : null, tax: x.length ? x[0].tax : null }; });
    let dd = await today();
    ok(dd.n === 1 && dd.net === 38 && dd.tax === 2.09, tag + ': the $40.09 sale counts as $38 for the books');
    ok((await page.evaluate(() => SSApp.daySales.thisMonth())).sales === 38, tag + ': This month on Money has the $38, with no Shopify sales mixed in');
    await go('manager', '#/money');
    ok(/Sales rung up in this app: 1 day\./.test(await txt()), tag + ': Money says where the sales came from');
    await go('manager', '#/sales');
    ok(/This app rang up \$40\.09/.test(await txt()), tag + ': Today\'s sales says the day is already counted');
    await page.evaluate(() => { const S = SSApp.state(), d = SSApp.isoDay(new Date()); S.cashflow = S.cashflow || {}; const c = S.cashflow.main = S.cashflow.main || {}; c.days = { [d]: { total: 100 } }; });
    dd = await today(); ok(dd.n === 1 && dd.net === 100, tag + ': a total typed for the same day replaces it, never adds');
    await page.evaluate(() => { SSApp.state().cashflow.main.days = {}; SSApp.save(); });

    // manager returns all of it
    await go('manager', '#/receipts');
    let t2 = await txt();
    ok(/Money taken/.test(t2) && /\$40\.09/.test(t2) && /Receipts \(1\)/.test(t2), tag + ': Sales and returns shows the day');
    await page.locator('main details summary', { hasText: /R\d{6}-\d{4}/ }).first().click();
    await page.getByRole('button', { name: 'All of it' }).click();
    ok(/Refund \$40\.09 as Cash/.test(await txt()), tag + ': All of it says the refund before it\'s given');
    await page.getByRole('button', { name: 'Record the return' }).click(); await page.waitForTimeout(200);
    ok(await have() === before, tag + ': returned novels are back on the shelf count');
    t2 = await txt(); ok(/Refunds\s*\$40\.09/.test(t2), tag + ': the day shows the refund');
    dd = await today(); ok(dd.n === 1 && dd.net === 0 && dd.tax === 0, tag + ': a sale fully returned leaves $0 sales and $0 tax');
    if (OUT && tag === 'desktop') await page.screenshot({ path: path.join(OUT, 'register-3-sales-desktop.png'), fullPage: true });

    // back to Shopify
    await go('owner', '#/register');
    await page.getByRole('button', { name: /Shopify POS/ }).click(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => SSApp.registerKind() === 'shopify' && SSApp.viewOn('checkout') && SSApp.viewOn('posguide') && !SSApp.viewOn('sell')), tag + ': picking Shopify again puts its screens back');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
