// Dec 27 anchor 8 playtests (a03, a04, a05, a06, a08): calmer Money, and setup that fits the store.
//   1. Today's sales: "Closed that day" on a day with no sales; Money's "days have no sales" skips closed days
//   2. Expenses: the reader's explainers sit under Add expense, so the button stays under the fields on a phone
//   3. Hourly people with shifts later on: "shifts are scheduled from Jan 4; their pay counts once they clock in",
//      the same words on Money and the Weekly summary
//   4. Receipt photo: kept across a redraw (a sync), shown as a thumbnail with "Photo attached", saved with the expense;
//      no screen tip promises the reading when it is off
//   5. Backups: a download made on another device counts (duties[site].dlAt), and says so
//   6. Purchase history: plain words for other kinds, and "I bought stock ›" opens Expenses with Inventory purchases
//   7. Schedule: an empty week offers "Start this week from last week's clock-ins" (15-minute times, Undo); the owner's
//      first-visit tip is not "Ask the owner or a manager"
//   8. Store name and kind: Save goes back to the top, not an empty spot far down
// Run: node tests/money3-w19-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// a tiny valid PNG (1x1)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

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
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T19:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.daySales && SSApp.noPaySay && SSApp.VIEWS.expenses && SSApp.VIEWS.buyhistory, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const shot = async n => { if (OUT) await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }); };

  // ---------- the store: typed sales from Dec 20, no register ----------
  await page.evaluate(() => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state(), site = S.site;
    S.register = S.register || {}; S.register.sites = S.register.sites || {}; S.register.sites[site] = Object.assign(S.register.sites[site] || {}, { set: { kind: 'square' } });
    S.tax = Object.assign(S.tax || {}, { opened: '2026-12-20' });
    S.cashflow = S.cashflow || {}; S.cashflow[site] = S.cashflow[site] || {};
    S.cashflow[site].days = { '2026-12-20': { total: 300, cash: 100, card: 200, tax: 15, at: '2026-12-20T20:00:00Z' }, '2026-12-21': { total: 300, cash: 100, card: 200, tax: 15, at: '2026-12-21T20:00:00Z' } };
    S.shifts.closed = {}; S.duties = {};
    if (SSApp.handbook && SSApp.handbook.hoursOf) SSApp.handbook.hoursOf = () => null; // every day counts, whatever the sample hours say
    SSApp.save(true);
  });

  // ---------- 1. Closed that day ----------
  await go('owner', '#/money', 1800);
  let head = await page.locator('main').innerText();
  const m1 = head.match(/(\d+)\s+of (\d+) days have no sales/);
  ok(!!m1, '1. Money: "N of M days have no sales" before (' + (m1 ? m1[0] : head.slice(0, 120).replace(/\n/g, ' ')) + ')');
  await go('owner', '#/sales/2026-12-25', 900);
  const shutBtn = page.locator('main button.shutday');
  ok(await shutBtn.count() === 1 && /Closed that day/.test(await shutBtn.innerText()), '1. Today\'s sales: a day with no sales has "Closed that day"');
  await shutBtn.click(); await page.waitForTimeout(700);
  ok(await page.evaluate(() => !!(SSApp.state().shifts.closed[SSApp.state().site] || {})['2026-12-25']), '1. it is kept with the Schedule\'s closed days (the Close card\'s store)');
  ok(/Marked closed on/.test(await main()) && await page.locator('main button.shutday').count() === 0, '1. the day then says "Marked closed", with "It was open"');
  await shot('w19-1-closed');
  await go('owner', '#/sales/2026-12-26', 700);
  await page.locator('main button.shutday').click(); await page.waitForTimeout(500);
  await go('owner', '#/money', 1800);
  head = await main();
  const m2 = head.match(/(\d+)\s+of (\d+) days have no sales/);
  ok(m1 && (!m2 || (+m2[2] === +m1[2] - 2 && +m2[1] === +m1[1] - 2)), '1. Money: the two closed days are not counted (' + (m2 ? m2[0] : 'no gap line') + ')');
  const tm = await page.evaluate(async () => { const m = await SSApp.daySales.thisMonth(false); return m.gap; });
  ok(!tm || tm.of === +m1[2] - 2, '1. thisMonth leaves the closed days out of the count');
  // "It was open" puts it back
  await go('owner', '#/sales/2026-12-26', 700);
  await page.locator('main .dayshut button', { hasText: 'It was open' }).click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !(SSApp.state().shifts.closed[SSApp.state().site] || {})['2026-12-26']), '1. "It was open" takes the mark off');

  // ---------- 2. Expenses on a phone: Add expense right under the fields ----------
  await go('owner', '#/expenses', 900);
  await page.locator('main form select[name=cat]').selectOption('Supplies');
  await page.locator('main form input[name=amt]').fill('42');
  await page.waitForTimeout(300);
  const order = await page.evaluate(() => { const f = document.querySelector('main form.card.grid'), btn = f.querySelector('button[type=submit]'), rr = f.querySelector('.rr');
    return { rrAfter: !!rr && !!(btn.compareDocumentPosition(rr) & Node.DOCUMENT_POSITION_FOLLOWING), rrText: rr ? rr.innerText : '' }; });
  ok(order.rrAfter && /What this does to your books|Proof/.test(order.rrText), '2. the explainers ("What this does to your books", "Proof") come after Add expense');

  // ---------- 4. receipt photo kept across a redraw, then saved ----------
  await go('owner', '#/expenses', 900);
  await page.locator('main form input[type=file][name=photo]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForTimeout(1500);
  ok(await page.locator('main .rcptthumb img').count() === 1 && /Photo attached/.test(await page.locator('main .rcptthumb').innerText()), '4. a picked photo shows a thumbnail and "Photo attached" before saving');
  await page.evaluate(() => SSApp.route()); // a sync redraw
  await page.waitForTimeout(800);
  ok(await page.locator('main .rcptthumb img').count() === 1, '4. after a redraw (a sync) the photo is still attached');
  await page.locator('main .rcptthumb').scrollIntoViewIfNeeded(); await shot('w19-4-photo');
  await page.locator('main form select[name=cat]').selectOption('Supplies');
  await page.locator('main form input[name=amt]').fill('18.50');
  await page.locator('main form input[name=payee]').fill('Paper shop w19');
  await page.locator('main form button[type=submit]').click();
  await page.waitForTimeout(1500);
  const saved = await page.evaluate(() => { const x = SSApp.state().exp.find(e => e.payee === 'Paper shop w19'); return x ? { receipt: !!x.receipt, data: !!(SSApp.state().receiptsLocal || {})[x.id] } : null; });
  ok(saved && saved.receipt && saved.data, '4. the saved expense keeps the photo (attach first, then type, then Add expense)');
  ok(await page.locator('main .rcptthumb img').count() === 0, '4. the next expense starts with no photo');
  const src = n => fs.readFileSync(path.join(ROOT, 'app', n), 'utf8');
  ok(!/expenses:'Take the receipt photo first: the app reads it/.test(src('backroom-data.js')) && /expenses:'Add the receipt photo as proof/.test(src('backroom-data.js')), '4. the Expenses screen tip no longer promises the reading');
  ok(!/the app fills the form and you check it/.test(src('runweek.js')) && /A\.ai\.ready\(\)\s*\?\s*'Take the photo first/.test(src('taxlog.js')), '4. first-week task and Tax records say "reads it" only when reading is on');

  // ---------- 3. shifts scheduled later this month ----------
  await page.evaluate(() => {
    const S = SSApp.state(), site = S.site, T = S.shifts.team[site];
    T.push({ id: 'w19pat', n: 'Pat W', tier: 'staff', start: '2026-12-01' });
    T.push({ id: 'w19lee', n: 'Lee W', tier: 'staff', start: '2026-12-01' });
    S.pay = S.pay || {}; S.pay.people = S.pay.people || {};
    S.pay.people.w19pat = { rate: 15 }; S.pay.people.w19lee = { rate: 16 };
    S.shifts.sched[site] = (S.shifts.sched[site] || []).filter(s => s.who !== 'Pat W' && s.who !== 'Lee W').concat([{ id: 'w19s1', date: '2027-01-04', start: '10:00', end: '15:00', who: 'Pat W' }, { id: 'w19s2', date: '2027-01-05', start: '10:00', end: '15:00', who: 'Lee W' }]);
    SSApp.save(true);
  });
  const np = await page.evaluate(() => SSApp.noPaySay(['Pat W', 'Lee W', 'Kim Nobody'], '2026-12-27', 'this month'));
  ok(np.later === 'Pat W and Lee W: shifts are scheduled from Jan 4; their pay counts once they clock in.', '3. the shared words: "' + np.later + '"');
  ok(/^Kim Nobody has hourly pay but no clock-ins or shifts this month, so that pay is not in Left over\.$/.test(np.none), '3. nobody scheduled: the old line, same wording as the Weekly summary');
  await go('owner', '#/money', 1800);
  const mt = await main();
  ok(/Pat W and Lee W: shifts are scheduled from Jan 4; their pay counts once they clock in\./.test(mt) && !/Pat W[^.]*hourly pay but no clock-ins/.test(mt), '3. Money says the shifts are scheduled, not "no clock-ins or shifts"');
  await go('owner', '#/week', 2200);
  const wt = await main();
  ok(/shifts are scheduled from Jan 4; their pay counts once they clock in\./.test(wt) && !/Pat W[^.]*hourly pay but no clock-ins/.test(wt), '3. the Weekly summary says the same');

  // ---------- 5. a download made on another device ----------
  await page.evaluate(() => { const S = SSApp.state(); delete S.lastExport; S.duties = S.duties || {}; S.duties[S.site] = Object.assign(S.duties[S.site] || {}, { dlAt: new Date(Date.now() - 36e5).toISOString() }); SSApp.save(true); });
  await go('owner', '#/setup', 1000);
  ok(/Last complete download \(on another device\)/.test(await main()), '5. Setup: "Last complete download (on another device)" from the store\'s own record');
  ok(await page.evaluate(() => { const l = SSApp.lastDownload(); return !!l && l.here === false; }), '5. lastDownload reads duties[site].dlAt');
  const setupSrc = src('setup.js');
  ok(/A\.D\.SITES\.forEach\(x => \(\(du\[x\.id\] = du\[x\.id\] \|\| \{\}\)\.dlAt = S\(\)\.lastExport\)\)/.test(setupSrc), '5. a complete download saves the time in each store\'s duties (synced, owner only)');

  // ---------- 6. Purchase history for a salon ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { type: 'salon' }); SSApp.save(true); });
  await go('owner', '#/buyhistory', 900);
  let ht = await main();
  ok(!/Every title you bought|PRH portal/.test(ht) && /Everything you bought for resale/.test(ht), '6. Purchase history: plain words for a salon');
  const buy = page.locator('main a.buystock');
  ok(await buy.count() === 1 && /I bought stock/.test(await buy.innerText()), '6. "I bought stock ›" is there');
  await buy.click(); await page.waitForTimeout(1000);
  ok(/#\/expenses/.test(await page.evaluate(() => location.hash)) && await page.locator('main form select[name=cat]').inputValue() === 'Inventory purchases', '6. it opens Expenses with Inventory purchases picked');
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].type = 'bookstore'; SSApp.save(true); });
  await go('owner', '#/buyhistory', 900);
  ht = await main();
  ok(/Every title you bought/.test(ht), '6. a bookstore keeps its own words');

  // ---------- 7. Schedule from last week's clock-ins ----------
  await page.evaluate(() => {
    const S = SSApp.state(), site = S.site, T = S.shifts.team[site], alex = T.find(p => /^Alex/.test(p.n));
    S.shifts.sched[site] = (S.shifts.sched[site] || []).filter(s => s.date < '2026-12-27' || s.date > '2027-01-02');
    S.shifts.punches[site] = [
      { id: 'w19p1', pid: alex.id, who: alex.n, in: new Date('2026-12-21T10:07:00').toISOString(), out: new Date('2026-12-21T15:52:00').toISOString(), brk: 0 },
      { id: 'w19p2', pid: alex.id, who: alex.n, in: new Date('2026-12-23T09:01:00').toISOString(), out: new Date('2026-12-23T13:00:00').toISOString(), brk: 0 },
    ];
    S.shifts.away = {};
    SSApp.save(true);
  });
  await go('owner', '#/schedule', 1200);
  const fc = page.locator('main .fromclock button', { hasText: /clock-ins/ }); // Expert's "?" for the tucked line sits in the same box
  ok(await fc.count() === 1 && /Start this week from last week's clock-ins/.test(await fc.innerText()), '7. an empty week offers "Start this week from last week\'s clock-ins"');
  await shot('w19-7-fromclock');
  await fc.click(); await page.waitForTimeout(300); await page.locator('main .fromclockask button.fromclockyes').click(); await page.waitForTimeout(900); // w25: a list first, then Add
  const made = await page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].filter(s => s.date >= '2026-12-27' && s.date <= '2027-01-02').map(s => [s.date, s.start, s.end, s.who.replace(/ \(sample\)/, '')].join(' ')).sort());
  ok(made.length === 2 && /^2026-12-28 10:00 15:45 Alex/.test(made[0]) && /^2026-12-30 09:00 13:00 Alex/.test(made[1]), '7. shifts on the same weekdays, to the nearest 15 minutes (' + made.join(', ') + ')');
  ok(await page.locator('main .fromclock').count() === 0, '7. with shifts in the week, the offer goes away');
  await page.locator('.toast button', { hasText: 'Undo' }).first().click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => !SSApp.state().shifts.sched[SSApp.state().site].some(s => s.date >= '2026-12-27' && s.date <= '2027-01-02')), '7. Undo takes them back');
  await go('manager', '#/schedule', 1000);
  ok(await page.locator('main .fromclock button', { hasText: /clock-ins/ }).count() === 1, '7. a manager gets it too');
  await go('staff', '#/schedule', 1000);
  ok(await page.locator('main .fromclock').count() === 0, '7. staff do not');
  const tips = await page.evaluate(() => { const S = SSApp.state(), out = {}; for (const t of ['owner', 'staff']) { S.tier = t; const el = window.SSRamp.explain('schedule'); out[t] = el ? el.innerText : ''; } return out; });
  ok(!/Ask the owner or a manager/.test(tips.owner) && /Tap a day/.test(tips.owner), '7. the owner\'s tip is the owner\'s ("' + tips.owner.split('\n')[0] + '")');
  ok(/No shifts\? Ask the owner or a manager/.test(tips.staff), '7. staff still read "No shifts? Ask the owner or a manager."');

  // ---------- 8. Store name and kind: Save goes to the top ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { name: '' }); SSApp.save(true); });
  await go('owner', '#/home', 1500);
  const card = page.locator('main .sitesetup');
  ok(await card.count() === 1, '8. Today shows the name and kind card');
  await card.locator('input[type=text]').fill('Corner Shop W19');
  const sv = card.locator('button', { hasText: /^Save/ }).first();
  await sv.scrollIntoViewIfNeeded();
  const yBefore = await page.evaluate(() => window.scrollY);
  await sv.click(); await page.waitForTimeout(1200);
  const yAfter = await page.evaluate(() => window.scrollY);
  ok(yAfter === 0 && await page.locator('main .sitesetup').count() === 0, '8. after Save the card is gone and the screen is at the top (was ' + Math.round(yBefore) + 'px down, now ' + yAfter + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
