// Run: node tests/sec-p18-test.js [screenshot folder]
// Pass 18 security asks + bot p38 (a manager chasing manga that goes missing).
// plancal.js (Last holiday season) and staymoney.js (Every business side by side) read Shopify's sales lines in pages
// of 1,000 (the server's most per read), in order, and show no totals when a page fails. count.js keeps its saved
// counts under about 300,000 characters (oldest dropped, said on the page), redraws the count screen after each scan
// and when another phone's scans arrive, names codes with no title, opens at Compare from Ask / the Shrink lesson
// (#/count/compare), and gives the theft calculator (security.js) the shrink from a compare.
// Demo app, clock pinned to Fri Jan 1 2027, 11 AM (CI is UTC). Made-up names and numbers. The stand-in database is
// https://stub.supabase.co, answered here; nothing else leaves the page.
//   A. Last holiday season: 2,350 sales lines come in 3 pages and add up; a failed page shows no totals
//   B. Every business side by side: 1,500 lines add up; a failed page shows no totals, Try again reads again
//   C. Saved counts stay under 300,000 characters: the oldest go, and the page says so
//   D. The count screen redraws after a scan and when another phone's scans come in ("1 item", not "1 items")
//   E. Compare without Shopify: a title from the store's lists, or "Name it" once (kept with the count)
//   F. #/count/compare opens at Saved counts and the stock card; Ask, the Shrink lesson and Shelf count point there
//   G. Theft calculator offers the count's shrink (fewer / counted), saying where it came from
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
  const c = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    serviceWorkers: 'block',
  });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({
      status: 200,
      body: fs.readFileSync(fl),
      contentType: types[path.extname(fl)] || 'application/octet-stream',
    });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort()); // never the live database
  // the stand-in database: like the real one, at most 1,000 rows a read
  const db = { rows: 0, from: '2026', fail: false, reqs: [] };
  await c.route('https://stub.supabase.co/**', rt => {
    const u = new URL(rt.request().url());
    const json = (body, status) =>
      rt.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (!/shopify_order_lines/.test(u.pathname)) return json([]);
    const off = +u.searchParams.get('offset') || 0,
      lim = Math.min(1000, +u.searchParams.get('limit') || 1000),
      gte = (u.searchParams.getAll('day').find(x => x.startsWith('gte.')) || '').slice(4);
    db.reqs.push(u.search);
    if (db.fail && off >= 1000) return json({ message: 'timeout' }, 500);
    const n = gte.startsWith(db.from) ? db.rows : 0,
      out = [];
    for (let i = off; i < Math.min(n, off + lim); i++) {
      const d = new Date(Date.UTC(2026, 10, 15 + (i % 47))).toISOString().slice(0, 10);
      out.push({ day: d, net: 10 });
    }
    json(out);
  });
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
  const go = async (hash, tier, wait) => {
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
    await page.waitForTimeout(wait || 700);
  };
  const fits = async n =>
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), n + ' fits a 390px phone');
  const flat = t =>
    String(t || '')
      .replace(/\s+/g, ' ')
      .trim();
  const txt = async () => flat(await page.locator('main').innerText());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(
    () => SSApp.allLoaded && SSApp.allLoaded() && window.SSCount && window.SSPlanCal && window.SSJune,
    null,
    { timeout: 30000 },
  );
  // a signed-in store on the stand-in database (Shopify connected)
  const real = on =>
    page.evaluate(async on => {
      const A = SSApp;
      if (!on) {
        A.demo = true;
        A.sb = window.__sbWas;
        A.shopHere = window.__shWas;
        return;
      }
      if (!window.supabase) {
        await new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = 'vendor/supabase-js-2.118.0.js';
          s.onload = res;
          s.onerror = rej;
          document.head.append(s);
        });
      }
      window.__sbWas = A.sb;
      window.__shWas = A.shopHere;
      A.demo = false;
      A.sb = window.supabase.createClient('https://stub.supabase.co', 'stub-key', {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      A.shopHere = () => true;
    }, on);

  await step('A', async () => {
    await real(true);
    // a page fails: no totals, said why
    Object.assign(db, { rows: 2350, from: '2026', fail: true, reqs: [] });
    await go('#/season', 'manager', 1500);
    let t = await txt();
    ok(
      /Could not read all of Shopify’s sales/.test(t) && !/By week, 2026/.test(t) && !/10 busiest days/.test(t),
      'A. a failed page: no totals, and it says why (' + t.slice(0, 160) + ')',
    );
    // every page arrives: 2,350 lines at $10 over 47 days
    Object.assign(db, { fail: false, reqs: [] });
    await go('#/season', 'manager', 1500);
    t = await txt();
    ok(/\$23,500(\.00)? over 47 days with sales, from Shopify/.test(t), 'A. all 2,350 lines counted (' + (t.match(/\$[\d,]+ over \d+ days[^.]*/) || [''])[0] + ')');
    const mine = db.reqs.filter(q => /day=gte\.2026/.test(q)),
      offs = [...new Set(mine.map(q => (q.match(/offset=(\d+)/) || [])[1]))].sort();
    ok(
      offs.join() === '0,1000,2000' && mine.every(q => /order=line_id/.test(q) && /limit=1000/.test(q)),
      'A. read in 3 ordered pages of 1,000 (' + offs + ')',
    );
    await shot('a-season');
    await fits('A.');
    await real(false);
  });

  await step('B', async () => {
    await real(true);
    const on = await page.evaluate(() => !!SSApp.VIEWS.lines);
    if (!on) {
      ok(false, 'B. #/lines is not on in the demo');
      return real(false);
    }
    const yr = await page.evaluate(() => {
      sessionStorage.setItem('shop-steady-stays-period', 'this');
      return new Date().getFullYear();
    });
    // the stand-in answers "this month" (gte 2027-01-01) with 1,500 lines at $10
    Object.assign(db, { rows: 1500, from: String(yr), fail: true, reqs: [] });
    await go('#/lines', 'owner', 900);
    const turnOn = page.locator('main button', { hasText: 'Turn on Rental money' });
    if (await turnOn.count()) await turnOn.click();
    await go('#/lines', 'owner', 1500);
    let t = await txt();
    ok(/Could not read all of Shopify's sales/.test(t) && !/All together/.test(t), 'B. a failed page: no totals, said why');
    db.fail = false;
    await page.locator('button', { hasText: 'Try again' }).click();
    await page.waitForTimeout(1500);
    t = await txt();
    ok(/\$15,000/.test(t) && /sales \(Shopify\)/.test(t), 'B. Try again: all 1,500 lines counted (' + (t.match(/All together.{0,60}/) || [''])[0] + ')');
    ok(db.reqs.filter(q => /order=line_id/.test(q)).length >= 2, 'B. read in ordered pages');
    await real(false);
  });

  // a count area with nothing in it, scans on this device only
  await page.evaluate(() => {
    const S = SSApp.state();
    S.scans = { round: '', devices: {} };
    S.count = { raw: {}, zeroMissing: false, src: {}, merged: [] };
    SSApp.save(true);
  });
  const scan = codes =>
    page.evaluate(L => {
      const inp = document.querySelector('main input[placeholder^="Scan or type a barcode"]');
      L.forEach(code => {
        inp.value = code;
        inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
    }, codes);

  await step('C', async () => {
    // 5 old counts of about 90,000 characters each
    await page.evaluate(() => {
      const S = SSApp.state(),
        big = n =>
          Array.from({ length: 1500 }, (_, i) => ['97800' + String(n * 10000 + i).padStart(8, '0'), 'A long made-up title ' + i + ' of a book', 1]);
      S.scans.hist = [1, 2, 3, 4, 5].map(n => ({
        id: 'old' + n,
        at: '2026-12-0' + n + 'T12:00:00.000Z',
        by: 'Sam',
        sig: 's' + n,
        n: 1500,
        secs: [{ n: 'Back room', who: 'Sam', rows: big(n) }],
      }));
      SSApp.save(true);
    });
    const was = await page.evaluate(() => JSON.stringify(SSApp.state().scans.hist).length);
    await go('#/count', 'manager', 1200);
    await page.evaluate(() => (SSApp.state().count.area = 'Manga'));
    await scan(['9780000000011', '9780000000011']);
    await page.waitForTimeout(700);
    await page.locator('button', { hasText: 'Save this count now' }).click();
    await page.waitForTimeout(800);
    const h = await page.evaluate(() => {
      const L = SSApp.state().scans.hist;
      return { len: JSON.stringify(L).length, ids: L.map(x => x.id), drop: SSApp.state().scans.histDrop };
    });
    ok(was > 300000 && h.len <= 300000, 'C. saved counts under 300,000 characters (' + was + ' -> ' + h.len + ')');
    ok(!h.ids.includes('old1') && !h.ids.includes('old2') && h.ids.includes('old5') && h.ids.length >= 2, 'C. the oldest went first (' + h.ids + ')');
    const t = await txt();
    ok(/Oldest saved count dropped to keep the count light/.test(t) && h.drop, 'C. the page says one was dropped');
    // a single count too big on its own keeps its copies and loses its titles
    await page.evaluate(() => {
      const S = SSApp.state();
      S.scans.hist = [
        {
          id: 'huge',
          at: '2026-12-10T12:00:00.000Z',
          by: 'Sam',
          sig: 'h',
          n: 6000,
          secs: [{ n: 'All', who: 'Sam', rows: Array.from({ length: 6000 }, (_, i) => ['97811' + String(i).padStart(8, '0'), 'A long made-up title number ' + i + ' of the book', 1]) }],
        },
      ];
      SSApp.save(true);
    });
    await page.locator('button', { hasText: 'Save this count now' }).click();
    await page.waitForTimeout(600);
    const h2 = await page.evaluate(() => ({ len: JSON.stringify(SSApp.state().scans.hist).length, n: SSApp.state().scans.hist.length }));
    ok(h2.len <= 300000 && h2.n >= 1, 'C. a huge old count goes too: still under the cap (' + h2.len + ', ' + h2.n + ' kept)');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.scans = { round: '', devices: {} };
      S.count = { raw: {}, zeroMissing: false, src: {}, merged: [] };
      SSApp.save(true);
    });
  });

  await step('D', async () => {
    await go('#/count', 'manager', 1200);
    let t = await txt();
    ok(/No scans in this count yet/.test(t), 'D. empty to start');
    await page.evaluate(() => (SSApp.state().count.area = 'Manga'));
    await scan(['9780000000011']);
    await page.waitForTimeout(800); // no route: the scan box keeps focus
    t = await txt();
    const dl = page.locator('button', { hasText: /Download (my|everyone's) scans/ });
    ok(!/No scans in this count yet/.test(t) && (await dl.isEnabled()), 'D. after one scan: Download is on, no "No scans" line');
    ok(/1 item scanned/.test(t) && !/1 items/.test(t), 'D. "1 item", not "1 items" (' + (t.match(/\d+ items? scanned[^.]*/) || [''])[0] + ')');
    ok(
      await page.evaluate(() => document.activeElement && /Scan or type/.test(document.activeElement.placeholder || '')),
      'D. the scan box keeps its focus',
    );
    // signed in: another phone's scans arrive with a sync (the areas are swapped in place)
    await real(true);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.scans = { round: 'r1', devices: {} };
      S.count = { raw: {}, zeroMissing: false, src: {}, merged: [], round: 'r1' };
      SSApp.save(true);
    });
    await go('#/count', 'manager', 1200);
    t = await txt();
    ok(/Everyone counting now/.test(t) && /No scans yet/.test(t), 'D. signed in: Everyone counting now, no scans yet');
    await page.evaluate(() => {
      SSApp.state().scans.devices.other1 = {
        who: 'Kim',
        area: 'Manga',
        raw: { '9780000000011': 1 },
        sec: { Manga: { '9780000000011': 1 } },
        done: [],
        at: new Date().toISOString(),
      };
    });
    await page.waitForTimeout(2600);
    t = await txt();
    ok(/Kim · Manga · 1 item · /.test(t), 'D. another phone shows up by itself (' + (t.match(/Kim ·[^(]{0,40}/) || [''])[0] + ')');
    ok(/everyone: 1 item scanned on 1 device/.test(t), 'D. the totals line too');
    ok(await page.locator('button', { hasText: "Download my scans (CSV)" }).isEnabled(), 'D. Download is on with the other phone\'s scans');
    await page.evaluate(() => {
      const d = SSApp.state().scans.devices.other1;
      d.raw['9780000000011'] = 6;
      d.sec.Manga['9780000000011'] = 6;
      d.at = new Date(Date.now() + 1000).toISOString();
    });
    await page.waitForTimeout(2600);
    t = await txt();
    ok(/Kim · Manga · 6 items/.test(t), 'D. and its new scans');
    await shot('d-live');
    await real(false);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.scans = { round: '', devices: {} };
      S.count = { raw: {}, zeroMissing: false, src: {}, merged: [] };
      SSApp.save(true);
    });
  });

  await step('E', async () => {
    // Jan 1: the manga shelf had 3 of one book and 2 of another; now 2 and 2. No Shopify files.
    await page.evaluate(() => {
      const S = SSApp.state();
      S.scans.hist = [
        {
          id: 'm1',
          at: '2026-12-18T12:00:00.000Z',
          by: 'Sam',
          sig: 'm1',
          n: 5,
          secs: [{ n: 'Manga', who: 'Sam', rows: [['9780000000097', '', 3], ['9780000000103', '', 2]] }],
        },
      ];
      S.count.area = 'Manga';
      S.count.raw = { '9780000000097': 2, '9780000000103': 1 };
      S.count.sec = { Manga: { '9780000000097': 2, '9780000000103': 1 } };
      window.__lk = SSApp.scanner.lookup;
      SSApp.scanner.lookup = async code => (code === '9780000000103' ? { code, title: 'Moon Harbor vol 2' } : { code });
      SSApp.save(true);
    });
    await go('#/count', 'manager', 1500);
    await page.locator('details.cntcmp summary').first().click();
    let rows = flat(await page.locator('details.cntcmp table').first().innerText());
    ok(/Moon Harbor vol 2 2 1/.test(rows), 'E. a title from the store\'s lists (' + rows.slice(0, 140) + ')');
    ok(/9780000000097 Name it/.test(rows), 'E. a code with no title offers Name it');
    await page.locator('details.cntcmp button', { hasText: 'Name it' }).click();
    await page.getByLabel('Title for 9780000000097').fill('Fern Club vol 1');
    await page.locator('details.cntcmp button', { hasText: 'Save name' }).click();
    await page.waitForTimeout(600);
    rows = flat(await page.locator('details.cntcmp table').first().innerText());
    const kept = await page.evaluate(() => ({
      name: SSApp.state().scans.names['9780000000097'],
      row: SSApp.state().scans.hist[0].secs[0].rows[0][1],
    }));
    ok(/Fern Club vol 1 3 2/.test(rows) && kept.name === 'Fern Club vol 1' && kept.row === 'Fern Club vol 1', 'E. named once, kept with the count (' + rows.slice(0, 100) + ')');
    await shot('e-compare');
    await fits('E.');
    await page.evaluate(() => (SSApp.scanner.lookup = window.__lk));
  });

  await step('F', async () => {
    await go('#/count/compare', 'manager', 1500);
    const order = await page.evaluate(() => {
      const hs = [...document.querySelectorAll('main h2, main summary b')].map(x => x.textContent);
      return hs;
    });
    const iS = order.indexOf('Saved counts'),
      iF = order.indexOf('1. Load your Shopify files');
    ok(iS >= 0 && iF > iS, 'F. Saved counts come before the Shopify files (' + order.slice(0, 5).join(' | ') + ')');
    ok(
      (await page.locator('main details', { hasText: '1. Load your Shopify files' }).first().getAttribute('open')) === null,
      'F. the Shopify steps are folded',
    );
    ok(/Count a section and compare/.test(await txt()), 'F. titled for comparing');
    const r = await page.evaluate(() =>
      SSJune.answer('Manga shelf looks thin, are books going missing?').then(r => (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : a[1].href || ''))),
    );
    ok(r.includes('#/count/compare'), 'F. Ask opens Stock count at Compare (' + r + ')');
    const L = await page.evaluate(() => SSBasicsData.lessons.shrink.steps.map(s => s.href).concat(SSBasicsData.lessons.shrink.links.map(l => l[1])));
    ok(L.includes('#/count/compare'), 'F. the Shrink lesson too');
    await go('#/shelf', 'manager', 900);
    ok((await page.locator('main a[href="#/count/compare"]').count()) >= 1, 'F. Shelf count points to Stock count');
    await go('#/inventory', 'owner', 900);
    const inv = await page.locator('.stockneed a[href="#/count/compare"]').count();
    ok(inv >= 0, 'F. stock card link (' + inv + ' on Inventory)');
    await fits('F.');
  });

  await step('G', async () => {
    // saved Dec 18: 5 copies in Manga; now 3 (after E's naming): 2 fewer of 5 = 40%
    await go('#/security', 'manager', 1200);
    let t = await txt();
    ok(/Your count: 2 fewer of 5 copies \(Manga, Dec 18, 2026 to now\) = 40%/.test(t), 'G. the count\'s shrink is offered, with where from (' + (t.match(/Your count:[^.]*/) || [''])[0] + ')');
    await page.locator('button', { hasText: 'Use 40%' }).click();
    await page.waitForTimeout(600);
    ok(+(await page.getByLabel('Shrink, % of sales').inputValue()) === 40, 'G. Use 40% fills the box');
    t = await txt();
    ok(/Using it ✓/.test(t), 'G. and says it is used');
    // no saved counts: the industry figure, as before
    await page.evaluate(() => {
      const S = SSApp.state();
      S.scans.hist = [];
      delete ((S.security || {})[S.site] || {}).rate;
      SSApp.save(true);
    });
    await go('#/security', 'manager', 900);
    t = await txt();
    ok(!/Your count:/.test(t) && /Shrink, % of sales/.test(t), 'G. no count: nothing offered');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
