// Round 27 (Dec 19, zv139/zv141, council r52): cash after count-out says where it goes; ticking the checklist while clocked out asks to clock in.
// Run: node tests/aftercount27-test.js [screenshot folder]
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
  const page = await ctx.newPage(); const errs = [];
  // Dec 27 anchor 8: the count-out folds until near the end of the shift (till.js); this test counts out at once, at any hour
  await page.addInitScript(() => new MutationObserver(() => document.querySelectorAll('details.tillout-fold:not([open])').forEach(d => { d.open = true; })).observe(document, { subtree: true, childList: true }));
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => SSApp.afterCountOut()) === '', 'no drawer counted today: nothing extra');
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => SSApp.afterCountOut()) === '', 'a drawer open: nothing extra (the cash goes in the drawer)');
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
  await page.locator('main label:has-text("Cash sales") input').first().fill('0');
  const fin = page.locator('main button', { hasText: /^Finish/ }).first(); await fin.scrollIntoViewIfNeeded(); await fin.click(); await page.waitForTimeout(500);
  ok(/already counted out/.test(await page.evaluate(() => SSApp.afterCountOut())), 'after count-out: the deposit words say where the cash goes');
  // a hold with a deposit after count-out
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('hold Iron Flame for Lee 715-555-0177 tmrw, $10 dep'); await box.press('Enter'); await page.waitForTimeout(300);
  ok(/already counted out today/.test(await page.locator('main').innerText()), 'council r52: the hold card says it before saving');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(300);
  ok(/already counted out today: ring it on the register, but put the cash in an envelope/.test(await page.locator('body').innerText()), 'the hold message says not to put the cash in the counted drawer');
  ok(await page.evaluate(() => SSApp.state().wants.list[0].envelope === true), 'council r52: the hold is marked "cash in an envelope" for the owner');
  // ticking a checklist step while clocked out asks to clock in, once
  const asked = await page.evaluate(async () => { const msgs = []; const real = SSApp.undoToast; SSApp.undoToast = (t, fn, ms, label) => msgs.push(t + ' | ' + label); location.hash = '#/checklists'; SSApp.route(); await new Promise(r => setTimeout(r, 500));
    const boxes = [...document.querySelectorAll('main .cl-steps input[type=checkbox]')].filter(b => !b.checked && !/clock|drawer|sold out/i.test(b.closest('label, div').innerText));
    if (boxes[0]) { boxes[0].click(); await new Promise(r => setTimeout(r, 400)); }
    const again = [...document.querySelectorAll('main .cl-steps input[type=checkbox]')].filter(b => !b.checked && !/clock|drawer|sold out/i.test(b.closest('label, div').innerText));
    if (again[0]) { again[0].click(); await new Promise(r => setTimeout(r, 400)); }
    SSApp.undoToast = real; return { n: boxes.length, msgs, on: !!(window.SSShifts && SSShifts.clockedIn && SSShifts.clockedIn(SSApp.me())) }; });
  ok(asked.n === 0 || asked.on || (asked.msgs.length === 1 && /clocked out.*Clock in now/.test(asked.msgs[0])), 'clocked out: one "Clock in now" ask, not one per tick: ' + JSON.stringify(asked));
  // Round 28 (zv143): after "Clock in now", one tap writes the real start time to the owner
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; Object.keys(sessionStorage).forEach(k => /^ss-clockasked:/.test(k) && sessionStorage.removeItem(k)); }); await page.waitForTimeout(200); // anchor 7: the ask is once a day for the tab, reloads included
  const fixStart = await page.evaluate(async () => { const got = []; const real = SSApp.undoToast; SSApp.undoToast = (t, fn, ms, label) => got.push({ t, fn, label });
    localStorage.removeItem('ss-needowner-draft:' + SSApp.me()); location.hash = '#/checklists'; SSApp.route(); await new Promise(r => setTimeout(r, 400));
    const c = [...document.querySelectorAll('main .cl-steps input[type=checkbox]')].filter(b => !b.checked && !/clock|drawer|sold out/i.test(b.closest('label, div').innerText));
    if (!c[0] || !got.length) { c[0] && c[0].click(); await new Promise(r => setTimeout(r, 400)); }
    const ask = got.find(x => x.label === 'Clock in now'); if (!ask) { SSApp.undoToast = real; return { skipped: true, got: got.map(x => x.label) }; }
    ask.fn(); await new Promise(r => setTimeout(r, 300));
    const tell = got.find(x => /real start time/.test(x.label || '')); SSApp.undoToast = real; if (!tell) return { tell: false, got: got.map(x => x.t + '|' + x.label) };
    tell.fn(); await new Promise(r => setTimeout(r, 600));
    const ta = document.querySelector('main textarea'); return { tell: true, hash: location.hash, text: ta ? ta.value : '' }; });
  ok(fixStart.tell && fixStart.hash === '#/needowner' && /TIME FIX: I forgot to clock in on .+\. I started at __ \(the app clocked me in at /.test(fixStart.text), 'after clocking in late, "Tell the owner my real start time" opens I need the owner with it written: ' + JSON.stringify(fixStart));
  // council r57: a blank start time can't be sent; the time is picked, then it goes
  const send = page.locator('main button', { hasText: 'Send to the owner' });
  await send.click(); await page.waitForTimeout(200);
  ok(await page.locator('main .startfix').isVisible() && /Pick your real start time first/.test(await page.locator('body').innerText()), 'with "__" still in it, Send asks for the start time');
  await page.locator('main input[aria-label="Your real start time"]').fill('16:55'); await page.waitForTimeout(200);
  ok(/I started at 4:55 PM \(/.test(await page.locator('main textarea').inputValue()), 'the picked time goes into the message');
  const nq = await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).length);
  await send.click(); await page.waitForTimeout(400);
  ok((await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).length)) === nq + 1, 'then it sends');
  // noticed later: the link on I need the owner writes it too
  await page.evaluate(() => { location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.locator('main .startfixlink').click(); await page.waitForTimeout(200);
  ok(/TIME FIX: I forgot to clock in on .+I started at __\. Please/.test(await page.locator('main textarea').inputValue()) && await page.locator('main .startfix').isVisible(), '"Forgot to clock in?" link on I need the owner writes it, with the time picker');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
