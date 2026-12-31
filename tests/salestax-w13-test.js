// Run: node tests/salestax-w13-test.js
// Sales tax periods tell one story (Dec 26 anchor 2 playtests a02, a04, a05, a06, a07):
//   1. 2+ past periods not paid and none ever saved: one question, "Already filed these before using the app?";
//      Mark them paid (w14: a checklist, then "Mark these N paid"; day unknown, amount collected, Undo) or No;
//      unpaid ones add to the set-aside (w14: while it is asked too)
//   2. Periods are listed from the day the store opened (Apr 2025: Q2 2025 on), not from this year
//   3. Every period name has its year, the save message too
//   4. A state typed in full ("Texas") gets its due day (the 20th)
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
    await page.evaluate(() => document.querySelectorAll('details.taxcatch').forEach(d => (d.open = true))); // ownmoney-w21: folded
    await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); // fixw38: folded parts
  };
  await page.evaluate(async () => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); await SSApp.facts.set('business.state', 'Texas'); });

  const setAside = () => page.locator('.setaside').innerText().catch(() => '');
  const lst = page.locator('.setaside .stlist');
  // ---------- 4. Texas typed in full ----------
  const ts = await page.evaluate(() => [SSApp.taxState().code, SSApp.salesDueDay(), SSApp.taxState().noIncome]);
  ok(ts[0] === 'TX' && ts[1] === '20' && ts[2] === true, '4. "Texas" counts as TX: due day 20th, no state income tax (' + ts + ')');

  await page.evaluate(() => {
    const S = SSApp.state(), cf = (S.cashflow = S.cashflow || {}), c = (cf[S.site] = cf[S.site] || {});
    S.tax = Object.assign(S.tax || {}, { opened: '2025-04-10' });
    c.days = {
      // anchor 16 (a07): brought in from the old register, so these periods are from before the app
      '2025-05-12': { total: 1082.5, tax: 82.5, at: '2025-05-12', via: 'import' },
      '2025-08-11': { total: 1060, tax: 60, at: '2025-08-11', via: 'import' },
      '2025-11-10': { total: 1050, tax: 50, at: '2025-11-10', via: 'import' },
      '2026-02-09': { total: 1040, tax: 40, at: '2026-02-09', via: 'import' },
      '2026-12-07': { total: 1030, tax: 30, at: '2026-12-07' },
    };
    S.duties = S.duties || {};
    const d = (S.duties[S.site] = S.duties[S.site] || {});
    d.a = Object.assign(d.a || {}, { salesTax: 'quarter' });
    delete d.a.salesDay;
    d.stPaid = [];
    delete d.stAsked;
    SSApp.save(true);
  });
  await go('#/money', 4000);
  const sa = await setAside();
  ok(!/confirm with/.test(sa), '4. Money: no "confirm with your state" for Texas');
  ok(/Q4 2026[^\n]*due Jan 20, 2027/.test(sa), '3, 4. the set-aside names Q4 2026, due Jan 20, 2027 (' + (sa.match(/Sales tax you[^\n]*/) || [''])[0] + ')');

  // ---------- 2, 3. periods from the opening day, each with its year ----------
  // fixw29: the list stays folded while periods are only "not answered": read the cells
  const cells = () => lst.locator('tbody tr').evaluateAll(l => l.map(tr => [...tr.cells].map(c => c.textContent.trim()).join('\t')));
  let rows = await cells();
  const names = rows.map(r => r.split('\t')[0]);
  ok(names.join(',') === 'Q2 2025,Q3 2025,Q4 2025,Q1 2026,Q2 2026,Q3 2026,Q4 2026', '2, 3. Q2 2025 to Q4 2026, each with its year (' + names.join(', ') + ')');
  ok(/Jul 21/.test(rows[0]) && /\$82\.50/.test(rows[0]), '2. Q2 2025: $82.50, due Jul 21 (Jul 20 is a Sunday) (' + (rows[0] || '').replace(/\t/g, ' | ') + ')');

  // ---------- 1. the one-time question (fixw29, anchor 17: one row per year) ----------
  ok((await page.locator('.catchtop .yrask').count()) === 1, '1. the "Were your past taxes filed and paid?" question shows');
  ok(/Were your past taxes filed and paid\?/.test(await page.locator('.catchtop .yrask').innerText()), '1. its words');
  await page.locator('.setaside').screenshot({ path: '/tmp/salestax-w13-ask.png' });
  // w15 (a05, a06, a07): while it is asked, those periods are not in the set-aside yet (named as not answered)
  ok((await page.locator('.stlate').count()) === 0 && /Tell us which past taxes you paid /.test(await page.locator('.setaside .saparts').innerText().catch(() => '')), '1. w15: unpaid periods are left out while it is asked');
  const ys = await page.locator('.catchtop .yrrow').evaluateAll(l => l.map(x => x.dataset.y));
  for (const y of ys) {
    await page.locator('.catchtop .yrrow[data-y="' + y + '"] button:has-text("Some")').click();
    const lb = page.locator('.catchtop .yrrow[data-y="' + y + '"] .yrsome label');
    // fixw30 (a07): each line is Paid / Not paid / Don't know yet; here sales tax paid, the estimates not paid
    for (let k = 0; k < (await lb.count()); k++) { const sl = lb.nth(k).locator(':scope > select'); if (await sl.count()) await sl.selectOption(/Sales tax/.test(await lb.nth(k).innerText()) ? 'paid' : 'no'); }
    // fixw32 (a07): Paid shows what was sent (filled with the tax collected); emptied, it saves no amount
    const pb = page.locator('.catchtop .yrrow[data-y="' + y + '"] .stpaidbox:visible input[type=text]');
    for (let k = 0; k < (await pb.count()); k++) await pb.nth(k).fill('');
    await page.locator('.catchtop .yrrow[data-y="' + y + '"] .yrsome > button').click();
    await page.waitForTimeout(2500);
  }
  let rec = await page.evaluate(() => { const S = SSApp.state(); return S.duties[S.site].stPaid; });
  ok(rec.length === 4 && rec.every(x => x.d === '' && x.before && x.amt == null), '1. 4 past periods marked paid, no day, no amount made up (' + rec.map(x => x.from + ':' + x.amt).join(' ') + ')');
  rows = await cells();
  ok(/Marked paid \(amount not entered\)/.test(rows[0]), '1. Q2 2025 says Marked paid (amount not entered) (' + rows[0] + ')');
  ok((await page.locator('.catchtop .yrrow').count()) === 0 && (await page.locator('.stlate').count()) === 0, '1. question gone, nothing late');
  for (let k = 0; k < 3 && (await page.locator('.setaside .yrsaid button:has-text("Change")').count()); k++) {
    await page.locator('.setaside .yrsaid button:has-text("Change")').first().click();
    await page.waitForTimeout(2500);
  }
  rec = await page.evaluate(() => { const S = SSApp.state(); return [S.duties[S.site].stPaid.length, Object.keys(S.duties[S.site].yrPaid || {}).length]; });
  ok(rec[0] === 0 && !rec[1], '1. Change takes them all off and asks again (' + rec + ')');
  ok((await page.locator('.catchtop .yrask').count()) === 1, '1. the question is back');
  // Not yet: they stay Not paid and count in the set-aside on their own line (w15: only once answered)
  const before = await page.locator('.setaside p b').first().innerText();
  for (let k = 0; k < 3 && (await page.locator('.catchtop .yrrow button:has-text("Not yet")').count()); k++) {
    await page.locator('.catchtop .yrrow button:has-text("Not yet")').first().click();
    await page.waitForTimeout(2500);
  }
  ok((await page.locator('.catchtop .yrrow').count()) === 0, '1. after Not yet, not asked again');
  const late = await page.locator('.stlate').innerText().catch(() => '');
  ok(late === '+ $232.50 from earlier periods not marked paid.', '1. "' + late + '"');
  const after = await page.locator('.setaside p b').first().innerText();
  const num = x => +((x.match(/\$([\d,.]+)/) || [0, '0'])[1].replace(/,/g, ''));
  ok(num(after) - num(before) >= 232.5 - 0.01, '1. w15: after Not yet they count in the set-aside (' + before + ' -> ' + after + ')');

  // ---------- 3. the save message has the year ----------
  const q2 = lst.locator('tbody tr').first();
  await q2.locator('button:has-text("I paid ")').click();
  await q2.locator('input[aria-label="Day you paid"]').fill('2025-07-18');
  await q2.locator('button:has-text("Save")').click();
  await page.waitForTimeout(800);
  const toastT = await page.locator('#toasttray').innerText().catch(() => '');
  ok(/Saved: \$82\.50 sales tax for Q2 2025\./.test(toastT), '3. save message: "' + toastT.trim() + '"');
  await page.waitForTimeout(2500);
  ok((await page.locator('.stlate').innerText().catch(() => '')) === '+ $150.00 from earlier periods not marked paid.', '1. the late line drops to $150.00');
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' || '));
  ok(/no payment saved for Q3 2025, Q4 2025, Q1 2026/.test(needs), '3. Needs you names periods with their year (' + needs + ')');
  await page.locator('.setaside').screenshot({ path: '/tmp/salestax-w13.png' });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  T.end();
})().catch(e => { console.log('FAIL ' + ((e && e.stack) || e)); process.exit(1); });
