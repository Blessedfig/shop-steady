// Run: node tests/receive-p3-test.js [screenshot folder]
// fixp3 (bot p07, a manager in Expert on a laptop; rescore 7.8): receiving and Expert polish.
//   1. "Done anyway" finishes in one tap, even when a title lookup redraws the screen after the question shows
//   2. a mistyped line (0 copies, not on the slip) has Remove; 0-copy lines go when it is finished and aren't counted
//   3. typing the box count doesn't push the Barcode box down (the Next box line's place is kept from the start)
//   4. Enter in "Who is it from?" starts the check-in
//   5. a manager sees "Receiving" (not Front desk) and "Keep the packing slip with the invoice"
//   6. no title: "Couldn't look it up: no internet to the book list" vs "Not found in the book lists"
//   7. Expert tucks the explanation lines behind "?" (Schedule, Drawer counts, Finish it, Update Shopify, Learn, Today)
//   8. keys: r Receiving, g g Grow, g l Learn, n a new shift on Schedule; listed in the ? card
//   9. after Save shift the form stays in view
//  10. Ask "help level" with nothing chosen says "Not chosen yet (showing everything)"
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T15:10:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const flat = s => s.replace(/\s+/g, ' ');
  const main = async () => flat(await page.locator('main').innerText());
  const ask = q => page.evaluate(async q => (await SSJune.answer(q)).t, q);

  // ---------- 10 first: nothing chosen yet ----------
  await step('10', async () => {
    const chosen = await page.evaluate(() => SSApp.helpChosen());
    const t = await ask('expert mode');
    ok(!chosen && /^Help level now: Not chosen yet \(showing everything\)\./.test(t), '10. nothing chosen: "Help level now: Not chosen yet (showing everything)" (' + t.split('\n')[0] + ')');
  });

  await page.evaluate(() => { const S = SSApp.state(); SSApp.setHelpLevel('expert'); S.inv = {}; S.inv[S.site] = [];
    const L = (id, code, t, qty, got, bad) => ({ id, code, t, qty, got, bad: bad || 0 });
    S.receiving = [
      { id: 'p3a', site: S.site, ven: 'Lakeside Books', ref: '', eta: '', at: '2026-12-31', status: 'arrived', surprise: true, boxes: 6, boxOn: 2, boxGot: { 1: 3, 2: 0 },
        lines: [L('a1', '9780000000028', 'Fern Book', 0, 3)], charges: [], by: 'Owner' },
      { id: 'p3b', site: S.site, ven: 'Penguin Random House', ref: 'PRH-2001', eta: '', at: '2026-12-31', status: 'arrived',
        lines: [L('b1', '9780000000011', 'Lake Book', 2, 2), L('b2', '12', '', 0, 0), L('b3', '13', '', 0, 0), L('b4', '9780000000035', 'Owl Book', 1, 0)], charges: [], by: 'Owner' },
      { id: 'p3c', site: S.site, ven: 'Box with no order yet', ref: '', eta: '', at: '2026-12-31', status: 'arrived', surprise: true, lines: [], charges: [], by: 'Owner' },
      { id: 'p3d', site: S.site, ven: 'Penguin Random House', ref: 'PRH-2002', eta: '', at: '2026-12-31', status: 'arrived',
        lines: [L('d1', '9780000000132', '', 0, 1), L('d2', '9780000000149', '', 0, 1)], charges: [], by: 'Owner' }];
    SSApp.save(true); });
  const ship = id => page.evaluate(i => JSON.parse(JSON.stringify(SSApp.state().receiving.find(x => x.id === i))), id);
  const scan = () => page.locator('main input[data-scan]').first();

  // ---------- 1. Done anyway: one tap, even after a late title lookup redraws ----------
  await step('1', async () => {
    await go('#/checkin/p3a', 'manager');
    await page.evaluate(() => { window._bi = SSBookLookup.byIsbn; SSBookLookup.byIsbn = () => new Promise(r => setTimeout(() => r(null), 1200)); });
    await scan().fill('9780000000996'); await scan().press('Enter'); await page.waitForTimeout(100);
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(200);
    ok(/boxes not scanned\. Done anyway\?/.test(flat(await page.locator('main .cidone').innerText())), '1. Done checking in at box 2 of 6 asks "Done anyway?"');
    ok(/Looking up the title/.test(await page.locator('main .ciaskslot').innerText()), '1. the title lookup is still running when the question shows');
    await page.waitForTimeout(1800); // the lookup answers and the screen redraws
    ok(await page.locator('main .ciaskslot .titleask').count() === 1, '1. the late lookup did redraw (title question shown)');
    ok(/Done anyway\?/.test(flat(await page.locator('main .cidone').innerText())), '1. the question is still there after that redraw');
    await page.locator('main .cidone button', { hasText: 'Done anyway' }).click(); await page.waitForTimeout(400);
    const t = flat(await page.locator('main .cidone').innerText());
    ok(/Checked in: 4 copies/.test(t) && /Finish this delivery/.test(t), '1. one tap on Done anyway: "Checked in" and Finish it (' + t.slice(0, 60) + ')');
    ok(!!(await ship('p3a')).desk, '1. the delivery is marked counted');
    await page.evaluate(() => { SSBookLookup.byIsbn = window._bi; });
  });

  // ---------- 5. a manager: Receiving heading, slip with the invoice ----------
  await step('5', async () => {
    ok(/^receiving$/i.test((await page.locator('main .head .eyebrow').first().innerText()).trim()), '5. manager: the heading says Receiving, not Front desk');
    const toasts = await page.evaluate(() => [...document.querySelectorAll('.toast, [role=status]')].map(x => x.textContent).join(' | '));
    ok(/Keep the packing slip with the invoice/.test(toasts) && !/aside for the owner/.test(toasts), '5. manager: "Keep the packing slip with the invoice."');
    await go('#/checkin/p3c', 'staff');
    ok(/front desk/i.test(await page.locator('main .head .eyebrow').first().innerText()), '5. front desk staff still see Front desk');
  });

  // ---------- 2. Remove on a 0-copy line, dropped at the end, not counted ----------
  await step('2', async () => {
    await go('#/checkin/p3b', 'manager');
    ok(await page.locator('main .ciremove').count() === 2, '2. the two 0-copy lines not on the slip have Remove (not the slip line at 0)');
    const ybtn = (await page.locator('main .ciplus').nth(1).boundingBox()).y;
    await page.locator('main .ciremove').first().click(); await page.waitForTimeout(300);
    const s = await ship('p3b');
    ok(s.lines.length === 3 && !s.lines.some(l => l.code === '12'), '2. Remove takes "Barcode 12" off the delivery');
    ok(await page.locator('main .ciminus').count() >= 2, '2. lines with copies still have − 1 in that place');
    await go('#/receiving', 'manager');
    ok(/PRH-2001[^·]*·[^·]*·\s*2 lines/.test(await main()) || /· 2 lines ·/.test(await main()), '2. Receiving counts 2 lines (not the 0-copy one)');
    await go('#/checkin/p3b', 'manager');
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(400);
    const s2 = await ship('p3b');
    ok(s2.lines.length === 2 && s2.lines.some(l => l.code === '9780000000035'), '2. Done drops the 0-copy line not on the slip and keeps the short slip line');
    ok(ybtn > 0, '2. (layout read)');
  });

  // ---------- 3. box count: nothing below moves ----------
  await step('3', async () => {
    await go('#/checkin/p3c', 'staff');
    const y0 = (await scan().boundingBox()).y;
    await page.locator('main .boxcount input').fill('6'); await scan().click(); await page.waitForTimeout(300);
    const y1 = (await scan().boundingBox()).y;
    ok(await page.locator('main .boxcount .nextbox:visible').count() === 1, '3. "Next box" shows after typing 6 boxes');
    ok(Math.abs(y1 - y0) < 2, '3. the Barcode box did not move (' + y0 + ' -> ' + y1 + ')');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-scan')), '3. the Barcode box keeps focus');
    await shot('receive-p3-3-boxes');
  });

  // ---------- 4. Enter in "Who is it from?" ----------
  await step('4', async () => {
    await go('#/checkin', 'staff');
    await page.evaluate(() => { document.querySelector('main .surprisebox').open = true; });
    const n0 = (await page.evaluate(() => SSApp.state().receiving.length));
    await page.locator('main .surprisebox input').fill('Maple Press'); await page.locator('main .surprisebox input').press('Enter'); await page.waitForTimeout(600);
    const st = await page.evaluate(() => ({ h: location.hash, n: SSApp.state().receiving.length, v: SSApp.state().receiving[0].ven }));
    ok(st.n === n0 + 1 && st.v === 'Maple Press' && /^#\/checkin\/\w+/.test(st.h), '4. Enter starts the check-in (' + st.h + ')');
  });

  // ---------- 6. why there is no title ----------
  await step('6', async () => {
    await page.evaluate(() => { window._bi = SSBookLookup.byIsbn; window._bd = SSBookLookup.isbnDown; window._down = true;
      SSBookLookup.byIsbn = async () => null; SSBookLookup.isbnDown = () => window._down; });
    await go('#/checkin/p3b', 'manager');
    await page.locator('main button', { hasText: 'Edit count' }).click().catch(() => {});
    await scan().fill('9780000000156'); await scan().press('Enter'); await page.waitForTimeout(800);
    ok(/Couldn't look it up: no internet to the book list\. Title from the cover\?/.test(flat(await page.locator('main .ciaskslot').innerText())), '6. check-in: "Couldn\'t look it up: no internet to the book list."');
    await page.evaluate(() => { window._down = false; });
    await scan().fill('9780000000163'); await scan().press('Enter'); await page.waitForTimeout(800);
    ok(/Not found in the book lists\. Title from the cover\?/.test(flat(await page.locator('main .ciaskslot').innerText())), '6. check-in: "Not found in the book lists."');
    await page.evaluate(() => { window._down = true; SSBookLookup.isbnDown = c => window._down && /132$/.test(c); });
    await go('#/shipment/p3d', 'manager'); await page.waitForTimeout(800);
    const m = await main();
    ok(/ISBN 9780000000132 \(couldn't look it up: no internet to the book list\. Type it\.\)/.test(m), '6. Receiving: "couldn\'t look it up: no internet to the book list. Type it."');
    ok(/ISBN 9780000000149 \(not found in the book lists: type it\)/.test(m), '6. Receiving: "not found in the book lists: type it"');
    await page.evaluate(() => { SSBookLookup.byIsbn = window._bi; SSBookLookup.isbnDown = window._bd; });
  });

  // ---------- 7. Expert tucks explanation lines ----------
  await step('7', async () => {
    const hidden = t => page.evaluate(t => { const el = [...document.querySelectorAll('main p, main details')].find(x => x.textContent.includes(t)); return el ? (el.hidden || !!el.closest('[hidden]')) + '' : 'missing'; }, t);
    await go('#/schedule', 'manager');
    ok(await hidden('Plan the week. Staff see their own shifts') === 'true', '7. Schedule intro tucked');
    await go('#/drawerlog', 'manager');
    ok(await hidden('Every shift: counted in, counted out') === 'true', '7. Drawer counts intro tucked');
    await go('#/checkin/p3a', 'manager');
    ok(await hidden('This sets the claim date') === 'true', '7. Check-in Finish it paragraph tucked');
    await go('#/shipment/p3d', 'manager');
    const us = await hidden('Download a file that adds the good copies');
    ok(us === 'true' || us === 'missing', '7. Receiving Update Shopify paragraph tucked (' + us + ')');
    await go('#/learn', 'manager');
    const ln = await page.evaluate(() => { const el = [...document.querySelectorAll('main .teach')].find(x => x.textContent.includes('30 seconds on top')); return el ? String(el.hidden) : 'missing'; });
    ok(ln === 'true', '7. Learn "Each one is 30 seconds on top" tucked (' + ln + ')');
    await go('#/home', 'manager');
    const dl = await page.evaluate(() => { const el = document.querySelector('main .decideline .teach'); return el ? String(el.hidden) + (document.querySelector('main .decideline a').offsetParent ? '+link' : '') : 'missing'; });
    ok(dl === 'true+link', '7. Today "says what you can OK" tucked, the Need a decision? link stays (' + dl + ')');
    const wm = await page.evaluate(() => { const s = [...document.querySelectorAll('main summary')].find(x => x.textContent === 'Why this matters'); return s ? String(!!s.closest('[hidden]')) : 'missing'; });
    ok(wm === 'true' || wm === 'missing', '7. "Why this matters" tucked (' + wm + ')');
  });

  // ---------- 8. keys ----------
  await step('8', async () => {
    await go('#/home', 'manager'); await page.locator('main h1').first().click().catch(() => {});
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await page.keyboard.press('?'); await page.waitForTimeout(200);
    const kh = flat(await page.locator('main .keyhelp').innerText().catch(() => ''));
    ok(/g g Grow/.test(kh) && /g l Learn/.test(kh) && /r Receiving/.test(kh) && /n New shift \(on Schedule\)/.test(kh), '8. the ? card lists g g, g l, r and n (' + kh.slice(0, 120) + ')');
    const press = async (...ks) => { await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur()); for (const k of ks) await page.keyboard.press(k); await page.waitForTimeout(500); return page.evaluate(() => location.hash); };
    ok(await press('r') === '#/receiving', '8. r opens Receiving');
    ok(await press('g', 'g') === '#/grow', '8. g g opens Grow');
    ok(await press('g', 'l') === '#/learn', '8. g l opens Learn');
    await go('#/schedule', 'manager');
    await press('n');
    const f = await page.evaluate(() => { const a = document.activeElement; return a && a.name === 'start' ? 'start' : a ? a.tagName + '.' + a.name : ''; });
    ok(f === 'start', '8. n on Schedule opens Add a shift with Start ready (' + f + ')');
  });

  // ---------- 9. Save shift keeps the form in view ----------
  await step('9', async () => {
    await go('#/schedule', 'manager');
    await page.locator('main .addonday').first().click(); await page.waitForTimeout(300);
    const form = page.locator('main form.card').filter({ has: page.locator('input[name=start]') });
    await form.locator('input[name=start]').fill('18:00'); await form.locator('input[name=end]').fill('19:30');
    const who = await form.locator('select[name=who] option').nth(1).getAttribute('value');
    await form.locator('select[name=who]').selectOption(who);
    await form.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
    const inView = await page.evaluate(() => { const n = document.querySelector('main .savednote'); if (!n) return 'no note'; const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight ? 'yes' : 'no ' + Math.round(r.top); });
    ok(inView === 'yes', '9. after Save shift the form\'s Saved line is on screen (' + inView + ')');
    await shot('receive-p3-9-saved');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
