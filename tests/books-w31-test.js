// Run: node tests/books-w31-test.js [screenshot folder]
// Fixw31 (anchor 19: a02 PAYING-BLOCKER, a03): typed money boxes that never lose a number, round 2.
// Root cause found: the barcode-scanner check (scan.js) read fast keys typed into one box and then the next as one
// barcode, and put the first box back the way it was (empty), after it had saved. Tax year then kept that empty box as
// "not saved yet" and saved it over the real number on the next reload. A driver typing "155000" + Tab at full speed
// was a "scan" too, so Stock on hand and the loan amount went back.
//   1. Tax year > Sales by month: 15 boxes typed at full speed with $ and commas, 0-200 ms gaps, Tab / Enter / a tap,
//      sync redraws landing, then a reload at once: every number is saved and shown. Boxes say "✓ Saved", the Total row
//      is refigured in place (the table is not drawn again while you type), a real barcode still counts as a scan.
//   2. Get loan-ready: "$30,000" in the amount, "155000" in Stock on hand, both kept; a stock count that changes last
//      year's profit asks first ("profit for 2025 goes from $X to $Y"), and Cancel keeps it for the loan papers only.
//   3. Weekly summary: one "Save hours" saves every typed box (Tasha's 8 h was thrown away)
//   4. those hours go on the days with sales, never before opening day, and make no drawer-count to-do.
const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  let dialogs = [], answer = true;
  page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null;
  const ready = () => page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && window.SSShifts && SSApp.daySales && SSApp.books, null, { timeout: 30000 });
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
  const base = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); SSShifts.ensure(); SSApp.save(true); return JSON.stringify(Object.assign({}, localStorage)); });
  // a Wisconsin store opened Apr 12, 2025, no register, nothing typed for 2025 yet (or `months` typed)
  const fresh = async (hash, months) => {
    await page.goto('https://shop.test/shop-steady/privacy.html');
    await page.evaluate(s => { localStorage.clear(); sessionStorage.clear(); Object.entries(JSON.parse(s)).forEach(([k, v]) => localStorage.setItem(k, v)); }, base);
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
    await page.evaluate(async months => { const S = SSApp.state(); S.tier = 'owner'; S.site = 'main';
      await SSApp.facts.set('business.state', 'wisconsin');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-12' }); S.booksYear = 2025; S.booksYearAt = Date.now(); S.booksSite = 'main'; S.loanready = {};
      const ms = (l, v) => Object.fromEntries(l.map(m => ['2025-' + m, v])), l = ['04', '05', '06', '07', '08', '09', '10', '11', '12'];
      await SSApp.books.DB.saveYear(2025, months ? { salesTypedBy: { main: ms(l, 30000) }, stockTypedBy: { main: ms(l, 15000) }, rentTypedBy: { main: ms(l, 2500) } } : {});
      SSApp.save(true); }, !!months);
    await page.goto('https://shop.test/shop-steady/app/?demo' + hash); await ready();
  };
  const year = () => page.evaluate(() => SSApp.books.DB.year(2025));

  // ---------- 1. Tax year > Sales by month ----------
  const labels = ['Sales typed for', 'Stock bought for', 'Rent for', 'Payroll for', 'Other bills for'], KEY = { salesTypedBy: 0, stockTypedBy: 1, rentTypedBy: 2, payTypedBy: 3, billsTypedBy: 4 };
  for (const [name, td, fmt, sync] of [['typed at full speed with $ and commas', 0, true, true], ['typed at 30 ms a key, plain numbers', 30, false, false]]) {
    await fresh('#/books');
    const box = l => page.locator(`#salesbymonth input[aria-label="${l}"]`).first();
    await box('Sales typed for Apr').waitFor({ timeout: 20000 });
    if (sync) await page.evaluate(() => { window.__sync = setInterval(() => { SSApp.keepTyped = true; SSApp.route(); }, 700); });
    await page.evaluate(() => { document.getElementById('salesbymonth').querySelector('table').__mine = 1; });
    const want = {}; let i = 0, sameTable = true;
    for (const mo of ['Apr', 'May', 'Jun']) for (const l of labels) {
      const n = 1000 + ++i * 7;
      await box(l + ' ' + mo).click();
      await page.keyboard.type(fmt ? '$' + n.toLocaleString('en-US') : String(n), { delay: td });
      want[l + ' ' + mo] = n;
      const r = i === 15 ? 2 : i % 3; // the last box is left as it is, then the page reloads
      if (r === 0) await page.keyboard.press('Tab'); else if (r === 1) await page.keyboard.press('Enter');
      if (i === 6) { await page.waitForTimeout(900); sameTable = sameTable && await page.evaluate(() => !!(document.querySelector('#salesbymonth table') || {}).__mine); }
      await page.waitForTimeout((i * 37) % 200);
    }
    if (i === 15 && name.startsWith('typed at 30')) {
      await page.waitForTimeout(800);
      const t = await page.evaluate(() => ({ saved: [...document.querySelectorAll('#salesbymonth .monthsave')].filter(x => x.textContent === '✓ Saved').length,
        tot: (document.querySelector('#salesbymonth tr.bktotal td[data-tot="typed"]') || {}).textContent }));
      ok(t.saved >= 14, '1. ' + name + ': boxes say "✓ Saved" (' + t.saved + ')');
      ok(t.tot === '$3,126.00', '1. ' + name + ': the Total row is refigured in place while typing (' + t.tot + ')');
      ok(sameTable, '1. ' + name + ': the table is not drawn again while the person types down it');
    }
    await page.reload(); await ready();
    await box('Sales typed for Apr').waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const Y = await year(), lost = [];
    for (const k of Object.keys(want)) {
      const [l, mo] = [k.slice(0, k.lastIndexOf(' ')), k.slice(k.lastIndexOf(' ') + 1)], mk = '2025-' + { Apr: '04', May: '05', Jun: '06' }[mo];
      const key = Object.keys(KEY).find(x => labels[KEY[x]] === l), saved = ((Y[key] || {}).main || {})[mk];
      const shown = +String(await box(k).inputValue()).replace(/[$,]/g, '');
      if (saved !== want[k] || shown !== want[k]) lost.push(k + ': saved ' + saved + ', shown ' + shown);
    }
    ok(!lost.length, '1. ' + name + ', then a reload: all 15 numbers saved and shown' + (lost.length ? ' (lost: ' + lost.join('; ') + ')' : ''));
    if (name.startsWith('typed at full')) await shot('books-w31-months');
  }
  // a real barcode (13 digits, all at once, then Enter) in a money box is still a scan: the box is not filled with it
  {
    const bx = page.locator('#salesbymonth input[aria-label="Sales typed for Jul"]').first();
    await bx.click(); await page.keyboard.type('9780306406157', { delay: 0 }); await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    ok((await bx.inputValue()) === '', '1. a 13-digit barcode scanned into a money box is still taken as a scan, not an amount');
    await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelectorAll('.scanpanel, dialog[open]').forEach(x => x.remove && x.remove()));
  }

  // ---------- 2. Get loan-ready ----------
  const lr = async () => { await fresh('#/loanready', true);
    await page.locator('input[aria-label="Amount in dollars"]').waitFor({ timeout: 20000 }); await page.waitForTimeout(1500);
    await page.evaluate(() => { const d = [...document.querySelectorAll('main details')].find(x => /4\. Your numbers/.test(x.querySelector('summary').innerText)); if (d) d.open = true; }); };
  await lr();
  dialogs = []; answer = true;
  const amt = page.locator('input[aria-label="Amount in dollars"]').first(), inv = page.locator('input[aria-label="Stock on hand at cost"]').first();
  await amt.click(); await page.keyboard.press('Control+A'); await page.keyboard.type('$30,000', { delay: 0 }); await page.keyboard.press('Tab');
  await inv.click(); await page.keyboard.type('155000', { delay: 0 }); await page.keyboard.press('Tab');
  await page.waitForTimeout(2500);
  ok(dialogs.some(d => /This also sets your Dec 31, 2025 stock count on Tax year: profit for 2025 goes from \$112,500 to \$267,500/.test(d) && /keep it for the loan papers only/.test(d)),
    '2. before last year\'s profit changes it asks, with both figures (' + (dialogs[0] || 'no question').split('\n')[0] + ')');
  await shot('books-w31-loan');
  await page.reload(); await ready(); await page.waitForTimeout(2000);
  let got = await page.evaluate(async () => ({ amount: SSApp.state().loanready.main.amount, endInv: (await SSApp.books.DB.year(2025)).endInv }));
  ok(got.amount === 30000 && got.endInv === 155000, '2. "$30,000" and 155000 typed at full speed are both kept after a reload (' + JSON.stringify(got) + ')');
  await page.evaluate(() => { const d = [...document.querySelectorAll('main details')].find(x => /4\. Your numbers/.test(x.querySelector('summary').innerText)); if (d) d.open = true; });
  ok((await inv.inputValue()) === '155000', '2. the saved stock count stays in its box (it looked empty before)');
  // Cancel: for the loan papers only, Tax year unchanged
  await lr(); dialogs = []; answer = false;
  await inv.click(); await page.keyboard.type('60000', { delay: 20 }); await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);
  got = await page.evaluate(async () => ({ over: SSApp.state().loanready.main.over.inv, endInv: (await SSApp.books.DB.year(2025)).endInv }));
  ok(dialogs.length === 1 && got.over === 60000 && got.endInv == null && /Kept for the loan papers only/.test(await toasts()), '2. Cancel keeps it for the loan papers only; Tax year is not changed (' + JSON.stringify(got) + ')');
  answer = true;

  // ---------- 3, 4. Weekly summary: type their hours ----------
  await page.goto('https://shop.test/shop-steady/privacy.html');
  await page.evaluate(s => { localStorage.clear(); sessionStorage.clear(); Object.entries(JSON.parse(s)).forEach(([k, v]) => localStorage.setItem(k, v)); }, base);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
  await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.tier = 'owner';
    S.tax = Object.assign({}, S.tax, { opened: '2026-12-28' }); // opened today, Monday Dec 28; the week starts Sunday Dec 27
    S.cashflow = S.cashflow || {}; S.cashflow[site] = { days: { '2026-12-28': { total: 770, tax: 12.04 } } };
    S.exp = []; S.shifts.punches[site] = []; S.shifts.sched[site] = []; S.till = {};
    S.shifts.team[site] = [{ id: 'w31a', n: 'Jenna', tier: 'staff' }, { id: 'w31b', n: 'Tasha', tier: 'staff' }];
    S.pay = { people: { w31a: { rate: 16 }, w31b: { rate: 17 } } }; SSApp.save(true); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/week/2026-12-27'); await ready();
  await page.locator('main .weekhrsbox summary').waitFor({ timeout: 20000 });
  await page.locator('main .weekhrsbox summary').click();
  ok(await page.locator('main .weekhrsbox button', { hasText: /^Save hours$/ }).count() === 1, '3. one "Save hours" button for everyone');
  await page.locator('main input[aria-label="Hours Jenna worked that week"]').fill('8');
  await page.locator('main input[aria-label="Hours Tasha worked that week"]').fill('8');
  await shot('books-w31-hours');
  await page.locator('main .weekhrsbox button', { hasText: /^Save hours$/ }).click(); await page.waitForTimeout(800);
  const pu = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].map(p => ({ who: p.who, d: p.in.slice(0, 10), m: (new Date(p.out) - new Date(p.in)) / 60000, wk: !!p.typedWk })); });
  ok(['Jenna', 'Tasha'].every(n => pu.filter(p => p.who === n).reduce((a, p) => a + p.m, 0) === 480), '3. both people\'s 8 h are saved by the one Save (' + JSON.stringify(pu) + ')');
  ok(pu.length && pu.every(p => p.d === '2026-12-28' && p.wk), '4. the hours go on the day with sales (Dec 28), never Sun Dec 27 before opening day');
  ok(/Saved: (8 h for Jenna, 8 h for Tasha|Jenna 8 h, Tasha 8 h)/.test(await toasts()), '3. the message names both');
  // the next day: hours typed for the week never make "Drawer: … worked, no count"
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site].forEach(p => { p.in = p.in.replace('2026-12-28', '2026-12-27'); p.out = p.out.replace('2026-12-28', '2026-12-27'); }); S.tax.opened = '2026-12-27'; S.cashflow[S.site].days = { '2026-12-27': { total: 770, tax: 12.04 } }; SSApp.save(true); });
  const miss = await page.evaluate(() => SSApp.tillMissedCounts ? SSApp.tillMissedCounts() : null);
  ok(Array.isArray(miss) && !miss.some(x => x.who.length), '4. typed weekly hours make no drawer-count to-do (' + JSON.stringify(miss) + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
