// Run: node tests/household-test.js [screenshot folder]
// Household money (#/household), owner only, in the demo app with made-up numbers (never anyone's real ones):
//   A. tax math: head of household and the child tax credit lower the tax; married separate costs more than joint
//   B. the screen: every tab opens, money between partners is counted once, the what-ifs show half and 3/4 booked
//   C. staff and managers can't open it
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = (tier, hash) => page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); location.hash = o.hash; A.route(); }, { tier, hash });
    const txt = () => page.locator('main').innerText();

    // A. math
    const m = await page.evaluate(() => { const H = SSApp.household;
      return { single: H.taxYear(2026, 60000, 0, 'single', 0).total, hoh: H.taxYear(2026, 60000, 0, 'hoh', 0).total, kid: H.taxYear(2026, 60000, 0, 'single', 1).total,
        mfj: H.taxYear(2026, 60000, 30000, 'mfj', 0).total, mfs: H.taxYear(2026, 60000, 0, 'mfs', 0).total + H.taxYear(2026, 0, 30000, 'mfs', 0).total,
        owe: H.oweCost(10000, 0, 12, false).total, owePlan: H.oweCost(10000, 0, 12, true).total, wi: H.oweCost(0, 10000, 12, false).total, loan: H.loanCost(10000, 10, 12), card: H.cardCost(10000, 24, 12),
        pay: H.payoffMonths([{ b: 10000, apr: 0 }], 1000), never: H.payoffMonths([{ b: 10000, apr: 24 }], 100) }; });
    ok(m.hoh < m.single, tag + ': head of household pays less than single (' + Math.round(m.single - m.hoh) + ')');
    ok(m.single - m.kid >= 2200 && m.single - m.kid < 2260, tag + ': one child takes $2,200 off (plus a Wisconsin $700 exemption)');
    ok(m.mfs > m.mfj, tag + ': married separate costs more than joint');
    ok(m.owe > 1400 && m.owe < 1480, tag + ': owing the IRS $10,000 a year costs about $1,430 (8% interest + 6% penalty): ' + Math.round(m.owe));
    ok(m.owePlan < m.owe - 250, tag + ': a payment plan halves the penalty');
    ok(Math.round(m.wi) === 2300, tag + ': Wisconsin a year: 12% for 3 months, 18% after, plus the 6.5% fee (' + Math.round(m.wi) + ')');
    ok(Math.round(m.loan) === 1000 && m.card > 2600 && m.card < 2700, tag + ': loan and card costs (' + Math.round(m.loan) + ', ' + Math.round(m.card) + ')');
    ok(m.pay === 10 && m.never === null, tag + ': payoff months (10, and never when interest outruns the payment)');

    // B. screen
    await go('owner', '#/household'); await page.waitForTimeout(400);
    ok(/Start with the usual list/.test(await txt()), tag + ': owner sees the starter list');
    await page.getByRole('button', { name: 'Start with the usual list' }).click(); await page.waitForTimeout(200);
    await page.evaluate(() => { const d = SSApp.state().household; d.costs.forEach((x, i) => x.amt = 100 + i);
      d.costs.find(x => x.support).amt = 500; d.store = { mode: 'typed', typed: 4000 };
      d.partner = { on: true, name: 'Pat' }; d.incomes.push({ id: 'a', t: 'Job', amt: 2500, per: 'month', who: 'partner' }, { id: 'b', t: 'Support', amt: 500, per: 'month', who: 'partner', fromMe: true });
      d.costs.push({ id: 'c', t: 'Rent', amt: 1000, per: 'month', who: 'partner', side: 'home' }); d.whatif = { rentFull: 2000, grow: 10, kidCost: 300 }; SSApp.save(true); });
    const T = await page.evaluate(() => SSApp.household.totals(null));
    ok(Math.abs(T.together.inn - (T.takeHome + 2500)) < 1, tag + ': support counted once in "coming in"');
    ok(Math.abs(T.together.mine - (T.basics - 500)) < 1, tag + ': support left out of my basics in the household view');
    for (const t of ['Bare minimum', 'Real income', 'Together', 'Taxes', 'Life events', 'What if']){
      await page.getByRole('tab', { name: t }).click(); await page.waitForTimeout(250);
      const s = await txt(); ok(!/\bnull\b|NaN|undefined/.test(s), tag + ': ' + t + ' tab shows no null/NaN');
      if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'household-' + t.replace(/ /g, '-') + '.png'), fullPage: true }); }
    const w = await txt();
    await page.getByRole('tab', { name: 'Taxes' }).click(); await page.waitForTimeout(250);
    const tx = await txt(); ok(/What if I don't set the tax aside/.test(tx) && /Owe the IRS and Wisconsin/.test(tx) && /File on time, always/.test(tx) && /has to earn more than/.test(tx), tag + ': tax-as-working-capital card with the loan and card side by side');
    // Round 55 (Dec 22): one tax number to save, the same on Real income and Taxes, and left over counts it.
    const T2 = await page.evaluate(() => { const t = SSApp.household.totals(null); return { set: t.setAside, steady: t.steady, cu: t.tw.catchUp, left: t.left, take: t.takeHome, basics: t.basics }; });
    const line1 = (tx.match(/Save \$[\d,]+ a month until April 15/) || [''])[0];
    await page.getByRole('tab', { name: 'Real income' }).click(); await page.waitForTimeout(250);
    const ri = await txt(), line2 = (ri.match(/Save \$[\d,]+ a month until April 15/) || [''])[0];
    if (T2.cu > T2.steady * 1.1) {
      ok(line1 && line1 === line2, tag + ': Taxes and Real income say the same "Save $X a month until April 15" (' + line1 + ' / ' + line2 + ')');
      ok(Math.abs(T2.set - T2.cu) < 1 && /After that, a typical month is about/.test(ri) && /Set aside for tax until Apr 15/.test(ri), tag + ': the catch-up is the set-aside until April, the steady month second');
    } else ok(/Save about \$[\d,]+ a month: this year's tax over 12 months/.test(ri), tag + ': early in the year the steady number is the one to save');
    ok(Math.abs(T2.left - (T2.take - T2.basics)) < 1, tag + ': left over subtracts the set-aside the screen shows');
    if (OUT && tag === 'phone') { await page.locator('.taxline').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'household-taxline.png') }); }
    await page.getByRole('tab', { name: 'What if' }).click(); await page.waitForTimeout(250);
    ok(/Rentals half booked/.test(w) && /Rentals 3\/4 booked/.test(w) && /Another child/.test(w) && /Store sales up 10%/.test(w), tag + ': what-ifs for rentals, growth and another child');
    ok(/Not tax, legal or benefits advice/.test(w), tag + ': marked general info');

    // C. other levels
    for (const tier of ['manager', 'staff']){ await go(tier, '#/household'); await page.waitForTimeout(300);
      ok(!/Bare minimum a month|Try a what-if/.test(await txt()), tag + ': ' + tier + ' can\'t see household money'); }
    ok(!errs.length, tag + ': no page errors ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All household money checks passed.'); process.exit(fails ? 1 : 0);
})();
