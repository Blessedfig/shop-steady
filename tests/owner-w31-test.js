// Run: node tests/owner-w31-test.js [screenshot folder]
// fixw31 owner (anchor 19): owner setup and words. Demo store, Monday Dec 28, 2026.
//   1. (a01) Ohio, schedule not picked: the Q4 due day says why it is Jan 25 ("since Jan 23 is a Saturday").
//   2. (a04) Texas: the filing choices are Monthly, Quarterly, Yearly (no "Twice a year"); Wisconsin keeps all four.
//   3. (a02) Money with no sales this month: "Type them in" opens Tax year on 2026 with the Dec box focused; the
//      year line compares last December ("Last December: $42,000"), not the whole year.
//   4. (a01) Quick start: after Add, the step's top is on screen.
//   5. (a01) "Not open yet": Tax year says so (no made-up opening day); a first sale starts the count.
//   6. (a04) Café: the expense form starts on Food and ingredients; Tax year says "food you cook and sell".
//   7. (a01, a03, a05) Words: no "shelf value" on Money, no "Stube" in Quick start.
//   8. (a05) "N expenses have no store" says "(not in Spent until moved)".
//   9. (a05) Drawer "Mark reviewed" box starts empty and saves without words.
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
  // a lived store (every day since Jan 2025), schedule picked or not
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
        if (o.type) S.setup.main.type = o.type;
        const days = o.noDays ? {} : JSON.parse(JSON.stringify(m.days));
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days, demoSeeded: true });
        S.exp = (S.exp || []).filter(e => e.site !== 'main').concat(o.noDays ? [] : m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)));
        S.duties = { main: { a: o.freq ? { salesTax: o.freq } : {}, stPaid: [] } };
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        delete S.tax.notOpen;
        if (SSApp.setStoreTax) SSApp.setStoreTax(o.state === 'ohio' ? 5.75 : o.state === 'texas' ? 6.25 : 5.5, 'main');
        SSApp.save(true);
      },
      [seed, o],
    );

  // ---------- 1. Ohio: the weekend reason with a guessed schedule ----------
  await step('1', async () => {
    await store({ state: 'ohio' });
    await go('#/money', 9000);
    const t = await text();
    const m = t.match(/sales tax by Jan 25 \(guess\)[^·.]*/);
    ok(!!m && /since Jan 23 is a Saturday/.test(m[0]), '1. Ohio due day says why: "' + (m ? m[0] : t.slice(0, 160)) + '"');
    await shot('owner-w31-ohio', 'main .head');
  });

  // ---------- 2. Texas: only the schedules Texas uses ----------
  await step('2', async () => {
    await store({ state: 'texas' });
    await go('#/money', 9000);
    const btns = await page.locator('main .stfreqask .stfreqpick button').allTextContents();
    ok(btns.length === 3 && !btns.includes('Twice a year') && btns.includes('Yearly'), '2. Texas choices on Money: ' + btns.join(', '));
    await go('#/duties/answers', 3000);
    const seg = flat(await page.locator('main .dtq', { hasText: 'How often do you file sales tax?' }).first().innerText());
    ok(!/Twice a year/.test(seg) && /Every month/.test(seg) && /Not sure/.test(seg), '2. Owner duties choices: "' + seg.slice(0, 160) + '"');
    await store({ state: 'wisconsin' });
    await go('#/money', 9000);
    const wi = await page.locator('main .stfreqask .stfreqpick button').allTextContents();
    ok(wi.includes('Twice a year') && wi.length === 4, '2. Wisconsin keeps all four: ' + wi.join(', '));
  });

  // ---------- 3. Money: "Type them in" and last December ----------
  await step('3', async () => {
    await store({ noDays: true, freq: 'quarter' });
    await page.evaluate(async () => {
      const S = SSApp.state();
      delete S.booksYear;
      delete S.booksYearAt;
      const by = {};
      for (let mo = 1; mo <= 12; mo++) by['2025-' + String(mo).padStart(2, '0')] = mo === 12 ? 42000 : 23400;
      for (const y of [2025, 2026]) {
        const Y = await SSApp.books.DB.year(y);
        Y.salesTypedBy = y === 2025 ? { main: by } : {};
        delete Y.salesTyped;
        await SSApp.books.DB.saveYear(y, Y);
      }
      S.booksYear = 2025;
      S.booksYearAt = { y: 2025, at: 'before' };
      SSApp.save(true);
    });
    await go('#/money', 9000);
    const yl = flat(await page.locator('main .yearline').first().innerText().catch(() => ''));
    ok(/^Last December: \$42,000 sales/.test(yl) && !/299|Last year/.test(yl), '3. year line: "' + yl + '"');
    const link = page.locator('main a.typein');
    ok((await link.count()) === 1, '3. "Type them in" is a link');
    await shot('owner-w31-typein', 'main .nosales');
    await link.click();
    await page.waitForTimeout(5000);
    const at = await page.evaluate(() => ({
      h: location.hash,
      y: (document.querySelector('#salesbymonth h2') || {}).textContent,
      f: document.activeElement && document.activeElement.getAttribute('aria-label'),
    }));
    // w32 (a01, a04): this month's "Type them in" opens Today's sales (one day); past months keep Tax year
    ok(at.h === '#/sales', '3. opens Today\'s sales: ' + JSON.stringify(at));
  });

  // ---------- 4. Quick start: after Add, the step's top shows ----------
  await step('4', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup.main.quick = { step: 2 };
      SSApp.save(true);
    });
    await go('#/start', 2500);
    const nm = 'Pat' + Date.now().toString().slice(-4);
    await page.fill('main input[aria-label="Their name"]', nm);
    await page.fill('main input[aria-label="Their PIN, 4 to 6 digits"]', '4' + Date.now().toString().slice(-4));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.locator('main button', { hasText: /^Add$/ }).click();
    await page.waitForTimeout(2500);
    const top = await page.evaluate(() => {
      const c = document.querySelector('main .card.qs');
      return c ? Math.round(c.getBoundingClientRect().top) : -9999;
    });
    const t = await text();
    ok(/Added .+ ✓/.test(t) && top >= 0 && top < 400, '4. after Add the step is on screen (top ' + top + ')');
    ok(!/Stube/.test(t), '7. no "Stube" in Quick start');
    await page.evaluate(() => {
      SSApp.state().setup.main.quick = { step: 3 };
      SSApp.save(true);
    });
    await go('#/start', 2500);
    const t3 = await text();
    ok(/never handles card numbers/.test(t3) && !/Stube/.test(t3), '7. register step says "The app", not "Stube"');
    await page.evaluate(() => {
      SSApp.state().setup.main.quick = { done: true };
      SSApp.save(true);
    });
  });

  // ---------- 5. Not open yet ----------
  await step('5', async () => {
    await store({ noDays: true, ys: 2026, freq: 'quarter' });
    await page.evaluate(async () => {
      const S = SSApp.state();
      for (const y of [2024, 2025, 2026]) {
        const Y = await SSApp.books.DB.year(y);
        Y.salesTypedBy = {};
        delete Y.salesTyped;
        await SSApp.books.DB.saveYear(y, Y);
      }
      S.tax.notOpen = '2026-12-20';
      S.booksYear = 2026;
      S.booksYearAt = { y: 2026, at: 'before' };
      SSApp.save(true);
    });
    await go('#/books', 7000);
    const t = await text();
    ok(/Not open yet\. The count for the year starts on your first sale\./.test(t), '5. Tax year says "Not open yet"');
    ok(!/opened Dec 20, 2026/.test(t) && /\(not open yet\)/.test(t), '5. no made-up opening day ("0 (not open yet)")');
    const o = await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow.main.days['2026-12-22'] = { total: 527.5, tax: 27.5, at: '2026-12-22T21:00:00.000Z' };
      SSApp.save(true);
      return { o: SSApp.books.openedFor(2026), n: SSApp.books.notOpenYet() };
    });
    ok(o.o === '2026-12-22' && o.n === false, '5. the first sale opens the year: ' + JSON.stringify(o));
  });

  // ---------- 6. Café words and default ----------
  await step('6', async () => {
    await store({ type: 'cafe', freq: 'quarter' });
    await go('#/expenses', 2500);
    // fixw36 (a07): nothing is picked for you; Food and ingredients is first in the list
    const first = await page.evaluate(() => { const s = document.querySelector('main select[name="cat"]'); return s.value + '|' + s.options[1].value; });
    ok(first === '|Food and ingredients', '6. expense form lists Food and ingredients first, nothing picked ("' + first + '")');
    await go('#/books', 7000);
    await page.evaluate(() => document.querySelectorAll('main details.bkwhy').forEach(d => (d.open = true))); // fixw33: under "Why? ›"
    ok(/food you cook and sell/.test(await text()), '6. Tax year: "food you cook and sell"');
    await store({ type: 'bookstore', freq: 'quarter' });
  });

  // ---------- 7. Money words ----------
  await step('7', async () => {
    await store({ freq: 'quarter' });
    await go('#/money', 9000);
    const t = await text();
    ok(!/shelf value/i.test(t), '7. no "shelf value" on Money');
  });

  // ---------- 8. Expenses with no store ----------
  await step('8', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'w31x', date: '2026-12-21', cat: 'Supplies', amt: 186, site: 'nowhere' });
      SSApp.save(true);
    });
    await go('#/money', 8000); // Money's month spending card (inventory.js spendFill)
    const l = flat(await page.locator('main .stray-exp').first().innerText({ timeout: 3000 }).catch(() => ''));
    ok(/(have|has) no store \(not in Spent until moved\): See them and choose/.test(l), '8. "' + l + '"');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = S.exp.filter(x => x.id !== 'w31x');
      SSApp.save(true);
    });
  });

  // ---------- 9. Drawer review box starts empty ----------
  await step('9', async () => {
    await page.evaluate(() => {
      const s = SSApp.state(),
        site = s.site,
        now = new Date('2026-12-26T18:00:00').toISOString();
      s.till = s.till || {};
      s.till.sites = s.till.sites || {};
      const st = (s.till.sites[site] = s.till.sites[site] || {});
      st.sessions = (st.sessions || []).filter(x => !/^w31/.test(x.id));
      st.sessions.push({ id: 'w31t', site, who: 'Sam (sample)', inAt: now, inTotal: 150, closeAt: now, closedBy: 'Sam (sample)',
        outTotal: 140, expected: 160, diff: -20, sales: 10, events: [], outNote: 'Counted twice, same' });
      SSApp.save(true);
    });
    await go('#/till', 3000, 'manager');
    const box = page.locator('main form:has(input[aria-label="What happened"])').first();
    const v = await box.locator('input').inputValue();
    ok(v === '', '9. review box starts empty ("' + v + '")');
    // fixw40 (r02): one review button; with the counter's note already there and the box empty it says "Reviewed"
    await box.locator('button[type=submit]').click();
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => {
      const s = SSApp.state();
      return (s.till.sites[s.site].sessions.find(x => x.id === 'w31t') || {}).note || '';
    });
    ok(/^Reviewed by .+, Dec 28/.test(n) && !/Counted twice/.test(n), '9. saved with no words: "' + n + '"');
  });

  // ---------- 4b. Store mode: one keypad on the sign-out PIN ----------
  // The sign-out button shows only with a live sign-in (not the demo), so this step lends the page one for a moment.
  await step('4b', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.tier = 'owner';
      S.kioskWho = null;
      localStorage.setItem('shop-steady-kiosk', S.site);
      document.body.classList.add('kiosk');
      SSApp.save(true);
      window.__w31 = { sb: SSApp.sb, demo: SSApp.demo };
      SSApp.sb = SSApp.sb || { rpc: () => Promise.resolve({}) };
      SSApp.demo = false;
    });
    await go('#/kiosk', 2500);
    const btn = page.locator('main button.signoutkiosk');
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(500);
      const pads = await page.evaluate(
        () => [...document.querySelectorAll('main .leavepin, main div.card.kioskcard')].filter(x => !x.hidden && x.offsetParent).length,
      );
      ok(pads === 1, '4. store mode sign-out: one keypad on screen (' + pads + ')');
      await page.locator('main .leavepin button', { hasText: 'Cancel' }).click();
      ok(await page.locator('main div.card.kioskcard').first().isVisible(), '4. Cancel brings the tap-in keypad back');
    } else ok(false, '4. no sign-out button to try');
    await page.evaluate(() => {
      SSApp.sb = window.__w31.sb;
      SSApp.demo = window.__w31.demo;
      localStorage.removeItem('shop-steady-kiosk');
      document.body.classList.remove('kiosk');
    });
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
