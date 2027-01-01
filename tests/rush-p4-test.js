// Run: node tests/rush-p4-test.js [screenshot folder]
// fixp4 (bot p10: the busiest Saturday, a clerk on a phone with a line). Demo app on a phone (390 wide), store time
// America/Chicago, clock pinned to Sat Jan 2 2027, 11:04 AM there:
//   A. Return: the store's rule folds on a phone; after the store credit is made, "Next return" empties the form;
//      with the app's gift card list on, no "Give them a gift card" on the register next to "Make the store credit"
//   B. Store credit slip: "Text it to them" (number and balance, no name) and "Print slip"
//   C. Owner's Today: returns over the clerk limit 3+ times this week (information, links to the limits)
//   D. Ring up a sale: a "Gift card or credit" way to pay, with honest register steps
//   E. Staff Today on a phone: Return, Gift card or credit, Hold in one row
//   F. Pass on today's numbers: store credit given, refunds waiting on the owner, requests that need a call
//   G. Quick box: no ", pick up" left in a hold's title, no colon after "Special order", no deposit/date ask without one
//   H. Card history times are store (device) time, not UTC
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
  console.log(fails ? fails + ' FAILED' : 'All passed');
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true });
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
  page.on('dialog', d => d.dismiss());
  await page.clock.install({ time: new Date('2027-01-02T17:04:00Z') }); // 11:04 AM in Chicago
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
    await page.waitForTimeout(600);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.handbook = S.handbook || {};
    (S.handbook[S.site] = S.handbook[S.site] || {}).awayLog = [];
    Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k));
    SSApp.save(true);
  });

  // ---------- A + B. Return at a rush ----------
  const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
  const pick = async (q, a) => {
    await seg(q).filter({ hasText: a }).first().click();
    await page.waitForTimeout(150);
  };
  let cr = null;
  await step('A', async () => {
    await go('#/away/refund', 'staff');
    const fold = page.locator('main details.retrulefold');
    ok((await fold.count()) === 1 && !(await fold.evaluate(d => d.open)), 'A. phone: the store\'s rule is folded ("The store\'s rule")');
    const qTop = await seg('Did they buy it here?').first().evaluate(x => x.getBoundingClientRect().top + scrollY);
    ok(qTop < 700, 'A. the first question is near the top (' + Math.round(qTop) + ' px)');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Looks read');
    await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'Receipt');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('12.50');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(500);
    const before = flat(await page.locator('main .awayres').innerText());
    ok(/Make the store credit/.test(before) && !/Give them a gift card/.test(before), 'A. one credit: "Make the store credit" and no "Give them a gift card" on the register (' + before.slice(0, 200) + ')');
    const why = flat(await page.locator('main .retwhy').evaluate(x => x.textContent).catch(() => ''));
    ok(!/Give them a gift card/.test(why), 'A. the Why fold says no gift card on the register either');
    ok(!(await page.locator('main .retnext').isVisible()), 'A. "Next return" waits until the credit is made');
    await page.locator('main button', { hasText: /^Make the store credit/ }).click();
    await page.waitForTimeout(500);
    cr = (await gift()).find(x => x.from === 'return');
    const res = flat(await page.locator('main .awayres').innerText());
    ok(cr && res.includes('Give them the number ' + cr.no + ' (on their receipt or a slip)'), 'B. "give them the number (on their receipt or a slip)"');
    const sms = await page.locator('main .gcslip a', { hasText: 'Text it to them' }).getAttribute('href');
    const body = decodeURIComponent(String(sms).split('body=')[1] || '');
    ok(/^sms:/.test(sms) && body.includes(cr.no) && body.includes('$12.50') && !/Alex|Jordan/.test(body), 'B. Text it to them: number and balance, no name (' + body + ')');
    ok((await page.locator('main .gcslip button', { hasText: 'Print slip' }).count()) === 1, 'B. Print slip');
    await shot('rush-p4-1-return-done');
    const nx = page.locator('main .retnext');
    ok(await nx.isVisible(), 'A. "Next return" shows once the credit is made');
    await nx.click();
    await page.waitForTimeout(700);
    ok((await page.locator('main input[aria-label="Amount in dollars"]').inputValue()) === '', 'A. Next return: the amount is empty');
    ok((await page.locator('main .seg button[aria-pressed="true"]').count()) === 0, 'A. Next return: no answer picked');
    ok(!/Store credit SC-/.test(flat(await page.locator('main .awayres').innerText())), 'A. Next return: the last result is gone');
    // over the limit, sent to the owner: Next return too
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('500');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(500);
    await page.locator('main button.sendown').click();
    await page.waitForTimeout(500);
    ok(await page.locator('main .retnext').isVisible(), 'A. sent to the owner: "Next return" shows');
  });

  // ---------- F. Pass on today's numbers ----------
  await step('F', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.wants = S.wants || { list: [] };
      S.wants.list.push({ id: 'wr1', site: S.site, at: new Date().toISOString(), by: 'Alex', text: 'The Wager', name: 'Lee', contact: '608-555-0333', status: 'new' });
    });
    const t = await page.evaluate(() => SSApp.rushNums());
    ok(/Store credit given: \$12\.50 \(1\)\./.test(t), 'F. store credit given today ($ and count): ' + t);
    ok(/1 refund waiting on the owner\./.test(t), 'F. refunds waiting on the owner');
    ok(/1 request saved today needs a call\./.test(t), 'F. requests saved today that need a call');
  });

  // ---------- C. Owner's Today ----------
  await step('C', async () => {
    await page.evaluate(() => {
      const L = SSApp.state().handbook[SSApp.state().site].awayLog;
      const at = h => new Date(Date.now() - h * 36e5).toISOString();
      [32, 38, 41].forEach((a, i) => L.push({ id: 'ov' + i, at: at(i * 20 + 1), by: 'Sam', sit: 'refund', amt: a, lim: 25, ok: false, how: 'full', seen: true }));
      L.push({ id: 'ovold', at: at(24 * 9), by: 'Sam', sit: 'refund', amt: 90, lim: 25, ok: false, how: 'full', seen: true });
    });
    const line = await page.evaluate(() => SSApp.retOverLine());
    ok(/^Returns went over the clerk limit 4 times this week \(most were \$32-\$500\)\. Change the limit ›$/.test(line || ''), 'C. the line counts this week only: ' + line);
    await go('#/home', 'owner');
    const hq = page.locator('main button, main a', { hasText: 'Hide the quick start' });
    if (await hq.count()) {
      await hq.first().click();
      await page.waitForTimeout(600);
    }
    const a = page.locator('main a[href="#/away"]', { hasText: 'Returns went over the clerk limit' });
    ok((await a.count()) === 1, 'C. owner: the line is on Today and opens Need a decision? (the limits)');
    await page.evaluate(() => { const L = SSApp.state().handbook[SSApp.state().site].awayLog; L.splice(0, L.length, ...L.filter(x => !/^ov[01]$/.test(x.id))); });
    ok((await page.evaluate(() => SSApp.retOverLine())) === null, 'C. under 3 this week: no line');
  });

  // ---------- D. Ring up a sale ----------
  await step('D', async () => {
    await go('#/ringup', 'staff');
    await page.locator('main button[data-k="credit"]').click();
    await page.waitForTimeout(200);
    const t = flat(await page.locator('main').innerText());
    ok(/Gift card or store credit/.test(t) && /custom discount, or as a payment named "Store credit SC-…"/.test(t) && /Ask the owner which way your register does it/.test(t), 'D. "Gift card or credit" way to pay, with the honest register step');
    ok(/The rest in cash or card/.test(t), 'D. the rest in cash or card');
  });

  // ---------- E. Staff Today on a phone ----------
  await step('E', async () => {
    await go('#/home', 'staff');
    const row = page.locator('main nav.rushrow a');
    const hrefs = await row.evaluateAll(l => l.map(a => a.getAttribute('href')));
    ok(hrefs.join(' ') === '#/away/refund #/gift #/jot/hold', 'E. one row: Return, Gift card or credit, Hold (' + hrefs.join(' ') + ')');
    const top = await page.locator('main nav.rushrow').evaluate(x => x.getBoundingClientRect().top);
    const tiles = await page.locator('main .bigtiles').first().evaluate(x => x.getBoundingClientRect().top);
    ok(top < tiles, 'E. above the tile list');
    await shot('rush-p4-2-today');
    await go('#/home', 'owner');
    ok((await page.locator('main nav.rushrow').count()) === 0, 'E. not on the owner\'s Today');
  });

  // ---------- G. Quick box ----------
  await step('G', async () => {
    await go('#/jot', 'staff');
    const W = 'main textarea[aria-label="What do they want"]';
    await page.fill(W, 'Hold Fourth Wing for Jo, pick up tomorrow');
    await page.fill('main input[aria-label="Phone or email (optional)"]', '608-555-0222');
    await page.click('main button:has-text("Save")');
    await page.waitForTimeout(400);
    await page.locator('main [data-keepopen]:visible button', { hasText: 'Save as a hold' }).click();
    await page.waitForTimeout(400);
    const hold = await page.evaluate(() => SSApp.state().wants.list.filter(x => x.hold).pop());
    ok(hold && hold.text === 'Fourth Wing' && hold.name === 'Jo', 'G. hold title "Fourth Wing", no ", pick up" (' + (hold && hold.text) + ')');
    await page.fill(W, 'Special order: The Wager by David Grann hardcover');
    await page.fill('main input[aria-label="Customer name (optional)"]', 'Lee Ortiz');
    await page.fill('main input[aria-label="Phone or email (optional)"]', '608-555-0333');
    await page.click('main button:has-text("Save")');
    await page.waitForTimeout(400);
    const ask = flat(await page.locator('main [data-keepopen="md-page"]').innerText());
    ok(/^Looks like a special order\./.test(ask) && !/deposit or a date/.test(ask), 'G. no "deposit or a date" when neither was typed (' + ask.slice(0, 60) + ')');
    await page.click('main button:has-text("Finish on the order form")');
    await page.waitForTimeout(700);
    const v = await page.locator('main input[aria-label="What did they ask for"], main textarea[aria-label="What did they ask for"]').first().inputValue();
    ok(v === 'The Wager by David Grann hardcover', 'G. no colon kept after "Special order" (' + v + ')');
    await go('#/jot', 'staff');
    await page.fill(W, 'Iron Flame, $10 deposit');
    await page.click('main button:has-text("Save")');
    await page.waitForTimeout(400);
    ok(/^Looks like a deposit or a date\./.test(flat(await page.locator('main [data-keepopen="md-page"]').innerText())), 'G. a typed deposit still asks "deposit or a date"');
  });

  // ---------- H. Card history time ----------
  await step('H', async () => {
    await go('#/gift/' + cr.id, 'staff');
    await page.locator('main .gcuse input').first().fill('5');
    await page.locator('main .gcuse button', { hasText: /^Use/ }).click();
    await page.waitForTimeout(700);
    const hist = flat(await page.locator('main .gchistlist').innerText());
    ok(/11:0\d AM · −\$5\.00/.test(hist), 'H. the use shows 11:0x AM store time, not UTC (' + hist.slice(0, 160) + ')');
    const doneMsg = flat(await page.locator('main .gcdone').innerText());
    ok(/take \$5\.00 off as a custom discount or a payment named "Store credit SC-/.test(doneMsg) && /ask the owner which way/.test(doneMsg), 'H. the Use message says the same register step as Ring up');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
