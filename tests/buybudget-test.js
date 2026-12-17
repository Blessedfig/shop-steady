// Run: node tests/buybudget-test.js [screenshot folder]
// Buying budget (#/buybudget):
//   A. without a browser: what sold becomes the restock list (keep numbers, steady sellers back to a month's worth,
//      sold-once waits, used books left out), the already-ordered and already-listed guards, the margin rule, the money
//      (cost of what sold + growth share, capped by cash room), restock reserved first, free money, vendor boxes filled
//      to the minimum then free shipping, and the hidden effects
//   B. in the demo app: an owner sees the three numbers, moves the growth slider, puts restock on the running order
//      list, sees a vendor box topped up; a shift lead can't open it; no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'buybudget.js'), 'utf8'), ctx);
const X = ctx.window.SSBuyBudget;
ok(!!(X && X.plan && X.fillBoxes && X.effects), 'buybudget.js loads without the app (pure part)');
const sold = [
  { key: 'a', isbn: '9781974700001', title: 'Chainsaw Man, Vol. 1', qty: 6, net: 71.94, available: 0, cost: 5.99, price: 11.99, vendor: 'Faire: VIZ' },
  { key: 'b', isbn: '9780000000101', title: 'Little Women', qty: 3, net: 54, available: 1, cost: 9, price: 18 },
  { key: 'c', isbn: '9780000000102', title: 'One Odd Cookbook', qty: 1, net: 25, available: 0, cost: 12.5, price: 25 },
  { key: 'd', isbn: '9780000000103', title: 'Plenty Left Atlas', qty: 2, net: 60, available: 5, cost: 15, price: 30 },
  { key: 'e', isbn: '', title: 'The Old Man and the Sea (used, good)', cond: 'used', qty: 1, net: 6.5, available: 0, cost: 2, price: 6.5 },
  { key: 'f', isbn: '9780000000104', title: 'Thin Margin Novel', qty: 2, net: 40, available: 0, cost: 14, price: 20 },
  { key: 'g', isbn: '9780000000105', title: 'No Cost Yet Mystery', qty: 2, net: 34, available: 0, cost: null, price: 17 }];
const base = { sold, days: 30, margins: { book: 0.5, game: 0.4 }, growPct: 25, salesAdj: 0,
  targetFor: t => /Chainsaw Man/.test(t) ? { keep: 3, core: true } : null };
