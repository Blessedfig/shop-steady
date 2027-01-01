// Dec 27 anchor 7 playtests (a05, a06, a07): close the month, and find drawer counts.
//   1. Money > Last month: a "Close November" card (owner only): days with no sales (from the opening day, "Closed
//      that day" marks one), usual bills not logged ("Not this month"), pay runs and missed clock-outs, stock not paid,
//      the month's numbers, then "Close November" (duties[site].closed, never S().tax)
//   2. Closed: "Closed <day> by <name>", the download, "Reopen November"; a sales or expense date in November warns
//   3. Ask: "close last month" points to the card; the owner's "drawer counts this week" opens Drawer counts
//   4. Money > Cash: Drawer counts next to the Safe log
//   5. Drawer counts: saved counts first, missing days folded, a late count over the limit asks for a note, the Show
//      filter includes counts the person made, "that day's sales", a day with sales and nobody clocked in in both lists
// Run: node tests/close-w18-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T19:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.daySales && SSApp.daySales.showLast && SSApp.tillMissedCounts && window.SSJune, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();

  // ---------- the store: November with two days missing, usual bills, a pay run, an open clock-in, stock ----------
  await page.evaluate(() => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state(), site = S.site;
    S.register = S.register || {}; S.register.sites = S.register.sites || {}; S.register.sites[site] = Object.assign(S.register.sites[site] || {}, { set: { kind: 'square' } });
    S.tax = Object.assign(S.tax || {}, { opened: '2026-11-10' });
    S.cashflow = S.cashflow || {}; S.cashflow[site] = S.cashflow[site] || {};
    const days = {};
    for (let d = 10; d <= 30; d++) if (d !== 12 && d !== 20) days['2026-11-' + d] = { total: 300, cash: 100, card: 200, tax: 15, at: '2026-11-30T20:00:00Z' };
    for (let d = 1; d <= 26; d++) days['2026-12-' + String(d).padStart(2, '0')] = { total: 250, cash: 90, card: 160, tax: 12, at: '2026-12-26T20:00:00Z' };
    S.cashflow[site].days = days;
    S.cashflow[site].accounts = [];
    S.exp = (S.exp || []).filter(x => x.site !== site).concat([
      { id: 'w18a', site, date: '2026-09-01', cat: 'Rent or mortgage', amt: 1200, payee: 'Landlord', note: '' },
      { id: 'w18b', site, date: '2026-09-15', cat: 'Utilities', amt: 140, payee: 'Power co', note: '' },
      { id: 'w18c', site, date: '2026-10-01', cat: 'Rent or mortgage', amt: 1200, payee: 'Landlord', note: '' },
      { id: 'w18d', site, date: '2026-10-15', cat: 'Utilities', amt: 150, payee: 'Power co', note: '' },
      { id: 'w18e', site, date: '2026-11-01', cat: 'Rent or mortgage', amt: 1200, payee: 'Landlord', note: '' },
    ]);
    S.payroll = S.payroll || {}; S.payroll.runs = [{ id: 'run-w18', site, start: '2026-11-01', end: '2026-11-14', payday: '2026-11-20', rows: [{ id: 'x', n: 'Sam', gross: 500 }], status: 'paid' }];
    const T = S.shifts.team[site], sam = T.find(p => /^Sam/.test(p.n)), alex = T.find(p => /^Alex/.test(p.n));
    S.shifts.punches[site] = [
      { id: 'w18open', pid: sam.id, who: sam.n, in: new Date('2026-11-15T10:00:00').toISOString(), out: null, brk: 0, via: 'tablet' },
      { id: 'w18d23', pid: alex.id, who: alex.n, in: new Date('2026-12-23T10:00:00').toISOString(), out: new Date('2026-12-23T16:00:00').toISOString(), brk: 0, via: 'tablet' },
      { id: 'w18d24', pid: alex.id, who: alex.n, in: new Date('2026-12-24T10:00:00').toISOString(), out: new Date('2026-12-24T16:00:00').toISOString(), brk: 0, via: 'tablet' },
    ];
    S.shifts.closed = {};
    S.receiving = [{ id: 'sh-w18', site, ven: 'Main supplier', ref: 'INV-9', status: 'done', docDate: '2026-11-18', at: '2026-11-18T15:00:00Z', lines: [{ id: 'l1', t: 'A book', qty: 10, got: 10, cost: 8 }], charges: [] }];
    S.duties = {};
    S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.sites[site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [
      { id: 'ss1', site, who: alex.n, inAt: new Date('2026-12-24T10:00:00').toISOString(), inTotal: 150, inWant: 150, events: [], sales: 100, refunds: 0, outTotal: 250, expected: 250, diff: 0, closeAt: new Date('2026-12-24T16:00:00').toISOString(), closedBy: 'Jordan (sample)', left: 150, toSafe: 100 },
      { id: 'ss2', site, who: alex.n, inAt: new Date('2026-12-10T10:00:00').toISOString(), inTotal: 150, inWant: 150, events: [], sales: 100, refunds: 0, outTotal: 250, expected: 250, diff: 0, closeAt: new Date('2026-12-10T16:00:00').toISOString(), closedBy: alex.n, left: 150, toSafe: 100 },
    ] };
    SSApp.save(true);
  });

  // ---------- 1. the Close November card ----------
  await go('owner', '#/money', 1500);
  await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1800);
  const card = page.locator('main .monthclose');
  ok(await card.count() === 1 && /^Close November/.test(await card.locator('h2').innerText()), 'Money > Last month: a "Close November" card');
  let ct = await card.innerText();
  ok(/2 days with no sales typed/.test(ct) && /Thu, Nov 12/.test(ct) && /Fri, Nov 20/.test(ct) && !/Nov 9\b/.test(ct), 'the two days with no sales, none before the opening day (' + ct.split('\n').slice(2, 5).join(' / ') + ')');
  ok(await card.locator('.closedays a[href="#/sales/2026-11-20"]').count() === 1, '"Add sales" opens that day on Today\'s sales');
  ok(/Not logged for November:/.test(ct) && /Utilities \(logged in Oct, Sep\)/.test(ct) && !/Rent or mortgage \(logged/.test(ct), 'usual bills: "Utilities (logged in Oct, Sep)", rent is logged');
  ok(/Pay runs: 1, \$500\.00 gross\./.test(ct), 'pay runs: count and total');
  ok(/missing clock-out/.test(ct) && await card.locator('a[href="#/timesheets"]').count() === 1, 'the open clock-in from November, with Fix it on Timesheets');
  ok(/Stock checked in, not in Expenses: Main supplier \$80\.00/.test(ct), 'stock checked in but not paid');
  const salesIn = (await page.locator('main .thismonth .stat').first().innerText()).match(/\$[\d,.]+/)[0];
  ok(new RegExp('November: sales \\' + salesIn.replace(/\./, '\\.') + ', spent').test(ct), 'the month line uses the same Sales in as the card above (' + salesIn + ')');
  if (OUT) await card.screenshot({ path: path.join(OUT, 'w18-close-card.png') });

  await card.locator('.closedays li[data-day="2026-11-12"] button', { hasText: 'Closed that day' }).click(); await page.waitForTimeout(1500);
  ct = await page.locator('main .monthclose').innerText();
  ok(/1 day with no sales typed/.test(ct) && !/Nov 12/.test(ct) && await page.evaluate(() => { const S = SSApp.state(); return !!S.shifts.closed[S.site]['2026-11-12']; }), '"Closed that day" marks it on the Schedule\'s closed days and it leaves the list');
  await page.locator('main .monthclose .closebills button', { hasText: 'Not this month' }).click(); await page.waitForTimeout(1500);
  ct = await page.locator('main .monthclose').innerText();
  ok(!/Utilities \(logged/.test(ct) && await page.evaluate(() => { const S = SSApp.state(); return (S.duties[S.site].closeSkip['2026-11'] || []).includes('Utilities'); }), '"Not this month" ticks the bill off (owner-only duties)');

  // ---------- 2. close, warn, reopen ----------
  await page.locator('main .monthclose button.closebtn').click(); await page.waitForTimeout(1500);
  if (await page.locator('main .closeask button').count()) { await page.locator('main .closeask button', { hasText: 'Close anyway' }).click(); await page.waitForTimeout(1500); } // fixp11: checks not done ask first
  const saved = await page.evaluate(() => { const S = SSApp.state(); return { c: (S.duties[S.site].closed || {})['2026-11'], tax: JSON.stringify(S.tax || {}) }; });
  ok(saved.c && saved.c.month === '2026-11' && saved.c.at && 'by' in saved.c && !/closed/.test(saved.tax), 'Close November saves {month, at, by} in duties[site], nothing in S().tax');
  ct = await page.locator('main .monthclose').innerText();
  ok(/November is closed/.test(ct) && /Closed Dec 27/.test(ct) && /Download November \(\.csv\)/.test(ct) && /Reopen November/.test(ct), 'closed: "Closed Dec 27 by …", the download and Reopen (' + ct.replace(/\n/g, ' / ') + ')');
  if (OUT) await page.locator('main .monthclose').screenshot({ path: path.join(OUT, 'w18-closed.png') });
  await go('owner', '#/sales/2026-11-20', 1200);
  ok(/November is closed\. Changing it changes what your accountant has\./.test(await page.locator('main .closedwarn').innerText().catch(() => '')), 'a November day on Today\'s sales: the one-line warning');
  await go('owner', '#/sales/2026-12-20', 1000);
  ok(await page.locator('main .closedwarn').count() === 0, 'a December day: no warning');
  await go('owner', '#/expenses', 1200);
  const dIn = page.locator('main form.card input[name=date]').first();
  await dIn.fill('2026-11-05'); await dIn.dispatchEvent('input'); await page.waitForTimeout(200);
  ok(await page.locator('main form.card .closedwarn').first().isVisible() && /November is closed/.test(await page.locator('main form.card .closedwarn').first().innerText()), 'a new expense dated in November: the warning (it still saves)');
  await dIn.fill('2026-12-05'); await dIn.dispatchEvent('input'); await page.waitForTimeout(200);
  ok(!(await page.locator('main form.card .closedwarn').first().isVisible()), 'dated in December: no warning');
  await go('manager', '#/sales/2026-11-20', 1000);
  ok(await page.locator('main .closedwarn').count() === 0, 'a manager does not see the owner\'s closed months');
  await go('manager', '#/money', 1300);
  if (await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).count()) { await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1500); }
  ok(await page.locator('main .monthclose').count() === 0, 'a manager gets no Close card');
  await go('owner', '#/money', 1500);
  await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1800);
  await page.locator('main .monthclose button', { hasText: 'Reopen November' }).click(); await page.waitForTimeout(1500);
  ok(/^Close November/.test(await page.locator('main .monthclose h2').innerText()) && await page.evaluate(() => { const S = SSApp.state(); return !(S.duties[S.site].closed || {})['2026-11']; }), 'Reopen November: the checklist is back');
  await page.locator('main .thismonth .seg button', { hasText: 'This month' }).click(); await page.waitForTimeout(1500);
  ok(await page.locator('main .monthclose').count() === 0, 'This month: no Close card');

  // ---------- 3. Ask ----------
  const ask = (tier, q) => page.evaluate(async ([t, q]) => { SSApp.state().tier = t; const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : (a[1] && a[1].href) || 'fn']) }; }, [tier, q]);
  for (const q of ['close last month', 'month end', 'how do I close the month']) {
    const r = await ask('owner', q);
    ok(/Close November is on Money/.test(r.t) && r.acts.some(a => a[1] === '#/money'), 'Ask "' + q + '": points to Close November on Money');
  }
  const dr = await ask('owner', 'drawer counts this week');
  ok(/Drawer counts/.test(dr.t) && dr.acts.some(a => a[1] === '#/drawerlog') && !/start and end of your shift/.test(dr.t), 'owner asks "drawer counts this week": a link to Drawer counts, not the staff how-to');
  await page.evaluate(async () => { SSApp.state().tier = 'owner'; const x = await SSJune.answer('close last month'); x.acts[0][1](); }); await page.waitForTimeout(1800);
  ok(await page.locator('main .monthclose').count() === 1, 'the Ask button opens Money on Last month, with the card');

  // ---------- 4. Money > Cash ----------
  await go('owner', '#/money', 1200);
  const cash = page.locator('main section.areagroup[aria-label="Cash"]');
  ok(await cash.locator('a[href="#/safe"]').count() === 1 && await cash.locator('a[href="#/drawerlog"]').count() === 1, 'Money > Cash: Drawer counts next to the Safe log');

  // ---------- 5. Drawer counts ----------
  await go('owner', '#/drawerlog', 1300);
  let order = await page.evaluate(() => [...document.querySelectorAll('main .card')].map(c => c.classList.contains('drawerlog') ? (c.classList.contains('drawerold') ? 'old' : 'saved') : c.classList.contains('missedcounts') ? 'missing' : c.classList.contains('drawerweek') ? 'week' : '').filter(Boolean).join(','));
  ok(order === 'saved,missing,week,old', 'saved counts (this week) first, then missing days, the week, earlier counts (' + order + ')');
  // w28 (a06, a08): each missing day is one row with its two forms named and folded under it
  ok(await page.locator('main .missedcounts .missday').count() >= 1 && await page.locator('main .missedcounts .missday details[open]').count() === 0, 'each missing day is one row, its forms folded');
  const sd = await page.locator('main .missedcounts .missday[data-day="2026-12-21"] > .missdayline').innerText().catch(() => '');
  ok(/Mon Dec 21 · Sales typed, nobody clocked in/.test(sd), 'a day with sales and nobody clocked in is listed: "' + sd + '"');
  ok(/Sales typed, nobody clocked in, nobody counted/.test(await page.locator('main .drawerweek li[data-day="2026-12-21"]').innerText()), '… and the last 7 days list says the same');
  const needs = await page.evaluate(() => SSAreas.needs.map(f => { try { return f(); } catch (e) { return []; } }).flat().map(x => x.t).filter(t => /drawer count/.test(t)).join(' | '));
  ok(!/Dec 21: {2}worked/.test(needs) && !/Dec 21/.test(needs.replace(/and \d+ more/, '')), 'a sales-only day stays off Today\'s Needs you (' + needs + ')');
  const row = page.locator('main .missedcounts .missday[data-day="2026-12-23"]');
  await row.locator('details.missfix summary', { hasText: 'Add a late count' }).click();
  const lf = row.locator('details.missfix form').first();
  // fixw37 (a05): the hint names the day it is for
  ok(/Leave empty to use \$90\.00, the cash sales saved for Wed Dec 23\./.test(await lf.innerText()), '"Leave empty to use $90.00, the cash sales saved for Wed Dec 23."');
  await lf.locator('input[aria-label="Cash counted ($)"]').fill('290');
  await lf.locator('input[aria-label="Where it was counted"]').fill('envelope in the safe');
  await lf.locator('button[type=submit]').click(); await page.waitForTimeout(400);
  const t1 = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  ok(/\$50\.00 over\. Count it once more/.test(t1), 'a late count $50 over: count it once more (' + t1.slice(0, 120) + ')');
  await lf.locator('button[type=submit]').click(); await page.waitForTimeout(400);
  const t2 = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  ok(/Write a few words in the note/.test(t2) && await page.evaluate(() => !(SSApp.state().till.sites[SSApp.state().site].missFix || {})['2026-12-23']), 'same number again: asks for the note, nothing saved yet');
  await lf.locator('input[aria-label^="Note (needed if off"]').fill('Don\'t know why');
  await lf.locator('button[type=submit]').click(); await page.waitForTimeout(1300);
  const fx = await page.evaluate(() => (SSApp.state().till.sites[SSApp.state().site].missFix || {})['2026-12-23'] || []);
  ok(fx.length === 1 && fx[0].note === 'Don\'t know why' && fx[0].amt === 290, 'with a note it saves, note kept');
  order = await page.evaluate(() => [...document.querySelectorAll('main .card')].map(c => c.classList.contains('drawerlog') ? (c.classList.contains('drawerold') ? 'old' : 'saved') : c.classList.contains('missedcounts') ? 'missing' : '').filter(Boolean)[0]);
  ok(order === 'saved' && /Late count \$290\.00/.test(await page.locator('main .drawerlog').first().innerText()) && /Note: Don't know why/.test(await page.locator('main .drawerlog').first().innerText()), 'the late count shows at the top, with its note');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w18-drawerlog.png') });
  await go('owner', '#/drawerlog/' + encodeURIComponent('Jordan (sample)'), 1200);
  ok(/Alex \(sample\) · /.test(await main()) && /counted out \$250\.00 \(by Jordan \(sample\)\)/.test(await main()), 'Show: Jordan lists the count Jordan made on Alex\'s shift');

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
