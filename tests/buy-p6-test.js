// Run: node tests/buy-p6-test.js [screenshot folder]
// Pass 6 (p16, a clerk buying used books alone on a Saturday), app/usedin.js + app/till.js:
//   A. cash from the drawer with nobody counted in is held and goes on the drawer's Paid out list at the count-in
//      (no "short $1.75"); the buy screen says so first
//   B. a clerk without the cash training can't pick "from the drawer" (the drawer screen's rule)
//   C. a buy waiting for the owner's OK can be taken back: books back in the pile, the owner's ask withdrawn
//   D. What we don't buy: a starter list for staff, the owner accepts or changes it; also on Need a decision?
//   E. the lesson follows the owner's cash limit
//   F. a failed lookup says why the book is set aside; a typed title and price make it a normal book; the first tap on
//      a condition right after typing the price works
//   G. bought books are marked in the pile and left out of its offer
//   H. count-out names both parts of a gap (a short start and a paid-out)
//   I. "Someone's selling us books" on the Front desk Home opens step 6
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  await c.route(/^https:\/\/openlibrary\.org\/search/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"docs":[]}' })); // it answers: no record of it
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-02T11:00:00') }); // a Saturday morning
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(600); };
  const txt = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const me = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; SSApp.save(true); return SSApp.me(); });
  // a pile of today's books; the drawer is on and NOT counted in (sessions empty)
  const fresh = (lines, trained) => page.evaluate(([L, who, tr]) => { const S = SSApp.state(), now = new Date().toISOString();
    S.usedin = S.usedin || {}; S.usedin[S.site] = { lines: L.map(l => Object.assign({ kind: 'used', status: 'pile', printed: 0, by: who, at: now }, l)), visits: [] };
    SSApp.setDrawer(true); S.till = S.till || {}; S.till.trained = {}; if (tr) S.till.trained[who] = true; S.till.sites = S.till.sites || {};
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, mode: 'full', sessions: [] };
    SSApp.save(true); }, [lines, me, trained]);
  const L1 = [{ id: 'l1', code: 'U9780140449136G', title: 'The Odyssey', cond: 'G', price: 7, qty: 1 }];
  const visitBox = () => page.locator('#ub-visit');
  const state = () => page.evaluate(() => { const S = SSApp.state(), u = S.usedin[S.site], st = S.till.sites[S.site];
    return { lines: u.lines, visits: u.visits, back: u.back || {}, set: u.set, held: st.held || [], sessions: st.sessions }; });

  await step('A', async () => {
    await fresh(L1, true); await go('#/usedin', 'staff');
    ok(await page.evaluate(() => SSApp.tillPayWhere()) === 'held', 'A. nobody counted in: a payout would be held');
    let t = await visitBox().innerText();
    ok(/The drawer isn't counted in: this will be added as a paid-out when it is\./.test(t), 'A. the buy screen says so before saving');
    await visitBox().getByLabel('Seller\'s name').fill('Ray Sample'); await visitBox().getByLabel('Amount').fill('1.75');
    await shot('buy-p6-1-held');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    let s = await state();
    ok(s.visits[0] && s.visits[0].drawer === 'held' && s.held.length === 1 && s.held[0].amt === 1.75 && s.held[0].visit === s.visits[0].id, 'A. the $1.75 is held with its visit (' + JSON.stringify(s.held) + ')');
    // the owner counts in: the form says what was paid out, and $148.25 matches
    await go('#/till', 'owner');
    t = await txt();
    ok(/Added: \$1\.75 paid for used books at (Jan 2, )?11:00 AM \(held until the drawer was counted in\)\. Count what is there now: it should be \$148\.25\./.test(t), 'A. count-in names the held paid-out and what should be there' + ': ' + JSON.stringify((t.match(/Added:[^\n]*/) || [''])[0]));
    await page.evaluate(() => { const f = [...document.querySelectorAll('main form')].find(x => x.elements.b100); const v = { b100: 1, b20: 2, b5: 1, b1: 3, c25: 1 };
      Object.entries(v).forEach(([k, n]) => { f.elements[k].value = String(n); f.elements[k].dispatchEvent(new Event('input', { bubbles: true })); }); });
    await page.getByRole('button', { name: 'Start my drawer' }).click(); await page.waitForTimeout(500);
    s = await state();
    const o = s.sessions.find(x => !x.closeAt) || {};
    ok(o.inTotal === 150 && o.inWant === 150 && o.inHeld === 1.75 && o.events.length === 1 && o.events[0].visit === s.visits[0].id && !s.held.length,
      'A. counted $148.25: started at $150 with the $1.75 on its Paid out list, nothing held any more (' + JSON.stringify({ i: o.inTotal, w: o.inWant, h: o.inHeld, e: (o.events || []).length }) + ')');
    t = await txt();
    ok(/Counted in: \$148\.25 \+ \$1\.75 paid out before the count = \$150\.00/.test(t) && !/short at the start/.test(t), 'A. the open drawer shows the count and the paid-out, no "short"');
    ok(/Paid out \$1\.75 · Used books bought \(1 book\) \(held until the drawer was counted in\)/.test(t), 'A. on the Paid out list, marked held');
    await shot('buy-p6-2-countin');
  });

  await step('B', async () => {
    await fresh(L1, false); await go('#/usedin', 'staff');
    const opt = visitBox().locator('select[aria-label="Cash from"] option[value=drawer]');
    ok(await opt.evaluate(o => o.disabled) && /cash training first/.test(await opt.innerText()), 'B. untrained: "the drawer" can\'t be picked (' + await opt.evaluate(o => o.disabled + ' ' + o.textContent) + ')');
    ok(await visitBox().locator('select[aria-label="Cash from"]').inputValue() === 'other', 'B. the safe or the owner\'s pocket is picked');
    ok(/needs the cash training first\. Pay in store credit, or the owner pays\./.test(await visitBox().innerText()), 'B. says why and what to do instead');
    await visitBox().getByLabel('Seller\'s name').fill('Ray Sample'); await visitBox().getByLabel('Amount').fill('2');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    const s = await state();
    ok(s.visits[0] && s.visits[0].cost.from === 'other' && !s.visits[0].drawer && !s.held.length, 'B. saved as not from the drawer');
  });

  await step('C', async () => {
    await fresh(L1.concat([{ id: 'l2', code: 'U9780000000019V', title: 'Small Gods', cond: 'V', price: 4, qty: 1 }]), true); await go('#/usedin', 'staff');
    await visitBox().getByLabel('Seller\'s name').fill('Pat Example'); await visitBox().getByLabel('Amount').fill('25');
    await visitBox().getByRole('button', { name: /Save the visit: it goes to the owner for an OK/ }).click(); await page.waitForTimeout(500);
    let s = await state();
    ok(s.visits[0].status === 'ask' && s.lines.every(l => l.visit === s.visits[0].id), 'C. sent for an OK; the books belong to it');
    const ask = await page.evaluate(id => (SSApp.knowAsksAbout(y => y.ubv === id)[0] || null), s.visits[0].id);
    ok(!!ask && !ask.done, 'C. the owner\'s ask carries the visit');
    ok(/Taken back|Take this back/.test(await visitBox().innerText()), 'C. "Take this back" on the waiting line');
    await visitBox().getByRole('button', { name: 'Take this back' }).click(); await page.waitForTimeout(500);
    s = await state();
    ok(!!s.back[s.visits[0].id] && s.lines.every(l => !l.visit) && s.visits[0].status === 'ask', 'C. taken back: books in the pile again, the visit record stays as written');
    const ask2 = await page.evaluate(id => (SSApp.knowAsksAbout(y => y.ubv === id)[0] || null), s.visits[0].id);
    ok(ask2 && ask2.back && ask2.done === 'back', 'C. the owner\'s ask is withdrawn');
    ok(await visitBox().getByRole('button', { name: /^Save the visit/ }).count() === 1 && !/waiting for the owner's OK/.test(await visitBox().innerText()), 'C. the clerk can redo the visit at the right amount');
    await go('#/usedin/visits', 'owner');
    const t = await txt();
    ok(!/Waiting for your OK/.test(t) && /taken back before the owner answered/.test(t), 'C. the owner sees it taken back, with nothing to OK');
    await page.evaluate(() => { const u = SSApp.state().usedin[SSApp.state().site]; u.visits[0].status = 'done'; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(300);
    ok(!/taken back before/.test(await txt()) && /cash \$25/.test(await txt()), 'C. a visit that was paid shows as paid, mark or not');
  });

  await step('D', async () => {
    await fresh(L1, true); await go('#/usedin', 'staff');
    let t = await visitBox().innerText();
    ok(/What we don't buy/.test(t) && /Book club editions/.test(t) && /Ex-library books/.test(t) && /Starter list: the owner hasn't confirmed it yet\./.test(t), 'D. staff see the starter list, marked as a starter');
    await go('#/usedin', 'owner');
    await visitBox().evaluate(d => { d.open = true; });
    await visitBox().getByRole('button', { name: 'Use this list' }).click(); await page.waitForTimeout(400);
    const s = await state();
    ok(Array.isArray(s.set.noBuy) && s.set.noBuy.length === 5 && !!s.set.noBuyAt, 'D. the owner accepts it');
    await go('#/usedin', 'staff');
    t = await visitBox().innerText();
    ok(/Book club editions/.test(t) && !/Starter list/.test(t), 'D. now the store\'s own list');
    await go('#/away/buyused', 'staff');
    t = await txt();
    ok(/What we don't buy/.test(t) && /Water damage or mold/.test(t) && await page.locator('main a[href="#/usedin/buy"]').count() >= 1, 'D. Need a decision? "Someone wants to sell us used books" shows the list and the way in');
  });

  await step('E', async () => {
    await go('#/lesson/buyused', 'staff');
    const t = await txt();
    ok(/You can buy up to \$20\.00 a visit on your own \(\$40\.00 a day\); over that it goes to the owner\./.test(t) && !/owner or manager will make an offer/.test(t), 'E. the lesson follows the limit');
  });

  await step('F', async () => {
    await fresh([], true); await go('#/usedin', 'staff');
    const scan = page.getByLabel('ISBN of the used book').first();
    await scan.fill('9780000000002'); await scan.press('Enter'); await page.waitForSelector('#ub-draft h3', { timeout: 10000 });
    await page.locator('#ub-draft').getByRole('radio', { name: 'Good', exact: true }).click(); await page.waitForTimeout(200);
    ok(/Set aside because the lookup found nothing: untick "Nothing turns up" below to price it\./.test(await page.locator('#ub-draft').innerText()), 'F. a failed lookup says why it is set aside');
    await page.locator('#ub-draft').getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(200);
    await scan.fill('9780000000002'); await scan.press('Enter'); await page.waitForSelector('#ub-draft h3', { timeout: 10000 });
    await page.getByLabel('Title').fill('A Local History'); await page.getByLabel('New price printed on the book').fill('18');
    await page.locator('#ub-draft').getByRole('radio', { name: 'Very good' }).click(); await page.waitForTimeout(200); // one tap, focus still in the price box
    ok(await page.locator('#ub-draft').getByRole('radio', { name: 'Very good' }).getAttribute('aria-checked') === 'true', 'F. the first tap on a condition after typing the price works');
    ok(!/Set aside because/.test(await page.locator('#ub-draft').innerText()), 'F. title and price typed: not set aside');
    await page.getByLabel('New price printed on the book').fill('20'); await page.waitForTimeout(100);
    ok(await page.getByLabel('Sticker price').inputValue() === '8.00', 'F. the sticker price follows the typed price at once (40% of $20)');
    await page.locator('#ub-draft').getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(300);
    const s = await state();
    ok(s.lines[0] && s.lines[0].status === 'pile' && !s.lines[0].look.length, 'F. in the pile, not set aside');
  });

  await step('G', async () => {
    await fresh(L1.concat([{ id: 'l2', code: 'U9780000000019V', title: 'Small Gods', cond: 'V', price: 4, qty: 1 }]), true); await go('#/usedin', 'staff');
    await page.evaluate(() => { const S = SSApp.state(), u = S.usedin[S.site]; u.visits.unshift({ id: 'v1', status: 'done', by: SSApp.me(), taken: 1, deal: 'cash', at: new Date().toISOString() }); u.lines[0].visit = 'v1'; SSApp.save(true); SSApp.route(); });
    await page.waitForTimeout(300);
    const t = await page.locator('main .ub-pileoffer').innerText(), rows = await txt();
    ok(/Offer \$1\.00 cash/.test(t) && /for the 1 book not bought yet/.test(t), 'G. the offer is only for the book not bought yet (' + t.split('\n')[0] + ')');
    ok(/The Odyssey\s*bought · Good/.test(rows), 'G. the bought book is marked');
  });

  await step('H', async () => {
    await go('#/till', 'manager');
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site], now = new Date().toISOString();
      st.sessions = [{ id: 'u1', site: S.site, who: SSApp.me(), closedBy: SSApp.me(), inAt: now, closeAt: now, inTotal: 148.25, inWant: 150, left: 147, toSafe: 0, diff: 0, sales: 0, refunds: 0,
        events: [{ id: 'e1', k: 'payout', amt: 1.25, note: 'Used books bought (1 book)', at: now }] }];
      SSApp.save(true); SSApp.route(); });
    await page.waitForTimeout(500);
    const t = await page.locator('main .tillresult').innerText();
    ok(/still \$3\.00 under the \$150\.00 float\. It started \$1\.75 short, and \$1\.25 was paid out\./.test(t) && !/same as when your shift started/.test(t), 'H. both parts named: ' + (t.match(/still[^\n]*/) || [''])[0]);
  });

  await step('I', async () => {
    await fresh(L1, true); await go('#/home', 'staff');
    const tile = page.locator('main a.tile[href="#/usedin/buy"]');
    ok(await tile.count() === 1 && /Someone's selling us books/.test(await tile.innerText()), 'I. Home has "Someone\'s selling us books"');
    await tile.click(); await page.waitForTimeout(700);
    ok(await visitBox().evaluate(d => d.open), 'I. it opens step 6');
    await shot('buy-p6-3-step6');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
