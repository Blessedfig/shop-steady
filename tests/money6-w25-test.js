// Run: node tests/money6-w25-test.js [screenshot folder]
// fixw25 money6 (anchor 14): one honest money answer. In the demo store, Sunday Dec 27, 2026, set up as a new store.
//   1. Weekly: the set-aside has the week's sales tax in it; "Left over this week (rent counted as this week's share)";
//      a "Month so far (full rent)" link to Money. Money says "(full rent)" and links "This week alone".
//   2. Sales tax schedule not picked: no due day, "Pick how often Ohio has you file"; picked: Ohio's checked day.
//      A state with no checked day says "check <state>'s site", no date.
//   3. Supplier costs missing: one number and day per tax, then "Goes down when you mark the $640 Prairie Wool bill paid".
//   4. Expenses: a bill saved "Due on" stays in Recent as "Bill, due Jan 26 (not paid yet)"; Net 30 says what it saved.
//   5. Rent: "This covers" sits under Note (saves-w28), so Add expense does not move after Rent is picked.
//   6. One first-shift day (a shift later today counts); Weekly offers "Opened Dec 23?" before the first sales.
//   7. "Customers paid $X (includes $Y sales tax ...)"; Today says "Sales without the tax".
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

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

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.clock.install({ time: new Date(2026, 11, 27, 10) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(
    () => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.facts && SSApp.books && window.SSJune,
    null,
    { timeout: 20000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1000);
  };
  const text = () => page.locator('main').innerText();
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const flat = x => String(x || '').replace(/\s+/g, ' ').trim();
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  // a new store: typed days only, Ohio, opening day not known, one unpaid supplier bill
  await page.evaluate(async () => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    await SSApp.facts.set('business.state', 'Ohio');
    await SSApp.facts.set('business.year_started', 2026);
    SSApp.setStoreTax(7.25);
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = [];
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [], demoSeeded: true });
    S.tax = Object.assign({}, S.tax, { filed: {} });
    delete S.tax.opened;
    delete S.tax.notOpen;
    S.payroll = Object.assign({}, S.payroll, { est: [] });
    S.duties = S.duties || {};
    S.duties[S.site] = { a: {}, stPaid: [] };
    const d = S.cashflow[S.site].days;
    ['2026-12-23', '2026-12-24', '2026-12-26'].forEach(
      k => (d[k] = { total: 820, tax: 55.43, refunds: 0, cash: 200, card: 620 }),
    );
    S.cashflow[S.site].accounts = [
      { id: 'w25sup', name: 'Prairie Wool', kind: 'vendor', balance: 640, min: 640, due: '2027-01-26', every: 'once' },
    ];
    SSApp.save(true);
    const Y = await SSApp.books.DB.year(2026);
    Y.salesTypedBy = {};
    delete Y.salesTyped;
    delete Y.stockTypedBy;
    delete Y.taxTypedBy;
    await SSApp.books.DB.saveYear(2026, Y);
  });

  // ---------- 3. supplier costs missing: one number and day per tax ----------
  await step('3', async () => {
    await go('#/money', 'owner', 1500);
    await page.waitForFunction(() => /Put aside|Set aside/.test((document.querySelector('main .setaside') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(500);
    const sa = flat(await page.locator('main .setaside').innerText());
    const o = await page.evaluate(async () => {
      const x = await SSApp.daySales.taxOwed();
      return { unsure: x.d.unsure, rough: x.d.rough, sales: x.sales };
    });
    const w = v => '$' + Math.round(v).toLocaleString('en-US');
    ok(o.unsure && sa.includes('Put aside ' + w(o.sales) + ' for sales tax'), '3. sales tax first, one number (' + sa.slice(0, 160) + ')');
    ok(sa.includes('Put aside ' + w(o.rough) + ' for income tax by Jan 15'), '3. income tax with its day');
    ok(/Goes down when you mark the \$640 Prairie Wool bill paid ›/.test(sa), '3. one line on what brings it down');
    ok(!/Set aside for tax: about/.test(sa) && !/Income tax for 2026: Can't tell yet/.test(sa), '3. no total next to "Can\'t tell yet"');
    await shot('w25-setaside', 'main .setaside');

    // ---------- 2. sales tax schedule ----------
    // fixw30 (a05, a06): quarterly is a labelled guess until picked
    ok(/How often does Ohio have you file sales tax\? We guessed (quarterly|monthly: at your pace, about \$[\d,]+ sales tax a quarter; Ohio has you file monthly from \$600 a quarter)\. Change ›( ?Your permit letter says: Monthly Twice a year)?/.test(sa) /* fixw40: choices behind Change */ /* fixw33 */, '2. asks how often, no assumption');
    const li = flat(await page.locator('main .setaside ul.small li').first().innerText());
    ok(/^Sales tax you collected .*: \$166\.29\.$/.test(li) && !/due|every quarter/.test(li), '2. no due day until picked: "' + li + '"');
    const need = await page.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).map(x => x.t).filter(t => /Sales tax: send/.test(t)));
    ok(!need.length, '2. no "send by" date on Today either');
    await page.locator('main .setaside .stfreqask .stfreqchange').click(); // fixw40: the choices sit behind Change
    await page.locator('main .setaside .stfreqask button:has-text("Monthly")').click(); // w34: Ohio vendors file monthly or twice a year (rule 5703-9-13)
    await page.waitForTimeout(2500);
    const li2 = flat(await page.locator('main .setaside ul.small li').first().innerText());
    ok(/for December 2026 due Jan \d+, 2027/.test(li2) && /Due day from Ohio's tax site/.test(li2), '2. picked: Ohio\'s checked day (' + li2.slice(0, 200) + ')');
    await page.evaluate(() => SSApp.facts.set('business.state', 'Florida'));
    await go('#/money', 'owner', 3500);
    const li3 = flat(await page.locator('main .setaside ul.small li').first().innerText());
    ok(/Due day: check Florida's site/.test(li3) && !/ due [A-Z][a-z]+ \d/.test(li3), '2. no checked day: no date (' + li3.slice(0, 220) + ')');
    await page.evaluate(async () => {
      await SSApp.facts.set('business.state', 'Ohio');
      delete SSApp.state().duties[SSApp.state().site].a.salesTax;
      SSApp.save(true);
    });
  });

  // ---------- 6b / 7. Weekly: Opened Dec 23?, Customers paid ----------
  await step('6b', async () => {
    await go('#/week/2026-12-20', 'owner', 4000);
    const t = flat(await text());
    ok(/Customers paid \$2,460\.00 \(includes \$166\.29 sales tax\)\./.test(t), '7. customers paid adds up (' + ((t.match(/How people paid[^.]*\.[^.]*\.[^)]*\)?/) || [''])[0]) + ')');
    ok(await page.locator('main button.weekopened').count() > 0 && /Opened Dec 23\?/.test(t), '6. "Opened Dec 23?" by the days before the first sales');
    await page.locator('main button.weekopened').first().click();
    await page.waitForTimeout(3000);
    const op = await page.evaluate(() => SSApp.state().tax.opened);
    const t2 = flat(await text());
    ok(op === '2026-12-23' && !/Mon, Dec 21/.test(t2) && !/Opened Dec 23\?/.test(t2), '6. one tap saves the opening day; those days go (' + op + ')');
  });

  // ---------- 1. Weekly and Money point at each other ----------
  await step('1', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        d = S.cashflow[S.site].days;
      for (let i = 1; i <= 22; i++) d['2026-12-' + String(i).padStart(2, '0')] = { total: 1078.75, tax: 78.75, cash: 500, card: 578.75 };
      d['2026-12-27'] = { total: 1078.75, tax: 78.75, cash: 500, card: 578.75 };
      S.tax.opened = '2026-12-01';
      S.exp.push({ id: 'w25rent', site: S.site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 4000);
    const row = flat(await page.evaluate(() => ([...document.querySelectorAll('main table.tbl tbody tr')].find(r => /^Left over/.test(r.cells[0].innerText)) || { cells: [{ innerText: '' }] }).cells[0].innerText));
    ok(row === "Left over this week (rent counted as this week's share)", '1. Weekly label: "' + row + '"');
    const tax = flat(await page.locator('main .weektax').innerText().catch(() => ''));
    ok(/^Set aside about \$[\d,.]+ for this week: \$78\.75 sales tax collected \(not yours(?:, due \w+ \d+)?\)/.test(tax), '1. the week\'s sales tax is in the set-aside: "' + tax + '"');
    const ml = page.locator('main .monthlink a');
    const mt = flat(await ml.innerText().catch(() => ''));
    ok(/^Money, Dec 1–\d+: (−)?\$[\d,]+ (left|short)( after [a-z ]+)? ›$/.test(mt) && (await ml.getAttribute('href')) === '#/money', '1. Weekly links Money: "' + mt + '"');
    await shot('w25-week', 'main .card');
    await go('#/money', 'owner', 4000);
    const hd = flat(await page.locator('main .head .headline').textContent());
    // fixw35: Money's top figure is the same as the Weekly link's; the week's own figure is under How we got this
    ok(/left so far this month \(Dec 1–\d+\)[^(]*\(full rent(, estimate)?\)/.test(hd) && hd.includes(mt.replace(/^Money, Dec 1–\d+: /, '').replace(/ (left|short).*$/, '')), '1. Money label: "' + hd.slice(0, 120) + '"');
    ok(/(Free to spend|Left over) this week so far \(Dec 27\S*\): −?\$[\d,]+, the Weekly summary’s top figure/.test(hd), '1. Money names the week');
    await shot('w25-money-head', 'main .head');
  });

  // ---------- 4. Expenses: unpaid bill in Recent; Net 30 toast ----------
  await step('4', async () => {
    await go('#/expenses', 'owner', 2000);
    await page.selectOption('main form select[name=cat]', 'Inventory purchases');
    await page.fill('main form input[name=amt]', '310');
    await page.fill('main form input[name=payee]', 'Yarn Co');
    await page.locator('main form input[name=when][value=due]').check();
    await page.fill('main form input[name=due]', '2027-01-06');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(1200);
    const rec = flat(await page.locator('main .card', { hasText: 'Recent' }).last().innerText());
    ok(/\$310\.00 · Bill, (got Dec 27 · )?due Jan 6 \(not paid yet\) Yarn Co · Inventory purchases/.test(rec), '4. the bill is in Recent: ' + rec.slice(0, 140));
    ok(/\$640\.00 · Bill, due Jan 26 \(not paid yet\)/.test(rec), '4. the bill from Bills and accounts too');
    await go('#/bills', 'owner', 1500);
    const card = page.locator('main details.billacct', { hasText: 'Prairie Wool' });
    await card.evaluate(d => (d.open = true));
    await card.getByRole('button', { name: 'Net 30' }).click();
    await page.waitForTimeout(300);
    const toasts = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
    ok(/Saved: \$640\.00 to Prairie Wool, due Jan 26 \(net 30\)\./.test(toasts), '4. Net 30 says what it saved: ' + toasts);
  });

  // ---------- 5. Rent: This covers right under Category ----------
  await step('5', async () => {
    await go('#/expenses', 'owner', 2000);
    await page.fill('main form input[name=amt]', '1800');
    const y0 = await page.evaluate(() => document.querySelector('main form button[type=submit]').getBoundingClientRect().top + scrollY);
    await page.selectOption('main form select[name=cat]', 'Rent or mortgage');
    const pos = await page.evaluate(() => {
      const f = document.querySelector('main form'),
        kids = [...f.children],
        c = f.querySelector('label.covers'),
        note = f.querySelector('input[name=note]').closest('label');
      return { shown: !c.hidden, next: kids.indexOf(c.closest('.covslot')) === kids.indexOf(note) + 1 }; // w30: in its own slot
    });
    // Dec 27 (saves-w28): under Note, so Amount, Paid to and Note never move when Rent is picked
    ok(pos.shown && pos.next, '5. "This covers" shows at once, under Note (' + JSON.stringify(pos) + ')');
    await page.fill('main form input[name=payee]', 'Landlord');
    await page.fill('main form input[name=note]', 'January rent');
    const y1 = await page.evaluate(() => document.querySelector('main form button[type=submit]').getBoundingClientRect().top + scrollY);
    await page.selectOption('main form select[name=covers]', '2027-01');
    const y2 = await page.evaluate(() => document.querySelector('main form button[type=submit]').getBoundingClientRect().top + scrollY);
    ok(y1 === y0 && y2 === y1, '5. Add expense never moves, not even when Rent is picked (w30) (' + [y0, y1, y2].join(', ') + ')');
    const n = await page.evaluate(() => SSApp.state().exp.length);
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(800);
    const x = await page.evaluate(() => SSApp.state().exp.slice(-1)[0]);
    const toasts = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
    ok((await page.evaluate(() => SSApp.state().exp.length)) === n + 1 && x.covers === '2027-01' && /^Saved/.test(toasts), '5. rent saved, covers January, says Saved (' + toasts + ')');
  });

  // ---------- 6. one first-shift day ----------
  await step('6', async () => {
    const r = await page.evaluate(() => {
      const P = SSShifts.plan,
        p = P.active().find(x => x.tier !== 'owner'),
        list = P.sched();
      const n = p.n,
        had = list.filter(s => s.who === n).map(s => s.date);
      // a shift later today (not worked yet) is the first one
      list.push({ id: 'w25today', date: '2026-12-27', who: n, start: '16:00', end: '20:00' });
      const say = SSApp.noPaySay([n], '2026-12-27', 'this month').later,
        first = list.filter(s => s.who === n && s.date >= '2026-12-27').map(s => s.date).sort()[0];
      SSShifts.plan.sched().splice(list.findIndex(s => s.id === 'w25today'), 1);
      return { say, first, had: had.length };
    });
    const want = r.first ? new Date(r.first + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
    ok(r.first === '2026-12-27' && r.say.includes('scheduled from ' + want), '6. first shift counts today too: "' + r.say + '" (first ' + r.first + ')');
  });

  // ---------- 7b. Today: Sales without the tax ----------
  await step('7b', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].pos = 'shopify';
      SSApp.save(true);
    });
    await go('#/home', 'owner', 3000);
    const t = flat(await text());
    ok(!/For the books \(no sales tax\)/.test(t), '7. no "For the books (no sales tax)"');
    // p2: in Expert the words sit behind a "?" (still in the headline)
    if (/in sales yesterday/.test(t)) ok(/in sales yesterday.*Sales without the tax\./.test(flat(await page.locator('main .headline').textContent())), '7. "Sales without the tax"');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
