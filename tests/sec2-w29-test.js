// Run: node tests/sec2-w29-test.js [screenshot folder]
// Round 29 security fixes (Dec 27, read of v401), in the demo, two clerks on one store tablet:
//   1. Recent changes: a time clock fix names ONE row (the closest in time), keeps the area's label first
//      ("Schedule and clock changed: fixed Sam's clock-out Dec 26"), and every row shows the database's time.
//   2. After a lock, the next person saw what the last one typed on "A book we don't have" (customer name and phone too),
//      Listen for an order, One-off item, Talk it through, Old and rare books and Where is it?, and Today showed
//      "Unfinished order: … for …". Now a lock clears them (and so does another tap-in with no lock between). An order
//      left with a deposit stays for the store: "Unfinished order started by Kay", never the customer's name or phone.
//   3. Quick start's helper PIN is cleared on a lock (already in v401; checked here).
//   4. "Show my pay" stays open across a redraw; a lock closes it.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); };

// ---------- source checks ----------
const src = f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8');
ok(/stamp\(r\.at\)\+' · '\+plainWho\(r\.actor\)/.test(src('safety.js')) && !/stamp\(\(named\(r\)/.test(src('safety.js')), '1. Recent changes shows the database\'s time (r.at), not the record\'s');
ok(/addEventListener\('ss-lock', \(\) => \{[^}]*helperPin = ''/.test(src('start.js')), '3. Quick start clears the helper PIN on a lock');

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };

  // ---------- 1. Recent changes: one row per fix, area label first ----------
  await step('1', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(), site = S.site, p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0], at = '2026-12-27T20:10:00.000Z';
      S.shifts.punches[site] = [{ id: 'w29f', pid: p.id, who: p.n, in: '2026-12-26T10:00:00', out: '2026-12-26T18:00:00', brk: 0, edits: [{ at, by: 'Owner', was: { in: '2026-12-26T10:00:00' }, why: 'forgot' }] }];
      const row = (t, op) => ({ tbl: 'app_docs', ref: 'shifts', op: op || 'update', at: t, n_before: 1, n_after: 1 });
      const rows = [row('2026-12-27T20:11:30.000Z'), row('2026-12-27T20:10:20.000Z')], W = SSApp.changeWords;
      return { who: p.n.replace(/ \(sample\)$/, ''), a: W.rowTitle(rows[0], rows), b: W.rowTitle(rows[1], rows), one: W.rowTitle(rows[0], [rows[0]]) };
    });
    ok(r.b === 'Schedule and clock changed: fixed ' + r.who + "'s clock-out Dec 26", '1. the closest row: "' + r.b + '"');
    ok(r.a === 'Schedule and clock changed', '1. the other time clock change keeps its own name: "' + r.a + '"');
    ok(r.one === 'Schedule and clock changed: fixed ' + r.who + "'s clock-out Dec 26", '1. alone, a row still takes the fix');
  });

  // two clerks with different names on the store tablet
  const who = await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site];
    const st = T.filter(p => p.tier === 'staff');
    while (st.length < 2){ const p = { id: 'w29' + st.length, n: st.length ? 'Lee Test' : 'Kay Test', tier: 'staff' }; T.push(p); st.push(p); }
    S.mods[S.site] = S.mods[S.site] || {}; S.mods[S.site].bookintake = { on: true, tiers: ['staff', 'lead', 'manager', 'owner'] };
    localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); SSApp.save(true);
    return st.slice(0, 2).map(p => ({ id: p.id, n: p.n })); });
  const tapIn = async (p, hash) => { await page.evaluate(([p, x]) => { const S = SSApp.state(); S.tier = 'staff'; S.kioskWho = { id: p.id, n: p.n, at: Date.now(), since: Date.now() }; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [p, hash]); await page.waitForTimeout(900); };
  const lock = async () => { await page.evaluate(() => SSApp.lockNow()); await page.waitForTimeout(500); };
  const mainT = () => page.locator('main').innerText();
  const vals = () => page.evaluate(() => [...document.querySelectorAll('main input, main textarea')].map(e => e.value).join(' | '));
  const [A1, B1] = who;
  const SECRET = /W29|715-555|Pat Quill/;
  ok(await page.evaluate(() => SSApp.sharedTablet()), 'a store tablet, clerks ' + A1.n + ' and ' + B1.n);

  // ---------- 2. screens ----------
  // fill the main box of a screen, check it holds, lock, the next clerk sees none of it
  const screen = async (name, hash, fill) => {
    await step(name, async () => {
      await tapIn(A1, hash);
      await fill();
      await page.waitForTimeout(400);
      await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
      const had = SECRET.test(await vals()) || SECRET.test(await mainT());
      await lock();
      await tapIn(B1, hash);
      const v = await vals(), t = await mainT();
      ok(had && !SECRET.test(v) && !SECRET.test(t), '2. ' + name + ': the next clerk sees nothing the last one typed (held before: ' + had + '; now: "' + (SECRET.exec(v + t) || [''])[0] + '")');
      await lock();
    });
  };
  await screen('A book we don\'t have', '#/wantbook', async () => {
    await page.locator('main textarea').first().fill('W29 Dune Messiah');
    await page.locator('main input[aria-label="Customer name"], main input[placeholder^="Their name"]').first().fill('Pat Quill');
    await page.locator('main input[placeholder^="Phone or email"]').first().fill('715-555-0199');
  });
  await screen('Listen for an order', '#/fast', async () => { await page.locator('main textarea').first().fill('W29 two of dune by Friday for Pat Quill 715-555-0123'); });
  await screen('One-off item', '#/oneoff', async () => { await page.locator('#oo-what').fill('W29 brass lamp'); });
  await screen('Talk it through', '#/talk', async () => { await page.locator('main textarea').first().fill('W29 volumes one to three for Pat Quill 715-555-0144'); });
  await screen('Where is it?', '#/trace', async () => { await page.locator('main input[type=search]').first().fill('W29 Pat Quill'); await page.locator('main input[type=search]').first().press('Enter'); });
  await step('Old and rare books', async () => {
    await tapIn(A1, '#/intake');
    await page.locator('main button', { hasText: 'New book' }).first().click(); await page.waitForTimeout(500);
    const open = await page.locator('main button', { hasText: 'All books' }).count();
    await lock();
    await tapIn(B1, '#/intake');
    ok(open === 1 && await page.locator('main button', { hasText: 'All books' }).count() === 0, '2. Old and rare books: the next clerk starts on the list, not the book the last one opened');
    await lock();
  });
  // no lock between: another tap-in straight over
  await step('no lock', async () => {
    await tapIn(A1, '#/oneoff');
    await page.locator('#oo-what').fill('W29 tin box'); await page.locator('#oo-what').dispatchEvent('change'); await page.waitForTimeout(300);
    await tapIn(B1, '#/oneoff');
    ok(await page.locator('#oo-what').inputValue() === '', '2. another tap-in with no lock between starts empty too');
    await lock();
  });
  // Today: the unfinished order
  await step('Today', async () => {
    await tapIn(A1, '#/home');
    await page.evaluate(() => SSApp.startWant({ ask: 'W29 for Pat Quill 715-555-0177', title: 'Dune Messiah', name: 'Pat Quill', contact: '715-555-0177', paid: 10 }));
    await page.waitForTimeout(700);
    const mine = await page.evaluate(() => SSApp.quickJot().innerText);
    ok(/Unfinished order: Dune Messiah · for Pat Quill · \$10\.00 deposit taken/.test(mine), '2. the clerk who started it sees their unfinished order');
    await lock();
    await tapIn(B1, '#/home');
    const t = await page.evaluate(() => SSApp.quickJot().innerText);
    await page.evaluate(() => { const el = document.querySelector('main .jotcard'); if (el) el.scrollIntoView(); }); if (OUT) { const bx = await page.locator('main .jotcard').first().boundingBox(); if (bx) await page.screenshot({ path: path.join(OUT, 'w29-left.png'), clip: { x: 0, y: bx.y, width: 390, height: Math.min(bx.height, 500) } }); }
    ok(!SECRET.test(t), '2. the next clerk\'s Today has no customer name or phone (' + ((SECRET.exec(t) || [''])[0]) + ')');
    ok(new RegExp('Unfinished order started by ' + A1.n.replace(/ \(sample\)$/, '').replace(/[()]/g, '.') + ': Dune Messiah · \\$10\\.00 deposit taken').test(t), '2. it says who started it and the deposit, for the store');
    await page.evaluate(() => { location.hash = '#/wantbook'; }); await page.waitForTimeout(800);
    ok(!SECRET.test(await vals()), '2. "A book we don\'t have" opens empty for the next clerk');
    await lock();
    await tapIn(A1, '#/wantbook');
    ok(/Pat Quill/.test(await vals()), '2. the clerk who started it gets it back after tapping in');
    await page.evaluate(() => localStorage.removeItem(SSApp.personKey('ss-wantdraft')));
    await lock();
  });

  // ---------- 4. Show my pay stays open on a redraw ----------
  await step('4', async () => {
    await tapIn(A1, '#/myhours');
    await page.waitForTimeout(600);
    const sum = page.locator('main details.mypay summary').first();
    ok(await sum.count() === 1, '4. My hours and pay has "Show my pay" on the store tablet');
    await sum.click(); await page.waitForTimeout(200);
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(800);
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(800);
    ok(await page.locator('main details.mypay[open]').count() === 1, '4. after two redraws it is still open');
    await shot('w29-mypay');
    await lock();
    await tapIn(A1, '#/myhours'); await page.waitForTimeout(600);
    ok(await page.locator('main details.mypay[open]').count() === 0, '4. after a lock it starts closed again');
    await lock();
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
