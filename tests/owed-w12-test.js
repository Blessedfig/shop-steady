// Run: node tests/owed-w12-test.js
// Roadmap step 2, "one set of money numbers", part 2: what's owed (Dec 26 anchor playtests a01, a04, a07):
//   1. Money: "Owed soon" under Left, from unpaid bills on Bills and accounts; Left itself does not change
//   2. Rent: Money counts it in full, the Weekly summary spreads it; each says so and links to the other
//   3. Sales tax by period on Money: collected, due, Paid or Not paid, "I paid it" (day and amount), saved in
//      duties[site].stPaid; an unpaid past period shows on Today's Needs you
//   4. Sales tax due day: any day can be picked on Owner duties; Ohio's 23rd comes from its own rule
const T = require('./helpers-signedin.js');
const ok = T.ok;
(async () => {
  const { chromium } = require('playwright'),
    fs = require('fs'),
    path = require('path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-26T15:00:00'));
  await c.route('https://shop.test/**', rt => {
    let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(T.ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  const page = await c.newPage(),
    errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.facts && SSApp.billsOwed, null, { timeout: 20000 });
  const go = async (hash, wait) => {
    await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash);
    await page.waitForTimeout(wait || 2500);
  };
  await page.evaluate(async () => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); await SSApp.facts.set('business.state', 'OH'); });

  // ---------- 1. owed soon ----------
  await go('#/money', 3000);
  const left0 = await page.locator('main .head .headline .bignum').innerText();
  ok((await page.locator('.owedsoon').count()) === 0, '1. no bills on file: no "Owed soon" line');
  await page.evaluate(() => {
    const S = SSApp.state(), cf = (S.cashflow = S.cashflow || {}), c = (cf[S.site] = cf[S.site] || {});
    c.demoSeeded = true;
    c.accounts = [
      { id: 'sup1', name: 'Supplier', kind: 'vendor', balance: 642.5, min: 642.5, due: '2027-01-25', every: 'once' },
      { id: 'far', name: 'Far one', kind: 'vendor', balance: 90, min: 90, due: '2027-03-25', every: 'once' },
    ];
    SSApp.save(true);
  });
  await go('#/money', 3000);
  const ow = (await page.locator('.owedsoon').innerText().catch(() => '')).trim();
  ok(ow === 'Owed soon: $642.50 (Supplier, due Jan 25)', '1. Money: "' + ow + '"');
  ok((await page.locator('.owedsoon a[href="#/bills"]').count()) === 1, '1. it opens Bills and accounts');
  // fixw35: the top figure is after bills due; the Left figure itself is the first step under How we got this
  const how12 = (await page.locator('main .head .headline .headhow').textContent()).replace(/\s+/g, ' ');
  ok(/− \$643 bills due in the next month \(Owed soon\) = /.test(how12) && (await page.locator('main .head .headline .bignum').innerText()) !== left0, '1. the bills come off the top figure, said under How we got this (' + how12.slice(0, 160) + ')');

  // ---------- 2. rent ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    (S.exp = S.exp || []).push({ id: 'rent-w12', site: S.site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 2200, payee: 'Landlord' });
    SSApp.save(true);
  });
  await go('#/money', 3000);
  const card = await page.locator('.thismonth').innerText();
  ok(/Rent counts in full here; the Weekly summary spreads it by week/.test(card), '2. Money says rent counts in full and the weekly summary spreads it');
  ok((await page.locator('.thismonth a[href="#/week"]').count()) === 1, '2. with a link to the Weekly summary');
  await go('#/week/2026-12-20', 3500);
  const wk = await page.locator('main').innerText();
  ok(/Rent is this week's share: .*Money takes the whole month's rent off that month instead/.test(wk), '2. Weekly summary says Money counts rent in full');
  ok((await page.locator('main a[href="#/money"]').count()) >= 1, '2. with a link to Money');

  // ---------- 3. sales tax by period ----------
  await page.evaluate(() => {
    const S = SSApp.state(), cf = S.cashflow[S.site];
    cf.days = Object.assign(cf.days || {}, {
      '2026-05-11': { total: 1070, tax: 70, at: '2026-05-11' },
      '2026-08-10': { total: 2140, tax: 140, at: '2026-08-10' },
    });
    S.duties = S.duties || {};
    const d = (S.duties[S.site] = S.duties[S.site] || {});
    d.a = Object.assign(d.a || {}, { salesTax: 'quarter' });
    delete d.a.salesDay;
    d.stPaid = [];
    d.stAsked = true; // w15: "Already filed these before the app?" answered, so these periods count
    SSApp.save(true);
  });
  await go('#/money', 3500);
  const lst = page.locator('.setaside .stlist');
  ok((await lst.count()) === 1, '3. Money: a "Sales tax by period" list');
  const sum = await lst.locator('summary').innerText();
  ok(/Sales tax by period: \d+ not paid/.test(sum), '3. the summary counts periods not paid (' + sum + ')');
  const rows = await lst.locator('tbody tr').allInnerTexts();
  ok(['Q1', 'Q2', 'Q3', 'Q4'].every(q => rows.some(r => r.startsWith(q + ' 2026\t'))), '3. Q1 to Q4 are all listed (' + rows.length + ' rows)');
  const q3 = rows.find(r => r.startsWith('Q3 2026\t')) || '';
  ok(/\$140\.00/.test(q3) && /Oct 23/.test(q3) && /Not paid/.test(q3), '3. Q3: collected $140, due Oct 23 (Ohio), Not paid (' + q3.replace(/\t/g, ' | ') + ')');
  ok(/Not due yet/.test(rows.find(r => r.startsWith('Q4 2026\t')) || ''), '3. Q4 is not due yet');
  let needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' || '));
  ok(/Sales tax: no payment saved for Q2 2026, Q3 2026/.test(needs), '3. Today Needs you: Q2 and Q3 unpaid');
  // I paid it, Q3
  await lst.locator('tbody tr:has-text("Q3") button:has-text("I paid Q3")').click();
  await lst.locator('tbody tr:has-text("Q3") input[aria-label="Day you paid"]').fill('2026-10-20');
  await lst.locator('tbody tr:has-text("Q3") input[aria-label="Amount paid ($)"]').fill('140');
  await lst.locator('tbody tr:has-text("Q3") button:has-text("Save")').click();
  await page.waitForTimeout(2500);
  const rec = await page.evaluate(() => { const S = SSApp.state(); return S.duties[S.site].stPaid; });
  ok(rec.length === 1 && rec[0].from === '2026-07-01' && rec[0].to === '2026-10-01' && rec[0].d === '2026-10-20' && rec[0].amt === 140, '3. saved in duties[site].stPaid ' + JSON.stringify(rec));
  const q3b = (await page.locator('.setaside .stlist tbody tr').allInnerTexts()).find(r => r.startsWith('Q3 2026\t')) || '';
  ok(/Paid \$140\.00 on Oct 20/.test(q3b), '3. Q3 now says Paid $140.00 on Oct 20');
  needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' || '));
  ok(/no payment saved for Q2 2026 \(/.test(needs) && !/Q3/.test(needs.match(/no payment saved for[^(]*/)[0]), '3. Needs you now names only Q2');

  // ---------- 4. due day ----------
  await go('#/duties/answers', 2500);
  const dq = page.locator('.dtq:has-text("What day of the next month")');
  const dqt = await dq.innerText();
  ok(/Ohio: the 23rd, from its tax site/.test(dqt), '4. Owner duties: Ohio: the 23rd, from its own rule');
  ok((await dq.locator('button:has-text("The 23rd")').count()) === 1, '4. the 23rd is a button to confirm');
  ok(/From your state's tax site: The 23rd\. Confirm it/.test(dqt) && (await dq.locator('button[aria-pressed="true"]').count()) === 0, '4. shown as a guess to confirm, not as picked');
  ok(/checked Dec 26, 2026/.test(dqt), '4. with the day Ohio was checked');
  await dq.locator('input[aria-label="Another day of the month"]').fill('27');
  await dq.locator('button:has-text("Save")').click();
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.duties[S.site].a.salesDay === '27'; }), '4. any day can be saved (27)');
  ok((await page.locator('.dtq:has-text("What day of the next month") button[aria-pressed="true"]').innerText()) === 'The 27th', '4. and it shows picked: The 27th');
  // a day past the end of a short month lands on its last day
  const feb = await page.evaluate(() => { const S = SSApp.state(); S.duties[S.site].a.salesDay = '30'; return SSApp.daySales.stPeriod('2027-01-10', 'month').due; });
  ok(feb === '2027-03-01', '4. day 30 after January: Feb 28 (a Sunday, so Mar 1), not Mar 2 (' + feb + ')');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  T.end();
})().catch(e => { console.log('FAIL ' + ((e && e.stack) || e)); process.exit(1); });
