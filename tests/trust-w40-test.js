// Run: node tests/trust-w40-test.js [screenshot folder]
// fixw40 trust (Dec 31 bots r01, r02, r06, r09). Demo store, Monday Dec 28, 2026.
//   1. (r02, r09) How you compare names no developer steps (Supabase, SQL editor, Dev Dashboard) or the app's own name.
//   2. (r02) Drawer counts: one review button. Typing words then pressing it saves them, marks it reviewed and says so.
//   3. (r09) Payroll setup: a payday guessed from past pay (0 days after) stays when Gusto is picked; Save asks
//      "Use N days?" first, and "Keep mine" saves 0.
//   4. (r01, r06) Ask the app: the owner is not told to use "I need the owner"; an answer's link to the screen you are
//      on still goes there and closes the sheet.
//   5. (r06) Store trial is in Settings, not on Today.
//   6. (r09) Changes lists the payroll service, the pay schedule and changed limits, in words.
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
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  // ---------- 1. no developer steps on How you compare (source check: the demo shows sample numbers instead) ----------
  const cmp = fs.readFileSync(path.join(ROOT, 'app/compare.js'), 'utf8');
  ok(
    !/In Supabase|SQL editor|Dev Dashboard|server-access\.sql|open the Downtown Stube app/.test(cmp),
    '1. How you compare has no Supabase / SQL editor / Dev Dashboard steps',
  );
  ok(
    /Shopify isn't connected yet/.test(cmp) && /Sales come from what you type/.test(cmp),
    '1. it says "Shopify isn\'t connected yet" or "Sales come from what you type"',
  );

  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillSeedDemo && SSApp.payPeriods,
    null,
    { timeout: 30000 },
  );
  const go = async (hash, wait, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const shot = async n => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const changesT = async () => {
    await go('#/changes');
    return flat(await page.locator('main').innerText());
  };

  // ---------- 2. drawer: one review action that saves the words ----------
  await step('2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.tillSeedDemo();
      const st = S.till.sites[S.site];
      st.sessions = [];
      const p = S.shifts.team[S.site].find(x => x.tier === 'staff'),
        iso = s => new Date(s).toISOString();
      S.shifts.punches[S.site] = [
        { id: 'w40d', pid: p.id, who: p.n, in: iso('2026-12-24T10:00:00'), out: iso('2026-12-24T16:00:00'), brk: 0 },
      ];
      st.missFix = {
        '2026-12-24': [
          {
            kind: 'late',
            amt: 645,
            why: 'the envelope',
            cash: 500.87,
            start: 150,
            note: 'Recounted twice',
            by: 'Marta',
            at: iso('2026-12-27T15:00:00'),
          },
        ],
      };
      SSApp.save(true);
    });
    await go('#/drawerlog');
    const it = page.locator('main .drawerlog .lateitem', { hasText: 'should be' });
    ok((await it.locator('.latereview button').count()) === 1, '2. one review button on the short count');
    ok((await it.locator('button:text-is("Reviewed")').count()) === 1, '2. with a note already there it says "Reviewed"');
    await it.locator('input[aria-label="What happened"]').fill('change given wrong');
    ok(
      (await it.locator('button:text-is("Mark reviewed")').count()) === 1,
      '2. typing words turns it into "Mark reviewed"',
    );
    await clearToasts();
    await it.locator('button:text-is("Mark reviewed")').click();
    await page.waitForTimeout(500);
    ok(/Reviewed, with your note/.test(await toasts()), '2. it says so: ' + flat(await toasts()));
    const rec = await page.evaluate(() => {
      const S = SSApp.state(),
        x = S.till.sites[S.site].missFix['2026-12-24'][0].reviewed,
        kept = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^shop-steady/.test(k) && localStorage.getItem(k).includes('change given wrong')) || 'null') || 'null');
      return { x, kept: !!kept };
    });
    ok(rec.x && rec.x.why === 'change given wrong' && rec.x.by, '2. the words are kept with who: ' + JSON.stringify(rec.x));
    ok(rec.kept, '2. and saved on the device');
    ok(
      /Reviewed by .+: change given wrong/.test(await page.locator('main .drawerlog .lateitem .latereviewed').innerText().catch(() => '')),
      '2. the count shows the review with the words',
    );
  });

  // ---------- 3. payroll: a guessed payday is never moved quietly ----------
  await step('3', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll').concat([
        { id: 'w40p1', site: S.site, date: '2026-11-15', cat: 'Payroll', amt: 900 },
        { id: 'w40p2', site: S.site, date: '2026-11-30', cat: 'Payroll', amt: 900 },
        { id: 'w40p3', site: S.site, date: '2026-12-15', cat: 'Payroll', amt: 900 },
      ]);
      S.payroll = { settings: { provider: 'gusto', sui: 3.05 }, runs: [], people: {}, check: {} };
      if (S.pay) delete S.pay.period;
      SSApp.save(true);
    });
    await go('#/payrollsetup', 3000);
    const lag0 = await page.locator('main input[name=lag]').inputValue();
    await page.locator('main select[name=provider]').selectOption('gusto');
    await page.waitForTimeout(400);
    const lag1 = await page.locator('main input[name=lag]').inputValue(),
      say1 = flat(await page.locator('main .lagstays').innerText());
    ok(lag0 === '0' && lag1 === '0', '3. picking Gusto keeps the guessed payday (' + lag0 + ' -> ' + lag1 + ')');
    ok(/Use \d+ days\?/.test(say1) && /Keep mine/.test(say1), '3. and asks first: ' + say1);
    if (OUT) await page.locator('main .lagstays').screenshot({ path: path.join(OUT, 'trust-w40-ask.png') });
    await page.locator('main .lagstays button', { hasText: 'Keep mine' }).click();
    await page.locator('main form button[type=submit]', { hasText: 'Save' }).first().click();
    await page.waitForTimeout(800);
    const per = await page.evaluate(() => SSApp.payPeriods.sched());
    ok(per.anchor && per.lag === 0, '3. "Keep mine" saves 0 days (' + JSON.stringify(per) + ')');
    await shot('trust-w40-pay');
  });

  // ---------- 3b. Save with the question unanswered asks before saving ----------
  await step('3b', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = { settings: { provider: 'gusto', sui: 3.05 }, runs: [], people: {}, check: {} };
      delete S.pay.period;
      SSApp.save(true);
    });
    await go('#/payrollsetup', 3000);
    await page.locator('main select[name=provider]').selectOption('gusto');
    await page.waitForTimeout(300);
    // a stale answer box is cleared to show the Save-time ask is the one that appears
    await page.evaluate(() => document.querySelector('main .lagstays').replaceChildren());
    await page.locator('main form button[type=submit]', { hasText: 'Save' }).first().click();
    await page.waitForTimeout(600);
    const saved = await page.evaluate(() => !!SSApp.payPeriods.sched().anchor),
      say = flat(await page.locator('main .lagstays').innerText());
    ok(!saved && /Use \d+ days\?/.test(say), '3b. the first Save asks "Use N days?" and saves nothing yet: ' + say);
    const need = +((say.match(/Use (\d+) days\?/) || [])[1] || 0);
    await page.locator('main .lagstays button', { hasText: 'Use ' + need }).click();
    ok((await page.locator('main input[name=lag]').inputValue()) === String(need), '3b. "Use ' + need + '" fills the box');
    await page.locator('main form button[type=submit]', { hasText: 'Save' }).first().click();
    await page.waitForTimeout(800);
    ok((await page.evaluate(() => SSApp.payPeriods.sched().lag)) === need, '3b. and Save keeps it');
  });

  // ---------- 6. Changes lists setting changes ----------
  await step('6', async () => {
    await page.evaluate(() => { const p = SSApp.payPeriods.sched(); SSApp.payPeriods.setSched({ freq: p.freq, anchor: p.anchor, lag: 12 }); });
    let t = await changesT();
    ok(/Picked who pays your team: Gusto/.test(t), '6. Changes: the payroll service');
    ok(/Set the pay schedule: Twice a month/.test(t) && /Changed the pay schedule: .*payday 10 days after → .*payday 12 days after/.test(t),
      '6. Changes: the pay schedule, set and changed');
    await go('#/away', 2000);
    const box = page.locator('main form', { has: page.locator('h2', { hasText: 'Your limits' }) });
    const first = box.locator('input[type=number]').first(),
      was = await first.inputValue();
    await first.fill(String(+was + 25));
    await box.locator('button', { hasText: 'Save limits' }).click();
    await page.waitForTimeout(600);
    t = await changesT();
    ok(/Changed your limits: .+→/.test(t), '6. Changes: the changed limit, in words: ' + ((t.match(/Changed your limits[^·]*/) || [''])[0]).slice(0, 120));
    const mgr = await page.evaluate(() => {
      SSApp.state().tier = 'manager';
      return SSApp.changesList().map(c => c.t).join(' | ');
    });
    ok(!/pays your team|pay schedule/.test(mgr) && /Changed your limits/.test(mgr), '6. a manager sees the limits change, not the payroll ones');
    await shot('trust-w40-changes');
  });

  // ---------- 4. Ask the app for the owner ----------
  await step('4', async () => {
    await go('#/away/refund', 1500);
    await page.evaluate(() => SSJune.openSheet('refund limit'));
    await page.waitForTimeout(1200);
    const head = flat(await page.locator('.junesheet .chat-head').innerText());
    ok(!/I need the owner/.test(head), '4. the owner\'s Ask the app header doesn\'t say "use I need the owner": ' + head);
    const link = page.locator('.junesheet .junebody a[href="#/away/refund"]').first();
    ok((await link.count()) === 1, '4. the answer links to the screen you are on');
    await link.click();
    await page.waitForTimeout(800);
    ok(await page.evaluate(() => document.querySelector('.junesheet').hidden), '4. tapping it closes the sheet (same screen)');
    const ans = await page.evaluate(() => SSJune.answer('Something\'s broken'));
    ok(!(ans.acts || []).some(a => a[0] === 'I need the owner'), '4. "Something\'s broken" for the owner: no "I need the owner" (' + (ans.acts || []).map(a => a[0]).join(', ') + ')');
    await go('#/home', 1200, 'staff');
    await page.evaluate(() => SSJune.openSheet());
    await page.waitForTimeout(500);
    ok(/I need the owner/.test(await page.locator('.junesheet .chat-head').innerText()), '4. staff still see "use I need the owner"');
    await page.evaluate(() => document.querySelector('.junesheet').hidden = true);
  });

  // ---------- 5. Store trial is in Settings ----------
  await step('5', async () => {
    const v = await page.evaluate(() => ({ area: SSApp.VIEWS.trial && SSApp.VIEWS.trial.area }));
    ok(v.area === 'settings', '5. Store trial lives in Settings (' + v.area + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(x => {
  console.error(x);
  process.exit(1);
});
