// Run: node tests/owner-w37-test.js [screenshot folder]
// fixw37 owner (anchor 25: a01, a02, a03, a04): setup, expenses and bank papers. Demo store, Monday Dec 28, 2026.
//   1. (a01) "Your unsaved expense is back" keeps "Due on" and the due date (not "Paid already").
//   2. (a04) A bill saved from Expenses shows "got Dec 28 · due Jan 7" in Recent.
//   3. (a03) Receipt photo label: "kept as proof" when this store's reading isn't switched on.
//   4. (a03) Kind picker: every group heading first as jump buttons; "Not saved: …" goes once a kind is picked.
//   5. (a02) "Start here: Connect Shopify" only for a Shopify store (not after "Another register" / nothing yet).
//   6. (a02) Lender: "Be ready to explain" flags print on "To check before the bank"; business-only coverage now.
//   7. (a03) Typed hours on Today: "8 h (typed)"; Today's sales list shows the services split; salon backup tip words.
//   8. (a01) Today's backup line: "can't back up by itself" beside "Download a copy weekly ›", no bold card.
//   9. (a02) Money: the first sales tax periods with no sales typed fold ("9 months with no sales typed ›").
//  10. (a02) #/books/months opens just the month boxes; Money and Today offer "Type 2025 by month".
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.capital && window.SSRamp,
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('expert'));
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
    }, hash);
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

  // ---------- 1 + 2. expense draft keeps "Due on"; the bill shows when it came ----------
  await step('1', async () => {
    await go('#/expenses');
    await page.fill('main form input[name=amt]', '860');
    await page.selectOption('main form select[name=cat]', 'Inventory purchases');
    await page.fill('main form input[name=payee]', 'Food supplier');
    await page.check('main form input[name=when][value=due]');
    await page.fill('main form input[name=due]', '2027-01-07');
    await go('#/home', 800);
    await go('#/expenses');
    const st = await page.evaluate(() => {
      const f = document.querySelector('main form');
      return { when: f.when.value, due: f.due.value, hid: f.due.hidden, amt: f.amt.value, back: !!document.querySelector('main .expdraft') };
    });
    ok(st.back && st.when === 'due' && st.due === '2027-01-07' && !st.hid && st.amt === '860', '1. the draft comes back as "Due on Jan 7": ' + JSON.stringify(st));
    await shot('1-draft');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(1200);
    const row = flat(await page.locator('main .item.billdue').first().innerText().catch(() => ''));
    ok(/^\$860\.00 · Bill, got Dec 28 · due Jan 7 \(not paid yet\)/.test(row), '2. Recent: "' + row + '"');
    ok(!(await page.locator('main .expdraft').count()), '1. the draft is gone after saving');
  });

  // ---------- 3. receipt label when reading is off ----------
  await step('3', async () => {
    const lbl = await page.evaluate(async () => {
      const m = new Date().toISOString().slice(0, 7);
      localStorage.setItem('shop-steady-rr-off', m);
      SSApp.demo = false; // the label follows the store's real reader only outside the demo
      location.hash = '#/x';
      location.hash = '#/expenses';
      await new Promise(r => setTimeout(r, 1200));
      const t = (document.querySelector('main form label') || {}).textContent || '';
      const tip = !!document.querySelector('main .rrtip');
      SSApp.demo = true;
      localStorage.removeItem('shop-steady-rr-off');
      return { t, tip, off: SSApp.receiptReader.off() };
    });
    ok(/Receipt photo \(kept as proof for the IRS\)/.test(lbl.t) && !lbl.tip, '3. reading off: "' + flat(lbl.t).slice(0, 60) + '", no "Quickest" tip');
    await go('#/expenses');
    const on = flat(await page.locator('main form label').first().innerText());
    ok(/the app reads it and fills in the rest/.test(on), '3. reading on (demo): "' + on.slice(0, 60) + '"');
  });

  // ---------- 4. kind picker ----------
  await step('4', async () => {
    const r = await page.evaluate(async () => {
      const box = document.createElement('div');
      document.querySelector('main').append(box);
      box.append(SSApp.kindPicker('', () => {}, { t: 'Next', fn() {} }));
      const jump = [...box.querySelectorAll('.kindjump button')].map(x => x.textContent);
      const first = box.querySelector('.bizpick').firstElementChild.classList.contains('kindjump');
      const ns = SSApp.h('p', { class: 'msg err small notsaved' }, 'Not saved: Pick what you run first.');
      document.querySelector('main').append(ns);
      box.querySelector('.qstype[data-kind=salon]').click();
      const gone = !ns.isConnected;
      box.remove();
      return { jump, first, gone };
    });
    ok(r.first && r.jump.some(t => /^Services people come to \(salon, fitness…\)$/.test(t)), '4. jump buttons first: ' + r.jump.join(' | '));
    ok(r.gone, '4. "Not saved: …" goes when a kind is picked');
  });

  // ---------- 5. Start here: Connect Shopify only for Shopify stores ----------
  await step('5', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        st = S.setup[S.site],
        was = st.pos,
        q = SSApp.quickStartLeft;
      SSApp.quickStartLeft = () => ({ step: 0, of: 5 });
      delete st.pos;
      const a = SSRamp.nextUp();
      st.pos = 'none';
      const c = SSRamp.nextUp();
      if (was === undefined) delete st.pos;
      else st.pos = was;
      SSApp.quickStartLeft = q;
      return { a: a.t, c: c.t, alt: c.alt && c.alt[0] };
    });
    ok(r.a === 'Which register do you use?', '5. a new store, register not said: "' + r.a + '"');
    ok(r.c === 'Get your store running' && r.alt === 'Use Shopify? Connect it', '5. "nothing yet / another register": "' + r.c + '" (' + r.alt + ')');
  });

  // ---------- 6. lender ----------
  await step('6', async () => {
    const s = src('capital.js');
    ok(/A banker may ask about/.test(s) && /flags = bankFlags\(N, sales, cogs, typed\)/.test(s), '6. the banker flags print on the check page');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.household = { costs: [] };
      S.loanready = {};
      SSApp.save(true);
    });
    await go('#/loanready', 4000);
    const t = await text();
    const top = flat(await page.locator('main .lr-answer').first().innerText().catch(() => ''));
    ok(/from the business alone/.test(top) || /can't tell|add your profit/.test(top), '6. Get loan-ready top line: "' + top.slice(0, 160) + '"');
    const app = await page.evaluate(() => [...document.querySelectorAll('main .lr-banker li')].map(x => x.textContent));
    ok(!/undefined|NaN/.test(t), '6. no undefined/NaN');
    await go('#/loanpack', 4000);
    const pack = await page.evaluate(() => [...document.querySelectorAll('main .lr-check .lr-flags li')].map(x => x.textContent));
    ok(app.length > 0 && app.join('|') === pack.join('|'), '6. the same flags on the package (' + app.length + '): ' + pack.join(' | ').slice(0, 160));
    await shot('6-loan');
  });

  // ---------- 7. typed hours, sales split, salon words ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site,
        p = S.shifts.team[site].filter(x => x.tier !== 'owner' && !x.left)[0];
      S.shifts.punches[site] = (S.shifts.punches[site] || []).filter(x => !String(x.in).startsWith('2026-12-28'));
      S.shifts.punches[site].push({ id: 'w37t', pid: p.id, who: p.n, in: '2026-12-28T09:00:00', out: '2026-12-28T17:00:00', brk: 0, via: 'added', typedWk: true });
      S.shifts.sched = S.shifts.sched || {};
      SSApp.save(true);
    });
    await go('#/home', 3000);
    const line = flat(await page.locator('main .clockedtoday').first().innerText().catch(() => ''));
    ok(/Hours typed in for today: .*\(8 h \(typed\)\)/.test(line) && !/9:00 AM to 5:00 PM/.test(line), '7. Today: "' + line + '"');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].untaxed = 'Services';
      const c = (S.cashflow[S.site] = S.cashflow[S.site] || {});
      c.days = c.days || {};
      c.days['2026-12-26'] = { total: 770, untaxed: 500, tax: 14.85 };
      SSApp.save(true);
    });
    await go('#/sales', 2500);
    const sp = flat(await page.locator('main .daysplit').first().innerText().catch(() => ''));
    ok(sp === 'Services $500.00 · Products $270.00 (with tax)', '7. daily list split: "' + sp + '"');
    const w = await page.evaluate(() => {
      const S = SSApp.state(),
        was = S.setup[S.site].type;
      S.setup[S.site].type = 'salon';
      const t = SSApp.ownWords('A five-minute video of every shelf answers that.');
      S.setup[S.site].type = was;
      return t;
    });
    ok(w === 'A five-minute video of every room answers that.', '7. salon tip: "' + w + '"');
    ok(/say\(l\.tip\)/.test(src('basics.js')), '7. tips go through the store words');
  });

  // ---------- 8. backup line ----------
  await step('8', async () => {
    const s = src('safety.js');
    ok(/'Download a copy weekly ›'/.test(s) && !/h\('b',null,NOTSET\+' '\)/.test(s), '8. one line by the link, no bold card');
  });

  // ---------- 9 + 10. Money: fold the empty first periods; type last year by month ----------
  const setYear = (y, f) =>
    page.evaluate(
      async ([yy, code]) => {
        const Y = await SSApp.books.DB.year(yy);
        new Function('Y', 'site', code)(Y, SSApp.state().site);
        await SSApp.books.DB.saveYear(yy, Y);
      },
      [y, f],
    );
  const clean =
    'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy;';
  await step('9', async () => {
    await page.evaluate(async () => {
      await SSApp.facts.set('business.state', 'Wisconsin');
      SSApp.setStoreTax(5.5);
      const S = SSApp.state();
      S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
      delete S.setup[S.site].untaxed;
      S.exp = [];
      S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [], demoSeeded: true });
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-01', filed: {} });
      S.duties = S.duties || {};
      S.duties[S.site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true };
      delete S.booksYear;
      SSApp.save(true);
    });
    await setYear(2025, clean);
    await setYear(
      2026,
      clean +
        "Y.salesTypedBy = { [site]: { '2026-10': 20000, '2026-11': 20000 } }; Y.taxTypedBy = { [site]: { '2026-10': 1000, '2026-11': 1000 } };",
    );
    await go('#/money', 6000);
    const r = await page.evaluate(() => {
      const f = document.querySelector('main .stlist details.stleadfold');
      return {
        sum: f ? f.querySelector('summary').textContent : '',
        rows: f ? [...f.querySelectorAll('tbody tr')].map(x => x.cells[0].textContent) : [],
        main: [...document.querySelectorAll('main .stlist > table tbody tr')].map(x => x.cells[0].textContent),
      };
    });
    ok(/^\d+ months with no sales typed ›$/.test(r.sum) && r.rows.length >= 3, '9. folded: "' + r.sum + '" (' + r.rows.join(', ') + ')');
    ok(!r.main.some(n => r.rows.includes(n)), '9. not listed twice: ' + r.main.join(', '));
    await shot('9-money');
    // 10. last year has nothing typed: Money offers "Type 2025 by month"
    const ask = await page.evaluate(() => SSApp.books.lastYearAsk());
    const btn = flat(await page.locator('main a.lastyrask').first().innerText().catch(() => ''));
    ok(ask === true && btn === 'Type 2025 by month ›', '10. Money: "' + btn + '" (ask ' + ask + ')');
  });

  await step('10', async () => {
    await go('#/books/months', 5000);
    const r = await page.evaluate(() => ({
      hash: location.hash,
      grid: !!document.getElementById('salesbymonth'),
      rest: !!document.querySelector('main .booksrest'),
      year: SSApp.state().booksYear,
      why: !!document.querySelector('main details.bkwhy'),
    }));
    ok(r.hash === '#/books' && r.grid && r.rest && r.why, '10. just the month boxes, the reading under "Why?": ' + JSON.stringify(r));
    ok(r.year === 2025, '10. on 2025 (' + r.year + ')');
    await shot('10-months');
    // once 2025 has sales, the asks go
    await setYear(2025, clean + "Y.salesTypedBy = { [site]: { '2025-06': 9000 } };");
    await go('#/money', 6000);
    ok(!(await page.locator('main a.lastyrask').count()), '10. typed: the Money link goes');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
