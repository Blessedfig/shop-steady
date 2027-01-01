// Run: node tests/taxhead-w34-test.js [screenshot folder]
// fixw34 taxhead (anchor 22: a02, a05, a06). The top of Money matches its own tables. Demo store, Sunday Dec 27,
// 2026, Wisconsin, a lived store (books-seed.js), no filing schedule picked (monthly guess).
//   1. (a05, a06) Sales tax held is split by due day: "$X sales tax by Dec 31 (guess) for November · $Y building for
//      Feb 1 (December so far, guess)"; the set-aside names both periods; sendParts (Ask the app) has both parts.
//   2. (a05, a06) Income tax off the top: this month's share (fixw39: never the next payment; Jan 15 is its own
//      line under it); a share over the payment says "Put aside $X ... tonight ($Y of it goes out
//      Jan 15)". No "surely owed".
//   3. (a02) The set-aside line says "+ up to $X not answered yet (Paid? ›)" while past periods are not answered.
//   4. (a02) Estimated tax rows gone by and not answered: fixw35 asks "Not recorded yet: did you pay this?" (past due
//      only after Not paid: tests/taxpaid-w35-test.js).
//   5. (a02) Tax year 2025 after a $3,000 payment: "Paid $3,000.00 · Still to pay", the big figure less $3,000.
//   6. (a02) Tax year 2025 "Record a payment" opens Owner pay on 2025.
//   7. (a02) Lender package: not answered stays off the balance sheet, on a "To check before the bank" page; Print
//      first shows the answer buttons for each.
//   8. (a05) Money's late cards keep their room on the next visit; "Yes, all of 2025" saves at the tap.
//   9. (a06) "Yes, all of 2026 sales tax was paid" stays on the sales tax list while its periods are not answered.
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

  const g = async s => flat(await page.locator(s).first().innerText().catch(() => ''));
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const owed = () => page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { st: o.st, unAmt: o.unAmt, d: { amount: o.d.amount, date: o.d.date }, parts: SSApp.daySales.sendParts(o) }; });
  const y25 = () => page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });

  // ---------- 1. sales tax by due day ----------
  await store({ freq: null });
  await y25();
  await go('#/money', 9000);
  const o1 = await owed();
  const send1 = await g('main .head .headsend');
  ok(o1.st.prevAmt > 0 && o1.st.curAmt > 0, '1. November held and December so far (' + o1.st.prevAmt + ', ' + o1.st.curAmt + ')');
  ok(send1.includes(usd(o1.st.prevAmt) + ' sales tax by Dec 31 (guess) for November · December\'s sales tax so far: ' + usd(o1.st.curAmt) + ' (due Feb 1, guess)') && !send1.includes(usd(o1.st.total) + ' sales tax by'), '1. Still to send: "' + send1.slice(0, 260) + '"');
  const sts = o1.parts.filter(x => x.k === 'st').map(x => x.t);
  ok(sts.some(t => /for November$/.test(t)) && sts.some(t => /^December's sales tax so far: \$[\d,]+ \(due Feb 1, guess\)$/.test(t)), '1. sendParts (Ask the app) has both: ' + JSON.stringify(sts));
  const li1 = await g('main .setaside li:has-text("Sales tax you collected")');
  ok(/: \$[\d,.]+ for November 2026, due Dec 31, 2026 \(guess\) \+ \$[\d,.]+ for December 2026 so far, due Feb 1, 2027 \(guess\)\./.test(li1), '1. set-aside: "' + li1 + '"');
  await shot('taxhead-w34-head', 'main .head');

  // ---------- 2. income tax: one rule ----------
  // fixw35: the top figure's income tax step is under "How we got this ›"
  const lab2 = flat(await page.locator('main .head .headhow').textContent().catch(() => ''));
  ok(/− \$[\d,]+ income tax \([\d.]+% of Left, your Tax year rate\) = /.test(lab2) && / Put aside \$[\d,]+ for income tax for December so far( \(may be low\))? \(\$[\d,]+ of it goes out Jan 15\)\./.test(send1), '2. share over the payment: "' + lab2 + '" / tonight line');
  ok(!/surely owed|at least/.test(await g('main .setaside .saparts')), '2. no "surely owed"');
  await page.locator('main .catchtop .yrrow[data-y="2026"] button', { hasText: 'Not yet' }).click();
  await page.waitForTimeout(7000);
  const o2 = await owed();
  const lab2b = flat(await page.locator('main .head .headhow').textContent().catch(() => ''));
  // fixw39 (a05): the answer never moves the top figure: still this month's share; Jan 15 is its own line
  const send2 = await g('main .head .headsend');
  ok(o2.d.date === '2027-01-15' && /income tax \([\d.]+% of Left, your Tax year rate\) = /.test(lab2b) && send2.includes(usd(o2.d.amount) + ' 2026 income tax by Jan 15'), '2. the Jan 15 payment is its own line, not the top figure: "' + lab2b.slice(0, 200) + '" / "' + send2.slice(0, 200) + '" (' + o2.d.amount + ')');
  await go('#/home', 8000);
  const needs2 = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(needs2.some(t => /Income tax estimate/.test(t) && t.includes(usd(o2.d.amount)) && /Jan 15/.test(t)), '2. Today names the same payment');

  // ---------- 3. + up to $X not answered ----------
  await store({ freq: null });
  await y25();
  await go('#/money', 9000);
  const o3 = await owed();
  const sa3 = await g('main .setaside p.samain');
  // fixw38 (a05, a06, a07): no "up to $X" before the owner picks Some or Not yet; it says past taxes are not in it
  ok(o3.unAmt >= 1 && sa3.includes('Set aside for tax: about ') && sa3.includes(' + past taxes not answered yet (Paid? ›)') && !/up to \$/.test(sa3), '3. "' + sa3.slice(0, 160) + '"');

  // ---------- 4. past due rows ----------
  const r4 = await g('main .taxblock .esttable tbody tr[data-q="2026-Q1"]');
  ok(/^Apr 15 Not recorded yet: did you pay this\? Paid · Not paid/.test(r4) && !/Past due|penalt/.test(r4), '4. "' + r4 + '"');
  const r4b = await g('main .taxblock .esttable tbody tr[data-q="2026-Q4"]');
  ok(!/Past due/.test(r4b), '4. Jan 15, 2027 is not past due ("' + r4b + '")');

  // ---------- 9. sales tax "Yes, all of 2026" stays on the list ----------
  await page.evaluate(() => (document.querySelector('main details.stlist').open = true));
  // fixp10 (p24): the button names the months it covers (November is not due yet on Dec 27)
  const yy = page.locator('main .styryes button', { hasText: 'Yes, January to October 2026 sales tax was paid' });
  ok((await yy.count()) === 1, '9. the year button is on the sales tax list');
  await yy.click();
  await page.waitForTimeout(7000);
  // fixp12 (p28 #3): the quick path keeps each month's collected amount, said as such (col), with no day
  const n9 = await page.evaluate(() => (SSApp.state().duties.main.stPaid || []).filter(x => x.from >= '2026-01-01' && !x.d && (x.amt == null || x.col)).length);
  ok(n9 === 10 && (await page.locator('main .styryes').count()) === 0, '9. marks 2026\'s 10 months paid, no days made up (' + n9 + ')');

  // ---------- 8. room kept; Yes saves at the tap ----------
  await store({ freq: null });
  await go('#/money', 9000);
  const hm = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ss-money-h') || '{}'));
  ok(hm.maincatchtop > 0, '8. Money remembers the question card height (' + JSON.stringify(hm) + ')');
  // the card as it is put on the page (before it fills): watched as it is added
  await page.evaluate(() => {
    window.__hold = null;
    const mo = new MutationObserver(() => {
      const c = document.querySelector('main .catchtop');
      if (c && !window.__hold) window.__hold = { hid: c.hidden, mh: c.style.minHeight, wait: !!c.querySelector('.holding') };
    });
    mo.observe(document.body, { childList: true, subtree: true });
    location.hash = '#/x';
    location.hash = '#/money';
  });
  await page.waitForTimeout(1500);
  const hold = await page.evaluate(() => window.__hold);
  ok(hold && !hold.hid && parseInt(hold.mh) > 0 && hold.wait, '8. on the next visit it keeps its room before it fills (' + JSON.stringify(hold) + ')');
  await page.waitForTimeout(9000);
  await page.locator('main .catchtop .yrrow[data-y="2025"] button', { hasText: 'Yes, all of 2025' }).click();
  const a8 = await page.evaluate(() => ((SSApp.state().duties.main.yrPaid || {})[2025] || {}).a);
  ok(a8 === 'yes', '8. "Yes, all of 2025" is saved at the tap (' + a8 + ')');
  await page.waitForTimeout(6000);

  // ---------- 5, 6. Tax year 2025 ----------
  await store({ freq: null });
  await page.evaluate(() => { const S = SSApp.state(); S.payroll.est = [{ id: 'w34', y: 2025, q: 'Q2', amt: 3000, date: '2025-06-16', to: 'fed' }]; S.booksYear = 2025; delete S.booksYearAt; delete S.payYear; SSApp.save(true); });
  await go('#/books', 9000);
  const st5 = await page.evaluate(() => { const s = [...document.querySelectorAll('main .stat')].find(x => /Set aside for tax/.test(x.textContent)); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
  const big = +((st5.match(/^\$([\d,.]+)/) || ['', '0'])[1].replace(/,/g, ''));
  ok(/Paid \$3,000\.00 · Still to pay, income tax only, all of 2025/.test(st5) && big > 0, '5. "' + st5 + '"');
  await shot('taxhead-w34-taxyear', 'main .stat:has-text("Set aside for tax")');
  const rec = page.locator('main .taxdue a', { hasText: 'Record a payment' }).first();
  ok((await rec.count()) === 1, '6. Tax year 2025 has "Record a payment"');
  await rec.click();
  await page.waitForTimeout(4000);
  const py = await page.evaluate(() => SSApp.state().payYear);
  ok(/#\/ownerpay/.test(page.url()) && py === 2025, '6. Owner pay opens on 2025 (' + py + ')');

  // ---------- 7. lender package ----------
  await store({ freq: null });
  await page.evaluate(() => { delete SSApp.state().payYear; SSApp.save(true); });
  await go('#/money', 8000);
  await go('#/loanpack', 8000);
  const bs7 = await g('.lr-pack section:has-text("4. Balance sheet")');
  const chk7 = await g('.lr-pack section.lr-check');
  ok(!/not confirmed/.test(bs7) && /^To check before the bank/.test(chk7) && /Back sales tax/.test(chk7), '7. off the balance sheet, on the check page ("' + chk7.slice(0, 200) + '")');
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; window.confirm = () => true; });
  await page.locator('button:has-text("Print or save as PDF")').click();
  await page.waitForTimeout(400);
  const nc7 = await g('main .lr-ncask');
  ok(/^Paid, still owed, or don't know\?/.test(nc7) && (await page.locator('main .lr-ncask .lr-answer li').count()) >= 1 && (await page.evaluate(() => window.__printed)) === 0, '7. Print asks each first: "' + nc7.slice(0, 200) + '"');
  await shot('taxhead-w34-print', 'main .lr-ncask');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
