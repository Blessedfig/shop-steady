// Run: node tests/money5-w24-test.js [screenshot folder]
// fixw24 money5 (anchor 13). In the demo store, Sunday Dec 27, 2026.
//   1. Money headline: "after bills and this month's income tax" (anchor 15; was the whole set-aside), owner only.
//   2. "Food and ingredients" is cost of goods on Money; an unpaid supplier bill says so instead of "add what you paid".
//   3. A new store starts with no kind picked and Save asks for one; a saved kind stays picked.
//   4. Weekly: "Closed <day>?" next to each day labor % waits for; "Set regular closed days" opens that row.
//   5. Ask: "we were closed on Christmas" and "sales today".
//   6. Learn this: a lesson's tip shows only on screens it is tagged for.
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
  // a supplier bill due soon, not paid (the shape Expenses "Not paid yet" saves)
  const addBill = () =>
    page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow = S.cashflow || {};
      S.cashflow[S.site] = S.cashflow[S.site] || {};
      S.cashflow[S.site].accounts = (S.cashflow[S.site].accounts || []).filter(a => a.id !== 'w24bill');
      SSApp.billAdd({ name: 'Food supplier', amt: 300, due: '2027-01-05', cat: 'Food and ingredients' });
      const l = S.cashflow[S.site].accounts;
      l[l.length - 1].id = 'w24bill';
      SSApp.save();
    });

  // ---------- 1. Money headline: after bills and tax set-aside ----------
  await addBill();
  await go('#/money', 'owner', 1500);
  await page.waitForFunction(() => /Set aside for tax/.test((document.querySelector('main .setaside') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  const m1 = await page.evaluate(async () => {
    const hd = document.querySelector('main .head .headline'),
      lab = hd && hd.querySelector('.biglabel'),
      o = await SSApp.daySales.taxOwed(),
      m = await SSApp.daySales.thisMonth(false),
      owe = SSApp.billsOwed(31).reduce((a, x) => a + x.amt, 0);
    return { n: (hd.querySelector('.bignum') || {}).textContent || '', how: ((hd.querySelector('.headhow') || {}).textContent || '').replace(/\s+/g, ' '), label: lab ? lab.textContent : '', send: ((hd && hd.querySelector('.headsend')) || {}).textContent || '', left: m.left, owe, rate: o.d.rate, tax: o.left, asks: o.asks };
  });
  ok(m1.owe >= 300, 'bills owed include the supplier bill (' + m1.owe + ')');
  // anchor 15 (a03, a04, a05): only this month's income tax comes off (Left x rate); what is still to send is its own line
  const inc = m1.rate > 0 && m1.left > 0 ? Math.round(m1.left * m1.rate * 100) / 100 : 0,
    v = Math.round(m1.left - m1.owe - inc),
    want = (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US');
  // anchor 16 (a03, a05): the share is named with its amount ("after bills and $X income tax (this month's share)")
  const incW = '$' + Math.round(inc).toLocaleString('en-US');
  // fixw35: one figure on top (after bills due and income tax); the steps under How we got this
  ok(m1.n === want && /, after bills due and income tax/.test(m1.label) && !/tax set-aside/.test(m1.label), 'owner: "' + m1.n + ' ' + m1.label + '" (want ' + want + ')');
  ok(/bills due in the next month \(Owed soon\) = /.test(m1.how) && m1.how.includes('− ' + incW + ' income tax'), 'the "after bills due" step stays, under How we got this: ' + m1.how.slice(0, 200));
  // fixw29 (anchor 17): with questions open, what is surely owed, then "Tell us which past taxes you paid (…) ›" (never folded; fixw31 wording)
  ok(m1.asks > 0 ? /^Still to send: \$.*Tell us which past taxes you paid /.test(m1.send) : m1.tax > 0 ? /^Still to send: \$/.test(m1.send) : !m1.send, 'still to send on its own line: "' + m1.send + '"');
  await go('#/money', 'owner', 2500);
  const l2 = await page.evaluate(() => (document.querySelector('main .head .headline .biglabel') || {}).textContent || '');
  ok((l2.match(/income tax/g) || []).length === 1, 'after a redraw: once (' + l2 + ')');
  await shot('w24-money-head', 'main .head');
  // a manager sees no set-aside, so no figure built on it
  await go('#/money', 'manager', 2500);
  const m2 = await page.evaluate(() => (document.querySelector('main .head .headline') || {}).textContent || '');
  ok(!/income tax|Still to send/.test(m2), 'manager: no tax figure in the headline');

  // ---------- 2. Food and ingredients; unpaid supplier bill ----------
  const f = await page.evaluate(async () => {
    const S = SSApp.state(),
      d = '2026-12-' + '15';
    S.exp = (S.exp || []).filter(x => x.id !== 'w24food');
    const before = (await SSApp.daySales.thisMonth(false)).stockExp || 0;
    S.exp.push({ id: 'w24food', site: S.site, date: d, cat: 'Food and ingredients', amt: 250, note: 'test' });
    const after = (await SSApp.daySales.thisMonth(false)).stockExp || 0;
    const sayBill = SSApp.books.supSay();
    S.cashflow[S.site].accounts = S.cashflow[S.site].accounts.filter(a => a.id !== 'w24bill');
    Object.values(S.cashflow).forEach(c => c && c.accounts && (c.accounts = c.accounts.filter(a => !(a.kind === 'vendor' && (+a.balance || +a.min) > 0))));
    const sayNone = SSApp.books.supSay();
    S.exp = S.exp.filter(x => x.id !== 'w24food');
    SSApp.save();
    return { before, after, sayBill, sayNone };
  });
  ok(Math.round((f.after - f.before) * 100) === 25000, 'Money counts Food and ingredients as stock bought (+' + (f.after - f.before) + ')');
  ok(/^Can't tell yet: 1 supplier bill not paid yet: counts when paid$/.test(f.sayBill), 'unpaid bill: "' + f.sayBill + '"');
  ok(/^Can't tell yet: add what you paid suppliers$/.test(f.sayNone), 'no unpaid bill: "' + f.sayNone + '"');

  // ---------- 3. a new store picks its kind ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S._w24setup = JSON.parse(JSON.stringify(S.setup[S.site] || {}));
    S.setup[S.site] = { name: '' };
    SSApp.save();
  });
  await go('#/home', 'owner', 1500);
  const card = page.locator('main .sitesetup');
  ok((await card.count()) === 1, 'Today: the "isn\'t set up yet" card shows');
  ok((await card.locator('.qstype[aria-checked="true"]').count()) === 0, 'no kind picked at first');
  await card.locator('input[type=text]').fill('Corner Tacos');
  await card.locator('.sitesave').click();
  await page.waitForTimeout(500);
  const k1 = await page.evaluate(() => SSApp.state().setup[SSApp.state().site].type || null);
  ok(k1 === null && (await page.locator('main .sitesetup').count()) === 1, 'Save with only a name does not pick Bookstore');
  ok((await card.locator('.qstype', { hasText: 'Another kind of shop' }).count()) === 1, '"Another kind of shop" is on the list');
  await card.locator('.qstype[data-kind=cafe]').click();
  await card.locator('.sitesave').click();
  await page.waitForTimeout(800);
  const k2 = await page.evaluate(() => SSApp.state().setup[SSApp.state().site].type);
  ok(k2 === 'cafe', 'picked and saved: ' + k2);
  // a kind saved before stays picked
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = { name: '', type: 'gift' };
    SSApp.save();
  });
  await go('#/home', 'owner', 1500);
  ok((await page.locator('main .sitesetup .qstype[data-kind=gift][aria-checked="true"]').count()) === 1, 'a saved kind stays picked');
  // Quick start: same rule
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = { name: '', quick: { step: 0 } };
    SSApp.save();
  });
  await go('#/start', 'owner', 1200);
  ok((await page.locator('main .qs .qstype[aria-checked="true"]').count()) === 0, 'Quick start: no kind picked at first');
  await page.locator('main .qs select').first().selectOption('TX');
  await page.locator('main .qs button', { hasText: /^Next$/ }).click();
  await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => SSApp.state().setup[SSApp.state().site].type)), 'Quick start: Next without a kind does not save one');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = S._w24setup;
    delete S._w24setup;
    SSApp.save();
  });

  // ---------- 4. Weekly: Closed <day>? and regular closed days ----------
  await page.evaluate(async () => {
    await SSApp.facts.set('hours.week', null);
    const S = SSApp.state();
    S.shifts.closed = {};
    if (S.duties && S.duties[S.site]) delete S.duties[S.site].shut;
    const days = {};
    ['21', '22', '23', '24', '26'].forEach(d => (days['2026-12-' + d] = { total: 400 }));
    S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days });
    S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { pos: 'none' });
    // Dec 27 (anchor 16): a day with no clock-ins and no sales counts as closed, so someone clocked in on Dec 20 and 25
    const p = S.shifts.team[S.site].filter(x => x.tier !== 'owner')[0];
    ['20', '25'].forEach(d =>
      S.shifts.punches[S.site].push({ id: 'w24c' + d, pid: p.id, who: p.n, in: '2026-12-' + d + 'T10:00:00', out: '2026-12-' + d + 'T12:00:00', brk: 0 }),
    );
    SSApp.save();
  });
  await go('#/week/2026-12-20', 'owner', 1500);
  let t = await text();
  ok(/waits for sales on Sun, Dec 20 and Fri, Dec 25/.test(t), 'Weekly waits for Sun, Dec 20 and Fri, Dec 25');
  const btns = page.locator('main table .weekshut');
  ok((await btns.count()) === 2, 'a "Closed" button next to each waiting day (' + (await btns.count()) + ')');
  ok(/Closed Fri, Dec 25\?/.test(await btns.nth(1).innerText()), 'it names the day: ' + (await btns.nth(1).innerText()));
  await shot('w24-week-closed', 'main table');
  await btns.nth(1).click();
  await page.waitForTimeout(1200);
  ok(await page.evaluate(() => SSApp.storeShut('2026-12-25')), 'tap: Dec 25 is marked closed');
  t = await text();
  ok(/waits for sales on Sun, Dec 20/.test(t) && !/Fri, Dec 25 and|and Fri, Dec 25/.test(t), 'Weekly now waits for Sunday only');
  // a manager in a store with no schedule: the owner's call (fixw19 security rule)
  const canMgr = await page.evaluate(() => {
    SSApp.state().tier = 'manager';
    return SSApp.daySales.canShut();
  });
  await go('#/week/2026-12-20', 'manager', 1500);
  ok((await page.locator('main table .weekshut').count()) === (canMgr ? 1 : 0), 'manager: the button follows canShut (' + canMgr + ')');
  await go('#/week/2026-12-20', 'owner', 1500);
  const link = page.locator('main a.hourslink');
  ok((await link.count()) >= 1 && (await link.first().getAttribute('href')) === '#/facts/closed', 'Set regular closed days opens #/facts/closed');
  await go('#/facts/closed', 'owner', 1500);
  const foc = await page.evaluate(() => {
    const r = document.getElementById('facts-closed'),
      bx = r && r.getBoundingClientRect();
    return { inRow: !!(r && r.contains(document.activeElement)), seen: !!bx && bx.top >= 0 && bx.bottom <= innerHeight };
  });
  ok(foc.inRow && foc.seen, 'Store facts opens on the closed-days row (' + JSON.stringify(foc) + ')');
  await page.evaluate(() => {
    const S = SSApp.state();
    if (S.duties && S.duties[S.site]) delete S.duties[S.site].shut;
    S.shifts.closed = {};
    SSApp.save();
  });

  // ---------- 5. Ask ----------
  const ask = (tier, q) =>
    page.evaluate(
      async ([t, q]) => {
        SSApp.state().tier = t;
        const r = await SSJune.answer(q);
        return { t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : 'fn']) };
      },
      [tier, q],
    );
  let a = await ask('owner', 'we were closed on Christmas, how do I tell it');
  ok(/Closed that day/.test(a.t) && a.acts.some(x => x[1] === '#/sales/2026-12-25'), 'closed on Christmas: ' + a.t.split('\n')[0] + ' ' + JSON.stringify(a.acts));
  a = await ask('staff', 'we were closed on Christmas, how do I tell it');
  ok(/owner marks closed days/.test(a.t), 'staff: tell the owner');
  await page.evaluate(() => SSApp.setRegister('other'));
  for (const q of ['sales today', 'how much have we sold today']) {
    a = await ask('owner', q);
    ok(/register's reports screen/.test(a.t) && !/deposit/i.test(a.t) && a.acts.some(x => x[1] === '#/sales'), '"' + q + '": ' + a.t);
  }
  await page.evaluate(() => {
    const S = SSApp.state();
    S.cashflow[S.site].days['2026-12-27'] = { total: 123.45 };
    SSApp.save();
  });
  a = await ask('owner', 'sales today');
  ok(/Sales so far today: \$123\.45/.test(a.t), 'typed today: ' + a.t);
  a = await ask('staff', 'sales today');
  ok(!/\$123/.test(a.t), 'staff: no total (' + a.t + ')');
  await page.evaluate(() => SSApp.setRegister('shopify'));
  a = await ask('owner', 'what are our hours');
  ok(!/Closed that day|reports screen/.test(a.t), 'hours question unchanged');

  // ---------- 6. Learn this: tips only where tagged ----------
  const lt = async (hash, tier) => {
    await page.evaluate(() => {
      localStorage.removeItem('shop-steady-learnthis-hide');
      localStorage.removeItem('ss-why-seen');
      SSApp.helpLevel = () => 'new';
      SSApp.helpFaded = () => false;
    });
    await go(hash, tier || 'owner', 1200);
    return page.evaluate(() => {
      const x = document.querySelector('main .learnthis .lt-tip');
      return x ? x.textContent : 'none';
    });
  };
  const lg = await lt('#/logins');
  ok(!/burned tonight/.test(lg), 'Team logins: no fire tip (' + lg + ')');
  const sl = await lt('#/sales');
  ok(!/Profit is on paper/.test(sl), "Today's sales: no \"profit is on paper\" tip (" + sl + ')');
  ok(/^Disaster plan/.test(lg) && /^Cash flow/.test(sl), 'they name the lesson instead');
  const sf = await lt('#/week/2026-12-20');
  ok(/Profit is on paper/.test(sf), 'Weekly keeps its tip (' + sf + ')');
  const wk = await page.evaluate(() => {
    const L = SSBasicsData.lessons;
    return { cash: L.cash.tipOn.includes('week'), dis: L.disaster.tipOn.includes('safety') };
  });
  ok(wk.cash && wk.dis, 'the tips stay on their own screens (Weekly, Safety)');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
