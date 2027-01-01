// Run: node tests/closed-w22-test.js [screenshot folder]
// Anchor 11 (a04, a05, a06, a08): closed days the app believes everywhere. In the demo store, Sunday Dec 27, 2026.
//   1. Store facts: "Regular closed days" (Sunday ticked, no open hours typed) saves {sun:null}; the hours stay "not typed".
//   2. Weekly: a closed Sunday is not "no sales typed"; days before the opening day are not either.
//   3. Weekly and Today say one labor % rule, and both name the day that is missing.
//   4. "⚠ pay missing" only once someone has worked (a clock-in or shift); the note still names them.
//   5. Schedule: a regular closed day says Closed; "Mark the store closed this day" asks first.
//   6. Today: no opening checklist badge and no drawer "no count" for a closed day.
//   7. Sign-in safety reads the same PIN punches as Timesheets.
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
  // Sunday Dec 27, 2026, 10 AM
  await ctx.clock.install({ time: new Date(2026, 11, 27, 10) });
  const page = await ctx.newPage();
  const errs = [],
    dialogs = [];
  let answer = true;
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => {
    dialogs.push(d.message());
    if (answer) d.accept();
    else d.dismiss();
  });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(
    () => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.facts && SSApp.laborDetail,
    null,
    { timeout: 20000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(1000);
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
    else await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };

  // ---------- 1. Store facts: Regular closed days ----------
  await page.evaluate(async () => {
    await SSApp.facts.set('hours.week', null);
    const S = SSApp.state();
    S.shifts.closed = {};
    if (S.duties && S.duties[S.site]) delete S.duties[S.site].shut;
    SSApp.save();
  });
  await go('#/facts');
  const row = page.locator('main .closeddays');
  ok((await row.count()) === 1 && /Regular closed days\s*None/.test(await row.innerText()), 'Store facts: "Regular closed days: None"');
  await row.locator('label', { hasText: 'Sun' }).locator('input').check();
  await row.locator('button', { hasText: 'Save closed days' }).click();
  await page.waitForTimeout(800);
  const f1 = await page.evaluate(() => ({
    w: SSApp.facts.get('hours.week'),
    sun: SSApp.facts.closedDay('2026-12-20'),
    mon: SSApp.facts.closedDay('2026-12-21'),
    hb: SSApp.handbook.hoursOf(),
    txt: SSApp.facts.hoursText(SSApp.facts.get('hours.week')),
  }));
  ok(JSON.stringify(f1.w) === '{"sun":null}', 'saved as {sun:null} (' + JSON.stringify(f1.w) + ')');
  ok(f1.sun && !f1.mon, 'Sunday is closed, Monday is not');
  ok(f1.hb === null && /^Closed Sunday \(open hours not typed yet\)$/.test(f1.txt), 'the hours stay "not typed": ' + f1.txt);
  ok(/Regular closed days\s*Sunday/.test(await page.locator('main .closeddays').innerText()), 'the row says Sunday');
  await shot('w22-closed-facts', 'main .closeddays');
  // with open hours typed, ticking Monday too keeps the hours, unticking gives the day the usual hours back
  const f2 = await page.evaluate(async () => {
    await SSApp.facts.set('hours.week', { mon: ['10:00', '18:00'], tue: ['10:00', '18:00'], wed: ['10:00', '18:00'], thu: ['10:00', '18:00'], fri: ['10:00', '18:00'], sat: ['10:00', '16:00'], sun: null });
    await SSApp.facts.setClosedDays(['sun', 'mon']);
    const a = JSON.stringify(SSApp.facts.get('hours.week'));
    await SSApp.facts.setClosedDays(['sun']);
    const b = SSApp.facts.get('hours.week');
    await SSApp.facts.setClosedDays(['sun']);
    await SSApp.facts.set('hours.week', { sun: null });
    return { a, mon: b.mon };
  });
  ok(/"mon":null/.test(f2.a) && /"tue":\["10:00","18:00"\]/.test(f2.a), 'with hours: Monday closed, the rest kept');
  ok(JSON.stringify(f2.mon) === '["10:00","18:00"]', 'unticked: Monday gets the usual hours back');

  // ---------- 2. Weekly: closed Sunday and the opening day ----------
  const setWeek = days =>
    page.evaluate(d => {
      const S = SSApp.state();
      S.cashflow = S.cashflow || {};
      S.cashflow[S.site] = { days: d };
      S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { pos: 'none' });
      SSApp.save();
    }, days);
  const all = {};
  ['21', '22', '23', '24', '25', '26'].forEach(d => (all['2026-12-' + d] = { total: 400 }));
  await setWeek(all);
  await go('#/week/2026-12-20');
  let t = await text();
  let lab = (t.match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(!(await page.locator('main .weekmiss').count()) && /\d%/.test(lab), 'Weekly: closed Sunday is not missing, labor % shows (' + lab + ')');
  const part = Object.assign({}, all);
  delete part['2026-12-21'];
  delete part['2026-12-22'];
  await setWeek(part);
  await page.evaluate(() => {
    const S = SSApp.state();
    S.tax = S.tax || {};
    S._wasOpened = S.tax.opened || null;
    S.tax.opened = '2026-12-23';
    SSApp.save();
  });
  await go('#/week/2026-12-20');
  t = await text();
  lab = (t.match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(!(await page.locator('main .weekmiss').count()) && /\d%/.test(lab), 'opened Dec 23: Dec 21 and 22 are not "no sales typed" (' + lab + ')');
  await page.evaluate(() => {
    const S = SSApp.state();
    if (S._wasOpened) S.tax.opened = S._wasOpened;
    else delete S.tax.opened;
    delete S._wasOpened;
    SSApp.save();
  });

  // ---------- 3. one labor % rule, the missing day named ----------
  const short = Object.assign({}, all);
  delete short['2026-12-26'];
  await setWeek(short);
  await go('#/week/2026-12-20');
  t = await text();
  lab = (t.match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(/waits for sales on Sat, Dec 26/.test(lab), 'Weekly names the missing day (' + lab + ')');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { quick: { done: true } });
    SSApp.save();
  });
  await go('#/home');
  await page.waitForTimeout(2500);
  // Today's "Last week" card (under More on Today; the headline on Mondays)
  const lw = await page.evaluate(() => {
    const x = [...document.querySelectorAll('main .card')].find(c => c.querySelector('h2') && c.querySelector('h2').textContent === 'Last week');
    return x ? x.textContent : '';
  });
  ok(/labor % waits for sales on Sat, Dec 26/.test(lw) && !/labor \d/.test(lw), 'Today\'s Last week says the same (' + lw + ')');
  await setWeek(all);

  // ---------- 4. pay missing only once someone has worked ----------
  const np = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.shifts.punches[site] = [];
    S.shifts.sched[site] = [];
    S.shifts.team[site] = [
      { id: 'c22a', n: 'Pat', tier: 'staff' },
      { id: 'c22b', n: 'Lee', tier: 'staff' },
    ];
    S.pay = { people: { c22a: { rate: 15 }, c22b: { rate: 16 } } };
    SSApp.save(true);
    return true;
  });
  await go('#/week/2026-12-20');
  t = await text();
  ok(np && !/⚠ pay missing/.test(t) && /Pat and Lee have hourly pay but no clock-ins or shifts this week/.test(t), 'nobody has worked yet: no "⚠ pay missing", the note names them');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site].push({ id: 'c22p', pid: 'c22a', who: 'Pat', in: '2026-12-10T15:00:00.000Z', out: '2026-12-10T20:00:00.000Z', brk: 0, via: 'phone' });
    SSApp.save(true);
  });
  await go('#/week/2026-12-20');
  t = await text();
  ok(/⚠ pay missing for 1 person/.test(t), 'Pat worked before and has nothing this week: "⚠ pay missing for 1 person"');

  // ---------- 5. Schedule ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.sched[S.site] = [{ id: 'c22s', who: 'Lee', date: '2026-12-28', start: '10:00', end: '16:00' }];
    SSApp.save(true);
  });
  await go('#/schedule', 'manager');
  await page.waitForSelector('main .grid.g3 > .card');
  const sun = page.locator('main .grid.g3 > .card').nth(0);
  const st = await sun.innerText();
  ok(/Sun/.test(st) && /Closed/.test(st) && /Closed every Sunday \(Store facts\)/.test(st), 'Sunday card says Closed every Sunday');
  ok((await sun.locator('button.closetoggle').count()) === 0, 'no "Mark the store closed" on a regular closed day');
  const mon = page.locator('main .grid.g3 > .card').nth(1);
  answer = false;
  dialogs.length = 0;
  await mon.locator('button.closetoggle').click();
  await page.waitForTimeout(500);
  const shut1 = await page.evaluate(() => !!((SSApp.state().shifts.closed || {})[SSApp.state().site] || {})['2026-12-28']);
  ok(
    /^Close the store on Mon Dec 28\? Shifts that day: \S+ \d+[ap]m to \d+[ap]m\. It stays on the schedule and still counts until you remove it\.$/.test(dialogs[0] || '') && !shut1,
    'Mark closed asks first; No keeps it open (' + dialogs[0] + ')',
  );
  answer = true;
  await page.locator('main .grid.g3 > .card').nth(1).locator('button.closetoggle').click();
  await page.waitForTimeout(600);
  const shut2 = await page.evaluate(() => !!((SSApp.state().shifts.closed || {})[SSApp.state().site] || {})['2026-12-28']);
  ok(shut2 && /Closed/.test(await page.locator('main .grid.g3 > .card').nth(1).innerText()), 'OK closes it, and the card says Closed');
  await shot('w22-closed-schedule', 'main .grid.g3');
  await page.evaluate(() => {
    const S = SSApp.state();
    delete S.shifts.closed[S.site]['2026-12-28'];
    SSApp.save();
  });

  // ---------- 6. Today on a closed day: checklist badge, drawer counts ----------
  const today = await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'manager';
    S.shifts.punches[S.site].push({ id: 'c22q', pid: 'c22b', who: 'Lee', in: '2026-12-20T16:00:00.000Z', out: '2026-12-20T18:00:00.000Z', brk: 0, via: 'phone' });
    SSApp.save(true);
    return {
      shut: SSApp.storeShut('2026-12-27'),
      badge: SSApp.badges.checklists ? SSApp.badges.checklists() : null,
      miss: (SSApp.tillMissedCounts ? SSApp.tillMissedCounts() : []).map(x => x.d),
    };
  });
  ok(today.shut && !today.badge, 'closed today: no opening checklist badge');
  ok(!today.miss.includes('2026-12-20'), 'no drawer "no count" for the closed Sunday Dec 20 (' + today.miss.join(', ') + ')');
  // Security read: "Closed that day" on a day people clocked in must not hide the missing count from the owner
  const hid = await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site].push({ id: 'c22s', pid: 'c22b', who: 'Lee', in: '2026-12-24T15:00:00.000Z', out: '2026-12-24T20:00:00.000Z', brk: 0, via: 'phone' });
    S.shifts.closed = S.shifts.closed || {};
    (S.shifts.closed[S.site] = S.shifts.closed[S.site] || {})['2026-12-24'] = true;
    SSApp.save(true);
    const m = SSApp.tillMissedCounts().map(x => x.d);
    delete S.shifts.closed[S.site]['2026-12-24'];
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id !== 'c22s');
    SSApp.save(true);
    return m;
  });
  ok(hid.includes('2026-12-24'), '"Closed that day" does not hide a worked day with no drawer count (' + hid.join(', ') + ')');

  // ---------- 7. Sign-in safety and PIN punches ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site].push({ id: 'c22t', pid: 'c22b', who: 'Lee', in: '2026-12-23T15:00:00.000Z', out: '2026-12-23T20:00:00.000Z', brk: 0, via: 'tablet' });
    SSApp.save(true);
  });
  const card = await page.evaluate(() => {
    let S0;
    // a signed-in owner, with a stand-in server that answers every call with nothing
    const v = document.createElement('div');
    const was = [SSApp.mfa, SSApp.demo, SSApp.sb];
    const stub = new Proxy(function () {}, {
      get: (o, k) => (k === 'then' ? undefined : stub),
      apply: () => Promise.resolve({ data: null, error: null }),
    });
    SSApp.mfa = { listed_role: 'owner' };
    SSApp.demo = false;
    SSApp.sb = stub;
    S0 = SSApp.state();
    S0.tier = 'owner';
    try {
      location.hash = '#/safety';
      SSApp.route();
    } catch (e) {
      v.dataset.err = e.message;
    }
    const c = document.querySelector('main .losttablet');
    [SSApp.mfa, SSApp.demo, SSApp.sb] = was;
    return c ? c.textContent : 'no card: ' + (v.dataset.err || document.querySelector('main').textContent.slice(0, 200));
  });
  ok(
    (/People have clocked in with a PIN on the tablet/.test(card) && !/Nobody has clocked in with a PIN yet/.test(card)),
    'Sign-in safety: PIN punches seen (' + card.slice(0, 90) + ')',
  );
  const src = fs.readFileSync(path.join(ROOT, 'app/safety.js'), 'utf8');
  ok(/if \(p\.via === 'tablet' \|\| \/\^\(tablet\|wrote\)\$\/\.test\(p\.outVia\)\) n\+\+/.test(src), 'safety.js counts PIN punches with no login');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
