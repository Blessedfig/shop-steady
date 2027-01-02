// Run: node tests/glance-test.js [screenshot folder]
// Everything at a glance (#/glance):
//   A. readers: an Airbnb "Reservation confirmed" email becomes a stay (code, dates, unit, payout); a cancellation marks
//      it; PRH's "requires prepayment ... will cancel on 12/14/2026" becomes a payment problem with its cancel date,
//      phone and books. Fixtures are made-up copies of the real layouts (no real names, codes or account numbers).
//   B. in the demo app: the owner sees Needs you now / Today / This week, a new booking with "Got it", the box that came
//      in for a customer with "Text <name>", "Did we order it?" finds an order, Today shows the one-line link, and
//      Front desk can't open it
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), FX = path.join(__dirname, 'fixtures', 'glance');
const OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const fx = n => fs.readFileSync(path.join(FX, n), 'utf8');

// ---------- A: without a browser ----------
const state = { site: 's1', tier: 'owner', upkeep: { s1: { units: ['Unit C', 'Unit B', 'Unit A'] } } };
const iso = d => d.toISOString().slice(0, 10);
const A = { state: () => state, isoDay: iso, dayOf: t => (!t ? '' : /^\d{4}-\d\d-\d\d$/.test(t) ? t : iso(new Date(t))), addDays: (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); },
  uid: (() => { let i = 0; return () => 'id' + (++i); })(), me: () => 'Tester', save: () => {}, route: () => {}, h: () => ({}), head: () => ({}), toast: () => {}, fmtDate: d => d,
  register: () => {}, D: { BUSINESS_TYPES: {} }, demo: true, homeHooks: [], ownerHooks: [], VIEWS: {}, viewOn: () => true, site: () => ({ name: 'Test' }) };
