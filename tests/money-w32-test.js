// Run: node tests/money-w32-test.js [screenshot folder]
// fixw32 money (anchor 20): Money screens that show what happened. Demo store, Monday Dec 28, 2026, Wisconsin, no
// register sync, device in Central time.
//   1. (a07, a05, a06) Expenses with no store: a list (date, payee, amount) with "This store" / "Not the store's", a
//      Save and Undo; the message says what changed ("Last week's left over: $X → $Y"). Not the store's counts nowhere.
//   2. (a05) A worked day marked "Closed that day": "… is marked closed, but Sam worked"; "Closed: no sales" saves a $0
//      day and clears it. The drawer count is still asked for (security rule).
//   3. (a01, a04) Today: "Type today's sales ›". Money's "Type them in" for this month opens Today's sales.
//   4. (a01, a03) Weekly summary opens on this week when no week before has anything; "‹ Last week" is there.
//   5. (a01) Free to spend names the next bill after 7 days; a stock bill on terms says "Counts as stock bought…".
//   6. (a03, a04) January rent paid today: "Cash after what you paid this month: $X" under the big number.
//   7. (a04) Sales before the opening day ask "Save anyway / Change opening day".
//   8. (a06) Refunds much bigger than usual ask "Is that right?" before saving.
//   9. (a06) Schedule: "Close Wed Dec 30" (not "Mark the store closed this day"); Undo names the day.
//  10. (a05) Recent changes: the database time near midnight UTC shows as the evening before, in local time.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const flat = x => String(x || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
    timezoneId: 'America/Chicago',
  });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date(2026, 11, 28, 10) });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.books && window.SSShifts,
    null,
    { timeout: 60000 },
  );
  await page.evaluate(() => SSShifts.ensure());

  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const text = async s => flat(await page.locator(s || 'main').first().innerText({ timeout: 3000 }).catch(() => ''));
  const toast = async () => flat(await page.locator('#toasttray .toast').last().innerText({ timeout: 3000 }).catch(() => ''));
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t));

  // One named store (Pine Street Books), no register sync, opened Dec 1, sales typed for the given days; Sam hourly.
  const reset = (days, extra) =>
    page.evaluate(
      async ([ds, x]) => {
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', 'wisconsin');
        await SSApp.facts.set('business.year_started', 2026);
        SSApp.setStoreTax(5.5);
        const S = SSApp.state();
        S.site = 'main';
        S.setup.main = Object.assign({}, S.setup.main, { name: 'Pine Street Books', pos: 'none', quick: { done: true } });
        S.setup.stays = { name: '' };
        S.exp = [];
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign(S.cashflow.main || {}, { days: {}, accounts: [], demoSeeded: true });
        S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2026-12-01' });
        S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
        S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' } };
        const own = (S.shifts.team.main || []).filter(p => p.tier === 'owner');
        S.shifts.team.main = own.concat([{ id: 'w32s', n: 'Sam', tier: 'staff' }]);
        S.pay = Object.assign({}, S.pay, { people: { w32s: { rate: 15 } } });
        S.shifts.punches.main = [];
        S.shifts.sched.main = [];
        S.shifts.away = S.shifts.away || {};
        S.shifts.away.main = [];
        S.shifts.closed = {};
        const d = S.cashflow.main.days;
        ds.forEach(k => (d[k] = { total: 1055, tax: 55, cash: 400, card: 655 }));
        if (x) new Function('S', x)(S);
        SSApp.save(true);
      },
      [days, extra || ''],
    );
  const dec = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => '2026-12-' + String(a + i).padStart(2, '0'));

  // ---------- 1. expenses with no store: a list, a choice each, Save, Undo ----------
  await step('1', async () => {
    await reset(
      dec(1, 26),
      "S.exp = [{id:'w32e0', site:'main', date:'2026-12-22', cat:'Supplies', amt:40, payee:'Office Depot'}," +
        "{id:'w32e1', site:'stays', date:'2026-12-21', cat:'Cleaning and janitorial', amt:90, payee:'Sparkle Co', note:'Unit A turnover clean'}," +
        "{id:'w32e2', site:'stays', date:'2026-12-23', cat:'Supplies', amt:51, note:'Towels'}," +
        "{id:'w32e3', site:'stays', date:'2026-12-24', cat:'Supplies', amt:45, payee:'Coffee House'}];",
    );
    await go('#/money', 'owner', 5000);
    const line = await text('main .monthspend .stray-exp');
    ok(/^3 expenses \(\$186\.00\) have no store \(not in Spent until moved\): See them and choose ›$/.test(line), '1. line: "' + line + '"');
    await page.locator('main .monthspend .stray-exp button', { hasText: 'See them and choose' }).click();
    const rows = await page.locator('main .monthspend .straylist li').allInnerTexts();
    ok(
      rows.length === 3 && /^Dec 21 · Sparkle Co \(Unit A turnover clean\) · \$90\.00 ?(· (who typed it was not kept|by [^·]+|sample) ?)?This store Not the store's \(personal or another business\)( Remove)?$/.test(flat(rows[0])),
      '1. a row each: "' + flat(rows[0]) + '"',
    );
    ok(/^Dec 23 · Towels · \$51\.00/.test(flat(rows[1])), '1. no payee: the note shows ("' + flat(rows[1]).slice(0, 30) + '")');
    await shot('w32-stray', 'main .monthspend');
    const before = await page.evaluate(() => SSApp.weekLeftAt('2026-12-20'));
    // Save with nothing picked moves nothing
    await page.locator('main .monthspend .straylist button', { hasText: 'Save' }).click();
    ok(/^Pick This store or Not the store's/.test(await toast()), '1. Save with nothing picked asks');
    await page.locator('main .monthspend .straylist input[name="stray-w32e3"][value=here]').check();
    await page.locator('main .monthspend .straylist input[name="stray-w32e1"][value=not]').check();
    await page.locator('main .monthspend .straylist input[name="stray-w32e2"][value=not]').check();
    await page.locator('main .monthspend .straylist button', { hasText: 'Save' }).click();
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => SSApp.weekLeftAt('2026-12-20'));
    const w = v => (v < 0 ? '−' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
    const t1 = await toast();
    ok(
      t1 === "Saved: 1 moved to Pine Street Books, 2 marked not the store's. Last week's left over: " + w(before) + ' → ' + w(after) + '. Undo',
      '1. says what changed: "' + t1 + '"',
    );
    ok(Math.round(before - after) === 45, '1. last week lost the $45 moved in (' + before + ' → ' + after + ')');
    const st = await page.evaluate(() => SSApp.state().exp.map(x => x.id + ':' + x.site + ':' + !!x.notStore).join(' '));
    ok(st === 'w32e0:main:false w32e1::true w32e2::true w32e3:main:false', '1. kept, marked: ' + st);
    const sums = await page.evaluate(async () => {
      const a = await SSApp.books.compute(2026, 'all'),
        m = await SSApp.books.compute(2026, 'main');
      return [a.deductions + a.cogs, m.deductions + m.cogs];
    });
    ok(Math.abs(sums[0] - sums[1]) < 0.01 && Math.abs(sums[1] - 85) < 0.01, '1. not the store\'s: in no total (all ' + sums[0] + ', store ' + sums[1] + ')');
    ok(!/no store/.test(await text('main .monthspend')), '1. the line is gone once all are sorted');
    await page.locator('#toasttray .toast button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(800);
    const st2 = await page.evaluate(() => SSApp.state().exp.map(x => x.id + ':' + x.site + ':' + !!x.notStore).join(' '));
    ok(st2 === 'w32e0:main:false w32e1:stays:false w32e2:stays:false w32e3:stays:false', '1. Undo puts them back: ' + st2);
  });

  // ---------- 2. a worked day marked closed ----------
  await step('2', async () => {
    await reset(dec(1, 26));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches.main.push({ id: 'w32p1', pid: 'w32s', who: 'Sam', in: new Date(2026, 11, 27, 12, 2).toISOString(), out: new Date(2026, 11, 27, 16, 0).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
      SSApp.daySales.markShut('2026-12-27', true);
    });
    await go('#/money', 'owner', 3000);
    const ml = await text('main .workedshut');
    ok(ml === 'Sun Dec 27 is marked closed, but Sam worked. It was open: type sales › / Closed: no sales', '2. Money: "' + ml + '"');
    await go('#/home', 'owner', 1500);
    ok((await needs()).includes('Sun Dec 27 is marked closed, but Sam worked · Sales or no sales?'), '2. Needs you says it');
    await go('#/sales/2026-12-27', 'owner', 1500);
    ok(/^Marked closed on Dec 27, 2026, but Sam worked\. Type the sales, or Closed: no sales$/.test(await text('main .dayshut')), '2. Today\'s sales says it too');
    await go('#/money', 'owner', 3000);
    await shot('w32-shut', 'main .workedshut');
    await page.locator('main .workedshut button', { hasText: 'Closed: no sales' }).click();
    await page.waitForTimeout(1500);
    const day = await page.evaluate(() => SSApp.state().cashflow.main.days['2026-12-27']);
    ok(!!day && day.total === 0 && day.closedNoSales, '2. a $0 day is saved: ' + JSON.stringify(day));
    ok(/^Saved: no sales on Sun Dec 27\. Undo$/.test(await toast()), '2. toast with Undo');
    ok((await page.locator('main .workednosales').count()) === 0, '2. the Money line is gone');
    await go('#/home', 'owner', 1500);
    const n2 = await needs();
    ok(!n2.some(t => /Dec 27/.test(t) && /no sales typed|marked closed/.test(t)), '2. Needs you is clear (' + n2.filter(t => /Dec 27/.test(t)).join(' | ') + ')');
    const drawer = await page.evaluate(() => (SSApp.tillMissedCounts ? SSApp.tillMissedCounts().map(x => x.d) : ['?']));
    ok(drawer.includes('2026-12-27'), '2. the drawer count is still asked for (security rule): ' + drawer.join(','));
  });

  // ---------- 3. a place to type today's sales ----------
  await step('3', async () => {
    await reset([]);
    await go('#/home', 'owner', 2500);
    const a = page.locator('main .typesales a');
    ok((await a.count()) === 1 && (await a.isVisible()) && (await a.getAttribute('href')) === '#/sales' && (await a.innerText()) === "Type today's sales ›", '3. Today: "Type today\'s sales ›"');
    await go('#/home', 'manager', 2500);
    ok(await page.locator('main .typesales a').isVisible(), '3. managers see it too');
    await go('#/home', 'staff', 1500);
    ok((await page.locator('main .typesales').count()) === 0, '3. staff do not');
    await go('#/money', 'owner', 5000);
    const ti = page.locator('main a.typein');
    ok((await ti.count()) === 1 && (await ti.getAttribute('href')) === '#/sales', '3. this month: "Type them in" opens Today\'s sales');
    await page.evaluate(() => SSApp.daySales.showLast());
    await go('#/money', 'owner', 5000);
    ok((await page.locator('main a.typein').getAttribute('href').catch(() => '')) === '#/books', '3. last month: still Tax year');
    await go('#/money/setaside', 'owner', 1000); // back on This month
  });

  // ---------- 4, 5. Weekly summary: newest week with data; Free to spend names the later bill ----------
  await step('4', async () => {
    await reset(
      ['2026-12-28'],
      "S.cashflow.main.accounts = [{id:'w32b', name:'Yarn Co', kind:'vendor', every:'once', balance:865.4, min:865.4, due:'2027-01-27', history:[]}];",
    );
    await go('#/week', 'owner', 5000);
    ok((await page.locator('main input[type=date]').inputValue()) === '2026-12-27', '4. nothing in the weeks before: opens on this week');
    ok((await page.locator('main a.weeklast').innerText().catch(() => '')) === '‹ Last week', '4. "‹ Last week" is there');
    const fr = await text('main .weekfree p');
    // fixw37 (a01): the later bill is its own line under the figure, at the same size
    const al = await text('main .weekfree .weekalso');
    ok(/^Free to spend: \$[\d,]+/.test(fr) && al === 'You also owe $865 (Yarn Co, due Jan 27).', '5. "' + fr + '" / "' + al + '"');
    await shot('w32-free', 'main .weekfree');
  });
  await step('5', async () => {
    await go('#/expenses', 'owner', 2000);
    await page.selectOption('main form select[name=cat]', 'Inventory purchases');
    await page.fill('main form input[name=amt]', '312.50');
    await page.fill('main form input[name=payee]', 'Yarn Co');
    await page.check('main form input[name=when][value=due]');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(1200);
    const bs = await text('main .billsaved');
    ok(/^Yarn Co \$312\.50: a bill due .+\. Counts as stock bought when you pay it\. Bills and accounts ›$/.test(bs), '5. stock on terms: "' + bs + '"');
  });

  // ---------- 6. January rent paid today: cash after what you paid ----------
  await step('6', async () => {
    await reset(dec(1, 27), "S.exp = [{id:'w32r', site:'main', date:'2026-12-28', cat:'Rent or mortgage', amt:2200, covers:'2027-01', payee:'Landlord'}];");
    await go('#/money', 'owner', 2000);
    // fixw35: under the top figure's "How we got this ›"
    await page.waitForFunction(() => !!document.querySelector('main .head .headhow'), null, { timeout: 20000 }).catch(() => {});
    const l2 = ((await page.locator('main .head .headhow').textContent()).match(/Cash after what you paid this month: −?\$[\d,]+/) || [''])[0];
    const m = await page.evaluate(() => SSApp.daySales.thisMonth(false));
    const want = m.left - 2200;
    ok(
      l2 === 'Cash after what you paid this month: ' + (want < 0 ? '−' : '') + '$' + Math.abs(Math.round(want)).toLocaleString('en-US'),
      '6. "' + l2 + '" (left ' + m.left + ')',
    );
    ok(await page.locator('main .head .bignum').isVisible(), '6. the big number stays the month-it-covers figure');
    await shot('w32-cash', 'main .head');
    await reset(dec(1, 27));
    await go('#/money', 'owner', 4000);
    ok((await page.locator('main .head .line2').count()) === 0, '6. no line when paid and spent agree');
  });

  // ---------- 7. a day before the opening day ----------
  await step('7', async () => {
    await reset([], "S.tax.opened = '2026-12-28';");
    await go('#/sales/2026-12-26', 'owner', 1500);
    await page.fill('main form input[name=total]', '420');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(500);
    const ask = await text('main .salesask');
    ok(ask === 'Dec 26 is before your opening day (Dec 28). Save anyway Change opening day to Dec 26', '7. asks: "' + ask + '"');
    ok(!(await page.evaluate(() => SSApp.state().cashflow.main.days['2026-12-26'])), '7. not saved yet');
    await shot('w32-opening', 'main .salesask');
    await page.click('main .salesask button:has-text("Change opening day")');
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => [SSApp.state().tax.opened, (SSApp.state().cashflow.main.days['2026-12-26'] || {}).total]);
    ok(r[0] === '2026-12-26' && r[1] === 420, '7. opening day moved and the day saved: ' + r.join(', '));
    await go('#/sales/2026-12-25', 'manager', 1500);
    await page.fill('main form input[name=total]', '100');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(500);
    ok((await text('main .salesask')) === 'Dec 25 is before your opening day (Dec 26). Save anyway', '7. a manager gets Save anyway only');
    await page.click('main .salesask button:has-text("Save anyway")');
    await page.waitForTimeout(800);
    ok((await page.evaluate(() => (SSApp.state().cashflow.main.days['2026-12-25'] || {}).total)) === 100, '7. Save anyway saves');
  });

  // ---------- 8. refunds much bigger than usual ----------
  await step('8', async () => {
    await reset(dec(1, 26));
    await go('#/sales/2026-12-27', 'owner', 1500);
    await page.fill('main form input[name=total]', '1000');
    await page.fill('main form input[name=refunds]', '750');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(500);
    const ask = await text('main .salesask');
    ok(ask === 'Refunds are three-quarters of the day ($750.00 of $1,000.00). Is that right? Yes, save Let me check', '8. asks: "' + ask + '"');
    await shot('w32-refund', 'main .salesask');
    await page.click('main .salesask button:has-text("Yes, save")');
    await page.waitForTimeout(800);
    ok((await page.evaluate(() => (SSApp.state().cashflow.main.days['2026-12-27'] || {}).refunds)) === 750, '8. Yes, save saves (no block)');
    await reset(dec(1, 26), "Object.values(S.cashflow.main.days).forEach(d => (d.refunds = 10));");
    await go('#/sales/2026-12-27', 'owner', 1500);
    await page.fill('main form input[name=total]', '1000');
    await page.fill('main form input[name=refunds]', '100');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(500);
    ok(/^Refunds are 10 times your usual \(about \$10\.00 a day\)\. Is that right\?/.test(await text('main .salesask')), '8. 3x the usual asks: "' + (await text('main .salesask')) + '"');
    await go('#/sales/2026-12-27', 'owner', 1500);
    await page.fill('main form input[name=total]', '1000');
    await page.fill('main form input[name=refunds]', '20');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(800);
    ok((await page.evaluate(() => (SSApp.state().cashflow.main.days['2026-12-27'] || {}).refunds)) === 20, '8. a usual refund saves at once');
  });

  // ---------- 9. Schedule: the close button names its day ----------
  await step('9', async () => {
    await reset(dec(1, 26));
    await go('#/schedule', 'owner', 2000);
    const labels = await page.locator('main button.closetoggle').allInnerTexts();
    ok(labels.length > 0 && labels.every(t => /^Close (Sun|Mon|Tue|Wed|Thu|Fri|Sat) [A-Z][a-z]{2} \d+$/.test(t)), '9. "' + labels.slice(0, 3).join(' | ') + '"');
    const btn = page.locator('main button.closetoggle', { hasText: 'Close Wed Dec 30' });
    await btn.click();
    await page.waitForTimeout(800);
    ok(/^Wed Dec 30 is marked closed\. The schedule skips it\. Undo: open Wed Dec 30$/.test(await toast()), '9. Undo names it: "' + (await toast()) + '"');
    ok((await page.locator('main button.closetoggle', { hasText: 'Open Wed Dec 30 after all' }).count()) === 1, '9. "Open Wed Dec 30 after all"');
    await page.locator('#toasttray button', { hasText: 'Undo: open Wed Dec 30' }).click();
    await page.waitForTimeout(800);
    ok(!(await page.evaluate(() => (SSApp.state().shifts.closed.main || {})['2026-12-30'])), '9. Undo opens it again');
  });

  // ---------- 10. Recent changes: the database time, in local time ----------
  await step('10', async () => {
    await go('#/setup', 'owner', 1500);
    await page.waitForFunction(() => !!SSApp.storeTime, null, { timeout: 15000 }).catch(() => {});
    const t = await page.evaluate(() => [
      SSApp.storeTime('2026-12-29T00:58:00+00:00'),
      SSApp.storeTime('2026-12-29 00:58:00'),
      SSApp.storeTime('2026-12-29T00:58:00.123456+00:00'),
    ]);
    ok(t.every(x => x === 'Dec 28, 6:58 PM'), '10. 00:58 UTC shows as Dec 28, 6:58 PM in Central: ' + t.join(' | '));
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
})();
