// Run: node tests/keep2-w22-test.js [screenshot folder]
// Round 22 "Saved means saved", from anchor 11 bots a01, a02, a04, a11, a12 (Dec 27), in the demo:
//   1. Supplier bill: the amount saves as it is typed ("Saved ✓"), takes "$642.80", Net 30 keeps it, the card shows it
//   2. Today's sales: a total typed right after the Day changes stays on the new day; a saved day shows its line
//   3. I need the owner keeps the question across a redraw even when this device's storage refuses it; the stop-time
//      box on the clock card keeps the picked time across a sync redraw
//   4. A box nobody expected: the sender typed, a redraw, then Start: the new box says who it is from
//   5. Money boxes take "31,200" and "$1,250.50" (Tax year months, Today's sales); letters are refused with a word
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
  const syncRedraw = () => page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); SSApp.keepTyped = true; SSApp.route(); });

  // ---------- 1. supplier bill: amount, then Net 30 ----------
  await step('1', async () => {
    await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.cashflow = S.cashflow || {}; const cf = S.cashflow[site] = S.cashflow[site] || {};
      cf.accounts = (cf.accounts || []).filter(a => a.id !== 'k2sup');
      cf.accounts.push({ id: 'k2sup', preset: 'other', kind: 'vendor', name: 'Yarn supplier', every: 'once', how: [] }); SSApp.save(true); });
    await go('#/bills');
    const card = page.locator('main details.billacct', { hasText: 'Yarn supplier' });
    await card.evaluate(d => { d.open = true; });
    const amt = card.locator('input[aria-label="Amount you owe them ($)"]');
    await amt.fill('$642.80'); // typed, not left yet
    const acct = () => page.evaluate(() => { const S = SSApp.state(); return S.cashflow[S.site].accounts.find(a => a.id === 'k2sup'); });
    let a = await acct();
    ok(a.balance === 642.8 && a.min === 642.8, '1. the amount saves while typing, "$" taken off (' + a.balance + ')');
    ok(/Saved \$642\.80 ✓/.test(await card.innerText()), '1. it says Saved $642.80 ✓ (saves-w28)');
    ok(/Balance \$642\.80/.test(await card.locator('summary').first().innerText()), '1. the card shows the balance at once');
    await amt.fill('700');
    await amt.evaluate(i => { i.value = '642.80'; }); // a box changed with no input event yet (a fast tap)
    await card.getByRole('button', { name: 'Net 30' }).click(); await page.waitForTimeout(500);
    a = await acct();
    ok(a.balance === 642.8 && a.terms === 30 && a.due === '2027-01-27', '1. Net 30 reads the box first, then sets the date (' + a.balance + ', ' + a.due + ')');
    ok(await page.locator('main details.billacct', { hasText: 'Yarn supplier' }).locator('input[aria-label="Amount you owe them ($)"]').inputValue() === '642.80', '1. after the redraw the amount is still in the box, as 642.80 (saves-w28)');
    const amt2 = page.locator('main details.billacct', { hasText: 'Yarn supplier' }).locator('input[aria-label="Amount you owe them ($)"]');
    await amt2.fill('12abc');
    a = await acct();
    ok(a.balance === 642.8 && /Numbers only/.test(await page.locator('main details.billacct', { hasText: 'Yarn supplier' }).innerText()), '1. letters are not saved, and it says Numbers only');
    await shot('w22-bill');
  });

  // ---------- 2. Today's sales: Day changed, total typed at once ----------
  await step('2', async () => {
    await go('#/sales');
    await page.evaluate(() => { const d = document.querySelector('main input[name=d]'); d.value = '2026-12-21'; d.dispatchEvent(new Event('change', { bubbles: true }));
      const t = document.querySelector('main input[name=total]'); t.value = '812.40'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(700);
    ok(await page.evaluate(() => location.hash) === '#/sales/2026-12-21' && await page.locator('main input[name=total]').inputValue() === '812.40', '2. a total typed right after the Day changed stays on that day\'s form');
    await page.locator('main input[name=tips]').fill('96'); await page.locator('main input[name=cash]').fill('300'); await page.locator('main input[name=card]').fill('608.40');
    await syncRedraw(); await page.waitForTimeout(300);
    ok(await page.locator('main input[name=total]').inputValue() === '812.40' && await page.locator('main input[name=card]').inputValue() === '608.40', '2. a redraw keeps the total and the rest');
    await page.locator('main input[name=total]').fill('1,250.50');
    await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(600);
    const saved = await page.evaluate(() => { const S = SSApp.state(); return (((S.cashflow || {})[S.site] || {}).days || {})['2026-12-21'] || null; });
    ok(saved && saved.total === 1250.5, '2. "1,250.50" saves as 1250.50 (' + (saved && saved.total) + ')');
    await go('#/sales/2026-12-21');
    await page.locator('main input[name=tips]').fill('9x');
    ok(/Saved for .*Dec 21.*: total \$1,250\.50 · tips \$96\.00 · cash \$300\.00 · card \$608\.40\./.test(await page.locator('main .savedline').innerText().catch(() => '')), '2. a saved day shows its saved line under the form: ' + await page.locator('main .savedline').innerText().catch(() => 'none'));
    await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(400);
    ok(/Tips: numbers only/.test(await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '))), '2. letters in a money box are refused with a word');
    await shot('w22-sales');
  });

  // ---------- 3. I need the owner, storage refusing; the stop-time box ----------
  await step('3', async () => {
    await go('#/needowner', 'staff');
    await page.evaluate(() => { const set = Storage.prototype.setItem; window.__k2set = set;
      Storage.prototype.setItem = function (k, v) { if (/^ss-needowner-draft/.test(k)) throw new Error('QuotaExceededError'); return set.call(this, k, v); }; });
    await page.locator('main textarea').first().fill('Where do we keep the gift bags?');
    await page.evaluate(() => { document.activeElement.blur(); SSApp.route(); }); await page.waitForTimeout(400);
    ok(await page.locator('main textarea').first().inputValue() === 'Where do we keep the gift bags?', '3. the question stays across a redraw when storage refuses it');
    await page.getByRole('button', { name: 'Send to the owner' }).click(); await page.waitForTimeout(400);
    ok(await page.locator('main .sentok').count() === 1 && !(await page.locator('main .sendfail').isVisible()), '3. and it sends');
    await page.evaluate(() => { Storage.prototype.setItem = window.__k2set; });
    await page.evaluate(() => { const S = SSApp.state(), site = S.site, me = SSShifts.meName(), per = S.shifts.team[site].find(p => SSApp.samePerson ? SSApp.samePerson(p.n, me) : p.n === me);
      S.shifts.punches[site] = (S.shifts.punches[site] || []).filter(p => !(per && p.pid === per.id && !p.out));
      S.shifts.punches[site].push({ id: 'k2open', pid: per.id, who: per.n, in: new Date('2026-12-26T10:00:00').toISOString(), out: null, brk: 0 }); SSApp.save(true); });
    await go('#/clock', 'staff');
    const stopBox = page.locator('main .stopask select.stophr').first();
    ok(await stopBox.count() === 1, '3. the clock card asks when they stopped');
    await stopBox.selectOption('17'); await page.locator('main .stopask select.stopmin').first().selectOption('30');
    await syncRedraw(); await page.waitForTimeout(300);
    ok(await page.locator('main .stopask select.stophr').first().inputValue() === '17' && await page.locator('main .stopask select.stopmin').first().inputValue() === '30', '3. the stop time stays across a sync redraw');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id !== 'k2open'); SSApp.save(true); });
  });

  // ---------- 4. a box nobody expected ----------
  await step('4', async () => {
    await go('#/checkin', 'staff');
    const sb = page.locator('main details.surprisebox');
    if (!(await sb.evaluate(d => d.open))) await sb.locator('summary').click();
    await sb.locator('input').fill('Ingram');
    await syncRedraw(); await page.waitForTimeout(300);
    await page.locator('main details.surprisebox').getByRole('button', { name: 'Start checking it in' }).click(); await page.waitForTimeout(700);
    ok(/From: Ingram/.test(await page.locator('main .fromsaved').innerText().catch(() => '')), '4. the new box says From: Ingram');
  });

  // ---------- 5. Tax year month boxes take "31,200" ----------
  await step('5', async () => {
    await go('#/books');
    const may = page.locator('#salesbymonth input[aria-label="Sales typed for May"]');
    if (await may.count()) {
      await may.fill('31,200'); await may.dispatchEvent('change'); await page.waitForTimeout(800);
      const v = await page.evaluate(async () => { const y = await SSApp.books.compute(2026, SSApp.state().site); const m = y.months.find(x => /-05$/.test(x.k)); return m && m.typed; }).catch(() => 'n/a');
      ok(v === 31200, '5. "31,200" saves as 31200 on Tax year (' + v + ')');
      await may.fill('lots'); await may.dispatchEvent('change'); await page.waitForTimeout(300);
      ok(/Numbers only/.test(await may.evaluate(i => i.nextElementSibling.textContent)), '5. letters say Numbers only');
    } else ok(false, '5. the May box is on Tax year');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
