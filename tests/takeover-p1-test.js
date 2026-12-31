// Run: node tests/takeover-p1-test.js [screenshot folder]
// fixp1 takeover (Dec 31 pass bot p04: a new owner bought the bookstore this month, the manager quit, large text).
// Demo store, Wisconsin, a lived store (books-seed.js), clock pinned to Thu Dec 31, 2026 10:00.
//   1. Sales tax due today leads Today with a red "Due today" badge (above the clock times to check), and its link
//      opens the filing step for that period: the state's site, Mark paid.
//   2. A store manager who left: "Did the last person file this?" on the filing step, the leaving checklist offers
//      "Take over from Max", Today too, and Ask sends "the manager quit" to the Hand-over.
//   3. "New owner since" (Business details): periods before it are "Before you owned it", not owed or asked; income tax
//      counts from that day; last year is not asked; Today says to ask the previous owner about November.
//   4. Hand-over prefill: hours from the schedule and clock-ins, vendors bought from, the money picture from Money,
//      each marked "Found in your records". The pull step and empty Bills / Safe log say the app only knows what it saw.
//   5. Hiring: the true cost slider starts at the job's pay; "Three must-haves" is a big box.
//   6. Large text (150%) at 390 wide: the hand-over never runs off the right edge; the save bar sits above the tabs.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const M = require('./playtest/books-seed.js');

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
const flat = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(fl),
      contentType: types[path.extname(fl)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T10:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () =>
      window.SSApp &&
      SSApp.allLoaded &&
      SSApp.allLoaded() &&
      SSApp.books &&
      SSApp.daySales &&
      SSApp.payroll &&
      window.SSShifts &&
      SSApp.takeoverRecent,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      SSApp.state().tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(wait == null ? 8000 : wait);
  };
  const shot = async (n, sel) => {
    if (!OUT) return;
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') }).catch(() => {});
  };
  const g = async s =>
    flat(
      await page
        .locator(s)
        .first()
        .innerText()
        .catch(() => ''),
    );

  // a lived Wisconsin store: a year of sales, bills and pay; a team with a manager; clock-ins to 9 PM on Thursdays
  const seed = M.make('2026-12-31');
  await page.evaluate(
    async m => {
      const S = SSApp.state();
      S.site = 'main';
      S.tier = 'owner';
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      await SSApp.facts.set('business.year_started', 2017);
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.cashflow = S.cashflow || {};
      S.cashflow.main = Object.assign({}, S.cashflow.main, {
        days: JSON.parse(JSON.stringify(m.days)),
        accounts: [],
        demoSeeded: true,
      });
      S.exp = (S.exp || [])
        .filter(e => e.site !== 'main')
        .concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)))
        .concat([
          { id: 'e-sup', site: 'main', date: '2026-12-08', cat: 'Inventory purchases', amt: 2400, payee: 'Northwoods Book Supply' },
        ]);
      S.duties = { main: { stPaid: [], a: {} } };
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.tax = Object.assign({}, S.tax, { filed: {} });
      delete S.tax.opened;
      delete S.booksYear;
      const sh = S.shifts;
      sh.team.main = [
        { id: 'p-own', n: 'Ray', tier: 'owner' },
        { id: 'p-max', n: 'Max', tier: 'manager' },
        { id: 'p-sam', n: 'Sam', tier: 'staff' },
        { id: 'p-kay', n: 'Kayla', tier: 'staff' },
      ];
      sh.punches.main = m.punches.map((x, i) =>
        Object.assign({}, x, { id: 'pu' + i, in: new Date(x.in).toISOString(), out: new Date(x.out).toISOString() }),
      );
      sh.sched.main = [];
      // a Thursday close at 9 PM, as the bot saw on the schedule
      sh.punches.main.push({
        id: 'pu-late',
        pid: 'p-kay',
        who: 'Kayla',
        in: new Date('2026-12-24T13:00:00').toISOString(),
        out: new Date('2026-12-24T21:00:00').toISOString(),
        brk: 0,
      });
      // an open clock-in from yesterday: "clock times to check" is marked first on Today
      sh.punches.main.push({ id: 'pu-open', pid: 'p-sam', who: 'Sam', in: new Date('2026-12-30T12:02:00').toISOString(), out: null, brk: 0 });
      SSApp.setStoreTax(5.5, 'main');
      try {
        sessionStorage.clear();
      } catch (e) {}
      SSApp.save(true);
    },
    seed,
  );

  // ---------- 1. due today leads Today, with a badge; the link opens the filing step ----------
  await go('#/home', 10000);
  const n1 = await page.evaluate(() => SSAreas.needsList().map(x => ({ t: x.t, href: x.href, due: x.dueOn || '' })));
  const st1 = n1[0] || {};
  ok(/^Sales tax for November 2026/.test(st1.t) && st1.due === '2026-12-31', '1. first in Needs you: "' + st1.t + '"');
  ok(st1.href === '#/money/stfile.2026-11-01', '1. it opens the filing step for November: ' + st1.href);
  const li1 = await g('main .needlist li:first-child');
  ok(/Sales tax for November/.test(li1) && /Due today/.test(li1), '1. Today shows it first with "Due today": "' + li1 + '"');
  const clockI = n1.findIndex(x => /clock times? to check|no clock-out/i.test(x.t));
  ok(clockI !== 0, '1. the clock times line is not above it (at ' + clockI + ')');
  await shot('takeover-p1-today-due', 'main .card.needs');
  await go('#/money/stfile.2026-11-01', 9000);
  const f1 = await g('main .stfile');
  ok(/File November 2026 sales tax/.test(f1) && /due today/.test(f1), '1. the filing step names the period and the day: "' + f1.slice(0, 90) + '"');
  ok(/Sign in at Wisconsin's tax site/.test(f1) && /Mark paid/.test(f1), '1. where to file and Mark paid');
  ok(!/Did the last person file this/.test(f1), '1. no takeover yet: no "Did the last person file this?"');
  const order1 = await page.evaluate(() => {
    const a = document.querySelector('main .stfile'),
      c = document.querySelector('main .thismonth');
    return !!a && !!c && !!(a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  ok(order1, '1. the filing step is above This month on Money');
  await shot('takeover-p1-stfile', 'main .stfile');

  // ---------- 2. the store manager left ----------
  await page.evaluate(() => {
    const p = SSApp.state().shifts.team.main.find(x => x.id === 'p-max');
    p.left = '2026-12-20';
    SSApp.save(true);
    if (window.SSAccess && SSAccess.leftSweep) SSAccess.leftSweep();
  });
  const r2 = await page.evaluate(() => SSApp.takeoverRecent());
  ok(r2 && r2.who === 'Max', '2. a store change is seen: ' + JSON.stringify(r2));
  await go('#/home', 6000);
  const n2 = await page.evaluate(() => SSAreas.needsList().map(x => x.t + ' => ' + x.href));
  ok(n2.some(t => /^Take over from Max: write down how the store runs .* => #\/handover$/.test(t)), '2. Today offers the Hand-over');
  await go('#/access/leave-max', 3000);
  const a2 = await g('main #acc-leave-max');
  ok(/Take over from Max: write down how the store runs/.test(a2), '2. the leaving checklist offers it right there');
  const ask2 = await page.evaluate(() =>
    ['our manager quit, what did she do every week?', 'I am taking over the store', 'what did the manager do every day'].map(q => {
      const l = SSApp.askLocal(q);
      return l ? l.href : '';
    }),
  );
  ok(ask2.every(x => x === '#/handover'), '2. Ask sends manager-quit questions to the Hand-over: ' + ask2.join(', '));
  await go('#/money/stfile.2026-11-01', 9000);
  const f2 = await g('main .stfile');
  ok(/Did the last person file this\?/.test(f2), '2. the filing step asks "Did the last person file this?"');
  await page.locator('main .stfile button', { hasText: "Don't know" }).click();
  await page.waitForTimeout(300);
  const f2b = await g('main .stfile');
  ok(/Ask them today/.test(f2b) && /Mark paid/.test(f2b), "2. Don't know: who to ask, and the filing steps stay");
  await page.locator('main .stfile button', { hasText: 'Yes, they filed it' }).click();
  await page.waitForTimeout(500);
  const f2c = await g('main .stfile');
  const rec2 = await page.evaluate(() => (SSApp.state().duties.main.stPaid || []).filter(x => x.from === '2026-11-01'));
  ok(/The last person filed it/.test(f2c) && rec2.length === 1 && rec2[0].prevFiled && rec2[0].amt == null, '2. Yes saves it as filed by them (no amount)');
  await page.evaluate(() => {
    const d = SSApp.state().duties.main;
    d.stPaid = [];
    delete d.stPrevAsk;
    SSApp.save(true);
  });

  // ---------- 3. New owner since Dec 5 ----------
  const before3 = await page.evaluate(async () => {
    const d = await SSApp.books.taxDue();
    return { set: d.set, before: d.quarters.filter(x => x.before).length };
  });
  await go('#/bizinfo', 3000);
  const own3 = page.locator('main input[aria-label="New owner since"]');
  ok((await own3.count()) === 1, '3. Business details has "New owner since"');
  await own3.fill('2026-12-05');
  await own3.dispatchEvent('change');
  await page.waitForTimeout(300);
  const saved3 = await page.evaluate(() => SSApp.state().duties.main.ownedFrom);
  ok(saved3 === '2026-12-05', '3. saved in the owner-only duties area: ' + saved3);
  ok(/Taxes before Dec 5, 2026 were the previous owner's/.test(await g('main label.bizowned')), '3. it says what it does');
  const t3 = await page.evaluate(async () => {
    const DS = SSApp.daySales,
      ps = DS.stPeriods(),
      d = await SSApp.books.taxDue(),
      past = await SSApp.books.missedPast(2025),
      o = await DS.taxOwed();
    return {
      prev: ps.filter(p => p.paid && p.paid.prev).map(p => p.name),
      dec: (ps.find(p => p.from === '2026-12-01') || {}).paid || null,
      set: d.set,
      before: d.quarters.filter(x => x.before).map(x => x.q),
      text: d.text,
      past,
      yrAsk: DS.yrAsk(2025),
      un: o.unList,
      late: o.late.length,
    };
  });
  ok(t3.prev.includes('November 2026') && t3.prev.includes('June 2026') && !t3.dec, '3. periods before Dec 5 are the previous owner\'s: ' + t3.prev.length);
  ok(t3.late === 0 && !t3.un.length, '3. none of them owed or asked: late ' + t3.late + ', unanswered ' + JSON.stringify(t3.un));
  ok(t3.before.join() === '1,2,3' && before3.before === 0, '3. estimated tax Q1-Q3 2026 are before the takeover: ' + t3.before.join());
  ok(t3.set > 0 && t3.set < before3.set * 0.25, '3. income tax counts from Dec 5 only: $' + Math.round(t3.set) + ' (was $' + Math.round(before3.set) + ')');
  ok(/Counted from Dec 5, 2026, when you took over/.test(t3.text), '3. and says so: "' + t3.text + '"');
  ok(!t3.past && t3.yrAsk === false, '3. 2025 is not asked (not theirs)');
  await go('#/home', 8000);
  const n3 = await page.evaluate(() => SSAreas.needsList().map(x => ({ t: x.t, href: x.href, due: x.dueOn || '' })));
  ok(
    /^Sales tax for November 2026 \(about \$[\d,]+\) is due today\. Before you owned it: did the previous owner file it\? ›$/.test(n3[0].t) &&
      n3[0].href === '#/money/stfile.2026-11-01',
    '3. Today: ask the previous owner, first: "' + n3[0].t + '"',
  );
  ok(!n3.some(x => /send about .* to the state by Dec 31/.test(x.t)), '3. November is not called owed on Today');
  await go('#/money/stfile.2026-11-01', 9000);
  const f3 = await g('main .stfile');
  ok(/before you owned the store \(Dec 5, 2026\)/.test(f3) && /Did the previous owner file this\?/.test(f3), '3. the filing step: "' + f3.slice(0, 140) + '"');
  await go('#/money', 12000);
  await page.evaluate(() => document.querySelectorAll('main details.stlist, main details.stprevfold').forEach(d => (d.open = true)));
  const m3 = await g('main details.stprevfold');
  ok(/^Before you owned it \(\d+\)/.test(m3) && /ask the previous owner if this was filed/.test(m3), '3. Money folds them: "' + m3.slice(0, 120) + '"');

  // ---------- 4. Hand-over prefill and the "what the app has seen" line ----------
  await go('#/handover/start', 2000);
  await page.getByRole('radio', { name: /Taking over a store/ }).click();
  await page.waitForTimeout(200);
  const ho4 = page.locator('main input[aria-label="New owner since"]');
  ok((await ho4.isVisible()) && (await ho4.inputValue()) === '2026-12-05', '4. the Hand-over\'s first step has "New owner since", filled in');
  await go('#/handover/pull', 2000);
  ok(/Holds, special orders and bills still open/.test(await g('main')) && /The last manager may have kept others on paper or in email/.test(await g('main')), '4. the pull step says the app only knows what it saw');
  await go('#/handover/hours', 2000);
  const h4 = await page.evaluate(() => [
    document.querySelector('main input[aria-label="Thursday closes"]').value,
    !!document.querySelector('main .hofound'),
  ]);
  ok(h4[0] >= '21:00' && h4[1], '4. hours from the clock-ins: Thursday closes ' + h4[0] + ', marked found');
  await go('#/handover/vendors', 2000);
  const v4 = await g('main .hofoundv');
  ok(/You bought from these/.test(v4) && /Northwoods Book Supply/.test(v4) && /Found in your records/.test(v4), '4. vendors bought from come first: "' + v4.slice(0, 160) + '"');
  await go('#/handover/money', 6000);
  const m4 = await page.evaluate(() =>
    ['sales', 'rent', 'payroll'].map(k => {
      const l = [...document.querySelectorAll('main label.f')].find(x =>
        k === 'sales' ? /normal week/.test(x.textContent) : k === 'rent' ? /Rent each month/.test(x.textContent) : /Staff pay/.test(x.textContent),
      );
      return l ? [l.querySelector('input').value, /Found in your records/.test(l.textContent)] : null;
    }),
  );
  ok(m4.every(x => x && +x[0] > 0 && x[1]), '4. the money picture is filled from the records: ' + JSON.stringify(m4));
  await page.getByRole('button', { name: 'Save and keep going' }).click();
  await page.waitForTimeout(400);
  const hm4 = await page.evaluate(() => SSApp.state().handmoney.main);
  ok(hm4.sales > 0 && hm4.rent === 1800 && hm4.payroll > 0, '4. saved with the step: ' + JSON.stringify([hm4.sales, hm4.rent, hm4.payroll]));
  await go('#/bills', 3000);
  ok(/This is what the app has seen/.test(await g('main .takeovernote')), '4. empty Bills says what the app has seen');
  await go('#/safe', 3000);
  ok(/kept the safe on paper/.test(await g('main .takeovernote')), '4. the Safe log with no count says so too');

  // ---------- 5. hiring ----------
  await go('#/hire', 3000);
  const musts = page.locator('main textarea[name=musts]');
  ok((await musts.count()) === 1, '5. "Three must-haves" is a big box');
  await page.evaluate(() => {
    const d = document.querySelector('main textarea[name=musts]').closest('details');
    if (d) d.open = true;
  });
  await page.locator('main input[name=lo]').fill('16');
  await page.locator('main input[name=hi]').fill('19');
  await page.locator('main input[name=hi]').evaluate(e => e.closest('form').requestSubmit());
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const d = document.querySelector('main textarea[name=musts]').closest('details');
    if (d) d.open = true;
  });
  await page.getByRole('button', { name: /See the true cost per hour/ }).first().click();
  await page.waitForTimeout(1500);
  const rate5 = await page.evaluate(() => {
    const r = [...document.querySelectorAll('main input[type=range]')][0];
    return r ? r.value : '';
  });
  ok(+rate5 === 16, '5. the true cost starts at the job\'s pay: ' + rate5);

  // ---------- 6. large text ----------
  await page.addStyleTag({ content: 'html{font-size:150%}' });
  for (const st of ['pull', 'hours', 'openclose', 'vendors', 'money', 'calls']) {
    await go('#/handover/' + st, 1200);
    const o = await page.evaluate(() => {
      const f = document.querySelector('.hofoot'),
        n = document.querySelector('nav.side');
      const bd = document.querySelector('.hobody');
      window.scrollTo(0, bd.getBoundingClientRect().top + window.scrollY + 300);
      const fr = f ? f.getBoundingClientRect() : null,
        nr = n ? n.getBoundingClientRect() : null;
      return {
        sw: document.documentElement.scrollWidth,
        wrap: getComputedStyle(document.querySelector('.hosteps')).flexWrap,
        over: fr && nr ? Math.round(fr.bottom - nr.top) : 0,
        tall: fr ? Math.round(fr.height) : 0,
      };
    });
    ok(
      o.sw <= 390 && o.wrap === 'wrap' && o.over <= 1 && o.tall < 130,
      '6. large text, ' + st + ': width ' + o.sw + ', pills ' + o.wrap + ', save bar ' + o.tall + 'px tall, ' + o.over + 'px into the tabs',
    );
  }
  await shot('takeover-p1-bigtext-hours');

  ok(!errs.length, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
