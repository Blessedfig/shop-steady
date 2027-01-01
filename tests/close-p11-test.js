// Run: NODE_PATH=/opt/node-tools/node_modules node tests/close-p11-test.js [screenshot folder]
// Pass 11 (p25, a new hire's first Saturday, mostly alone). Demo app on a phone (390 wide), clock pinned to Fri Jan 1
// 2027, 10:30 AM (before the 2 PM closing part):
//   A. Clock out on the store tablet: a person who ticked closing steps today is the closer, so "Lights off, doors
//      locked" still open is asked before the clock-out (Done ticks it; it never blocks). Nobody who didn't start
//      closing is asked.
//   B. Gift card rules: starter rules under Sell a new gift card; the owner's card on Gift cards (#/giftlist/rules)
//      saves a change; Ask the app answers "expire / online" from them; the owed total still answers "owe"
//   C. Unsure return: "Ask the owner" shows no "Store credit: $…" line, and after Send says "Done. Tell the customer
//      the owner will call." (no "Next: tap Check my limit")
//   D. Cash training's Learn this says "needed for the drawer", not "optional"
//   E. Front desk basics: Special orders, Gift cards and Returns, each with a link; "Ask the app"
//   F. Pass on today's numbers: an order saved for the owner's order list is not "needs a call"
//   G. Do we have it?: the hidden read-out copy of the steps goes after it is read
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
  await page.clock.install({ time: new Date('2027-01-01T10:30:00') }); // pinned clock (CI is UTC)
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
  const ask = (tier, q) =>
    page.evaluate(
      async ([t, q]) => {
        SSApp.state().tier = t;
        const r = await SSJune.answer(q);
        return { t: r.t || '', acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : '') || '') };
      },
      [tier, q],
    );
  const kiosk = (on, who) =>
    page.evaluate(
      ([on, w]) => {
        const S = SSApp.state();
        if (on) {
          localStorage.setItem('shop-steady-kiosk', S.site);
          document.body.classList.add('kiosk');
          S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null;
        } else {
          localStorage.removeItem('shop-steady-kiosk');
          document.body.classList.remove('kiosk');
          S.kioskWho = null;
        }
        SSApp.save(true);
      },
      [on, who],
    );
  const pick = async (q, a) => {
    await page.locator('main .seg[aria-label="' + q + '"] button', { hasText: a }).first().click();
    await page.waitForTimeout(150);
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.giftRules && SSApp.jotCallsToday, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(async () => {
    const S = SSApp.state(),
      site = S.site;
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const st = S.shifts.team[site].filter(p => !p.left && !p.leaving && p.tier === 'staff');
    st[0].pinHash = await SSShifts.hashPin(site, '2580');
    if (SSApp.tillSeedDemo) SSApp.tillSeedDemo();
    S.till.trained[st[0].n] = new Date().toISOString();
    S.till.sites[site].sessions = [];
    S.shifts.punches[site] = [];
    S.shifts.sched[site] = [];
    SSApp.save(true);
    return { id: st[0].id, n: st[0].n };
  });
  const key = await page.evaluate(() => SSApp.state().site + ':2027-01-01');
  const clockIn = id =>
    page.evaluate(
      ([P, id]) => {
        const S = SSApp.state();
        S.shifts.punches[S.site] = [{ id, pid: P.id, who: P.n, in: new Date(Date.now() - 3 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet' }];
        SSApp.save(true);
      },
      [P, id],
    );
  const outOf = id => page.evaluate(id => (SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === id) || {}).out || null, id);

  // ---------- A. clock-out catches the lock-up step ----------
  await step('A', async () => {
    // nobody started closing: no question, it clocks out
    await page.evaluate(k => {
      SSApp.state().shifts.checks[k] = {};
      SSApp.save(true);
    }, key);
    await clockIn('p11a');
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/home', 'staff');
    await page.locator('main .homeout button', { hasText: 'Clock out' }).click();
    await page.waitForTimeout(600);
    ok((await page.locator('main .stepsask').count()) === 0 && !!(await outOf('p11a')), 'A. morning, no closing ticks: clocks out with no closing question');
    // she ticked her closing steps (6 of 7), all but the lock-up
    await page.evaluate(
      ([P, k]) => {
        const S = SSApp.state(),
          L = SSShifts.lists().close || [],
          d = (S.shifts.checks[k] = {});
        L.forEach((t, i) => {
          if (!/lights off/i.test(t)) d['close' + i] = { t, by: P.n, at: new Date().toISOString(), photo: null };
        });
        SSApp.save(true);
      },
      [P, key],
    );
    await clockIn('p11b');
    await kiosk(true, { id: P.id, n: P.n });
    await page.clock.fastForward(3000); // one clock tap per 2.5 s
    await go('#/home', 'staff');
    await page.locator('main .homeout button', { hasText: 'Clock out' }).click();
    await page.waitForTimeout(600);
    const box = page.locator('main .stepsask');
    const row = box.locator('.stepsrow', { hasText: /Lights off/ });
    ok((await box.count()) === 1 && (await row.count()) === 1 && !(await outOf('p11b')), 'A. before 2 PM, the closer is asked about "Lights off, doors locked" first (still on the clock)');
    await shot('close-p11-a-steps');
    await row.locator('button', { hasText: 'Done' }).click();
    await page.waitForTimeout(300);
    const ticked = await page.evaluate(k => Object.values(SSApp.state().shifts.checks[k] || {}).some(x => x && /lights off/i.test(x.t || '')), key);
    ok(ticked && /✓ Done/.test(await row.innerText()), 'A. Done ticks the lock-up step');
    await box.locator('button', { hasText: 'Clock out, ' }).click();
    await page.waitForTimeout(600);
    ok(!!(await outOf('p11b')), 'A. then it clocks out');
    await kiosk(false);
    await page.evaluate(k => {
      const S = SSApp.state();
      S.shifts.punches[S.site] = [];
      S.shifts.checks[k] = {};
      SSApp.save(true);
    }, key);
  });

  // ---------- B. gift card rules ----------
  await step('B', async () => {
    await kiosk(false);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.gift = S.gift || {};
      const g = (S.gift[S.site] = S.gift[S.site] || {});
      g.set = g.set || {};
      delete g.set.rules;
      SSApp.save(true);
    });
    await go('#/gift/new', 'staff');
    let t = flat(await page.locator('main .gcrules').innerText());
    ok(/Gift card rules: Never expires · In the store only, not online · Works for store events · No cash back for what is left · No refunds on a sold card/.test(t) && /Starter rules/.test(t), 'B. staff see the starter rules under Sell a new gift card (' + t + ')');
    ok(!/Shopify doesn't keep/.test(await page.locator('main').innerText()), 'B. no bare "Shopify doesn\'t keep…" line');
    let r = await ask('staff', 'does the gift card expire?');
    ok(/Never expires/.test(r.t) && !/online/.test(r.t) && !/Not sure/.test(r.t) && /Starter rules/.test(r.t), 'B. Ask: "does the gift card expire?" (' + flat(r.t) + ')');
    await shot('close-p11-b-staff');
    await go('#/giftlist/rules', 'owner');
    const card = page.locator('main .gcruleset');
    ok((await card.count()) === 1 && (await card.locator('select').count()) === 5 && /Check your state's rules/.test(await card.innerText()), 'B. the owner has "Your gift card rules" with 5 picks and a state rules note');
    await card.locator('label', { hasText: 'Online?' }).locator('select').selectOption('yes');
    await page.waitForTimeout(700);
    const saved = await page.evaluate(() => (SSApp.state().gift[SSApp.state().site].set.rules || {}));
    ok(saved.online === 'yes' && saved.ok === true, 'B. a change is saved and the rules count as checked');
    ok(/✓ Staff see your rules/.test(await page.locator('main .gcruleset').innerText()), 'B. the card says staff see them');
    await shot('close-p11-b-owner');
    await go('#/gift/new', 'staff');
    t = flat(await page.locator('main .gcrules').innerText());
    ok(/Works in the store and online/.test(t) && !/Starter/.test(t), 'B. staff see the owner\'s rule, no starter note (' + t + ')');
    r = await ask('staff', 'can they use the gift card online');
    ok(/Works in the store and online/.test(r.t) && !/Starter/.test(r.t) && r.acts.includes('#/gift/new'), 'B. Ask: online (' + flat(r.t) + ')');
    r = await ask('staff', 'can I return a gift card for cash');
    ok(/No refunds on a sold card/.test(r.t), 'B. Ask: returning a card (' + flat(r.t) + ')');
    r = await ask('owner', 'what do gift cards owe');
    ok(/Owed on gift cards/.test(r.t), 'B. "what do gift cards owe" is still the owed total');
  });

  // ---------- C. unsure return ----------
  await step('C', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.handbook = S.handbook || {};
      (S.handbook[S.site] = S.handbook[S.site] || {}).awayLog = [];
      Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
    await go('#/away/refund', 'staff');
    await pick('Did they buy it here?', 'Not sure');
    await pick('How is it?', 'Looks');
    await pick('When did they buy it?', 'Longer');
    await pick('Proof they bought it here?', 'No receipt');
    await pick('How did they pay?', 'Cash');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('18');
    await page.waitForTimeout(400);
    const tin = flat(await page.locator('main .taxin').innerText());
    ok(!/Store credit:/.test(tin) && /Nothing is given until the owner answers/.test(tin), 'C. "Ask the owner": no "Store credit: $…" line (' + tin + ')');
    await page.locator('main .chkbtn').click();
    await page.waitForTimeout(500);
    await page.locator('main button.sendown').click();
    await page.waitForTimeout(700);
    const pin = flat(await page.locator('main .retpin').innerText());
    ok(/Done\. Tell the customer the owner will call\./.test(pin) && !/Check my limit/.test(pin), 'C. after Send: "Done. Tell the customer the owner will call." (' + pin + ')');
    ok(!/Store credit:/.test(flat(await page.locator('main .taxin').innerText())), 'C. still no store credit line after Send');
    await shot('close-p11-c-return');
  });

  // ---------- D. cash training label ----------
  await step('D', async () => {
    await page.evaluate(() => SSApp.setHelpLevel('new'));
    await go('#/cashtrain', 'staff');
    const t = flat(await page.locator('main .learnthis .lt-head').first().innerText());
    ok(/needed for the drawer/.test(t) && !/optional/.test(t), 'D. Learn this on Cash training (' + t + ')');
  });

  // ---------- E. Front desk basics ----------
  await step('E', async () => {
    await go('#/course/frontdesk', 'staff');
    const t = flat(await page.locator('main').innerText());
    ok(/Special orders/.test(t) && /Gift cards/.test(t) && /Returns/.test(t), 'E. the course covers special orders, gift cards and returns');
    const hrefs = await page.locator('main a.trgo').evaluateAll(as => as.map(a => a.getAttribute('href')));
    ok(hrefs.includes('#/gift') && hrefs.includes('#/away/refund'), 'E. each links to its screen (' + hrefs.join(', ') + ')');
    ok(/Use Ask the app/.test(t) && !/Ask a question in the app/.test(t), 'E. the field is called "Ask the app"');
  });

  // ---------- F. calls to make ----------
  await step('F', async () => {
    const n = await page.evaluate(() => {
      const S = SSApp.state(),
        at = new Date().toISOString();
      S.wants = S.wants || { list: [] };
      S.wants.list = S.wants.list.filter(x => !/^p11/.test(x.id));
      S.wants.list.push({ id: 'p11o', site: S.site, at, by: 'Alex', text: 'Dune', name: 'Kim', contact: '608-555-0122', status: 'new', via: 'order request' });
      const a = SSApp.jotCallsToday();
      S.wants.list.push({ id: 'p11r', site: S.site, at, by: 'Alex', text: 'Emma', name: 'Pat', contact: '608-555-0133', status: 'new', via: 'app' });
      const b2 = SSApp.jotCallsToday();
      S.wants.list = S.wants.list.filter(x => !/^p11/.test(x.id));
      return [a, b2];
    });
    ok(n[0] === 0 && n[1] === 1, 'F. an order for the owner\'s list needs no call; a plain request still does (' + n + ')');
  });

  // ---------- G. Do we have it? ----------
  await step('G', async () => {
    await go('#/cwant', 'staff');
    const q = page.locator('main input[aria-label^="Do we have it?"]');
    await q.fill('dune');
    await q.press('Enter');
    await page.waitForTimeout(600);
    const said = page.locator('main section[aria-label="Do we have it?"] p.sr');
    const a = await said.textContent();
    await page.clock.fastForward(6000);
    await page.waitForTimeout(200);
    const b2 = await said.textContent();
    ok(!!a && !b2, 'G. the read-out copy is there, then goes (' + !!a + ', "' + b2 + '")');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
