// Dec 27 anchor 9 playtests (a03, a04, a08, a11, a12): never lose what someone typed; buttons don't move under fingers.
//   1. Check in a delivery: "Who is it from?" survives a redraw and Start carries it into the check-in
//   2. Drawer count-in: every box keeps its number through redraws; a count off the float asks to count again
//   3. Note for the next shift: text and "Owner only" survive the radio change and a redraw
//   4. Refund helper: answering the questions never moves the amount and note boxes; the answer sits under Check
//   5. Quick request: "Add the name" takes an optional phone; its Undo takes back only the name; a delete says so
//   6. Today's sales: after Save the next day's form starts empty
//   7. Today's sales: a future day says "You can type sales for today or earlier."
//   8. Delivery line: typing the title keeps the line's shape (the + damaged button stays put)
//   9. Clock out with the drawer still counted in and the closing list part done: one "Still open" line with links
//  10. The header sync word is not "Saved"
// Run: node tests/keep-w20-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP: no playwright'); return done(); }
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T16:30:00') }); // a Monday afternoon (the closing part of the day)
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 800); };
  const redraw = async () => { await page.evaluate(() => { SSApp.keepTyped = false; SSApp.route(); }); await page.waitForTimeout(300); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const yOf = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }, sel);

  // ---------- 1. "Who is it from?" ----------
  await go('staff', '#/checkin', 900);
  await page.evaluate(() => { const d = document.querySelector('main details.surprisebox'); if (d) d.open = true; });
  await page.fill('main .surprisebox input[aria-label="Who the box is from"]', 'Ingram (2 boxes)');
  await redraw();
  ok((await page.inputValue('main .surprisebox input[aria-label="Who the box is from"]')) === 'Ingram (2 boxes)', '1. the sender typed is back after a redraw, with its section open');
  await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(700);
  const sid = await page.evaluate(() => location.hash.split('/')[2]);
  ok(await page.evaluate(id => (SSApp.state().receiving || []).find(x => x.id === id).ven, sid) === 'Ingram (2 boxes)', '1. Start carries it into the check-in');
  ok(/From: Ingram \(2 boxes\)/.test(await main()), '1. the next screen says "From: Ingram (2 boxes)"');

  // ---------- 8. a line asking for its title keeps its shape ----------
  await page.evaluate(id => { const x = SSApp.state().receiving.find(y => y.id === id);
    x.lines = [{ id: 'l1', code: '9780000000017', t: '', qty: 0, got: 1, bad: 0 }, { id: 'l2', code: '9780000000024', t: '', qty: 0, got: 1, bad: 0 }]; SSApp.save(true); }, sid);
  await redraw();
  const bad0 = await yOf('main .item:nth-child(2) .cibad');
  await page.fill('main .item:first-child input[placeholder="Type the title"]', 'A Long Winter');
  await page.locator('main .item:first-child input[placeholder="Type the title"]').press('Tab'); await page.waitForTimeout(500);
  const bad1 = await yOf('main .item:nth-child(2) .cibad');
  ok(await page.evaluate(id => SSApp.state().receiving.find(y => y.id === id).lines[0].t, sid) === 'A Long Winter', '8. the typed title is saved');
  ok(/A Long Winter/.test(await page.locator('main .item:first-child .cititle').innerText()), '8. it shows as text where the box was');
  ok(bad0 != null && Math.abs(bad1 - bad0) <= 2, '8. the next line\'s + damaged did not move (' + bad0 + ' → ' + bad1 + ')');
  await shot('keep-w20-checkin');

  // ---------- 2. drawer count-in ----------
  await page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; const t = S.till.sites = S.till.sites || {}; t[S.site] = Object.assign({}, t[S.site], { on: true, float: 150, sessions: [] });
    Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  await go('manager', '#/till', 1200);
  await page.evaluate(() => { const d = document.querySelector('main details.tillinfold'); if (d) d.open = true; }); // fixw35: after 2 PM the count-in waits in a fold
  const box = k => 'main form input[name="' + k + '"]';
  const formOk = await page.locator(box('b20')).count();
  ok(formOk > 0, '2. the count-in form is there');
  if (formOk) {
    await page.fill(box('b20'), '5'); await page.fill(box('b10'), '3');
    await redraw();
    ok((await page.inputValue(box('b20'))) === '5' && (await page.inputValue(box('b10'))) === '3', '2. $20 x5 and $10 x3 are kept through a redraw');
    await page.evaluate(() => { const d = document.querySelector('main details.tillclose'); if (d) d.open = !d.open; });
    await redraw();
    ok((await page.inputValue(box('b20'))) === '5' && (await page.inputValue(box('b10'))) === '3', '2. and through opening "Closing, and nobody counted in?"');
    ok(/Total:\s*\$130\.00/.test(await main()), '2. the total says $130.00');
    await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(600);
    const say = await page.locator('main .inoff').innerText().catch(() => '');
    ok(/You counted \$130\.00; it should be \$150\.00\. Check each box and count again/.test(say), '2. before starting, a count off the float asks to count again (' + say.replace(/\s+/g, ' ').slice(0, 90) + ')');
    ok(await page.evaluate(() => { const S = SSApp.state(); return !S.till.sites[S.site].sessions.some(x => x.inTotal === 130); }), '2. nothing started yet (going on is one more tap)');
  }

  // ---------- 3. note for the next shift ----------
  await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ss-handoff-draft')).forEach(k => localStorage.removeItem(k)));
  await go('manager', '#/handoff', 900);
  await page.fill('main textarea[name="left"]', 'Half the boxes are still in the back');
  const hasPriv = await page.locator('main input[name="to"][value="owner"]').count();
  ok(hasPriv > 0, '3. a manager can pick Owner only');
  if (hasPriv) await page.locator('main input[name="to"][value="owner"]').check();
  await redraw();
  ok((await page.inputValue('main textarea[name="left"]')) === 'Half the boxes are still in the back', '3. the text is kept through the radio change and a redraw');
  ok(!hasPriv || await page.locator('main input[name="to"][value="owner"]').isChecked(), '3. Owner only is still picked after the redraw');

  // ---------- 4. refund helper ----------
  await go('staff', '#/away/refund', 1200);
  const amtSel = 'main input[aria-label="Amount in dollars"]';
  const a0 = await yOf(amtSel);
  await page.fill(amtSel, '18');
  for (const t of ['Yes', 'Like new or unopened', 'In the last', 'Receipt, or I found it under their name', 'Cash']) {
    const btn = page.locator('main .seg button', { hasText: t }).first(); if (await btn.count()) { await btn.click(); await page.waitForTimeout(150); }
  }
  await page.waitForTimeout(400);
  const a1 = await yOf(amtSel);
  ok(a0 != null && a0 === a1, '4. answering every question never moved the amount box (' + a0 + ' → ' + a1 + ')');
  ok((await page.inputValue(amtSel)) === '18', '4. the amount typed is still there');
  ok(await page.evaluate(() => { const pin = document.querySelector('main .retpin'), chk = [...document.querySelectorAll('main button')].find(x => /Check my limit/.test(x.textContent));
    return !!(pin && chk && !pin.hidden && (chk.compareDocumentPosition(pin) & Node.DOCUMENT_POSITION_FOLLOWING)); }), '4. the answer line shows under the Check button');
  await shot('keep-w20-refund');

  // ---------- 5. quick request: Add the name ----------
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.state().wants = { list: [] }; SSApp.save(true); location.hash = '#/home'; SSApp.route(); });
  await page.waitForTimeout(700);
  const B = 'input[aria-label="A customer wants"]';
  await clearToasts(); await page.fill(B, 'dog man 5'); await page.locator(B).first().press('Enter'); await page.waitForTimeout(700);
  await page.locator('.toast[data-saveid] .namefix', { hasText: 'Add the name' }).click(); await page.waitForTimeout(300);
  ok(await page.locator('.toast input.namefixph').count() === 1, '5. "Add the name" has an optional phone box');
  await page.fill('.toast input.namefixin', 'Linda Park'); await page.fill('.toast input.namefixph', '608-555-0199');
  await page.locator('.toast button', { hasText: 'Save name' }).click(); await page.waitForTimeout(500);
  let w = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok(w && w.name === 'Linda Park' && w.contact === '608-555-0199', '5. the name and phone are saved on the request');
  await page.locator('.toast button', { hasText: 'Undo the name' }).click(); await page.waitForTimeout(500);
  w = await page.evaluate(() => SSApp.state().wants.list);
  ok(w.length === 1 && !w[0].name && !w[0].contact && w[0].text === 'dog man 5', '5. Undo takes back only the name and phone: the request stays');
  ok(/Name undone\. The request is still saved: dog man 5/.test(await toasts()), '5. and says the request is still saved');
  await clearToasts(); await page.fill(B, 'moon atlas for Robin 7155550100'); await page.locator(B).first().press('Enter'); await page.waitForTimeout(700);
  await page.locator('.toast[data-saveid] button', { hasText: /^Undo/ }).last().click(); await page.waitForTimeout(500);
  ok(/Request deleted: the request for moon atlas/.test(await toasts()), '5. taking a whole request back says "Request deleted"');

  // ---------- 6 + 7. Today's sales ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none' }); S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { days: {} }; SSApp.save(true); });
  await go('owner', '#/sales/2026-12-27', 1500);
  const f = k => 'main form input[name="' + k + '"]';
  for (const [k, v] of [['total', '768.85'], ['tips', '95'], ['cash', '200'], ['card', '663.85'], ['untaxed', '640']]) await page.fill(f(k), v);
  await page.locator('main form button[type=submit]', { hasText: /^Save/ }).click(); await page.waitForTimeout(900);
  const hash6 = await page.evaluate(() => location.hash);
  const vals = await page.evaluate(() => ['total', 'tips', 'cash', 'card', 'untaxed', 'refunds', 'tax'].map(k => document.querySelector('main form input[name="' + k + '"]').value));
  ok(/2026-12-28/.test(hash6) || hash6 === '#/sales', '6. after saving a past day the form moves to the next day (' + hash6 + ')');
  ok(vals.every(v => v === ''), '6. the next day\'s form starts empty (' + vals.join('|') + ')');
  ok(/Saved\./.test(await toasts()), '6. Save says Saved');
  await clearToasts();
  await page.evaluate(() => { const d = document.querySelector('main form input[name="d"]'); d.value = '2026-12-31'; d.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  ok(/You can type sales for today or earlier\./.test(await toasts()) && (await page.inputValue('main form input[name="d"]')) === '2026-12-28', '7. a future day says so and the box goes back to the day shown');
  await go('owner', '#/sales/2027-01-05', 900);
  ok(/You can type sales for today or earlier/.test(await main()), '7. a link to a future day says so too');

  // ---------- 9. clock out with the drawer and closing list open ----------
  await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site], sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
    S.shifts.punches[S.site] = [{ id: 'w20alex', pid: alex.id, who: alex.n, in: new Date('2026-12-28T12:00:00').toISOString(), out: null, brk: 0, via: 'phone' }];
    S.shifts.sched = S.shifts.sched || {}; S.shifts.sched[S.site] = [{ id: 'w20s', date: '2026-12-28', who: alex.n, start: '12:00', end: '17:00' }];
    const t = S.till.sites[S.site]; t.sessions = [{ id: 'w20d', site: S.site, who: alex.n, inAt: new Date('2026-12-28T12:05:00').toISOString(), inTotal: 150, inWant: 150, events: [], sales: null, refunds: null }];
    const L = SSShifts.lists().close || []; const key = S.site + ':2026-12-28'; S.shifts.checks = S.shifts.checks || {}; S.shifts.checks[key] = L.length ? { close0: { t: L[0], by: alex.n, at: new Date().toISOString() } } : {};
    void sam; SSApp.save(true); });
  await go('staff', '#/clock', 1000); await page.waitForTimeout(1500); await clearToasts();
  await page.locator('main .myclock button', { hasText: /^Clock out$/ }).click(); await page.waitForTimeout(600); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(700); } // w28: closing steps not done are asked first
  const anyway = page.locator('main .drawerask button', { hasText: 'Clock out anyway' });
  ok(await anyway.count() === 1, '9. the drawer still counted in asks first (count out now, or clock out anyway)');
  if (await anyway.count()) { await anyway.click(); await page.waitForTimeout(700); }
  const so = page.locator('main .myclock .stillopen');
  const sot = (await so.count()) ? await so.innerText() : '';
  ok(/Still open: closing checklist \d+\/\d+, drawer count-out/.test(sot) && await so.locator('a[href="#/checklists"]').count() === 1 && await so.locator('a[href="#/till/out"]').count() === 1, '9. after Clock out: "Still open: closing checklist n/n, drawer count-out" with both links (' + sot + ')');
  ok(await page.evaluate(() => !SSShifts.clockedIn('Alex (sample)')), '9. the clock-out went through (it never blocks)');
  await shot('keep-w20-clockout');

  // ---------- 10. the header sync word ----------
  ok(!/status\('Saved'\)/.test(fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8')), '10. the header sync status never says just "Saved"');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
