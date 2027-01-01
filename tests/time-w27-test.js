// Run: node tests/time-w27-test.js [screenshot folder]
// Round 27 "one clock, one store name, buttons that answer" (Dec 27, bot reports a02, a04, a05, a06, a07, a11):
//   1. One clock: every time on screen goes through A.clockAt / A.fmtTime, the backup panel and Recent changes too
//      (A.storeTime). In the store's zone (America/Chicago) all read "7:07 PM"; a device set to UTC reads "1:07 AM"
//      everywhere (it showed "1:07 PM CST" on the backup next to "7:07 PM" on the drawer).
//   2. Signed out / a new device: no built-in store name. The loading line, the tab title and the sign-in card say
//      "your store", or the last store name this device saw.
//   3. Close November: after "Closed that day" (Undo message up) the Close button stays on screen above the message,
//      and one tap closes the month; "✓ Closed" shows where the button was.
//   4. Timesheets: employer taxes "about 11%" with no pay run; with a pay run, that run's real share ("about 8.9%").
//   5. A pay run: "See the days ›" per person opens Timesheets with that person's days in that period.
//   6. "Print November summary" next to the .csv: one page with sales, sales tax, spent, pay and left.
//   7. Backups: "The app can't back up by itself yet. Download a copy weekly; we'll remind you on Mondays.", a line
//      saying which button is the full backup, and the "No complete download" line updates after a download.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const b = await chromium.launch();
  const errs = [];
  const device = async tz => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', timezoneId: tz });
    await c.route(/supabase\.co/, r => r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"invalid_grant"}' }));
    await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
      const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
    await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await c.newPage();
    p.on('pageerror', x => errs.push(x.message)); p.on('dialog', d => d.accept());
    return p;
  };
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const APP = 'https://shop.test/shop-steady/app/';
  const AT = '2026-12-28T01:07:00Z'; // Dec 27, 7:07 PM in Chicago

  // ---------- 1. one clock ----------
  await step('1', async () => {
    for (const tz of ['America/Chicago', 'UTC']) {
      const p = await device(tz);
      await p.goto(APP + '?demo#/home');
      await p.waitForFunction(() => window.SSApp && SSApp.clockAt && SSApp.storeTime, null, { timeout: 60000 });
      const r = await p.evaluate(at => ({ c: SSApp.clockAt(at), f: SSApp.fmtTime(at), s: SSApp.storeTime(at) }), AT);
      const hm = tz === 'UTC' ? '1:07 AM' : '7:07 PM', day = tz === 'UTC' ? 'Dec 28' : 'Dec 27', sp = x => x.replace(/\u202f/g, ' ');
      ok(sp(r.c) === hm, '1. ' + tz + ': time of day: ' + r.c);
      ok(sp(r.f) === day + ', ' + hm && sp(r.s) === sp(r.f), '1. ' + tz + ': the backup panel says the same time: ' + r.f + ' / ' + r.s);
      await p.context().close();
    }
    const src = ['away', 'till', 'shifts', 'inbox', 'staysafe', 'frontdesk', 'bizinfo', 'turnover', 'website', 'meetings', 'register']
      .filter(f => /toLocaleTimeString\(\[\]|toLocaleTimeString\(undefined, ?\{ ?hour: ?'numeric', ?minute/.test(fs.readFileSync(path.join(ROOT, 'app', f + '.js'), 'utf8')));
    ok(!src.length, '1. no screen formats a time of day its own way any more (' + src.join(', ') + ')');
  });

  // ---------- 2. no built-in store name when signed out ----------
  await step('2', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
    const pick = re => (html.match(re) || [])[1] || '';
    ok(!/Downtown Stube/.test(pick(/<title>([^<]*)<\/title>/) + pick(/id="firstload"[^>]*>(.*?)<\/div>/) + pick(/<div id="gate"[\s\S]*?<h1>/)),
      '2. the page title, loading line and sign-in card name no store before the app knows it');
    const seen = async seed => {
      const p = await device('America/Chicago');
      await p.goto(APP + 'store.html');
      await p.evaluate(s => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
      await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const b = document.querySelector('#firstload b'); window.__load = b ? b.textContent : '(gone)'; }));
      await p.goto(APP);
      await p.waitForFunction(() => window.SSApp && SSApp.sb && !document.getElementById('gate').hidden, null, { timeout: 60000 });
      const r = { load: await p.evaluate(() => window.__load), title: await p.title(), eye: await p.locator('#gate .eyebrow').textContent(), gate: await p.locator('#gate').textContent() };
      await p.context().close(); return r;
    };
    let r = await seen({});
    ok(r.load === 'Opening your store…' && r.title === 'Sign in' && r.eye === 'Your store' && !/Downtown Stube/.test(r.gate.replace(/for Downtown Stube\./, '')),
      '2. a new device: "Opening your store…", "Sign in", no store name: ' + JSON.stringify([r.load, r.title, r.eye]));
    r = await seen({ 'shop-steady-store-name': 'Pine Street Books' });
    ok(r.load === 'Opening Pine Street Books…' && r.title === 'Pine Street Books: sign in' && r.eye === 'Pine Street Books',
      '2. after sign-out: the last store name this device saw: ' + JSON.stringify([r.load, r.title, r.eye]));
  });

  // ---------- the demo store, Chicago time, for the rest ----------
  const page = await device('America/Chicago');
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  await page.clock.install({ time: new Date('2026-12-27T19:00:00') });
  await page.goto(APP + '?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.daySales && SSApp.allLoaded && SSApp.allLoaded() && SSApp.payroll, null, { timeout: 30000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const P = await page.evaluate(() => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state(), site = S.site;
    S.register = S.register || {}; S.register.sites = S.register.sites || {}; S.register.sites[site] = Object.assign(S.register.sites[site] || {}, { set: { kind: 'square' } });
    S.tax = Object.assign(S.tax || {}, { opened: '2026-11-10' });
    S.cashflow = S.cashflow || {}; S.cashflow[site] = S.cashflow[site] || {};
    const days = {};
    for (let d = 10; d <= 30; d++) if (d !== 12 && d !== 20) days['2026-11-' + d] = { total: 300, cash: 100, card: 200, tax: 15, at: '2026-11-30T20:00:00Z' };
    S.cashflow[site].days = days; S.cashflow[site].accounts = [];
    S.exp = (S.exp || []).filter(x => x.site !== site).concat([
      { id: 'w27a', site, date: '2026-11-01', cat: 'Rent or mortgage', amt: 1200, payee: 'Landlord', note: '' },
      { id: 'w27b', site, date: '2026-11-15', cat: 'Utilities', amt: 140, payee: 'Power co', note: '' }]);
    const T = S.shifts.team[site], sam = T.find(p => /^Sam/.test(p.n));
    const pu = [];
    for (const d of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-08'])
      pu.push({ id: 'w27' + d, pid: sam.id, who: sam.n, in: new Date(d + 'T09:00:00').toISOString(), out: new Date(d + 'T17:00:00').toISOString(), brk: 0, via: 'tablet' });
    S.shifts.punches[site] = pu; S.shifts.closed = {};
    S.payroll = S.payroll || {}; S.payroll.runs = []; S.duties = {}; S.receiving = [];
    SSApp.save(true);
    return { sam: sam.id, samN: sam.n.replace(' (sample)', '') };
  });

  // ---------- 3. Close November answers after "Closed that day" ----------
  await step('3', async () => {
    await go('owner', '#/money', 1500);
    await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1800);
    const card = page.locator('main .monthclose');
    const mark = card.locator('.closedays li[data-day="2026-11-12"] button', { hasText: 'Closed that day' });
    // both on screen (as on a laptop): Close November near the bottom, where the Undo message comes up
    await page.evaluate(() => { const bt = document.querySelector('main .monthclose button.closebtn'); window.scrollBy(0, bt.getBoundingClientRect().bottom - innerHeight + 60); });
    await page.waitForTimeout(300);
    const vis = await page.evaluate(() => { const r = document.querySelector('main .monthclose li[data-day="2026-11-12"]').getBoundingClientRect(); return r.top >= 0; });
    ok(vis, '3. (setup) "Closed that day" and Close November are both on screen');
    await mark.click(); await page.waitForTimeout(1200);
    const pos = await page.evaluate(() => { const bt = document.querySelector('main .monthclose button.closebtn'), r = bt.getBoundingClientRect(), tr = document.getElementById('toasttray');
      return { top: r.top, bottom: r.bottom, tray: tr.children.length ? tr.getBoundingClientRect().top : innerHeight, h: innerHeight, undo: /Undo/.test(tr.innerText) }; });
    ok(pos.undo && pos.top >= 0 && pos.bottom <= pos.tray, '3. with the Undo message up, Close November is on screen above it (' + Math.round(pos.top) + '-' + Math.round(pos.bottom) + ', message at ' + Math.round(pos.tray) + ')');
    await shot('w27-close-after-mark');
    await page.mouse.click(60, (pos.top + pos.bottom) / 2); await page.waitForTimeout(1500); // a tap where it is, no scrolling
    if (await page.locator('main .closeask button').count()) { await page.locator('main .closeask button', { hasText: 'Close anyway' }).click(); await page.waitForTimeout(1500); } // fixp11: checks not done ask first
    const st = await page.evaluate(() => { const S = SSApp.state(), d = (S.duties[S.site] || {}).closed || {}, el = document.querySelector('main .monthclose .closedok'), r = el && el.getBoundingClientRect();
      return { closed: !!d['2026-11'], ok: el ? el.innerText : '', top: r ? r.top : -1, h: innerHeight }; });
    ok(st.closed, '3. one tap closes November');
    ok(/^✓ Closed Dec 27/.test(st.ok) && st.top >= 0 && st.top < st.h, '3. "✓ Closed" shows on screen where the button was: ' + st.ok + ' at ' + Math.round(st.top));
    await shot('w27-closed');
  });

  // ---------- 6. Print November summary ----------
  await step('6', async () => {
    await page.evaluate(() => { window.__printed = ''; window.open = () => ({ document: { write: s => { window.__printed += s; }, close() {} }, focus() {}, print() { window.__printed += '<!--printed-->'; } }); });
    const btn = page.locator('main .monthclose button.monthprint');
    ok(await btn.count() === 1 && (await btn.innerText()) === 'Print November summary', '6. "Print November summary" next to the .csv on the closed month');
    await btn.click(); await page.waitForTimeout(300);
    const html = await page.evaluate(() => window.__printed);
    ok(/November 2026/.test(html) && /Sales \(after discounts, before sales tax\)/.test(html) && /Sales tax collected/.test(html) && /\$285\.00/.test(html)
      && /Spent on bills and stock/.test(html) && /Utilities/.test(html) && /Pay \(with employer taxes\)/.test(html) && /(Left|Short)/.test(html), '6. one page: sales, sales tax ($285.00), spent by kind, pay, left');
    ok(/@media print/.test(html) && /<!--printed-->/.test(html), '6. it has a print style and opens the print dialog');
    await page.evaluate(() => { const S = SSApp.state(); delete S.duties[S.site].closed; SSApp.save(true); });
    await go('owner', '#/money', 1500); await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1500);
    ok(await page.locator('main .thismonth button.monthprint').count() === 1 && await page.locator('main .thismonth button.monthcsv').count() === 1, '6. an open month: Print next to Download November (.csv) on the month card');
  });

  // ---------- 4, 5. Timesheets employer taxes, pay run "See the days" ----------
  await step('4', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.payroll.runs = []; SSApp.save(true); });
    await page.evaluate(() => { SSApp.state().shifts.tsWeek = null; });
    await go('owner', '#/timesheets', 1200);
    let t = await page.locator('main').textContent(); // p2: in Expert the why sits behind a "?" (still in the page)
    ok(/Employer taxes add about 11% on top \(Social Security, Medicare, unemployment; less once someone passes the yearly wage caps\)/.test(t), '4. no pay run: "about 11%", and why it can be less');
    // a saved (not yet paid) pay run whose figured employer taxes are under 11%
    const k = await page.evaluate(sam => { const S = SSApp.state(), site = S.site;
      const rows = [{ id: sam, n: 'Sam', name: 'Sam', rate: 15, reg: 1440, ot: 0, gross: 20000, weeks: [] }];
      S.payroll.runs = [{ id: 'run-w27', site, start: '2026-11-30', end: '2026-12-13', payday: '2026-12-18', rows, status: 'ready', made: new Date().toISOString() }];
      SSApp.save(true); const c = SSApp.payroll.employerCost(rows, '2026', S.payroll.runs[0]); return Math.round(c.total / 20000 * 1000) / 10; }, P.sam);
    await go('owner', '#/timesheets', 1200);
    t = await page.locator('main').textContent();
    ok(k < 11 && new RegExp('Employer taxes add about ' + String(k).replace('.', '\\.') + '% on top \\(from your last pay run').test(t), '4. with a pay run: its real share, about ' + k + '%');
    ok(Math.abs(SSApp_tax(await page.evaluate(() => SSApp.PAYROLL_TAX)) - k) < 0.1, '4. Money and the weekly summary use the same share');
  });
  function SSApp_tax(v) { return Math.round(v * 1000) / 10; }
  await step('5', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.payroll.runs[0].rows[0].reg = 1920; S.payroll.runs[0].rows[0].gross = 480; SSApp.save(true); });
    await page.evaluate(() => { SSApp.payPeriods.setSched({ freq: 'biweekly', anchor: '2026-11-30', lag: 5 }); SSApp.state().payPer = { start: '2026-11-30', end: '2026-12-13' }; SSApp.save(true); });
    await go('owner', '#/payroll', 1500);
    const a = page.locator('main a', { hasText: 'See the days ›' });
    ok(await a.count() >= 1 && (await a.first().getAttribute('href')) === '#/timesheets/who.' + P.sam + '.2026-11-30.2026-12-13', '5. the pay run has "See the days ›" for the person and period: ' + (await a.count() ? await a.first().getAttribute('href') : 'none'));
    await page.evaluate(h => { location.hash = h; }, '#/timesheets/who.' + P.sam + '.2026-11-30.2026-12-13'); await page.waitForTimeout(1500);
    const wd = page.locator('main .whodays');
    const t = await wd.innerText().catch(() => '');
    ok(new RegExp(P.samN + ': days worked, Nov 30 to Dec 13').test(t) && /Mon Nov 30 · 9:00\sAM to 5:00\sPM · 8 h/.test(t) && /Tue Dec 8/.test(t) && /Total: 32 h/.test(t), '5. Timesheets lists those days with times and a total: ' + t.replace(/\s+/g, ' ').slice(0, 200));
    ok(await wd.locator('a[href="#/payroll"]', { hasText: 'Back to the pay run' }).count() === 1, '5. with a way back to the pay run');
    await shot('w27-whodays');
  });

  // ---------- 7. Backups ----------
  await step('7', async () => {
    await page.evaluate(() => { window.__demo = SSApp.demo; window.__sb = SSApp.sb; window.__role = SSApp.myRole; window.__dl = SSApp.downloadAll;
      const S = SSApp.state(); delete S.lastExport; if (S.duties[S.site]) delete S.duties[S.site].dlAt;
      const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? undefined : stub(), apply: () => stub() });
      SSApp.demo = false; SSApp.myRole = 'owner';
      SSApp.sb = new Proxy({}, { get: (t, k) => k === 'rpc' ? (async n => n === 'safekeep_status' ? { data: null, error: { message: 'Could not find the function' } } : { data: [] }) : stub() });
      SSApp.downloadAll = async () => { SSApp.state().lastExport = new Date().toISOString(); return { ok: true, text: 'Downloaded everything' }; }; });
    await go('owner', '#/backups', 1200);
    const bc = page.locator('main .card', { has: page.locator('h2:text-is("Backups")') }).first();
    const bt = await bc.innerText();
    ok(/The app can't back up by itself yet\. Download a copy weekly; we'll remind you on Mondays\./.test(bt), '7. plain: the app can\'t back up by itself; weekly, reminded on Mondays');
    ok(/"Download a copy now" is the full backup/.test(bt) && /same file as "Download everything"/.test(bt), '7. one line says which button is the full backup');
    ok(/No complete download on this device yet/.test(await page.locator('main .downloadcard').innerText()), '7. before: "No complete download on this device yet"');
    await bc.locator('button', { hasText: 'Download a copy now' }).click(); await page.waitForTimeout(800);
    const dc = await page.locator('main .downloadcard').innerText();
    ok(!/No complete download on this device yet/.test(dc) && /Last complete download on this device: Dec 27/.test(dc), '7. after a download the line updates: ' + dc.split('\n').filter(l => /download/i.test(l)).pop());
    await page.evaluate(() => { SSApp.demo = window.__demo; SSApp.sb = window.__sb; SSApp.myRole = window.__role; SSApp.downloadAll = window.__dl; });
  });

  const real = errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::/.test(e));
  ok(!real.length, 'no page errors (' + real.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
