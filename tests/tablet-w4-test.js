// Wave 4 (Dec 24, bot reports zv279 coffee shop owner, zv283 low-vision owner, zv284 closing shift lead; council r122 #1, #2):
//   1. Store mode: Today (and the area pages) show no owner money until a manager or owner PIN; Today is the PIN pad
//   2. while unlocked a banner says who for, with Switch (wave 6); it locks again on Switch, Done, a new PIN and 5 idle minutes
//   3. after Clock in, Done stays where it was; the break button is on its own row and a quick tap only asks
//   4. Team: a PIN in use says so in the box; a saved PIN shows "PIN set" at once
//   5. Cash drawer: a late register figure never fills over a cash sales number the closer typed
//   6. Note for the next shift: the first box typed survives a redraw, and the draft clears once passed on
//   7. a shared device closes "Your schedule and pay" again after a clock out
// Run: node tests/tablet-w4-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); };
  const OWNER = /left so far this month|Labor so far this week|Staff right now|Needs you/;

  // ---------- 1. Store mode: Today is the PIN pad, area pages locked ----------
  await page.evaluate(() => { localStorage.setItem('shop-steady-kiosk', SSApp.state().site); document.body.classList.add('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  await go('owner', '#/home', 1200);
  let t = await main();
  ok(/#\/kiosk/.test(page.url()) && await page.locator('main .pinkeys').count() === 1 && !OWNER.test(t), 'Store mode, owner login: Today opens the PIN pad, with no owner cards');
  await shot('tablet-w4-today-locked');
  await go('owner', '#/people');
  t = await main();
  ok(/A manager opens this one/.test(t) && !/Staff right now/.test(t), 'Store mode: the People area waits for a manager PIN');

  // ---------- 2. unlock, banner, and the ways it locks again ----------
  await go('owner', '#/kiosk');
  await pad('3333'); await page.waitForTimeout(600);
  await go('owner', '#/home', 1500);
  t = await main();
  ok(/#\/home/.test(page.url()) && /Jordan/.test(await page.locator('main .storeopen').innerText()) && await page.locator('main .storeopen button', { hasText: 'Switch' }).count() === 1, 'a manager PIN opens Today, with "Jordan · Switch"');
  await shot('tablet-w4-unlocked');
  await page.locator('main .storeopen button', { hasText: 'Switch' }).click(); await page.waitForTimeout(800);
  ok(/#\/kiosk/.test(page.url()) && await page.locator('main .pinkeys').count() === 1 && !(await page.evaluate(() => SSApp.state().kioskWho)), 'Switch locks and goes back to the PIN pad');
  await pad('3333'); await page.waitForTimeout(600);
  await page.locator('main button:not(.up-safety *)', { hasText: /^Done$/ }).first().tap(); await page.waitForTimeout(400);
  await go('owner', '#/home', 1000);
  ok(/#\/kiosk/.test(page.url()), 'Done locks it again (Today is the PIN pad)');
  await pad('3333'); await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.tier === 'staff'); S.kioskWho = { n: p.n, id: p.id, at: Date.now() }; SSApp.save(true); });
  await go('owner', '#/money');
  ok(/A manager opens this one/.test(await main()), 'a staff PIN after the manager\'s locks Money again');
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.tier === 'manager'); S.kioskWho = { n: p.n, id: p.id, at: Date.now() }; SSApp.save(true); });
  await go('owner', '#/money');
  ok(!/A manager opens this one/.test(await main()), 'manager tapped in: Money opens');
  await page.evaluate(() => { SSApp.state().kioskWho.at = Date.now() - 301000; SSApp.save(true); });
  await page.waitForTimeout(6000);
  ok(/#\/kiosk/.test(page.url()) && !(await page.evaluate(() => SSApp.state().kioskWho)), 'after 5 minutes with no tap, it locks by itself and goes back to Who\'s working');
  // taps keep it open
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.tier === 'manager'); S.kioskWho = { n: p.n, id: p.id, at: Date.now() - 100000 }; SSApp.save(true); });
  await page.mouse.click(200, 400); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Date.now() - SSApp.state().kioskWho.at < 5000), 'a tap while unlocked counts as use and keeps it open');
  await page.evaluate(() => { SSApp.state().kioskWho = null; SSApp.save(true); });

  // ---------- 3. Clock in: Done stays put, the break is below and asks first ----------
  await page.evaluate(() => { const S = SSApp.state(); (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; }); SSApp.save(true); });
  await go('owner', '#/kiosk');
  await pad('1111'); await page.waitForTimeout(500);
  const doneBox = () => page.locator('main .kioskcard button', { hasText: /^Done$/ }).boundingBox();
  const inBox = await page.locator('main button.kioskin').boundingBox(), d1 = await doneBox();
  await page.locator('main button.kioskin').tap(); await page.waitForTimeout(600);
  const d2 = await doneBox(), brk = page.locator('main .kioskbreak button', { hasText: 'Start meal break' });
  const bb = await brk.boundingBox();
  ok(d1 && d2 && Math.abs(d1.x - d2.x) < 2 && Math.abs(d1.y - d2.y) < 2 && bb && bb.y > d2.y + d2.height - 1, 'after Clock in, Done stays exactly where it was and the break button sits on a row below');
  ok(bb && !(bb.x < d1.x + d1.width && bb.x + bb.width > d1.x && bb.y < inBox.y + inBox.height + 1 && bb.y + bb.height > inBox.y), 'the break button is not where Clock in or Done were');
  await brk.tap(); await page.waitForTimeout(300);
  const onBrk = await page.evaluate(() => { const S = SSApp.state(), p = (S.shifts.punches[S.site] || []).find(x => !x.out); return !!(p && (p.breaks || []).some(x => !x.e)); });
  ok(!onBrk && /just clocked in/.test(await page.locator('.toast').last().innerText()), 'a break tap in the first seconds after Clock in only asks');
  await shot('tablet-w4-clockin');
  await page.locator('main .kioskcard button', { hasText: /^Done$/ }).tap(); await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });

  // ---------- 4. Team: a PIN in use, and the badge ----------
  await page.evaluate(() => { delete SSApp.state().shifts.team[SSApp.state().site][0].pinHash; SSApp.save(true); });
  await go('owner', '#/team', 1200);
  const row = () => page.locator('main .item').first();
  await row().locator('button', { hasText: 'Set a PIN' }).click();
  await row().locator('.pinbox input').fill('2222'); await row().locator('.pinbox button[type=submit]').click(); await page.waitForTimeout(500);
  ok(/too easy to guess/.test(await row().locator('.pinerr').innerText().catch(() => '')), 'an easy PIN: the reason stays in the box (wave 11; "in use" is in pins-w11-test)');
  await shot('tablet-w4-pin-taken');
  await row().locator('.pinbox input').fill('7350'); await row().locator('.pinbox button[type=submit]').click(); await page.waitForTimeout(150);
  ok(await row().locator('.pinset').count() === 1, 'a saved PIN shows "PIN set ✓" on the row at once');

  // ---------- 6. Note for the next shift keeps the first box ----------
  await go('staff', '#/handoff', 900);
  await page.locator('main textarea[name=left]').fill('Boxes still in the back');
  await page.locator('main textarea[name=promised]').click();
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
  ok(await page.locator('main textarea[name=left]').inputValue() === 'Boxes still in the back', 'Note for the next shift: the first box keeps its text across a redraw');
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('ss-handoff-draft:')))), 'passing the note on clears the kept draft');

  // ---------- 7. shared device: clock out closes "Your schedule and pay" ----------
  await page.evaluate(() => { localStorage.setItem('shop-steady-shared', '1'); });
  await go('staff', '#/schedule', 900);
  ok(await page.locator('main .pingate').count() === 1, 'shared device: Your schedule and pay waits for a PIN');
  await page.locator('main .pingate button', { hasText: 'Show it (PIN)' }).click(); await page.waitForTimeout(300);
  await pad('3333'); await page.waitForTimeout(300); await page.waitForTimeout(600);
  ok(await page.locator('main .pingate').count() === 0, 'with the PIN it opens');
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => /^Sam/.test(x.n)); (S.shifts.punches[S.site] = S.shifts.punches[S.site] || []).push({ id: 'w4p', pid: p.id, who: p.n, in: new Date(Date.now() - 3600e3).toISOString() }); SSApp.save(true); });
  await page.locator('main .whoswitch').tap(); await page.waitForTimeout(500); // wave 6: Switch, then Sam
  await go('staff', '#/clock', 900);
  await pad('2222'); await page.waitForTimeout(500);
  const out = page.locator('main button', { hasText: /^Clock out$/ });
  if (await out.count()) { await out.tap(); await page.waitForTimeout(400); const any = page.locator('main button', { hasText: 'Clock out anyway' }); if (await any.count()) { await any.click(); await page.waitForTimeout(400); } }
  ok(await page.evaluate(() => { const S = SSApp.state(); return !!(S.shifts.punches[S.site] || []).find(x => x.id === 'w4p').out; }), 'Sam clocked out on the shared device');
  await go('staff', '#/schedule', 900);
  ok(await page.locator('main .pingate').count() === 1, 'after a clock out, Your schedule and pay asks for a PIN again');
  await page.evaluate(() => localStorage.removeItem('shop-steady-shared'));

  // ---------- 5. Cash drawer: a typed cash sales number wins (last: it pretends to be signed in) ----------
  await page.evaluate(() => { const S = SSApp.state(); SSApp.state().tier = 'owner'; location.hash = '#/till'; SSApp.route(); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const S = SSApp.state(), st = S.till.sites[S.site];
    st.sessions = st.sessions.filter(x => x.closeAt);
    st.sessions.push({ id: 'w4t', site: S.site, who: SSApp.me(), inAt: new Date().toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null, closingIn: true });
    SSApp.save(true);
    window.__demo = SSApp.demo; window.__sb = SSApp.sb;
    const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? undefined : stub(), apply: () => stub() });
    SSApp.demo = false;
    SSApp.sb = new Proxy({}, { get: (t, k) => k === 'rpc' ? (n => new Promise(r => setTimeout(() => r({ data: n === 'till_cash' ? { cash: 0, orders: 0, synced_to: new Date().toISOString() } : null }), 900))) : stub() });
    SSApp.route();
  });
  await page.waitForTimeout(150);
  await page.locator('main input[name="sales"]').fill('412.50');
  await page.locator('main input[type=number]:visible').last().fill('5');
  // the same screen draws again before the register answers, and the new box comes up empty
  await page.evaluate(() => { SSApp.route(); document.querySelector('main input[name="sales"]').value = ''; });
  await page.waitForTimeout(1500);
  const sv = await page.locator('main input[name="sales"]').inputValue(), said = await page.locator('main p[aria-live]').first().innerText();
  ok(sv === '412.50' && /You typed \$412\.50; the register \(Shopify POS\) says \$0\.00/.test(said), 'a late register answer puts back the typed $412.50 and shows the register\'s $0.00 beside it');
  await page.evaluate(() => { SSApp.demo = window.__demo; SSApp.sb = window.__sb; const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => x.id !== 'w4t'); localStorage.removeItem('ss-till-out-w4t'); SSApp.save(true); });

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
