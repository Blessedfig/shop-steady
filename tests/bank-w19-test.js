// Run: node tests/bank-w19-test.js [screenshot folder]
// Round 19 (anchor 8, a02, a05, a06, a07): loan papers a banker accepts, and one calm "before the app" question. Demo
// app on Dec 27, 2026, no Shopify; a store that opened Apr 12, 2025, with 9 months of 2025 sales and nothing recorded paid:
//   1. Every link on Get loan-ready and the lender package opens a real screen ("Fill the bare minimum in Household
//      money" went to Today); in-page links scroll to a box that is there
//   2. The balance sheet is dated today by default; the year-end date asks for that day's cash and debts (saved in
//      loanready), red until typed, and printing first asks
//   3. Household coverage counts the Tax year income tax estimate, not "$0 income-tax set-aside"
//   4. Household money: a new line keeps its name after a reload, asks "Business or home?", and Store rent is ready-made
//   5. Estimated tax: one small table (due | estimate | paid | still owed), no "all four payments" sentence
//   6. Money: one question first ("Did you file and pay your taxes before…"), Yes / Some / No; No shows the past-due
//      line, which names its parts and adds up to them; "Mark them paid" opens the checkboxes
//   7. The sales tax "I paid it" buttons name their period
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };
const num = s => +String(s).replace(/[^\d.-]/g, '');

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-27T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  let acceptNext = false; // w23: Save with nothing typed asks "Save all N as not paid?" first
  page.on('dialog', d => { dialogs.push(d.message()); if (acceptNext) { acceptNext = false; d.accept(); } else d.dismiss(); });
  const boot = async () => { await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.household, null, { timeout: 20000 }); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); await page.evaluate(() => document.querySelectorAll('details.taxcatch').forEach(d => (d.open = true))); }; // ownmoney-w21: the catch-up card is folded
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  const months = JSON.stringify(['04', '05', '06', '07', '08', '09', '10', '11', '12']);
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { bank: 20000, days: { '2026-12-26': { total: 500, tax: 25 } } };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-12' }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    S.duties = S.duties || {}; S.duties[S.site] = { a: { salesTax: 'quarter' } };
    S.household = { costs: [] };
    S.loanready = { [S.site]: { noPay: true, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true } } };
    S.booksSite = S.site; delete S.booksYear; SSApp.save(true); });
  await setYear(2025, clean + "const ms = " + months + "; Y.salesTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 30000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 15000])) }; Y.rentTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 2000])) }; Y.endInv = 48000;");
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11'].map(m => ['2026-' + m, 20000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11'].map(m => ['2026-' + m, 9000])) }; Y.rentTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11'].map(m => ['2026-' + m, 2000])) };");

  // ---------- 1. every link on Get loan-ready and the lender package opens a real screen ----------
  const links = async () => page.evaluate(() => [...document.querySelectorAll('main a[href^="#"]')].map(a => ({ href: a.getAttribute('href'), t: a.textContent.trim().slice(0, 60), box: a.getAttribute('href')[1] !== '/' && !!document.querySelector(a.getAttribute('href')) })));
  await go('#/loanready', 3500);
  const lrLinks = await links();
  await go('#/loanpack', 3500);
  const pkLinks = await links();
  const all = lrLinks.concat(pkLinks);
  const bare = all.filter(x => x.href[1] !== '/' && !x.box);
  ok(all.length > 5 && !bare.length, 'no link points to a box that is not there (' + all.length + ' links' + (bare.length ? '; bad: ' + bare.map(x => x.href + ' ' + x.t).join(', ') : '') + ')');
  const routes = [...new Set(all.filter(x => x.href[1] === '/').map(x => x.href.split('?')[0]))];
  const dead = [];
  for (const r of routes) {
    await go(r, 1200);
    const res = await page.evaluate(() => ({ h: location.hash, t: (document.querySelector('main .view') || {}).innerText || '' }));
    const want = r.match(/^#\/([a-z]+)/)[1];
    if (!res.h.startsWith('#/' + want) || res.t.trim().length < 20 || /Loading this screen/.test(res.t)) dead.push(r + ' -> ' + res.h);
  }
  ok(routes.length > 3 && !dead.length, 'each screen linked from Get loan-ready and the package opens and shows something (' + routes.join(' ') + (dead.length ? '; dead: ' + dead.join(', ') : '') + ')');
  await go('#/loanready', 3500);
  const fill = page.locator('main a:has-text("ill the bare minimum in Household money")').first();
  ok(await fill.count() === 1 && await fill.getAttribute('href') === '#/household', '"Fill the bare minimum in Household money" points to #/household');
  await fill.click(); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => location.hash) === '#/household' && /Household money/.test(await page.locator('main h1').first().innerText()), 'tapping it opens Household money, not Today');
  await go('#/loanready', 3500);
  const pfsLink = page.locator('main a:visible:has-text("type it in Your personal statement")').first();
  if (await pfsLink.count()) { await pfsLink.click(); await page.waitForTimeout(800);
    ok(await page.evaluate(() => location.hash) === '#/loanready' && await page.locator('#lr-pfs').evaluate(d => d.open), '"type it in Your personal statement" opens that box on the same screen');
  } else ok(false, 'the "type it in Your personal statement" link');

  // ---------- 2. balance sheet date ----------
  await go('#/loanpack', 3500);
  let pk = await page.locator('.lr-pack').innerText();
  ok(/4\. Balance sheet, Dec 27, 2026/.test(pk) && !/today's figures/.test(pk), 'balance sheet dated today by default');
  ok(/Cash in bank\s+\$20,000/.test(pk), 'today: cash is today\'s bank balance');
  await page.selectOption('select[aria-label="Balance sheet date"]', 'end'); await page.waitForTimeout(600);
  pk = await page.locator('.lr-pack').innerText();
  const need = page.locator('.lr-bsneed');
  ok(/4\. Balance sheet, Dec 31, 2025/.test(pk) && await need.count() === 1 && /Type your Dec 31 cash and debts/.test(await need.innerText()), 'year-end picked: red "Type your Dec 31 cash and debts"');
  ok(/Cash in bank\s+not entered/.test(pk) && /Debts owed[^\n]*\s+not entered/.test(pk) && !/\$20,000/.test(pk.split('4. Balance sheet')[1].split('5. Debt')[0]), 'today\'s cash is not printed on the Dec 31 sheet');
  dialogs.length = 0;
  await page.locator('button:has-text("Print or save as PDF")').click(); await page.waitForTimeout(400);
  // w34: with tax not answered, "Paid, still owed, or don't know?" comes first; its "Print now" then asks about Dec 31
  const pnow = page.locator('.lr-ncask:visible button:has-text("Print now")');
  if (await pnow.count()) { await pnow.click(); await page.waitForTimeout(400); }
  ok(dialogs.length === 1 && /not typed yet/.test(dialogs[0]), 'Print asks first while they are missing (' + dialogs[0] + ')');
  await page.fill('input[aria-label="Cash in the bank on Dec 31, 2025"]', '15000'); await page.locator('input[aria-label="Cash in the bank on Dec 31, 2025"]').dispatchEvent('change'); await page.waitForTimeout(300);
  await page.fill('input[aria-label="Debts owed on Dec 31, 2025"]', '4000'); await page.locator('input[aria-label="Debts owed on Dec 31, 2025"]').dispatchEvent('change'); await page.waitForTimeout(500);
  pk = await page.locator('.lr-pack').innerText();
  ok(/Cash in bank\s+\$15,000/.test(pk) && /Debts owed[^\n]*\s+\$4,000/.test(pk) && await page.locator('.lr-bsneed').count() === 0, 'typed: the Dec 31 cash and debts are used, the red line goes');
  const saved = await page.evaluate(() => { const m = SSApp.state().loanready[SSApp.state().site]; return { at: m.bsAt, e: m.bsEnd }; });
  ok(saved.at === 'end' && saved.e && saved.e.cash === 15000 && saved.e.debts === 4000 && saved.e.at === '2025-12-31', 'saved in loanready (' + JSON.stringify(saved) + ')');
  ok(await page.evaluate(() => !('bsEnd' in (SSApp.state().tax || {}))), 'nothing of it in S().tax');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'bank-w19-pack.png'), fullPage: true });
  await page.evaluate(() => { const m = SSApp.state().loanready[SSApp.state().site]; m.bsAt = 'today'; SSApp.save(true); });

  // ---------- 3. household coverage counts the Tax year income tax estimate ----------
  await page.evaluate(() => { SSApp.state().household = { costs: [{ id: 'h1', t: 'Food and gas', amt: 1500, per: 'month', who: 'me', side: 'home' }], incomes: [], taxMonth: 0 }; SSApp.save(true); });
  await go('#/loanready', 3500);
  const liv = await page.locator('.lr-living').first().innerText().catch(() => '');
  const want = await page.evaluate(async () => { const N = await SSApp.capital.storeNumbers(); const rate = N.c ? N.c.rate : SSApp.books.defaultRate(); return Math.round(Math.max(0, N.profit * (N.part || 1)) * rate); });
  // w23 (loan-w23): the tax is its own line taken off the cash flow; the household figure is the bare minimum
  const tout = await page.locator('.lr-taxout').first().innerText().catch(() => '');
  const m3 = tout.match(/about \$([\d,]+) a year of estimated income tax/);
  ok(m3 && want > 0 && Math.abs(num(m3[1]) - want) <= 1, 'coverage takes off the Tax year estimate: ' + (m3 ? m3[0] : tout.slice(0, 160)) + ' (want ' + want + ')');
  ok(/\$18,000 a year from Household money/.test(liv), 'the yearly household figure is the bare minimum');

  // ---------- 4. Household money: new lines ----------
  await page.evaluate(() => { const S = SSApp.state(); S.household = { costs: [], tab: 'basics' }; SSApp.save(true); });
  await go('#/household', 2000);
  await page.locator('button:has-text("Start with the usual list")').click(); await page.waitForTimeout(800);
  const rent = await page.evaluate(() => SSApp.state().household.costs.find(x => x.t === 'Store rent'));
  ok(rent && rent.side === 'biz', 'the usual list has Store rent, on the business side');
  await page.locator('button:has-text("+ Add a line")').first().click();
  const ask = page.locator('.hhside');
  ok(await ask.count() === 1 && /Business or home\?/.test(await ask.innerText()), '+ Add a line asks "Business or home?"');
  if (await ask.count()) await ask.locator('button:has-text("Business")').click(); await page.waitForTimeout(300);
  const whatBoxes = page.locator('main input[aria-label="What"]');
  const last = whatBoxes.last();
  // the bot typed and reloaded before leaving the box: no change event ever fired, so nothing was saved
  const amtBox = page.locator('main input[type=number]').last(); await amtBox.focus(); await page.keyboard.type('120');
  await last.focus(); await page.keyboard.type('Shop lights');
  await page.reload(); await boot(); await page.waitForTimeout(800);
  const kept = await page.evaluate(() => SSApp.state().household.costs.filter(x => x.t === 'Shop lights'));
  ok(kept.length === 1 && kept[0].amt === 120 && kept[0].side === 'biz', 'a new line keeps its name and amount after a reload, on the side picked (' + JSON.stringify(kept) + ')');
  ok(/Shop lights/.test(await page.locator('main').innerText().catch(() => '')) || await page.locator('main input[value="Shop lights"]').count() === 1, 'and it shows again');
  await page.evaluate(() => { const S = SSApp.state(); S.household.costs = S.household.costs.filter(x => x.t !== 'Store rent'); SSApp.save(true); });
  await go('#/household', 1500);
  await page.locator('button:has-text("+ Add a line")').first().click();
  await page.locator('.hhside button:has-text("+ Store rent")').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().household.costs.some(x => x.t === 'Store rent' && x.side === 'biz')), '"+ Store rent" adds it on the business side');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'bank-w19-household.png'), fullPage: true });

  // ---------- 6. Money: one calm question first (fixw29, anchor 17: one row per year) ----------
  await go('#/money', 3500);
  const card = page.locator('.catchtop .yrask');
  await card.waitFor({ timeout: 8000 }).catch(() => {});
  const ct = (await card.innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/Were your past taxes filed and paid\?/.test(ct) && /Yes, all of 2025/.test(ct) && /Some/.test(ct) && /Not yet/.test(ct), 'Money: one question card with Yes, all of 2025 / Some / Not yet');
  ok(/Did you file and pay 2025's taxes\? \d+ sales tax quarters? and \d+ estimated income tax payments?\./.test(ct), 'it covers sales tax and estimated income tax together (' + ct.slice(0, 220) + ')');
  ok(await page.locator('.stpastdue').count() === 0 && !/Late fees grow/.test(await page.locator('main').innerText()), 'no alarm line and no "Late fees grow" before the answer');
  if (OUT) await card.screenshot({ path: path.join(OUT, 'bank-w19-ask.png') });
  // Some: one list for the year, sales tax and estimated tax
  await card.locator('.yrrow[data-y="2025"] button:has-text("Some")').click(); await page.waitForTimeout(400);
  ok(/Sales tax Q\d 2025/.test(await card.locator('.yrrow[data-y="2025"] .yrsome').innerText()) && /Estimated income tax Q\d 2025/.test(await card.locator('.yrrow[data-y="2025"] .yrsome').innerText()), 'Some lists the sales tax periods and the estimated payments');
  // Not yet: the past-due line
  for (let i = 0; i < 3; i++) {
    const nb = page.locator('.catchtop .yrrow button:has-text("Not yet")').first();
    if (!(await nb.count())) break;
    await nb.click(); await page.waitForTimeout(2500);
  }
  const late = page.locator('.stpastdue');
  const lt = await late.innerText().catch(() => '');
  // fixw32 (a02): all answered Not paid: plainly past due, and what to do
  ok(/(If these weren't paid, they're past due: about \$[\d,]+\. Late fees grow every month|^Past due: about \$[\d,]+\. File and pay now; penalties grow)\./.test(lt), 'Not yet: the past-due line, with late fees (' + lt.split('\n')[0] + ')');
  ok(/2025 income tax still owed \(\d+ estimated payments? not recorded\)/.test(lt) && /Sales tax: \d+ periods? not marked paid/.test(lt), 'it names what it covers');
  const parts = await late.locator('.lateparts li').allInnerTexts();
  const sum = parts.reduce((a, x) => a + num(x.split(': ').pop()), 0), tot = num(lt.match(/past due: about (\$[\d,]+)/i)[1]);
  ok(parts.length >= 2 && sum === tot, 'the total equals the listed parts (' + parts.join(' + ') + ' = ' + tot + ')');
  const owed = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return o.lateAmt; });
  ok(Math.abs(num(parts.find(x => /Sales tax/.test(x)).split(': ').pop()) - owed) <= 1, 'the sales tax part matches the set-aside\'s "from earlier periods" (' + owed + ')');
  await late.locator('a:has-text("Mark them paid")').click(); await page.waitForTimeout(400);
  ok(await late.locator('.stpick input[type=checkbox]').count() > 0 && await late.locator('.esttick input[type=checkbox]').count() > 0, '"Mark them paid" opens those checkboxes');
  if (OUT) await late.screenshot({ path: path.join(OUT, 'bank-w19-late.png') });
  // Yes: kept with the owner's duties, no amount made up
  await page.evaluate(() => { const S = SSApp.state(), d = S.duties[S.site]; delete d.yrPaid; delete d.taxBefore; delete d.stAsked; d.stPaid = []; S.payroll.est = []; S.payroll.estNo = []; SSApp.save(true); });
  await go('#/money', 3500);
  for (let i = 0; i < 3; i++) {
    const yb = page.locator('.catchtop .yrrow button:has-text("Yes, all of")').first();
    if (!(await yb.count())) break;
    await yb.click();
    // fixw37 (a05): this year's Yes shows the estimate boxes first (fixw39: empty); Save records what the boxes say
    const ys = page.locator('.catchtop button.yessave');
    if (await ys.count()) await ys.first().click();
    await page.waitForTimeout(2500);
  }
  const yes = await page.evaluate(() => { const S = SSApp.state(), d = S.duties[S.site]; return { ans: Object.keys(d.yrPaid || {}), amts: (d.stPaid || []).map(x => x.amt), est: S.payroll.est.map(x => x.amt + ':' + !!x.noAmt), tax: JSON.stringify(S.tax) }; });
  ok(yes.ans.length > 0 && yes.amts.every(a => a == null) && yes.est.every(x => /:true$/.test(x)), 'Yes marks them paid, empty boxes "amount not entered" (fixw39), none made up silently (' + JSON.stringify(Object.assign({}, yes, { tax: undefined })) + ')');
  ok(!/yrPaid|taxBefore|stPaid/.test(yes.tax), 'the answer is kept with the owner\'s duties, not S().tax');
  ok(await page.locator('.catchtop .yrask').count() === 0 && await page.locator('.stpastdue').count() === 0, 'after Yes: no question and no past-due line');

  // ---------- 7. "I paid it" names its period ----------
  await page.evaluate(() => { const S = SSApp.state(), d = S.duties[S.site]; d.stPaid = d.stPaid.slice(1); SSApp.save(true); });
  await go('#/money', 3500);
  // w24: the button itself names the period now (screen readers read the same text)
  const lab = await page.locator('.stlist button, .stnext button').filter({ hasText: /^I paid / }).first().textContent().catch(() => '');
  ok(/^I paid Q\d \d{4}$/.test(lab || ''), '"I paid it" names the period (' + lab + ')');

  // ---------- 5. estimated tax: one small table ----------
  const tb = page.locator('.taxblock .esttable').first();
  await tb.waitFor({ timeout: 5000 }).catch(() => {});
  const rows = await tb.locator('tbody tr').allInnerTexts().catch(() => []);
  // anchor 15 (a05): the next payment's own IRS / state line (.estsplit) is asked for; the old all-four sentence is not
  const blk = await page.locator('.taxblock').first().evaluate(e => { const c = e.cloneNode(true); c.querySelectorAll('.estsplit').forEach(x => x.remove()); return c.innerText || c.textContent; }).catch(() => '');
  ok(rows.length === 4 && /Due\s*Estimate\s*IRS paid\s*WI paid\s*(Not split\s*)?Still owed/.test(await tb.locator('thead').textContent()), 'Money: a table, one row for each 2026 payment (' + rows.length + ')');
  ok(!/all four payments/.test(blk) && !/IRS about/.test(blk), 'no "all four payments… IRS about" sentence');
  ok(rows.every(r => { const c2 = r.split('\t').map(x => x.trim()); const pd = i => (/—/.test(c2[i]) ? 0 : num(c2[i])); const L = c2.length - 1; let paid = 0; for (let i = 2; i < L; i++) paid += pd(i); return Math.abs(num(c2[1]) - paid - num(c2[L])) <= 1 || num(c2[L]) === 0; }), 'each row: estimate − IRS paid − state paid (− not split, anchor 14) = still owed (' + rows.join(' | ').replace(/\t/g, ' ') + ')');
  const est = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return d.quarters.map(x => x.suggest); });
  ok(rows.length === 4 && rows.every((r, i) => num(r.split('\t')[1]) === est[i]), 'the estimates are the same shares the app already works out (' + est + ')');
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 3500);
  const by = page.locator('main .esttable').first();
  const r25 = await by.locator('tbody tr').allInnerTexts().catch(() => []);
  ok(r25.length === 3, 'Tax year 2025 (opened Apr 12): a row only for the 3 payments that apply (' + r25.length + ')');
  if (OUT) await page.locator('main .esttable').first().screenshot({ path: path.join(OUT, 'bank-w19-esttable.png') }).catch(() => {});

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
