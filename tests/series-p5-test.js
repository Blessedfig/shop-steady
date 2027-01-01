// Run: node tests/series-p5-test.js [screenshot folder]
// Pass 5 (bot p12, store without Shopify listings): Series on the shelf follow-ups (app/series.js, keepstock.js, reorder.js).
// Demo app, clock pinned to Thu Dec 31 2026, 11 AM. Made-up series, made-up names, 555 numbers.
//   1. no sales source: Sold shows "—" (never 0); Shopify with no sales in 90 days is no sales source; rough sold
//      counts typed with the shelf drive the reader line, marked as typed
//   2. "Another series…": the name box stays across a redraw, typed counts stay, Save works
//   3. Add to order names the vendor and says when its account isn't open, with a link to the order list
//   4. who asked: a Call (tel:) link for managers and the owner, nothing for a shift lead
//   5. volumes already on order: "vols 2, 5: 3 on order", not a gap, not "needs you"
//   6. Keep in stock links to Series on the shelf; the refill line doesn't name Shopify for a store without it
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
  const row = name => page.locator('main .sr-row', { has: page.locator('h3', { hasText: name }) }).first();
  const card = async name => flat(await row(name).innerText());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });

  // made-up series: "Lantern Moth" (one series already kept, no shelf counts: the bot's case)
  await page.evaluate(() => {
    const S = SSApp.state(),
      s = S.site;
    S.keep = (S.keep || []).filter(x => x.site !== s).concat([{ id: 'k-moth', site: s, series: 'Lantern Moth', v1: 2, other: 1, tier: 'Carry', why: '', through: '' }]);
    SSShifts.ensure();
    SSApp.save(true);
  });
  const paint = (extra, tier) =>
    page.evaluate(
      ([x, t]) => {
        if (t) SSApp.state().tier = t;
        const S = SSApp.state();
        SSSeries.paint(
          document.querySelector('main .grid'),
          Object.assign({ now: SSApp.isoDay(new Date()), keep: S.keep.filter(k => k.site === S.site), wants: [], lists: [], cust: [], live: false, why: 'none' }, x),
        );
      },
      [extra, tier],
    );

  await step('1', async () => {
    // Shopify answers, but with no sales at all in 90 days and no listings: no sales source, not "sold 0"
    const d = await page.evaluate(async () => {
      const A = SSApp,
        was = { demo: A.demo, sb: A.sb };
      const chain = () => {
        const q = { then: (ok2, bad) => Promise.resolve({ data: [], error: null }).then(ok2, bad) };
        ['select', 'neq', 'or', 'order', 'range', 'eq', 'in', 'limit'].forEach(k => (q[k] = () => q));
        return q;
      };
      A.demo = false;
      A.sb = { rpc: async () => ({ data: [], error: null }), from: chain };
      A.state().tier = 'manager';
      try {
        const r = await SSSeries.load();
        return { live: r.live, sales: r.sales, why: r.why };
      } finally {
        A.demo = was.demo;
        A.sb = was.sb;
      }
    });
    ok(d.sales !== true && d.live === false, '1. Shopify with no sales in 90 days is no sales source (' + JSON.stringify(d) + ')');
    await go('#/series', 'manager');
    await page.waitForSelector('main .grid');
    await page.evaluate(() => (SSApp.state().keep.find(x => x.id === 'k-moth').shelf = { 1: 2, 2: 1, 3: 0 }));
    await paint({});
    let t = await card('Lantern Moth');
    const heads = await row('Lantern Moth').locator('th').allTextContents();
    ok(heads.join('|') === 'Vol|On hand|Sold' && /— —/.test(flat(await row('Lantern Moth').locator('tbody').innerText()).replace(/\d+ \d+ /g, '')), '1. no sales data: one Sold column with "—", no 0s (' + heads.join('|') + ')');
    ok(!/Sold 30 d/.test(t), '1. no Sold 30 d column without sales data');
    ok(/Sold shows — \(no sales data\)/.test(await txt()) && /No Shopify listings or sales here/.test(await txt()), '1. top says why Sold shows —, and that there are no Shopify listings or sales');
    // type rough sold counts with the shelf
    const f = page.locator('main .sr-type');
    await f.getByLabel('Series', { exact: true }).selectOption({ label: 'Lantern Moth' });
    ok(await f.locator('summary', { hasText: 'Sold in the last 90 days?' }).isVisible(), '1. the typing card asks for rough sold counts (folded)');
    await f.locator('summary', { hasText: 'Sold in the last 90 days?' }).click();
    await f.getByLabel('Vol 1 sold in 90 days').fill('8');
    await f.getByLabel('Vol 2 sold in 90 days').fill('5');
    await f.getByLabel('Vol 3 sold in 90 days').fill('2');
    await f.getByRole('button', { name: 'Save the shelf' }).click();
    await page.waitForTimeout(300);
    const k = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-moth'));
    ok(k.sold90 && k.sold90[1] === 8 && k.sold90[2] === 5 && k.shelf[1] === 2, '1. rough sold counts saved with the shelf (' + JSON.stringify(k.sold90) + ')');
    await paint({});
    t = await card('Lantern Moth');
    ok(/Readers are moving: vol 1 sold 8, vol 2 sold 5, vol 3 sold 2\. \(from the sold counts you typed\)/.test(t), '1. the reader line uses the typed counts, marked as typed (' + t.slice(0, 260) + ')');
    ok(/Sold 90 d \(typed\)/.test(t), '1. the column says the counts were typed');
    // real Shopify sales: the typed counts don't stand in
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      return SSSeries.build({ now: SSApp.isoDay(new Date()), keep: S.keep.filter(k => k.site === S.site), live: false, sales: true, sold90: [], sold30: [] }).find(x => x.series === 'Lantern Moth');
    });
    ok(r && !r.vols.some(x => x.soldTyped), '1. with real sales the typed counts are not used');
    await shot('p5-1-typed-sold');
  });

  await step('2', async () => {
    // a second kept series with no shelf counts yet, so the typing card shows (the bot's screen)
    await page.evaluate(() => {
      const S = SSApp.state();
      S.keep.push({ id: 'k-fern', site: S.site, series: 'Quiet Fern', v1: 1, other: 1, tier: 'Carry', why: '', through: '' });
    });
    await go('#/series', 'manager');
    await page.waitForSelector('main .sr-type');
    const f = () => page.locator('main .sr-type');
    await f().getByLabel('Series', { exact: true }).selectOption({ label: 'Another series…' });
    await f().getByLabel('New series name').fill('Iron Tide');
    await f().getByLabel('Highest volume out').fill('3');
    await f().getByLabel('Vol 1 on the shelf').fill('2');
    // a background redraw (a sync) in the middle of typing: the select comes back without a change event
    await page.evaluate(() => {
      SSApp.keepTyped = true;
      SSApp.route();
    });
    await page.waitForTimeout(1200);
    const nm = f().getByLabel('New series name');
    ok((await nm.isVisible()) && (await nm.inputValue()) === 'Iron Tide', '2. the name box is still there with the name after a redraw');
    await f().getByLabel('Highest volume out').fill('4');
    ok(await nm.isVisible(), '2. the name box stays while typing the highest volume');
    ok((await f().getByLabel('Vol 1 on the shelf').inputValue()) === '2', '2. a typed count stays when the boxes are drawn again');
    await f().getByLabel('Vol 2 on the shelf').fill('0');
    await f().getByRole('button', { name: 'Save the shelf' }).click();
    await page.waitForTimeout(400);
    const k = await page.evaluate(() => SSApp.state().keep.find(x => x.series === 'Iron Tide'));
    ok(k && k.shelf && k.shelf[1] === 2 && k.shelf[2] === 0, '2. Save makes the new series with its counts (' + JSON.stringify(k && k.shelf) + ')');
    // counts typed before picking "Another series…" stay
    await go('#/series', 'manager');
    await page.waitForSelector('main .sr-type');
    await f().getByLabel('Series', { exact: true }).selectOption({ label: 'Lantern Moth' });
    await f().getByLabel('Highest volume out').fill('4');
    await f().getByLabel('Vol 4 on the shelf').fill('3');
    await f().getByLabel('Series', { exact: true }).selectOption({ label: 'Another series…' });
    ok((await f().getByLabel('New series name').isVisible()) && (await f().getByLabel('Vol 4 on the shelf').inputValue()) === '3', '2. switching to "Another series…" keeps typed counts and shows the name box');
  });

  await step('3', async () => {
    // Lantern Moth: vol 3 typed 0, keep 1 of the others -> 1 to order, from Bookazine (account not open by default)
    await go('#/series', 'manager');
    await page.waitForSelector('main .sr-row');
    await row('Lantern Moth').getByRole('button', { name: 'Add to order ›' }).click();
    await page.waitForTimeout(300);
    const toast = flat(await page.locator('#toasttray .toast').last().innerText());
    ok(/on the order list for Bookazine \(waiting: account not open\)\. Nothing is bought yet\./.test(toast), '3. the message names the vendor and that it is waiting (' + toast + ')');
    ok((await page.locator('#toasttray a[href="#/tobuy"]').count()) === 1, '3. the message links to the running order list');
    const t = await card('Lantern Moth');
    ok(/Waiting: Bookazine's account isn't open\. Move them on the running order list ›/.test(t), '3. the card says where they wait, with a link (' + t.slice(-160) + ')');
    await shot('p5-3-waiting');
    // put the lines away again (Undo)
    await page.locator('#toasttray button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(300);
  });

  await step('4', async () => {
    const wants = [
      { id: 'w1', text: 'Lantern Moth Vol. 4', title: 'Lantern Moth Vol. 4', name: 'Casey Example', contact: '715-555-0130', at: '2026-12-30T10:00:00Z', status: 'new' },
      { id: 'w2', text: 'Lantern Moth 4', title: '', name: 'Drew Sample', contact: 'drew@example.com', at: '2026-12-29T10:00:00Z', status: 'new' },
    ];
    await paint({ wants }, 'manager');
    const tel = row('Lantern Moth').locator('a[href^="tel:"]');
    ok((await tel.count()) === 1 && (await tel.getAttribute('href')) === 'tel:+17155550130' && (await tel.getAttribute('aria-label')) === 'Call Casey Example', '4. manager: a Call link for the phone number, none for an email');
    await paint({ wants }, 'owner');
    ok((await row('Lantern Moth').locator('a[href^="tel:"]').count()) === 1, '4. owner: Call link too');
    await paint({ wants }, 'lead');
    ok((await row('Lantern Moth').locator('a[href^="tel:"]').count()) === 0 && !/715-555|Casey/.test(await card('Lantern Moth')), '4. shift lead: no phone, no names');
    await page.evaluate(() => (SSApp.state().tier = 'manager'));
  });

  await step('5', async () => {
    // vols 2 and 5 empty, already on the running order list (1 + 2): not a gap, not "needs you"
    await page.evaluate(() => {
      const S = SSApp.state();
      S.keep = S.keep.filter(x => x.series !== 'Iron Tide' && x.id !== 'k-fern');
      const k = S.keep.find(x => x.id === 'k-moth');
      k.shelf = { 1: 2, 2: 0, 3: 1, 4: 1, 5: 0 };
      delete k.sold90;
      const Q = SSListOrder.ui.Q();
      Q.push({ id: 'q2', at: '2026-12-31', isbn: '', title: 'Lantern Moth, Vol. 2', qty: 1, ch: 'bookazine', src: 'Series', status: 'Order' });
      Q.push({ id: 'q5', at: '2026-12-31', isbn: '', title: 'Lantern Moth, Vol. 5', qty: 2, ch: 'bookazine', src: 'Series', status: 'Order' });
      SSApp.save(true);
    });
    await go('#/series', 'manager');
    await page.waitForSelector('main .sr-row');
    const t = await card('Lantern Moth');
    ok(/vols 2, 5: 3 on order\./.test(t) && !/None on the shelf/.test(t), '5. "vols 2, 5: 3 on order", not "None on the shelf" (' + t.slice(0, 200) + ')');
    ok(/Nothing to order/.test(t), '5. still "Nothing to order"');
    const top = flat(await page.locator('main .card').first().innerText());
    ok(/series, 0 need you\./.test(top), '5. a covered series does not need you (' + top.slice(0, 60) + ')');
    await shot('p5-5-covered');
  });

  await step('6', async () => {
    await go('#/keepstock', 'manager');
    ok((await page.locator('main a[href="#/series"]', { hasText: 'Series on the shelf' }).count()) === 1, '6. Keep in stock links to Series on the shelf');
    await page.evaluate(() => {
      const S = SSApp.state(),
        g = (S.register = S.register || {});
      g.sites = g.sites || {};
      const st = (g.sites[S.site] = g.sites[S.site] || {});
      st.set = Object.assign(st.set || {}, { kind: 'other' });
    });
    await go('#/tobuy', 'manager');
    const t = await txt();
    ok(/Every time your Inventory counts change, anything below/.test(t) && !/Shopify's stock comes in/.test(t), '6. no Shopify: the refill line names Inventory counts');
    await page.evaluate(() => (SSApp.state().register.sites[SSApp.state().site].set.kind = 'shopify'));
    await go('#/tobuy', 'manager');
    ok(/Every time Shopify's stock comes in/.test(await txt()), '6. a Shopify store keeps the Shopify line');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
