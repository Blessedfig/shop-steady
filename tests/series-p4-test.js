// Run: node tests/series-p4-test.js [screenshot folder]
// Pass 4 (bot p12, manager, store not on Shopify): Series on the shelf honesty (app/series.js, keepstock.js, trends.js).
// Demo app, clock pinned to Thu Dec 31 2026, 11 AM. Made-up series, made-up names, 555 numbers.
//   1. never "Nothing to order" without shelf counts: "Can't tell yet … Type what's on the shelf ›" + what keep needs
//   2. the empty screen says why and what to do (type the shelf, Keep in stock, ask the owner to connect Shopify)
//   3. vol 0 is a real volume (volOf 0, typed Vol 0, "keep 1 of vol 0 and vol 1")
//   4. who asked: "Saw Hound Vol. 2" asks + special orders by volume; open asks count toward the order
//   5. "Add to order" shows greyed with why; help worded for when it shows
//   6. next volume: warn (not block) on a past day or a volume already carried
//   7. Keep in stock Remove has Undo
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

  // made-up data: "Saw Hound" (like a series with vols 1-11), "Night Curse" (starts at vol 0); invented people, 555 numbers
  await page.evaluate(() => {
    const S = SSApp.state(),
      s = S.site;
    S.keep = (S.keep || []).filter(x => x.site !== s).concat([
      { id: 'k-saw', site: s, series: 'Saw Hound', v1: 3, other: 1, tier: 'Core', why: '', through: '' },
      { id: 'k-night', site: s, series: 'Night Curse', v1: 1, other: 1, tier: 'Carry', why: '', through: '', zero: true },
    ]);
    SSShifts.ensure();
    SSApp.save(true);
  });
  const wants = [
    { id: 'w1', text: 'Saw Hound Vol. 2', title: 'Saw Hound Vol. 2', name: 'Casey Example', contact: '715-555-0120', at: '2026-12-31T10:00:00Z', status: 'new' },
    { id: 'w2', text: 'saw hound 2 for my kid', title: '', name: 'Drew Sample', contact: '715-555-0121', at: '2026-12-30T10:00:00Z', status: 'new' },
    { id: 'w3', text: 'Saw Hound Vol. 2', title: 'Saw Hound Vol. 2', name: 'Lee Tester', contact: '715-555-0122', at: '2026-12-29T10:00:00Z', status: 'new' },
    { id: 'w4', text: 'Saw Hound Vol. 3', title: 'Saw Hound Vol. 3', name: 'Old Ask', contact: '715-555-0123', at: '2026-12-01T10:00:00Z', status: 'declined' },
  ];
  // Lee also has a special order for vol 2 (Take a customer order): counted once, not as an open ask
  const cust = [
    { n: 'Lee Tester', c: '715-555-0122', orders: [{ id: 'o1', item: 'Saw Hound, Vol. 2', status: 'Ordered', at: '2026-12-29' }] },
    { n: 'Gone Reader', c: '715-555-0124', orders: [{ id: 'o2', item: 'Saw Hound, Vol. 4', status: 'Picked up', at: '2026-12-10' }] },
  ];
  const paint = (extra, tier) =>
    page.evaluate(
      ([x, w, cu, t]) => {
        if (t) SSApp.state().tier = t;
        const S = SSApp.state();
        SSSeries.paint(
          document.querySelector('main .grid'),
          Object.assign({ now: SSApp.isoDay(new Date()), keep: S.keep.filter(k => k.site === S.site), wants: w, lists: [], cust: cu, live: false, why: 'none' }, x),
        );
      },
      [extra, wants, cust, tier],
    );
  const build = extra =>
    page.evaluate(
      ([x, w, cu]) => {
        const S = SSApp.state();
        return SSSeries.build(Object.assign({ now: SSApp.isoDay(new Date()), keep: S.keep.filter(k => k.site === S.site), wants: w, lists: [], cust: cu, live: false }, x));
      },
      [extra, wants, cust],
    );

  await step('1', async () => {
    await go('#/series', 'manager');
    await page.waitForSelector('main .grid');
    await paint({});
    const saw = await card('Saw Hound');
    ok(!/Nothing to order/.test(await txt()), '1. no "Nothing to order" without any shelf counts');
    ok(/Can't tell yet: no shelf counts \(no Shopify listings here\)\. Type what's on the shelf ›/.test(saw), '1. "Can\'t tell yet … Type what\'s on the shelf ›" (' + saw.slice(0, 160) + ')');
    ok(/would need 3 of vol 1, 1 of each other volume, plus 2 of vol 2 for the people who asked/.test(saw), '1. still says what the keep numbers would need');
    const dis = await page.locator('main .sr-row', { has: page.locator('h3', { hasText: 'Saw Hound' }) }).getByRole('button', { name: 'Add to order ›' });
    ok((await dis.count()) === 1 && (await dis.isDisabled()) && /Count the shelf first/.test(saw), '5. Add to order shows, greyed, with why');
    // Shopify sales but no listing for the series (the bot's case)
    await paint({ live: true, sales: true, shelf: [], sold30: [], sold90: [] });
    const t = await txt();
    ok(/Can't tell yet: no shelf counts \(Shopify lists no volumes of this series\)/.test(t) && /Sales: Shopify, last 30 and 90 days\. Shopify has no shelf counts/.test(t), '1. Shopify sales, no listing: says so, not "Shelf and sales: Shopify"');
    ok((await page.locator('main .sr-type').count()) === 1, '1/2. the typing card is there with Shopify connected too');
    await page.locator('main .sr-row', { has: page.locator('h3', { hasText: 'Saw Hound' }) }).getByRole('link', { name: "Type what's on the shelf ›" }).click();
    await page.waitForTimeout(200);
    ok((await page.locator('main .sr-type select').inputValue()) === 'k-saw', '1. the link picks the series in the typing card');
    await shot('p4-1-cant-tell');
  });

  await step('2', async () => {
    const saved = await page.evaluate(() => {
      const S = SSApp.state(),
        k = S.keep;
      S.keep = k.filter(x => x.site !== S.site);
      return k;
    });
    await paint({}, 'manager');
    let t = await txt();
    ok(/No series found yet\. Why: there are no Shopify listings or sales here, so the app can't see your shelf, and Keep in stock has no series yet\./.test(t), '2. empty state says why (' + t.slice(0, 400) + ')');
    ok(/Type what's on the shelf for one series \(below\)/.test(t) && /Ask the owner to connect Shopify/.test(t) && (await page.locator('main .sr-type').count()) === 1, '2. manager: type the shelf (card right there) or ask the owner to connect Shopify');
    await paint({}, 'owner');
    ok((await page.locator('main a[href="#/shopify"]', { hasText: 'Connect Shopify' }).count()) === 1, '2. owner: Connect Shopify link');
    await paint({}, 'lead');
    t = await txt();
    ok(/Ask a manager to type what is on the shelf, or the owner to connect Shopify/.test(t), '2. lead: who to ask');
    await shot('p4-2-empty');
    await page.evaluate(k => (SSApp.state().keep = k), saved);
    await page.evaluate(() => (SSApp.state().tier = 'manager'));
  });

  await step('3', async () => {
    const vols = await page.evaluate(() => [SSKeep.volOf('Night Curse, Vol. 0'), SSKeep.volOf('Night Curse 0')]);
    ok(vols[0] === 0 && vols[1] === 0, '3. volOf gives 0 for vol 0 (' + vols + ')');
    await page.evaluate(() => {
      const k = SSApp.state().keep.find(x => x.id === 'k-night');
      k.shelf = { 0: 0, 1: 0, 2: 1 };
    });
    let r = (await build({})).find(x => x.series === 'Night Curse');
    ok(r && r.vols.map(x => x.v).join() === '0,1,2' && r.order.lines.map(l => l.v + 'x' + l.qty).join() === '0x1,1x1', '3. typed vol 0 is a real volume and keeps the vol 1 number (' + (r ? r.order.lines.map(l => l.v + 'x' + l.qty).join() : '') + ')');
    await paint({});
    ok(/keep 1 of vol 0 and vol 1, 1 of the others/.test(await card('Night Curse')), '3. the card says "keep 1 of vol 0 and vol 1"');
    // Shopify listing with "Vol. 0" groups with the series
    r = (await build({ live: true, shelf: [{ title: 'Night Curse, Vol. 0', isbn: '', available: 0 }, { title: 'Night Curse, Vol. 1', isbn: '', available: 2 }] })).find(x => x.series === 'Night Curse');
    ok(r && r.vols[0].v === 0 && r.order.lines.length === 1 && r.order.lines[0].v === 0, '3. a Shopify "Vol. 0" listing counts as vol 0');
    // typing card: "Has a vol 0" ticked from the keep row, box Vol 0 saved
    const f = page.locator('main .sr-type');
    await f.getByLabel('Series', { exact: true }).selectOption({ label: 'Night Curse' });
    ok(await f.getByLabel('Vol 0 on the shelf').count(), '3. typing card has a Vol 0 box for a series that starts at 0');
    await f.getByLabel('Vol 0 on the shelf').fill('2');
    await f.getByRole('button', { name: 'Save the shelf' }).click();
    await page.waitForTimeout(300);
    const sh = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-night').shelf);
    ok(sh && sh[0] === 2, '3. typed Vol 0 saved (' + JSON.stringify(sh) + ')');
    const keep = await page.evaluate(() => SSKeep.guard({ title: 'Night Curse, Vol. 0', want: 1, shelf: 0 }).keep);
    ok(keep === 1, '3. Keep in stock reads the vol 1 number for vol 0 (' + keep + ')');
  });

  await step('4', async () => {
    await page.evaluate(() => {
      const k = SSApp.state().keep.find(x => x.id === 'k-saw');
      k.shelf = { 1: 3, 2: 0, 3: 1 };
    });
    const r = (await build({})).find(x => x.series === 'Saw Hound');
    ok(r.asked.length === 1 && r.asked[0].v === 2 && r.asked[0].n === 2, '4. open asks by volume: vol 2 asked by 2 (title or free text), the special-order person not twice (' + JSON.stringify(r.asked) + ')');
    ok(r.fans.length === 3 && !r.fans.some(f => /Old Ask|Gone Reader/.test(f.n)), '4. declined asks and picked-up orders left out (' + r.fans.map(f => f.n).join(', ') + ')');
    const l2 = r.order.lines.find(l => l.v === 2);
    ok(l2 && l2.qty === 3, '4. vol 2: keep 1 + 2 open asks = 3 to order (' + (l2 && l2.qty) + ')');
    await paint({});
    const saw = await card('Saw Hound');
    ok(/3 people asked about Saw Hound \(2 not ordered yet, vol 2 · 1 ordered\)/.test(saw), '4. "3 people asked about Saw Hound (2 not ordered yet, vol 2 · 1 ordered)"');
    ok(/To order: 3 × vol 2 \(2 asked\)/.test(saw), '4. the order line names the asks');
    const links = await page.locator('main .sr-row', { has: page.locator('h3', { hasText: 'Saw Hound' }) }).locator('details a').allTextContents();
    ok(links.some(x => /Lee Tester \(vol 2, special order\)/.test(x)) && links.some(x => /Casey Example \(vol 2, asked\)/.test(x)), '4. manager sees names with the volume (' + links.join(' | ') + ')');
    ok(!/715-555/.test(await txt()), '4. no phone numbers');
    await paint({}, 'lead');
    const lt = await card('Saw Hound');
    ok(!/Casey|Lee Tester/.test(lt) && /A manager or the owner adds this to the order/.test(lt), '4/5. lead: counts, no names; Add to order greyed with why');
    await page.evaluate(() => (SSApp.state().tier = 'manager'));
  });

  await step('6', async () => {
    await paint({});
    const row = page.locator('main .sr-row', { has: page.locator('h3', { hasText: 'Saw Hound' }) });
    await row.locator('summary', { hasText: 'Next volume coming?' }).click();
    await row.getByLabel('Next volume for Saw Hound').fill('2');
    await row.getByLabel('Out on (Saw Hound)').fill('2026-12-01');
    await row.getByRole('button', { name: 'Save' }).click();
    await page.waitForTimeout(200);
    const w = flat(await row.locator('.msg').innerText());
    const n1 = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-saw').next);
    ok(!n1 && /Dec 1.* is already past, and you already carry up to vol 3/.test(w), '6. warns on a past day and a volume already carried, nothing saved yet (' + w + ')');
    await row.getByRole('button', { name: 'Save' }).click();
    await page.waitForTimeout(300);
    const n2 = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-saw').next);
    ok(n2 && n2.vol === 2 && n2.on === '2026-12-01', '6. Save again keeps it (a warning, not a block)');
  });

  await step('7', async () => {
    await go('#/keepstock', 'manager');
    await page.waitForSelector('main table');
    const rowK = page.locator('main tr', { has: page.locator('b', { hasText: 'Night Curse' }) });
    ok(/Vol 0 keeps the vol 1 number too/.test(flat(await rowK.innerText())), '3. Keep in stock says vol 0 keeps the vol 1 number');
    await rowK.getByRole('button', { name: 'Remove' }).click();
    await page.waitForTimeout(300);
    ok(!(await page.evaluate(() => SSApp.state().keep.some(x => x.id === 'k-night'))), '7. Remove takes it off');
    await page.locator('#toasttray button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(300);
    const back = await page.evaluate(() => SSApp.state().keep.find(x => x.id === 'k-night'));
    ok(back && back.zero && back.shelf && back.shelf[0] === 2, '7. Undo puts it back as it was');
  });

  await step('help', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/series.js'), 'utf8');
    ok(/When the counts show a shortfall, a manager or the owner can tap "Add to order"/.test(src), '5. the help says when "Add to order" shows');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
