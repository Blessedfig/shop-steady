// Run: NODE_PATH=/opt/node-tools/node_modules node tests/rows-p10-test.js [screenshot folder]
// Pass 10 (p21, a store manager with a screen reader). Demo app, clock pinned to Fri Jan 1 2027, 10 AM:
//   A. Sign-ups: "View as" Front desk never shows a customer's phone ("phone on file"), nor the phone box or the
//      reminders; the rows' own text names the person ("Remove Tom Example", "Tom Example: Has the book"); ticking
//      Has the book is read out; an old read-out line is cleared when the screen changes
//   B. Check my limit over the limit: one read-out line (the live line above Check stays quiet, the box is no status)
//   C. Gift cards: a blocked store credit ask carries the typed name to the owner; the waiting-refund tick lists
//      every matching ask and names it for a manager
//   D. "Add today's changes": store credit given, the blocked ask with its name, and an event planned today
//   E. Master calendar "+" buttons say what they add; the intro gives a way without dragging
//   F. "Next return" keeps the refund card open with the focus on its first question; "Solved it myself" text names it
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T10:00:00') }); // pinned clock (CI is UTC)
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const snap = sel => page.locator(sel).first().ariaSnapshot();
  const sr = () => page.evaluate(() => (document.getElementById('srsay') || {}).textContent || '');
  const clearRet = () =>
    page.evaluate(() => {
      const S = SSApp.state();
      S.handbook = S.handbook || {};
      (S.handbook[S.site] = S.handbook[S.site] || {}).awayLog = [];
      Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
  const pick = async (q, a) => {
    await page.locator('main .seg[aria-label="' + q + '"] button', { hasText: a }).first().click();
    await page.waitForTimeout(150);
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());

  // ---------- A. sign-ups ----------
  await step('A', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(), me = SSApp.me();
      S.events = (S.events || []).filter(x => x.id !== 'evr10');
      S.events.push({ id: 'evr10', site: S.site, plan: true, kind: 'club', date: '2027-01-08', start: '19:00', title: 'Club night r10', cap: 12, run: me, signups: [{ id: 'sr101', n: 'Tom Example', qty: 1 }, { id: 'sr102', n: 'Ana Sample', qty: 2 }] });
      S.custmem = S.custmem || {};
      const m = (S.custmem[S.site] = S.custmem[S.site] || {});
      (m.evc = m.evc || {}).sr101 = { ph: '608-555-0123' };
      SSApp.save(true);
    });
    await go('#/events/evr10', 'manager');
    let t = flat(await page.locator('main').innerText());
    ok(/Tom Example · 608-555-0123/.test(t), 'A. a manager sees the phone');
    const row = page.locator('main .evsignups li', { hasText: 'Tom Example' });
    ok(flat(await row.locator('button', { hasText: 'Remove' }).innerText()) === 'Remove Tom Example', 'A. the Remove text names the person (' + flat(await row.locator('button', { hasText: 'Remove' }).innerText()) + ')');
    ok(/Tom Example: Has the book/.test(flat(await row.locator('label', { hasText: 'Has the book' }).innerText())), 'A. the Has the book text names the person');
    ok((await row.getByRole('checkbox', { name: 'Tom Example has the book' }).count()) === 1, 'A. the checkbox name stays "Tom Example has the book"');
    await row.getByRole('checkbox', { name: 'Tom Example has the book' }).check();
    await page.waitForTimeout(300);
    ok((await sr()) === 'Tom Example has the book.', 'A. the tick is read out (' + (await sr()) + ')');
    await shot('rows-p10-1-manager');
    // View as Front desk (the manager runs this event): no phone, no phone box, no reminders
    await go('#/signups/evr10', 'staff');
    t = flat(await page.locator('main').innerText());
    ok(!/555-0123/.test(t), 'A. View as Front desk: no phone number');
    ok(/Tom Example · phone on file/.test(t), 'A. View as Front desk: "phone on file"');
    ok(!/Text or email them/.test(t) && (await page.locator('main form.evadd input[name=c]').count()) === 0, 'A. no reminders and no phone box below manager');
    ok(/A manager adds their phone or email later/.test(t) && !/only managers and the owner see them/.test(t), 'A. the line under the form is the front desk one');
    ok(!/555-0123/.test(await page.locator('main').evaluate(m => m.innerHTML)), 'A. the number is not in the page at all');
    await shot('rows-p10-2-frontdesk');
    // the read-out line is cleared on the next screen
    await page.evaluate(() => SSApp.srSay('Old news.'));
    await page.waitForTimeout(200);
    await go('#/home', 'manager');
    ok((await sr()) === '', 'A. an old read-out line is cleared when the screen changes');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = S.events.filter(x => x.id !== 'evr10');
      SSApp.save(true);
    });
  });

  // ---------- B. over the limit: one read-out line ----------
  await step('B', async () => {
    await clearRet();
    await go('#/away/refund', 'staff');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('900');
    await page.waitForTimeout(300);
    await page.locator('main .chkbtn').click();
    await page.waitForTimeout(400);
    ok(/Not sent yet\./.test(await sr()), 'B. the verdict is read out once (' + (await sr()) + ')');
    ok((await page.locator('main .retpin').getAttribute('aria-live')) === 'off', 'B. the line above Check stays quiet right after Check');
    ok((await page.locator('main .awayres [role=status]').count()) === 0, 'B. the verdict box is not a second status');
    await page.waitForTimeout(1700);
    ok((await page.locator('main .retpin').getAttribute('aria-live')) === null, 'B. the line above Check speaks again later');
    await clearRet();
  });

  // ---------- F. Next return ----------
  await step('F', async () => {
    await clearRet();
    await go('#/away/refund', 'manager');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('5');
    await page.locator('main .chkbtn').click();
    await page.waitForTimeout(500);
    const nx = page.locator('main button.retnext:visible').first();
    ok((await nx.count()) === 1, 'F. "Next return" shows after a yes');
    await nx.click();
    await page.waitForTimeout(500);
    ok((await page.locator('main .away-ans .seg').count()) > 0, 'F. the refund card stays open');
    ok(await page.evaluate(() => !!document.activeElement && !!document.activeElement.closest('.away-ans .seg')), 'F. the focus is on the first question');
    ok((await page.locator('main .seg button[aria-pressed=true]').count()) === 0, 'F. the questions are blank');
    await clearRet();
  });

  // ---------- C. gift cards: blocked ask carries the name; every waiting ask listed and named ----------
  await step('C', async () => {
    await clearRet();
    await page.evaluate(() => {
      const S = SSApp.state(), L = S.handbook[S.site].awayLog, at = new Date().toISOString();
      L.unshift({ id: 'wr1', at, sent: at, by: 'Sam Clerk', sit: 'refund', amt: 42.5, ok: false, lim: 25, how: 'full', note: 'Pat Example, unopened cookbook' });
      L.unshift({ id: 'wr2', at, sent: at, by: 'Sam Clerk', sit: 'refund', amt: 42.5, ok: false, lim: 25, how: 'credit', note: 'scuffed atlas' });
      S.custmem = S.custmem || {};
      const m = (S.custmem[S.site] = S.custmem[S.site] || {});
      (m.gcc = m.gcc || {}).wr2 = { n: 'Lee Sample' };
      SSApp.save(true);
    });
    await go('#/gift', 'manager');
    const box = page.locator('main details.gccredit');
    await box.locator('summary').click();
    await box.locator('select').first().selectOption('return');
    await box.getByLabel('Amount ($)').fill('42.50');
    await page.waitForTimeout(300);
    const lines = page.locator('main .gcwait label.gcwaitline');
    ok((await lines.count()) === 2, 'C. both waiting $42.50 asks are listed (' + (await lines.count()) + ')');
    const lt = flat(await page.locator('main .gcwait').innerText());
    ok(/Pat Example, unopened cookbook/.test(lt) && /Lee Sample/.test(lt), 'C. a manager sees whose ask each is (' + lt.slice(0, 200) + ')');
    const bx = lines.locator('input[type=checkbox]');
    ok(!(await bx.nth(0).isChecked()) && !(await bx.nth(1).isChecked()), 'C. neither is ticked to start');
    await bx.nth(0).check();
    await bx.nth(1).check();
    ok(!(await bx.nth(0).isChecked()), 'C. ticking one unticks the other');
    await bx.nth(1).uncheck();
    await box.getByLabel('Note').fill('returned 2 paperbacks');
    await box.getByLabel('Name (optional)').fill('Max Example');
    await box.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    const q = await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).map(a => a.q).find(x => /store credit asked/.test(x)) || '');
    ok(/Note: returned 2 paperbacks/.test(q) && !/Max Example/.test(q), 'C. the owner\'s ask has no name in its words, which staff receive (' + q.slice(-80) + ')');
    const e = await page.evaluate(() => {
      const S = SSApp.state(), x = S.handbook[S.site].awayLog.find(y => /returned 2 paperbacks/.test(y.note || '') && !y.ok);
      return x && { cust: x.cust || '', priv: (((S.custmem || {})[S.site] || {}).gcc || {})[x.id], name: SSApp.creditCust(x.id) };
    });
    ok(!!e && !e.cust && e.priv && e.priv.n === 'Max Example' && e.name === 'Max Example', 'C. the name is kept in the private customer area, not on the log line (' + JSON.stringify(e) + ')');
    // staff see no names on the waiting tick
    await go('#/gift', 'staff');
    const b2 = page.locator('main details.gccredit');
    if ((await b2.count()) === 1) {
      if (!(await b2.evaluate(d => d.open))) await b2.locator('summary').click();
      await b2.locator('select').first().selectOption('return');
      await b2.getByLabel('Amount ($)').fill('42.50');
      await page.waitForTimeout(300);
      ok(!/Pat Example|Lee Sample/.test(flat(await page.locator('main .gcwait').innerText())), 'C. below manager the tick names nobody');
    } else ok(true, 'C. (no store credit box for staff here)');
  });

  // ---------- D. Add today's changes ----------
  await step('D', async () => {
    await go('#/gift', 'manager');
    const box = page.locator('main details.gccredit');
    if (!(await box.evaluate(d => d.open))) await box.locator('summary').click();
    await box.locator('select').first().selectOption('return');
    await box.getByLabel('Amount ($)').fill('18');
    await page.waitForTimeout(200);
    await box.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.id !== 'evr11');
      S.events.push({ id: 'evr11', site: S.site, plan: true, kind: 'club', date: '2027-01-08', start: '19:00', title: 'Club night r11', signups: [], by: SSApp.me(), at: new Date().toISOString() });
      Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
    await go('#/needowner', 'manager');
    await page.locator('main button.addchg').first().click();
    await page.waitForTimeout(1500);
    const t = await page.locator('main textarea').first().inputValue();
    ok(/Store credit given: \$18\.00 \(/.test(t), 'D. store credit given reads as store credit (' + t + ')');
    ok(/Store credit \$42\.50 sent to you \(waiting\) · Max Example · returned 2 paperbacks/.test(t), 'D. the blocked ask with its name');
    ok(/Event planned: Club night r11, Fri, Jan 8 7(:00)? ?PM/i.test(t), 'D. the event planned today');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = S.events.filter(x => x.id !== 'evr11');
      Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
    await clearRet();
  });

  // ---------- E. calendar ----------
  await step('E', async () => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await go('#/calendar', 'manager');
    const plus = page.locator('main button.pcplus');
    const n = await plus.count();
    const texts = n ? await plus.evaluateAll(bs => bs.map(b => b.innerText.replace(/\s+/g, ' ').trim())) : [];
    ok(n > 0 && texts.every(x => /^\+ ?Add a shift \w{3} /.test(x) || /^Add a shift/.test(x)), 'E. every "+" says what it adds (' + texts.slice(0, 2).join(' | ') + ')');
    ok(/tap it to change its day and person/.test(flat(await page.locator('main').innerText())), 'E. the intro gives a way without dragging');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  // ---------- F2. Solved it myself ----------
  await step('F2', async () => {
    await page.evaluate(() => {
      Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k));
    });
    await go('#/needowner', 'manager');
    await page.locator('main textarea').first().fill('Is the spare tape in the back r10?');
    await page.locator('main input[name=askhow][value=plain]').check();
    await page.locator('main button', { hasText: /^Send to the owner/ }).click();
    await page.waitForTimeout(600);
    const sb = page.locator('main li', { hasText: 'spare tape in the back r10' }).locator('button.solvedme');
    ok(/^Solved it myself ?: Is the spare tape in the back r10\?$/.test(flat(await sb.innerText())), 'F. the "Solved it myself" text names its question (' + flat(await sb.innerText()) + ')');
  });

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
