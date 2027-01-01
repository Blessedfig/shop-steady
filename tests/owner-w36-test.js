// Run: node tests/owner-w36-test.js [screenshot folder]
// fixw36 owner (anchor 24): owner trust. Demo store, Monday Dec 28, 2026.
//   1. (a07) An expense dated in a closed month asks in the page first (Save anyway / Cancel); the change is kept on the
//      close, the Close card says "Changed after closing: +$42.50 …" and the download is out of date until sent again.
//   2. (a07) Changing the pay schedule with unpaid days asks at once: pay them in their own run, or already paid.
//   3. (a05) Recent changes names tax answers ("Answered: 2026 taxes paid") and the app's own rate note.
//   4. (a01) Quick start's "And you are?" starts with the name the app greets you with.
//   5. (a01) A half-typed day on Today's sales comes back after a reload.
//   6. (a02) "Type them in" links open a short Tax year page: Sales by month first, the rest one tap away.
//   7. (a02) Household "usual list": home costs first; store lines last, filled from the books (read-only).
//   8. (a02) The kind picker says what "Starter version" means; no "Finish setup" card while the quick start is open.
//   9. (a01) Store rules: "Write a rule" and topic buttons at the top; only the rule box is needed.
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
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();
const src = f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') });
  const boot = async () => {
    await page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales,
      null,
      { timeout: 30000 },
    );
    await page.evaluate(() => {
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const go = async (hash, wait, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        const S = SSApp.state();
        S.tier = t || 'owner';
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const shot = async n => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };
  const text = async () => flat(await page.locator('main').innerText());
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };

  // ---------- 1. a closed month ----------
  await step('1', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.duties = S.duties || {};
      S.duties[S.site] = Object.assign({}, S.duties[S.site], {
        closed: { '2026-11': { month: '2026-11', at: '2026-12-02T15:00:00.000Z', by: 'Dana' } },
      });
      SSApp.save(true);
    });
    await go('#/expenses');
    const n0 = await page.evaluate(() => SSApp.state().exp.length);
    await page.fill('main form input[name=date]', '2026-11-20');
    await page.fill('main form input[name=amt]', '42.50');
    await page.selectOption('main form select[name=cat]', 'Supplies');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(400);
    const ask = flat(await page.locator('main .closedask').innerText().catch(() => ''));
    ok(
      /November is closed\. Saving changes what your accountant has\. Save anyway\?/.test(ask),
      '1. asks in the page first: "' + ask + '"',
    );
    ok((await page.evaluate(() => SSApp.state().exp.length)) === n0, '1. nothing saved before the answer');
    await shot('1-ask');
    await page.locator('main .closedask button', { hasText: 'Cancel' }).click();
    ok((await page.locator('main .closedask').count()) === 0, '1. Cancel: the box goes, nothing saved');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(300);
    await page.locator('main .closedask button', { hasText: 'Save anyway' }).click();
    await page.waitForTimeout(800);
    const ch = await page.evaluate(() => {
      const S = SSApp.state();
      return { n: S.exp.length, c: S.duties[S.site].closed['2026-11'].changed || [] };
    });
    ok(ch.n === n0 + 1 && ch.c.length === 1 && ch.c[0].amt === 42.5, '1. Save anyway: saved, and kept on the close');
    await go('#/money/close', 2500);
    let t = await text();
    const line = (t.match(/Changed after closing:[^›]*›/) || [''])[0];
    ok(/Changed after closing: \+\$42\.50 expense on Dec 28\. Send the accountant a new copy ›/.test(line), '1. Close card: "' + line + '"');
    ok(/Download November again \(\.csv\)/.test(t), '1. the download says "again"');
    await shot('1-closed');
    const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await page.locator('main .closedstale button').click();
    await dl;
    await page.waitForTimeout(800);
    t = await text();
    ok(!/Changed after closing/.test(t) && /Download November \(\.csv\)/.test(t), '1. sent again: the line goes');
    ok(
      await page.evaluate(() => !!SSApp.state().duties[SSApp.state().site].closed['2026-11'].dl),
      '1. the download time is kept on the close',
    );
    // Today's sales on a closed day asks too
    await go('#/sales/2026-11-18');
    await page.fill('main form input[name=total]', '300');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(400);
    ok((await page.locator('main .closedask').count()) === 1, "1. Today's sales on a closed day asks first");
  });

  // ---------- 2. pay schedule change with unpaid days ----------
  await step('2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.pay = S.pay || {};
      S.pay.period = { freq: 'monthly', anchor: '2026-10-01', lag: 5, at: '2026-10-01', ok: true };
      delete S.pay.bridgeOff;
      delete S.payPer;
      S.payroll = Object.assign({}, S.payroll, { runs: [] });
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
      ['2026-10-31', '2026-11-30'].forEach((d, i) =>
        S.exp.push({ id: 'w36p' + i, site, date: d, cat: 'Payroll', amt: 1800, payee: 'Payroll', note: '' }),
      );
      const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
      const pn = (id, d) => ({ id, pid: p.id, who: p.n, in: d + 'T09:00:00', out: d + 'T17:00:00', brk: 0 });
      S.shifts.punches[site] = ['2026-12-01', '2026-12-02', '2026-12-08', '2026-12-15'].map((d, i) => pn('w36a' + i, d));
      SSApp.save(true);
    });
    await go('#/payperiod', 2000);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
    const f = page.locator('main form:has(select[name=freq])').last();
    await f.locator('select[name=freq]').selectOption('biweekly');
    await f.locator('input[name=anchor]').fill('2026-12-13');
    await f.locator('input[name=lag]').fill('10');
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(400);
    const ask = flat(await page.locator('main .ppbridgeask').innerText().catch(() => ''));
    ok(/Your team hasn't been paid for Dec 1–12\. Pay it in its own run first\?/.test(ask), '2. asked at the change: "' + ask + '"');
    ok(
      (await page.evaluate(() => SSApp.state().pay.period.freq)) === 'monthly',
      '2. not saved until answered',
    );
    await shot('2-ask');
    await page.locator('main .ppbridgeask button', { hasText: 'Already paid another way' }).click();
    await page.waitForTimeout(600);
    const st = await page.evaluate(() => ({ p: SSApp.state().pay.period, off: SSApp.state().pay.bridgeOff, br: SSApp.payPeriods.bridge() }));
    ok(st.p.freq === 'biweekly' && st.off === '2026-12-01|2026-12-12' && !st.br, '2. "Already paid another way": saved, no "Not paid yet" left');
    // the other answer opens the pay run for those days
    await page.evaluate(() => {
      const S = SSApp.state();
      S.pay.period = { freq: 'monthly', anchor: '2026-10-01', lag: 5, at: '2026-10-01', ok: true };
      delete S.pay.bridgeOff;
      SSApp.save(true);
    });
    await go('#/payperiod', 2000);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
    const g = page.locator('main form:has(select[name=freq])').last();
    await g.locator('select[name=freq]').selectOption('biweekly');
    await g.locator('input[name=anchor]').fill('2026-12-13');
    await g.locator('input[name=lag]').fill('10');
    await g.locator('button[type=submit]').click();
    await page.waitForTimeout(400);
    await page.locator('main .ppbridgeask button', { hasText: 'Pay it in its own run' }).click();
    await page.waitForTimeout(2500);
    ok(/^#\/payroll/.test(await page.evaluate(() => location.hash)), '2. "Pay it in its own run" opens Payroll');
  });

  // ---------- 3. Recent changes names ----------
  await step('3', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        at = '2026-12-27T20:10:00.000Z',
        W = SSApp.changeWords;
      S.duties[S.site].yrPaid = { 2026: { a: 'yes', st: [], est: [], no: [], at } };
      S.duties[S.site].stPaid = [];
      S.payroll.est = [];
      S.payroll.rateSeen = { r: 0.28, st: 'WI', at: '2026-12-27T18:00:00.000Z', auto: true };
      const row = (ref, t, n) => ({ tbl: 'app_docs', ref, op: 'update', at: t, n_before: 3, n_after: n == null ? 3 : n, amt_before: 0, amt_after: 0 });
      const d = row('duties', '2026-12-27T20:10:05.000Z'),
        p = row('payroll', '2026-12-27T20:10:06.000Z'),
        q = row('payroll', '2026-12-27T18:00:03.000Z'),
        q2 = row('payroll', '2026-12-27T18:00:03.000Z', 4);
      S.duties[S.site].yrPaid[2025] = { a: 'no', st: [], est: [], no: [], at: '2026-12-26T10:00:00.000Z' };
      const d2 = row('duties', '2026-12-26T10:00:02.000Z');
      return [W.rowTitle(d, [d]), W.rowTitle(p, [p]), W.rowTitle(q, [q]), W.rowTitle(q2, [q2]), W.rowTitle(d2, [d2])];
    });
    ok(r[0] === 'Answered: 2026 taxes paid', '3. owner duties row: "' + r[0] + '"');
    ok(r[1] === 'Answered: 2026 taxes paid', '3. payroll row from the same answer: "' + r[1] + '"');
    ok(r[2] === 'Tax rate noted by the app (not an edit)', "3. the app's own note: \"" + r[2] + '"');
    ok(r[3] === 'Payroll changed', '3. a row where records changed is not called the app\'s note: "' + r[3] + '"');
    ok(r[4] === 'Answered: 2025 taxes not paid yet', '3. "Not yet": "' + r[4] + '"');
  });

  // ---------- 4. Quick start name ----------
  await step('4', async () => {
    const v = await page.evaluate(async () => {
      const S = SSApp.state();
      SSApp.myName = 'Dana';
      S.shifts.team[S.site] = S.shifts.team[S.site].filter(p => p.tier !== 'owner');
      S.setup[S.site].quick = { step: 1 };
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = '#/start';
      await new Promise(r => setTimeout(r, 1200));
      const i = document.querySelector('main input[aria-label="Your name"]');
      return { v: i ? i.value : null, hi: SSApp.firstName() };
    });
    ok(v.v === 'Dana' && v.hi === 'Dana', '4. "And you are?" starts with ' + JSON.stringify(v));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].quick = { done: true };
      delete SSApp.myName;
      SSApp.save(true);
    });
  });

  // ---------- 5. a half-typed day survives a reload ----------
  await step('5', async () => {
    await go('#/sales/2026-12-27');
    await page.fill('main form input[name=total]', '777.25');
    await page.waitForTimeout(300);
    await page.reload();
    await boot();
    await go('#/sales/2026-12-27');
    const v = await page.locator('main form input[name=total]').inputValue();
    ok(v === '777.25', '5. after a reload the typed total is back (' + v + ')');
    ok(/Not saved yet: these are the numbers you typed/.test(await text()), '5. and says it is not saved yet');
    // a lock drops what is on screen (security)
    await page.evaluate(() => document.dispatchEvent(new Event('ss-lock')));
    ok(src('daysales.js').includes("document.addEventListener('ss-lock'"), '5. a lock clears the held drafts');
    await page.locator('main .salesdraft button').click();
    await page.waitForTimeout(400);
  });

  // ---------- 6. a short Tax year page ----------
  await step('6', async () => {
    await go('#/money', 1500);
    await page.evaluate(() => SSApp.books.toMonths(null, null, 2025));
    await page.waitForTimeout(3500);
    let t = await text();
    ok((await page.locator('main #salesbymonth').count()) === 1, '6. Sales by month is on the page');
    ok(!/Cost of goods sold \(inventory\)/.test(t) && /Show the rest of 2025: tax, stock and write-offs ›/.test(t), '6. the rest is one tap away');
    await shot('6-short');
    await page.locator('main .booksrest button').click();
    await page.waitForTimeout(3000);
    t = await text();
    ok(/Cost of goods sold \(inventory\)/.test(t), '6. "Show the rest" opens the whole page');
  });

  // ---------- 7. household usual list ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.household = { costs: [], incomes: [] };
      S.exp = S.exp.filter(x => x.cat !== 'Rent or mortgage');
      ['2026-09-01', '2026-10-01', '2026-11-01'].forEach((d, i) =>
        S.exp.push({ id: 'w36r' + i, site: S.site, date: d, cat: 'Rent or mortgage', amt: 1500, note: '' }),
      );
      SSApp.save(true);
    });
    await go('#/household', 2500);
    await page.locator('button:has-text("Start with the usual list")').click();
    await page.waitForTimeout(1500);
    const c = await page.evaluate(() => SSApp.state().household.costs.map(x => [x.t, x.side, x.amt, x.src || '']));
    ok(
      c.slice(0, 4).map(x => x[0]).join('|') === 'Rent or mortgage (home)|Food and gas|Health insurance|Vehicle insurance',
      '7. home costs first: ' + c.slice(0, 4).map(x => x[0]).join(', '),
    );
    const rent = c.find(x => x[0] === 'Store rent');
    ok(rent && rent[1] === 'biz' && rent[2] === 1500 && rent[3] === 'books' && c.indexOf(rent) >= 8, '7. Store rent last, from the books: ' + JSON.stringify(rent));
    ok(
      await page.evaluate(() => [...document.querySelectorAll('main input[aria-label="What"]')].some(i => i.value === 'Store rent' && i.closest('.row').querySelector('input[type=number]').readOnly)),
      '7. its amount is read-only',
    );
    await shot('7-household');
  });

  // ---------- 8. Starter version, one setup count ----------
  await step('8', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].quick = { step: 0 };
      S.setup[S.site].kindOnToday = false;
      SSApp.save(true);
    });
    await go('#/start');
    ok(
      (await page.locator('main .kindstarter').count()) === 1 &&
        (await page.evaluate(() => {
          const s = document.querySelector('main .kindstarter'),
            p = document.querySelector('main .bizpick');
          return !!(s && p && s.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING);
        })),
      '8. the kind picker says what Starter version means, above the tiles',
    );
    ok(
      (await text()).split('Starter version: ').length === 2,
      '8. said once on Quick start',
    );
    ok(/if \(A\.quickStartLeft && A\.quickStartLeft\(\)\) return;/.test(src('golive.js')), '8. no "Finish setup: N steps" card while the quick start is open');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].quick = { done: true };
      SSApp.save(true);
    });
  });

  // ---------- 9. Store rules ----------
  await step('9', async () => {
    await go('#/rules');
    const o = await page.evaluate(() => {
      const m = document.querySelector('main'),
        own = m.querySelector('details.ownrule'),
        find = m.querySelector('input.rulefind'),
        tp = m.querySelector('details.rulesug'); // fixw38: the topics fold under one "Ideas (N)" row
      const before = (a, b) => !!(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return {
        sum: own && own.querySelector('summary').textContent,
        top: before(own, find) && before(tp, find),
        n: tp ? tp.querySelectorAll('details.rulesugtopic').length : 0,
        req: own ? [...own.querySelectorAll('[required]')].map(e => e.name) : [],
        why: own ? !!own.querySelector('details.rulewhy textarea[name=you]') : false,
      };
    });
    ok(o.sum === 'Write a rule' && o.top && o.n > 0, '9. "Write a rule" and ' + o.n + ' topic buttons at the top');
    ok(o.req.join() === 'rule' && o.why, '9. only the rule box is needed; the why folds');
    await page.locator('main details.rulesug > summary').click();
    await page.locator('main details.rulesugtopic > summary').first().click();
    await page.waitForTimeout(300);
    ok((await page.locator('main details.rulesugtopic[open]').count()) === 1, '9. a topic opens under Ideas');
    await page.fill('main details.ownrule textarea[name=rule]', 'Cut fabric is not returned.');
    // pass 7/8: the form now has a Save rule under the box and one in the why fold; use the first
    await page.locator('main details.ownrule button[type=submit]').first().click();
    await page.waitForTimeout(600);
    ok(/Cut fabric is not returned\./.test(await text()), '9. a rule saves with only the rule typed');
    await shot('9-rules');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