const run = x => X.plan(Object.assign({}, base, x));
let p = run({}); const L = t => p.lines.find(l => l.title === t);
ok(L('Chainsaw Man, Vol. 1').tier === 'keep' && L('Chainsaw Man, Vol. 1').qty === 3 && p.lines[0].title === 'Chainsaw Man, Vol. 1', 'a Keep in stock series comes back to its number (3), first in the list');
ok(L('Little Women').tier === 'pace' && L('Little Women').qty === 2, 'sold 3 with 1 left: back to a month\'s worth (3), so 2 copies');
ok(L('One Odd Cookbook').tier === 'once' && L('One Odd Cookbook').reserve === 0, 'sold once, none left: listed to ask, not reserved');
ok(!L('Plenty Left Atlas') && p.full === 1, 'sold 2 but 5 still on the shelf: nothing to buy');
ok(!L('The Old Man and the Sea (used, good)') && p.usedSold === 1, 'a used book that sold is left out (it comes from buying used)');
ok(L('Thin Margin Novel').state === 'margin' && L('Thin Margin Novel').reserve === 0, 'a book at 30% margin is flagged and not reserved (50% rule)');
ok(L('No Cost Yet Mystery').costEst && L('No Cost Yet Mystery').cost === 8.5 && p.est === 1, 'no cost in Shopify: cost estimated from the margin rule ($8.50)');
const cogsNew = 6 * 5.99 + 3 * 9 + 12.5 + 2 * 15 + 2 * 14 + 2 * 8.5, salesAll = sold.reduce((a, s) => a + s.net, 0);
ok(Math.abs(p.putBack - cogsNew) < 0.02, 'put-back money = what the sold new copies cost ($' + p.putBack + ')');
ok(Math.abs(p.gross - (salesAll - cogsNew - 2)) < 0.02 && Math.abs(p.growUse - p.gross * 0.25) < 0.02, 'growth money = 25% of what the store kept after cost ($' + p.growUse + ')');
ok(Math.abs(p.reserved - (3 * 5.99 + 2 * 9 + 2 * 8.5)) < 0.02 && Math.abs(p.free - (p.budget - p.reserved)) < 0.02, 'restock reserved first ($' + p.reserved + '); the rest is free ($' + p.free + ')');
p = run({ cashRoom: 10 });
ok(p.cashCapped && p.growUse === 10 && Math.abs(p.budget - (p.putBack + 10)) < 0.02, 'cash forecast room of $10 caps the growth money');
p = run({ onOrder: l => l.isbn === '9781974700001' ? 3 : 0, queued: l => l.title === 'Little Women' ? 2 : 0 });
ok(L('Chainsaw Man, Vol. 1').state === 'ordered' && L('Chainsaw Man, Vol. 1').reserve === 0, 'already ordered (order log guard): nothing reserved, nothing to add');
ok(L('Little Women').state === 'listed' && L('Little Women').qty === 0 && L('Little Women').reserve > 0, 'already on the running order list: still counted in restock money, nothing more to add');
p = run({ planned: 1000 });
ok(p.free === 0, 'money already on the running order list for other things comes out of the free money');
p = run({ salesAdj: -50 }); const p0 = run({});
ok(Math.abs(p.putBack - p0.putBack / 2) < 0.02, 'next month\'s sales slider moves the money');
p = run({ days: 60 });
ok(L('Little Women').level === 2, 'over 60 days, 3 sold is a month\'s worth of 2');
p = run({ growPct: 0, targetFor: t => /Chainsaw Man/.test(t) ? { keep: 40, core: true } : null });
ok(p.short > 0 && p.lines.some(l => l.reserve && !l.inReserve) && p.lines[0].inReserve && p.lines[0].cut > 0, 'when restock needs more than the money, the top lines stay in and the last ones wait ($' + p.short + ' short)');
// vendor boxes
const f = X.fillBoxes([{ ch: 'faire', t: 'Faire', cost: 90, min: 100, ship: 150, open: true }, { ch: 'prh', t: 'PRH', cost: 40, min: 0, ship: 0, open: true }, { ch: 'amazon', t: 'Amazon', cost: 20, min: 0, ship: 35, open: true }],
  [{ ch: 'faire', key: 'x1', title: 'Witch Hat Atelier 15', cost: 7.5, qty: 1 }, { ch: 'faire', key: 'x2', title: 'Frieren 1', cost: 6, qty: 2 }, { ch: 'faire', key: 'x3', title: 'Big Box Set', cost: 41, qty: 1 }, { ch: 'amazon', key: 'y', title: 'Some Book', cost: 9, qty: 3 }], 100);
const fa = f.groups.find(g => g.ch === 'faire'), am = f.groups.find(g => g.ch === 'amazon');
ok(f.groups[0].ch === 'faire' && fa.reachMin && fa.reachShip && fa.after >= 150, 'a vendor under its minimum is filled first, from its own titles, up to free shipping ($' + fa.after + ')');
ok(!f.groups.find(g => g.ch === 'prh'), 'a vendor with no minimum or free-shipping line is left alone');
ok(am.adds.length === 1 && am.adds[0].qty === 2 && am.reachShip, 'a box short of free shipping takes only the copies it needs (2 of 3)');
ok(f.spent <= 100 && Math.abs(f.left - (100 - f.spent)) < 0.01, 'top-ups never spend more than the free money');
const f2 = X.fillBoxes([{ ch: 'faire', t: 'Faire', cost: 90, min: 100, ship: 150, open: true }], [{ ch: 'faire', key: 'x', title: 'A', cost: 20, qty: 5 }], 15);
ok(!f2.groups[0].adds.length && !f2.groups[0].reachMin, 'no free money for a whole copy: nothing added, the box stays under the minimum');
const e = X.effects(100, { margin: 0.5, avgCost: 6, slowShare: 0.3 });
ok(e.retail === 200 && e.breakEvenShare === 50 && e.copies === 16 && e.breakEvenCopies === 8 && e.atRisk === 30 && e.holdMonth === 2.08, 'hidden effects: $100 at 50% sells for $200; sell half (8 of 16) to break even; $30 at risk at today\'s slow rate; ~$2 a month to hold');

