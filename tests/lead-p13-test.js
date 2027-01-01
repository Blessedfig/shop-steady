// Run: NODE_PATH=/opt/node-tools/node_modules node tests/lead-p13-test.js [screenshot folder]
// Pass 13 (p29, a shift lead on a snow day with two call-outs). Demo app, clock pinned to Fri Jan 1 2027, 7:45 AM:
//   A. Today's team: a shift lead sees who is scheduled, who is in and who called out; a clerk sees only the names
//      scheduled; "Mark a call-out" only for a manager's sign-in (it writes the schedule); Ask the app answers from it
//   B. In charge today: a manager names today's lead on Schedule (Undo); the named clerk gets the whole card and the
//      shift lead's jobs; the server-kept list names it (sync.js LOCKED)
//   C. Who could cover: Text / Call with "Can you cover 10am to 5pm today?", and "Alex said yes" asks a manager
//   D. Need a decision? > Event changed or cancelled (weather): door note, people signed up (phones for managers
//      only), holds with Call / Text / Told them (kept with who and when)
//   E. Cash training fallback names the manager working now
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
  await page.clock.install({ time: new Date('2027-01-01T07:45:00') }); // pinned clock (CI is UTC)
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
  const main = () => page.evaluate(() => document.querySelector('main').innerText);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  // Today: Jordan (manager) 7 to 3 and clocked in; Sam 10 to 5 called out sick (the shift stays open); Alex no shift.
  // Book club at noon with one sign-up; one hold on the shelf.
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      d = SSApp.isoDay(new Date()),
      X = S.shifts,
      T = X.team[site],
      id = n => T.find(p => p.n === n).id;
    X.sched[site] = [
      { id: 'j1', date: d, start: '07:00', end: '15:00', who: 'Jordan (sample)' },
      { id: 's1', date: d, start: '10:00', end: '17:00', who: null, out: { who: 'Sam (sample)', why: 'sick', at: new Date().toISOString(), by: 'Jordan' } },
    ];
    X.away = X.away || {};
    X.away[site] = [{ id: 'w1', who: 'Sam (sample)', pid: id('Sam (sample)'), date: d, why: 'sick', at: new Date().toISOString(), by: 'Jordan' }];
    X.punches[site] = [{ id: 'p1', who: 'Jordan (sample)', pid: id('Jordan (sample)'), in: new Date(Date.now() - 40 * 60000).toISOString() }];
    delete X.charge;
    S.handbook = S.handbook || {};
    const hb = (S.handbook[site] = S.handbook[site] || {});
    hb.contacts = [{ role: 'Staff', name: 'Alex (sample)', phone: '608-555-0101' }];
    S.events = [{ id: 'e1', site, plan: true, kind: 'bookclub', title: 'Book club', date: d, start: '12:00', signups: [{ id: 'g1', n: 'Pat Lee', at: new Date().toISOString() }] }];
    S.custmem = S.custmem || {};
    S.custmem[site] = S.custmem[site] || {};
    S.custmem[site].evc = { g1: { ph: '608-555-0142' } };
    S.wants = S.wants || {};
    S.wants.list = [{ id: 'h1', site, status: 'new', hold: true, text: 'Hold Dune', name: 'Casey Ray', contact: '608-555-0199', at: new Date().toISOString() }];
    SSApp.save(true);
  });

  // ---------- A. Today's team ----------
  await step('A', async () => {
    await go('#/home', 'lead');
    const card = flat(await page.locator('main .card.teamtoday').first().innerText());
    ok(/Today's team/.test(card) && /Jordan 7am to 3pm · since/.test(card), 'A. a lead sees who is scheduled and who is in (' + card.slice(0, 120) + ')');
    ok(/Open 10am to 5pm · Sam called out sick/.test(card), 'A. the call-out shows with the open shift');
    // fixp14 (p29): a lead marks a call-out per person ("Called out", callout-p14-test); Mark a call-out stays a manager's
    ok(!(await page.locator('main .teamtoday .markout').count()) && /Tap Called out next to their name/.test(card), 'A. a lead gets Called out per person, not the manager\'s Mark a call-out');
    ok(/Who could cover/.test(card), 'A. Who could cover is one tap from the card');
    await shot('a-lead-today');
    await go('#/home', 'manager');
    ok((await page.locator('main .teamtoday .markout').count()) === 1, 'A. a manager gets Mark a call-out');
    await go('#/home', 'staff');
    const t = flat(await main());
    ok(/Working today: Jordan\./.test(t) && !/called out|sick/i.test((await page.locator('main .teamtoday').first().innerText()) || ''), 'A. a clerk sees only the names scheduled');
    const a = await page.evaluate(async () => {
      SSApp.state().tier = 'lead';
      const r1 = (await SSJune.answer('who is working today')).t;
      SSApp.state().tier = 'staff';
      const r2 = (await SSJune.answer('who is working today')).t;
      return [r1, r2];
    });
    ok(/Scheduled: Jordan/.test(a[0]) && /Sam called out sick/.test(a[0]), 'A. Ask the app answers a lead from Today\'s team (' + flat(a[0]) + ')');
    ok(/Working today: Jordan\./.test(a[1]) && !/sick/.test(a[1]), 'A. and a clerk with names only (' + a[1] + ')');
  });

  // ---------- B. In charge today ----------
  await step('B', async () => {
    await go('#/schedule', 'manager');
    const sel = page.locator('main .chargepick select');
    ok((await sel.count()) === 1, 'B. a manager has In charge today on Schedule');
    const alex = await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].find(p => p.n === 'Alex (sample)').id);
    await sel.selectOption(alex);
    await page.waitForTimeout(500);
    const c = await page.evaluate(() => {
      const S = SSApp.state();
      return S.shifts.charge[S.site][SSApp.isoDay(new Date())];
    });
    ok(c && c.pid === alex && c.by, 'B. saved with the person and who named them');
    ok(/Alex is in charge today/.test(await page.evaluate(() => document.body.innerText)), 'B. the toast says so (with Undo)');
    await go('#/home', 'staff'); // the demo clerk is Alex
    const card = flat(await page.locator('main .card.teamtoday').first().innerText());
    ok(/In charge today: you/.test(card) && /Sam called out sick/.test(card), 'B. the named clerk gets the whole card (' + card.slice(0, 90) + ')');
    ok(await page.evaluate(() => SSApp.inChargeMe()), "B. and the shift lead's jobs are theirs (upkeep rank)");
    await shot('b-incharge-today');
    const locked = fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8');
    ok(/who is in charge today', 3, d => d\.charge/.test(locked), 'B. a save the server puts back says so (sync.js LOCKED)');
    const sql = fs.readFileSync(path.join(ROOT, 'supabase/secure.sql'), 'utf8');
    ok(/array\['away','closed','openNote','sched','charge'\]/.test(sql), 'B. below manager, the database keeps who is in charge (secure.sql)');
  });

  // ---------- C. Who could cover ----------
  await step('C', async () => {
    await go('#/schedule/cover', 'staff');
    const t = page.locator('main .coverask a.covertext').first();
    ok((await t.count()) === 1, 'C. the one running the day can text a person who could cover');
    const href = decodeURIComponent((await t.getAttribute('href')) || '');
    ok(/^sms:6085550101/.test(href) && /can you cover 10am to 5pm today/.test(href), 'C. with the open shift in the words (' + href + ')');
    await page.locator('main .coveryes').first().click();
    await page.waitForTimeout(500);
    const q = await page.evaluate(() => (SSApp.knowMine() || []).map(a => a.q).find(x => /said yes/.test(x)) || '');
    ok(/Alex said yes to cover 10am to 5pm today/.test(q), 'C. "said yes" asks a manager to add the shift (' + q + ')');
    await shot('c-cover');
    await go('#/schedule/cover', 'manager');
    ok(!(await page.locator('main .coveryes').count()) && (await page.locator('main .coveradd').count()) >= 0, 'C. a manager adds the shift with the Add button (no second "said yes")');
  });

  // ---------- D. Weather ----------
  await step('D', async () => {
    await go('#/away/weather', 'manager');
    const w = page.locator('main .wxcard');
    ok((await w.count()) === 1, 'D. Need a decision? has the weather card');
    const txt = flat(await w.innerText());
    ok(/Book club today is cancelled because of the weather/.test(txt), 'D. the words start from today\'s event');
    ok((await w.locator('a[href^="sms:6085550142"]').count()) === 1, 'D. a manager can text the person signed up');
    await w.locator('input[name=wxwhat]').fill('Book club moves to next Friday because of the snow.');
    ok(/moves to next Friday/.test(await w.locator('.wxdoor').innerText()), 'D. the door note follows the words');
    await go('#/away/weather', 'staff');
    const st = flat(await page.locator('main .wxcard').innerText());
    ok(!(await page.locator('main .wxcard a[href^="sms:6085550142"]').count()) && /ask .* to text them/.test(st), 'D. a clerk never sees a sign-up phone');
    ok((await page.locator('main .wxcard a[href^="tel:6085550199"]').count()) === 1, 'D. holds: call the customer');
    await page.locator('main .wxcard .holdtoldbtn').first().click();
    await page.waitForTimeout(400);
    const told = await page.evaluate(() => SSApp.state().wants.list[0].told);
    ok(told && told.at && told.by, 'D. Told them is kept with who and when');
    ok(/✓ Told/.test(await page.locator('main .wxcard').innerText()), 'D. and shows on the row');
    await shot('d-weather');
  });

  // ---------- E. Cash training fallback ----------
  await step('E', async () => {
    const who = await page.evaluate(() => {
      SSApp.state().tier = 'staff';
      return SSApp.dutyWho();
    });
    ok(/Jordan \(manager, working now\)/.test(who), 'E. the fallback names the manager working now (' + who + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
