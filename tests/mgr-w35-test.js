// Run: node tests/mgr-w35-test.js [screenshot folder]
// Round 35 manager day, from anchor 23 bots a06, a08 and a09 (Mon Dec 28), in the demo app:
//   1. A staff time-off ask lands under Asked of you with Approve / Decline; the page says time-off asks land there;
//      a manager's own time-off ask (a View as test) is not in their own list; staff read "the owner or a manager"
//   2. Fix times with no shift that day: "usually leaves around 5 PM" and "Use 5 PM"; no "(PIN since removed)"
//   3. Add a shift: the save button names who it is for ("Save shift for Sam")
//   4. Next week built, nobody today: People says "Next week: 1 person, 8 h planned ›" and it opens that week
//   5. The sent line names the list as it is titled ("My notes and questions")
//   6. Shopify not linked: "Shopify isn't linked … type today's total at close" with Type today's sales on Today
//   7. Add today's changes includes another person's drawer count-out and a refund waiting for the owner
//   8. "Maybe already decided": waits 1 s, none for a long FYI note or the lines Add today's changes wrote
//   9. Start this week from last week's clock-ins skips days already gone ("1 past day skipped")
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
  await page.clock.install({ time: new Date('2026-12-28T13:00:00') }); // a Monday, 1 PM
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site] || []; });

  // ---------- 1. Time-off asks under Asked of you ----------
  await step('1', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.tier = 'staff'; SSApp.myName = 'Sam (sample)'; const p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      SSApp.knowAsk('TIME OFF: Sam asks for Sat Jan 2 off.', { off: '2027-01-02', pid: p.id }); SSApp.myName = undefined; SSApp.save(true); });
    await set(() => { SSApp.myName = 'Sam (sample)'; });
    await go('#/schedule', 'staff');
    ok(/The owner or a manager answers in the app\./.test(flat(await page.locator('main details.offask').innerText().catch(() => ''))), '1. staff read "The owner or a manager answers"');
    // the manager's own ask, sent as a View as test: not in their own list
    await set(() => { SSApp.myName = undefined; const s = SSApp.state(); s.tier = 'manager'; const me = SSApp.me(); SSApp.knowAsk('TIME OFF: ' + me + ' asks for Sun Jan 3 off.', { off: '2027-01-03', test: 'staff' }); SSApp.save(true); });
    await go('#/asked');
    const t = flat(await page.locator('main').innerText());
    ok(/Questions and time-off asks from the team/.test(t) && /time-off asks/.test(await page.locator('main .askedcard').textContent()) /* p2: Expert tucks the line behind "?" */, '1. Asked of you says time-off asks land there');
    const row = page.locator('main .askrow', { hasText: 'Sam asks' });
    ok(await row.count() === 1 && await row.locator('button', { hasText: 'Approve' }).count() === 1 && await row.locator('button', { hasText: 'Decline' }).count() === 1, '1. Sam\'s ask is there with Approve and Decline');
    ok(await page.locator('main .askrow', { hasText: 'Sun Jan 3' }).count() === 0, '1. the manager\'s own time-off ask is not in their own list');
    await shot('mgr-w35-asked');
    await go('#/asked', 'owner');
    ok(await page.locator('main .askrow', { hasText: 'Sun Jan 3' }).count() === 1, '1. the owner sees the manager\'s ask');
  });

  // ---------- 2. Fix times: usual leaving time ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)'); const P = (id, d, a, z) => ({ id, pid: sam.id, who: sam.n, in: new Date(d + 'T' + a).toISOString(), out: z ? new Date(d + 'T' + z).toISOString() : undefined, brk: 0, via: 'tablet' });
      s.shifts.punches[site] = [P('u1', '2026-12-13', '12:00:00', '17:02:00'), P('u2', '2026-12-20', '12:05:00', '16:58:00'), P('u3', '2026-12-06', '12:00:00', '17:00:00'), P('w35f', '2026-12-27', '12:02:00')]; SSApp.save(true); });
    await go('#/timesheets');
    const rec = page.locator('[data-pu="w35f"]');
    await rec.locator('summary', { hasText: 'Fix times' }).click();
    const se = flat(await rec.locator('.schedend').innerText().catch(() => ''));
    ok(/No shift that day\. Sam usually leaves around 5 PM\. Use 5 PM/.test(se), '2. no shift that day: "usually leaves around 5 PM": ' + se);
    await rec.locator('button', { hasText: 'Use 5 PM' }).click();
    ok(await rec.locator('input[name=out]').inputValue() === '2026-12-27T17:00' && /usual time/.test(await rec.locator('input[name=why]').inputValue()), '2. Use 5 PM fills the clock-out and why');
    ok(!/PIN since removed/.test(await page.locator('main').innerText()), '2. no "(PIN since removed)"');
    await shot('mgr-w35-usual');
  });

  // ---------- 3. Save shift names who ----------
  await step('3', async () => {
    await reset();
    await go('#/schedule');
    const f = page.locator('main form', { has: page.locator('select[name=who]') }).first();
    ok(flat(await f.locator('button[type=submit]').innerText()) === 'Save shift', '3. with nobody picked: "Save shift"');
    await f.locator('select[name=who]').selectOption('Sam (sample)');
    ok(flat(await f.locator('button[type=submit]').innerText()) === 'Save shift for Sam', '3. Who = Sam: "Save shift for Sam"');
    await f.locator('input[name=rep][value="2026-12-29"]').check();
    await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('15:00');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const f2 = page.locator('main form', { has: page.locator('select[name=who]') }).first();
    const w = await f2.locator('select[name=who]').inputValue();
    ok(flat(await f2.locator('button[type=submit]').innerText()) === (w ? 'Save shift for ' + w.replace(' (sample)', '') : 'Save shift'), '3. after the save the button still says who: ' + flat(await f2.locator('button[type=submit]').innerText()));
  });

  // ---------- 4. Next week on People ----------
  await step('4', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'n1', date: '2027-01-04', start: '09:00', end: '17:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    await go('#/people');
    const nl = page.locator('main .workingline .nextwk a');
    ok(flat(await nl.innerText().catch(() => '')) === 'Next week: 1 person, 8 h planned ›', '4. People: "Next week: 1 person, 8 h planned ›"');
    await nl.click(); await page.waitForTimeout(900);
    ok(/Week of Jan 3/.test(await page.locator('main .wklabel').innerText().catch(() => '')), '4. it opens next week on Schedule');
  });

  // ---------- 5 + 8. Note to the owner ----------
  await step('5', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.knowhow = s.knowhow || {}; SSApp.save(true); });
    await go('#/needowner');
    const box = page.locator('main textarea').first();
    // 8. a short question: a match after a 1 s pause, not before
    await box.fill(''); await box.pressSequentially('A customer wants a refund without a receipt', { delay: 5 });
    await page.waitForTimeout(500);
    ok(await page.locator('main .readyans').count() === 0, '8. nothing while typing (under 1 s)');
    await page.waitForTimeout(900);
    ok(await page.locator('main .readyans').count() === 1, '8. after a 1 s pause the ready answer shows');
    // a long FYI closing note: none
    await page.locator('main input.fyibox').check(); await page.waitForTimeout(200);
    ok(await page.locator('main .readyans').count() === 0, '8. ticking Just so you know hides it');
    await page.locator('main input[name=askhow][value=plain]').check(); // fixp9: a radio choice now (Answer when you can)
    await box.fill('Closing notes: Sam out sick Wed and Kayla covers, filled the week from last week, the drawer was three dollars short and I counted twice, the cookbook return waits for you, sign is fixed');
    await box.dispatchEvent('input'); await page.waitForTimeout(1300);
    ok(await page.locator('main .readyans').count() === 0, '8. a long note with one passing topic word gets no suggestion');
    await box.fill('Today: Refund waiting for the owner\'s OK: $48.50; Drawer counted out: $3.00 short.');
    await box.dispatchEvent('input'); await page.waitForTimeout(1300);
    ok(await page.locator('main .readyans').count() === 0, '8. lines Add today\'s changes wrote get no suggestion');
    // 5. FYI then the sent line names the list as titled
    await box.fill('Sign on the door is fixed.'); await page.locator('main input.fyibox').check();
    await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(800);
    const sent = flat(await page.locator('main .sentok').innerText().catch(() => ''));
    const title = flat(await page.locator('main section[aria-label^="My"] h2').innerText().catch(() => ''));
    ok(/It is under My notes and questions below/.test(sent) && /^My notes and questions/.test(title), '5. sent line and list title match: ' + sent + ' / ' + title);
  });

  // ---------- 6. Shopify not linked ----------
  await step('6', async () => {
    // a Shopify store whose Shopify is not linked (as in the a08 report)
    const x = await page.evaluate(async () => { const s = SSApp.state(); s.setup = s.setup || {}; const was = s.setup[s.site]; s.setup[s.site] = Object.assign({}, was, { pos: 'none' });
      const g = s.register.sites[s.site].set, had = g.kind; g.kind = 'shopify'; // fixw36: Shopify words only once Shopify is picked
      const r = await SSApp.daySales.soFar(); s.setup[s.site] = was; if (had) g.kind = had; else delete g.kind; return r; });
    ok(x && /^Sales so far today: Shopify isn't linked: .*type today's total at close\.$/.test(x.t) && x.link[0] === "Type today's sales ›" && x.link[1] === '#/sales', '6. "Shopify isn\'t linked … type today\'s total at close" + Type today\'s sales: ' + (x && x.t));
  });

  // ---------- 7. Add today's changes: drawer and refund ----------
  await step('7', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, now = new Date().toISOString(); s.till = s.till || {}; s.till.sites = s.till.sites || {}; s.till.sites[site] = s.till.sites[site] || {};
      s.till.sites[site].sessions = [{ id: 'd35', who: 'Kayla (sample)', inAt: now, inTotal: 150, closeAt: now, closedBy: 'Kayla (sample)', diff: -3 }];
      SSApp.knowAsk('TODAY: A customer wants a refund or return: $48.50 asked, over the $25.00 limit. Not given yet.'); SSApp.save(true); });
    await go('#/needowner');
    await page.locator('main button.addchg').click(); await page.waitForTimeout(1200);
    const v = await page.locator('main textarea').first().inputValue();
    ok(/Drawer counted out by Kayla: \$3\.00 short/.test(v), '7. the drawer count-out is in: ' + v);
    ok(/Refund waiting for the owner's OK: \$48\.50/.test(v), '7. the refund waiting is in');
    await shot('mgr-w35-changes');
  });

  // ---------- 9. From clock-ins: no past days ----------
  await step('9', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)'); const P = (id, d) => ({ id, pid: sam.id, who: sam.n, in: new Date(d + 'T10:00:00').toISOString(), out: new Date(d + 'T15:00:00').toISOString(), brk: 0 });
      s.shifts.punches[site] = [P('l1', '2026-12-20'), P('l2', '2026-12-22'), P('l3', '2026-12-23')]; SSApp.save(true); });
    await go('#/schedule');
    await page.locator('main .fromclock button', { hasText: 'Start this week' }).click(); await page.waitForTimeout(400);
    const askT = flat(await page.locator('main .fromclockask').innerText());
    ok(/Add these 2 shifts\?/.test(askT) && !/Sun Dec 27/.test(askT) && /1 past day skipped/.test(askT), '9. Sunday (gone) is skipped and said: ' + askT);
    await page.locator('main .fromclockask button.fromclockyes').click(); await page.waitForTimeout(800);
    const made = (await sched()).map(s => s.date).sort();
    ok(made.join(',') === '2026-12-29,2026-12-30', '9. only today on: ' + made.join(','));
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