// debt first
p = run({ holdPct: 10, debtPay: 50 }); const pd = run({});
ok(p.holdback > 0 && Math.abs(p.debtOut - (p.holdback + 50)) < 0.02 && p.growUse < pd.growUse, 'debt first: the loan\'s share of sales + $50 extra come out of what the store kept before growth ($' + p.debtOut + ')');
ok(p.putBack === pd.putBack, 'when what the store kept covers the debt, restock money is untouched');
p = run({ debtPay: 5000 });
ok(p.debtEats > 0 && p.putBack < pd.putBack && p.growUse === 0, 'paying more debt than the store kept eats into restock, and says by how much ($' + p.debtEats + ')');
p = run({ committed: 50 });
ok(Math.abs(p.free - Math.max(0, pd.free - 50)) < 0.02, 'money already spent on stock this month comes off the new-book money');
const dfx = X.debtFree([{ t: 'Shopify Capital', bal: 1000, auto: true }, { t: 'Card', bal: 600, rate: 24 }, { t: 'Faire', bal: 300 }], { holdback: 250, paydown: 300 });
ok(dfx.list.find(d => d.t === 'Card').months === 2 && dfx.list.find(d => d.t === 'Faire').months === 3 && dfx.list.find(d => d.t === 'Shopify Capital').months === 4 && dfx.months === 4 && dfx.total === 1900,
  'debt-free dates: the 24% card first (2 months), then the next (3), the sales-paid loan last (4)');
const dfy = X.debtFree([{ t: 'Shopify Capital', bal: 1000, auto: true }], { holdback: 100, paydown: 150 });
ok(dfy.months === 4, 'extra paydown also goes to the sales-paid loan once nothing else is owed (10 months -> 4)');
ok(X.debtFree([{ t: 'Card', bal: 600 }], { paydown: 0 }).months === null, 'no extra paydown on a card: needs extra paydown');
ok(X.debtFree([{ t: 'Faire', bal: 900, sched: true }], { paydown: 0 }).months === 2, 'Faire terms are paid as invoices come due: about 2 months');

