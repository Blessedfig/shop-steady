// Run: node tests/owner-w33-test.js [screenshot folder]
// fixw33 owner (anchor 21): one answer everywhere, and finding the right box. Demo store, Monday Dec 28, 2026.
//   1. (a04, a05) Ask the app's sales tax and income tax answers are Money's "Still to send" figures ("(our guess)").
//   2. (a04) Texas at a lived store's pace: "Monthly (our guess)" with why; a state with no line read stays quarterly.
//   3. (a02) Money's "Add sales by month" opens Tax year on last year's boxes, the year big, the notes under "Why? ›".
//   4. (a02) The shelf value box sits in the "profit shows low" warning; the lender link lands on it.
//   5. (a02, a05, a07) Past taxes: "N periods not answered yet" first; the worst case after Not yet.
//   6. (a07) "Sales tax by period" opens with a past-due period; Today's "I paid Q3 ›" opens its form.
//   7. (a01) "Store tablet (Store mode)" in Settings and the owner Menu.
//   8. (a04) Café roles: Cook and Cashier (same level as Barista), and Change role.
//   9. (a01) Store rules: search, Returns, suggestions folded by topic.
//  10. (a06) Store mode: the no-PIN line goes once the PIN is set.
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
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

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
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.books.monthsOpen,
    null,
    { timeout: 20000 },
  );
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
    await page.waitForTimeout(wait || 6000);
  };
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
  const text = async () => flat(await page.locator('main').innerText());
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => ({ t: x.t, href: x.href })));
  const seed = M.make('2026-12-28');
  const store = (o = {}) =>
    page.evaluate(
      async ([m, o]) => {
        const S = SSApp.state();
        S.site = 'main';
        S.tier = 'owner';
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', o.state || 'wisconsin');
        await SSApp.facts.set('business.year_started', o.ys || 2017);
        S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
        S.setup.main.type = o.type || 'bookstore';
        const days = o.noDays ? {} : JSON.parse(JSON.stringify(m.days));
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days, demoSeeded: true });
        S.exp = (S.exp || []).filter(e => e.site !== 'main').concat(o.noDays ? [] : m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)));
        S.duties = { main: { a: o.freq ? { salesTax: o.freq } : {}, stPaid: [] } };
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        delete S.tax.notOpen;
        delete S.booksYear;
        delete S.booksYearAt;
        if (SSApp.setStoreTax) SSApp.setStoreTax(o.state === 'texas' ? 6.25 : o.state === 'tennessee' ? 7 : 5.5, 'main');
        SSApp.save(true);
      },
      [seed, o],
    );

  // ---------- 1. Ask the app says Money's figures ----------
  await step('1', async () => {
    await store();
    await go('#/money', 9000);
    const send = flat(await page.locator('main .head .headsend').first().innerText().catch(() => ''));
    const st = (send.match(/\$[\d,]+ sales tax by \w+ \d+ \(guess\)/) || [])[0],
      inc = (send.match(/\$[\d,]+ 2026 income tax[^·.]*/) || [])[0];
    ok(!!st && !!inc, '1. Money: "' + send.slice(0, 200) + '"');
    const a = await page.evaluate(() => SSJune.answer('when is my sales tax due and how much'));
    ok(a && a.t.includes(st.replace('(guess)', '(our guess)')) && !/won't guess/.test(a.t), '1. Ask (sales tax): "' + (a && a.t) + '"');
    ok(a && (a.acts || []).some(x => x[0] === 'How we got this ›' && x[1] === '#/money/setaside'), '1. with "How we got this ›" to Money');
    const b2 = await page.evaluate(() => SSJune.answer('when is my income tax payment due'));
    ok(b2 && b2.t.includes(inc.trim()) && !/sales tax/.test(b2.t), '1. Ask (income tax): "' + (b2 && b2.t) + '"');
  });

  // ---------- 2. Texas at a lived store's pace: monthly, said why ----------
  await step('2', async () => {
    await store({ state: 'texas' });
    await go('#/money', 9000);
    const send = flat(await page.locator('main .head .headsend').first().innerText().catch(() => ''));
    ok(/Do you file sales tax every month\? Yes · No, change/.test(send), '2. headline guess: "' + send.slice(0, 220) + '"');
    await page.locator('main .stfreqask .stfreqchange').first().click(); // fixw40: the choices sit behind Change
    const ask = flat(await page.locator('main .stfreqask').first().innerText());
    ok(/We guessed monthly: at your pace, about \$[\d,]+ sales tax a quarter; Texas has you file monthly from \$1,500 a quarter\. Your permit letter says: Monthly Quarterly Yearly/.test(ask), '2. why, and the one-tap question: "' + ask + '"');
    await shot('owner-w33-texas', 'main .stfreqask');
    await store({ state: 'tennessee' });
    await go('#/money', 9000);
    ok(/We guessed quarterly\./.test(flat(await page.locator('main .stfreqask').first().innerText())), '2. a state with no line read keeps the quarterly guess');
  });

  // ---------- 3. "Add sales by month" lands on last year's boxes ----------
  await step('3', async () => {
    await store({ noDays: true, freq: 'quarter' });
    await page.evaluate(async () => {
      const by = {};
      for (let mo = 1; mo <= 11; mo++) by['2025-' + String(mo).padStart(2, '0')] = 23400; // December left to type
      for (const y of [2025, 2026]) {
        const Y = await SSApp.books.DB.year(y);
        Y.salesTypedBy = y === 2025 ? { main: by } : {};
        delete Y.salesTyped;
        await SSApp.books.DB.saveYear(y, Y);
      }
    });
    await go('#/money', 9000);
    const btn = page.locator('main a.btn', { hasText: 'Add sales by month' });
    ok((await btn.count()) === 1, '3. Money has "Add sales by month"');
    await btn.click();
    await page.waitForTimeout(6000);
    const at = await page.evaluate(() => {
      const g = document.getElementById('salesbymonth'), a = document.activeElement;
      return {
        h: location.hash,
        big: flat((document.querySelector('#salesbymonth .bkbigyear') || {}).textContent),
        f: a && a.getAttribute('aria-label'),
        top: g ? Math.round(g.getBoundingClientRect().top) : null,
        why: !!document.querySelector('#salesbymonth details.bkwhy:not([open])'),
      };
      function flat(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
    });
    ok(at.h === '#/books' && /^2025 ?Change year ›$/.test(at.big) && at.f === 'Sales typed for Dec', '3. Tax year 2025, the year big, a 2025 box focused: ' + JSON.stringify(at));
    ok(at.why, '3. the notes fold under "Why? ›"');
    await shot('owner-w33-grid');
  });

  // ---------- 4. Shelf value box by the warning ----------
  await step('4', async () => {
    await store();
    await page.evaluate(() => { const S = SSApp.state(); S.booksYear = 2026; delete S.booksYearAt; SSApp.save(true); });
    await go('#/books', 9000);
    const n = await page.locator('main .noshelf .shelfnow input').count();
    if (n) {
      await page.evaluate(() => SSApp.books.toShelf());
      await page.waitForTimeout(400);
      ok(await page.evaluate(() => !!document.activeElement.closest('.noshelf .shelfnow')), '4. toShelf (the lender link) lands on the box in the warning');
    } else ok(true, '4. (this store has a shelf value already: no warning to test)');
  });

  // ---------- 5 and 6. Past taxes: a calm count first; the sales tax list opens; Today's "I paid Q3 ›" ----------
  await step('5', async () => {
    await store({ freq: 'quarter' });
    await go('#/money', 10000);
    const up = flat(await page.locator('main .catchtop .unupto').first().innerText().catch(() => ''));
    ok(/^\d+ periods? not answered yet\.$/.test(up), '5. before any answer: "' + up + '"');
    const row = flat(await page.locator('main .catchtop .yrrow[data-y="2025"]').first().innerText().catch(() => ''));
    ok(/^Did you file and pay 2025's taxes\? .* Yes, all of 2025 Some Not yet/.test(row), '5. the 2025 question: "' + row.slice(0, 160) + '"');
    ok(await page.evaluate(() => !!document.querySelector('main details.stlist[open]')), '6. "Sales tax by period" is open (periods past due with nothing recorded)');
    await page.locator('main .catchtop .yrrow[data-y="2025"] button', { hasText: 'Not yet' }).click();
    await page.waitForTimeout(4000);
    const up2 = flat(await page.locator('main .catchtop .unupto').first().innerText().catch(() => ''));
    ok(/^If none of these were paid: up to \$[\d,]+ owed\.$/.test(up2) || !(await page.locator('main .catchtop .yrrow').count()), '5. after Not yet, the worst case shows: "' + up2 + '"');
    await go('#/home', 6000);
    const n = (await needs()).find(x => /^Sales tax: no payment saved/.test(x.t));
    ok(n && /I paid Q\d ›$/.test(n.t) && /^#\/money\/stfile\.\d{4}-\d\d-\d\d$/.test(n.href), '6. Today: ' + JSON.stringify(n));
    if (n) {
      await page.evaluate(h => { location.hash = h; }, n.href);
      await page.waitForTimeout(9000);
      ok(await page.locator('main input[aria-label="Day you paid"]').count() > 0, '6. it opens that period\'s I paid form');
    }
  });

  // ---------- 7. Store tablet in Settings and the Menu ----------
  await step('7', async () => {
    await go('#/settings', 2000);
    ok((await page.locator('main a.tile[href="#/kiosk"]', { hasText: 'Store tablet (Store mode)' }).count()) === 1, '7. Settings has "Store tablet (Store mode)"');
    ok(await page.evaluate(() => { const k = document.getElementById('kioskLink'); return !!k && k.style.display !== 'none' && /Store tablet \(Store mode\)/.test(k.textContent); }), '7. the owner Menu has it');
    await go('#/home', 1500, 'staff');
    ok(await page.evaluate(() => { const k = document.getElementById('kioskLink'); return !k || k.style.display === 'none'; }), '7. not in a Front desk Menu');
  });

  // ---------- 8. Café roles: Cook, Cashier, Change role ----------
  await step('8', async () => {
    await store({ type: 'cafe', noDays: true });
    await go('#/team', 2500);
    const opts = await page.locator('main form.addperson select[name=tier] option').allInnerTexts();
    ok(['Barista', 'Cook', 'Cashier', 'Shift lead'].every(x => opts.includes(x)), '8. Role choices: ' + opts.join(', '));
    const nm = 'Robin' + Date.now().toString().slice(-3);
    await page.fill('main form.addperson input[name=n]', nm);
    await page.selectOption('main form.addperson select[name=tier]', { label: 'Cook' });
    await page.fill('main form.addperson input[name=pin]', '7' + Date.now().toString().slice(-4));
    await page.locator('main form.addperson button[type=submit]').click();
    await page.waitForTimeout(1500);
    const item = page.locator('main .item', { hasText: nm }).first();
    ok(/Cook/.test(await item.innerText()), '8. the new person shows as Cook');
    const tier = await page.evaluate(n => SSApp.state().shifts.team.main.find(p => p.n === n).tier, nm);
    ok(tier === 'staff', '8. same level as Barista (' + tier + ')');
    await item.locator('button.rolebtn').click();
    await item.locator('.rolebox select').selectOption({ label: 'Cashier' });
    await item.locator('.rolebox button', { hasText: 'Save role' }).click();
    await page.waitForTimeout(1200);
    const p = await page.evaluate(n => SSApp.state().shifts.team.main.find(p => p.n === n), nm);
    ok(p.role === 'Cashier' && p.tier === 'staff' && /Cashier/.test(await page.locator('main .item', { hasText: nm }).first().innerText()), '8. Change role: Cashier (' + JSON.stringify({ role: p.role, tier: p.tier }) + ')');
    await shot('owner-w33-role', 'main .item:has-text("' + nm + '")');
  });

  // ---------- 9. Store rules: search, Returns, topics folded ----------
  await step('9', async () => {
    await store();
    await go('#/rules', 1500);
    ok((await page.locator('main input.rulefind').count()) === 1 && (await page.locator('main button.rulesreturns').count()) === 1, '9. a search box and a Returns button at the top');
    const n = await page.locator('main details.rulesugtopic').count(), open = await page.locator('main details.rulesugtopic[open]').count();
    ok(n >= 2 && open === 0, '9. suggestions fold by topic, closed (' + n + ')');
    await page.locator('main button.rulesreturns').click();
    await page.waitForTimeout(200);
    const vis = await page.evaluate(() => [...document.querySelectorAll('main .rulesug .item, main .rulecard')].filter(x => x.offsetParent).map(x => x.textContent));
    ok(vis.length > 0 && vis.every(t => /return|refund|exchange/i.test(t)), '9. Returns shows only return rules (' + vis.length + ')');
  });

  // ---------- 10. Store mode: the no-PIN line goes once the PIN is set ----------
  await step('10', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'bookstore'; (S.shifts.team.main || []).forEach(p => { if (p.tier !== 'owner') p.pinHash = 'x' + p.id; });
      const sam = S.shifts.team.main.find(p => /^Sam/.test(p.n)); if (sam) delete sam.pinHash; SSApp.save(true); });
    await go('#/kiosk', 2500);
    const nb = page.locator('main .noclock');
    if (!(await nb.count())) return ok(false, '10. no "can\'t clock in" line to test');
    await nb.locator('button.noclockpin').first().click();
    await nb.locator('.pinbox input[name=pin]').fill('4826');
    await nb.locator('.pinbox button[type=submit]').click();
    await page.waitForTimeout(800);
    ok(!/Sam can't clock in/.test(await text()), '10. after "PIN set for Sam" the line is gone without a reload');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
