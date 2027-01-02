// Run: node tests/taxpaid-w28-test.js [screenshot folder]
// fixw28 taxpaid (anchor 16): owner tax screens. Demo store, Sunday Dec 27, 2026, Wisconsin, quarterly.
//   1. A store with its days in the app since Jan 2025: no quarter is "before the app". The latest quarter to pay
//      (Q3 2026) is the first card on Money with "I paid Q3 2026" (amount filled in, a day); saved it reads
//      "Paid $X on Oct 20". Days brought in from an old register (via 'import') are before the app.
//   2. The "Some" list starts unticked; ticks are kept across a redraw and a reload; the button says what is ticked.
//   3. One rule for income tax on a stretch's Left (monthInc): never more than the year still needs, nothing when the
//      year has no income tax so far (no profit): then no "income tax" in the headline or the Weekly summary.
//   4. Before the questions are answered: one figure, "Not known yet: whether …", "Answer N questions to finish this",
//      no "if not" figure. The card stays open after a reload.
//   5. "Still to send": each tax with its own due day; no filing schedule: "due date once you pick how often you file".
//   6. Missed estimated tax: "Sep 15, 2026 ($X) is past due; Q2 2026 is short $Y", the penalty folded.
//   7. Ohio twice a year: Jul–Dec due Jan 25, 2027 "(Jan 23 is a Saturday)", with its source named.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const M = require('./playtest/books-seed.js');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.books.monthsOpen,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
    }, hash);
    await page.waitForTimeout(wait || 6000);
    await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); // fixw38: folded parts
  };
  const shot = async (n, sel) => {
    if (OUT) await page.locator(sel).first().screenshot({ path: path.join(OUT, n + '.png') }).catch(() => {});
  };
  // the lived store: every day from Jan 2025 typed in the app (books-seed.js), quarterly, nothing paid
  const seed = M.make('2026-12-27');
  const store = (o = {}) =>
    page.evaluate(
      async ([m, o]) => {
        const S = SSApp.state();
        S.site = 'main';
        S.tier = 'owner';
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', o.state || 'wisconsin');
        await SSApp.facts.set('business.year_started', 2017);
        S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
        const days = JSON.parse(JSON.stringify(m.days));
        if (o.importBefore) Object.keys(days).forEach(d => d < o.importBefore && (days[d].via = 'import'));
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days });
        S.exp = (S.exp || [])
          .filter(e => e.site !== 'main')
          .concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)))
          .concat(o.exp || []);
        S.duties = { main: { a: o.freq === null ? {} : { salesTax: o.freq || 'quarter' }, stPaid: [] } };
        S.payroll = Object.assign({}, S.payroll, { est: o.est || [], estNo: o.estNo || [] });
        if (o.settle) S.duties.main.filed = { 2025: { yes: true, settled: true } };
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        if (SSApp.setStoreTax) SSApp.setStoreTax(o.state === 'ohio' ? 5.75 : 5.5, 'main');
        SSApp.save(true);
        try {
          sessionStorage.removeItem('ss-st-ticks');
          sessionStorage.removeItem('ss-catch-open');
        } catch (e) {}
      },
      [seed, o],
    );
  const owed = () =>
    page.evaluate(async () => {
      const x = await SSApp.daySales.taxOwed();
      return { left: x.left, lo: x.lo, hi: x.hi, asks: x.asks, inc: x.inc, paid: x.paid, sales: x.sales };
    });

  // ---------- 1. the store used the app all year: Q3 2026 is a quarter to pay, first on Money ----------
  await store({ estNo: ['2026-Q1', '2026-Q2', '2026-Q3'], settle: true });
  await go('#/money');
  // fixw29 (anchor 17): 2026's quarters are asked first ("Were your past taxes filed and paid?"); "Not yet" makes them
  // periods to pay
  await page.locator('main .catchtop .yrrow[data-y="2026"] button', { hasText: 'Not yet' }).click();
  await page.waitForTimeout(5000);
  const top = page.locator('main .sttop');
  const topT = flat(await top.innerText().catch(() => ''));
  const order = await page.evaluate(() => {
    const v = document.querySelector('main .view') || document.querySelector('main');
    const t = v.querySelector('.sttop'),
      m = v.querySelector('.thismonth');
    return !!t && !!m && !t.hidden && !!(t.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  ok(
    order && /^Sales tax to pay/.test(topT) && /Q3 2026 \$3,196\.95 Nov 2, 2026 (?:usual date, check your letter )?(late|1 month late: file and pay now; penalties grow) Not paid I paid Q3 2026/.test(topT),
    '1. Q3 2026 is the first card on Money, above the month: "' + topT + '"',
  );
  ok(/\+ 2 earlier periods not marked paid/.test(topT), '1. the earlier ones are one line under it (2025 is settled: fixw29)');
  const cq = flat(await page.locator('main .catchtop').innerText().catch(() => ''));
  ok(!/sales tax quarter/.test(cq) && (await page.locator('main .taxbefore .stbeforeq').count()) === 0, '1. no sales tax quarter is "before the app" ("' + cq.slice(0, 120) + '")');
  ok((await page.locator('main .stlist tbody').textContent()).includes('Settled with 2025 (you said so)'), '1. 2025 filed and settled settles its sales tax too (fixw29)');
  await shot('taxpaid-w28-top', 'main .sttop');
  await top.locator('button', { hasText: 'I paid Q3 2026' }).click();
  await page.waitForTimeout(300);
  const amt = await top.locator('input[aria-label="Amount paid ($)"]').inputValue();
  ok(amt === '3196.95', '1. the amount starts at what is owed (' + amt + ')');
  await top.locator('input[aria-label="Day you paid"]').fill('2026-10-20');
  await top.locator('button', { hasText: 'Save' }).click();
  await page.waitForTimeout(5000);
  const rec = await page.evaluate(() => SSApp.state().duties.main.stPaid);
  ok(rec.length === 1 && rec[0].from === '2026-07-01' && rec[0].d === '2026-10-20' && rec[0].amt === 3196.95 && !rec[0].before, '1. saved with its amount and day (' + JSON.stringify(rec) + ')');
  // fixw35: paid rows may sit in the folded "Paid (N)" list, so read text, not what is on screen
  const q3 = (await page.locator('main .stlist tbody tr').allTextContents()).map(flat).find(r => /^Q3 2026/.test(r)) || '';
  ok(/Paid \$3,196\.95 on Oct 20/.test(q3) && !/before the app/.test(q3), '1. the row reads "' + q3 + '"');
  const top2 = flat(await top.innerText().catch(() => ''));
  ok(/Q2 2026/.test(top2) && !/Q3 2026/.test(top2), '1. the top card moves on to Q2 2026 ("' + top2.slice(0, 80) + '")');

  // ---------- 1, 2. Some starts unticked; ticks kept across a redraw and a reload (fixw29: the year question) ----------
  await store({ importBefore: '2026-01-01', settle: true, estNo: ['2026-Q1', '2026-Q2', '2026-Q3'] });
  await go('#/money');
  const ask = flat(await page.locator('main .catchtop').textContent().catch(() => ''));
  ok(/Did you pay 2026's taxes so far\? 3 sales tax quarters\./.test(ask) && !/2025's taxes/.test(ask), '1. 2025 is settled; 2026 quarters are asked: "' + ask.slice(0, 160) + '"');
  await page.locator('main .catchtop .yrrow[data-y="2026"] button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(300);
  // fixw30 (a07): Paid / Not paid / Don't know yet, starting at Don't know yet
  const boxes = page.locator('main .catchtop .yrsome > label > select');
  ok((await boxes.count()) === 3 && (await boxes.evaluateAll(l => l.every(x => x.value === ''))), '2. Some starts unanswered');
  await boxes.nth(2).selectOption('paid');
  await page.evaluate(() => SSApp.route());
  await page.waitForTimeout(5000);
  const kept = await page.locator('main .catchtop .yrsome > label > select').evaluateAll(l => l.map(x => x.value === 'paid'));
  ok(kept.join() === 'false,false,true', '2. a redraw keeps the tick (' + kept + ')');
  await page.reload();
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales, null, { timeout: 20000 });
  await go('#/money');
  const kept2 = await page.locator('main .catchtop .yrsome > label > select').evaluateAll(l => l.map(x => x.value === 'paid'));
  ok(kept2.join() === 'false,false,true', '2, 4. after a reload: still open, the tick kept (' + kept2 + ')');
  await page.locator('main .catchtop .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(4000);
  const rec2 = await page.evaluate(() => SSApp.state().duties.main.stPaid.map(x => x.from + ':' + x.amt));
  // fixw32 (a07): Paid shows what was sent, filled in with the tax collected (empty would save no amount)
  ok(rec2.join() === '2026-07-01:3196.95', '2. only the ticked quarter is saved, with the amount shown (' + rec2 + ')');

  // ---------- 3, 4. no profit this year: no income tax anywhere; before answering: one figure ----------
  await store({ exp: [{ id: 'big', site: 'main', date: '2026-01-05', cat: 'Rent or mortgage', amt: 400000, note: 'test' }] });
  await go('#/money');
  const o3 = await owed();
  const lab3 = flat(await page.locator('main .head .headline .biglabel').innerText().catch(() => ''));
  ok(o3.inc === 0 && !/income tax/.test(lab3), '3. no profit this year: no income tax in the headline ("' + lab3 + '", inc ' + o3.inc + ')');
  ok(
    (await page.evaluate(() => [SSApp.daySales.monthInc(1000, 0.28, 0), SSApp.daySales.monthInc(1000, 0.28, 100), SSApp.daySales.monthInc(1000, 0.28, null)].join())) === '0,100,280',
    '3. monthInc: nothing with no tax this year, capped at what the year needs',
  );
  await go('#/week/2026-12-20', 5000);
  const wk = flat(await page.locator('main .card').first().innerText().catch(() => ''));
  ok(!/income tax/.test(wk), '3. Weekly: no income tax either');
  // 4: a store with estimated payments not answered
  await store({});
  await go('#/money');
  const o4 = await owed();
  const parts = flat(await page.locator('main .setaside .saparts').innerText().catch(() => ''));
  const pt4 = await page.evaluate(() => SSApp.daySales.payTaxNow().amt); // fixw37 (a03): the employer payroll taxes on pay so far are in the sum
  ok(
    // fixw29 (anchor 17): what is surely owed, then "Tell us which past taxes you paid (…) ›" on its own line
    o4.asks > 0 && parts.includes(' = $' + (Math.round((o4.left + pt4) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }) + ' still to set aside, if the periods not answered were paid.') && /Tell us which past taxes you paid \(.+\) ›$/.test(parts) && !/if not|If the/.test(parts),
    '4. one figure, no best and worst case: "' + parts + '"',
  );
  // fixw35: one top figure; this month's income tax is a step under "How we got this ›" (a fold right there)
  const lab4 = flat(await page.locator('main .head .headline').textContent().catch(() => ''));
  ok(/, after (bills due and )?income tax/.test(lab4) && /How we got this ›/.test(lab4) && /− \$[\d,]+ income tax \([\d.]+% of Left, your Tax year rate\) = \$[\d,]+: the top figure\./.test(lab4), '3. the headline names this month\'s share and shows how: "' + lab4.slice(0, 300) + '"');
  ok((await page.locator('main .head .headline details.headhow summary', { hasText: 'How we got this' }).count()) === 1, '3. "How we got this" opens right there');
  await shot('taxpaid-w28-head', 'main .head');

  // ---------- 5. Still to send: each tax with its own day ----------
  const est = [
    { id: 'x1', y: 2026, q: 'Q1', amt: 1961, to: 'both', date: '2026-04-15' },
    { id: 'x2', y: 2026, q: 'Q2', amt: 1000, to: 'both', date: '2026-06-15' },
  ];
  await store({ est, estNo: ['2026-Q3'], settle: true });
  await page.evaluate(() => {
    // the quarters gone by are paid, so only this quarter's sales tax is left
    const d = SSApp.state().duties.main;
    d.stPaid = ['2025-01-01', '2025-04-01', '2025-07-01', '2025-10-01', '2026-01-01', '2026-04-01', '2026-07-01'].map((f, i) => {
      const t = new Date(f + 'T12:00:00');
      t.setMonth(t.getMonth() + 3);
      return { id: 'p' + i, from: f, to: SSApp.isoDay(t), d: '2026-01-01', amt: 1 };
    });
    SSApp.save(true);
  });
  await go('#/money');
  const send = flat(await page.locator('main .head .headline .headsend').innerText().catch(() => ''));
  ok(/^Still to send: \$3,522 sales tax by Feb 1 · \$[\d,]+ 2026 income tax by Jan 15( \(may be low\))?\./.test(send), '5. each tax with its own day: "' + send + '"');
  await page.evaluate(() => {
    delete SSApp.state().duties.main.a.salesTax;
    SSApp.save(true);
  });
  await go('#/money');
  const send2 = flat(await page.locator('main .head .headline .headsend').innerText().catch(() => ''));
  // fixw30 (a05, a06): the quarterly guess, labelled, with Yes / Change
  // fixw31 (anchor 19, a01): a moved due day says why, with a guessed schedule too
  // fixw33 (a04): at this store's pace Wisconsin has it file monthly, so the guess is monthly (December, due Dec 31 for November)
  // fixw34 (a05, a06): November (due Dec 31) and December so far (due Feb 1) are two parts, never one sum by Dec 31
  // fixw39 (a05): the top figure takes this month's share, said as "Put aside $X … for December so far"
  ok(/\$[\d,]+ sales tax by Dec 31 \(guess\) for November · December's sales tax so far: \$[\d,]+ \(due Feb 1, guess\) · \$[\d,]+ 2026 income tax by Jan 15( \(may be low\))?\.( Put aside \$[\d,]+ for income tax for December so far( \(may be low\))?( \(\$[\d,]+ of it goes out Jan 15\))?\.)?( Our income tax estimate is probably too LOW until you count your stock on Dec 31 \(what it cost you\) ›)? Do you file sales tax every month\? Yes · No, change/.test(send2), '5. no schedule picked: "' + send2 + '"');

  // ---------- 6. missed and short estimated tax ----------
  const miss = flat(await page.locator('main .taxblock .taxmissed').first().innerText().catch(() => ''));
  ok(/^Sep 15, 2026 \(\$[\d,]+\) is past due; Q2 2026 is short \$961\. Pay at irs\.gov\/payments\./.test(miss), '6. "' + miss.slice(0, 120) + '"');
  const pen = page.locator('main .taxblock .taxmissed details.penfold');
  ok((await pen.count()) === 1 && !(await pen.evaluate(d => d.open)) && /underpayment penalty/.test(await pen.textContent()), '6. the penalty line is folded');
  await shot('taxpaid-w28-missed', 'main .taxblock');

  // ---------- 7. Ohio twice a year ----------
  await store({ state: 'ohio', freq: 'half', settle: true });
  await go('#/money');
  const sa = flat(await page.locator('main .setaside').innerText().catch(() => ''));
  ok(/Jul–Dec 2026 due Jan 25, 2027 \(Jan 23 is a Saturday\)/.test(sa), '7. Ohio: Jan 25 says why (' + (sa.match(/Sales tax you collected[^.]*\.[^.]*\./) || [''])[0] + ')');
  const src = await page.evaluate(() => {
    const a = [...document.querySelectorAll('main .setaside a')].find(x => /codes\.ohio\.gov/.test(x.href));
    return a ? a.textContent.trim() : '';
  });
  ok(src === "Ohio's tax site" && !/Due day from ,/.test(sa), '7. the source is named ("' + src + '")');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
