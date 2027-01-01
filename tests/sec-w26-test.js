// Run: node tests/sec-w26-test.js [screenshot folder]
// Round 26 security fixes (Dec 27, read of v396), in the demo:
//   1. A drawer count-out past the limit, recounted to balanced, stays on Today and in Recent shifts to review until
//      someone other than the counter reviews it ("recounted from $40.00 short to balanced").
//   2. Bring in your old system: SS#, Soc. Sec. No., Acct #, TIN, Password, Driver License and the like are dropped
//      as private, and "Check the columns" shows no sample value for a column left out.
//   3. The automatic lock fires ss-lock, so the Tell queue (sessionStorage ss-tellq) does not survive it.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- 2a. the reader (no browser) ----------
global.window = global;
require('../app/lib/bringin-read.js');
const R = global.window.SSBringRead;
const PRIV = ['SS#', 'Soc. Sec. No.', 'Acct #', 'Account No', 'TIN', 'Passcode', 'Password', 'Driver License', 'SSN', 'Social Security', 'Routing', 'Bank Account', 'Account Number', 'Tax ID', 'EIN', 'License No', 'DL#', 'PIN', 'Pass code', 'Direct deposit', 'Medical notes', 'W-4 allowances'];
{
  const head = ['First Name', 'Last Name', 'Phone', 'Job'].concat(PRIV);
  const row = ['Jo', 'Day', '555-0100', 'Clerk'].concat(PRIV.map((_, i) => 'SECRET' + i));
  const s = R.read(head.join(',') + '\n' + row.join(',') + '\nAl,Lee,555-0101,Clerk,' + PRIV.map(() => 'x').join(','), 'team.csv', '2026-12-27');
  const leaked = PRIV.filter((x, i) => s.cols[head.indexOf(x)] !== 'never');
  ok(!leaked.length, '2. every private heading is dropped (' + (leaked.join(', ') || 'none left') + ')');
  ok(!JSON.stringify(s.body).includes('SECRET'), '2. no private value is kept in what was read');
  ok(['first', 'last', 'phone', 'role'].every((c, i) => s.cols[i] === c), '2. Name, Phone and Job still read (' + s.cols.slice(0, 4).join(',') + ')');
  const legit = R.read('Item,SKU,Price,Quantity,Vendor,Barcode,Category\nA book,B1,9.99,2,Pub,9780000000002,Books', 'items.csv', '2026-12-27');
  ok(!legit.cols.includes('never'), '2. a plain item file loses no column (' + legit.cols.join(',') + ')');
}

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
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const needT = () => page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' | '));

  // ---------- 1. drawer recount ----------
  await step('1', async () => {
    const me = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; SSApp.tillSeedDemo && SSApp.tillSeedDemo();
      const st = S.till.sites[S.site], me = SSApp.me(), iso = s => new Date(s).toISOString();
      st.allow = 5; st.missFix = {};
      // the manager's own count, $40 short, closed 5 minutes ago (the recount is still open to them)
      st.sessions = [{ id: 'w26a', site: S.site, who: me, inAt: iso('2026-12-28T06:00:00'), inTotal: 150, inWant: 150, events: [], sales: 200, refunds: 0, outTotal: 310, expected: 350, diff: -40, closeAt: new Date(Date.now() - 5 * 60000).toISOString(), closedBy: me, left: 150, toSafe: 160, outNote: 'Recounting' }];
      SSApp.save(true); return me; });
    await go('#/till', 'manager');
    const rc = page.locator('main details.recountout').first();
    ok(await rc.count() === 1, '1. the manager can recount their own count (' + me + ')');
    await rc.locator('summary').click();
    await rc.locator('input').fill('350');
    await rc.locator('button', { hasText: 'Save the recount' }).click();
    await page.waitForTimeout(600);
    const x = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions[0]; });
    ok(x.diff === 0 && x.recountOut && x.recountOut.was === 310, '1. the recount saved as balanced, first count kept');
    ok(/Drawer: 1 count short past the limit/.test(await needT()), '1. Today still has the count past the limit: ' + await needT());
    await go('#/till', 'manager');
    const it = page.locator('main .item', { hasText: 'recounted from' }).first();
    const itT = await it.innerText().catch(() => '');
    ok(/recounted from \$40\.00 short to balanced/.test(itT), '1. Recent shifts says "recounted from $40.00 short to balanced"');
    ok(/Waits for the owner \(your own count\)/.test(itT) && await it.locator('button', { hasText: /Reviewed/ }).count() === 0, '1. the manager cannot review their own recounted count');
    await shot('w26-recount-mgr');
    await go('#/drawerlog', 'owner');
    const lg = await page.locator('main').innerText();
    ok(/recounted from \$40\.00 short to balanced/.test(lg) && /1 past the \$5\.00 limit/.test(lg), '1. the drawer log keeps it past the limit');
    await go('#/till', 'owner');
    const ow = page.locator('main .item', { hasText: 'recounted from' }).first();
    ok(await ow.locator('button:text-is("Reviewed")').count() === 1, '1. the owner can review it');
    await ow.locator('button:text-is("Reviewed")').click(); await page.waitForTimeout(500);
    ok(!/Drawer: .*past the limit/.test(await needT()), '1. once the owner reviewed it, it is off Today');
    // a small recount (first count within the limit) does not stay
    await page.evaluate(() => { const S = SSApp.state(), s = S.till.sites[S.site].sessions[0]; delete s.note; delete s.reviewed; s.recountOut.was = 347; SSApp.save(true); });
    ok(!/Drawer: .*past the limit/.test(await needT()), '1. a first count within the limit, recounted, is not flagged');
    await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
  });

  // ---------- 2b. Check the columns shows no sample for a column left out ----------
  await step('2b', async () => {
    await go('#/bringin', 'owner');
    await page.setInputFiles('main input[type=file]', { name: 'team.csv', mimeType: 'text/csv', buffer: Buffer.from('First Name,Last Name,Phone,Shoe Size,Passcode\nJo,Day,555-0100,SHOE42,PASS9911\nAl,Lee,555-0101,SHOE10,PASS1234\n') });
    await page.waitForTimeout(500);
    const t = await page.locator('main').evaluate(m => m.textContent);
    ok(/like "555-0100"/.test(t), '2. a kept column still shows a sample');
    ok(!/SHOE42|SHOE10/.test(t), '2. a column marked Leave out shows no sample value');
    ok(!/PASS9911|PASS1234/.test(t) && /Left out as private: Passcode/.test(t), '2. Passcode is left out as private, value never shown');
  });

  // ---------- 3. the automatic lock fires ss-lock ----------
  await step('3', async () => {
    await go('#/home', 'owner');
    const r = await page.evaluate(async () => { const S = SSApp.state(), P = S.shifts.team[S.site].find(p => p.tier === 'staff');
      localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk');
      window.__w26lock = 0; document.addEventListener('ss-lock', () => window.__w26lock++);
      sessionStorage.setItem('ss-tellq', JSON.stringify({ site: S.site, q: [{ who: P.n, lines: ['Mon 12/28, 10 AM to 2 PM'] }] }));
      S.kioskWho = { id: P.id, n: P.n, at: Date.now() - 4 * 3600e3, since: Date.now() - 4 * 3600e3 }; SSApp.save(true);
      return { shared: SSApp.sharedTablet(), who: !!SSApp.whoNow() }; });
    ok(r.shared && !r.who, '3. a store tablet whose tap-in has run out');
    await page.waitForTimeout(6500);
    const a = await page.evaluate(() => ({ n: window.__w26lock, q: sessionStorage.getItem('ss-tellq'), kw: SSApp.state().kioskWho, hash: location.hash }));
    ok(!a.kw && a.hash === '#/kiosk', '3. it locked by itself (' + a.hash + ')');
    ok(a.n >= 1, '3. the automatic lock fired ss-lock');
    ok(a.q === null, '3. the Tell queue is gone after the automatic lock');
    await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
