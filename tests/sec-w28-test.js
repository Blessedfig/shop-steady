// Run: node tests/sec-w28-test.js [screenshot folder]
// Round 28 security fixes (Dec 27, read of v398), in the demo, two clerks on one store tablet:
//   1. Need a decision? held what one person typed in memory: a half-typed refund amount and note, the
//      "Sent to the owner ✓" line under Rough moment (and its "Need an answer?" link), the last question asked.
//      After a lock (or another tap-in) the next person saw them. Now they belong to one person and a lock drops them.
//      Same for "Sent to the owner ✓" on I need the owner.
//   2. Rough moment said "Only the owner and managers see this", but staff logins can read where it is stored.
//      It says "The owner and managers see this", points to Let it out for private things, and is not counted as a
//      call to the owner on the first-week score.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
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
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  // two clerks with different names on the store tablet
  const who = await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site];
    const st = T.filter(p => p.tier === 'staff');
    while (st.length < 2){ const p = { id: 'w28' + st.length, n: st.length ? 'Lee Test' : 'Kay Test', tier: 'staff' }; T.push(p); st.push(p); }
    localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); SSApp.save(true);
    return st.slice(0, 2).map(p => ({ id: p.id, n: p.n })); });
  const tapIn = async (p, hash) => { await page.evaluate(([p, x]) => { const S = SSApp.state(); S.tier = 'staff'; S.kioskWho = { id: p.id, n: p.n, at: Date.now(), since: Date.now() }; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [p, hash]); await page.waitForTimeout(800); };
  const lock = async () => { await page.evaluate(() => SSApp.lockNow()); await page.waitForTimeout(500); };
  const mainT = () => page.locator('main').innerText();
  const [A1, B1] = who;
  ok(await page.evaluate(() => SSApp.sharedTablet()), 'a store tablet, clerks ' + A1.n + ' and ' + B1.n);

  // ---------- 1a. half-typed refund amount and note ----------
  await step('1a', async () => {
    await tapIn(A1, '#/away/refund');
    await page.locator('main input[type=number]').first().fill('12.34');
    await page.locator('main input[placeholder^="What it was for"]').first().fill('W28 secret note');
    await lock();
    await tapIn(B1, '#/away/refund');
    const amt = await page.locator('main input[type=number]').first().inputValue(), nt = await page.locator('main input[placeholder^="What it was for"]').first().inputValue();
    ok(amt === '' && nt === '', '1. after a lock, the next clerk sees no half-typed amount or note ("' + amt + '", "' + nt + '")');
    // the same, without a lock: another person tapped in straight over
    await page.locator('main input[type=number]').first().fill('7.77');
    await tapIn(A1, '#/away/refund');
    ok(await page.locator('main input[type=number]').first().inputValue() === '', '1. a different tap-in (no lock) does not see the amount either');
    await lock();
  });

  // ---------- 1b. Rough moment "Sent ✓" line and the "Need an answer?" note ----------
  await step('1b', async () => {
    await tapIn(A1, '#/away/rudeme');
    await page.locator('main .away-ans input').first().fill('W28 rough words');
    await page.locator('main .away-ans button', { hasText: 'Send to the owner and managers' }).first().click();
    await page.waitForTimeout(400);
    const t = await mainT();
    ok(/The owner and managers see this/.test(t) && !/Only the owner and managers/i.test(t), '2. Rough moment says "The owner and managers see this"');
    ok(await page.locator('main .away-ans a[href="#/teamvoice"]').count() === 1, '2. it points to Let it out for private things (w28: above the box)');
    await shot('w28-rough-sent');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
    ok(/Sent to the owner ✓/.test(await mainT()), '1. the same person still sees "Sent ✓" after a redraw');
    await lock();
    await tapIn(B1, '#/away/rudeme');
    const t2 = await mainT();
    ok(!/Sent to the owner ✓/.test(t2) && !/W28 rough/.test(t2), '1. the next clerk does not see "Sent to the owner ✓" or the words');
    await lock();
    // a plain note: "Need an answer?" must not carry the first clerk's words into the next one's message
    await tapIn(A1, '#/away/broke');
    await page.locator('main .away-ans input').first().fill('W28 plain note');
    await page.locator('main .away-ans button', { hasText: 'Save note' }).first().click();
    await page.waitForTimeout(300);
    ok(await page.locator('main button', { hasText: 'Need an answer?' }).count() === 1, '1. the writer gets "Need an answer?"');
    await lock();
    await tapIn(B1, '#/away/broke');
    ok(await page.locator('main button', { hasText: 'Need an answer?' }).count() === 0, '1. the next clerk gets no "Need an answer?" with the first one\'s words');
    await lock();
  });

  // ---------- 1c. the last question asked under Something else ----------
  await step('1c', async () => {
    await tapIn(A1, '#/away/other');
    await page.locator('main .away-ans input').first().fill('W28 my own question');
    await page.locator('main .away-ans button', { hasText: 'Ask' }).first().click();
    await page.waitForTimeout(300);
    ok(/W28 my own question/.test(await mainT()), '1. the asker sees their question sent');
    await lock();
    await tapIn(B1, '#/away/other');
    ok(!/W28 my own question/.test(await mainT()), '1. the next clerk does not see it');
    await lock();
  });

  // ---------- 1d. I need the owner: "Sent ✓" belongs to the sender ----------
  await step('1d', async () => {
    await tapIn(A1, '#/needowner');
    await page.locator('main textarea, main input[maxlength]').first().fill('W28 a question for the owner');
    await page.locator('main button', { hasText: 'Send to the owner' }).first().click();
    await page.waitForTimeout(400);
    ok(/Sent to the owner ✓ It is under My questions below/.test(await mainT()), '1. the sender sees "Sent to the owner ✓"');
    await lock();
    await tapIn(B1, '#/needowner');
    ok(!/Sent to the owner ✓ It is under My questions below/.test(await mainT()), '1. the next clerk does not');
    await lock();
  });

  // ---------- 2b. a rough moment is not a call to the owner on the first-week score ----------
  await step('2b', async () => {
    const on = await page.evaluate(() => { const W = SSApp.runWeek; if (!W || !W.logAsk) return false;
      window.__w28asks = []; W.logAsk = (q, gap) => window.__w28asks.push({ q, gap: !!gap }); return true; });
    ok(on, '2. the first-week score is on');
    await tapIn(A1, '#/away/rudeme');
    await page.locator('main .away-ans input').first().fill('W28 second rough');
    await page.locator('main .away-ans button', { hasText: 'Send to the owner and managers' }).first().click();
    await page.waitForTimeout(300);
    const a = await page.evaluate(() => window.__w28asks.filter(x => /W28 second rough/.test(x.q)));
    ok(a.length === 1 && a[0].gap, '2. the rough moment goes with gap (not counted): ' + JSON.stringify(a));
    await lock();
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
