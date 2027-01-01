// Dec 27 anchor 14 playtests (a01, a10, a11, a12), staff day round 6:
//   1. A "Rough moment with a customer?" tile on staff Home opens the rude-customer help with its note box
//   2. An unknown barcode at check-in says "New book: type the title from the cover (optional)"; a surprise box has
//      "How many boxes?" and "Next box" (a count only)
//   3. A refund sent to the owner waits on top of Return or refund, with the owner's answer when it comes
//   4. The "store tablet" tip is the owner's only; Got it is kept per person (synced)
//   5. Cash training has a "Refund in cash" card and question
//   7. Quick start: a refused add keeps the PIN and the 16 or 17 box, and marks the name box
//   8. The cash training gate has "Can't now? Ask …" (sends a needed-today note); Home says to do it before the first shift
//   9. The quick note save names Customer pickup once
// (6, the softer "didn't clock out yesterday" words, is in tests/clock-w16-test.js.)
// Run: node tests/staff6-w25-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort()); // no book lookups: the barcode stays unknown
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  // Pin the clock: on a day Front desk has a demo shift and hasn't clocked in (e.g. Thu), Home leads with Clock in
  // and has no "A customer wants…" box (9 needs it). Mon Dec 28, 11 AM: not on the schedule, the box is there.
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.waitForFunction(() => window.SSShifts && window.SSRamp && SSApp.state().shifts, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 700); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

  // ---------- 1. Rough moment tile ----------
  await go('staff', '#/home', 900);
  const rough = page.locator('main a.tile', { hasText: 'Rough moment with a customer?' });
  ok(await rough.count() === 1 && await rough.getAttribute('href') === '#/away/rudeme', '1. staff Home has "Rough moment with a customer?" (opens #/away/rudeme)');
  const tiles = await page.locator('main .bigtiles').first().locator('a.tile b').allInnerTexts();
  const iNeed = tiles.indexOf('I need the owner'), iRough = tiles.indexOf('Rough moment with a customer?');
  ok(iNeed >= 0 && iRough > iNeed && iRough - iNeed <= 3, '1. it sits just after I need the owner, nothing before it moved (' + tiles.join(' / ') + ')');
  await rough.click(); await page.waitForTimeout(700);
  const rt = await main();
  ok(/Sorry that happened/.test(rt) && await page.locator('main .away-ans a', { hasText: 'I need the owner' }).count() >= 1 && await page.locator('main .away-ans button', { hasText: 'Send to the owner and managers' }).count() === 1, // w28: the button says who reads it
    '1. it opens the kind help, I need the owner and the note box');
  await shot('staff6-rough');

  // ---------- 2. check-in: unknown barcode words, boxes ----------
  await go('staff', '#/checkin', 900);
  await page.evaluate(() => { const d = document.querySelector('main details.surprisebox'); if (d) d.open = true; });
  await page.locator('main .surprisebox input').fill('Ingram');
  await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(800);
  const scan = page.locator('main input').filter({ hasNot: page.locator('[type=number]') }).nth(0);
  const scanBox = await page.evaluate(() => { const c = [...document.querySelectorAll('main .card input')].find(i => i.type !== 'number' && !i.closest('.fromline')); if (c) c.id = 'w25scan'; return !!c; });
  ok(scanBox, '2. a scan box is there');
  await page.locator('#w25scan').fill('9780000000017'); await page.locator('#w25scan').press('Enter'); await page.waitForTimeout(900);
  // fixw35 (anchor 23, a12): while "Title from the cover?" is open the row has no second title box; Skip brings it back
  await page.locator('main .titleask button', { hasText: /^Skip$/ }).click().catch(() => {}); await page.waitForTimeout(300);
  const lab = await page.locator('main .cilab').first().innerText().catch(() => '');
  ok(/New book: type the title from the cover \(optional\)/.test(lab), '2. unknown ISBN: "New book: type the title from the cover (optional)" (' + lab + ')');
  const bx = page.locator('main .boxcount input');
  ok(await bx.count() === 1, '2. a surprise box asks "How many boxes?"');
  await bx.fill('3'); await bx.dispatchEvent('change'); await page.waitForTimeout(300);
  ok(/Box 1 of 3\./.test(await page.locator('main .boxcount').innerText()), '2. "Box 1 of 3"');
  await page.locator('main .boxcount button', { hasText: 'Next box' }).click(); await page.waitForTimeout(300);
  ok(/Box 2 of 3\./.test(await page.locator('main .boxcount').innerText()) && /Box 2 of 3: scan each item in it/.test(await toasts()), '2. Next box: "Box 2 of 3", said in a toast');
  const rec = await page.evaluate(() => { const r = SSApp.state().receiving.find(x => x.ven === 'Ingram' && x.surprise); return r ? [r.boxes, r.boxOn, r.lines.length] : null; });
  ok(rec && rec[0] === 3 && rec[1] === 2 && rec[2] === 1, '2. the count is kept on the delivery (boxes 3, on box 2), nothing else changed: ' + JSON.stringify(rec));
  await page.locator('main .boxcount button', { hasText: 'Next box' }).click(); await page.waitForTimeout(300);
  ok(/Last box/.test(await page.locator('main .boxcount').innerText()) && await page.locator('main .boxcount button:visible').count() === 0, '2. on the last box: "Last box", no Next box');
  await shot('staff6-checkin');

  // ---------- 3. refund waiting on the owner ----------
  await clearToasts();
  const sentAt = await page.evaluate(() => { const A = SSApp, HB = A.handbook.HB(), now = new Date().toISOString();
    HB.awayLog.unshift({ id: 'ww25', at: now, by: A.me(), sit: 'refund', seen: false, amt: 25.32, ok: false, lim: 25, how: 'full', sent: now, phone: '608-555-0100' }); A.save(true); return now; });
  await go('staff', '#/away/refund', 900);
  const tm = await page.evaluate(s => new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), sentAt);
  let wt = await page.locator('main .refundwait').allInnerTexts();
  ok(wt.length === 1 && wt[0].includes('Waiting on the owner: $25.32 refund, sent ' + tm + '.'), '3. top of Return or refund: "Waiting on the owner: $25.32 refund, sent ' + tm + '" (' + wt.join(' | ') + ')');
  const topFirst = await page.evaluate(() => { const w = document.querySelector('main .refundwait'), a = document.querySelector('main .away-ans'); return !!(w && a && (w.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  ok(topFirst, '3. it sits above the refund questions');
  await page.evaluate(() => { const A = SSApp; A.ownerAsk('Return or refund: $25.32 asked. Not given yet.', true); const k = A.knowMine()[0]; k.done = 'reply'; k.reply = 'Yes, give it back in cash.';
    A.handbook.HB().awayLog.find(x => x.id === 'ww25').askId = k.id; A.save(true); });
  await go('staff', '#/away/refund', 900);
  wt = await page.locator('main .refundwait').allInnerTexts();
  ok(wt.length === 1 && /The owner answered: \$25\.32 refund/.test(wt[0]) && /Their answer: Yes, give it back in cash\./.test(wt[0]), '3. with the answer when it comes (' + wt.join(' | ') + ')');
  await shot('staff6-refundwait');

  // ---------- 4. store tablet tip: owner only, Got it per person ----------
  const tip = await page.evaluate(() => { const S = SSApp.state(), out = {};
    SSRamp.setMode('new'); try { localStorage.removeItem('shop-steady-tips'); localStorage.removeItem('shop-steady-uses'); } catch (e) {} if (S.ramp) delete S.ramp.tips;
    const run = t => { S.tier = t; const v = document.createElement('div'); v.innerHTML = '<div class="head"><h1>Store mode</h1></div>'; document.body.append(v); SSRamp.decorate(v, 'kiosk'); const c = v.querySelector('.coach'); return { v, c }; };
    const st = run('staff'); out.staff = !!st.c; st.v.remove();
    const ow = run('owner'); out.owner = ow.c ? ow.c.innerText : ''; const btn = ow.c && [...ow.c.querySelectorAll('button')].find(x => /Got it/.test(x.textContent)); if (btn) btn.click(); ow.v.remove();
    out.synced = JSON.stringify((S.ramp || {}).tips || {}); out.local = localStorage.getItem('shop-steady-tips') || '';
    const again = run('owner'); out.again = !!again.c; again.v.remove();
    return out; });
  ok(!tip.staff, '4. staff never get the "Turn this device into the store tablet" tip');
  ok(/Turn this device into the store tablet/.test(tip.owner), '4. the owner does');
  ok(/screen:kiosk/.test(tip.synced) && /\|screen:kiosk/.test(tip.local) && !tip.again, '4. Got it is kept for this person (synced ' + tip.synced + ', here ' + tip.local + ') and the tip stays away');
  await page.evaluate(() => SSRamp.setMode('expert'));

  // ---------- 5. cash training: refund card ----------
  await page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.trained = {}; SSApp.save(true); });
  await go('staff', '#/cashtrain', 800);
  const ct = await main();
  ok(/Refund in cash/.test(ct) && /Do the Return on the register first, then count the cash back from the drawer/.test(ct), '5. a "Refund in cash" card');
  ok(/A customer gets a cash refund\. What comes first\?/.test(ct) && await page.locator('main fieldset').count() === 7 && /answer 7 questions/.test(ct), '5. and a quiz question (7 now, all needed)');

  // ---------- 8. cash training gate: Can't now? Ask … ----------
  await go('staff', '#/till', 900);
  await page.locator('main details.tillcant > summary').click(); await page.waitForTimeout(150); // w32: under "Can't now? ›"
  const cant = page.locator('main .tillcantask');
  const ctext = await cant.innerText().catch(() => '');
  ok(await cant.count() === 1 && /^(Can't now\? )?Ask (the owner|\w+ \((owner|manager)\))/.test(ctext), '8. under "Can\'t now? ›": "' + ctext + '"');
  ok(await page.locator('main details.tillcant').count() === 1, '8. the paper ways stay, folded');
  await clearToasts(); await cant.click(); await page.waitForTimeout(400);
  const asked = await page.evaluate(() => SSApp.knowMine().some(a => /^TODAY: I haven't done the cash training yet/.test(a.q)));
  ok(asked && /Leave the drawer closed until they answer/.test(await page.locator('main .tillcantsent').innerText().catch(() => '')), '8. one tap sends a needed-today note and says to leave the drawer closed');
  await shot('staff6-gate');
  const fw = await page.evaluate(() => { const S = SSApp.state(); try { Object.keys(localStorage).filter(k => k.startsWith('ss-firstweek-hide')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).filter(p => !SSApp.samePerson(SSShifts.whoOf(S.site, p), SSApp.me())); S.tier = 'staff';
    const el = SSRamp.firstWeek(); return el ? el.innerText : ''; });
  ok(/Do this before your first shift: the register needs it/.test(fw), '8. Home before the first shift: "Do the 5-minute cash training before your first shift" (' + fw.replace(/\s+/g, ' ').slice(0, 90) + ')');

  // ---------- 9. quick note save: Customer pickup said once ----------
  await go('staff', '#/home', 900); await clearToasts();
  await page.locator('main .quickjot input, main .quickjot textarea').first().fill('The Midnight Library - Jordan Lee 608-555-0142').catch(() => {});
  if (!(await page.locator('main .quickjot').count())) { const box = page.locator('main textarea, main input[type=text]').first(); await box.fill('The Midnight Library - Jordan Lee 608-555-0142'); }
  await page.locator('main button', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(800);
  const jt = await toasts();
  ok(/Saved: The Midnight Library/.test(jt) && (jt.match(/Customer pickup/g) || []).length === 1, '9. one save toast names Customer pickup once (' + jt + ')');

  // ---------- 7. quick start: a refused add keeps what was typed ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; const st = S.setup[S.site] = S.setup[S.site] || {}; st.quick = st.quick || {}; st.quick.step = 2; st.quick.done = false; SSApp.save(true); location.hash = '#/start'; SSApp.route(); });
  await page.waitForTimeout(800);
  await page.locator('main input[type=password]').fill('4821');
  await page.locator('main label:has-text("16 or 17") input').check();
  await clearToasts(); await page.locator('main button', { hasText: /^Add$/ }).click(); await page.waitForTimeout(800);
  const kept = async () => [await page.locator('main input[type=password]').inputValue(), await page.locator('main label:has-text("16 or 17") input').isChecked(),
    await page.locator('main input[aria-label="Their name"]').getAttribute('aria-invalid'), await page.locator('main .qsbad').innerText().catch(() => '')];
  let k = await kept();
  // w33 (a01): said once, by the box (no toast copy)
  ok(/Type a name/.test(k[3]) && !/Type a name/.test(await toasts()) && k[0] === '4821' && k[1] === true, '7. "Type a name" keeps the PIN and the 16 or 17 box (' + k.slice(0, 2).join(', ') + ')');
  ok(k[2] === 'true' && /Type a name/.test(k[3]), '7. and marks the name box');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
  k = await kept();
  ok(k[0] === '4821' && k[1] === true && k[2] === 'true', '7. a redraw keeps them too (the PIN only in memory)');
  await page.locator('main input[aria-label="Their name"]').fill('Dana');
  ok(await page.locator('main .qsbad').count() === 0, '7. typing the name clears the mark');
  await shot('staff6-helper');
  const pinStored = await page.evaluate(() => JSON.stringify(SSApp.state()).includes('4821') || Object.keys(localStorage).some(x => (localStorage.getItem(x) || '').includes('"4821"')));
  ok(!pinStored, '7. the PIN is not saved anywhere before the add');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All staff6-w25 checks passed'); process.exit(fails ? 1 : 0);
})();
