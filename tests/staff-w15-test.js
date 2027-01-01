// Dec 27 anchor 4 playtests (a08, a10, a11, a12): saved means saved, for front desk.
//   1. Refund over the limit: the amount stays after Check; Send to the owner says when it went and that the answer shows
//      there; the decision row keeps the phone and "needed today", and shows the owner's answer once given; a list
//      swapped by a sync still keeps the send
//   2. The refund answer leads with one line ("You can do this." / "Over your limit: send it to the owner.") and one next
//      step; the rest folds under Why?; under $1 over says "32¢ over your $25.00 limit"
//   3. Pass on today's numbers: the ✓ line at once, a double tap adds one note, Note for the next shift shows the numbers
//   4. A saved request with a name: the toast links to Customer pickup, where it is listed
//   5. Locking the tablet clears messages; a ticked "Clock out" step can't be unticked while clocked out
//   6. A bookstore doesn't get the sick-guest (rental) cleanup guide
//   7. "Got it" on a first-time tip stays dismissed after a redraw and a reload
// Run: node tests/staff-w15-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  // Dec 27 anchor 8: the count-out folds until near the end of the shift (till.js); this test counts out at once, at any hour
  await page.addInitScript(() => new MutationObserver(() => document.querySelectorAll('details.tillout-fold:not([open])').forEach(d => { d.open = true; })).observe(document, { subtree: true, childList: true }));
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-26T10:03:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && window.SSUpkeep, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 700); };
  const main = () => page.locator('main').innerText();
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state();
    S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.away = Object.assign({}, hb.away); hb.away.lim = Object.assign({}, hb.away.lim, { refund: 25 }); SSApp.setStoreTax(5.5); SSApp.save(true); });

  // ---------- 2. one line and one next step ----------
  const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
  const fullCash = [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']];
  const amt = () => page.locator('main input[aria-label="Amount in dollars"]');
  const pin = () => page.locator('main .retpin').innerText();
  await go('staff', '#/away/refund');
  await answer(fullCash);
  let p = await pin();
  ok(/^→ (You can do this\. )?Full refund in cash if it's \$25\.00 or less\. Next: type the total on the receipt above and tap Check\.( Get .+ to hand over the cash, until you finish the cash training\.| Count the drawer in first.*)?$/.test(p) && /You can do this/.test(p) !== /hand over the cash/.test(p), 'one line, one next step: ' + p);
  const why = page.locator('main details.retwhy');
  ok(await why.count() === 1 && !(await why.evaluate(d => d.open)) && /Why\?/.test(await why.locator('summary').innerText()), 'the other rules fold under "Why?"');
  ok(!/Then check the amount above against your limit/.test(await main()) && !/Over \$25\.00\? Type the amount above/.test(await main()), 'the folded rules are not on the screen until Why? is opened');
  await page.locator('main .retpin .amtnow').click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Amount in dollars'), 'the next step puts the cursor in the amount box');
  await amt().fill('20'); await page.waitForTimeout(150);
  ok(/^→ (You can do this\. )?Full refund in cash: \$20\.00\. Inside your \$25\.00 limit\. Next: tap Check my limit\.( Get .+ to hand over the cash, until you finish the cash training\.| Count the drawer in first.*)?$/.test(await pin()), '$20: ' + (await pin()));
  await amt().fill('25.32'); await page.waitForTimeout(150);
  p = await pin();
  ok(/^→ Over your limit: send it to the owner\. \$25\.32 with tax is 32¢ over your \$25\.00 limit\.( Send to the owner ›)?$/.test(p), '$25.32 with 5.5% tax: ' + p);
  await shot('staff-w15-refund-line');

  // ---------- 1. the amount stays; the send is kept and shown ----------
  await page.locator('main .awayres').evaluate(() => 0).catch(() => 0);
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(500);
  ok(await amt().inputValue() === '25.32', 'after Check the amount stays in the box (' + (await amt().inputValue()) + ')');
  p = await pin();
  ok(/32¢ over your \$25\.00 limit\.$/.test(p), 'and the line still says over the limit (the send step is just above, once): ' + p);
  ok(/^Over your \$25\.00 limit: send it to the owner\. \$25\.32 with tax is 32¢ over your \$25\.00 limit\./.test(await page.locator('main .awayres').innerText()), 'the Check result says 32¢ over too');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
  ok(await amt().inputValue() === '25.32' && /32¢ over/.test(await pin()), 'after a redraw: still $25.32 and still over the limit');
  const nLog = () => page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog.filter(x => x.sit === 'refund' && x.amt === 25.32).length; });
  await clearToasts();
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(400);
  ok(await nLog() === 1 && await page.locator('.toast button', { hasText: 'Record it again' }).count() === 1, 'a second Check on the kept amount adds nothing (offers Record it again)');
  await clearToasts();
  // a sync swaps the saved list for an equal copy before the send
  await page.evaluate(() => { const S = SSApp.state(), hb = S.handbook[S.site]; hb.awayLog = JSON.parse(JSON.stringify(hb.awayLog)); });
  await page.fill('main .awayres input[type=tel]', '715-555-0199');
  await page.locator('main button', { hasText: 'Send to the owner (needed today)' }).click(); await page.waitForTimeout(500);
  const sent = page.locator('main .sentowner');
  ok(await sent.count() === 1 && /^✓ Sent to the owner at 10:03 AM \(needed today\)\. Customer: phone on file\. Their answer shows here\.$/.test((await sent.innerText()).trim()), 'right there: "Sent to the owner at 10:03 AM ... Their answer shows here." (' + (await sent.count() ? await sent.innerText() : 'none') + ')');
  const e = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog.find(x => x.sit === 'refund' && x.amt === 25.32); });
  ok(e && e.sent && e.hasPh && (await page.evaluate(id => { const S = SSApp.state(); return ((((S.custmem || {})[S.site] || {}).gcc || {})[id] || {}).ph || ''; }, e && e.id)) === '715-555-0199' && e.askId, 'the saved decision (not the old copy) has the send, the phone and the owner question');
  const ask = await page.evaluate(id => (SSApp.knowAsksAbout(a => a.id === id)[0] || {}).q || '', e && e.askId);
  ok(/^TODAY: A customer wants a refund or return: \$25\.32 asked, over the \$25\.00 limit\. Not given yet\./.test(ask) && /Customer phone on file\./.test(ask) && !/555/.test(ask), 'the owner gets it as needed today, with the phone (fixp12: the number in the private area, not the words)');
  ok(/32¢ over/.test(await pin()) && !/Next:/.test(await pin()) && await page.locator('main .awayres .sentok').count() === 0, 'one status line: the line says over, only the box above says sent: ' + (await pin()));
  await shot('staff-w15-sent');
  await go('staff', '#/away');
  let row = await page.locator('main section[aria-label="What you asked or decided today"]').innerText();
  ok(/customer phone on file/.test(row) && !/555-0199/.test(row) && /Waiting for the owner: \$25\.32 cash refund \(over your limit\)/.test(row) && /sent 10:03 AM/.test(row), 'the decision row keeps the phone and "needed today": ' + row.replace(/\s+/g, ' ').slice(0, 200));
  // the owner answers under Asked of you
  await page.evaluate(id => { const a = SSApp.knowAsksAbout(x => x.id === id)[0]; Object.assign(a, { reply: 'Yes, give it back in cash.', repliedBy: 'Owner', repliedAt: new Date().toISOString(), done: 'reply' }); SSApp.save(true); }, e.askId);
  await go('staff', '#/away');
  row = await page.locator('main section[aria-label="What you asked or decided today"]').innerText();
  ok(/The owner answered/.test(row) && /Their answer: Yes, give it back in cash\./.test(row), 'once answered, the row shows the owner\'s answer');
  await go('staff', '#/away/refund');
  // fixp17 (p39): the card opened again starts clean for the next customer; the answer stays in the line on top
  ok(/Their answer: Yes, give it back in cash\./.test(await page.locator('main .refundwait').first().innerText()), 'and so does the line on top of the return card');
  // under $1 over, no tax rate: the cents are said plainly; far over: the plain words
  await page.evaluate(() => { SSApp.setStoreTax(null); });
  await go('staff', '#/away/refund');
  await answer(fullCash);
  await amt().fill('25.50'); await page.waitForTimeout(150);
  ok(/\$25\.50 is 50¢ over your \$25\.00 limit\./.test(await pin()) && !/with tax/.test(await pin()), '$25.50, no tax rate: "$25.50 is 50¢ over your $25.00 limit"');
  await amt().fill('40'); await page.waitForTimeout(150);
  ok(/That's over your \$25\.00 limit\./.test(await pin()) && !/¢/.test(await pin()), '$40: "That\'s over your $25.00 limit"');

  // ---------- 4. a saved request links to Customer pickup ----------
  await go('staff', '#/home');
  await clearToasts();
  await page.evaluate(() => SSApp.jotAdd('The Hearth Keeper', 'Sample Reader', '715-555-0142', {}));
  await page.waitForTimeout(400);
  const link = page.locator('.toast a.mysavedlink');
  ok(await link.count() === 1 && await link.getAttribute('href') === '#/pickup' && /Customer pickup/.test(await link.innerText()), 'the save message links to Customer pickup (Saved requests)');
  await link.click(); await page.waitForTimeout(900);
  ok(/#\/pickup/.test(page.url()) && /Saved requests/.test(await main()) && /The Hearth Keeper/.test(await main()), 'and the request is listed there');
  await clearToasts();
  await page.evaluate(() => SSApp.jotAdd('does anyone have the new Wimpy Kid'));
  await page.waitForTimeout(400);
  ok(await page.locator('.toast a.mysavedlink').getAttribute('href').catch(() => '') === '#/jot/mine', 'a note with no name still links to Saved by you today');
  await clearToasts();

  // ---------- 3. pass on today's numbers ----------
  if (await page.evaluate(() => SSApp.drawerOn())) {
    await go('manager', '#/till');
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; S.handoff = []; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
    await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
    await page.fill('input[name="b20"]', '9'); await page.fill('input[name="b10"]', '1');
    await page.locator('main input[aria-label*="ash sales"], main label:has-text("Cash sales") input').first().fill('40');
    await page.locator('main button', { hasText: /^Finish/ }).first().click(); await page.waitForTimeout(500);
    if (await page.locator('main button', { hasText: /^Finish/ }).count()) { await page.locator('main button', { hasText: /^Finish/ }).first().click(); await page.waitForTimeout(500); }
    // a sync swaps the sessions for equal copies, then a quick double tap
    const tapped = await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = JSON.parse(JSON.stringify(st.sessions));
      const bt = [...document.querySelectorAll('main button')].find(x => x.textContent === "Pass on today's numbers"); if (!bt) return false; bt.click(); bt.click();
      return document.querySelector('main .sharenums') ? 'still the form' : (document.querySelector('main').innerText.match(/✓ Today's numbers passed on[^\n]*/) || [''])[0]; });
    ok(/^✓ Today's numbers passed on\./.test(tapped), 'the first tap turns the button into the ✓ line at once (' + tapped + ')');
    const notes = await page.evaluate(() => (SSApp.state().handoff || []).filter(n => n.numbers).length);
    ok(notes === 1, 'a double tap passes them on once (' + notes + ' notes)');
    ok(await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.some(x => x.shared && x.sharedId); }), 'the saved count remembers it was passed on');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
    ok(/✓ Today's numbers passed on/.test(await main()) && await page.locator('main button', { hasText: "Pass on today's numbers" }).count() === 0, 'after a redraw: still passed on, no button');
    await go('manager', '#/handoff');
    ok(/Today's numbers: Cash sales \$40\.00\. Drawer balanced\./.test(await main()), 'Note for the next shift shows "Today\'s numbers"');
  } else ok(true, 'drawer is off in the demo: pass-on checks skipped');

  // ---------- 5. lock clears messages; Clock out follows the clock ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.shifts.checks = {};
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).map(p => Object.assign(p, { out: p.out || p.in }));
    const me = S.shifts.team[S.site].find(x => x.n === SSShifts.meName()); if (me) S.shifts.punches[S.site].push({ id: 'w15me', pid: me.id, who: me.n, in: new Date(Date.now() - 36e5).toISOString(), out: new Date(Date.now() - 6e4).toISOString(), brk: 0 }); // anchor 7: a shift today to clock out of
    S.shifts.lists[S.site] = { open: ['Clock in'], close: ['Lights off, doors locked', 'Clock out'] }; SSApp.save(true); });
  await go('staff', '#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  const co = page.locator('main .cl-steps .checkrow', { hasText: 'Clock out' }).locator('input[type=checkbox]');
  await co.click(); await page.waitForTimeout(400);
  ok(await co.isChecked(), 'clocked out: "Clock out" ticks');
  await clearToasts();
  await co.click(); await page.waitForTimeout(400);
  const tt = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  ok(await co.isChecked() && /follows the time clock/.test(tt), 'and can\'t be unticked while clocked out (' + tt + ')');
  ok(await page.evaluate(() => { const c = SSApp.state().shifts.checks; return Object.values(c).some(d => Object.values(d).some(x => /Clock out/.test(x.t))); }), 'the tick is still saved');
  await page.evaluate(() => { localStorage.setItem('shop-steady-kiosk', SSApp.state().site); document.body.classList.add('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  await go('owner', '#/kiosk', 1000);
  for (const k of '1111') await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
  { const en = page.locator('main .pinkeys button[aria-label="Enter"]'); if (await en.count()) await en.tap(); }
  await page.waitForTimeout(700);
  await page.evaluate(() => SSApp.toast('You are $2.00 over. Count once more, bill by bill.'));
  ok(await page.locator('.toast').count() >= 1, 'a message is up');
  await page.evaluate(() => SSApp.lockNow()); await page.waitForTimeout(500);
  ok(await page.locator('.toast').count() === 0 && /#\/kiosk/.test(page.url()), 'locking the tablet clears it from Who\'s working?');
  await page.evaluate(() => { const S = SSApp.state(); S.kioskWho = null; localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.save(true); });

  // ---------- 6. no rental guide at a bookstore ----------
  await go('staff', '#/upkeep', 900);
  const guides = await page.locator('main .up-guides a').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(guides.length > 3 && !guides.includes('#/lesson/sickclean') && !/Sick-guest/.test(await main()), 'bookstore: no sick-guest cleanup guide (' + guides.length + ' guides)');
  ok(await page.evaluate(() => { const U = window.SSUpkeepData, g = U.GUIDES.find(x => x.id === 'sickclean'); return U.fits(g, 'rooms') && !U.fits(g, 'books') && !U.fits(g, 'other') && U.fits({}, 'books'); }), 'it fits stores with guest rooms or client homes only');

  // ---------- 7. Got it stays dismissed ----------
  await page.evaluate(() => { SSApp.setHelpLevel('new'); localStorage.removeItem('shop-steady-tips'); });
  await go('staff', '#/needowner', 900);
  const coach = page.locator('main .coach');
  if (await coach.count()) {
    await coach.locator('button', { hasText: 'Got it' }).click(); await page.waitForTimeout(300);
    ok(await coach.count() === 0, 'Got it removes the tip');
    await page.locator('main textarea').first().fill('Where is the spare tape?'); await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
    ok(await page.locator('main .coach').count() === 0, 'it stays gone after typing and a redraw');
    await page.reload(); await page.waitForTimeout(1200); await go('staff', '#/needowner', 900);
    ok(await page.locator('main .coach').count() === 0, 'and after a reload');
  } else ok(false, 'a first-time tip shows on I need the owner');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
