// Run: NODE_PATH=/opt/node-tools/node_modules node tests/voice-p12-test.js [screenshot folder]
// Pass 12 (p21, a store manager with a screen reader). Demo app, clock pinned to Fri Jan 1 2027, 10 AM:
//   A. A customer's phone on a refund ask goes to the private customer area (custmem gcc, keyed by the ask), never on the
//      log line or in the ask's words; View as Front desk shows "phone on file"; an older line's phone moves there
//   B. Managers and the owner see the customer (name, phone) on every row about a blocked store credit: While you were
//      away, Waiting on the owner (which says "store credit", not "refund"), My questions, Asked of you
//   C. One message per action: Check my limit and Send each show one; Next return and Make the store credit repeat none
//   D. "Add today's changes": a lot credit is one line; today's event sign-ups are counted
//   E. Sign-ups: "How many" names the person; a Has the book tick keeps the place and focus; a summary inside a closed
//      fold has words; the limit table says what applies to store credit for books bought as a lot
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

  const msgs = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.toast, [role=status], [role=alert]')]
        .filter(el => {
          const r = el.getBoundingClientRect(),
            s = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden]');
        })
        .map(t => t.innerText.replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    );
  const quiet = () =>
    page.evaluate(() => {
      document.querySelectorAll('#toasttray .toast').forEach(t => t.remove());
      if (SSApp.srSay) SSApp.srSay('');
    });
  const overTo = async (tier, amt) => {
    await clearRet();
    await go('#/away/refund', tier);
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    await page.locator('main input[aria-label="Amount in dollars"]').fill(amt);
    await page.waitForTimeout(400);
  };

  // ---------- A + C. the phone goes private; one message per action ----------
  await step('A', async () => {
    await overTo('staff', '900');
    await quiet();
    await page.locator('main .chkbtn').click();
    await page.waitForTimeout(700);
    let m = await msgs();
    ok(m.length === 1 && /Not sent yet/.test(m[0]), 'C. Check my limit over the limit: one message (' + m.join(' / ') + ')');
    await quiet();
    await page.getByLabel("Customer's phone").fill('608-555-0142');
    await page.locator('main button.sendown').click();
    await page.waitForTimeout(700);
    m = await msgs();
    ok(m.length === 1 && /^Sent to the owner at .*with the customer's phone\.$/.test(m[0]), 'C. Send: one message, no number in it (' + m.join(' / ') + ')');
    const e = await page.evaluate(() => {
      const S = SSApp.state(),
        x = S.handbook[S.site].awayLog.find(y => y.sent && y.amt === 900);
      const a = x && SSApp.knowMine().find(k => k.id === x.askId);
      return x && { phone: x.phone || '', hasPh: !!x.hasPh, priv: ((((S.custmem || {})[S.site] || {}).gcc || {})[x.id] || {}).ph, q: a ? a.q : '' };
    });
    ok(!!e && !e.phone && e.hasPh && e.priv === '608-555-0142', 'A. the phone is in the private customer area, not on the log line (' + JSON.stringify(e) + ')');
    ok(!!e && !/555/.test(e.q) && /Customer phone on file\./.test(e.q), "A. the ask's words carry no number (" + (e && e.q.slice(-60)) + ')');
    let t = flat(await page.locator('main').innerText());
    ok(!/555-0142/.test(t) && /Customer: phone on file\./.test(t), 'A. View as Front desk: the sent line says "phone on file"');
    await go('#/away', 'staff');
    t = flat(await page.locator('main').innerText());
    ok(!/555-0142/.test(t) && /customer phone on file/.test(t), 'A. View as Front desk: "phone on file" on What you asked or decided today');
    ok(!/555-0142/.test(await page.locator('main').evaluate(x => x.innerHTML)), 'A. the number is nowhere in the Front desk page');
    await shot('voice-p12-1-frontdesk');
    // Next return: the old words aren't there to be read again
    await go('#/away/refund', 'staff');
    await page.evaluate(() => SSApp.srSay('Sent to the owner.'));
    await page.waitForTimeout(150);
    const nx = page.locator('main button.retnext:visible').first();
    if (await nx.count()) {
      await nx.click();
      await page.waitForTimeout(300);
      ok((await sr()) === '', 'C. Next return clears the last message (' + (await sr()) + ')');
    } else ok(!/Sent to the owner at/.test(flat(await page.locator('main .awayres').innerText().catch(() => ''))), 'C. opened again, the card starts clean (fixp17): the old words are not there'); // fixp17 (p39)
    // the line above Check is no live region; an old read-out line empties by itself
    ok((await page.locator('main .retpin[role], main .retpin[aria-live]').count()) === 0, 'C. the rule line above Check is not a live region');
    await page.evaluate(() => SSApp.srSay('Old words.'));
    await page.waitForTimeout(7300);
    ok((await sr()) === '', 'C. a read-out line empties after a few seconds');
    // an older line with the phone on it: View as Front desk masks it; a manager's device moves it
    await page.evaluate(() => {
      const S = SSApp.state(),
        at = new Date().toISOString();
      S.handbook[S.site].awayLog.unshift({ id: 'wold9', at, sent: at, by: SSApp.me(), sit: 'refund', amt: 41, ok: false, lim: 25, how: 'full', note: 'old one', phone: '608-555-0111' });
      SSApp.save(true);
    });
    await go('#/away', 'staff');
    t = flat(await page.locator('main').innerText());
    ok(!/555-0111/.test(t), 'A. an older line: no number below manager');
    await go('#/away', 'manager');
    const o = await page.evaluate(() => {
      const S = SSApp.state(),
        x = S.handbook[S.site].awayLog.find(y => y.id === 'wold9');
      return { phone: x.phone || '', hasPh: !!x.hasPh, priv: (((S.custmem || {})[S.site] || {}).gcc || {}).wold9 };
    });
    ok(!o.phone && o.hasPh && o.priv && o.priv.ph === '608-555-0111', 'A. a manager\'s device moves an older phone to the private area (' + JSON.stringify(o) + ')');
    ok(/Customer: 608-555-0111/.test(flat(await page.locator('main').innerText())), 'A. the manager still sees it');
    await clearRet();
  });

  // ---------- C2. Make the store credit: one message ----------
  await step('C2', async () => {
    await clearRet();
    await go('#/away/refund', 'manager');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Looks read');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('19.99');
    await page.waitForTimeout(300);
    await page.locator('main .chkbtn').click();
    await page.waitForTimeout(500);
    const mk = page.locator('main button', { hasText: /^Make the store credit/ }).first();
    ok((await mk.count()) === 1, 'C. Make the store credit is there after a yes');
    await quiet();
    await mk.click();
    await page.waitForTimeout(600);
    const m = await msgs();
    ok(m.length === 1 && /^Made store credit /.test(m[0]), 'C. Make the store credit: one message (' + m.join(' / ') + ')');
    await clearRet();
  });

  // ---------- B. the customer on every owner/manager row ----------
  await step('B', async () => {
    await clearRet();
    await go('#/gift', 'manager');
    const box = page.locator('main details.gccredit');
    if (!(await box.evaluate(d => d.open))) await box.locator('summary').click();
    await box.getByLabel('Amount ($)').fill('40');
    await box.locator('select').first().selectOption('return');
    await box.getByLabel('Note').fill('Damaged atlas');
    await box.getByLabel('Name (optional)').fill('Rosa Example');
    await box.getByLabel(/^Phone/).fill('608-555-0177');
    await page.waitForTimeout(200);
    await box.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(500);
    const e = await page.evaluate(() => {
      const S = SSApp.state(),
        x = S.handbook[S.site].awayLog.find(y => /Damaged atlas/.test(y.note || '') && !y.ok);
      const a = x && SSApp.knowMine().find(k => k.id === x.askId);
      return x && { id: x.id, phone: x.phone || '', priv: (((S.custmem || {})[S.site] || {}).gcc || {})[x.id], q: a ? a.q : '' };
    });
    ok(!!e && !e.phone && e.priv && e.priv.n === 'Rosa Example' && e.priv.ph === '608-555-0177', 'A. Give store credit: name and phone in the private area only (' + JSON.stringify(e) + ')');
    ok(!!e && !/555|Rosa/.test(e.q), "A. Give store credit: the ask's words carry neither");
    await go('#/away', 'manager');
    let t = flat(await page.locator('main').innerText());
    ok(/Customer: Rosa Example, 608-555-0177/.test(t), 'B. While you were away names the customer (manager)');
    await go('#/away/refund', 'manager');
    t = flat(await page.locator('main .refundwait').first().innerText().catch(() => ''));
    ok(/\$40\.00 store credit, sent/.test(t) && /Rosa Example/.test(t), 'B. Waiting on the owner says store credit and names them (' + t + ')');
    await go('#/needowner', 'manager');
    t = flat(await page.locator('main').innerText());
    ok(/store credit asked[^]*Customer: Rosa Example, 608-555-0177/.test(t), 'B. My questions names the customer');
    // the owner's Asked of you (an ask someone else sent)
    await page.evaluate(id => {
      const S = SSApp.state(),
        x = S.handbook[S.site].awayLog.find(y => y.id === id);
      const a = SSApp.knowMine().find(k => k.id === x.askId);
      a.by = 'Sam Clerk';
      SSApp.save(true);
    }, e.id);
    await go('#/home', 'owner');
    t = flat(await page.locator('main').innerText());
    ok(/Customer: Rosa Example, 608-555-0177/.test(t), 'B. Asked of you names the customer for the owner');
    await go('#/home', 'staff');
    ok(!/Rosa Example|555-0177/.test(flat(await page.locator('main').innerText())), 'B. Front desk sees neither');
  });

  // ---------- D. Add today's changes ----------
  await step('D', async () => {
    await go('#/gift', 'manager');
    const box = page.locator('main details.gccredit');
    if (!(await box.evaluate(d => d.open))) await box.locator('summary').click();
    await box.getByLabel('Amount ($)').fill('60');
    await box.locator('select').first().selectOption('lot');
    await box.getByLabel('Note').fill('Box of hardcovers');
    await box.getByLabel('Name (optional)').fill('Leon Example');
    await page.waitForTimeout(200);
    await quiet();
    await box.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.id !== 'evp12');
      const at = new Date().toISOString();
      S.events.push({ id: 'evp12', site: S.site, plan: true, kind: 'club', date: '2027-01-07', start: '18:30', title: 'Club p12', cap: 12, at: '2026-12-20T10:00:00Z', signups: [{ id: 'sp1', n: 'Dana Example', qty: 1, at }, { id: 'sp2', n: 'Leon Example', qty: 2, at }, { id: 'sp3', n: 'Old Example', qty: 1, at: '2026-12-20T10:00:00Z' }] });
      Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
    await go('#/needowner', 'manager');
    await page.locator('main button.addchg').first().click();
    await page.waitForTimeout(1500);
    const t = await page.locator('main textarea').first().inputValue();
    ok((t.match(/\$60\.00/g) || []).length === 1, 'D. the $60 lot credit is one line (' + t + ')');
    ok(/Store credit given: \$60\.00 \([^)]+\), books bought as a lot · Leon Example · Box of hardcovers/.test(t), 'D. it reads as store credit, with the name');
    ok(/Sign-ups for Club p12 \(Thu, Jan 7\): 3 people \(Dana Example, Leon Example ×2\)/.test(t), "D. today's sign-ups are counted (names for a manager)");
    await page.evaluate(() => {
      Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k));
    });
  });

  // ---------- E. sign-ups, folds, limit table ----------
  await step('E', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        ev = S.events.find(x => x.id === 'evp12');
      for (let i = 0; i < 12; i++) ev.signups.push({ id: 'spx' + i, n: 'Person Example' + i, qty: 1 });
      ev.run = SSApp.me();
      SSApp.save(true);
    });
    await go('#/events/evp12', 'manager');
    ok(flat(await page.locator('main .evqty').first().innerText()) === 'How many for Dana Example', 'E. "How many" names the person (' + flat(await page.locator('main .evqty').first().innerText()) + ')');
    const cb = page.getByRole('checkbox', { name: 'Person Example8 has the book' });
    await cb.scrollIntoViewIfNeeded();
    const y0 = await page.evaluate(() => scrollY);
    await cb.click();
    await page.waitForTimeout(500);
    const y1 = await page.evaluate(() => scrollY);
    ok(y0 > 200 && Math.abs(y1 - y0) < 5, 'E. a Has the book tick keeps the place (' + y0 + ' -> ' + y1 + ')');
    ok(await page.evaluate(() => (document.activeElement || {}).getAttribute && document.activeElement.getAttribute('aria-label') === 'Person Example8 has the book'), 'E. and the focus');
    await go('#/events', 'manager');
    const sums = await page.evaluate(() => [...document.querySelectorAll('main summary')].map(s => (s.innerText || s.getAttribute('aria-label') || s.title || '').trim()));
    ok(sums.length > 1 && sums.every(Boolean), 'E. every summary has words, even inside a closed fold (' + sums.join(' | ') + ')');
    await go('#/away', 'manager');
    const lot = flat(await page.locator('main .limlot').first().innerText().catch(() => ''));
    ok(/Store credit for books bought as a lot/.test(lot) && /Used-book buying rules/.test(lot) && /No refund limit/.test(lot), 'E. the limit table says what applies to a lot (' + lot + ')');
    await shot('voice-p12-2-limits');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = S.events.filter(x => x.id !== 'evp12');
      SSApp.save(true);
    });
  });

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
