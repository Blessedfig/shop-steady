// Run: node tests/history-p17-test.js [screenshot folder]
// Pass 17 (bots p38, a manager chasing books that go missing, and p40, an owner planning holiday staffing).
// app/count.js (saved counts, compare, scans CSV, what you need without Shopify), june.js (shrink answers, a manager's
// own reminders, holiday questions), security.js (theft calculator from the store's own sales), lib/ripple.js (seasonal
// hire and hours), plancal.js (Last holiday season, holiday weeks, flags, Jump to, unsaved planned changes).
// Demo app, clock pinned to Fri Jan 1 2027, 11 AM (CI is UTC). Made-up names and numbers.
//   A. Stock count: a new count saves the last one; compare a section with it; download the scans without Shopify
//   B. No Shopify files: what you need to answer "is stock missing?", and Ask the owner for these
//   C. Ask: a thin shelf / books going missing -> Shrink lesson, Stock count, Drawer counts (managers); theft stays safety
//   D. Theft calculator starts from the store's own sales and says so; with none, the starting guess, said so
//   E. A manager's own reminder: asked first, on their Today that day only, Done on My reminders
//   F. Seasonal hire: per working week and for the season, the seasonal checklist; hours proof names the register
//   G. Last holiday season: weeks with the year before, weekdays, 10 busiest days, people on the clock by hour
//   H. Master calendar: holiday week uses last year's same week, retail flags, Jump to, unsaved changes asked
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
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
  await page.clock.install({ time: new Date('2027-01-01T11:00:00') });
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
  const fits = async n => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), n + ' fits a 390px phone');
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && window.SSCount && window.SSPlanCal, null, { timeout: 30000 });
  const ask = q =>
    page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href || '']) })), q);
  // typed sales: the last 12 months at $1,000 a day; the 2026 season busier, Black Friday the busiest; 2025 the same weeks lower
  await page.evaluate(() => {
    const A = SSApp, S = A.state();
    (S.setup[S.site] = S.setup[S.site] || {}).pos = 'none'; // no Shopify
    const days = {};
    for (let d = '2025-11-01'; d <= '2026-12-31'; d = A.addDays(d, 1)) {
      const m = d.slice(5);
      let n = 1000;
      if (d >= '2026-11-15') n = m >= '12-14' ? 2600 : 1800;
      else if (d >= '2025-11-15' && d <= '2025-12-31') n = 1500;
      if (d === '2026-11-27') n = 5200; // Black Friday
      if (d === '2026-12-19') n = 4100;
      days[d] = { total: n, tax: 0 };
    }
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days });
    S.scans = { round: '', devices: {} };
    S.count = { raw: {}, zeroMissing: false, src: {}, merged: [] };
    A.download.grab = (name, text) => (window.__dl = { name, text });
    A.save(true);
  });

  await step('A', async () => {
    await go('#/count', 'manager');
    await page.waitForTimeout(800);
    const scan = (area, codes) =>
      page.evaluate(
        ([a, L]) => {
          SSApp.state().count.area = a;
          L.forEach(c => SSCount.scan(c));
        },
        [area, codes],
      );
    await scan('Manga', ['9780000000011', '9780000000011', '9780000000011', '9780000000028', '9780000000028']);
    await scan('Fiction', ['9780000000035']);
    await go('#/count', 'manager');
    let t = await txt();
    ok(/Saved counts/.test(t) && /Download my scans \(CSV\)/.test(t), 'A. Saved counts card and the scans download are there');
    const dlOn = await page.locator('button', { hasText: 'Download my scans (CSV)' }).isEnabled();
    ok(dlOn, 'A. download works with no Shopify files loaded');
    await page.locator('button', { hasText: 'Download my scans (CSV)' }).click();
    const csv = await page.evaluate(() => window.__dl);
    ok(csv && /Section,Barcode or code,Title,Copies/.test(csv.text) && /Manga,9780000000011,,3/.test(csv.text) && /Fiction,9780000000035,,1/.test(csv.text), 'A. the CSV has section, code and copies');
    ok(await page.locator('button', { hasText: 'Start a new count (saves this one)' }).count(), 'A. the new-count button says it saves');
    await page.locator('button', { hasText: 'Start a new count (saves this one)' }).click();
    await page.waitForTimeout(500);
    const h1 = await page.evaluate(() => SSApp.state().scans.hist);
    ok(h1 && h1.length === 1 && h1[0].secs.length === 2 && h1[0].n === 6 && h1[0].by, 'A. the count was saved before clearing (' + JSON.stringify(h1 && h1.map(x => [x.n, x.secs.map(s => s.n)])) + ')');
    ok((await page.evaluate(() => Object.keys(SSApp.state().count.raw).length)) === 0, 'A. and the scans were cleared');
    // two weeks later: the manga shelf again, one copy short
    await page.clock.setFixedTime(new Date('2027-01-15T11:00:00'));
    await scan('manga', ['9780000000011', '9780000000028', '9780000000028', '9780000000042']);
    await go('#/count', 'manager');
    t = await txt();
    ok(/Compare with last count/.test(t) && /manga: 5 on Jan 1, 2027, 4 now · 2 fewer, 1 more/i.test(t), 'A. Manga compared with Jan 1 (' + (t.match(/Compare with last count.{0,90}/) || [''])[0] + ')');
    await page.locator('details.cntcmp summary').first().click();
    const rows = flat(await page.locator('details.cntcmp table').first().innerText());
    ok(/9780000000011 (Name it )?3 1 ↓ -2/.test(rows) && /9780000000042 (Name it )?0 1 ↑ \+1/.test(rows), 'A. per title: down 2, up 1 (' + rows.slice(0, 120) + ')');
    await shot('a-compare');
    await fits('A.');
    await page.locator('button', { hasText: 'Save this count now' }).click();
    await page.locator('button', { hasText: 'Save this count now' }).click();
    ok((await page.evaluate(() => SSApp.state().scans.hist.length)) === 2, 'A. Save this count now keeps the same scans once');
    await page.clock.setFixedTime(new Date('2027-01-01T11:00:00'));
  });

  await step('B', async () => {
    await go('#/count', 'manager');
    const t = await txt();
    ok(/What you need to answer "is stock missing\?"/.test(t) && /sales-by-item report/.test(t), 'B. the card says what answers it');
    await page.locator('.stockneed button', { hasText: 'Ask the owner for these' }).click();
    await page.waitForTimeout(700);
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem(SSApp.needOwnerKey()) || 'null'));
    ok(/inventory export/.test((d && d.q) || '') && /#\/needowner/.test(await page.evaluate(() => location.hash)), 'B. Ask the owner for these writes the note');
    await go('#/inventory', 'owner');
  });

  await step('C', async () => {
    await go('#/home', 'manager');
    let r = await ask('Manga shelf looks thin, are books going missing?');
    const hrefs = r.acts.map(a => a[1]);
    ok(/Missing or miscounted/.test(r.t) && hrefs.includes('#/lesson/shrink') && hrefs.includes('#/count/compare') && hrefs.includes('#/drawerlog'), 'C. manager: Shrink lesson, Stock count, Drawer counts (' + hrefs + ')');
    r = await ask('what is our shrink this year');
    ok(/Missing or miscounted/.test(r.t), 'C. "shrink" too');
    await go('#/home', 'staff');
    r = await ask('books are disappearing from the manga section');
    ok(/thin is worth checking/.test(r.t) && !r.acts.some(a => a[1] === '#/drawerlog'), 'C. staff: calm steps, no Drawer counts');
    r = await ask('I think someone is stealing a book right now');
    ok(!/Missing or miscounted|thin is worth/.test(r.t), 'C. theft happening now keeps the safety answer');
    r = await ask('missing clock out yesterday');
    ok(!/Missing or miscounted|thin is worth/.test(r.t), 'C. "missing clock out" is not about stock');
  });

  await step('D', async () => {
    await go('#/security', 'manager');
    await page.waitForTimeout(900);
    const box = page.getByLabel('Sales a year');
    const val = +(await box.inputValue());
    let t = await txt();
    ok(val > 390000 && val < 480000 && /Your last 12 months, from the sales typed here/.test(t), 'D. manager: the store\'s own year (' + val + ')');
    // no sales typed: the starting guess, said so
    const kept = await page.evaluate(() => { const c = SSApp.state().cashflow[SSApp.state().site], d = c.days; c.days = {}; window.__days = d; window.__g = SSApp.compare.gather; SSApp.compare.gather = async () => null; const m = (SSApp.state().security || {})[SSApp.state().site]; if (m) delete m.sales; return Object.keys(d).length; });
    await go('#/security', 'owner');
    await page.waitForTimeout(900);
    t = await txt();
    ok(kept > 0 && +(await page.getByLabel('Sales a year').inputValue()) === 150000 && /starting guess/.test(t), 'D. no sales typed: the starting guess, said so');
    await page.evaluate(() => { SSApp.state().cashflow[SSApp.state().site].days = window.__days; SSApp.compare.gather = window.__g; SSApp.save(true); });
  });

  await step('E', async () => {
    await go('#/home', 'manager');
    const r = await ask('remind me in two weeks to recount the manga shelf');
    ok(/Remind you on Jan 15/.test(r.t) && /can't see it/.test(r.t), 'E. asks first (' + r.t.split('\n')[0] + ')');
    ok(!(await page.evaluate(() => (((SSApp.state().checkup || {}).remind || {})[SSApp.state().site] || []).length)), 'E. nothing set before the tap');
    await page.evaluate(() => SSJune.answer('remind me in two weeks to recount the manga shelf').then(r => r.acts[0][1]()));
    const L = await page.evaluate(() => SSApp.state().checkup.remind[SSApp.state().site]);
    ok(L.length === 1 && L[0].due === '2027-01-15' && /Recount the manga shelf/.test(L[0].t) && L[0].by, 'E. kept in the manager-only area');
    const need = () => page.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).filter(x => /Your reminder/.test(x.t)).map(x => x.t + '|' + x.href));
    ok(!(await need()).length, 'E. not on Today before the day');
    await page.clock.setFixedTime(new Date('2027-01-15T09:00:00'));
    const n = await need();
    ok(n.length === 1 && /Recount the manga shelf\|#\/myremind/.test(n[0]), 'E. on the manager\'s Today that day (' + n + ')');
    await page.evaluate(() => { SSApp.state().tier = 'owner'; });
    ok(!(await need()).length, 'E. the owner\'s Today doesn\'t show it');
    await go('#/myremind', 'manager');
    const t = await txt();
    ok(/My reminders/.test(t) && /Recount the manga shelf/.test(t), 'E. listed on My reminders');
    await shot('e-remind');
    await fits('E.');
    await page.locator('main button', { hasText: /^Done$/ }).first().click();
    await page.waitForTimeout(300);
    ok(!(await need()).length, 'E. Done takes it off Today');
    await page.clock.setFixedTime(new Date('2027-01-01T11:00:00'));
  });

  await step('F', async () => {
    const out = await page.evaluate(async () => {
      const el = document.createElement('div');
      document.querySelector('main').append(el);
      Ripple.panel(el, 'hire', { values: { rate: 15, hours: 24, weeks: 7, train: 0 } });
      await new Promise(r => setTimeout(r, 300));
      [...el.querySelectorAll('.rp-seg button')].find(b => b.textContent === 'Week').click();
      const wk = el.textContent;
      const pre = [...el.querySelectorAll('button')].map(b => b.textContent);
      const el2 = document.createElement('div');
      document.querySelector('main').append(el2);
      SSApp.usesShopify();
      const rs = SSApp.state().register, kd = rs.sites[SSApp.state().site].set.kind;
      rs.sites[SSApp.state().site].set.kind = 'square'; // not a Shopify store
      Ripple.panel(el2, 'hours', { values: { extra: 10, weeks: 7 } });
      await new Promise(r => setTimeout(r, 300));
      const hrs = el2.textContent;
      rs.sites[SSApp.state().site].set.kind = kd;
      el.remove();
      el2.remove();
      return { wk, pre, hrs };
    });
    const w = flat(out.wk);
    ok(/a working week for 7 weeks/.test(w) && /for the season/.test(w) && /costs about \$[\d,.]+ a working week \(7 weeks\)/.test(w), 'F. seasonal hire per working week and for the season');
    const m = w.match(/costs about \$([\d,.]+) a working week/);
    ok(m && +m[1].replace(/,/g, '') > 380, 'F. a working week is the real holiday cost, not the year spread (' + (m && m[1]) + ')');
    ok(out.pre.some(x => /Seasonal \/ temporary/.test(x)), 'F. a Seasonal / temporary choice');
    ok(/Seasonal hire checklist/.test(w) && /unemployment/.test(w) && /Workers' comp/.test(w), 'F. the seasonal checklist');
    ok(/Your register's sales-by-hour report/.test(flat(out.hrs)) && !/Shopify sales by hour/.test(flat(out.hrs)), 'F. hours proof names the register, not Shopify');
  });

  await step('G', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(), L = ((S.shifts.punches = S.shifts.punches || {})[S.site] = S.shifts.punches[S.site] || []);
      L.push({ id: 'p17a', who: 'Sam', in: '2026-12-19T10:00:00', out: '2026-12-19T16:00:00' }, { id: 'p17b', who: 'Kayla', in: '2026-12-19T12:00:00', out: '2026-12-19T18:00:00' });
      SSApp.save(true);
    });
    await go('#/home', 'owner');
    const r = await ask('what were my busiest days last November and December');
    ok(r.acts.some(a => a[1] === '#/season'), 'G. Ask sends holiday questions to Last holiday season');
    await go('#/season', 'owner');
    await page.waitForTimeout(900);
    const t = await txt();
    ok(/By week, 2026/.test(t) && /from the days typed on Today’s sales/.test(t) && /Same week 2025/i.test(t) && /\+\d+%/.test(t), 'G. weeks beside the year before (' + (t.match(/By week.{0,200}/) || [''])[0] + ')');
    ok(/By weekday/.test(t), 'G. weekdays');
    const best = flat(await page.locator('.pcbest').innerText());
    ok(/^Fri Nov 27 \$5,200\.00 · Black Friday · same weekday 2025: \$1,500\.00/.test(best), 'G. busiest day first, flagged (' + best.slice(0, 90) + ')');
    ok(/People on the clock, by hour/.test(t) && /1 PM [\d.]+ [2-9]/.test(t), 'G. two people or more on at 1 PM from the time clock (' + (t.match(/People on the clock.{0,200}/) || [''])[0] + ')');
    await shot('g-season');
    await fits('G.');
    await go('#/season', 'staff');
    ok(!/By week/.test(await txt()), 'G. not for staff');
  });

  await step('H', async () => {
    await go('#/calendar', 'owner');
    await page.waitForTimeout(600);
    await page.getByLabel('Jump to a date').fill('2027-11-26');
    await page.waitForTimeout(1200);
    let t = await txt();
    ok(/Week of Nov 21/.test(t), 'H. Jump to opens that week');
    ok(/Black Friday/.test(t) && /Thanksgiving/.test(t), 'H. retail days flagged');
    ok(/The same week last year brought in about \$[\d,]+/.test(t), 'H. a holiday week reads last year\'s same week');
    await shot('h-calendar');
    await fits('H.');
    const asked = await page.evaluate(() => {
      SSPlanCal.trial().items['x-test'] = '2027-11-27';
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      const had = e.defaultPrevented;
      SSPlanCal.clearTrial();
      const e2 = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e2);
      return [had, e2.defaultPrevented];
    });
    ok(asked[0] && !asked[1], 'H. unsaved planned changes: the browser asks before leaving (only then)');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
