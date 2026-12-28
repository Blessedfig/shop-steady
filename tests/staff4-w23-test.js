// Dec 27 anchor 12 playtests (a10, a11, a12): staff day, round 4.
//   1. Store tablet: after the PIN the top says "Hi, Alex", not "Who's working? Tap your name, then your PIN"
//   2. Sam's old clock-in, Tell the owner: one quiet "Sam's clock-in: sent to the owner ✓" line, in place; the
//      "Clock out now (PIN)" box stays
//   3. Not cash-trained: a "Cash training not done yet: 5 min ›" badge on the clock-in card and the drawer step
//   4. Count-out: "Where do I find this? ›" right under the cash sales box
//   5. "Read the notes from the last shift" (fixw39; was "Check messages and online orders") links to the notes, not vendor Orders
//   6. Ring up a sale: "What's happening?" chooser with Card reader trouble (opens Stuck?); the rest stays folded
//   7. Return, not trained: "until you finish the cash training" says why someone else hands over the cash
//   8. Morning count-in: no "marked as a closing count" line (it shows at closing); one name per person on the list
// Run: node tests/staff4-w23-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const T0 = new Date('2026-12-28T17:30:00');
const MORNING = new Date('2026-12-28T10:00:00');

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
  await page.clock.install({ time: T0 });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillTrainBadge && SSApp.refundCashSay, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { if (!window.__regPicked) { window.__regPicked = 1; const G = SSApp.state(); G.register = G.register || {}; G.register.sites = G.register.sites || {}; const r = (G.register.sites[G.site] = G.register.sites[G.site] || {}); r.set = r.set || {}; if (!r.set.kind) r.set.kind = 'shopify'; } SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const resetTill = (trained, sessions) => page.evaluate(([tr, ss]) => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.trained = {};
    if (tr) S.till.trained[SSApp.me()] = new Date().toISOString();
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: ss || [] }; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); }, [trained, sessions]);
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(); S.shifts.punches[S.site] = []; S.shifts.checks = {}; SSApp.save(true); });

  // ---------- 7. return, not trained ----------
  await resetTill(false);
  await go('staff', '#/home');
  const cs = await page.evaluate(() => SSApp.refundCashSay());
  ok(/to hand over the cash, until you finish the cash training\.$/.test(cs), 'not trained: "' + cs + '"');

  // ---------- 6. ring up a sale ----------
  await go('staff', '#/ringup');
  ok(/What's happening\?/.test(await page.locator('main .ringwhat').innerText()), 'a "What\'s happening?" chooser on top');
  ok(await page.locator('main nav.ringjump a[href="#/ringup/stuck"]').count() === 1, 'with Card reader trouble in it');
  ok(await page.locator('main details[open]').count() === 0, 'every fold below is closed');
  await go('staff', '#/ringup/stuck');
  ok(await page.locator('main details#stuck').evaluate(d => d.open), 'Card reader trouble opens Stuck?');
  await shot('w23-ringup');

  // ---------- 8a. morning count-in ----------
  await page.clock.setSystemTime(MORNING);
  await resetTill(true);
  await go('staff', '#/till');
  ok(await page.locator('main button.closeallbtn').count() === 1 && !/marked as a closing count/.test(await main()), 'morning count-in: no "marked as a closing count" line');
  await page.clock.setSystemTime(T0);
  await go('staff', '#/till');
  ok(/marked as a closing count/.test(await main()), 'at closing the line is there');

  // ---------- 4. count-out: where to find the cash sales ----------
  await page.locator('main button.closeallbtn').click(); await page.waitForTimeout(700);
  const wc = page.locator('main details.wherecash');
  ok(await wc.count() === 1 && /Where do I find this\? ›/.test(await wc.locator('summary').innerText()), 'count-out: "Where do I find this? ›"');
  ok(await page.evaluate(() => { const i = document.querySelector('main input[name=sales]'), d = document.querySelector('main details.wherecash'); return !!i && !!d && i.closest('label').nextElementSibling === d; }), 'right under the cash sales box');
  await wc.locator('summary').click(); await page.waitForTimeout(150);
  ok(/Cash tracking/.test(await wc.innerText()), 'it says where on Shopify POS');
  await shot('w23-wherecash');

  // ---------- 5, 8b. checklist links and names ----------
  await resetTill(true);
  await page.evaluate(() => { const S = SSApp.state(), k = S.site + ':' + SSApp.isoDay(new Date());
    const L = SSShifts.lists ? SSShifts.lists() : null; S.shifts.checks = {}; S.shifts.checks[k] = { open3: { t: (L && L.open[3]) || 'Lights, music and open sign on', by: 'Alex Rivera', at: new Date().toISOString() } }; SSApp.save(true); });
  await go('staff', '#/checklists');
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
  const msgRow = page.locator('main .cl-steps .checkrow', { hasText: 'notes from the last shift' }).first();
  const hrefs = await msgRow.locator('a.cl-go').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(!hrefs.includes('#/orders') && hrefs.includes('#/handoff/read'), '"Read the notes from the last shift" (was "Check messages and online orders"): Notes from the last shift, not vendor Orders (' + hrefs.join(', ') + ')');
  const by = await page.locator('main .cl-steps .checkrow.done .cl-by').first().innerText().catch(() => '');
  ok(/· Alex /.test(by) && !/Rivera/.test(by), 'a tick saved as "Alex Rivera" shows as Alex, like the team list (' + by.trim() + ')');

  // ---------- 1, 2, 3. store tablet ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks = {}; const sam = S.shifts.team[S.site].find(p => /^Sam/.test(p.n));
    S.shifts.punches[S.site] = [{ id: 'oldsam', pid: sam.id, who: sam.n, in: new Date('2026-12-27T12:02:00').toISOString(), out: null, brk: 0 }];
    localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  // someone else (Jordan) has the drawer: an untrained clerk gets the badge from clock-in on
  await resetTill(false, [{ id: 'd1', who: 'Jordan (sample)', inAt: new Date('2026-12-28T09:00:00').toISOString(), inTotal: 150, inWant: 150, events: [], sales: null, refunds: null }]);
  await page.clock.setSystemTime(MORNING);
  const tapIn = async (tile, pin) => { await page.locator('main .whotile', { hasText: tile }).first().tap(); await page.waitForTimeout(300);
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
    await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(1000); };
  await go('owner', '#/kiosk');
  ok(/Who's working\?/.test(await page.locator('main .head h1').innerText()), 'nobody tapped in: "Who\'s working?"');
  await tapIn('Alex', '1111');
  ok(/^Hi, Alex/.test(await page.locator('main .head h1').innerText()) && !/Tap your name, then your PIN/.test(await main()), 'tapped in: "Hi, Alex" on top, no "Tap your name, then your PIN"');
  ok(await page.locator('main .kioskcard h2', { hasText: 'Hi,' }).count() === 0, 'said once, not twice');
  await page.locator('main .kioskcard button.kioskmain', { hasText: 'Clock in' }).tap(); await page.waitForTimeout(800);
  await page.clock.runFor(3000); await go('owner', '#/kiosk');
  const badge = page.locator('main .kioskcard a.trainbadge');
  ok(await badge.count() === 1 && /Cash training not done yet: 5 min ›/.test(await badge.innerText()) && await badge.getAttribute('href') === '#/cashtrain', 'clocked in, not trained: "Cash training not done yet: 5 min ›" on the card');
  await shot('w23-hi');
  await go('owner', '#/checklists');
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  ok(await page.locator('main .cl-steps .checkrow', { hasText: 'Count the drawer out' }).locator('a.trainbadge').count() === 1, 'the drawer step has the badge too');
  // 2. tick Clock out while on the clock: the PIN box; then tell the owner about Sam
  await page.locator('main .cl-steps .checkrow', { hasText: 'Clock out' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  ok(await page.locator('main .cl-clockbox button', { hasText: 'Clock out now' }).count() === 1, 'ticking Clock out: "Clock out now ›" (no "(PIN)" once tapped in)');
  // anchor 18 (a10, a12): front desk (Alex) sees no name or time, and the owner is told once by itself
  const so = page.locator('main .stillon');
  ok(/^Someone's clock-in from an earlier day is still open\. The owner has been told\. Not yours: nothing to do\.$/.test((await so.innerText()).trim()) && await so.locator('button.stillgone').count() === 0, 'Sam\'s old clock-in: one line with no name, no button');
  ok(await page.locator('main .cl-clockbox button', { hasText: 'Clock out now' }).count() === 1, 'the PIN box is still there');
  await go('owner', '#/checklists');
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  ok(/^Someone's clock-in from an earlier day is still open\. The owner has been told\. Not yours: nothing to do\.$/.test((await page.locator('main .stillon').innerText()).trim()), 'and after a redraw it stays that one line');
  await shot('w23-sent');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
