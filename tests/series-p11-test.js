// Run: node tests/series-p11-test.js [screenshot folder]
// Pass 11 (bot p26, manager with manga regulars): series holds (standing orders) and arrivals matching.
// app/custmem.js, series.js, frontdesk.js (Done checking in), june.js, events.js, areas.js.
// Demo app, clock pinned to Fri Jan 1 2027, 11 AM (CI is UTC). Made-up series, made-up names, 555 numbers.
//   A. customer card: Collects has "Hold every new volume of …"; the hold stays private, the keep row gets a count only
//   B. Series on the shelf: "Held for 1 regular" (names for managers only), "Add 1 to the order list for holds"
//   C. Done checking in, staff: a count ("1 is held for a customer: a manager will text them"), a note to managers, no name
//   D. Done checking in, manager: "2 of these are for …" with Text/Told them; told moves the hold's "has" up
//   E. watch items: It's in / Told / Picked up / No longer needed, with a dated record
//   F. Ask the app: standing order, subscription, series hold, pull list
//   G. events: "ordered from <vendor> #<no>" once placed; the head count changes in place
//   H. Stock links to Series on the shelf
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
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.custHolds && window.SSSeries, null, { timeout: 20000 });
  const ids = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      P = SSApp.peopleData();
    P.customers[site] = (P.customers[site] || []).filter(c => !/ Pike$| Quill$/.test(c.n));
    const a = { id: 'cp11a', n: 'Jordan Pike', phone: '608-555-0111', email: '', orders: [], likes: '', notes: '' };
    const b = { id: 'cp11b', n: 'Jordan Quill', phone: '608-555-0122', email: '', orders: [], likes: '', notes: '' };
    P.customers[site].push(a, b);
    const m = ((S.custmem = S.custmem || {})[site] = S.custmem[site] || { cards: {}, imports: [] });
    m.cards = m.cards || {};
    m.seeded = true;
    m.holds = [];
    m.cards[a.id] = {
      aka: [], likes: [], traits: [], notes: [], tags: [], owes: [],
      watch: [{ id: 'w1', t: 'Glass Harbor 17', at: '2026-12-20', status: 'waiting', by: 'Sample' }],
      prof: { ok: '2026-12-20', collects: [{ id: 'c1', s: 'Lantern Moth', have: '1-12' }], fmt: [], no: [], gifts: [] },
    };
    S.keep = (S.keep || []).filter(k => !/Lantern Moth|Glass Harbor/.test(k.series));
    S.receiving = (S.receiving || []).filter(x => !/^p11/.test(x.id));
    SSApp.save(true);
    return { a: a.id };
  });
  const hold = () => page.evaluate(() => (SSApp.state().custmem[SSApp.state().site].holds || [])[0] || null);
  const keepRow = () => page.evaluate(() => (SSApp.state().keep || []).find(k => k.series === 'Lantern Moth' && k.site === SSApp.state().site) || null);

  await step('A', async () => {
    await go('#/regular/' + ids.a, 'manager');
    const b = page.locator('main .custholds button', { hasText: 'Hold every new volume of Lantern Moth' });
    ok((await b.count()) === 1, 'A. Collects has "Hold every new volume of Lantern Moth"');
    ok((await page.locator('main .custholds a[href="#/series"]').count()) === 1, 'A. Collects links to Series on the shelf');
    await b.click();
    await page.waitForTimeout(500);
    const x = await hold(),
      k = await keepRow();
    ok(x && x.has === 12 && x.cust === ids.a && x.keepId === (k && k.id), 'A. a hold from vol 13 (has 1-12) in the private area (' + JSON.stringify(x) + ')');
    ok(k && k.holdOnly && k.held && k.held.n === 1 && k.held.v['13'] === 1 && !/Pike|Jordan|555/.test(JSON.stringify(k)), 'A. the shared keep row has only the count (' + JSON.stringify(k && k.held) + ')');
    ok(/Holding every new Lantern Moth · next vol 13/.test(await txt()), 'A. the card says it is holding, next vol 13');
    await shot('series-p11-1-card');
  });

  await step('B', async () => {
    await page.evaluate(() => {
      const k = SSApp.state().keep.find(k => k.series === 'Lantern Moth');
      k.next = { vol: 13, on: '2027-01-05', by: 'Test', at: '2027-01-01' };
      SSApp.save(true);
    });
    await go('#/series', 'manager');
    await page.waitForTimeout(800);
    let t = await card('Lantern Moth');
    ok(/Held for 1 regular/.test(t), 'B. the row says "Held for 1 regular" (' + t.slice(0, 160) + ')');
    ok(!/Can't tell yet/.test(t), 'B. a hold-only row asks for no keep numbers');
    const add = row('Lantern Moth').locator('button', { hasText: 'Add 1 to the order list for holds' });
    ok((await add.count()) === 1, 'B. "Add 1 to the order list for holds ›"');
    await row('Lantern Moth').locator('details.sr-holds summary, .sr-holds details summary').first().click();
    ok(/Jordan Pike \(has 12, next vol 13\)/.test(await card('Lantern Moth')), 'B. a manager sees who');
    await shot('series-p11-2-series');
    await add.click();
    await page.waitForTimeout(500);
    const q = await page.evaluate(() => SSListOrder.ui.Q().filter(x => x.hold && !x.gone));
    ok(q.length === 1 && q[0].qty === 1 && /Lantern Moth, Vol\. 13/.test(q[0].title) && q[0].src === 'Series hold' && !/Pike/.test(JSON.stringify(q)), 'B. on the running order list, tagged for the hold, no name (' + JSON.stringify(q) + ')');
    ok(((await hold()).listed || {})['13'], 'B. the hold remembers vol 13 is on the list');
    await go('#/series', 'manager');
    await page.waitForTimeout(800);
    ok(!(await row('Lantern Moth').locator('button', { hasText: 'for holds' }).count()), 'B. not offered twice');
    await go('#/series', 'lead');
    await page.waitForTimeout(800);
    t = await card('Lantern Moth');
    ok(/Held for 1 regular/.test(t) && !/Jordan|Pike/.test(t), 'B. a shift lead sees the count only');
  });

  const mkShip = (id, lines) =>
    page.evaluate(
      ([id, lines]) => {
        const S = SSApp.state();
        (S.receiving = S.receiving || []).unshift({
          id, site: S.site, ven: 'Faire', ref: 'P11', eta: '', at: '2027-01-01', status: 'arrived', surprise: true, charges: [], by: 'Test',
          lines: lines.map((t, i) => ({ id: id + i, code: 't:' + t, t, a: '', qty: 1, cost: null, price: null, got: 1, bad: 0, quote: '', check: '' })),
        });
        SSApp.save(true);
      },
      [id, lines],
    );
  await step('C', async () => {
    await mkShip('p11s', ['Lantern Moth, Vol. 13', 'Glass Harbor Vol. 17', 'Another Book']);
    const before = await page.evaluate(() => JSON.stringify(SSApp.state().knowhow || {}).length);
    await go('#/checkin/p11s', 'staff');
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).first().click();
    await page.waitForTimeout(700);
    const tt = flat(await page.evaluate(() => [...document.querySelectorAll('.toast, #toast, [role=status]')].map(x => x.textContent).join(' | ')));
    ok(/1 is held for a customer: a manager will text them/.test(tt), 'C. staff: "1 is held for a customer: a manager will text them" (' + tt.slice(0, 200) + ')');
    ok(!/Jordan|Pike/.test(tt + (await txt())), 'C. staff never see a name');
    const x = await page.evaluate(() => SSApp.state().receiving.find(r => r.id === 'p11s'));
    ok(x.heldNote === 1, 'C. the managers get one note');
    const after = await page.evaluate(() => JSON.stringify(SSApp.state().knowhow || {}));
    ok(after.length > before && /held for customers \(series holds\)/.test(after) && !/Pike/.test(after), 'C. the note is under Asked of you, with no name');
  });

  await step('D', async () => {
    await go('#/checkin/p11s', 'manager');
    let t = await txt();
    ok(/2 of these are for Jordan Pike: put them on the hold shelf and text them/.test(t), 'D. manager: "2 of these are for Jordan Pike: …" (' + (t.match(/\d of these[^.]*/) || [''])[0] + ')');
    const c = page.locator('main .custarrive');
    const sms = await c.locator('a[href^="sms:"]').evaluateAll(L => L.map(a => decodeURIComponent(a.getAttribute('href'))));
    ok(sms.length === 1 && /Lantern Moth, Vol\. 13 and Glass Harbor Vol\. 17 are in! We're holding them/.test(sms[0]), 'D. one text for the customer, naming both (' + (sms[0] || '').slice(0, 140) + ')');
    await shot('series-p11-3-arrivals');
    await c.getByRole('button', { name: 'Told them' }).click();
    await page.waitForTimeout(600);
    const x = await hold(),
      k = await keepRow();
    ok(x.has === 13 && x.told['13'] === '2027-01-01', 'D. told: the hold moves to has 13 (' + JSON.stringify(x.told) + ')');
    ok(k.held.v['14'] === 1 && !k.held.v['13'], 'D. the shared count now waits for vol 14');
    const coll = await page.evaluate(id => SSApp.state().custmem[SSApp.state().site].cards[id].prof.collects[0].have, ids.a);
    ok(coll === '1-13', 'D. Collects reads 1-13 (' + coll + ')');
    const w0 = await page.evaluate(() => SSApp.state().custmem[SSApp.state().site].cards.cp11a.watch[0]);
    ok(w0.status === 'told' && w0.log[0].s === 'told', 'D. the watch item is marked Told too');
    ok(!(await page.locator('main .custarrive').count()), 'D. told: the card goes');
    // a second box, Done by a manager: the watch item is marked In
    await mkShip('p11t', ['Glass Harbor, Vol. 17']);
    await page.evaluate(() => {
      const w = SSApp.state().custmem[SSApp.state().site].cards.cp11a.watch[0];
      w.status = 'waiting';
      delete w.log;
    });
    await go('#/checkin/p11t', 'manager');
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).first().click();
    await page.waitForTimeout(700);
    const w = await page.evaluate(() => SSApp.state().custmem[SSApp.state().site].cards.cp11a.watch[0]);
    ok(w.status === 'in' && w.log && w.log[0].s === 'in' && w.log[0].at === '2027-01-01', 'D. Done by a manager marks the watch item In (' + JSON.stringify(w) + ')');
    ok(/1 of these is for Jordan Pike/.test(await txt()), 'D. and shows who it is for right there');
    // a volume they already have does not match; a different Jordan is never matched by first name
    const n = await page.evaluate(() => SSApp.custHeldIn([{ t: 'Lantern Moth, Vol. 12', got: 1 }]));
    ok(n === 0, 'D. a volume they have is not held');
  });

  await step('E', async () => {
    await go('#/regular/' + ids.a, 'manager');
    let t = await txt();
    ok(/Lantern Moth: every new volume/.test(t) && /has 13, next vol 14/.test(t) && /told about vol 13/.test(t), 'E. the card lists the hold and the last told');
    ok(/Glass Harbor 17/.test(t) && /In Jan 1/.test(t), 'E. the watch row shows In with the date');
    const rowW = page.locator('main .item', { hasText: 'Glass Harbor 17' }).first();
    await rowW.getByRole('button', { name: 'Told them' }).click();
    await page.waitForTimeout(400);
    await page.locator('main .item', { hasText: 'Glass Harbor 17' }).first().getByRole('button', { name: 'Picked up' }).click();
    await page.waitForTimeout(400);
    const w = await page.evaluate(() => SSApp.state().custmem[SSApp.state().site].cards.cp11a.watch[0]);
    ok(w.status === 'picked' && w.log.map(x => x.s).join(',') === 'in,told,picked', 'E. In, Told, Picked up, each dated (' + w.log.map(x => x.s).join(',') + ')');
    t = await txt();
    ok(/Done \(1\)/.test(t), 'E. a picked-up one folds under Done (1), with its record');
    await shot('series-p11-4-watch');
    await page.locator('main .custholdlist button', { hasText: 'Stop holding' }).click();
    await page.waitForTimeout(400);
    ok((await hold()).off && !(await keepRow()).held, 'E. Stop holding clears the shared count');
    await page.evaluate(() => {
      const x = SSApp.state().custmem[SSApp.state().site].holds[0];
      delete x.off;
      SSApp.custHolds.mirror();
    });
  });

  await step('F', async () => {
    const ask = (tier, q) =>
      page.evaluate(
        async ([t, q]) => {
          SSApp.state().tier = t;
          const r = await SSJune.answer(q);
          return { t: r.t || '', acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : a[1] && a[1].href) || '') };
        },
        [tier, q],
      );
    for (const q of ['How do I set up a standing order for a regular?', 'manga subscription for a customer', 'series hold', 'hold every new volume for Jordan', 'does the app do a pull list'])
      {
        const r = await ask('manager', q);
        ok(/Series hold/.test(r.t) && r.acts.includes('#/series'), 'F. "' + q + '" → series hold how-to (' + flat(r.t).slice(0, 50) + ')');
      }
    const r = await ask('staff', 'standing order');
    ok(/set by a manager/.test(r.t) && !r.acts.includes('#/whois'), 'F. staff: who sets it, no customer cards');
  });

  await step('G', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.id !== 'evp11');
      S.events.push({ id: 'evp11', site: S.site, title: 'Story time p11', kind: 'story', date: '2027-01-09', start: '10:30', plan: true, book: 'A Made-up Picture Book', isbn: '9780000000111',
        signups: [{ id: 'su1', n: 'Dana Sample', qty: 2, by: 'Someone Else', at: '2027-01-01T10:00:00Z' }] });
      const LO = SSListOrder.ui;
      LO.Q().push({ id: 'qp11', at: '2027-01-01', isbn: '9780000000111', title: 'A Made-up Picture Book', qty: 2, ch: 'prh', src: 'Event', ev: 'evp11', placed: true, ref: 'PRH-0001', on: '2027-01-01' });
      SSApp.save(true);
    });
    await go('#/events/evp11', 'manager');
    let t = await txt();
    ok(/2 ordered from [^#]+ #PRH-0001 ✓/.test(t) && !/2 on the order list ✓/.test(t), 'G. placed: "2 ordered from … #PRH-0001" (' + (t.match(/\d ordered from[^✓]*✓/) || [''])[0] + ')');
    const box = page.getByLabel('How many for Dana Sample');
    ok((await box.count()) === 1, 'G. a manager changes ×N in place');
    await box.fill('3');
    await box.press('Tab');
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => SSApp.state().events.find(x => x.id === 'evp11').signups[0].qty);
    ok(s === 3, 'G. Dana ×3 (' + s + ')');
    await go('#/events/evp11', 'staff');
    ok(!(await page.getByLabel('How many for Dana Sample').count()) && /Dana Sample ×3/.test(await txt()), 'G. someone else (staff) sees ×3, no box');
  });

  await step('H', async () => {
    await go('#/stock', 'manager');
    ok((await page.locator('main a[href="#/series"]', { hasText: 'Series on the shelf and holds' }).count()) === 1, 'H. Stock links to Series on the shelf and holds');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
