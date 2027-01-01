// Run: NODE_PATH=/opt/node-tools/node_modules node tests/hire-p15-test.js [screenshot folder]
// Pass 15 (p33, an owner's first-ever hire). Demo bookstore, clock pinned to Fri Jan 1 2027, 8 PM. Invented name.
//   A. The job lines (longer than 120 characters) save whole, the box counts down, the three job parts tick themselves,
//      and "Your job post" turns the lines, must-haves and pay range into a post to copy
//   B. "Find people through people" opens, with the job post in it
//   C. "Hired" starts one new-hire flow: pay and first day typed once fill in Add someone on Team (name, pay, first
//      day, email), the first-days plan is made with the name and first day, the HR file shows the start date and
//      the I-9 and new-hire report due dates
//   D. The plan follows the person's shifts (afternoons: "Close the store with someone") and the owner adds a step
//   E. Team: "About $X a month with employer taxes" from the same math as the hiring sliders, owner only
//   F. The first-hire lesson starts with the EIN and has the posters; old ticks stay on their steps
//   G. The payroll service cost says the base fee; "Use a payroll service instead" changes the setup box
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
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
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
  await page.clock.install({ time: new Date('2027-01-01T20:00:00') }); // pinned clock (CI is UTC)
  await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://shop.test' });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, 'hire-p15-' + n + '.png'), fullPage: true }) : null);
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
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { type: 'bookstore' });
    S.hr = { trust: { level: 'standard' } };
    SSApp.save(true);
  });
  const NAME = 'Nora Quill',
    FIRST = '2027-01-14';
  const WHAT =
    'Help customers find a read, run the register and shelve new books. Afternoons Tuesday to Friday, 3 to 8 PM. Close the store Fridays with the owner.';

  await step('A', async () => {
    await go('#/hire', 'owner');
    let t = flat(await main());
    ok(/0 of 7 steps done/.test(t), 'A. standard level starts at 0 of 7 steps');
    const box = page.locator('#hire-job textarea[name=what]');
    ok((await box.getAttribute('maxlength')) === '1000' && (await box.getAttribute('data-count')) === '', 'A. the job box is longer and counts down');
    await box.fill(WHAT);
    await page.fill('#hire-job textarea[name=musts]', 'Weekends\nCan lift 30 lb\nGood with customers');
    await page.fill('#hire-job input[name=lo]', '14');
    await page.fill('#hire-job input[name=hi]', '15.5');
    await page.locator('#hire-job form button[type=submit]').click();
    await page.waitForTimeout(500);
    const saved = await page.evaluate(() => SSApp.state().hr.trust.job.what);
    ok(saved === WHAT && WHAT.length > 120, 'A. the job lines saved whole (' + WHAT.length + ' characters)');
    t = flat(await main());
    ok(/1 of 7 steps done/.test(t), 'A. saving the job lines ticks the job step (1 of 7)');
    ok(/✓ Done/.test(await page.locator('#hire-job > summary').innerText()), 'A. the job step says Done');
    ok((await page.locator('#hire-job .autotick').count()) === 3, 'A. each part says "from what you saved"');
    const post = flat(await page.locator('#hire-job .jobpost').textContent());
    ok(
      /We're hiring at/.test(post) &&
        post.includes('Close the store Fridays') &&
        /- Can lift 30 lb/.test(post) &&
        /Pay: \$14 to \$15\.50 an hour/.test(post),
      'A. the job post has the lines, must-haves and pay range',
    );
    ok((await page.locator('#hire-job button', { hasText: 'Copy the job post' }).count()) === 1, 'A. Copy the job post button');
  });

  await step('B', async () => {
    const det = page.locator('#hire-find');
    await det.locator('> summary').click();
    await page.waitForTimeout(200);
    ok(await det.evaluate(d => d.open), 'B. Find people through people opens');
    ok(/Your job post/.test(await det.innerText()), 'B. it offers the job post too');
    await shot('1-job');
  });

  await step('C', async () => {
    await page.fill('input[aria-label="Candidate name"]', NAME);
    await page.fill('input[aria-label="Who sent them"]', 'A regular customer');
    await page.getByRole('button', { name: 'Add candidate' }).click();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Hired', exact: true }).click();
    await page.waitForTimeout(400);
    const w = page.locator('.welcome');
    ok((await w.count()) === 1 && /Welcome Nora in/.test(await w.innerText()), 'C. Hired shows "Welcome Nora in"');
    ok((await w.locator('input[name=pay]').inputValue()) === '14', 'C. pay starts at the job pay');
    await w.locator('input[name=pay]').fill('14.50');
    await w.locator('input[name=start]').fill(FIRST);
    await w.locator('input[name=em]').fill('nora@example.com');
    await shot('2-welcome');
    await w.locator('button[type=submit]').click();
    await page.waitForTimeout(1200);
    ok(/#\/team/.test(await page.evaluate(() => location.hash)), 'C. it goes on to Team');
    const f = page.locator('form.addperson');
    ok(
      (await f.locator('input[name=n]').inputValue()) === NAME &&
        (await f.locator('input[name=rate]').inputValue()) === '14.5' &&
        (await f.locator('input[name=start]').inputValue()) === FIRST &&
        (await f.locator('input[name=em]').inputValue()) === 'nora@example.com',
      'C. Add someone is filled in: name, pay, first day, email',
    );
    ok((await f.locator('.fromhire').count()) === 1, 'C. "From hiring" line on the form');
    const plan = await page.evaluate(n => SSApp.rampPlanOf(n), NAME);
    ok(!!plan && plan.start === FIRST && plan.track === 'staff', 'C. the first-days plan is made with the first day');
    await f.locator('input[name=em]').fill(''); // no invite in the demo
    await f.locator('input[name=pin]').fill('4826');
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(1200);
    const p = await page.evaluate(
      n => SSApp.state().shifts.team[SSApp.state().site].find(x => x.n === n),
      NAME,
    );
    ok(!!p && p.start === FIRST, 'C. Nora is on the Team with her first day');
    const cid = await page.evaluate(() => SSApp.state().hr.trust.cands[0].id);
    await go('#/hirecand/' + cid, 'owner');
    const wl = flat(await page.locator('.welcomelist').innerText());
    ok(/✓ On the Team/.test(wl) && /✓ HR file/.test(wl) && /✓ First-days plan/.test(wl), 'C. the candidate page ticks Team, HR file, plan');
    await go('#/hrfile/' + encodeURIComponent(p.id), 'owner');
    ok((await page.locator('form input[name=start]').first().inputValue()) === FIRST, 'C. the HR file start date is the first day');
    const hr = flat(await main());
    ok(/I-9 checked.*due by Jan 19, 2027/.test(hr), 'C. I-9 due by Jan 19 (3 business days)');
    ok(/new hire to the state.*due by Feb 3, 2027/.test(hr), 'C. new-hire report due by Feb 3 (20 days)');
    await shot('3-hrfile');
  });

  await step('D', async () => {
    await page.evaluate(n => {
      const S = SSApp.state();
      S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).concat([
        { id: 'nq1', date: '2027-01-14', start: '15:00', end: '20:00', who: n },
        { id: 'nq2', date: '2027-01-15', start: '15:00', end: '20:00', who: n },
        { id: 'nq3', date: '2027-01-19', start: '15:00', end: '21:00', who: n },
      ]);
      SSApp.save(true);
    }, NAME);
    const plan = await page.evaluate(n => SSApp.rampPlanOf(n), NAME);
    await go('#/ramp/' + plan.id, 'owner');
    let t = flat(await page.locator('main').textContent());
    ok(/Close the store with someone/.test(t) && !/Open the store with someone/.test(t), 'D. afternoon shifts: close with someone, not open');
    const d1 = page.locator('details.rampday').first();
    await d1.locator('.rampown input').fill('Where the returns shelf is');
    await d1.locator('.rampown button').click();
    await page.waitForTimeout(500);
    t = flat(await page.locator('main').textContent());
    ok(/Where the returns shelf is/.test(t) && /Added for this store/.test(t), 'D. the owner adds a store step');
    await page.evaluate(n => {
      const S = SSApp.state();
      S.shifts.sched[S.site].find(x => x.id === 'nq2').start = '09:00';
      SSApp.save(true);
    }, NAME);
    await go('#/ramp/' + plan.id, 'owner');
    ok(/Open the store with someone/.test(await page.locator('main').textContent()), 'D. a morning shift keeps "Open the store"');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.sched[S.site].find(x => x.id === 'nq2').start = '15:00';
      SSApp.save(true);
    });
  });

  await step('E', async () => {
    await go('#/team', 'owner');
    await page.waitForTimeout(800);
    const row = page.locator('main .item', { hasText: NAME }).first();
    const line = flat(await row.locator('.teamcost').innerText());
    const want = await page.evaluate(() => {
      const R = window.Ripple,
        s = R.forState(Object.assign({}, R.DEFAULTS, SSApp.state().ripple || {}));
      if (s.suta == null) s.suta = R.RATES.suta * 100;
      // the weeks with her shifts: Jan 10 (5 h + 5 h) and Jan 17 (6 h) -> 8 h a week on average
      return Math.round(R.employerCost(0, R.payYear(14.5, 8, 52).year, s).total / 12);
    });
    ok(
      line.includes('About $' + want.toLocaleString() + ' a month with employer taxes') && /8 h(rs?)? a week scheduled/.test(line),
      'E. Team row: ' + line + ' (want $' + want + ')',
    );
    await shot('4-team');
    await go('#/team', 'manager');
    await page.waitForTimeout(800);
    ok((await page.locator('main .teamcost').count()) === 0, 'E. a manager does not see the monthly cost');
  });

  await step('F', async () => {
    await page.evaluate(() => {
      SSApp.state().basicsDone = { hiring: { s0: true } };
      SSApp.save(true);
    });
    await go('#/lesson/hiring', 'owner');
    const steps = page.locator('ol.gsteps > li');
    const first = flat(await steps.first().innerText());
    ok(/employer number \(EIN\)/.test(first), 'F. the first step is the EIN');
    ok(/workplace posters/.test(flat(await page.locator('ol.gsteps').innerText())), 'F. the posters step is there');
    const wc = steps.filter({ hasText: "workers' comp policy" }).first();
    ok(await wc.locator('input.gtick').isChecked(), "F. an old tick stays on the workers' comp step");
    ok(!(await steps.first().locator('input.gtick').isChecked()), 'F. the EIN step starts unticked');
    ok(/7 small steps|1 of 7 done/.test(flat(await main())), 'F. 7 steps in all');
  });

  await step('G', async () => {
    await page.evaluate(() => {
      const R = window.Ripple,
        el = document.createElement('div');
      el.id = 'rptest';
      document.querySelector('main').append(el);
      R.mount(el, { only: 'hire', firstHire: true });
    });
    await page.waitForTimeout(400);
    const rp = flat(await page.locator('#rptest').innerText());
    ok(/base fee \(about \$40 to \$80 a month; we count \$49\) plus about \$6 to \$12 a month per person/.test(rp), 'G. first hire: base fee plus per person');
    ok(!/Gusto Simple/.test(rp), 'G. no brand plan named');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = S.payroll || {};
      S.payroll.settings = Object.assign(S.payroll.settings || {}, { provider: 'self', picked: true });
      S.payroll.runs = (S.payroll.runs || []).filter(r => r.site !== S.site);
      delete (S.payroll.periods || {})[S.site];
      SSApp.save(true);
    });
    await go('#/payrollsetup', 'owner');
    const btn = page.locator('main button', { hasText: 'Use a payroll service instead' });
    if (!(await btn.count())) {
      ok(false, 'G. no "Use a payroll service instead" on setup: ' + flat(await main()).slice(0, 200));
      return;
    }
    await btn.first().click();
    await page.waitForTimeout(200);
    const pickSel = page.locator('main select[aria-label="Payroll service"]');
    ok((await pickSel.count()) === 1, 'G. the services list shows');
    await pickSel.selectOption('gusto');
    await page.waitForTimeout(300);
    ok((await page.locator('main select[name=provider]').inputValue()) === 'gusto', 'G. the setup box now says Gusto');
    ok(/Tap Save to keep it/.test(await page.locator('body').innerText()), 'G. it says to tap Save');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
