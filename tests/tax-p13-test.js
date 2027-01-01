// Run: node tests/tax-p13-test.js [screenshot folder]
// fixp13-tax (bot p28 rescore: the owner getting 2026 ready for the accountant on Jan 1, 2027). Demo app on a phone
// (390 wide), store time America/Chicago, clock pinned to Fri Jan 1 2027, 10 AM there, the lived store's year of typed
// sales (tests/playtest/books-seed.js), no Shopify, a $24,000 owner draw on Dec 15:
//   1. Jan 15's IRS / Wisconsin split after a $1,000 IRS payment for Q1: Q1's short part is not in Jan 15's figure, so
//      Jan 15 goes by the rate's shares (it moved about $176 from the IRS to Wisconsin)
//   2. Gift cards: "Owed on Dec 31" adds the register's own balance typed on the year-end page
//   3. Money's December spending box: the draw is below the Total, "not spending"
//   4. A year that is over: no "moves before Dec 31" subtitle or sliders; what is left is "already past due"
//   5. Today's "Everything at a glance" count is the page's count
//   6. Year-end page: "1 of 4 payments recorded (Q1 short $X)"
//   7. Year-end plan's "per $1 written off" says which rate it is next to Tax year's
//   8. Tax year 2026 does not warn of no-store expenses dated 2027
//   9. Monthly burn rate leaves owner draws out and says so
//  10. "Card fees" with no Shopify; one receipt photo wording on the year-end page and Tax records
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

  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site].quick = { step: 5, done: true, doneAt: '2026-01-10T12:00:00Z' };
    S.exp.push({ id: 'p13dr', site: S.site, date: '2026-12-15', cat: 'Owner draw or personal', amt: 24000, payee: 'Owner', note: 'Owner draw', status: 'ok', at: new Date().toISOString() });
    S.exp.push({ id: 'p13st', site: '', date: '2027-01-01', cat: 'Supplies', amt: 62, payee: 'Shop C', status: 'ok', at: new Date().toISOString() });
    S.booksYear = 2026;
    SSApp.save(true);
  });
  const money$ = s => +String(s).replace(/[$,]/g, '');

  await step('1', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = S.payroll || {};
      S.payroll.est = [{ id: 'p13q1', y: 2026, q: 'Q1', to: 'fed', date: '2026-04-15', amt: 1000, own: true, at: new Date().toISOString() }];
      S.payYear = 2026;
      SSApp.save(true);
    });
    await go('#/ownerpay', 'owner', 3500);
    const t = await main();
    const sp = flat(await page.locator('main .estsplit').first().innerText().catch(() => ''));
    const j = sp.match(/IRS about \$([\d,]+) · Wisconsin about \$([\d,]+)/),
      q = t.match(/Short \$[\d,]+ \(IRS about \$([\d,]+) · Wisconsin about \$([\d,]+)\)/);
    ok(!!j && !!q, '1. the Jan 15 split and the Q1 short line are there (' + sp.slice(0, 80) + ' | ' + (q ? q[0] : 'no short line') + ')');
    if (j && q) {
      const jf = money$(j[1]), js = money$(j[2]), qf = money$(q[1]) + 1000, qs = money$(q[2]);
      ok(Math.abs(jf - qf) <= 1 && Math.abs(js - qs) <= 1, '1. Jan 15 is a quarter in the same shares: IRS $' + jf + ' / WI $' + js + ' vs Q1 IRS $' + qf + ' / WI $' + qs);
    }
    await shot('tax-p13-split');
    // Q2 and Q3 said not paid: Jan 15's figure holds them and Q1's short part, so Q1 keeps its own split
    await page.evaluate(() => { const S = SSApp.state(); S.payroll.estNo = ['2026-Q2', '2026-Q3']; SSApp.save(true); });
    await go('#/ownerpay', 'owner', 3500);
    const t2 = await main(),
      sp2 = flat(await page.locator('main .estsplit').first().innerText().catch(() => '')),
      j2 = sp2.match(/IRS about \$([\d,]+) · Wisconsin about \$([\d,]+) \(what each payment still needs\)/),
      pay = money$((t2.match(/Pay about \$([\d,]+) by Jan 15/) || [])[1] || 0),
      q2 = t2.match(/Short \$[\d,]+ \(IRS about \$([\d,]+) · Wisconsin about \$([\d,]+)\)/);
    const rest = q2 && (await page.evaluate(a => SSApp.books.incSplit(a), pay - money$(q2[1]) - money$(q2[2])));
    ok(!!j2 && !!rest && Math.abs(money$(j2[2]) - money$(q2[2]) - rest.st) <= 1 && Math.abs(money$(j2[1]) - money$(q2[1]) - rest.fed) <= 1,
      '1. with earlier ones in the figure, Q1 keeps its own split (' + sp2.slice(0, 90) + ' | pay ' + pay + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.payroll.estNo = []; SSApp.save(true); });
  });

  await step('6', async () => {
    await go('#/yearpack', 'owner', 5000);
    const est = flat(await page.locator('main .packrow[data-k="est"]').innerText());
    ok(/1 of 4 payments recorded \(Q1 short \$[\d,]+\)/.test(est), '6. the year-end page says Q1 is short (' + est.slice(0, 90) + ')');
    const rc = flat(await page.locator('main .packrow[data-k="rcpt"]').innerText());
    ok(/Receipt photos stay in the app \(Expenses, each line\), not in the zip/.test(rc), '10. year-end page receipt photo wording (' + rc.slice(-90) + ')');
    await page.fill('main .packreg input', '1240');
    await page.locator('main .packreg button').click();
    await page.waitForTimeout(1500);
  });

  await step('2', async () => {
    await go('#/giftlist', 'owner', 2500);
    const g = flat(await page.locator('main .gcmonthend').innerText());
    ok(/Owed on Dec 31: \$1,240\.00 \(with \$1,240\.00 on your register's own cards, typed on the year-end page\)/.test(g), '2. Gift cards adds the register balance (' + g.slice(0, 110) + ')');
  });

  await step('3', async () => {
    await go('#/money', 'owner', 4000);
    const box = flat(await page.locator('main .monthspend').first().innerText());
    const tot = money$((box.match(/Total: (\$[\d,.]+)/) || [])[1] || 0);
    ok(/December spending/.test(box) && !/^.*Owner draw or personal:/.test(box.split('Total:')[0]), '3. the draw is not in the list above the Total');
    ok(tot > 0 && tot < 24000 && /Owner draws: \$24,000\.00 \(not spending, not in the Total\)/.test(box), '3. the draw is below the Total (' + box.slice(-140) + ')');
  });

  await step('4', async () => {
    await page.evaluate(() => (SSApp.state().booksYear = 2026));
    await go('#/yearend', 'owner', 6000);
    const le = flat(await page.locator('main .head p.muted').first().innerText());
    ok(!/really pay off|before Dec 31/.test(le), '4. the Year-end plan subtitle for 2026 (' + le + ')');
    const t = await main();
    ok(!/due in the later payments/.test(t) && /Already past due: about \$[\d,]+ \(Q1 short \$[\d,]+, Q2 and Q3 not recorded as paid\)/.test(t), '4. the rest is already past due (' + ((t.match(/Savings goal:[^]*?(?=Penalty|$)/) || [''])[0]).slice(0, 220) + ')');
    const st = t.match(/(\d+)¢ Tax saved per \$1 written off[^.)]*\)?/);
    ok(!!st && /by the brackets \(Tax year and the set-aside use 28%, with a cushion\)/.test(st[0]), '7. the per-$1 figure says which rate it is (' + (st ? st[0] : 'none') + ')');
    ok(!/Card and Shopify fees/.test(t), '10. no "Shopify" fees for a store with no Shopify');
    await shot('tax-p13-yearend');
    await go('#/books', 'owner', 6000);
    const b = await main();
    ok(!/Spending before December 31 to save tax/.test(b), '4. Tax year 2026 has no "spend before Dec 31" sliders on Jan 1 2027');
    ok(!/expenses? (need|have) no store|has no store/.test(b), '8. Tax year 2026 does not count a no-store expense dated 2027');
    ok(/before owner draws/.test(b) && /Owner draws in those months: \$24,000\.00 \(left out: you pick when to take them\)/.test(b), '9. the burn rate leaves the draw out and says so');
    await page.evaluate(() => (SSApp.state().booksYear = 2027));
    await go('#/books', 'owner', 6000);
    const b7 = await main();
    ok(/Spending before December 31 to save tax/.test(b7), '4. this year still has them');
    ok(/no store/.test(b7), '8. 2027 still says it');
    await page.evaluate(() => (SSApp.state().booksYear = 2026));
    await go('#/taxsum', 'owner', 5000);
    ok(/Receipt photos stay in the app \(Expenses, each line\), not in the download/.test(await main()), '10. Tax records: the same receipt photo wording');
  });

  await step('5', async () => {
    await go('#/home', 'owner', 7000);
    const tile = flat(await page.locator('main .gltoday').textContent());
    await go('#/glance', 'owner', 2500);
    const pg = flat(await page.locator('main .glsum').innerText());
    const n = s => (s.match(/(\d+) for today/) || [])[1];
    ok(!!n(tile) && n(tile) === n(pg), '5. Today tile "' + tile + '" and the page "' + pg + '" agree');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
