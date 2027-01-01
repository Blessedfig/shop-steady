// Run: node tests/year-p12-test.js [screenshot folder]
// fixp12-year (bot p28: the owner getting 2026 ready for the accountant on Jan 1, 2027). Demo app on a phone (390 wide),
// store time America/Chicago, clock pinned to Fri Jan 1 2027, 10 AM there, with the lived store's year of typed sales
// (tests/playtest/books-seed.js) and no Shopify:
//   A. A $24,000 owner draw on Dec 15 leaves December's Left on Money alone; it is said under cash only; Weekly too
//   B. Owner pay on 2026: the draw's date starts on Dec 31, 2026; a draw needs no receipt photo
//   C. Year-end for your accountant: the checklist (sales tax, estimates, stock, gift cards, draws, 1099s, payroll,
//      receipts, clock-outs, months, no-store expenses), the register gift card box, and one zip with README.txt
//   D. Sales tax: "Yes, January to November" keeps the collected amounts; "Add details" saves paid day, filed day and
//      confirmation
//   E. "Other write-offs" says which one it is on Tax year and Tax records
//   F. A short estimated tax payment says what the quarter's share is measured against
//   G. Year-end plan for 2026 on Jan 1: no "spend before Dec 31"; the sales tax lesson with no Shopify
//   H. Money this week counts "to look over" the way Everything at a glance does
//   I. One Tax records item in Money's menu (Year-end summary and Year-end for your accountant one tap away); Ask
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true, acceptDownloads: true });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T16:00:00Z') }); // Fri Jan 1, 10 AM in Chicago
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n').slice(0, 6).join(' / '));
    }
  };
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = async () => flat(await page.locator('main').innerText());
  const toasts = async () => flat(await page.locator('#toasttray').innerText().catch(() => ''));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSTakeout, null, { timeout: 20000 });

  const M = require(path.join(ROOT, 'tests', 'playtest', 'books-seed.js')).make('2027-01-01');
  await page.evaluate(async M => {
    const A = SSApp, S = A.state(), site = S.site;
    if (A.setHelpLevel) A.setHelpLevel('expert');
    S.tier = 'owner';
    S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' }); // typed sales only, no Shopify
    S.exp = (S.exp || []).filter(e => e.site && e.site !== site).concat(M.exp).map((e, i) => Object.assign({ id: 'e-seed-' + i }, e));
    if (A.setStoreTax) A.setStoreTax(5.5, site);
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: M.days });
    A.save(true);
    if (A.facts) for (const [k, v] of [['business.state', 'WI'], ['business.year_started', 2017]]) try { await A.facts.set(k, v); } catch (e) {}
  }, M);
  const addDraw = () =>
    page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'p12dr', site: S.site, date: '2026-12-15', cat: 'Owner draw or personal', amt: 24000, payee: 'Owner', note: 'Owner draw', status: 'ok', at: new Date().toISOString() });
      SSApp.save(true);
    });

  await step('A', async () => {
    const m0 = await page.evaluate(() => SSApp.daySales.thisMonth(true).then(m => ({ left: m.left, spent: m.spent })));
    await go('#/week/2026-12-13', 'owner', 2500);
    const lo = async () =>
      page.locator('main table tr').evaluateAll(l => {
        const r = l.find(tr => /^Left over/.test((tr.cells[0] || {}).textContent || ''));
        return r ? [0, (r.cells[1].textContent.match(/\$([\d,.]+)/) || [])[1]] : null;
      });
    const l0 = await lo();
    await addDraw();
    const m1 = await page.evaluate(() => SSApp.daySales.thisMonth(true).then(m => ({ left: m.left, spent: m.spent, draws: m.draws })));
    ok(m0.left > 0 && m1.left === m0.left && m1.spent === m0.spent, 'A. December Left and Spent stay ' + m0.left + ' / ' + m0.spent + ' after a $24,000 draw (now ' + m1.left + ' / ' + m1.spent + ')');
    ok(m1.draws === 24000, 'A. the draw is kept apart (draws ' + m1.draws + ')');
    await go('#/money', 'owner', 3500);
    const t = await main();
    ok(/Owner draws in December: \$24,000\.00\. Cash you took out, not a cost: not in Spent or Left\./.test(t), 'A. said under cash on the month card');
    const top = flat(await page.locator('main .head .headline').innerText());
    ok(/left in December/.test(top) && !/short/.test(top), 'A. the headline is not "short" (' + top.slice(0, 60) + ')');
    await page.locator('main .head .howgot summary').first().click();
    const how = flat(await page.locator('main .head .howgot').first().innerText());
    ok(/Cash after what you paid in December: −\$[\d,]+/.test(how), 'A. the cash line under "How we got this" counts the draw (' + (how.match(/Cash after[^.]*/) || [''])[0] + ')');
    await shot('year-p12-money');
    await go('#/week/2026-12-13', 'owner', 2500);
    const l1 = await lo();
    ok(l0 && l1 && l0[1] === l1[1], 'A. Weekly Left over stays $' + (l0 && l0[1]) + ' (now $' + (l1 && l1[1]) + ')');
    ok(/Owner draws \(not a cost\) \$24,000\.00 cash you took out; not in Left over/.test(await main()), 'A. Weekly shows the draw on its own row');
    await go('#/week/2026-12-13', 'manager', 2500);
    ok(!/24,000|Owner draws/.test(await main()), 'A. the manager sees no draw');
  });

  await step('B', async () => {
    await page.evaluate(() => (SSApp.state().payYear = 2026));
    await go('#/ownerpay', 'owner', 2000);
    const d = await page.locator('main form:has(input[name=n]) input[name=d]').inputValue();
    ok(d === '2026-12-31', 'B. viewing 2026, a new draw starts on Dec 31, 2026 (' + d + ')');
    await page.evaluate(() => (SSApp.state().payYear = 2027));
    await go('#/ownerpay', 'owner', 1500);
    ok((await page.locator('main form:has(input[name=n]) input[name=d]').inputValue()) === '2027-01-01', 'B. viewing this year, today');
    const need = await page.evaluate(() => SSApp.expMissing(SSApp.state().exp.find(x => x.id === 'p12dr')));
    ok(!need.includes('receipt photo'), 'B. a draw needs no receipt photo (' + need.join(', ') + ')');
    await page.evaluate(() => delete SSApp.state().payYear);
  });

  await step('C', async () => {
    await go('#/yearpack', 'owner', 5000);
    const t = await main();
    ok(/Year-end for your accountant/.test(t) && /2026/.test(t), 'C. the page opens on 2026 in early January');
    const rows = await page.locator('main .packrow').evaluateAll(l => l.map(x => x.dataset.k));
    ok(['st', 'est', 'stock', 'gift', 'draws', '1099', 'pay', 'rcpt', 'clock', 'close', 'stray'].every(k => rows.includes(k)), 'C. every checklist row (' + rows.join(',') + ')');
    const row = async k => flat(await page.locator('main .packrow[data-k="' + k + '"]').innerText());
    ok(/Owner draws: \$24,000\.00 \(1 draw\)/.test(await row('draws')), 'C. owner draws total');
    ok(/Sales tax: 0 of 12 periods marked paid/.test(await row('st')) && /December \(due Feb 1\)/.test(await row('st')), 'C. sales tax by period (' + (await row('st')).slice(0, 90) + ')');
    ok(/with no receipt photo/.test(await row('rcpt')), 'C. expenses of $75+ with no receipt (' + (await row('rcpt')).slice(0, 60) + ')');
    const n0 = +((await row('rcpt')).match(/(\d+) expenses? of \$75/) || [])[1];
    ok(/Gift cards and store credit owed on Dec 31: \$0\.00/.test(await row('gift')) && /cards sold or typed in this app/.test(await row('gift')), 'C. gift cards say what they count');
    ok(/"Who pays your team\?" not answered yet/.test(await row('pay')), 'C. payroll: who runs it');
    await page.fill('main .packreg input', '1240');
    await page.locator('main .packreg button').click();
    await page.waitForTimeout(1500);
    ok(/\$1,240\.00 \(with \$1,240\.00 from your register\)/.test(await row('gift')), 'C. the register balance is added (' + (await row('gift')).slice(0, 80) + ')');
    const kept = await page.evaluate(() => JSON.stringify(SSApp.state().tax || {}));
    ok(!/1240/.test(kept), 'C. nothing kept in the shared tax area');
    await shot('year-p12-pack');
    // the draw is not in the no-receipt count (its own check: a $24,000 line would be one more)
    const n1 = await page.evaluate(() => { const S = SSApp.state(); return S.exp.filter(x => x.site === S.site && String(x.date).startsWith('2026') && +x.amt >= 75 && !x.receipt && !SSApp.noRcptOk(x)).length; });
    ok(n1 === n0, 'C. the draw is not an "expense with no receipt" (' + n0 + ')');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator('main .packdl').click()]);
    ok(dl.suggestedFilename() === 'year-end-2026.zip', 'C. one zip (' + dl.suggestedFilename() + ')');
    const buf = fs.readFileSync(await dl.path()),
      names = [];
    for (let i = 0; i + 30 < buf.length; i++)
      if (buf.readUInt32LE(i) === 0x04034b50) {
        const n = buf.readUInt16LE(i + 26);
        names.push(buf.slice(i + 30, i + 30 + n).toString());
      }
    ok(['README.txt', 'tax-year-2026-', 'purchases-2026-', 'quickbooks-expenses-2026.csv', 'tax-records-2026.csv'].every(n => names.some(x => x.startsWith(n))), 'C. the zip holds the year files and README.txt (' + names.join(', ') + ')');
    const rd = buf.toString('utf8', buf.indexOf('Year-end 2026'), buf.indexOf('Year-end 2026') + 3000);
    ok(/WHAT'S MISSING\r\n- Sales tax: 0 of 12/.test(rd) && /Receipt photos are not in this zip/.test(rd), 'C. README.txt lists what is missing');
    await page.waitForTimeout(500);
    ok(/Send it to your accountant yourself/.test(await toasts()), 'C. nothing is sent from the app');
  });

  await step('D', async () => {
    await go('#/money', 'owner', 3500);
    await page.evaluate(() => document.querySelectorAll('main details.stlist, main details.stlist details').forEach(d => (d.open = true)));
    const yy = page.locator('main .styryes button', { hasText: 'Yes, January to November 2026 sales tax was paid' });
    ok((await yy.count()) === 1, 'D. the quick path is still there');
    await yy.click();
    await page.waitForTimeout(3000);
    const r = await page.evaluate(() => (SSApp.state().duties[SSApp.state().site].stPaid || []).filter(x => x.from >= '2026-01-01'));
    ok(r.length === 11 && r.every(x => x.col && x.amt > 0 && !x.d), 'D. 11 months saved at the amounts collected, no day made up (' + r.length + ')');
    await page.evaluate(() => document.querySelectorAll('main details.stlist, main details.stlist details').forEach(d => (d.open = true)));
    const jan = () => page.locator('main details.stlist tr', { hasText: 'January 2026' });
    ok(/Paid \$[\d,.]+ \(the amount collected\) \(day not given\)/.test(flat(await jan().innerText())), 'D. the row says where the amount came from (' + flat(await jan().innerText()).slice(0, 90) + ')');
    await jan().locator('.stdetails').click();
    const f = jan().locator('.stpayform');
    await f.locator('input[aria-label="Day you paid"]').fill('2026-02-27');
    await f.locator('input[aria-label="Day you filed (optional)"]').fill('2026-02-25');
    await f.locator('input[aria-label="Confirmation number (optional)"]').fill('WI-77812');
    await f.locator('button', { hasText: 'Save' }).click();
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelectorAll('main details.stlist, main details.stlist details').forEach(d => (d.open = true)));
    const t = flat(await jan().innerText());
    ok(/Paid \$[\d,.]+ on Feb 27 · filed Feb 25 · confirmation WI-77812/.test(t), 'D. paid day, filed day and confirmation on the row (' + t.slice(0, 110) + ')');
    const one = await page.evaluate(() => (SSApp.state().duties[SSApp.state().site].stPaid || []).filter(x => x.from === '2026-01-01'));
    ok(one.length === 1 && one[0].filed === '2026-02-25' && one[0].conf === 'WI-77812' && !one[0].col, 'D. one record, replaced, in the owner-only duties area');
    await shot('year-p12-salestax');
    await go('#/yearpack', 'owner', 5000);
    ok(/Sales tax: 11 of 12 periods marked paid/.test(flat(await page.locator('main .packrow[data-k=st]').innerText())), 'D. the checklist follows');
  });

  await step('E', async () => {
    await page.evaluate(() => { SSApp.state().booksYear = 2026; delete SSApp.state().booksYearAt; });
    await go('#/books', 'owner', 5000);
    ok(/Other write-offs \(with wages\)/.test(await main()), 'E. Tax year: "Other write-offs (with wages)"');
    await go('#/taxsum', 'owner', 5000);
    ok(/Other write-offs \(not wages or taxes\)/.test(await main()), 'E. Tax records: "Other write-offs (not wages or taxes)"');
  });

  await step('F', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = S.payroll || {};
      S.payroll.est = [{ id: 'p12q1', y: 2026, q: 'Q1', to: 'both', date: '2026-04-15', amt: 200, at: new Date().toISOString() }];
      SSApp.save(true);
    });
    await go('#/ownerpay', 'owner', 3000);
    const t = await main();
    ok(/Q1 2026 is short \$[\d,]+/.test(t) && /Short means less than a quarter of 2026's estimate as it stands today/.test(t), 'F. "short" says what it is measured against');
    await page.evaluate(() => { SSApp.state().payroll.est = []; SSApp.save(true); });
  });

  await step('G', async () => {
    await page.evaluate(() => { SSApp.state().booksYear = 2026; });
    await go('#/yearend', 'owner', 5000);
    const t = await main();
    ok(/2026 is over/.test(t) && !/If I spend this before Dec 31/.test(t), 'G. Year-end plan for 2026 on Jan 1: no "spend before Dec 31"');
    await go('#/lesson/salestax', 'owner', 1500);
    const l = await main();
    ok(!/Shopify's sales tax report|Shopify sales tax reports/.test(l) && /register's sales tax report/.test(l), 'G. the sales tax lesson says "your register", not Shopify');
  });

  await step('H', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(), d = new Date().toISOString();
      S.exp.push({ id: 'p12m1', site: S.site, date: '2026-12-30', cat: 'Supplies', amt: 20, payee: 'Shop A', by: 'Riley Test', at: d, status: 'ok' },
        { id: 'p12m2', site: S.site, date: '2027-01-01', cat: 'Supplies', amt: 30, payee: 'Shop B', by: 'Riley Test', at: d, status: 'ok' });
      SSApp.save(true);
    });
    const n = await page.evaluate(() => SSApp.moneyWeekNew());
    await go('#/moneyweek', 'owner', 1500);
    const s = flat(await page.locator('main .mwsum').innerText()),
      a = +((s.match(/(\d+) to look over/) || [])[1] || 0),
      m = +((s.match(/(\d+) more to look over/) || [])[1] || 0);
    ok(n > 0 && a + m === n, 'H. "' + s + '" adds up to Everything at a glance\'s ' + n);
  });

  await step('I', async () => {
    await go('#/money', 'owner', 2000);
    const hrefs = await page.locator('main a.tile').evaluateAll(l => l.map(a => a.getAttribute('href')));
    ok(!hrefs.includes('#/taxsum') && hrefs.includes('#/taxlog') && hrefs.includes('#/yearpack'), 'I. one Tax records tile, plus Year-end for your accountant (' + hrefs.filter(x => /tax|year/.test(x)).join(' ') + ')');
    await go('#/taxlog', 'owner', 1500);
    const l = await page.locator('main .taxlinks a').evaluateAll(l => l.map(a => a.getAttribute('href')));
    ok(l.includes('#/taxsum') && l.includes('#/yearpack'), 'I. Tax records links the year-end pages');
    await go('#/books', 'owner', 4000);
    ok((await page.locator('main a[href="#/yearpack"]').count()) > 0, 'I. Tax year links it');
    const r = await page.evaluate(() => SSJune.answer('what does my accountant need for year end?'));
    ok((r.acts || []).some(a => a[1] === '#/yearpack'), 'I. Ask "accountant" opens it (' + flat(r.t).slice(0, 60) + ')');
    await go('#/yearpack', 'manager', 1500);
    ok(!/Owner draws/.test(await main()), 'I. owner only');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
