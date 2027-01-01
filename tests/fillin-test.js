// Run: node tests/fillin-test.js [screenshot folder]
// Empty screens that explain and fill themselves (Christian, Dec 9 2026: the weekly summary showed only $0.00, "How do
// I populate this page?", "a guide to why it's even a section", and Stock listed "Sample Novel" in his real store).
//   A. the demo's made-up records are taken out of a real store's data (SSApp.scrubSamples), real ones stay
//   B. a real store with nothing connected: Weekly summary says what fills it, no table of $0.00, the example sits
//      behind a labelled tap, and "Why the weekly summary is here" is on the screen; Stock says what fills it
//   C. in the demo the summary still shows its table, with the why card
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const f = path.join(ROOT, q); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const page = await c.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.fillIn && document.querySelector('main .view'));
  const shot = async n => { if (OUT) await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }); };
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(900); return page.locator('main').innerText(); };

  // A
  const r = await page.evaluate(() => {
    const st = { inv: { main: [{ isbn: '9780000000101', t: 'Sample Novel' }, { isbn: '', sku: 'GIFT-MUG-01', t: 'Sample mug' }, { isbn: '9781974709939', t: 'Chainsaw Man, Vol. 1', have: 3 }] },
      exp: [{ site: 'main', amt: 1800, note: 'Sample' }, { site: 'main', amt: 89, note: 'Phone bill' }, { site: 'main', amt: 40, note: 'Towels (sample)' }],
      shifts: { team: { main: [{ n: 'Alex (sample)', tier: 'staff' }, { n: 'Christian', tier: 'owner' }] }, punches: { main: [{ who: 'Alex', via: 'sample' }] } },
      people: { customers: { main: [{ n: 'Pat', notes: [{ t: 'likes manga (sample)' }, { t: 'real note' }] }] } } };
    const n = SSApp.scrubSamples(st);
    return { n, inv: st.inv.main.map(x => x.t), exp: st.exp.map(x => x.note), team: st.shifts.team.main.map(x => x.n), punches: st.shifts.punches.main.length,
      cust: st.people.customers.main.length, notes: st.people.customers.main[0].notes.map(x => x.t) };
  });
  ok(r.inv.join() === 'Chainsaw Man, Vol. 1', 'sample stock removed, real book kept (' + r.inv.join(' | ') + ')');
  ok(r.exp.join() === 'Phone bill', 'sample expenses removed, real one kept');
  ok(r.team.join() === 'Christian' && r.punches === 0, 'sample team and punches removed');
  ok(r.cust === 1 && r.notes.join() === 'real note', 'a real customer stays; only the sample note on it goes');

  // C: demo first (before), the summary table with the why card on top
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });
  let t = await go('#/week');
  ok(/Why this screen/.test(t), 'demo: why row on Weekly summary (at the foot since anchor 6)');
  ok(/Gross margin/.test(t) && /Labor as % of sales/.test(t), 'demo: the table still shows');

  // B: a real store, signed in, nothing connected yet
  await page.evaluate(() => {
    const A = SSApp, S = A.state(), q = { select: () => q, gte: () => q, lt: () => q, eq: () => q, in: () => q, is: () => q, neq: () => q, not: () => q, or: () => q, order: () => q, range: () => Promise.resolve({ data: [] }), maybeSingle: () => Promise.resolve({ data: null }), single: () => Promise.resolve({ data: null }), limit: () => Promise.resolve({ data: [] }), then: (f, g) => Promise.resolve({ data: [] }).then(f, g) };
    A.demo = false; A.myRole = 'owner';
    A.sb = { from: () => q, rpc: async n => (n === 'shopify_status' ? { data: { connected: false } } : { data: null }), functions: { invoke: async () => ({ data: {} }) } };
    S.exp = []; S.inv = { main: [] }; if (S.shifts){ S.shifts.punches = {}; S.shifts.team = { main: [{ id: 'me', n: 'Christian', tier: 'owner' }] }; }
    A.fillIn.reset(); A.save(true);
  });
  await go('#/home'); t = await go('#/week');
  ok(/Nothing to add up for this week yet/.test(t), 'real store: plain empty state instead of zeros');
  ok(!/\$0\.00/.test(t), 'real store: no $0.00 anywhere on the weekly summary');
  ok(/Connect Shopify/.test(t) && /Add an expense/.test(t), 'real store: buttons to connect Shopify and add an expense');
  ok(/Why this screen/.test(t), 'real store: why row on the screen');
  await page.evaluate(() => { document.querySelectorAll('details.whyfoot').forEach(d => d.open = true); });
  t = await page.locator('main').innerText();
  ok(/What fills this screen/.test(t) && /Not yet/.test(t) && /Not needed/.test(t), 'real store: sources listed; labor "Not needed" while it is just the owner');
  ok(/See an example week/.test(t) && /Example, not your store/.test(t), 'real store: the example only behind a labelled tap');
  await page.evaluate(() => { document.querySelectorAll('details.fillwhy, details.fillwhy-mini').forEach(d => d.open = true); });
  t = await page.locator('main').innerText();
  ok(/46\.6%/.test(t) && /24%/.test(t), 'why card: what good looks like, with the ABA numbers');
  await shot('week-after');
  t = await go('#/inventory');
  ok(/What fills this screen/.test(t) && /Connect Shopify/.test(t), 'Stock: says what fills it, with Connect Shopify');
  ok(!/Sample Novel|Little Women|Northwoods|Sample data/.test(t) && /No stock in the app yet/.test(t) && !/\$0\.00/.test(t), 'Stock: no sample rows, no sample text, no zeros in a real store');
  await shot('stock-after');
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