const ctx = { window: { SSApp: A }, document: { addEventListener: () => {} }, Promise, decodeURIComponent, console, Date, Set, Object, Array, String, Math, JSON, RegExp, Number, isFinite, Infinity, encodeURIComponent };
ctx.window.window = ctx.window; ctx.SSApp = A;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'glance.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'allin.js'), 'utf8'), ctx);
const G = ctx.window.SSGlance, X = ctx.window.SSAllIn;
ok(!!G && !!X, 'glance.js and allin.js load');
let b = G.readBooking(fx('airbnb-confirmed.txt'), { at: '2026-12-09T15:00:00Z', from: 'automated@airbnb.com', subject: 'Reservation confirmed - Pat Example arrives Dec 18' });
ok(b.length === 1 && b[0].code === 'HMTEST1234' && b[0].checkIn === '2026-12-18' && b[0].checkOut === '2026-12-21' && b[0].nights === 3, 'Airbnb booking: code, Dec 18 to Dec 21, 3 nights (' + JSON.stringify(b[0] && [b[0].code, b[0].checkIn, b[0].checkOut]) + ')');
ok(b[0] && b[0].guest === 'Pat Example' && b[0].payout === 295.75 && /2 adults/.test(b[0].guests) && b[0].inAt === '3:00 PM' && b[0].outAt === '11:00 AM', 'Guest, payout $295.75, 2 adults, check-in 3 PM, check-out 11 AM');
ok(b[0] && b[0].key === 'airbnb|stay|HMTEST1234|', 'Keyed like the Airbnb CSV import, so the CSV later fills in the money instead of adding it twice');
const late = G.readBooking(fx('airbnb-confirmed.txt').replace(/Dec 18/g, 'Jan 2').replace(/Dec 21/g, 'Jan 5'), { at: '2026-12-20', from: 'automated@airbnb.com', subject: 'Reservation confirmed - Pat Example arrives Jan 2' });
ok(late[0] && late[0].checkIn === '2027-01-02' && late[0].checkOut === '2027-01-05', 'A January stay booked in December lands in next year');
ok(G.addBookings(b) === 1 && G.addBookings(b) === 0, 'The same booking email twice adds one stay');
ok(state.stays.s1.inc[0].unit === 'Unit A' && state.stays.s1.inc[0].seen === false, 'Matched to Unit A by the listing name, and marked new');
G.addBookings(G.readBooking('CONFIRMATION CODE HMTEST1234 canceled', { at: '2026-12-10', from: 'automated@airbnb.com', subject: 'Reservation canceled: HMTEST1234' }));
ok(state.stays.s1.inc[0].cancelled === '2026-12-10', 'A cancellation email marks that stay cancelled');
ok(G.readBooking('Earn $105 when you refer a host', { from: 'automated@airbnb.com', subject: 'Refer a host, earn cash' }).length === 0, 'Airbnb newsletters read as nothing');
const p = X.readNotices(fx('prh-prepay.txt'));
ok(p.length === 1 && p[0].kind === 'payment' && p[0].order === '1234567' && p[0].cancelOn === '2026-12-14', 'PRH prepayment: order 1234567 cancels Dec 14 unless paid');
ok(p[0] && p[0].phone === '800-733-3000' && p[0].lines.length === 2 && p[0].lines[1].qty === 3, 'It keeps the phone number and the 2 titles (Kiki x3)');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const br = await chromium.launch();
  const mk = async vp => {
    const c = await br.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
      const f = path.join(ROOT, q); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await c.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text()); });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && window.SSGlance && window.SSAllIn && document.querySelector('main .view'));
    await page.evaluate(([prh, air]) => {
      const S = SSApp.state(), t0 = SSApp.isoDay(new Date()), d = n => SSApp.addDays(t0, n);
      S.tier = 'owner'; if (window.SSRamp) SSRamp.setMode('expert');
      // a vendor that cancels unless paid, a box that came in with a customer's special order in it, one on the way
      SSAllIn.addNotices(SSAllIn.readNotices(prh), 'test');
      const cust = ((S.people = S.people || {}).customers = S.people.customers || {})[S.site] = (S.people.customers[S.site] || []);
      cust.push({ id: 'c-test', n: 'Rosa Lindqvist', phone: '715-555-0142', orders: [{ id: 'o-test', item: 'Frieren: Beyond Journey\'s End, Vol. 13', status: 'Ordered', at: d(-6) }] });
      SSAllIn.addNotices([{ kind: 'order', ven: 'Faire', order: 'FTEST00001', date: d(-6), lines: [{ code: 't:frieren-beyond-journey-s-end-vol-13', t: 'Frieren: Beyond Journey\'s End, Vol. 13', qty: 1 }, { code: 't:spy-family-vol-14', t: 'Spy x Family, Vol. 14', qty: 2 }] },
        { kind: 'ship', ven: 'Faire', order: 'FTEST00001', date: d(-3), deliveredOn: d(0), handled: { at: 'x' }, lines: [{ code: 't:frieren-beyond-journey-s-end-vol-13', t: 'Frieren: Beyond Journey\'s End, Vol. 13', qty: 1 }, { code: 't:spy-family-vol-14', t: 'Spy x Family, Vol. 14', qty: 2 }] },
        { kind: 'ship', ven: 'Amazon', order: '114-0000000-0000001', date: d(-1), lines: [{ code: 't:dungeon-meshi-vol-1', t: 'Delicious in Dungeon, Vol. 1', qty: 1 }] }], 'test');
      // rooms: a new booking, a guest arriving today, one later this week
      SSGlance.addBookings(SSGlance.readBooking(air.replace(/Dec 18/g, new Date(d(9) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))
        .replace(/Dec 21/g, new Date(d(12) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })), { at: t0, from: 'automated@airbnb.com', subject: 'Reservation confirmed - Pat Example arrives soon' }));
      const st = S.stays[S.site];
      st.inc.push({ id: 's2', src: 'airbnb', kind: 'stay', code: 'HMTEST0002', guest: 'Morgan Reyes', unit: 'Unit B', checkIn: t0, checkOut: d(2), nights: 2, inAt: '3:00 PM', seen: true },
        { id: 's3', src: 'vrbo', kind: 'stay', code: 'V-TEST-3', guest: 'Lee Park', unit: 'Unit C', checkIn: d(4), checkOut: d(7), nights: 3, seen: true });
      SSApp.save(true); location.hash = '#/glance';
    }, [fx('prh-prepay.txt'), fx('airbnb-confirmed.txt')]);
    await page.waitForTimeout(500);
    return page;
  };
  const page = await mk({ width: 390, height: 844 });
  const txt = () => page.textContent('main');
  const t = await txt();
  ok(/Everything at a glance/.test(t) && /Needs you now/.test(t) && /This week/.test(t), 'Owner sees Needs you now, Today and This week');
  ok(/Penguin Random House order 1234567: pay by/.test(t) && /Call 800-733-3000/.test(t), 'The PRH cancel date leads, with a Call button');
  ok(/New booking: Pat in Unit A/.test(t), 'A new booking shows in Needs you now');
  ok(/Frieren.*is in for Rosa Lindqvist/.test(t) && await page.locator('a[href^="sms:"]:has-text("Text Rosa")').count() === 1, 'Which box is whose: Frieren is in for Rosa, with a Text Rosa button');
  ok(/Morgan arrives at Unit B today/.test(t) && /Lee arrives at Unit C/.test(t), 'Guests arriving today and this week');
  ok(/1 box on the way/.test(t), 'A box on the way shows under This week');
  // Wave 5 (council r123 #11): the Airbnb line shows only where rentals (Rental money) are on
  const rentals = await page.evaluate(() => !!(SSApp.VIEWS.stays && SSApp.viewOn('stays')));
  ok(/Runs by itself/.test(t) && /Vendor emails/.test(t) && /Room bookings from Airbnb emails/.test(t) === rentals, 'Runs by itself lists what the app reads on its own (Airbnb only with rentals on: ' + rentals + ')');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'glance-1-top-phone.png') });
  if (OUT) await page.screenshot({ path: path.join(OUT, 'glance-2-full-phone.png'), fullPage: true });
  await page.fill('input[aria-label^="Did we order it"]', 'spy family'); await page.waitForTimeout(150);
  const s = await page.textContent('section[aria-label="Did we order it?"]');
  ok(/Yes: Spy x Family, Vol\. 14 ×2/.test(s) && /from Faire/.test(s), 'Did we order Spy x Family? Yes, 2 from Faire (' + s.slice(0, 160) + ')');
  if (OUT) await page.locator('section[aria-label="Did we order it?"]').screenshot({ path: path.join(OUT, 'glance-3-did-we-order-phone.png') });
  await page.click('button:has-text("Got it")'); await page.waitForTimeout(250);
  ok(!/New booking: Pat/.test(await txt()), '"Got it" moves the new booking off Needs you now');
  // a store past "Start here" (a brand-new store's Today shows only Connect Shopify, Dec 9)
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = S.setup[S.site] || {}; S.setup[S.site].quick = { step: 5, done: true }; SSApp.save(true); location.hash = '#/home'; }); await page.waitForTimeout(3500);
  ok(await page.locator('a.gltoday').count() === 1 && /need.* you now/.test(await page.textContent('a.gltoday')), 'Today has the one-line Everything at a glance link with what is waiting');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'glance-4-today-link-phone.png') });
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); location.hash = '#/glance'; }); await page.waitForTimeout(300);
  ok(!/Penguin Random House order/.test(await txt()), 'Front desk staff don\'t see it');
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT){ const d = await mk({ width: 1280, height: 900 }); await d.screenshot({ path: path.join(OUT, 'glance-5-desktop.png'), fullPage: true }); }
  await br.close(); done();
})().catch(e => { console.error(e); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
