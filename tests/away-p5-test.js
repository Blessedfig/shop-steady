// Run: node tests/away-p5-test.js [screenshot folder]
// fixp5 (bot p13: the owner is away a week, a manager covers). Demo app on a phone (390 wide), store time
// America/Chicago, clock pinned to Sat Jan 2 2027, 11:04 AM there:
//   A. The owner's Going away page keeps a short note; the manager's Today shows "Their note: …"
//   B. Over a limit while the owner is away: "The owner is away until …: tell the customer when they can expect an
//      answer" with the note, and Send no longer says "(needed today)"
//   C. I need the owner: "Add everything since Dec 30" adds money too (made it right, refunds sent, store credit,
//      expenses someone other than the owner logged) and the sick call; "Add today's changes" stays
//   D. An expense a manager logs over the owner's supplies limit waits on the owner's Needs you and the top of Expenses
//   E. Everything at a glance guesses a repeat bill from Expenses: "Usually due: Rent or mortgage around Jan 1"
//   F. Someone with no login: "Sam has no login: copy this and text it." with Copy before the Tell button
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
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
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const set = (fn, arg) => page.evaluate(fn, arg);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await set(() => {
    const S = SSApp.state();
    S.handbook = S.handbook || {};
    const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = [];
    hb.away = {};
    SSApp.save(true);
  });
  const NOTE = 'Rent is paid. Call me only if the store cannot open.';

  // ---------- A. the owner's note ----------
  await step('A', async () => {
    await go('#/away/going', 'owner');
    const f = page.locator('main form').filter({ has: page.locator('textarea[name=note]') });
    ok((await f.count()) === 1, 'A. Going away has a note box');
    await f.locator('input[name=on]').check();
    await f.locator('input[name=from]').fill('2026-12-30');
    await f.locator('input[name=until]').fill('2027-01-08');
    await f.locator('textarea[name=note]').fill(NOTE);
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(600);
    const a = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].away; });
    ok(a.note === NOTE && a.from === '2026-12-30' && a.until === '2027-01-08', 'A. the note and dates are saved');
    await go('#/home', 'manager');
    const pin = flat(await page.locator('main .awaypin').first().innerText().catch(() => ''));
    ok(/is away until Jan 8/.test(pin) && pin.includes('Their note: ' + NOTE), 'A. manager Today: away until, and their note (' + pin.slice(0, 160) + ')');
    await shot('away-p5-a-today');
  });

  // ---------- B. over a limit while away ----------
  await step('B', async () => {
    await go('#/away/comp', 'manager');
    await page.locator('main .away-ans input[aria-label="Amount in dollars"]').fill('50');
    await page.locator('main .away-ans button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(600);
    const say = flat(await page.locator('main .away-ans .awaysay').innerText().catch(() => ''));
    ok(/is away until Jan 8, 2027: tell the customer when they can expect an answer\./.test(say) && say.includes('Their note: ' + NOTE), 'B. away line with the note (' + say + ')');
    const send = page.locator('main .away-ans button.sendown');
    ok(flat(await send.innerText()) === 'Send to the owner', 'B. Send says no "(needed today)"');
    await shot('away-p5-b-over');
    await send.click();
    await page.waitForTimeout(600);
    ok(!/needed today/.test(flat(await page.locator('main .away-ans .sentowner').innerText().catch(() => 'x needed today'))), 'B. the sent line says no "needed today"');
    // one inside the limit, with a note
    await go('#/away/comp', 'manager');
    await page.locator('main .away-ans input[aria-label="Amount in dollars"]').fill('10');
    await page.locator('main .away-ans input[placeholder^="What it was for"]').fill('Free bookmark set for the wait');
    await page.locator('main .away-ans button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(600);
    const e = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog.find(x => x.amt === 10); });
    ok(e && e.note === 'Free bookmark set for the wait' && e.ok, 'B. a make-it-right inside the limit keeps its note');
  });

  // ---------- F. Tell someone with no login (and a sick call for C) ----------
  await step('F', async () => {
    await set(() => {
      const s = SSApp.state();
      s.shifts.sched[s.site] = [{ id: 'p5k', date: '2027-01-02', start: '12:00', end: '17:00', who: 'Alex (sample)' }];
      s.shifts.tell = {};
      if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; });
      sessionStorage.removeItem('ss-tellq');
      SSApp.save(true);
    });
    await go('#/schedule/cover', 'manager');
    await page.locator('#sched-cover .sickpick button', { hasText: 'Alex' }).first().click();
    await page.waitForTimeout(800);
    await page.locator('#sched-cover button', { hasText: /Sam.*cover/ }).first().click();
    await page.waitForTimeout(800);
    const nl = page.locator('main .tellcard .tellnolog').filter({ hasText: 'Sam has no login' });
    ok((await nl.count()) === 1 && /Sam has no login: copy this and text it\./.test(flat(await nl.innerText())), 'F. "Sam has no login: copy this and text it."');
    ok((await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).count()) === 1, 'F. Tell Sam stays (the note shows on the store tablet)');
    await shot('away-p5-f-tell');
    await nl.locator('button.tellcopy').click();
    await page.waitForTimeout(700);
    const sent = await page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []).map(n => n.to); });
    const tt = flat(await page.locator('#toasttray').innerText().catch(() => ''));
    ok(sent.some(n => /^Sam/.test(n)) && /Copied\. Paste it in a text to Sam\./.test(tt), 'F. Copy keeps the note and says to paste it in a text (' + tt.slice(0, 80) + ')');
  });

  // ---------- D. an expense a manager logs ----------
  await step('D', async () => {
    await go('#/expenses', 'manager');
    const f = page.locator('main form').filter({ has: page.locator('input[name=amt]') }).first();
    await f.locator('select[name=cat]').selectOption('Inventory purchases');
    await f.locator('input[name=amt]').fill('1248.60');
    await f.locator('input[name=payee]').fill('Book Supplier Co');
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(1200);
    const x = await page.evaluate(() => (SSApp.state().exp || []).find(e => e.payee === 'Book Supplier Co'));
    ok(x && x.by && x.at && !x.seen, 'D. the expense keeps who logged it (' + (x && x.by) + ')');
    await go('#/home', 'owner');
    const needs = await page.evaluate(() => SSAreas.needsList().map(n => n.t).join(' | '));
    ok(/An expense over \$40\.00 logged by others: .+ \$1,248\.60 Book Supplier Co\. Look over ›/.test(needs), 'D. owner Needs you: the expense to look over');
    await go('#/expenses', 'owner');
    const card = page.locator('main .explook');
    ok((await card.count()) === 1 && /\$1,248\.60 · Book Supplier Co/.test(flat(await card.innerText())), 'D. top of Expenses: logged by others');
    await card.locator('button', { hasText: 'Looked over' }).first().click();
    await page.waitForTimeout(600);
    ok((await page.locator('main .explook').count()) === 0, 'D. Looked over clears it');
    await set(() => { const x = (SSApp.state().exp || []).find(e => e.payee === 'Book Supplier Co'); delete x.seen; SSApp.save(true); });
  });

  // ---------- C. Add everything since the owner left ----------
  await step('C', async () => {
    await set(() => {
      const S = SSApp.state();
      S.gift = S.gift || {};
      const g = (S.gift[S.site] = S.gift[S.site] || {});
      S.shifts.away[S.site] = (S.shifts.away[S.site] || []).concat([{ id: 'p5s', who: 'Jordan (sample)', why: 'sick', date: '2026-12-31', at: '2026-12-31T15:00:00.000Z', by: 'Sam (sample)' }]);
      g.cards = (g.cards || []).concat([{ id: 'p5c', kind: 'credit', amt: 64.19, no: 'SC-5501', day: '2027-01-01', from: 'Return', hist: [] }]);
      SSApp.save(true);
    });
    await go('#/needowner', 'manager');
    ok((await page.locator('main button.addchg', { hasText: "Add today's changes" }).count()) === 1, 'C. "Add today\'s changes" stays');
    const btn = page.locator('main button.addsince');
    ok(flat(await btn.innerText().catch(() => '')) === 'Add everything since Dec 30', 'C. "Add everything since Dec 30"');
    await btn.click();
    await page.waitForTimeout(1200);
    const q = await page.locator('main textarea').first().inputValue();
    ok(/^Since Dec 30: /.test(q), 'C. the note starts "Since Dec 30:"');
    ok(q.includes('Made it right: $10.00 · Free bookmark set for the wait'), 'C. make-it-right with its note');
    ok(q.includes('Made it right: $50.00 (over the limit, sent to you)'), 'C. the one sent to the owner');
    ok(q.includes('Store credit given: $64.19 (SC-5501), return'), 'C. store credit given');
    ok(/Expense: \$1,248\.60 Book Supplier Co/.test(q), 'C. the expense');
    ok(/Alex out sick/.test(q), 'C. the sick call');
    ok(/Jordan out sick Thu Dec 31/.test(q), 'C. a sick call someone else logged since the owner left (' + q.slice(0, 300) + ')');
    await shot('away-p5-c-since');
  });

  // ---------- E. a repeat bill guessed from Expenses ----------
  await step('E', async () => {
    await set(() => {
      const S = SSApp.state();
      S.exp = (S.exp || []).filter(x => !(x.site === S.site && x.cat === 'Rent or mortgage'));
      ['2026-10-01', '2026-11-02', '2026-12-01'].forEach((d, i) => S.exp.push({ id: 'p5r' + i, site: S.site, date: d, cat: 'Rent or mortgage', amt: 1800, payee: '', note: 'Monthly rent' }));
      SSApp.save(true);
    });
    await go('#/glance', 'manager');
    const txt = flat(await page.locator('main').innerText());
    ok(/Usually due: Rent or mortgage around Jan 1 \(last \$1,800\.00\)/.test(txt) && /A guess from Expenses/.test(txt), 'E. glance: "Usually due: Rent or mortgage around Jan 1 (last $1,800.00)", said as a guess');
    const u = await page.evaluate(() => SSApp.usualBills().map(x => x.name + '|' + x.due));
    ok(u.includes('Rent or mortgage|2027-01-01'), 'E. usualBills: rent around Jan 1');
    await set(() => { const S = SSApp.state(); S.exp.push({ id: 'p5r9', site: S.site, date: '2027-01-01', cat: 'Rent or mortgage', amt: 1800, payee: '' }); SSApp.save(true); });
    const u2 = await page.evaluate(() => SSApp.usualBills().map(x => x.name));
    ok(!u2.includes('Rent or mortgage'), 'E. paid this month: no guess');
    await shot('away-p5-e-glance');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
