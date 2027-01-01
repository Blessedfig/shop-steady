// Run: node tests/buy-p16-test.js [screenshot folder]
// Pass 16 (bot p36, a bookstore owner planning spring buying without Shopify). app/buybudget.js (typed sales at the cost
// share, spring budget, order totals, sales by section, Books that sat), cashflow.js (typed date, save as spring budget),
// june.js (remind me, best and worst sellers), duties.js (reminder on Today), reorder.js, inventory.js, fillin-data.js.
// Demo app, clock pinned to Fri Jan 1 2027, 11 AM (CI is UTC). Made-up numbers.
//   A. Buying budget with typed sales (no Shopify): not $0, says its source, restock kept, What fills this screen
//   B. Spring budget saved (owner and manager), running order list total against it; staff can't
//   C. Can I pay my bills?: typed date sticks, Save this as my spring budget
//   D. Sales by section from a register CSV: best and worst; Ask answers honestly before and from it after
//   E. Books that sat page, linked from Buying budget and Inventory
//   F. Ask "remind me in 60 days…": asks first, then a private to-do that shows on the owner's Today that day
//   G. Refill as it sells says it waits for Shopify
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T11:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;

        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && SSApp.facts, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const ask = q =>
    page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href || '']) })), q);
  await page.evaluate(() => {
    const A = SSApp, S = A.state();
    (S.setup[S.site] = S.setup[S.site] || {}).pos = 'none'; // Shopify not connected
    const days = {};
    for (let d = 1; d <= 31; d++) days['2026-12-' + String(d).padStart(2, '0')] = { total: 1060, tax: 60 };
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days, bank: 18500, bankAt: '2027-01-01', restockPct: 55 });
    A.save(true);
  });

  await step('A', async () => {
    await go('#/buybudget', 'owner');
    await page.waitForTimeout(800);
    const t = await txt();
    ok(/From the sales you typed: \$29,000 in the last 30 days/.test(t) && /55% of sales/.test(t), 'A. says it uses the typed sales and the cost share');
    const m = t.match(/This month's buying money: \$([\d,]+)/);
    ok(m && +m[1].replace(/,/g, '') > 15000, 'A. buying money is not $0 (' + (m && m[1]) + ')');
    ok(/\$15,950 restock money/.test(t.replace(/\s+/g, ' ')) || /\$15,950/.test(t), 'A. what sold at cost is kept for restock');
    ok(/no titles to list/.test(t), 'A. restock part explains there are no titles');
    ok(/Filled from Sales|What fills this screen/.test(t), 'A. What fills this screen line');
    await shot('buy-p16-a-budget');
    const p = await page.evaluate(() => SSBuyBudget.plan({ sold: [], days: 30, typed: { net: 0, pct: 55 } }).budget);
    ok(p === 0, 'A. no sales typed: nothing made up');
  });

  await step('B', async () => {
    await page.evaluate(() => {
      const q = SSListOrder.ui.Q();
      q.push({ id: 'q1', at: '2027-01-01', title: 'Spring novel', qty: 4, ch: 'prh', src: 'Added by hand', status: 'Order', cost: 9 });
      q.push({ id: 'q2', at: '2027-01-01', title: 'Picture book', qty: 2, ch: 'prh', src: 'Added by hand', status: 'Order', list: 20 });
      q.push({ id: 'q3', at: '2027-01-01', title: 'Mystery', qty: 1, ch: 'faire', src: 'Added by hand', status: 'Order' });
      SSApp.save(true);
    });
    await go('#/buybudget', 'owner');
    await page.waitForTimeout(800);
    const bx = page.locator('.bbspring');
    await bx.getByLabel('Spring buying budget, dollars').fill('6000');
    await bx.getByRole('button', { name: 'Save as my spring budget' }).click();
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => SSApp.springBudget().amt === 6000), 'B. saved in the cash forecast area');
    const t = await page.locator('.bbspring').innerText();
    ok(/Spring buying budget: \$6,000/.test(t), 'B. heading shows the budget');
    ok(/On the running order list: \$56 of \$6,000/.test(t) && /\$5,944 left/.test(t), 'B. order total against it (' + t.replace(/\s+/g, ' ').slice(0, 160) + ')');
    ok(/1 line has no cost yet/.test(t) && /priced from the list price/.test(t), 'B. unpriced and list-price lines named');
    await shot('buy-p16-b-spring');
    await go('#/buybudget', 'manager');
    await page.waitForTimeout(800);
    ok(await page.locator('.bbspring').count() === 1, 'B. manager sees it too');
    await go('#/buybudget', 'staff');
    ok(await page.locator('.bbspring').count() === 0, 'B. staff: no buying money');
  });

  await step('C', async () => {
    await go('#/cashflow', 'owner');
    await page.getByLabel('One-time purchase amount').fill('5000');
    await page.getByLabel('When you would pay it').fill('2027-02-15');
    await page.waitForTimeout(400);
    ok(/\$5,000 on Feb 15, 2027/.test(await page.locator('.cfbuysay').innerText()), 'C. the typed date counts');
    await page.getByRole('button', { name: 'Save this as my spring budget' }).click();
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => SSApp.springBudget().amt === 5000 && SSApp.springBudget().on === '2027-02-15'), 'C. saved as the spring budget');
    ok(/Your spring buying budget: \$5,000/.test(await page.locator('.cfspring').innerText()), 'C. says so with a link');
    await shot('buy-p16-c-cash');
  });

  await step('D', async () => {
    const r0 = await ask('best and worst sellers last year');
    ok(/need sales by section or by title/.test(r0.t) && r0.acts.some(a => a[1] === '#/buybudget/sections'), 'D. Ask is honest before a report is loaded');
    await go('#/buybudget/sections', 'manager');
    await page.getByLabel('Paste sales by section').fill('Sales by category 2026\nCategory,Units Sold,Net Sales\nFiction,900,"$18,000.00"\nManga,1200,"$14,400"\nKids,800,9600\nPoetry,40,600\nCookbooks,60,1100\nTotal,3000,43700');
    await page.getByRole('button', { name: 'Load what I pasted' }).click();
    await page.waitForTimeout(600);
    const t = await txt();
    ok(/2026 by section: \$43,700/.test(t) && /Best Fiction: \$18,000/.test(t) && /Worst Poetry: \$600/.test(t), 'D. best and worst shown (' + t.slice(0, 200) + ')');
    ok(await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].secs.rows.length === 5), 'D. kept in the managers-and-owner area, total row left out');
    await shot('buy-p16-d-sections');
    const r1 = await ask('which sections sold the most last year');
    ok(/Best: Fiction \$18,000/.test(r1.t) && /Worst: Poetry/.test(r1.t), 'D. Ask answers from the loaded report');
    await go('#/home', 'staff');
    ok(/owner and managers/.test((await ask('best sellers last year')).t), 'D. staff: not theirs');
  });

  await step('E', async () => {
    await go('#/buybudget/sat', 'manager');
    const t = await txt();
    ok(/Return what you can/.test(t) && /Mark down/.test(t) && /sale table/.test(t) && /Remainder/.test(t) && /Donate/.test(t) && /receipt/.test(t), 'E. the lesson steps');
    await shot('buy-p16-e-sat');
    await go('#/inventory', 'manager');
    ok(await page.locator('a[href="#/buybudget/sat"]').count() > 0, 'E. linked from Inventory');
    await go('#/buybudget', 'manager');
    await page.waitForTimeout(600);
    ok(await page.locator('.bblinks a[href="#/buybudget/sat"]').count() === 1, 'E. linked from Buying budget');
  });

  await step('F', async () => {
    await go('#/home', 'owner');
    const r = await page.evaluate(() => SSJune.answer('remind me in 60 days to check spring sales').then(r => ({ t: r.t, a: r.acts.map(x => x[0]) })));
    ok(/Remind you on Mar 2, 2027: "Check spring sales"\?/.test(r.t) && /Only you see it/.test(r.t), 'F. asks first (' + r.t.slice(0, 80) + ')');
    ok(await page.evaluate(() => !(((SSApp.state().duties || {})[SSApp.state().site] || {}).todos || []).some(x => /spring sales/.test(x.t))), 'F. nothing set before the tap');
    await page.evaluate(() => SSJune.answer('remind me in 60 days to check spring sales').then(r => r.acts[0][1]()));
    const td = await page.evaluate(() => SSApp.state().duties[SSApp.state().site].todos.find(x => /spring sales/.test(x.t)));
    ok(td && td.due === '2027-03-02', 'F. a private to-do for Mar 2');
    const need = () => page.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).filter(x => /Your reminder/.test(x.t)).map(x => x.t));
    ok(!(await need()).length, 'F. not on Today before the day');
    await page.clock.setFixedTime(new Date('2027-03-02T09:00:00'));
    const n = await need();
    ok(n.length === 1 && /Check spring sales/.test(n[0]), 'F. on the owner\'s Today that day (' + n + ')');
    await page.evaluate(() => { SSApp.state().tier = 'manager'; });
    ok(!(await need()).length, 'F. a manager never sees it');
    await page.clock.setFixedTime(new Date('2027-01-01T11:00:00'));
    await go('#/home', 'manager');
    // fixp17 (p38 #5): a store manager now gets their own reminder (My reminders), never the owner's to-dos
    const mr = await ask('remind me in 60 days to check spring sales');
    ok(/Remind you on Mar 2/.test(mr.t) && mr.acts.some(a => a[1] === '#/myremind'), 'F. manager: their own reminder, not the owner\'s');
  });

  await step('G', async () => {
    await page.evaluate(() => { const st = SSListOrder.ui.set(); st.auto = Object.assign(st.auto || {}, { on: true }); SSApp.save(true); });
    await go('#/tobuy', 'owner');
    await page.waitForTimeout(600);
    const t = await txt();
    ok(/On, but waiting for Shopify/.test(t) && !/Last check/.test(t), 'G. Refill as it sells waits for Shopify');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
