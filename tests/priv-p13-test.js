// Run: NODE_PATH=/opt/node-tools/node_modules node tests/priv-p13-test.js [screenshot folder]
// Pass 13 (p30, an owner stepping back to three days a week and handing the store to a manager). Demo app, clock pinned
// to Fri Jan 1 2027, 10 AM. The server side (a manager's login never gets these) is in tests/sql/privacy-test.sql.
//   A. HR files: a manager doesn't see the owner's own file, "Owner only" notes, or reviews and coaching about themselves
//      until the owner ticks "Share with them"; the owner sees everything and can share
//   B. Keys and access: "If I can't run the store" is the owner's alone
//   C. Store rules: "Only managers and the owner see this"; a clerk doesn't see such a rule
//   D. Going away: regular days off every week; Before you go says what is missing; People names who's in charge
//   E. Stock money: "<manager> may order up to $X a month without asking" box; Buying budget links to it
//   F. "Hand over to a manager": two weeks, person picked from Team, the owner adds and takes off steps
//   G. Vendors: Edit has "What you buy there" and "How to order"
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
  console.log(fails ? fails + ' failed' : 'all passed');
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
  await page.clock.install({ time: new Date('2027-01-01T10:00:00') }); // pinned clock (CI is UTC)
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
  const snap = sel => page.locator(sel).first().ariaSnapshot();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());


  const txt = async () => flat(await page.locator('main').innerText());
  const team = await page.evaluate(() => (SSApp.state().shifts.team[SSApp.state().site] || []).map(p => ({ id: p.id, n: p.n, tier: p.tier })));
  const mgr = team.find(p => p.tier === 'manager'), own = team.find(p => p.tier === 'owner'), clerk = team.find(p => p.tier === 'staff');
  ok(!!(mgr && own && clerk), 'demo team has an owner, a manager and a clerk');
  const asMe = id => page.evaluate(x => { SSApp.myPay = x ? { id: x } : null; }, id);

  // ---------- A. HR files ----------
  await step('A', async () => {
    await page.evaluate(([m, o]) => {
      const S = SSApp.state();
      S.hr = { people: {
        [m]: { reviews: [{ id: 'r1', at: '2026-12-01', by: 'Owner', grow: 'Not sure about money yet' }, { id: 'r2', at: '2026-11-01', by: 'Owner', grow: 'Great with customers', shared: true }],
               actions: [{ id: 'a1', kind: 'coach', at: '2026-12-02', by: 'Owner', what: 'Private coaching talk' }],
               onotes: [{ id: 'n1', at: '2026-12-03', by: 'Owner', text: 'Raise after 90 days' }] },
        [o]: { phone: '555-0100', reviews: [{ id: 'r9', at: '2026-10-01', by: 'Owner', grow: 'Owner file' }] } } };
      SSApp.save(true);
    }, [mgr.id, own.id]);
    await go('#/hrfile/' + mgr.id, 'owner');
    let t = await txt();
    ok(/Not sure about money yet/.test(t) && /Great with customers/.test(t) && /Private coaching talk/.test(t), 'A. owner sees every review and entry');
    ok(/Owner only notes/.test(t) && /Raise after 90 days/.test(t), 'A. owner sees the Owner only notes');
    ok((await page.locator('main label:has-text("Share with ' + mgr.n + '")').count()) >= 3, 'A. each review and entry has "Share with ' + mgr.n + '"');
    await shot('a-owner-hrfile');
    // the owner adds an owner-only note
    await page.locator('main .hronotes textarea').fill('Talk about the schedule in March');
    await page.locator('main .hronotes button', { hasText: 'Save note' }).click();
    await page.waitForTimeout(400);
    ok(await page.evaluate(m => (SSApp.state().hr.people[m].onotes || []).length === 2, mgr.id), 'A. owner note saved on the file (onotes)');
    // the manager, on their own login
    await asMe(mgr.id);
    await go('#/hr', 'manager');
    t = await txt();
    ok(!t.includes(own.n.replace(' (sample)', '') + ' ') || !(await page.locator('main a[href="#/hrfile/' + own.id + '"]').count()), 'A. manager: no owner file in the list');
    ok(!(await page.locator('main a[href="#/hrfile/' + own.id + '"]').count()), 'A. manager: the owner file has no link');
    await go('#/hrfile/' + own.id, 'manager');
    ok(/for the owner only/.test(await txt()) && !/Owner file/.test(await txt()), 'A. manager opening the owner file: owner only');
    await go('#/hrfile/' + mgr.id, 'manager');
    t = await txt();
    ok(!/Not sure about money yet/.test(t) && !/Private coaching talk/.test(t), 'A. manager: own unshared review and coaching hidden');
    ok(/Great with customers/.test(t) && /Shared with them/.test(t), 'A. manager: the shared review shows');
    ok(!/Owner only notes/.test(t) && !/Raise after 90 days/.test(t), 'A. manager: no Owner only notes');
    await shot('a-mgr-own-file');
    await go('#/hrfile/' + clerk.id, 'manager');
    ok(!/Owner only notes/.test(await txt()), 'A. manager: no Owner only notes on a clerk file either');
    await asMe(null);
    // owner shares the coaching entry: the manager sees it then
    await go('#/hrfile/' + mgr.id, 'owner');
    await page.locator('main label:has-text("Share with") input').nth(0).check();
    await page.waitForTimeout(300);
    ok(await page.evaluate(m => SSApp.state().hr.people[m].reviews.find(r => r.id === 'r1').shared === true, mgr.id), 'A. Share with them ticks shared on that review');
    await asMe(mgr.id);
    await go('#/hrfile/' + mgr.id, 'manager');
    ok(/Not sure about money yet/.test(await txt()), 'A. the manager sees it once shared');
    await asMe(null);
  });

  // ---------- B. Keys and access ----------
  await step('B', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.handmoney = S.handmoney || {}; (S.handmoney[S.site] = S.handmoney[S.site] || {}).access = { items: [], leaving: [], plan: { successor: 'Pat 555-0103', willAt: 'lawyer office' } }; SSApp.save(true); });
    await go('#/access', 'owner');
    let t = await txt();
    ok(/If I can't run the store/.test(t) && (await page.locator('main input[aria-label="Where the will is kept"]').inputValue()) === 'lawyer office', 'B. owner sees and edits the plan');
    await go('#/access', 'manager');
    t = await txt();
    ok(!/If I can't run the store/.test(t) && !(await page.locator('main input[aria-label="Where the will is kept"]').count()), 'B. manager: no "If I can\'t run the store" section');
    ok(/What the store has/.test(t), 'B. manager still sees the store\'s accounts list');
  });

  // ---------- C. Store rules for managers only ----------
  await step('C', async () => {
    await go('#/rules', 'owner');
    const f = page.locator('main details.ownrule form');
    await f.locator('textarea[name="rule"]').fill('The manager decides orders up to the stock money alone.');
    await f.locator('input[name="mgr"]').check();
    await f.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => (SSApp.state().handbook[SSApp.state().site].rules || []).find(x => /stock money alone/.test(x.rule)));
    ok(!!(r && r.mgr), 'C. the rule saves with mgr');
    ok(/Managers only/.test(await txt()), 'C. the rule shows "Managers only" to the owner');
    await go('#/rules', 'staff');
    ok(!/stock money alone/.test(await txt()), 'C. a clerk does not see the rule');
    await go('#/rules', 'manager');
    ok(/stock money alone/.test(await txt()), 'C. a manager sees it');
  });

  // ---------- D. Going away: regular days off; Before you go ----------
  await step('D', async () => {
    await go('#/away/going', 'owner');
    const f = page.locator('main form').first();
    await f.locator('select[name="charge"]').selectOption(mgr.n);
    for (const d of ['Fri', 'Sat', 'Sun']) await f.locator('fieldset.awaydays label', { hasText: d }).locator('input').check();
    await f.locator('button[type="submit"]').click();
    await page.waitForTimeout(500);
    const a = await page.evaluate(() => SSApp.state().handbook[SSApp.state().site].away);
    ok(JSON.stringify(a.offDays) === '[0,5,6]' && !a.on, 'D. regular days off saved (Sun, Fri, Sat) without the trip switch');
    ok(await page.evaluate(() => SSApp.awayNow()), 'D. on a Friday the owner counts as away');
    const t = await txt();
    ok(/of 5 store rules written: \d more/.test(t), 'D. Before you go says how many rules are missing');
    ok(new RegExp(mgr.n.replace(/[()]/g, '.') + ' is in charge').test(t), 'D. Before you go reads the in-charge pick');
    await shot('d-going');
    await go('#/independence', 'owner');
    ok(new RegExp(mgr.n.replace(/[()]/g, '.') + ' is in charge when you are away').test(await txt()) && !/Pick who's in charge/.test(await txt()), 'D. People check names who is in charge');
    await page.evaluate(() => { const a = SSApp.state().handbook[SSApp.state().site].away; delete a.offDays; a.charge = ''; SSApp.save(true); });
  });

  // ---------- E. Stock money box ----------
  await step('E', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.cashflow = S.cashflow || {}; if (S.cashflow[S.site]) delete S.cashflow[S.site].stockMoney; SSApp.save(true); });
    await go('#/buybudget', 'owner');
    ok((await page.locator('main a[href="#/moneymap"]', { hasText: 'Set how much they may order' }).count()) === 1, 'E. Buying budget links the owner to the monthly amount');
    await go('#/moneymap', 'owner');
    const box = page.locator('main .mmstockbox');
    ok((await box.count()) === 1 && /may order up to \$/.test(await page.locator('main .mmstockline').innerText()), 'E. "<manager> may order up to $" box');
    await box.fill('500');
    await box.dispatchEvent('change');
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => +SSApp.state().cashflow[SSApp.state().site].stockMoney.amt === 500), 'E. the box saves the monthly amount');
    await go('#/moneymap', 'manager');
    ok(/\$500/.test(await txt()) && !(await page.locator('main .mmstockbox').count()), 'E. the manager sees it and has no box');
  });

  // ---------- F. Hand over to a manager ----------
  await step('F', async () => {
    await page.evaluate(() => { const S = SSApp.state(); if (S.ramp) S.ramp[S.site] = []; SSApp.save(true); });
    await go('#/ramp', 'owner');
    const sel = page.locator('main form select').filter({ has: page.locator('option[value="handoff"]') });
    await sel.selectOption('handoff');
    ok(await page.locator('main select[aria-label="Who takes over"]').isVisible(), 'F. the person is picked from Team');
    await page.locator('main select[aria-label="Who takes over"]').selectOption(mgr.n.replace(' (sample)', ''));
    await page.locator('main form button[type="submit"]', { hasText: 'Make the plan' }).click();
    await page.waitForTimeout(700);
    const p = await page.evaluate(() => (SSApp.state().ramp[SSApp.state().site] || [])[0]);
    ok(p && p.track === 'handoff' && p.tier === 'manager', 'F. a hand-over plan for the manager');
    ok((await page.locator('main details.rampday').count()) === 10, 'F. ten work days (two weeks)');
    let t = await txt();
    ok(/hand-over/.test(t) && /Scheduling/.test(t) && /Timesheets/.test(t) && /Month-end close/.test(t) && /Cash and deposits/.test(t) && /Who decides what/.test(t), 'F. scheduling, timesheets, ordering, deposits, month-end, who decides');
    const d1 = page.locator('main details.rampday').nth(0);
    await d1.evaluate(e => { e.open = true; });
    await d1.locator('.rampown input').fill('Walk the stockroom together');
    await d1.locator('.rampown button').click();
    await page.waitForTimeout(500);
    ok(/Walk the stockroom together/.test(await txt()), 'F. the owner adds a step of their own');
    const before = await page.locator('main .ramptasks li').count();
    await page.locator('main details.rampday').nth(1).evaluate(e => { e.open = true; });
    await page.locator('main details.rampday').nth(1).locator('.rampskip').first().click();
    await page.waitForTimeout(500);
    ok((await page.locator('main .ramptasks li').count()) === before - 1 && /Put back the 1 step/.test(await txt()), 'F. the owner takes a step off, and can put it back');
    await shot('f-handoff');
  });

  // ---------- G. Vendors edit ----------
  await step('G', async () => {
    await go('#/vendors', 'owner');
    const card = page.locator('main .card').filter({ has: page.locator('details summary', { hasText: 'Edit' }) }).first();
    await card.locator('details').filter({ has: page.locator('summary', { hasText: 'Edit' }) }).first().evaluate(e => { e.open = true; });
    await card.locator('input[name="covers"]').fill('Trade books from the wholesaler');
    await card.locator('input[name="how"]').fill('Website, order by Tuesday');
    await card.locator('form button[type="submit"]').click();
    await page.waitForTimeout(500);
    const t = await txt();
    ok(/Trade books from the wholesaler/.test(t) && /Website, order by Tuesday/.test(t), 'G. What you buy there and How to order save from Edit');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
