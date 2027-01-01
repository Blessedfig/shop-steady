// Run: node tests/usedbuy-f1-test.js [screenshot folder]
// Buying used books from the public (app/usedin.js step 6, #/usedin/visits; app/till.js A.tillPayOut):
//   A. rules: what was paid is split over the books by sticker price (or a typed cost), to the cent; month totals
//   B. Front desk records a visit: ticks today's books, seller, cash inside the starter limit. Each book gets its share
//      as cost, the cash goes on the counted-in drawer's Paid out list, and Expenses wait for a manager
//   C. over the limit: "Save the visit" (it goes to the owner for an OK), nothing paid; the owner sees it waiting and OKs it
//   D. store credit (an entry on the gift card and store credit list, feature 3) and a donation ($0 cost, donated)
//   E. the history: the owner sees sellers, money, month totals, average % of sticker and the buy-record line; the
//      manager opening it adds the Front desk cash buy to Expenses once; Front desk sees only their own visits, no money
//   F. Quick close (nobody counted in): the cash waits and the closing count lists it and takes it off
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const U = require(path.join(ROOT, 'app', 'usedin.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
{
  const s = U.splitCost([{ id: 'a', price: 6, qty: 1 }, { id: 'b', price: 4, qty: 2 }, { id: 'c', price: 2, qty: 3 }], 10);
  ok(s.a === 3 && s.b === 2 && Math.abs(s.c - 1) < 0.011, 'A. $10 over $20 of stickers: $3, $2 each, $1 each (' + JSON.stringify(s) + ')');
  const t = U.splitCost([{ id: 'a', price: 6, qty: 1 }, { id: 'b', price: 4, qty: 2 }, { id: 'c', price: 2, qty: 3 }], 10);
  ok(Math.abs(t.a + t.b * 2 + t.c * 3 - 10) < 0.03, 'A. the shares add back to what was paid');
  const typed = U.splitCost([{ id: 'a', price: 6, qty: 1, cost: 1 }, { id: 'b', price: 6, qty: 1, cost: 3 }], 4);
  ok(typed.a === 1 && typed.b === 3, 'A. a typed cost is kept as the weight');
  ok(U.splitCost([{ id: 'a', price: 6, qty: 1 }], 0).a === 0, 'A. a donation: $0 cost');
  const v = U.visitSums([{ day: '2026-12-31', deal: 'cash', taken: 5, sticker: 20, cost: { cash: 5 } }, { day: '2026-12-30', deal: 'credit', taken: 2, sticker: 10, cost: { credit: 4 } },
    { day: '2026-12-29', deal: 'donation', taken: 3, sticker: 9 }, { day: '2026-12-29', deal: 'cash', taken: 9, status: 'ask', cost: { cash: 90 } }, { day: '2026-11-30', deal: 'cash', taken: 1, cost: { cash: 1 } }], '2026-12');
  ok(v.n === 3 && v.books === 10 && v.cash === 5 && v.credit === 4 && v.donated === 3 && v.pct === 30, 'A. month totals leave out asks and other months; 30% of sticker (' + JSON.stringify(v) + ')');
  ok(U.visitSums([{ day: '2026-12-31', deal: 'cash', taken: 5, sticker: 20 }], '2026-12').cash === 0, 'A. a Front desk copy (no money in it) adds no money');
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(600); };
  const txt = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const me = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; SSApp.save(true); return SSApp.me(); });
  // a pile: two books priced today, one tier line from yesterday; the drawer is on and counted in
  const fresh = (lines) => page.evaluate(([L, who]) => { const S = SSApp.state(), now = new Date().toISOString(), y = new Date(Date.now() - 864e5).toISOString();
    S.usedin = S.usedin || {}; S.usedin[S.site] = { lines: L.map(l => Object.assign({ kind: 'used', status: 'pile', printed: 0, by: who, at: l.old ? y : now }, l)), visits: [] };
    S.exp = (S.exp || []).filter(x => !/^ubv-/.test(x.id));
    SSApp.setDrawer(true); S.till = S.till || {}; S.till.trained = S.till.trained || {}; S.till.trained[who] = true; /* fixp6: cash from the drawer needs cash training */ S.till.sites = S.till.sites || {};
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, mode: 'full', sessions: [{ id: 'cin', site: S.site, who, inAt: now, inTotal: 150, inWant: 150, events: [] }] };
    SSApp.save(true); }, [lines, me]);
  const L3 = [{ id: 'l1', code: 'U9780140449136G', title: 'The Odyssey', cond: 'G', price: 6, qty: 1 }, { id: 'l2', code: 'U9780000000019V', title: 'Small Gods', cond: 'V', price: 4, qty: 2 },
    { id: 'l3', kind: 'tier', code: 'UT0200', title: 'Used book $2', price: 2, qty: 3, old: true }];
  const visitBox = () => page.locator('#ub-visit');
  const usedState = () => page.evaluate(() => { const S = SSApp.state(), u = S.usedin[S.site], st = S.till.sites[S.site];
    return { lines: u.lines, visits: u.visits, events: (st.sessions.find(x => !x.closeAt) || { events: [] }).events, later: st.outLater || [], exp: (S.exp || []).filter(x => /^ubv-/.test(x.id)) }; });

  await step('B', async () => {
    await fresh(L3); await go('#/usedin', 'staff');
    ok(await visitBox().count() === 1 && await visitBox().evaluate(d => d.open), 'B. step 6 "Record the visit" opens by itself with today\'s books waiting');
    ok(/Buying them\? Record the visit/.test(await page.locator('main .ub-pileoffer').innerText()), 'B. the pile offer links to it');
    const t = await visitBox().innerText();
    ok(/3 books ticked · \$14\.00 on our stickers/.test(t), 'B. today\'s books are ticked, yesterday\'s tier line is not (' + (t.match(/\d+ books? ticked[^\n]*/) || [''])[0] + ')');
    ok(/Up to \$20\.00 cash per visit is yours to pay \(starter limit; the owner can change it\)/.test(t), 'B. the starter cash limit is said plainly');
    await visitBox().getByRole('button', { name: /Use the offer: \$3\.50/ }).click();
    ok(await visitBox().getByLabel('Amount').inputValue() === '3.50', 'B. "Use the offer" fills the cash ($3.50 = 25% of $14)');
    await visitBox().getByLabel('Amount').fill('4');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(300);
    let st = await usedState();
    ok(st.visits.length === 0, 'B. no seller name: not saved');
    await visitBox().getByLabel('Seller\'s name').fill('Pat Example'); await visitBox().getByLabel('Seller\'s phone (optional)').fill('555-0142');
    await visitBox().getByLabel('How many books they brought').fill('10');
    await shot('usedbuy-1-visit-phone');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    st = await usedState(); const v = st.visits[0] || {};
    ok(v.status === 'done' && v.deal === 'cash' && v.taken === 3 && v.brought === 10 && v.cost.cash === 4 && v.cost.seller === 'Pat Example' && v.cost.phone === '555-0142' && v.by === me, 'B. the visit is saved: 3 of 10 books, $4 cash, the seller under "cost"');
    ok(!('seller' in v) && !('cash' in v) && !('phone' in v), 'B. nothing about the seller or the money sits outside "cost" (the part Front desk logins never read)');
    const l1 = st.lines.find(l => l.id === 'l1'), l2 = st.lines.find(l => l.id === 'l2'), l3 = st.lines.find(l => l.id === 'l3');
    ok(Math.abs(l1.cost - 1.71) < 0.011 && Math.abs(l2.cost - 1.14) < 0.011 && l1.visit === v.id && !l3.visit && l3.cost == null, 'B. each book\'s cost is its share by sticker ($1.71, $1.14 each); the unticked line is untouched (' + l1.cost + ', ' + l2.cost + ')');
    ok(st.events.length === 1 && st.events[0].k === 'payout' && st.events[0].amt === 4 && /Used books bought \(3 books\)/.test(st.events[0].note) && !/Pat/.test(st.events[0].note), 'B. $4 is on the drawer\'s Paid out list, without the seller\'s name');
    ok(v.drawer === 'logged' && !v.exp && !st.exp.length, 'B. Front desk can\'t write Expenses: it waits for a manager');
    const vb = await visitBox().innerText();
    ok(!/The Odyssey|Small Gods/.test(vb) && /Already in the pile before this seller \(1\)/.test(vb) && /0 books ticked|Tick the books/.test(vb), 'B. the bought books left the visit list; the older line stays, unticked (folded: fixp11)');
  });

  await step('C', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.usedin[S.site].lines.push({ id: 'l4', kind: 'used', code: 'U9780000000026L', title: 'Big Box Set', cond: 'L', price: 90, qty: 1, status: 'pile', at: new Date().toISOString(), by: SSApp.me() }); SSApp.save(true); });
    await go('#/usedin', 'staff');
    await visitBox().getByLabel('Seller\'s name').fill('Lee Sample'); await visitBox().getByLabel('Amount').fill('30');
    await page.waitForTimeout(100);
    ok(/Over your limit: \$30\.00 is more than \$20\.00/.test(await visitBox().innerText()), 'C. over the limit says so before saving');
    const asks0 = await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine().length : -1));
    await visitBox().getByRole('button', { name: /Save the visit: it goes to the owner for an OK/ }).click(); await page.waitForTimeout(400);
    const st = await usedState(), v = st.visits[0];
    ok(v.status === 'ask' && st.events.length === 1 && !st.lines.find(l => l.id === 'l4').cost, 'C. sent for an OK: nothing paid out, no cost on the book yet');
    const asks1 = await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine().length : -1));
    ok(asks1 === asks0 + 1 || asks0 === -1, 'C. the ask went to the owner (' + asks0 + ' → ' + asks1 + ')');
    ok(/waiting for the owner's OK/.test(await visitBox().innerText()) && /Don't pay yet/.test(await visitBox().innerText()), 'C. the clerk sees "waiting for the owner\'s OK. Don\'t pay yet."');
    await go('#/home', 'owner');
    const needs = await page.evaluate(() => SSAreas.needs.map(f => { try { return f() || []; } catch (e) { return []; } }).flat().map(x => x.t).join(' | '));
    ok(/1 used-book buy waiting for your OK/.test(needs), 'C. the owner\'s Needs you lists it');
    await go('#/usedin/visits', 'owner');
    ok(/Waiting for your OK \(1\)/.test(await txt()) && /1 book for \$30\.00 cash/.test(await txt()), 'C. the owner sees it waiting with the amount');
    await page.getByRole('button', { name: 'OK, pay it' }).click(); await page.waitForTimeout(400);
    const s2 = await usedState(), v2 = s2.visits.find(x => x.id === v.id);
    ok(v2.status === 'done' && v2.okBy && s2.events.length === 2 && s2.events[1].amt === 30 && s2.lines.find(l => l.id === 'l4').cost === 30, 'C. OK: paid out from the drawer, the book costs $30');
    ok(s2.exp.length === 2 && s2.exp.every(x => x.cat === 'Inventory purchases') && s2.exp.some(x => x.amt === 4) && s2.exp.some(x => x.amt === 30), 'C. the owner opening the page added both cash buys to Expenses (Inventory purchases)');
    await go('#/usedin', 'staff');
    ok(/the owner said OK. Pay the seller from the drawer/.test(await visitBox().innerText()), 'C. the clerk sees the OK');
  });

  await step('D', async () => {
    await page.evaluate(() => { const S = SSApp.state(), now = new Date().toISOString(); S.usedin[S.site].lines.push({ id: 'l5', kind: 'used', code: 'U9780000000033G', title: 'Credit Book', cond: 'G', price: 8, qty: 1, status: 'pile', at: now, by: SSApp.me() },
      { id: 'l6', kind: 'used', code: 'U9780000000040F', title: 'Gift Book', cond: 'F', price: 3, qty: 1, status: 'pile', at: now, by: SSApp.me() }); SSApp.save(true); });
    await go('#/usedin', 'staff');
    const box = (await visitBox().locator('label', { hasText: 'Gift Book' }).locator('input')); await box.uncheck();
    // fixp11: an unticked book of this visit goes back to the seller on save, unless kept in the pile
    await visitBox().locator('.ub-vrow', { hasText: 'Gift Book' }).getByRole('button', { name: 'Keep in the pile' }).click();
    await visitBox().getByRole('radio', { name: 'Store credit' }).click();
    await visitBox().getByLabel('Seller\'s name').fill('Kim Test'); await visitBox().getByLabel('Amount').fill('50');
    ok(!/Over your limit/.test(await visitBox().innerText()), 'D. the cash limit is not about store credit');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    await visitBox().locator('.ub-earlier summary').click(); await visitBox().locator('label', { hasText: 'Gift Book' }).locator('input').check();
    await visitBox().getByRole('radio', { name: 'Donation ($0)' }).click();
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    const st = await usedState(), cr = st.visits.find(x => x.deal === 'credit'), dn = st.visits.find(x => x.deal === 'donation');
    ok(cr && cr.cost.credit === 50 && cr.cost.cash === 0 && st.lines.find(l => l.id === 'l5').cost === 50 && st.events.length === 2, 'D. store credit: owed $50, cost on the book, nothing from the drawer');
    const l6 = st.lines.find(l => l.id === 'l6');
    ok(dn && l6.cost === 0 && l6.donated === true, 'D. a donation: $0 cost, marked donated');
  });

  await step('E', async () => {
    await go('#/usedin/visits', 'owner');
    const t = await txt();
    ok(/Buying from the public/.test(t) && /Pat Example · 555-0142/.test(t) && /3 books of 10 looked at · cash \$4\.00 · by /.test(t), 'E. the owner sees seller, phone, books and what was paid');
    ok(/By month/.test(t) && / so far: /.test(t) && /4 visits · 6 books taken · \$34\.00 cash · \$50\.00 store credit · 1 book donated/.test(t), 'E. this month\'s totals (' + (t.match(/\d+ visits ·[^\n]*/) || [''])[0] + ')');
    ok(/On average we paid \d+% of our sticker price/.test(t), 'E. the average % of sticker');
    ok(/Store credit owed: \$50\.00/.test(t) && /Kim Test: \$50\.00/.test(t) && /SC-\d{4}/.test(t) && !/waits on the owner's pick/.test(t), 'E. store credit owed comes from the gift card and store credit list (feature 3), with its number');
    ok(/secondhand dealer rules/.test(t), 'E. the buy-record line');
    await shot('usedbuy-2-history-owner');
    { const r = await page.evaluate(() => { const S = SSApp.state(); return { g: ((S.gift || {})[S.site] || {}).cards || [], gcc: ((S.custmem || {})[S.site] || {}).gcc || {}, pub: JSON.stringify(S.gift || {}) }; }), c = r.g.filter(x => x.from === 'usedbuy' && x.kind === 'credit' && x.amt === 50);
      ok(c.length === 1 && (r.gcc[c[0].id] || {}).n === 'Kim Test' && !/Kim Test/.test(r.pub), 'E. the store credit visit made one entry; the seller\'s name is in the private area, not the shared gift list (feature 3)'); }
    // a manager opening the page adds a Front desk cash buy to Expenses once
    await page.evaluate(() => { const S = SSApp.state(), u = S.usedin[S.site]; u.visits.push({ id: 'vx', at: new Date().toISOString(), day: '2026-12-31', by: 'Someone', taken: 1, brought: 1, sticker: 5, deal: 'cash', lines: [], status: 'done', drawer: 'logged', cost: { seller: 'Jo Demo', cash: 2, credit: 0, from: 'drawer' } }); SSApp.save(true); });
    await go('#/usedin/visits', 'manager');
    { const t3 = await txt(); ok(/Added 1 cash buy by the team to Expenses/.test(t3), 'E. the manager sees "Added 1 cash buy … to Expenses" ' + (/Added 1/.test(t3) ? '' : t3.slice(0, 400))); }
    await go('#/usedin/visits', 'manager');
    const n = await page.evaluate(() => (SSApp.state().exp || []).filter(x => x.id === 'ubv-vx').length);
    ok(n === 1, 'E. added once, not again on the next open');
    // Front desk: only their own visits, no money, no sellers, no totals
    await go('#/usedin/visits', 'staff');
    const s = await txt();
    ok(/Your visits/.test(s) && !/Jo Demo|Pat Example|Kim Test|\$4\.00|This month|By month|Store credit owed|Someone/.test(s), 'E. Front desk sees only their own visits, without money, sellers or totals');
    await shot('usedbuy-3-history-staff');
  });

  await step('F', async () => {
    await fresh([{ id: 'q1', code: 'U9780140449136G', title: 'The Odyssey', cond: 'G', price: 6, qty: 1 }]);
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.mode = 'quick'; st.sessions = []; S.tier = 'owner'; S.usedin[S.site].lines.forEach(l => { l.by = SSApp.me(); }); SSApp.save(true); });
    await go('#/usedin', 'owner');
    await visitBox().getByLabel('Seller\'s name').fill('Ray Sample'); await visitBox().getByLabel('Amount').fill('2');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    let st = await usedState();
    ok(st.later.length === 1 && st.later[0].amt === 2 && st.visits[0].drawer === 'later' && st.exp.length === 1, 'F. Quick close: the $2 waits for the closing count; the owner\'s buy is in Expenses at once');
    await go('#/till', 'owner');
    ok(/Cash paid for used books: \$2\.00\. Already counted as paid out/.test(await txt()), 'F. the closing count lists it');
    await page.getByLabel('Cash in the envelope ($)').fill('0'); await page.getByLabel('Cash sales on the register ($)').fill('2');
    await page.getByRole('button', { name: 'Drawer closed and locked' }).click(); await page.waitForTimeout(400);
    const o = await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; return { s: st.sessions.slice(-1)[0], later: st.outLater || [] }; });
    ok(o.s && o.s.events.some(e => e.amt === 2 && /Used books/.test(e.note)) && o.s.expected === 150 && o.s.diff === 0 && !o.later.length, 'F. the close takes it off: $150 + $2 sales - $2 paid out = $150 expected, balanced (' + (o.s && o.s.expected) + ', ' + (o.s && o.s.diff) + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
