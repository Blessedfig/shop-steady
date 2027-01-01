// Run: NODE_PATH=/opt/node-tools/node_modules node tests/pay-p14-test.js [screenshot folder]
// Pass 14 (p30, an owner promoting a manager). Demo app, clock pinned to Fri Jan 1 2027, 10 AM. The server side (a
// manager's save keeps their own pay and every other manager's and the owner's) is in tests/sql/keeps-test.sql.
//   A. Team: no Change pay on a manager's row for a manager (own or another's): "Only the owner changes a store
//      manager's pay."; a clerk's row still has it; the owner still has it on the manager's row
//   B. HR: the owner's own file says "Managers never do." (not "and <owner>")
//   C. HR: with a second manager, "Visible to: you, <other manager>" under Share with, and the person once shared
//   D. People lists Keys and access for a manager
//   E. HR: after Save review / Save entry the form folds shut and the new entry says "Saved ✓"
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
  const asMe = id => page.evaluate(x => { SSApp.myPay = x ? { id: x } : null; }, id);
  const bare = n => n.replace(' (sample)', '');

  // ---------- A. Team: pay of a manager ----------
  await step('A', async () => {
    await go('#/team', 'owner');
    const row = n => page.locator('main .item').filter({ has: page.locator('b', { hasText: n }) }).first();
    ok((await row(mgr.n).locator('button', { hasText: /Change pay|Set pay/ }).count()) === 1, 'A. the owner has Change pay on the manager\'s row');
    await go('#/team', 'manager'); // View as Store manager (the owner's login)
    ok((await row(mgr.n).locator('button', { hasText: /Change pay|Set pay/ }).count()) === 0, 'A. View as manager: no Change pay on the manager\'s row');
    ok(/Only the owner changes a store manager's pay/.test(flat(await row(mgr.n).innerText())), 'A. View as manager: "Only the owner changes a store manager\'s pay."');
    ok((await row(clerk.n).locator('button', { hasText: /Change pay|Set pay/ }).count()) === 1, 'A. View as manager: a clerk\'s row still has Change pay');
    await shot('a-mgr-team');
    await asMe(mgr.id);
    await go('#/team', 'manager');
    ok((await row(mgr.n).locator('button', { hasText: /Change pay|Set pay/ }).count()) === 0, 'A. the manager\'s own login: no Change pay on their own row');
    await asMe(null);
  });

  // ---------- B. the owner's own HR file ----------
  await step('B', async () => {
    await go('#/hrfile/' + own.id, 'owner');
    const t = flat(await page.locator('main .hronotes').innerText());
    ok(/Only you see these\. Managers never do\./.test(t) && !t.includes(bare(own.n) + ', never'), 'B. the owner\'s own file leaves the owner\'s name out');
    await go('#/hrfile/' + clerk.id, 'owner');
    ok(flat(await page.locator('main .hronotes').innerText()).includes('Managers, and ' + clerk.n + ', never do.'), 'B. someone else\'s file still names them');
  });

  // ---------- C. Visible to ----------
  await step('C', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site].push({ id: 'p14m2', n: 'Mo Test', tier: 'manager' }); S.hr = S.hr || {}; S.hr.people = S.hr.people || {};
      S.hr.people[SSApp.state().shifts.team[S.site].find(p => p.tier === 'manager').id] = { reviews: [{ id: 'rv1', at: '2026-12-01', by: 'Owner', grow: 'Ordering' }], actions: [] }; SSApp.save(true); });
    await go('#/hrfile/' + mgr.id, 'owner');
    const see = page.locator('main .hrsee').first();
    ok(flat(await see.innerText()) === 'Visible to: you, Mo Test', 'C. "Visible to: you, Mo Test" under an unshared review');
    await page.locator('main label:has-text("Share with") input').first().check();
    await page.waitForTimeout(300);
    ok(flat(await see.innerText()) === 'Visible to: you, Mo Test, ' + mgr.n, 'C. once shared, the person is named too');
    await shot('c-visible');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site] = S.shifts.team[S.site].filter(p => p.id !== 'p14m2'); SSApp.save(true); });
    await go('#/hrfile/' + mgr.id, 'owner');
    ok(!(await page.locator('main .hrsee').count()), 'C. with one manager, no Visible to line');
  });

  // ---------- D. Keys and access from People ----------
  await step('D', async () => {
    await go('#/people', 'manager');
    ok((await page.locator('main a.tile[href="#/access"]').count()) === 1, 'D. a manager finds Keys and access under People');
    await go('#/people', 'staff');
    ok(!(await page.locator('main a[href="#/access"]').count()), 'D. a clerk does not');
  });

  // ---------- E. Save review / Save entry ----------
  await step('E', async () => {
    await go('#/hrfile/' + clerk.id, 'owner');
    const rd = page.locator('main details').filter({ has: page.locator('summary', { hasText: 'Add a review' }) });
    await rd.evaluate(e => { e.open = true; });
    await rd.locator('textarea[name="strengths"]').fill('Friendly at the counter');
    await rd.locator('button[type="submit"]').click();
    await page.waitForTimeout(700);
    ok(!(await page.locator('main details').filter({ has: page.locator('summary', { hasText: 'Add a review' }) }).evaluate(e => e.open)), 'E. the review form folds shut after Save review');
    ok((await page.locator('main .item').filter({ hasText: 'Friendly at the counter' }).locator('.hrsaved', { hasText: 'Saved ✓' }).count()) === 1, 'E. the new review says Saved ✓');
    const ad = page.locator('main details').filter({ has: page.locator('summary', { hasText: 'Add an entry' }) });
    await ad.evaluate(e => { e.open = true; });
    await ad.locator('textarea[name="what"]').fill('Came in early to help');
    await ad.locator('button[type="submit"]').click();
    await page.waitForTimeout(700);
    ok(!(await page.locator('main details').filter({ has: page.locator('summary', { hasText: 'Add an entry' }) }).evaluate(e => e.open)), 'E. the entry form folds shut after Save entry');
    ok((await page.locator('main .item').filter({ hasText: 'Came in early to help' }).locator('.hrsaved').count()) === 1, 'E. the new entry says Saved ✓');
    ok((await page.locator('main .hrsaved').count()) === 1, 'E. only the newest one is marked');
    await shot('e-saved');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
