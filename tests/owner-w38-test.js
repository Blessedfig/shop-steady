// Run: node tests/owner-w38-test.js [screenshot folder]
// fixw38 owner (anchor 26: a01, a02, a03, a04, a05): owner setup and screens. Demo store, Monday Dec 28, 2026.
//   1. (a02) Money: "Bank meeting coming? Get loan-ready ›" under the four top tiles.
//   2. (a02) Tax year: "Sales here = before sales tax (e.g. ...)" over the month boxes; "Same as last month" for Rent.
//   3. (a02) Sales tax pace from the average typed month (not December x3); "N months with no sales typed" counts
//      from the opening month; Tax year's "Filled from" counts rent/payroll/bills typed by the month.
//   4. (a01) Store rules: "Write a rule" open on top; suggestions fold into one "Ideas (N)" row under it.
//   5. (a01) Store mode: an existing tablet login is named (source check: the demo has no server logins).
//   6. (a01) 16-or-17 box names the state (Ohio) with a rules link.
//   7. (a03) Salon: "Are your services taxed in Ohio? (Usually no)"; No: Services (not taxed) + Products (taxed) boxes.
//   8. (a01, a03) Today: a salon or "another kind of shop" with no register picked leads with Quick start, no Shopify link.
//   9. (a05) Tax year's why words for a store that types its sales: no "Sales come in from Shopify".
//  10. (a04) Expenses: "Inventory purchases (last used) · change"; Rent is not remembered.
//  11. (a04) A bill due next year, in December: "Pay it by Dec 31 to count it on 2026's taxes."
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
const flat = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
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
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () =>
      window.SSApp &&
      SSApp.allLoaded &&
      SSApp.allLoaded() &&
      SSApp.books &&
      SSApp.daySales &&
      SSApp.capital &&
      window.SSRamp,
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
  // an April 12, 2025 opening in Wisconsin, 5.5%, no register, sales typed only by the month
  const lived = async duties =>
    page.evaluate(async d => {
      await SSApp.facts.set('business.state', 'Wisconsin');
      SSApp.setStoreTax(5.5);
      const S = SSApp.state();
      S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
      delete S.setup[S.site].untaxed;
      S.exp = [];
      S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [], demoSeeded: true });
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} });
      S.duties = S.duties || {};
      S.duties[S.site] = d;
      delete S.booksYear;
      SSApp.save(true);
    }, duties);
  const MS = {
    '04': 18000,
    '05': 32000,
    '06': 36000,
    '07': 38000,
    '08': 37000,
    '09': 34000,
    10: 33000,
    11: 35000,
    12: 41000,
  };
  const typed2025 =
    clean +
    'const ms=' +
    JSON.stringify(MS) +
    '; Y.salesTypedBy={[site]:{}}; Y.taxTypedBy={[site]:{}}; Y.rentTypedBy={[site]:{"2025-04":3200}}; Y.payTypedBy={[site]:{}}; Y.billsTypedBy={[site]:{}};' +
    ' for (const m in ms){ Y.salesTypedBy[site]["2025-"+m]=ms[m]; Y.taxTypedBy[site]["2025-"+m]=Math.round(ms[m]*0.055); }';

  // ---------- 1. Money: Get loan-ready link ----------
  await step('1', async () => {
    await go('#/money', 3000);
    const r = await page.evaluate(() => {
      const a = document.querySelector('main .banklink a'),
        top = document.querySelector('main .areatop');
      return {
        t: a ? a.closest('p').textContent : '',
        href: a && a.getAttribute('href'),
        after: !!(a && top && top.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING),
        more: !!(a && a.closest('details')),
      };
    });
    ok(
      r.t === 'Bank meeting coming? Get loan-ready ›' && r.href === '#/loanready' && r.after && !r.more,
      '1. ' + JSON.stringify(r),
    );
  });

  // ---------- 2. Tax year: before-tax line; Same as last month ----------
  await step('2', async () => {
    await lived({ a: { salesTax: 'quarter' }, stPaid: [] });
    await setYear(2025, typed2025);
    await setYear(2026, clean);
    await page.evaluate(() => (SSApp.state().booksYear = 2025));
    await go('#/books/months', 5000);
    const line = flat(await page.locator('main .bkbefore').first().innerText());
    ok(
      line === 'Sales here = before sales tax (e.g. $10,550 rung up incl. 5.5% tax = $10,000 here).',
      '2. "' + line + '"',
    );
    const btn = page.locator('main button.bksame[aria-label="Same Rent as last month for May"]');
    ok((await btn.count()) === 1, '2. May has "Same as last month" for Rent');
    ok(
      (await page.locator('main button.bksame[aria-label="Same Rent as last month for Apr"]').count()) === 0,
      '2. not on April (nothing before it)',
    );
    await shot('2-months');
    await btn.click();
    await page.waitForTimeout(1500);
    const v = await page.evaluate(async () => {
      const Y = await SSApp.books.DB.year(2025);
      return ((Y.rentTypedBy || {})[SSApp.state().site] || {})['2025-05'];
    });
    const box = await page.locator('main input[aria-label="Rent for May"]').inputValue();
    ok(v === 3200 && box === '3200', '2. May rent saved as 3200 (' + v + ', box ' + box + ')');
  });

  // ---------- 3. pace from the average month; months counted from opening; Filled from Expenses ----------
  await step('3', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.duties[S.site] = { stPaid: [] };
      SSApp.save(true);
    });
    await go('#/money', 6000);
    const t = await text();
    const m = t.match(/about (\$[\d,]+) sales tax a quarter/);
    // average typed month: $16,720 / 9 = $1,857.78, x3 = $5,573 (December alone x3 was $6,765)
    ok(m && m[1] === '$5,573', '3. pace from the average month: ' + (m ? m[1] : t.slice(0, 120)));
    await go('#/books', 5000);
    const fill = await page.evaluate(() =>
      document.querySelector('main').textContent.match(/Filled from [^.]*\.|Expenses\s*Fills:[^]*?(Not yet|✓ In)/),
    );
    ok(
      fill && /Expenses/.test(fill[0]) && !/Not yet/.test(fill[0]),
      '3. Tax year counts the typed month costs: "' + (fill ? flat(fill[0]).slice(0, 80) : '') + '"',
    );
    // no sales typed at all, quarterly: Apr 2025 to Nov 2026
    await setYear(2025, clean);
    await setYear(2026, clean);
    await lived({ a: { salesTax: 'quarter' }, stPaid: [], stAsked: true });
    await go('#/money', 6000);
    const sum = await page.evaluate(() => {
      const f = document.querySelector('main .stlist details.stleadfold');
      return f ? f.querySelector('summary').textContent : '';
    });
    ok(sum === '20 months with no sales typed ›', '3. "' + sum + '"');
    await shot('3-money');
  });

  // ---------- 4. Store rules ----------
  await step('4', async () => {
    await go('#/rules', 2000);
    const r = await page.evaluate(() => {
      const own = document.querySelector('main details.ownrule'),
        ideas = document.querySelector('main details.rulesug');
      return {
        open: own && own.open,
        sum: ideas && ideas.querySelector('summary').textContent,
        shut: ideas && !ideas.open,
        next: own && own.nextElementSibling === ideas,
        topics: document.querySelectorAll('main .ruletopics').length,
      };
    });
    ok(r.open && /^Ideas \(\d+\)$/.test(r.sum) && r.shut && r.next && !r.topics, '4. ' + JSON.stringify(r));
    await shot('4-rules');
    await page.fill('main details.ownrule textarea[name=rule]', 'Yarn is not returned once wound.');
    // pass 7/8: the form now has a Save rule under the box and one in the why fold; use the first
    await page.locator('main details.ownrule button[type=submit]').first().click();
    await page.waitForTimeout(600);
    ok(/Yarn is not returned once wound\./.test(await text()), '4. a rule saves from the open box');
    await page.fill('main input.rulefind', 'refund');
    await page.waitForTimeout(200);
    ok(await page.evaluate(() => document.querySelector('main details.rulesug').open), '4. a search opens Ideas');
  });

  // ---------- 5. Store mode: an existing tablet login (source) ----------
  await step('5', async () => {
    const s = src('shifts.js'),
      y = src('sync.js');
    ok(
      /A\.deskLogin\(\)\.then/.test(s) && /You already made its login: /.test(s) && /'Sign me out here'/.test(s),
      '5. Store mode names the tablet login',
    );
    ok(/A\.deskLogin = async/.test(y) && /m\.role === 'staff'/.test(y), '5. found among Front desk logins');
  });

  // ---------- 6. 16 or 17 box knows the state ----------
  await step('6', async () => {
    await page.evaluate(async () => {
      await SSApp.facts.set('business.state', 'OH');
      const S = SSApp.state();
      S.setup[S.site].quick = { step: 2 };
      SSApp.save(true);
    });
    await go('#/start', 1500);
    const r = await page.evaluate(() => {
      const lab = [...document.querySelectorAll('main label.checkrow')].find(l => /16 or 17/.test(l.textContent)),
        a = document.querySelector('main .teenline a');
      return { lab: lab ? lab.textContent : '', a: a ? a.textContent : '', href: a && a.href };
    });
    ok(
      /check Ohio's rules for that age/.test(r.lab) &&
        r.a === "Ohio's rules for minors' hours ›" &&
        /dol\.gov/.test(r.href),
      '6. ' + JSON.stringify(r),
    );
    const note = await page.evaluate(() => SSApp.teenRule().t);
    ok(/Ohio's rules for 16 and 17 year olds .*Ohio Department of Commerce/.test(note), '6. "' + note + '"');
  });

  // ---------- 7. Salon: services taxed? two boxes ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].type = 'salon';
      S.setup[S.site].quick = { step: 0 };
      delete S.setup[S.site].svcTax;
      SSApp.save(true);
    });
    await go('#/start', 2000);
    const q = await page.evaluate(() => {
      const f = document.querySelector('main fieldset.svctax');
      return f ? { hid: f.hidden, leg: f.querySelector('legend').textContent } : null;
    });
    ok(q && !q.hid && q.leg === 'Are your services taxed in Ohio? (Usually no)', '7. ' + JSON.stringify(q));
    await shot('7-start');
    await page.check('main fieldset.svctax input[value=no]');
    await page.locator('main .card.qs .row button.btn', { hasText: 'Next' }).first().click();
    await page.waitForTimeout(800);
    ok((await page.evaluate(() => SSApp.state().setup[SSApp.state().site].svcTax)) === 'no', '7. "No" is kept');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].quick = { done: true };
      SSApp.save(true);
    });
    await go('#/sales', 2500);
    const vis = await page.evaluate(() => {
      const f = document.querySelector('main form'),
        lab = n => f.querySelector('input[name=' + n + ']').closest('label');
      return {
        svc: lab('svc').textContent,
        prod: !lab('prod').hidden,
        tot: lab('total').hidden,
        un: lab('untaxed').hidden,
      };
    });
    ok(
      /^Services \(not taxed\)/.test(vis.svc) && vis.prod && vis.tot && vis.un,
      '7. two boxes, old ones hidden: ' + JSON.stringify(vis),
    );
    await page.fill('main form input[name=d]', '2026-12-26').catch(() => {});
    await page.waitForTimeout(800);
    await page.fill('main form input[name=svc]', '500');
    await page.fill('main form input[name=prod]', '270');
    await shot('7-sales');
    await page.locator('main form button[type=submit]').first().click();
    await page.waitForTimeout(1200);
    const day = await page.evaluate(() => {
      const S = SSApp.state(),
        ds = S.cashflow[S.site].days || {};
      return ds['2026-12-26'] || ds['2026-12-28'];
    });
    ok(day && day.total === 770 && day.untaxed === 500, '7. saved as total 770, not taxed 500: ' + JSON.stringify(day));
  });

  // ---------- 8. Today: Quick start leads for a salon / another kind of shop ----------
  await step('8', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        st = S.setup[S.site],
        was = { type: st.type, pos: st.pos },
        q = SSApp.quickStartLeft,
        out = {};
      SSApp.quickStartLeft = () => ({ step: 0, of: 5 });
      delete st.pos;
      for (const k of ['salon', 'retail', 'bookstore']) {
        st.type = k;
        const x = SSRamp.nextUp();
        out[k] = x.t + '|' + (x.alt ? x.alt[0] : '');
      }
      st.type = was.type;
      if (was.pos === undefined) delete st.pos;
      else st.pos = was.pos;
      SSApp.quickStartLeft = q;
      return out;
    });
    ok(
      r.salon === 'Get your store running|' && r.retail === 'Get your store running|',
      '8. salon / another shop: ' + JSON.stringify(r),
    );
    ok(r.bookstore === 'Connect Shopify|I use another register or paper', '8. bookstore unchanged: ' + r.bookstore);
  });

  // ---------- 9. Tax year why words by register ----------
  await step('9', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].type = 'bookstore';
      S.setup[S.site].pos = 'none';
      SSApp.save(true);
    });
    await go('#/books', 4000);
    const t = await page.evaluate(() => document.querySelector('main').textContent);
    ok(
      !/Sales come in from Shopify/.test(t) && /Sales are the days you type or ring up/.test(t),
      '9. typed-sales words on Tax year',
    );
  });

  // ---------- 10. Expenses: last used category ----------
  await step('10', async () => {
    await go('#/expenses', 1500);
    await page.fill('main form input[name=amt]', '86');
    await page.selectOption('main form select[name=cat]', 'Inventory purchases');
    await page.fill('main form input[name=payee]', 'Yarn supplier');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(1200);
    const h1 = flat(
      await page
        .locator('main .lastcat')
        .first()
        .innerText()
        .catch(() => ''),
    );
    ok(h1 === 'Inventory purchases (last used) · change', '10. "' + h1 + '"');
    await shot('10-expenses');
    await page.locator('main .lastcat button').click();
    ok(
      (await page.locator('main form select[name=cat]').inputValue()) === '' &&
        !(await page.locator('main .lastcat').isVisible()),
      '10. change: back to Pick one',
    );
    await page.fill('main form input[name=amt]', '2400');
    await page.selectOption('main form select[name=cat]', 'Rent or mortgage');
    const cov = page.locator('main form select[name=covers]');
    if (await cov.count()) await cov.selectOption({ index: 1 }).catch(() => {});
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => ({
      cat: document.querySelector('main form select[name=cat]').value,
      hint: document.querySelectorAll('main .lastcat').length,
      saved: SSApp.state().exp.some(x => x.cat === 'Rent or mortgage' && x.amt === 2400),
    }));
    ok(after.saved && after.cat === '' && !after.hint, '10. rent saved, not remembered: ' + JSON.stringify(after));
  });

  // ---------- 11. A bill due next year ----------
  await step('11', async () => {
    await page.evaluate(() => {
      SSApp.billAdd({
        name: 'Food supplier',
        amt: 612.8,
        due: '2027-01-04',
        got: '2026-12-28',
        cat: 'Inventory purchases',
      });
      SSApp.billAdd({ name: 'Paper', amt: 40, due: '2026-12-30', got: '2026-12-28', cat: 'Supplies' });
    });
    await go('#/expenses', 1500);
    const r = await page.evaluate(() =>
      [...document.querySelectorAll('main .item.billdue')].map(x => [
        x.querySelector('b').textContent,
        (x.querySelector('.yearendpay') || {}).textContent || '',
      ]),
    );
    const food = r.find(x => /612\.80/.test(x[0])),
      paper = r.find(x => /40\.00/.test(x[0]));
    ok(food && food[1] === "Pay it by Dec 31 to count it on 2026's taxes.", '11. ' + JSON.stringify(food));
    ok(paper && paper[1] === '', '11. not on a bill due this year');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