// vendors at a glance: checked ordering facts + can it go now
const VT = require(path.join(ROOT, 'app', 'vendor-terms-data.js'));
ok(VT.LIST.length >= 15 && VT.LIST.every(v => v.id && v.name && v.status && v.checked === VT.CHECKED && /^\d{4}-\d\d-\d\d$/.test(v.checked)), 'every vendor has a status and a "last checked" date (' + VT.LIST.length + ' vendors)');
ok(VT.LIST.every(v => (v.src || []).every(([t, u]) => t && (!u || /^https:\/\//.test(u)))), 'every source has a name, and any link is https');
ok(VT.LIST.filter(v => v.min == null && !v.minUnits).every(v => v.minText), 'a minimum nobody confirmed stays empty and says why');
ok(VT.get('prh').min === 100 && VT.get('prh').freeAlways && VT.get('hbg').min === 150 && VT.get('faire:harper').min === 200 && VT.get('faire:scholastic').min === 150, 'PRH $100 at cost ($200 list), Hachette $150, Faire Harper $200, Faire Scholastic $150');
const hbg = VT.get('hbg');
let cg = X.canGo(hbg, { cost: 8, units: 1 }, 300);
ok(cg.state === 'group' && cg.toMin === 142 && cg.fits && /\$142 more to reach the \$150 minimum/.test(cg.text), 'one Re:Zero volume ($8) from Hachette: group it, $142 to the $150 minimum, and the top-up fits the budget');
cg = X.canGo(hbg, { cost: 8, units: 1 }, 40);
ok(cg.state === 'group' && !cg.fits && /let it wait/.test(cg.text), '... with only $40 of new-book money, it waits for the next order');
ok(X.canGo(hbg, { cost: 160, units: 20 }, 0).state === 'go' && /ships free/.test(X.canGo(hbg, { cost: 160 }, 0).text), 'past $150 it can go now, and ships free');
ok(X.canGo(VT.get('ssd'), { cost: 500 }, 1000).state === 'closed', 'S&S direct (not open yet) never says go');
ok(X.canGo(VT.get('bookazine'), { cost: 0, units: 5 }, 100).state === 'closed', 'Bookazine waits for its account');
ok(X.canGo(Object.assign({}, VT.get('bookazine'), { status: 'open' }), { cost: 60, units: 12 }, 100).toUnits === 8, 'a copies minimum (Bookazine 20) counts copies, not dollars');
ok(X.canGo(VT.get('faire:hachette'), { cost: 40 }, 100).state === 'unknown', 'a shop whose minimum nobody wrote down says so instead of guessing');
ok(X.canGo({ status: 'open', min: 0, ship: 35 }, { cost: 20 }, 100).toShip === 15, 'no minimum but a free-shipping line: can go, $15 more ships free');
const LOm = require(path.join(ROOT, 'app', 'listorder.js'));
ok(LOm.chan({ channels: {} }, 'prh').min === 100 && LOm.chan({ channels: { prh: { min: 0 } } }, 'prh').min === 0, 'the running order list starts PRH at the checked $100 minimum; what the store types wins');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSBuyBudget && window.SSListOrder && SSListOrder.ui && window.SSReinvest, null, { timeout: 15000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.keep = [{ id: 'k1', site: S.site, series: 'Spy x Family', v1: 8, other: 2, tier: 'Core' }];
    // Faire and Bookazine have a $100 minimum and free shipping at $150 in this test
    const st = SSListOrder.ui.set(); st.channels = st.channels || {}; ['faire', 'bookazine'].forEach(k => { st.channels[k] = Object.assign({}, st.channels[k], { min: 100, ship: 150, open: true }); });
    const c = (S.cashflow = S.cashflow || {})[S.site] = Object.assign((S.cashflow || {})[S.site] || {}, { bank: 4000, cushion: 1000 });
    c.accounts = [{ id: 'a1', preset: 'faire', name: 'Faire', kind: 'credit', balance: 8741.66 }, { id: 'a2', preset: 'shopify-capital', name: 'Shopify Capital', kind: 'loan', balance: 10334 }];
    c.bills = (c.bills || []).concat([{ id: 'b1', t: 'Faire invoice', amt: 1531, every: 'once', next: SSApp.addDays(SSApp.isoDay(new Date()), 6) }]);
    delete (S.buybudget || {})[S.site];
    SSApp.save(true); location.hash = '#/buybudget'; });
  await page.waitForSelector('text=This month\'s buying money', { timeout: 8000 });
  const txt = () => page.innerText('main');
  let t = await txt();
  ok(/restock money/.test(t) && /new-book money/.test(t) && /to debt this month/.test(t) && /debt gone/.test(t), 'the owner sees the four numbers: restock money, new-book money, to debt this month, debt gone');
  ok(/Put back what sold/.test(t) && /Spy x Family, Vol\. 1/.test(t) && /Keep 8, 6 left \(Core\)/.test(t), 'Spy x Family vol 1 (keep 8, 6 left) is a Keep in stock restock line');
  ok(/Little Women/.test(t) && /Sold 9 in 30 days, 2 left/.test(t), 'Little Women (sold 9, 2 left) is a steady seller');
  ok(!/Old Man and the Sea/.test(t.split('Put back what sold')[1].split('What\'s left')[0]) && /used book/.test(t), 'the used book that sold is left out, and said so');
  ok(/Fill each vendor's box/.test(t), 'vendor boxes show');
  ok(/Your vendors: how big an order, and can it go\?/.test(t) && /Penguin Random House \(direct\)/.test(t) && /Hachette \(direct, Yen Press too\)/.test(t) && /Facts checked/.test(t), 'vendors at a glance lists each vendor with when the facts were checked');
  await page.selectOption('#vendor-glance select', 'hbg'); await page.fill('#vendor-glance input[type=number]', '8'); await page.waitForTimeout(200);
  const gl = await page.innerText('#vendor-glance [role=status]');
  ok(/Group it/.test(gl) && /\$150 minimum/.test(gl), 'Will this order go: $8 at Hachette says group it to the $150 minimum (' + gl.slice(0, 90) + ')');
  if (OUT) await page.locator('#vendor-glance').screenshot({ path: path.join(OUT, 'buybudget-vendors-phone.png') });
  ok(/to debt this month/.test(t) && /debt gone/.test(t) && /Shopify Capital/.test(t) && /25% of sales/.test(t), 'debt first: Shopify Capital found, its 25% share of sales set by itself, a debt-free date shows');
  ok(/Cash on hand by bill dates/.test(t) && /Faire invoice/.test(t) && /Cash after/.test(t), 'cash on hand by bill dates lists the Faire invoice with the cash after it');
  const dfBefore = await page.evaluate(() => [...document.querySelectorAll('.stat span')].find(x => /debt gone/.test(x.textContent)).previousSibling.textContent);
  await page.locator('input[aria-label="Extra paid toward debt"]').fill('1000'); await page.waitForTimeout(300);
  const dfAfter = await page.evaluate(() => [...document.querySelectorAll('.stat span')].find(x => /debt gone/.test(x.textContent)).previousSibling.textContent);
  ok(dfBefore !== dfAfter, 'the debt slider moves the debt-free date at once (' + dfBefore + ' -> ' + dfAfter + ')');
  await page.fill('input[aria-label="What the order was"]', 'Manga order'); await page.fill('input[aria-label="Order amount, dollars"]', '1950');
  const freeB = await page.evaluate(() => document.querySelector('.stat.good b').textContent);
  await page.click('button:has-text("Add an order")'); await page.waitForTimeout(300);
  t = await txt();
  ok(/Manga order: \$1,950/.test(t) && /Spent or promised on stock this month: \$1,950/.test(t), 'a $1,950 order placed outside the app is added to this month\'s spending (' + freeB + ' new-book money before)');
  await page.click('button:has-text("Remove")'); await page.locator('input[aria-label="Extra paid toward debt"]').fill('0'); await page.waitForTimeout(300);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'buybudget-0-debt-phone.png'), fullPage: true });
  t = await txt();
  ok(/Break-even/.test(t) && /If it doesn't sell/.test(t) && /Taxes/.test(t), 'hidden effects of the free money show');
  const before = await page.evaluate(() => document.querySelector('.stat.good b').textContent);
  await page.locator('input[aria-label="Share of what you kept that goes into growing"]').fill('50'); await page.waitForTimeout(300);
  const after = await page.evaluate(() => document.querySelector('.stat.good b').textContent);
  ok(before !== after, 'moving the growth slider changes the free money (' + before + ' -> ' + after + ')');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'buybudget-1-phone.png'), fullPage: true });
  await page.click('button:has-text("Put ticked restock on the running order list")'); await page.waitForTimeout(500);
  const q = await page.evaluate(() => SSListOrder.ui.Q().filter(x => x.src === 'Restock').map(x => x.title + ' x' + x.qty));
  ok(q.length >= 2 && /#\/tobuy/.test(await page.evaluate(() => location.hash)), 'ticked restock goes on the running order list (' + q.join(', ') + ')');
  t = await txt();
  const chs = await page.evaluate(() => SSListOrder.ui.Q().map(x => x.ch).join(','));
  ok(/free shipping at/.test(t), 'the running order list shows the free-shipping line for the vendor (' + chs + ')');
  await page.evaluate(() => { location.hash = '#/buybudget'; }); await page.waitForSelector('text=This month\'s buying money');
  t = await txt();
  ok(/On the running order list/.test(t), 'opening it again shows those lines as already on the list (not added twice)');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'buybudget-2-after-phone.png'), fullPage: true });
  await page.evaluate(() => { SSApp.state().tier = 'lead'; SSApp.save(true); location.hash = '#/home'; location.hash = '#/buybudget'; }); await page.waitForTimeout(400);
  ok(!/Put back what sold/.test(await txt()), 'a shift lead doesn\'t see the buying money');
  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
