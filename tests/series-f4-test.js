// Run: node tests/series-f4-test.js [screenshot folder]
// Feature 4 (Dec 31, the owner OK'd the list): Series on the shelf (app/series.js, #/series). Demo app, clock pinned to
// Thu Dec 31 2026, 11 AM. Made-up series only ("Moon Cat Diaries", "Iron Garden"), made-up names, 555 numbers.
//   A. volumes grouped per series from the shelf + sales; gaps: a sold-out volume that was selling, a missing volume
//      between owned ones; the series that needs you comes first
//   B. run health (rough guide): "Readers are moving" vs "Stuck at vol 1"
//   C. reorder from the Keep in stock numbers; Add to order puts the lines on the running order list; then nothing is
//      left to order (the list counts); a series with no keep numbers offers to add them
//   D. who asked: wants + special orders, one person counted once; names for a manager, a count and a link for a lead
//   E. next volume: a manager saves "6, out Jan 5"; Today shows "Moon Cat Diaries 6 out Tue: 2 asked, keep 1"
//   F. lead is read-only; staff can't open it and get no Today line
//   G. no Shopify: the honest empty state and "Type what's on the shelf for one series" saved on the keep row
//   H. service kinds don't get it; help, why line, Learn tip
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
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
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
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const card = async name => flat(await page.locator('main .sr-row', { has: page.locator('h3', { hasText: name }) }).first().innerText());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state(),
      s = S.site;
    const it = (t, have, sold30, n) => ({ isbn: '97800000' + String(n).padStart(5, '0'), t, a: 'Sample Author', cat: 'Manga', cond: 'new', have, min: 0, sold30, cost: 6, price: 11.99, vendor: 'Faire: VIZ Media', lead: 4, src: 'stock' });
    S.inv[s] = (S.inv[s] || []).concat([
      it('Moon Cat Diaries, Vol. 1', 3, 4, 901),
      it('Moon Cat Diaries, Vol. 2', 0, 2, 902),
      it('Moon Cat Diaries, Vol. 3', 2, 1, 903),
      it('Moon Cat Diaries, Vol. 5', 1, 0, 905),
      it('Iron Garden, Vol. 1', 2, 3, 911),
      it('Iron Garden, Vol. 2', 2, 0, 912),
      it('Iron Garden, Vol. 3', 1, 0, 913),
    ]);
    S.keep = (S.keep || []).filter(x => x.site !== s).concat([{ id: 'k-moon', site: s, series: 'Moon Cat Diaries', v1: 2, other: 1, tier: 'Core', why: '', through: '' }]);
    S.wants = S.wants || { list: [] };
    S.wants.list.push(
      { id: 'w1', site: s, at: '2026-12-20T15:00:00Z', by: 'Sam', text: 'Moon Cat Diaries vol 4', name: 'Pat Example', contact: '715-555-0100', status: 'open' },
      { id: 'w2', site: s, at: '2026-12-22T15:00:00Z', by: 'Sam', text: 'Moon Cat Diaries 2', name: 'Robin Sample', contact: '715-555-0101', status: 'open' },
    );
    S.listorders = S.listorders || {};
    const m = (S.listorders[s] = S.listorders[s] || { lists: [], set: { target: 0.5, channels: {} } });
    m.lists.push({ id: 'lo1', at: '2026-12-21', by: 'Sam', cust: 'Pat Example', contact: '715-555-0100', lines: [{ id: 'l1', title: 'Moon Cat Diaries, Vol. 4', do: '' }] });
    SSShifts.ensure();
    SSApp.save(true);
  });

  await step('A-C', async () => {
    await go('#/series', 'owner');
    await page.waitForSelector('main .sr-row', { timeout: 8000 });
    const t = await txt();
    ok(/Series on the shelf/.test(t), 'A. the screen opens for the owner');
    const heads = await page.locator('main .sr-row h3').allInnerTexts();
    ok(/^Moon Cat Diaries/.test(heads[0] || ''), 'A. the series with a sold-out selling volume comes first (' + heads.join(' | ') + ')');
    const moon = await card('Moon Cat Diaries');
    ok(/Vol 2 sold out, sold 6 in 90 days/.test(moon), 'A. "Vol 2 sold out, sold 6 in 90 days"');
    ok(/No vol 4 \(you carry 3 and 5\)/.test(moon), 'A. "No vol 4 (you carry 3 and 5)"');
    const rows = await page.locator('main .sr-row').first().locator('table.sr-vols tbody tr').allInnerTexts();
    ok(rows.length === 4 && /^1\s+3\s+4\s+12$/.test(rows[0].trim()), 'A. per volume: on hand, sold 30 d, sold 90 d (' + rows.map(flat).join(' / ') + ')');
    ok(/Readers are moving: vol 1 sold 12, vol 2 sold 6, vol 3 sold 3/.test(moon), 'B. "Readers are moving: vol 1 sold 12, vol 2 sold 6, vol 3 sold 3"');
    const iron = await card('Iron Garden');
    ok(/Stuck at vol 1: 9 sold, later vols barely move/.test(iron), 'B. "Stuck at vol 1: 9 sold, later vols barely move"');
    ok(/Rough guide for the reader line \(our rule of thumb, not research\)/.test(t), 'B. the rule is labelled a rough guide');
    ok(/To order: 2 × vol 2 \(1 asked\), vol 4 \(keep 2 of vol 1, 1 of the others\)/.test(moon), 'C. to order from the keep numbers + the open ask: 2 × vol 2, vol 4');
    ok(/No keep numbers for this series yet/.test(iron), 'C. a series with no keep numbers offers to add them');
    await shot('series-1-owner');
    await page.locator('main .sr-row').first().getByRole('button', { name: 'Add to order ›' }).click();
    await page.waitForTimeout(300);
    const q = await page.evaluate(() => SSListOrder.ui.Q().filter(x => x.src === 'Series' && !x.gone).map(x => x.title + ' x' + x.qty));
    ok(q.length === 2 && q.includes('Moon Cat Diaries, Vol. 2 x2') && q.includes('Moon Cat Diaries, Vol. 4 x1'), 'C. Add to order puts both on the running order list (' + q.join(', ') + ')');
    await go('#/series', 'owner');
    await page.waitForSelector('main .sr-row');
    ok(/Nothing to order: the shelf and open orders meet your keep numbers/.test(await card('Moon Cat Diaries')), 'C. after that nothing is left to order (the order list counts)');
  });

  await step('D', async () => {
    const moon = await card('Moon Cat Diaries');
    ok(/2 people asked about Moon Cat Diaries/.test(moon), 'D. wants + special order, one person once: "2 people asked about Moon Cat Diaries"');
    const links = await page.locator('main .sr-row').first().locator('details', { hasText: 'people asked' }).locator('a').evaluateAll(as => as.map(a => a.textContent + ' ' + a.getAttribute('href')));
    ok(links.some(l => /Pat Example/.test(l)) && links.some(l => /Robin Sample/.test(l)), 'D. a manager-level login sees the names, linked (' + links.join(', ') + ')');
    ok(!/715-555/.test(await txt()), 'D. no phone numbers on the screen');
  });

  await step('E', async () => {
    await go('#/series', 'manager');
    await page.waitForSelector('main .sr-row');
    const row = page.locator('main .sr-row').first();
    await row.locator('summary', { hasText: 'Next volume coming?' }).click();
    await row.getByLabel('Next volume for Moon Cat Diaries').fill('6');
    await row.getByLabel('Out on (Moon Cat Diaries)').fill('2027-01-05');
    await row.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForTimeout(400);
    const k = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-moon').next);
    ok(k && k.vol === 6 && k.on === '2027-01-05', 'E. saved on the keep row (' + JSON.stringify(k) + ')');
    ok(/Vol 6 out/.test(await card('Moon Cat Diaries')), 'E. shows on the series row');
    await go('#/home', 'manager');
    await page.waitForTimeout(500);
    ok(/Moon Cat Diaries 6 out Tue: 2 asked, keep 1/.test(flat(await page.locator('main').textContent())), // may sit in the "N more" fold
      'E. Today: "Moon Cat Diaries 6 out Tue: 2 asked, keep 1"');
    await shot('series-2-today');
  });

  await step('F', async () => {
    await go('#/series', 'lead');
    await page.waitForSelector('main .sr-row');
    const t = await txt();
    ok(/Vol 2 sold out|Nothing to order/.test(t), 'F. a shift lead sees the series');
    ok(!(await page.locator('main button:not([disabled])', { hasText: 'Add to order' }).count()) && !(await page.locator('main summary', { hasText: /Next volume|Change the next/ }).count()), 'F. lead: no working Add to order, no next-volume form');
    ok(/2 people asked about Moon Cat Diaries \(1 not ordered yet, vol 2 · 1 ordered\)\. See the asks/.test(t) && !/Pat Example|Robin Sample/.test(t), 'F. lead: a count and a link, no names');
    await shot('series-3-lead');
    await go('#/series', 'staff');
    ok(!/Vol 2 sold out/.test(await txt()), 'F. staff can not open it');
    await go('#/home', 'staff');
    ok(!/Moon Cat Diaries 6 out/.test(await txt()), 'F. staff Today has no series line');
  });

  await step('G', async () => {
    await go('#/series', 'manager');
    await page.waitForSelector('main .sr-row');
    await page.evaluate(() => {
      const S = SSApp.state();
      SSSeries.paint(document.querySelector('main .grid'), { now: SSApp.isoDay(new Date()), keep: S.keep.filter(x => x.site === S.site), wants: [], lists: [], live: false, why: 'none' });
    });
    const t = await txt();
    ok(/No Shopify listings or sales here/.test(t) && /Type what's on the shelf for one series/.test(t), 'G. no Shopify: says what it needs, offers typing one series');
    const f = page.locator('main .sr-type');
    await f.getByLabel('Series', { exact: true }).selectOption({ label: 'Moon Cat Diaries' });
    await f.getByLabel('Highest volume out').fill('3');
    await f.getByLabel('Vol 1 on the shelf').fill('2');
    await f.getByLabel('Vol 2 on the shelf').fill('0');
    await f.getByLabel('Vol 3 on the shelf').fill('1');
    await f.getByRole('button', { name: 'Save the shelf' }).click();
    await page.waitForTimeout(300);
    const sh = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-moon').shelf);
    ok(sh && sh[1] === 2 && sh[2] === 0 && sh[3] === 1, 'G. typed shelf kept on the keep row (' + JSON.stringify(sh) + ')');
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      return SSSeries.build({ now: SSApp.isoDay(new Date()), keep: S.keep.filter(x => x.site === S.site), wants: [], lists: [], live: false }).find(x => x.series === 'Moon Cat Diaries');
    });
    ok(r && r.gaps.some(g => /None on the shelf: vol 2/.test(g.t)) && !r.health, 'G. gaps from what was typed, no reader line without sales (' + (r ? r.gaps.map(g => g.t).join('; ') : '') + ')');
    await shot('series-4-noshopify');
  });

  await step('H', async () => {
    const r = await page.evaluate(() => {
      const T = SSApp.D.BUSINESS_TYPES;
      return {
        book: T.bookstore.modules.includes('series'),
        games: T.games.modules.includes('series'),
        salon: T.salon.modules.includes('series'),
        help: !!SSRamp.helpLines().series,
        why: !!SSWhy.screens.series,
        learn: (SSBasicsData.learnAt.series || []).includes('keepmin'),
        tip: SSBasicsData.lessons.keepmin.deep.some(x => /Keeping a series going \(rough guide/.test(x.t)),
      };
    });
    ok(r.book && r.games && !r.salon, 'H. on for bookstores and shops, off for service kinds ' + JSON.stringify(r));
    ok(r.help && r.why && r.learn && r.tip, 'H. help line, why line, Learn tip "Keeping a series going"');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
