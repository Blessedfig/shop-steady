// Run: node tests/recv-p12-test.js [screenshot folder]
// Pass 12 (bot p26, manager with a manga regular): the box that never reached the hold.
// app/receive.js, allin.js, custmem.js, notes.js, handoff.js, june.js, events.js, series.js.
// Demo app, clock pinned to Fri Jan 1 2027, 11 AM (CI is UTC). Made-up series, made-up names, 555 numbers.
//   A. Receiving (typed code + title, "Not on the order"), Check in shipment as a manager: a Done step with
//      "1 of these is for …"; Told them moves the hold on
//   B. the same as a shift lead: a count only, no name, one note to the managers
//   C. a placed order: Receiving offers it and fills in its lines; the same order number typed fills them too
//   D. Orders all in?: a same-day order is "Ordered, waiting", not backordered; once checked in it leaves the list
//   E. a watch item's It's in / Picked up moves the series hold on
//   F. a new hold line on the order list goes to a vendor whose account is open
//   G. Notes "For the owner" (manager: the owner's Today; lead: Asked of you); Ask the app "leave the owner a note"
//   H. small: Collects add toast, "Told Jordan", sign-up total follows typing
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
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const toasts = async () => flat(await page.evaluate(() => [...document.querySelectorAll('.toast, #toast')].map(x => x.textContent).join(' | ')));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.custHolds && window.SSAllIn && window.SSListOrder && SSListOrder.ui, null, { timeout: 30000 });
  const ids = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      P = SSApp.peopleData();
    P.customers[site] = (P.customers[site] || []).filter(c => !/ Pike$/.test(c.n));
    const a = { id: 'cp12a', n: 'Jordan Pike', phone: '608-555-0111', email: '', orders: [], likes: '', notes: '' };
    P.customers[site].push(a);
    const m = ((S.custmem = S.custmem || {})[site] = S.custmem[site] || { cards: {}, imports: [] });
    m.cards = m.cards || {};
    m.seeded = true;
    m.holds = [];
    m.cards[a.id] = {
      aka: [], likes: [], traits: [], notes: [], tags: [], owes: [], watch: [],
      prof: { ok: '2026-12-20', collects: [{ id: 'c1', s: 'Lantern Moth', have: '1-12' }], fmt: [], no: [], gifts: [] },
    };
    S.keep = (S.keep || []).filter(k => !/Lantern Moth/.test(k.series));
    S.receiving = (S.receiving || []).filter(x => !/Lantern|^p12/.test(JSON.stringify(x.lines || [])) && !/^p12/.test(x.id));
    S.arrivals = (S.arrivals || []).filter(n => !/^P12-/.test(n.order || ''));
    SSApp.custHolds.add(a.id, 'Lantern Moth', 12);
    SSApp.save(true);
    return { a: a.id };
  });
  const hold = () => page.evaluate(() => (SSApp.state().custmem[SSApp.state().site].holds || []).find(x => x.series === 'Lantern Moth') || null);

  await step('A', async () => {
    await go('#/receiving', 'manager');
    const f = page.locator('main form', { hasText: 'New shipment' });
    await f.locator('input[name=ven]').fill('Publisher direct');
    await f.locator('input[name=ref]').fill('P12-TYPED');
    await f.getByRole('button', { name: 'Start' }).click();
    await page.waitForTimeout(800);
    const sc = page.getByPlaceholder('Scan or type each item as you unpack, then Enter');
    await sc.fill('LANTERNMOTH13');
    await sc.press('Enter');
    await page.waitForTimeout(500);
    ok(/Not on the order/.test(await txt()), 'A. a typed code comes in as "Not on the order"');
    const ti = page.locator('main input.rcvtitle').first();
    await ti.fill('Lantern Moth, Vol. 13');
    await ti.press('Tab');
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Check in shipment' }).click();
    await page.waitForTimeout(300);
    const tt = await toasts();
    ok(/Checked in\. 1 for customers: see the top/.test(tt), 'A. the toast says one is for a customer (' + tt.slice(0, 120) + ')');
    await page.waitForTimeout(600);
    const t = await txt();
    ok(/✓ Done: 1 good copy checked in/.test(t), 'A. the shipment ends on a Done step');
    ok(/1 of these is for Jordan Pike: put it on the hold shelf and text them/.test(t), 'A. "1 of these is for Jordan Pike" (' + (t.match(/\d of these[^.]*/) || [''])[0] + ')');
    const done = await page.evaluate(() => {
      const main = document.querySelector('main');
      const d = main.querySelector('.rcvdone'),
        l = [...main.querySelectorAll('h2')].find(x => x.textContent === 'Lines');
      return !!d && !!l && !!(d.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    ok(done, 'A. the Done step is above the lines');
    await shot('recv-p12-1-done');
    await page.locator('main .custarrive').getByRole('button', { name: 'Told them' }).click();
    await page.waitForTimeout(300);
    ok(/Told Jordan/.test(await toasts()), 'A./H. the toast reads "Told Jordan"');
    await page.waitForTimeout(500);
    const x = await hold();
    ok(x.has === 13 && x.told['13'] === '2027-01-01', 'A. told: the hold moves to has 13 (' + JSON.stringify({ has: x.has, told: x.told }) + ')');
    ok(!(await page.locator('main .custarrive').count()), 'A. told: the card goes');
  });

  await step('B', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.receiving.unshift({ id: 'p12lead', site: S.site, ven: 'Faire', ref: 'P12-L', eta: '', at: '2027-01-01', status: 'arrived', charges: [], by: 'Test',
        lines: [{ id: 'p12l1', code: 't:lm14', t: 'Lantern Moth Vol. 14', a: '', qty: 0, cost: null, price: null, got: 1, bad: 0, quote: '', check: 'Not on the order' }] });
      SSApp.save(true);
    });
    const before = await page.evaluate(() => JSON.stringify(SSApp.state().knowhow || {}).length);
    await go('#/shipment/p12lead', 'lead');
    await page.getByRole('button', { name: 'Check in shipment' }).click();
    await page.waitForTimeout(300);
    const tt = await toasts();
    ok(/1 is held for a customer: a manager will text them/.test(tt), 'B. lead: the toast has the count (' + tt.slice(0, 120) + ')');
    await page.waitForTimeout(600);
    const t = await txt();
    ok(/1 is held for a customer: a manager will text them\. Set it aside for the hold shelf/.test(t), 'B. lead: the Done step has the count');
    ok(!/Jordan|Pike|555/.test(t + tt), 'B. lead: never a name');
    const x = await page.evaluate(() => SSApp.state().receiving.find(r => r.id === 'p12lead'));
    const after = await page.evaluate(() => JSON.stringify(SSApp.state().knowhow || {}));
    ok(x.heldNote === 1 && after.length > before && /held for customers \(series holds\)/.test(after) && !/Pike/.test(after), 'B. the managers get one note, with no name');
    await go('#/shipment/p12lead', 'manager');
    ok(/1 of these is for Jordan Pike/.test(await txt()), 'B. a manager opening it sees who');
  });

  await step('C', async () => {
    await page.evaluate(() => {
      SSAllIn.addNotices([{ kind: 'order', ven: 'Faire', order: 'P12-ORD', po: '', date: '2027-01-01', lines: [{ code: 't:lantern moth, vol. 15', t: 'Lantern Moth, Vol. 15', qty: 2 }] }], 'list');
      SSAllIn.addNotices([{ kind: 'order', ven: 'Faire', order: 'P12-TWO', po: '', date: '2027-01-01', lines: [{ code: '9780000000222', t: 'A Made-up Novel', qty: 1 }] }], 'list');
    });
    await go('#/receiving', 'manager');
    const card = page.locator('main .rcvorders');
    ok((await card.count()) === 1 && /A box from an order you placed\?/.test(await card.innerText()), 'C. Receiving offers the placed orders');
    ok(/Faire · #P12-ORD/.test(flat(await card.innerText())) && /2 books: Lantern Moth, Vol\. 15/.test(flat(await card.innerText())), 'C. the order, its number and books');
    await shot('recv-p12-2-orders');
    await card.locator('.item', { hasText: 'P12-ORD' }).getByRole('button', { name: 'Check in this order' }).click();
    await page.waitForTimeout(800);
    const x = await page.evaluate(() => SSApp.state().receiving[0]);
    ok(x.ref === 'P12-ORD' && x.lines.length === 1 && x.lines[0].qty === 2 && x.fromArrival, 'C. the check-in starts with its lines (' + JSON.stringify(x.lines.map(l => [l.t, l.qty])) + ')');
    // a code typed, then its title: joins the order's line (no ISBN on it), so it is "on the order"
    const sc = page.getByPlaceholder('Scan or type each item as you unpack, then Enter');
    await sc.fill('LM15');
    await sc.press('Enter');
    await page.waitForTimeout(400);
    const ti = page.locator('main input.rcvtitle').first();
    await ti.fill('Lantern Moth Vol 15');
    await ti.press('Tab');
    await page.waitForTimeout(800);
    const y = await page.evaluate(id => SSApp.state().receiving.find(r => r.id === id), x.id);
    ok(y.lines.length === 1 && y.lines[0].got === 1 && y.lines[0].qty === 2 && y.lines[0].code === 'LM15', 'C. the typed line joins the order line (' + JSON.stringify(y.lines.map(l => [l.code, l.qty, l.got])) + ')');
    // the other order: its number typed in New shipment fills in its lines
    await go('#/receiving', 'manager');
    const f = page.locator('main form', { hasText: 'New shipment' });
    await f.locator('input[name=ven]').fill('Faire');
    await f.locator('input[name=ref]').fill('p12-two');
    await f.getByRole('button', { name: 'Start' }).click();
    await page.waitForTimeout(300);
    ok(/That is order P12-TWO: filled in 1 line\./.test(await toasts()), 'C. the same order number typed: "That is order P12-TWO"');
    await page.waitForTimeout(600);
    const z = await page.evaluate(() => SSApp.state().receiving[0]);
    ok(z.ref === 'P12-TWO' && z.lines[0] && z.lines[0].qty === 1 && z.lines[0].code === '9780000000222', 'C. its lines are filled in');
    // a shipment typed earlier with that order number: "Fill in what was ordered"
    await page.evaluate(() => {
      const S = SSApp.state();
      S.receiving = S.receiving.filter(r => r.ref !== 'P12-TWO');
      S.receiving.unshift({ id: 'p12fill', site: S.site, ven: 'Faire', ref: 'P12-TWO', eta: '', at: '2027-01-01', status: 'ordered', lines: [], charges: [], by: 'Test' });
      SSApp.save(true);
    });
    await go('#/shipment/p12fill', 'manager');
    ok(/This is order P12-TWO from Faire/.test(await txt()), 'C. a hand-typed shipment with the number: "This is order P12-TWO"');
    await page.getByRole('button', { name: 'Fill in what was ordered' }).click();
    await page.waitForTimeout(600);
    const w = await page.evaluate(() => SSApp.state().receiving.find(r => r.id === 'p12fill'));
    ok(w.lines.length === 1 && w.lines[0].qty === 1, 'C. Fill in adds the ordered line');
  });

  await step('D', async () => {
    let r = await page.evaluate(() => {
      const k = SSAllIn.check();
      return { wait: k.waiting.filter(b => /^P12-/.test(b.g.order)).map(b => b.g.order + ':' + b.lead), late: k.late.filter(b => /^P12-/.test(b.g.order)).length };
    });
    ok(r.wait.includes('P12-ORD:12') && r.late === 0, 'D. same-day orders are waiting, not late (' + JSON.stringify(r) + ')');
    await go('#/allin', 'manager');
    let t = await txt();
    ok(/Ordered, waiting/.test(t) && !/Backordered/.test(t), 'D. "Ordered, waiting", not "Backordered"');
    await page.locator('main details.aiwait summary').click();
    ok(/usually about 12 days/.test(await txt()), "D. the vendor's usual days");
    await shot('recv-p12-3-allin');
    // finish the P12-ORD check-in with both copies: the order leaves the list
    await page.evaluate(() => {
      const x = SSApp.state().receiving.find(r => r.ref === 'P12-ORD');
      x.lines[0].got = 2;
      SSApp.save(true);
    });
    await go('#/shipment/' + (await page.evaluate(() => SSApp.state().receiving.find(r => r.ref === 'P12-ORD').id)), 'manager');
    await page.getByRole('button', { name: 'Check in shipment' }).click();
    await page.waitForTimeout(800);
    r = await page.evaluate(() => {
      const k = SSAllIn.check();
      return { back: k.back.filter(b => b.g.order === 'P12-ORD').length, allin: k.allin.some(g => g.order === 'P12-ORD'), open: SSAllIn.openOrders().some(o => o.ref === 'P12-ORD') };
    });
    ok(r.back === 0 && r.allin && !r.open, 'D. checked in: the order is all in, not offered again (' + JSON.stringify(r) + ')');
    // 20 days later: late
    const late = await page.evaluate(() => {
      const n = SSApp.state().arrivals.find(x => x.order === 'P12-TWO');
      n.date = '2026-12-01';
      const k = SSAllIn.check();
      n.date = '2027-01-01';
      return k.late.some(b => b.g.order === 'P12-TWO');
    });
    ok(late, 'D. past the usual days it shows as late');
  });

  await step('E', async () => {
    await page.evaluate(id => {
      const S = SSApp.state(),
        k = S.custmem[S.site].cards[id];
      k.watch = [{ id: 'w12', t: 'Lantern Moth 14', at: '2026-12-30', status: 'waiting', by: 'Sample' }];
      SSApp.save(true);
    }, ids.a);
    await go('#/regular/' + ids.a, 'manager');
    const row = () => page.locator('main .item', { hasText: 'Lantern Moth 14' }).first();
    await row().getByRole('button', { name: "It's in" }).click();
    await page.waitForTimeout(300);
    ok(/hold moves on to vol 15/.test(await toasts()), 'E. the toast says the hold moves on');
    await page.waitForTimeout(500);
    let x = await hold();
    ok(x.has === 14 && !(x.told || {})['14'], "E. It's in: the hold has 14, not marked told (" + x.has + ')');
    ok(/has 14, next vol 15/.test(await txt()), 'E. the card says next vol 15');
    const coll = await page.evaluate(id => SSApp.state().custmem[SSApp.state().site].cards[id].prof.collects[0].have, ids.a);
    ok(coll === '1-14', 'E. Collects reads 1-14 (' + coll + ')');
    // Picked up on a later volume, straight from waiting after Told
    await page.evaluate(id => {
      const S = SSApp.state();
      S.custmem[S.site].cards[id].watch.push({ id: 'w13', t: 'Lantern Moth, Vol. 15', at: '2026-12-30', status: 'in', by: 'Sample' });
      SSApp.save(true);
    }, ids.a);
    await go('#/regular/' + ids.a, 'manager');
    await page.locator('main .item', { hasText: 'Lantern Moth, Vol. 15' }).first().getByRole('button', { name: 'Picked up' }).click();
    await page.waitForTimeout(600);
    x = await hold();
    ok(x.has === 15, 'E. Picked up: the hold has 15 (' + x.has + ')');
  });

  await step('F', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        k = S.keep.find(k => k.series === 'Lantern Moth');
      k.next = { vol: 16, on: '2027-01-05', by: 'Test', at: '2027-01-01' };
      SSListOrder.ui.Q().forEach(q => {
        if (/Lantern Moth/.test(q.title)) q.gone = true;
      });
      SSApp.save(true);
    });
    await go('#/series', 'manager');
    await page.waitForTimeout(600);
    const add = page.locator('main .sr-row', { has: page.locator('h3', { hasText: 'Lantern Moth' }) }).first().locator('button', { hasText: 'to the order list for holds' });
    await add.click();
    await page.waitForTimeout(500);
    const q = await page.evaluate(() => {
      const it = SSListOrder.ui.Q().find(x => x.hold && !x.gone && /Lantern Moth, Vol\. 16/.test(x.title));
      return it ? { ch: it.ch, open: SSListOrder.ui.chan(it.ch).open } : null;
    });
    ok(q && q.open && q.ch !== 'bookazine', 'F. the hold line goes to an open vendor (' + JSON.stringify(q) + ')');
  });

  await step('G', async () => {
    const save = async (tier, words) => {
      await go('#/notes', tier);
      await page.locator('main textarea[name=text]').fill(words);
      const box = page.locator('main .toowner input');
      ok((await box.count()) === 1, 'G. ' + tier + ': "For the owner" is next to the next-shift choice');
      await box.check();
      await page.getByRole('button', { name: 'Save note' }).click();
      await page.waitForTimeout(300);
      return toasts();
    };
    let tt = await save('manager', 'P12 summary: story time planned, holds set.');
    ok(/The owner sees it too/.test(tt), 'G. manager: the toast says the owner sees it');
    const sn = await page.evaluate(() => (SSApp.state().staffnotes || []).find(x => x.kind === 'owner' && /P12 summary/.test(x.text || '')));
    ok(sn && sn.log && /From the shift log: P12 summary/.test(sn.text), 'G. manager: an owner-only note (' + JSON.stringify(sn && sn.text) + ')');
    await go('#/home', 'owner');
    ok(/P12 summary/.test(await txt()), "G. it shows on the owner's Today");
    await go('#/notes', 'owner');
    ok(!(await page.locator('main .toowner').count()), 'G. the owner has no "For the owner" box');
    tt = await save('lead', 'P12 lead note: the back door sticks.');
    const kh = await page.evaluate(() => JSON.stringify(SSApp.state().knowhow || {}));
    ok(/FYI: P12 lead note/.test(kh), 'G. lead: goes to the owner as FYI (Asked of you)');
    const r = await page.evaluate(async () => {
      SSApp.state().tier = 'manager';
      const a = await SSJune.answer('leave the owner a note');
      return { t: a.t || '', acts: (a.acts || []).map(x => x[1]) };
    });
    ok(/For the owner/.test(r.t) && r.acts.includes('#/notes'), 'G. Ask the app "leave the owner a note" points to Notes (' + flat(r.t).slice(0, 60) + ')');
  });

  await step('H', async () => {
    await go('#/regular/' + ids.a, 'manager');
    await page.getByLabel('Series they collect').fill('Glass Harbor');
    await page.getByLabel('Volumes they have').fill('1-3');
    await page.locator('main .quickjot', { has: page.getByLabel('Series they collect') }).getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(300);
    ok(/Added to Collects: Glass Harbor/.test(await toasts()), 'H. Collects add shows a confirmation');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.id !== 'evp12');
      S.events.push({ id: 'evp12', site: S.site, title: 'Story time p12', kind: 'story', date: '2027-01-09', start: '10:30', plan: true,
        signups: [{ id: 'su1', n: 'Dana Sample', qty: 2, by: 'Someone Else', at: '2027-01-01T10:00:00Z' }, { id: 'su2', n: 'Tom Sample', qty: 3, by: 'Someone Else', at: '2027-01-01T10:00:00Z' }] });
      SSApp.save(true);
    });
    await go('#/events/evp12', 'manager');
    ok(/5 people/.test(flat(await page.locator('main .evcount').innerText())), 'H. 5 signed up');
    await page.getByLabel('How many for Tom Sample').fill('4');
    await page.waitForTimeout(200);
    ok(/6 people/.test(flat(await page.locator('main .evcount').innerText())), 'H. the total follows the typing (6) before leaving the box');
    await page.getByLabel('How many for Tom Sample').press('Tab');
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => SSApp.state().events.find(x => x.id === 'evp12').signups[1].qty);
    ok(s === 4, 'H. and it saves on leaving the box (' + s + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
