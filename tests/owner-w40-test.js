// Run: node tests/owner-w40-test.js [screenshot folder]
// fixw40 (Dec 31 size bots r06, r11), in the demo store, Thursday Dec 31, 2026:
//   1. (r06) Going away has its own page, #/away/going, linked from People, Owner duties, Could it run without you?
//      and Ask ("going on vacation"). Need a decision? keeps one line with "Set it up" where the form was.
//   2. (r06) "Away from" starts it by itself: saved ahead, the toast says "Saved. Max will be in charge from Jan 11."
//      (not "Welcome back."); on that day it is on. Back on before Away from is refused.
//   3. (r06) While the owner is away, the card leads a manager's Today (it was folded under More on Today).
//   4. (r06) Owner duties: "Give to <person>" on a daily or weekly duty puts it on that person's weekly rhythm (only
//      that title and day; the duties area stays owner only), takes it off the owner's list, and counts on Could it
//      run without you?. Take it back undoes both. Only the person it was given to gets it as Today's job.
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
const flat = x =>
  String(x || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date(2026, 11, 31, 10) });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.awayNow && window.SSShifts && window.SSDuties,
    null,
    { timeout: 60000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1200);
  };
  const text = async s =>
    flat(
      await page
        .locator(s || 'main')
        .first()
        .innerText()
        .catch(() => ''),
    );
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
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const lastToast = () =>
    page.evaluate(() => {
      const t = [...document.querySelectorAll('.toast')].map(x => x.innerText.trim()).filter(Boolean);
      return t[t.length - 1] || '';
    });

  await page.evaluate(() => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state(),
      site = S.site;
    S.setup[site] = Object.assign({}, S.setup[site], { quick: { done: true } });
    const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
    S.shifts.team[site] = own.concat([
      // fixw41: each has a PIN, so a duty given to them reaches them (no PIN and no login = "can't sign in")
      { id: 'w40m', n: 'Max', tier: 'manager', pinHash: 'x' },
      { id: 'w40s', n: 'Sam', tier: 'staff', pinHash: 'x' },
    ]);
    S.handbook = S.handbook || {};
    S.handbook[site] = Object.assign(S.handbook[site] || {}, { away: {}, rhythm: [] });
    SSApp.save(true);
  });

  await step('1', async () => {
    await go('#/away', 'owner');
    const t = await text();
    ok(
      /Going away\?/.test(t) && (await page.locator('main .goingline a[href="#/away/going"]').count()) === 1,
      '1. Need a decision? keeps one Going away line with Set it up',
    );
    ok((await page.locator('main input[name="until"]').count()) === 0, '1. the form itself is on its own page now');
    await go('#/away/going', 'owner');
    ok(
      (await page.locator('main form input[name="from"]').count()) === 1,
      '1. #/away/going has the form with Away from',
    );
    ok(/Before you go/.test(await text()), '1. Before you go is on the page too');
    await go('#/people', 'owner');
    ok((await page.locator('main .goinglink a[href="#/away/going"]').count()) === 1, '1. People links to Going away');
    await go('#/duties', 'owner');
    ok(
      (await page.locator('main .goinglink a[href="#/away/going"]').count()) === 1,
      '1. Owner duties links to Going away',
    );
    await go('#/independence', 'owner');
    ok(
      (await page.locator('main .goinglink a[href="#/away/going"]').count()) === 1,
      '1. Could it run without you? links to Going away',
    );
    const r = await page.evaluate(async () => {
      SSApp.state().tier = 'owner';
      const x = await SSJune.answer("I'm going on vacation for a week, what do I set up?");
      return (x.acts || []).map(a => a[1]);
    });
    ok(r.includes('#/away/going'), '1. Ask: a vacation question opens Going away (' + r.join(', ') + ')');
    const st = await page.evaluate(async () => {
      SSApp.state().tier = 'staff';
      const x = await SSJune.answer('can I take a trip next week');
      return (x.acts || []).map(a => a[1]);
    });
    ok(!st.includes('#/away/going'), '1. staff asking about a trip do not get the owner page');
  });

  await step('2', async () => {
    await go('#/away/going', 'owner');
    await page.fill('main form input[name="from"]', '2027-01-11');
    ok(await page.locator('main form input[name="on"]').isChecked(), "2. picking Away from ticks I'm away");
    await page.fill('main form input[name="until"]', '2027-01-18');
    await page.selectOption('main form select[name="charge"]', 'Max');
    await page.click('main form button[type="submit"]');
    await page.waitForTimeout(500);
    const t = await lastToast();
    ok(/^Saved\. Max will be in charge from Jan 11\.$/.test(t), '2. toast: "' + t + '"');
    ok(!(await page.evaluate(() => SSApp.awayNow())), '2. not away yet before Jan 11');
    ok(/Going away Jan 11/.test(await text('main form h2')), '2. heading says when');
    await shot('w40-going', 'main form');
    // the day comes: on by itself
    const on = await page.evaluate(() => {
      const a = SSApp.state().handbook[SSApp.state().site].away;
      a.from = '2026-12-31';
      SSApp.save(true);
      return SSApp.awayNow();
    });
    ok(on, '2. on by itself on the Away from day');
    await go('#/away/going', 'owner');
    await page.fill('main form input[name="from"]', '2027-01-20');
    await page.fill('main form input[name="until"]', '2027-01-18');
    await page.click('main form button[type="submit"]');
    await page.waitForTimeout(400);
    ok(/Back on is before Away from/.test(await lastToast()), '2. Back on before Away from is refused');
    ok(
      (await page.evaluate(() => SSApp.state().handbook[SSApp.state().site].away.from)) === '2026-12-31',
      '2. nothing saved on a refused save',
    );
  });

  await step('3', async () => {
    await go('#/home', 'manager', 1500);
    const first = await page.evaluate(() => {
      const m = document.querySelector('main');
      const c = m.querySelector('.awaypin');
      if (!c) return { has: false };
      const needs = m.querySelector('.card.needs, .todaymore');
      const before = !needs || c.compareDocumentPosition(needs) & Node.DOCUMENT_POSITION_FOLLOWING;
      return { has: true, before: !!before, inMore: !!c.closest('details') };
    });
    ok(
      first.has && first.before && !first.inMore,
      '3. manager Today: the away card is pinned at the top ' + JSON.stringify(first),
    );
    ok(/Max is in charge/.test(await text('main .awaypin')), '3. it names who is in charge');
    await shot('w40-pin');
    await go('#/home', 'owner', 1500);
    ok(
      (await page.locator('main .awaypin a[href="#/away/going"]').count()) === 1,
      '3. the owner sees it too, with Change or end it',
    );
    await page.evaluate(() => {
      const a = SSApp.state().handbook[SSApp.state().site].away;
      a.on = false;
      SSApp.save(true);
    });
    await go('#/home', 'manager', 1200);
    ok((await page.locator('main .awaypin').count()) === 0, '3. back: no card');
  });

  await step('4', async () => {
    await go('#/duties/all', 'owner');
    const sel = page.locator('main select[aria-label^="Give Take the cash deposit"]');
    ok((await sel.count()) === 1, '4. the daily deposit duty has Give to');
    const nMonth = await page.locator('main select[aria-label^="Give Close the month"]').count();
    ok(nMonth === 0, '4. a monthly duty has no Give to');
    await sel.evaluate(x => (x.closest('details').open = true));
    await sel.selectOption('Max');
    await page.waitForTimeout(500);
    ok(
      /^Given to Max\. It shows on their Today every day\.$/.test(await lastToast()),
      '4. toast: ' + (await lastToast()),
    );
    const st = await page.evaluate(() => {
      const S = SSApp.state(),
        r = (S.handbook[S.site].rhythm || []).filter(x => x.duty === 'deposit');
      return { r, off: !!S.duties[S.site].off.deposit };
    });
    ok(
      st.r.length === 1 && st.r[0].who === 'Max' && st.r[0].day === 'daily' && st.off,
      '4. on the rhythm for Max, off the owner list',
    );
    ok(
      Object.keys(st.r[0]).sort().join(',') === 'at,day,duty,href,id,t,who',
      '4. only the title, day and who are shared (' + Object.keys(st.r[0]).join(',') + ')',
    );
    await go('#/duties/all', 'owner');
    ok(/given to Max/.test(await text()), '4. the duty says given to Max');
    await go('#/independence', 'owner');
    const ind = flat(await page.evaluate(() => document.querySelector('main').textContent));
    ok(
      /✓Your daily or weekly jobs are given to someone (\(yes\) )?· Take the cash deposit[^·]*: Max/.test(ind),
      '4. Could it run without you? counts it: ' + (ind.match(/.{0,60}given to someone.{0,80}/) || [''])[0],
    );
    // only Max gets it as Today's job
    const jobs = await page.evaluate(() => {
      // a clerk with nothing else waiting: the checklist and Needs you stubbed empty, so the rhythm step is reached
      const me = SSApp.me,
        cc = SSShifts.checkCount,
        nl = SSAreas.needsList;
      SSApp.state().tier = 'staff';
      SSShifts.checkCount = () => ({ total: 0, done: 0 });
      SSAreas.needsList = () => [];
      const out = {};
      for (const n of ['Max', 'Sam']) {
        SSApp.me = () => n;
        const x = SSRamp.nextUp();
        out[n] = x.kind + ': ' + x.t;
      }
      Object.assign(SSApp, { me });
      SSShifts.checkCount = cc;
      SSAreas.needsList = nl;
      SSApp.state().tier = 'owner';
      return out;
    });
    ok(/^rhythm: Take the cash deposit/.test(jobs.Max), "4. Max's Today job: " + jobs.Max);
    ok(!/deposit/.test(jobs.Sam), "4. Sam doesn't get it: " + jobs.Sam);
    await go('#/duties/all', 'owner');
    await page.evaluate(() =>
      [...document.querySelectorAll('main button')].find(x => x.textContent === 'Take it back from Max').click(),
    );
    await page.waitForTimeout(400);
    const back = await page.evaluate(() => {
      const S = SSApp.state();
      return {
        r: (S.handbook[S.site].rhythm || []).filter(x => x.duty === 'deposit').length,
        off: !!S.duties[S.site].off.deposit,
      };
    });
    ok(back.r === 0 && !back.off, '4. Take it back undoes both');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
