// Run: node tests/close-p7-test.js [screenshot folder]
// fixp7 (bot p18: a clerk closing alone). Demo app on a phone (390 wide), store time America/Chicago, clock pinned to
// Fri Jan 1 2027, 7:30 PM there:
//   A. A cash refund written down before the cash training says "Written down, not given yet: the cash waits for …",
//      not "Saved: Full refund in cash", with "Take the 5-minute cash training now"; the urgent ask remembers its id
//   B. Trained and counted in: "I gave the $20.03 cash" closes the urgent ask as "Handled: the cash was given by … Nothing
//      to do." (Undo puts it back)
//   C. Count-out: Cash refunds given is filled from that refund, saved before the count-in ("from the returns saved today")
//   D. My questions: "Solved it myself" closes your own waiting question (Undo); never on a time fix
//   E. Gift card Sell form: "Paid with" kept on the card; Pass on today's numbers names the cards and their cash; a
//      number already on the list clears the old green "Saved" box first
//   F. Hold page: Hold picked, name and phone typed, "pick up tomorrow": saved at once with tomorrow's date
//   G. Drawer: "start time sent, waiting for an OK" instead of "counted in with no clock-in on record"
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
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-02T01:30:00Z') }); // Fri Jan 1, 7:30 PM in Chicago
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    if (SSApp.tillSeedDemo) SSApp.tillSeedDemo();
    S.till.trained = {};
    S.till.sites[site].sessions = [];
    S.shifts.punches[site] = [];
    S.shifts.sched[site] = [];
    S.handbook = S.handbook || {};
    const hb = (S.handbook[site] = S.handbook[site] || {});
    hb.awayLog = [];
    hb.away = hb.away || {};
    delete hb.away.phone;
    hb.away.on = false;
    SSApp.save(true);
  });
  const refund = async amt => {
    await go('#/away/refund', 'staff');
    const pick = { 'Did they buy it here?': /^Yes$/, 'How is it?': 'Like new', 'When did they buy it?': 'In the last 30 days', 'Proof they bought it here?': /Receipt/, 'How did they pay?': 'Cash' };
    for (const q of Object.keys(pick)) {
      const g = page.locator('[aria-label="' + q + '"] button', { hasText: pick[q] }).first();
      if (await g.count()) await g.click();
      await page.waitForTimeout(120);
    }
    await page.locator('main input[aria-label="Amount in dollars"]').fill(amt);
    await page.waitForTimeout(150);
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(500);
  };
  const entry = () => page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog.find(x => x.sit === 'refund' && !x.undone));
  const askOf = id => page.evaluate(i => SSApp.knowAsksAbout(a => a.id === i)[0] || null, id);

  // ---------- A. written down, not given yet ----------
  await step('A', async () => {
    await refund('20.03');
    const res = flat(await page.locator('main .awayres').innerText());
    ok(/Written down, not given yet: the cash waits for a manager or the owner/.test(res), 'A. "Written down, not given yet: the cash waits for a manager or the owner" (' + res.slice(0, 200) + ')');
    ok(!/Saved: Full refund in cash/.test(res), 'A. no "Saved: Full refund in cash" while the cash waits');
    const tr = page.locator('main .awayres a.trainnow');
    ok((await tr.count()) === 1 && /^#\/cashtrain\/refund\./.test(await tr.getAttribute('href')) && /Take the 5-minute cash training now/.test(await tr.innerText()), 'A. "Take the 5-minute cash training now" right there');
    const e = await entry();
    ok(e && e.wait === 'train' && !e.gave, 'A. the refund remembers the cash had to wait (wait: ' + (e && e.wait) + ')');
    await shot('close-p7-held');
    await page.locator('main .cashalone button.cashsend').click();
    await page.waitForTimeout(300);
    const e2 = await entry(),
      a = e2 && (await askOf(e2.cashAskId));
    ok(a && /^TODAY: Cash refund of \$20\.03 waiting/.test(a.q) && !a.done, 'A. the urgent ask is linked to the refund (' + (a && a.q.slice(0, 50)) + ')');
  });

  // ---------- B. trained, counted in: I gave the cash ----------
  await step('B', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.till.trained[SSApp.me()] = new Date().toISOString();
      S.till.sites[S.site].sessions = [{ id: 'p7', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() + 6e4).toISOString(), inTotal: 150, events: [] }];
      SSApp.save(true);
    });
    await page.clock.runFor(120000);
    await go('#/away/refund', 'staff');
    const gb = page.locator('main .awayres button.cashgivebtn');
    ok((await gb.count()) === 1 && /I gave the \$20\.03 cash/.test(await gb.innerText()), 'B. "I gave the $20.03 cash" once the cash may be handed over');
    ok(/Written down, not given yet: hand over the \$20\.03 now/.test(flat(await page.locator('main .awayres').innerText())), 'B. the line says to hand it over now');
    await gb.click();
    await page.waitForTimeout(300);
    let e = await entry(),
      a = await askOf(e.cashAskId);
    ok(e.gave && a && a.done === 'reply' && a.reply === 'Handled: the cash was given by ' + e.gaveBy + ' at 7:32 PM. Nothing to do.', 'B. the ask closes: "' + (a && a.reply) + '"');
    const gl = flat(await page.locator('main .awayres .cashgave').innerText());
    ok(/✓ Cash given by .* The ask to the owner is closed: nothing for them to do\./.test(gl), 'B. "✓ Cash given by …" (' + gl + ')');
    ok(/Saved: Full refund in cash: \$20\.03/.test(flat(await page.locator('main .awayres').innerText())), 'B. now "Saved: Full refund in cash: $20.03"');
    await page.locator('main .awayres .cashgave button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(300);
    e = await entry();
    a = await askOf(e.cashAskId);
    ok(!e.gave && a && !a.done, 'B. Undo: not given, the ask waits again');
    await page.locator('main .awayres button.cashgivebtn').click();
    await page.waitForTimeout(300);
    ok(!!(await entry()).gave, 'B. given again');
  });

  // ---------- C. count-out fills Cash refunds given ----------
  await step('C', async () => {
    await go('#/till', 'staff');
    const sum = page.locator('main details.tillout-fold > summary');
    if ((await sum.count()) && !(await page.locator('main details.tillout-fold').evaluate(d => d.open))) await sum.first().click();
    await page.waitForTimeout(300);
    const rf = await page.locator('main input[name="refunds"]').inputValue();
    ok(rf === '20.03', 'C. Cash refunds given filled with the $20.03 saved before the count-in: ' + rf);
    ok(/Filled from the returns saved today: 1 cash refund \(\$20\.03 at/.test(flat(await page.locator('main .crfill').innerText())), 'C. "Filled from the returns saved today"');
  });

  // ---------- D. Solved it myself ----------
  await step('D', async () => {
    await page.evaluate(() => {
      SSApp.state().tier = 'staff';
      SSApp.ownerAsk('Where is the spare receipt paper?');
      SSApp.ownerAsk(SSApp.startFixText('7:00 PM').replace('__', '7:00 PM'), true);
    });
    await go('#/needowner', 'staff');
    const li = page.locator('main li', { hasText: 'spare receipt paper' });
    ok((await li.locator('button.solvedme').count()) === 1, 'D. "Solved it myself" on a waiting question');
    ok((await page.locator('main li', { hasText: 'TIME FIX' }).locator('button.solvedme').count()) === 0, 'D. never on a time fix');
    await li.locator('button.solvedme').click();
    await page.waitForTimeout(400);
    const a = await page.evaluate(() => SSApp.knowMine().find(x => /spare receipt paper/.test(x.q)));
    ok(a.done === 'reply' && a.reply === 'Solved it myself. Nothing to do.', 'D. closed with "Solved it myself. Nothing to do."');
    const li2 = page.locator('main li', { hasText: 'spare receipt paper' });
    ok(/Solved it myself\. Nothing to do\./.test(await li2.innerText()) && (await li2.locator('button.solvedundo').count()) === 1, 'D. the answer shows, with Undo');
    await li2.locator('button.solvedundo').click();
    await page.waitForTimeout(400);
    ok(!(await page.evaluate(() => SSApp.knowMine().find(x => /spare receipt paper/.test(x.q)).done)), 'D. Undo: waiting again');
  });

  // ---------- E. gift card sold: paid with, pass on, no old Saved box ----------
  await step('E', async () => {
    await go('#/gift', 'staff');
    const box = page.locator('main details.gcsell');
    if (!(await box.evaluate(d => d.open))) await box.locator('summary').click();
    await box.locator('label.f', { hasText: 'Amount' }).locator('input').fill('50');
    await box.locator('label.f', { hasText: 'Card number' }).locator('input').fill('GC-4471');
    ok((await box.locator('label.gcpaid select').inputValue()) === 'cash', 'E. "Paid with" starts on Cash');
    await box.locator('button', { hasText: 'Save the card' }).click();
    await page.waitForTimeout(400);
    const card = await page.evaluate(() => (SSApp.state().gift[SSApp.state().site].cards || []).find(c => c.no === 'GC-4471'));
    ok(card && card.paid === 'cash', 'E. the card keeps how it was paid (' + (card && card.paid) + ')');
    const nums = await page.evaluate(() => SSApp.rushNums());
    ok(/Gift cards sold: 1, \$50\.00 \(ending 4471\)\./.test(nums) && /Gift card cash: \$50\.00 \(already in the register's cash total if you rang it there\)\./.test(nums), 'E. Pass on today\'s numbers names it: ' + nums);
    const box2 = page.locator('main details.gcsell');
    if (!(await box2.evaluate(d => d.open))) await box2.locator('summary').click();
    ok((await box2.locator('.gcsold').count()) === 1, 'E. the green Saved box is there after the save');
    await box2.locator('label.f', { hasText: 'Amount' }).locator('input').fill('25');
    await box2.locator('label.f', { hasText: 'Card number' }).locator('input').fill('GC-4471');
    await box2.locator('button', { hasText: 'Save the card' }).click();
    await page.waitForTimeout(300);
    ok((await box2.locator('.gcsold').count()) === 0 && /Not saved: GC-4471 is already on the list/.test(await box2.locator('.gcdup').innerText()), 'E. a number already on the list: the old Saved box goes, "Not saved" alone');
    await shot('close-p7-gift');
  });

  // ---------- F. hold page: one Save ----------
  await step('F', async () => {
    await page.evaluate(() => {
      SSApp.state().wants = { list: [] };
      SSApp.save(true);
    });
    await go('#/jot/hold', 'staff');
    await page.locator('[aria-label="What do they want"]').fill('Lessons in Chemistry, pick up tomorrow');
    await page.locator('[aria-label="Customer name (optional)"]').fill('Mo Lee');
    await page.locator('[aria-label="Phone or email (optional)"]').fill('608-555-0142');
    await page.locator('main button:visible', { hasText: /^Save$/ }).first().click();
    await page.waitForTimeout(500);
    const hs = await page.evaluate(() => SSApp.state().wants.list.filter(x => x.hold));
    ok(hs.length === 1 && hs[0].holdUntil === '2027-01-02' && hs[0].name === 'Mo Lee', 'F. saved as a hold at once, until tomorrow: ' + JSON.stringify(hs.map(x => [x.text, x.holdUntil])));
    ok((await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).count()) === 0, 'F. no second "Save as a hold"');
  });

  // ---------- G. drawer line with a start time sent ----------
  await step('G', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.till.sites[S.site].sessions[0].clockedOut = true; // the start time sent in D is waiting for the owner
      SSApp.save(true);
    });
    await go('#/till', 'staff');
    const t = flat(await page.locator('main .tillopen').innerText());
    ok(/start time sent, waiting for an OK/.test(t) && !/no clock-in on record/.test(t), 'G. "start time sent, waiting for an OK" (' + t.slice(0, 160) + ')');
    await page.evaluate(() => {
      const k = SSApp.state().knowhow;
      k.asks = k.asks.filter(a => !/TIME FIX/.test(a.q));
      SSApp.save(true);
    });
    await go('#/till', 'staff');
    const t2 = flat(await page.locator('main .tillopen').innerText());
    ok(/counted in with no clock-in on record/.test(t2), 'G. with nothing sent, the old line stays (' + t2.slice(0, 160) + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  done();
})();
