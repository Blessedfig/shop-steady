// Run: node tests/away-p6-test.js [screenshot folder]
// fixp6 (bot p13 rescore: the owner is away a week, a manager covers). Demo app on a phone (390 wide), store time
// America/Chicago, clock pinned to Sat Jan 2 2027, 11:04 AM there:
//   A. An expense a manager logs while the owner is away is on the owner's "While you were away · N to look over"
//      ("Paid by … · look over", Looked over)
//   B. "Usually due: Rent or mortgage around Jan 1" goes once January's rent is logged under another payee; another
//      repeat payee in the same category keeps its own guess; tapping a guess opens Add expense filled in
//   C. A $64 refund sent to the owner, then asked again as store credit: "Add today's changes" says it once
//   D. My questions folds the replaced refund ask under the store credit ask
//   E. Tell someone with no login: "(not told yet)" stays after Tell until Copy, Text or "I told them"; Text link
//      from the HR phone
//   F. Ask the app "owner is away, who decides refunds over my limit?" gives the dates, who's in charge and the note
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

  const NOTE = 'Rent is paid. Call me only if the store cannot open.';
  await set(NOTE => {
    const S = SSApp.state();
    S.handbook = S.handbook || {};
    const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = [];
    hb.away = { on: true, from: '2026-12-30', until: '2027-01-08', who: 'Pat', charge: 'Dana', note: NOTE, at: '2026-12-29T18:00:00.000Z' };
    SSApp.save(true);
  }, NOTE);

  // ---------- A. an expense a manager logs while the owner is away ----------
  await step('A', async () => {
    await go('#/expenses', 'manager');
    const f = page.locator('main form').filter({ has: page.locator('input[name=amt]') }).first();
    await f.locator('select[name=cat]').selectOption('Supplies');
    await f.locator('input[name=amt]').fill('18.50');
    await f.locator('input[name=payee]').fill('Corner Hardware');
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(1200);
    const x = await page.evaluate(() => (SSApp.state().exp || []).find(e => e.payee === 'Corner Hardware'));
    ok(x && x.by && !x.seen, 'A. the expense keeps who logged it');
    await go('#/away', 'owner');
    const card = page.locator('main .card').filter({ hasText: 'While you were away' }).last();
    const t = flat(await card.innerText());
    ok(/While you were away · 1 to look over/.test(t), 'A. heading counts it (' + t.slice(0, 80) + ')');
    ok(/Expense: \$18\.50 · Corner Hardware/.test(t) && /Paid by \w+ · look over/.test(t), 'A. "Expense: $18.50 · Corner Hardware" and "Paid by … · look over"');
    await shot('away-p6-a-review');
    await card.locator('.awayexp button', { hasText: 'Looked over' }).click();
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => !!(SSApp.state().exp || []).find(e => e.payee === 'Corner Hardware').seen);
    const t2 = flat(await page.locator('main .card').filter({ hasText: 'While you were away' }).last().innerText());
    ok(seen && !/Corner Hardware/.test(t2), 'A. Looked over marks it seen (the same mark Expenses uses)');
  });

  // ---------- B. usual bills ----------
  await step('B', async () => {
    await set(() => {
      const S = SSApp.state();
      S.exp = (S.exp || []).filter(x => !(x.site === S.site && /^(Rent or mortgage|Utilities)$/.test(x.cat)));
      ['2026-10-01', '2026-11-02', '2026-12-01'].forEach((d, i) => S.exp.push({ id: 'p6r' + i, site: S.site, date: d, cat: 'Rent or mortgage', amt: 1800, payee: '' }));
      ['2026-10-03', '2026-11-03', '2026-12-03'].forEach((d, i) => S.exp.push({ id: 'p6e' + i, site: S.site, date: d, cat: 'Utilities', amt: 140, payee: 'City Electric' }));
      ['2026-10-04', '2026-11-04', '2026-12-04'].forEach((d, i) => S.exp.push({ id: 'p6w' + i, site: S.site, date: d, cat: 'Utilities', amt: 45, payee: 'Water Dept' }));
      SSApp.save(true);
    });
    const u = await page.evaluate(() => SSApp.usualBills().map(x => x.name));
    ok(u.includes('Rent or mortgage') && u.includes('City Electric') && u.includes('Water Dept'), 'B. three guesses before anything is paid (' + u.join(', ') + ')');
    await go('#/glance', 'manager');
    const row = page.locator('main .glrow a', { hasText: 'Usually due: Rent or mortgage' });
    ok(/Paid it\? Tap to log it\./.test(flat(await row.innerText())), 'B. the guess says a tap logs it');
    await row.click();
    await page.waitForTimeout(900);
    const f = page.locator('main form').filter({ has: page.locator('input[name=amt]') }).first();
    const vals = await f.evaluate(fm => ({ amt: fm.amt.value, cat: fm.cat.value, cov: (fm.covers || {}).value, h: location.hash }));
    ok(vals.h === '#/expenses' && +vals.amt === 1800 && vals.cat === 'Rent or mortgage' && vals.cov === '2027-01', 'B. tap opens Add expense filled in (' + JSON.stringify(vals) + ')');
    ok(/Filled in from last time/.test(flat(await page.locator('main').innerText())), 'B. it says where the numbers came from');
    await shot('away-p6-b-prefill');
    await set(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'p6r9', site: S.site, date: '2027-01-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Pine St Properties (landlord)', covers: '2027-01', by: 'Dana', at: '2027-01-01T16:00:00.000Z' });
      S.exp.push({ id: 'p6e9', site: S.site, date: '2027-01-02', cat: 'Utilities', amt: 150, payee: 'City Electric' });
      SSApp.save(true);
    });
    const u2 = await page.evaluate(() => SSApp.usualBills().map(x => x.name));
    ok(!u2.includes('Rent or mortgage'), 'B. rent logged under another payee: the rent guess goes (' + u2.join(', ') + ')');
    ok(!u2.includes('City Electric') && u2.includes('Water Dept'), 'B. electric paid: its guess goes, the water bill keeps its own');
  });

  // ---------- C + D. refund sent, then asked again as store credit ----------
  await step('C', async () => {
    await go('#/needowner', 'manager');
    await set(() => {
      const A = SSApp, S = A.state(), hb = S.handbook[S.site], at = new Date(Date.now() - 20 * 6e4).toISOString();
      const q1 = 'A customer wants a refund or return: $64.00 asked, over the $25.00 limit. Not given yet. Customer: 715-555-0142';
      A.ownerAsk(q1, true);
      const k1 = A.knowMine().find(a => a.q === 'TODAY: ' + q1);
      hb.awayLog.unshift({ id: 'p6x1', at, by: A.me(), sit: 'refund', amt: 64, ok: false, lim: 25, how: 'full', paid: 'card', res: 'Full refund', sent: at, askId: k1 && k1.id, phone: '715-555-0142', seen: false });
      const q2 = 'A customer wants a refund or return: $64.00 store credit asked, over the $25.00 limit. Not given yet. Customer: 715-555-0142 (Instead of the $64.00 refund sent at 10:44 AM.)';
      A.ownerAsk(q2, true, false, { quiet: true });
      const k2 = A.knowMine().find(a => a.q === 'TODAY: ' + q2);
      const e = A.creditLog({ amt: 64, ok: false, lim: 25, note: 'Gift copy', phone: '715-555-0142', sent: new Date().toISOString() });
      e.askId = k2 && k2.id;
      A.save(true);
    });
    await go('#/needowner', 'manager');
    await page.locator('main button.addchg', { hasText: "Add today's changes" }).click();
    await page.waitForTimeout(1200);
    const q = await page.locator('main textarea').first().inputValue();
    const n64 = (q.match(/\$64/g) || []).length;
    ok(n64 === 1 && /Store credit \$64\.00 sent to you \(waiting\), instead of the refund/.test(q), 'C. the $64 is said once, as the store credit ask (' + q.slice(0, 300) + ')');
    ok(!/Refund waiting for the owner's OK/.test(q), 'C. no second "Refund waiting" line');
    // D. My questions
    const sec = page.locator('main section', { hasText: /My (notes and )?questions/ });
    const lis = sec.locator('ul.list > li');
    const txt = flat(await sec.innerText());
    ok((await lis.count()) === 1 && (await sec.locator('details.askold').count()) === 1 && /Earlier ask: replaced by the store credit ask/.test(txt), 'D. one row, the replaced ask folded under it (' + txt.slice(0, 200) + ')');
    await shot('away-p6-d-questions');
  });

  // ---------- E. Tell someone with no login ----------
  await step('E', async () => {
    await set(() => {
      const s = SSApp.state();
      s.shifts.sched[s.site] = [{ id: 'p6k', date: '2027-01-02', start: '12:00', end: '17:00', who: 'Alex (sample)' }];
      s.shifts.tell = {};
      if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; });
      const sam = s.shifts.team[s.site].find(p => /^Sam/.test(p.n));
      s.hr = s.hr || {};
      s.hr.people = s.hr.people || {};
      s.hr.people[sam.id] = Object.assign({}, s.hr.people[sam.id], { phone: '715-555-0199' });
      sessionStorage.removeItem('ss-tellq');
      SSApp.save(true);
    });
    await go('#/schedule/cover', 'manager');
    await page.locator('#sched-cover .sickpick button', { hasText: 'Alex' }).first().click();
    await page.waitForTimeout(800);
    await page.locator('#sched-cover button', { hasText: /Sam.*cover/ }).first().click();
    await page.waitForTimeout(800);
    const sms = page.locator('main .tellcard .tellnolog a.textsms');
    ok((await sms.count()) === 1 && /^sms:7155550199/.test((await sms.getAttribute('href')) || ''), 'E. "Text Sam" with the phone from the HR file');
    await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).click();
    await page.waitForTimeout(900);
    await go('#/schedule/cover', 'manager');
    const today = flat(await page.locator('#sched-cover').innerText());
    ok(/Sam 12:00?.*\(not told yet\)/i.test(today) || /\(not told yet\)/.test(today), 'E. after Tell (no login): still "(not told yet)" (' + today.slice(0, 160) + ')');
    await go('#/schedule', 'manager');
    await page.locator('main details.tellsent summary').first().click();
    const did = page.locator('main details.tellsent button.telldid').first();
    ok((await did.count()) === 1, 'E. Notes for this week: "I told them"');
    await did.click();
    await page.waitForTimeout(700);
    ok(/You told them ✓/.test(flat(await page.locator('main details.tellsent').first().innerText().catch(() => ''))) || (await page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []).some(n => n.told === 'said' && !n.untold); })), 'E. marked told');
    await go('#/schedule/cover', 'manager');
    ok(!/\(not told yet\)/.test(flat(await page.locator('#sched-cover').innerText())), 'E. "(not told yet)" goes after "I told them"');
    await shot('away-p6-e-tell');
  });

  // ---------- F. Ask the app ----------
  await step('F', async () => {
    await go('#/home', 'manager');
    const f = page.locator('form.askline').first();
    await f.locator('input').fill('owner is away this week, who decides refunds over my limit?');
    await f.locator('input').press('Enter');
    await page.waitForTimeout(1500);
    const t = flat(await page.locator('.junesheet').innerText().catch(() => ''));
    ok(/Pat is away until Jan 8, 2027\. Dana is in charge\./.test(t) && t.includes(NOTE), 'F. the away dates, who is in charge and the note (' + t.slice(0, 300) + ')');
    await shot('away-p6-f-ask');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
