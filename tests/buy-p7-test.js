// Run: node tests/buy-p7-test.js [screenshot folder]
// Pass 7 (p16, a clerk buying used books on the store tablet), app/usedin.js + app/till.js + app/ask.js:
//   A. a clerk without the cash training who still gets "the drawer" picked is told no out loud: nothing saved quietly
//      as another source; picking the safe then saves
//   B. typed boxes on the visit form are kept: a who-check that flips and back keeps the draft, and what the boxes
//      show is what saves
//   C. a book nobody knows says "No record found. Type the title and price below…"; set-aside rows say why
//   D. What we don't buy gives a reason for each line (an older list without reasons gets the starter ones)
//   E. the store credit number is on the visit's row in Your buying visits
//   F. the Home tile opens step 6 with the first box focused; tapping its heading keeps it open; step numbers follow
//      what is on screen
//   G. "The 1 book is back" (grammar)
//   H. after a held cash buy that follows a count-out, the count-out card takes it off what stays in the drawer
//   I. Ask the app "wants to sell me a box of books" opens the buy form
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
  await page.clock.install({ time: new Date('2027-01-02T11:00:00') }); // a Saturday morning (pinned: CI is UTC)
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
    await fresh(L1, false); await go('#/usedin', 'staff');
    const sel = visitBox().locator('select[aria-label="Cash from"]');
    ok(await sel.locator('option[value=drawer]').evaluate(o => o.disabled), 'A. "the drawer" is greyed out for an untrained clerk');
    await visitBox().getByLabel('Seller\'s name').fill('Dana Sample'); await visitBox().getByLabel('Amount').fill('3.75');
    await sel.selectOption('drawer', { force: true }); await page.waitForTimeout(200); // a driver can still pick it
    ok(!/this will be added as a paid-out/.test(await visitBox().innerText()), 'A. no "added as a paid-out" promise for it');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    let s = await state();
    ok(!s.visits.length && !s.held.length, 'A. nothing saved (' + s.visits.length + ' visits)');
    // fixp10 (p23): said once, by the line already there (no second line, no toast)
    const r = visitBox().locator('.ub-train[role=alert]');
    ok(await r.count() === 1 && /Cash from the drawer needs the cash training first\. Pay in store credit, or the owner pays\./.test(await r.innerText()) && await r.locator('a[href="#/cashtrain"]').count() === 1 && await visitBox().locator('.ub-refuse').count() === 0, 'A. refused out loud, once, with the way to the training');
    await shot('buy-p7-1-refused');
    await sel.selectOption('other'); await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    s = await state();
    ok(s.visits.length === 1 && s.visits[0].cost.from === 'other' && !s.held.length, 'A. the safe picked: saved as the safe');
  });

  await step('B', async () => {
    await fresh(L1, true); await go('#/usedin', 'staff');
    await visitBox().getByLabel('How many books they brought').fill('20'); await page.waitForTimeout(100);
    await visitBox().getByLabel('Seller\'s name').fill('Pat Regular'); await page.waitForTimeout(100);
    await visitBox().getByLabel('Seller\'s phone (optional)').fill('555-0142'); await page.waitForTimeout(100);
    // a tap-in shows up on this device and goes again (the draft's owner flips and back), each with a redraw
    await page.evaluate(() => { const S = SSApp.state(); S.kioskWho = { n: 'Someone Else', id: 'zz1', at: Date.now() }; SSApp.route(); S.kioskWho = null; SSApp.route(); });
    await page.waitForTimeout(300);
    const v = async l => visitBox().getByLabel(l).inputValue();
    ok(await v('Seller\'s name') === 'Pat Regular' && await v('Seller\'s phone (optional)') === '555-0142' && await v('How many books they brought') === '20', 'B. typed boxes still there after the redraws');
    await visitBox().getByLabel('Amount').fill('5'); await page.waitForTimeout(100);
    // a box changed with no input event (a lost keystroke handler): the Save reads what the box shows
    await visitBox().getByLabel('Seller\'s name').evaluate(i => { i.value = 'Pat Regular Jr'; });
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    const s = await state();
    ok(s.visits[0] && s.visits[0].cost.seller === 'Pat Regular Jr' && s.visits[0].cost.phone === '555-0142' && s.visits[0].brought === 20, 'B. saved what the boxes show (' + JSON.stringify(s.visits[0] && s.visits[0].cost) + ')');
  });

  await step('C', async () => {
    await fresh([], true); await go('#/usedin', 'staff');
    const scan = page.getByLabel('ISBN of the used book').first();
    await scan.fill('9780000000002'); await scan.press('Enter'); await page.waitForSelector('#ub-draft h2', { timeout: 10000 });
    const t = await page.locator('#ub-draft').innerText();
    ok(/No record found\. Type the title and price below to price it, or set it aside for the owner\./.test(t), 'C. not found: the words match what happens');
    await page.getByLabel('Title').fill('Old Map Book'); await page.locator('#ub-draft').getByRole('radio', { name: 'Good', exact: true }).click(); await page.waitForTimeout(200);
    await page.getByLabel('Sticker price').fill('40'); await page.waitForTimeout(100);
    await page.locator('#ub-draft').getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(400);
    const L = (await state()).lines;
    ok(L.some(l => l.status === 'look'), 'C. set aside');
    const vb = await visitBox().innerText();
    ok(/Old Map Book · \$40\.00 · set aside: the lookup found nothing, over the \$25 staff can price/.test(vb), 'C. the set-aside row says why: ' + (vb.match(/Old Map Book[^\n]*/) || [''])[0]);
  });

  await step('D', async () => {
    await fresh(L1, true); await go('#/usedin', 'staff');
    let t = await visitBox().locator('.ub-nobuy').innerText();
    ok(/Book club editions: cheap paper, hard to resell/.test(t) && /Water damage or mold: mold spreads to other books/.test(t) && /Old textbooks: new editions every year/.test(t) && /Encyclopedias: nobody buys them used/.test(t) && /Ex-library books: stamps and stickers, low resale/.test(t), 'D. each line has its reason');
    await page.evaluate(() => { const S = SSApp.state(); S.usedin[S.site].set = Object.assign(S.usedin[S.site].set || {}, { noBuy: ['Old textbooks', 'Magazines: they go out of date'] }); SSApp.save(true); SSApp.route(); });
    await page.waitForTimeout(300);
    t = await visitBox().locator('.ub-nobuy').innerText();
    ok(/Old textbooks: new editions every year/.test(t) && /Magazines: they go out of date/.test(t), 'D. an older list gets the starter reason; the owner\'s own reason shows');
  });

  await step('E', async () => {
    await fresh(L1, true); await go('#/usedin', 'staff');
    await visitBox().getByRole('radio', { name: 'Store credit' }).click();
    await visitBox().getByLabel('Seller\'s name').fill('Ray Sample'); await visitBox().getByLabel('Amount').fill('2');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    const no = await page.evaluate(() => { const S = SSApp.state(), v = S.usedin[S.site].visits[0], c = ((S.gift || {})[S.site] || { cards: [] }).cards.find(x => x.id === 'uv-' + v.id); return c ? c.no : ''; });
    await go('#/usedin/visits', 'staff');
    const t = await page.locator('main .ub-visits').innerText();
    ok(!!no && t.includes('store credit ' + no), 'E. the store credit number ' + no + ' is on the row');
  });

  await step('F', async () => {
    await fresh([], true); await go('#/usedin', 'staff');
    ok(/^Buying these from someone\?/.test(await visitBox().locator('summary').first().innerText()), 'F. the step is named, not numbered (fixp10: the number moved as the page grew)');
    await fresh(L1, true); await go('#/home', 'staff');
    await page.locator('main a.tile[href="#/usedin/buy"]').click(); await page.waitForTimeout(800);
    ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')) === 'How many books they brought', 'F. the first box in step 6 has the focus');
    const top = await visitBox().evaluate(d => d.getBoundingClientRect().top);
    ok(top >= -2 && top < 120, 'F. step 6 is at the top of the screen (' + Math.round(top) + ')');
    ok(/^Buying these/.test(await visitBox().locator('summary').first().innerText()), 'F. with a pile it is still named the same');
    await visitBox().locator('summary').first().click(); await page.waitForTimeout(200);
    ok(await visitBox().evaluate(d => d.open), 'F. tapping the heading keeps it open');
    await shot('buy-p7-2-tile');
  });

  await step('G', async () => {
    await fresh(L1, true); await go('#/usedin', 'staff');
    await visitBox().getByLabel('Seller\'s name').fill('Pat Example'); await visitBox().getByLabel('Amount').fill('25');
    await visitBox().getByRole('button', { name: /Save the visit: it goes to the owner for an OK/ }).click(); await page.waitForTimeout(400);
    await visitBox().getByRole('button', { name: 'Take this back' }).click(); await page.waitForTimeout(200);
    ok(/The 1 book is back in the pile/.test(await page.locator('#toasttray').innerText()), 'G. "The 1 book is back"');
  });

  await step('H', async () => {
    await fresh(L1, true);
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site], t0 = new Date(Date.now() - 10 * 60000).toISOString();
      st.sessions = [{ id: 'u1', site: S.site, who: SSApp.me(), closedBy: SSApp.me(), inAt: t0, closeAt: t0, inTotal: 150, inWant: 150, left: 150, toSafe: 0, diff: 0, sales: 0, refunds: 0, events: [] }];
      SSApp.save(true); });
    await go('#/usedin', 'staff');
    await visitBox().getByLabel('Seller\'s name').fill('Dana Sample'); await visitBox().getByLabel('Amount').fill('3.75');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click(); await page.waitForTimeout(400);
    ok((await state()).held.length === 1, 'H. the cash buy is held');
    await go('#/till', 'staff');
    const t = await page.locator('main .tillresult').innerText();
    ok(/\$146\.25 stays in the drawer for the next shift: \$150\.00 counted, less \$3\.75 paid out for used books since\./.test(t) && !/Leave all \$150\.00/.test(t), 'H. count-out card: ' + (t.match(/[^\n]*stays in the drawer[^\n]*/) || [t.slice(0, 80)])[0]);
  });

  await step('I', async () => {
    await go('#/ask', 'staff');
    await page.locator('main button', { hasText: 'New conversation' }).click().catch(() => {}); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__real = { demo: SSApp.demo, sb: SSApp.sb }; SSApp.demo = true; });
    await page.fill('textarea[aria-label="Your question"]', 'guy wants to sell me a box of books');
    await page.locator('main form button', { hasText: /^Ask$/ }).click(); await page.waitForTimeout(800);
    ok(await page.locator('main a[href="#/usedin/buy"]').count() >= 1, 'I. the answer opens the buy form (#/usedin/buy)');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
