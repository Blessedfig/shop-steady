// Run: node tests/plain-w14-test.js [screenshot folder]
// Plain words for owners, the reading folded (Dec 26 anchor 3 playtests a01, a03, a05, a07; roadmap step 4):
//   1. Tech text sits behind one closed row "For whoever set up your app"; a store on another register has no Shopify steps
//   2. The backup card shows once a day at most; after a complete download it says "Last copy: <date>" instead
//   3. Recent changes names money actions (sales tax marked paid, estimated tax payment, pay run marked paid) and
//      "Only the important ones" keeps them
//   4. The why card is a card on a screen's first visit only, then one row; Store rules: "Write your own rule" first
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    let p = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false });
    }
  };
  const go = async hash => {
    await page.evaluate(hs => {
      const A = SSApp;
      A.state().tier = 'owner';
      A.save(true);
      if (location.hash === hs) A.route();
      else location.hash = hs;
    }, hash);
    await page.waitForTimeout(600);
  };
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.backupLine && SSApp.fillIn && SSApp.whyFirst, null, { timeout: 20000 });
  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
    SSApp.save(true);
  });

  // ---------- 1. Finish setup: plain first, tech text in one closed row ----------
  await page.evaluate(() => {
    const s = SSApp.state(),
      g = (s.register = s.register || {});
    g.sites = g.sites || {};
    const st = (g.sites[s.site] = g.sites[s.site] || {});
    st.set = Object.assign(st.set || {}, { kind: 'none' });
    SSApp.save(true);
  });
  await go('#/golive');
  let t = await main();
  const fold = page.locator('main details.techfold');
  ok((await fold.count()) === 1 && !(await fold.evaluate(e => e.open)), '1. one closed tech row');
  ok(/For whoever set up your app/.test(await fold.locator('summary').first().innerText()), '1. it reads "For whoever set up your app"');
  const outside = t.replace(await fold.innerText(), '');
  ok(!/GitHub|Supabase|secret|Claude Console|RESEND/i.test(outside), '1. no GitHub, Supabase or key words outside the row: ' + outside.replace(/\s+/g, ' ').slice(0, 200));
  ok(!/Connect Shopify|Shopify app keys/.test(t), '1. another register: no Connect Shopify step');
  await shot('w14-golive-other');
  await page.evaluate(() => {
    const s = SSApp.state();
    s.register.sites[s.site].set.kind = 'shopify';
    SSApp.save(true);
  });
  await go('#/golive');
  ok(/Connect Shopify|Approve Shopify/.test(await main()), '1. a Shopify store keeps its Shopify step');
  const pay = fs.readFileSync(path.join(ROOT, 'app', 'payroll.js'), 'utf8');
  ok(!/app\/payroll\.js \(RATES\)/.test(pay), '1. no developer file name on Payroll setup');

  // ---------- 2. backups: once a day, "Last copy" after a download ----------
  await page.evaluate(() => {
    const A = SSApp;
    A.demo = false;
    A.myRole = 'owner';
    A.backupNoteReset();
    localStorage.removeItem('shop-steady-backup-nag');
    delete A.state().lastExport;
    A.sb = { rpc: async n => (n === 'safekeep_status' ? { data: { last_backup: null }, error: null } : { data: [], error: null }) };
  });
  await go('#/home');
  await page.waitForTimeout(300);
  const line = page.locator('main .backupline');
  ok((await line.count()) === 1 && (await page.locator('main .backuprow button', { hasText: 'Download a copy now' }).count()) === 1, '2. first Today of the day: the backup card with Download');
  ok(/The app can't back up by itself yet/.test(await line.innerText()) && /Download a copy weekly/.test(await line.innerText()), '2. it says it plainly: ' + (await line.innerText()).replace(/\s+/g, ' '));
  await shot('w14-today-backup');
  await go('#/home');
  await page.waitForTimeout(300);
  ok((await line.count()) === 1, '2. a redraw in the first minute keeps it');
  await page.evaluate(() => localStorage.setItem('shop-steady-backup-nag', new Date(Date.now() - 5 * 60e3).toISOString()));
  await go('#/week');
  await go('#/home');
  await page.waitForTimeout(300);
  ok((await line.count()) === 1 && (await line.locator('button').count()) === 0 && /^P$/.test(await line.evaluate(e => e.tagName)), '2. later the same day: one small line, no card (' + (await line.innerText()).replace(/\s+/g, ' ') + ')');
  await page.evaluate(() => localStorage.setItem('shop-steady-backup-nag', new Date(Date.now() - 26 * 36e5).toISOString()));
  await go('#/week');
  await go('#/home');
  await page.waitForTimeout(300);
  ok((await page.locator('main .backuprow button', { hasText: 'Download a copy now' }).count()) === 1, '2. the next day: the card once more');
  await page.evaluate(() => {
    SSApp.state().lastExport = new Date().toISOString();
    SSApp.save(true);
  });
  await go('#/week');
  await go('#/home');
  await page.waitForTimeout(300);
  ok((await line.locator('button').count()) === 0 && /Your copy from .* is on this device/.test(await line.innerText()), '2. after a complete download: "Last copy" instead of the warning');
  await go('#/backups');
  await page.waitForTimeout(400);
  const bc = page.locator('main .card', { has: page.locator('h2:text-is("Backups")') }).first();
  ok(/Your copy from .* is on this device/.test(await bc.innerText()) && !/Supabase|GitHub/.test(await bc.innerText()), '2. Backups page: "Last copy", no tech words (w23: they are under Finish setup)');

  // ---------- 3. Recent changes names money actions ----------
  const at1 = new Date(Date.now() - 60e3).toISOString(),
    at2 = new Date(Date.now() - 30 * 60e3).toISOString(),
    at3 = new Date(Date.now() - 90 * 60e3).toISOString();
  await page.evaluate(
    ([at1, at2, at3]) => {
      const A = SSApp,
        s = A.state();
      s.duties = s.duties || {};
      const d = (s.duties[s.site] = s.duties[s.site] || {});
      d.stPaid = (d.stPaid || []).concat([{ id: 'w14a', from: '2026-07-01', to: '2026-09-30', d: '2026-10-20', amt: 100, at: at1 }]);
      s.payroll = s.payroll || {};
      s.payroll.est = (s.payroll.est || []).concat([{ id: 'w14b', y: 2026, q: '4', to: 'IRS', date: '2026-12-20', amt: 500, at: at2 }]);
      s.payroll.runs = (s.payroll.runs || []).concat([{ id: 'w14c', start: '2026-12-01', end: '2026-12-14', status: 'paid', paid: { gross: 1, tax: 0, fee: 0, at: at3 } }]);
      A.save(true);
      const rows = [
        { tbl: 'app_docs', ref: 'duties', actor: 'owner@test.local', op: 'update', at: at1, n_before: 1, n_after: 2 },
        { tbl: 'app_docs', ref: 'payroll', actor: 'owner@test.local', op: 'update', at: at2 },
        { tbl: 'app_docs', ref: 'payroll', actor: 'owner@test.local', op: 'update', at: at3 },
        { tbl: 'app_docs', ref: 'notes', actor: 'owner@test.local', op: 'update', at: at3 },
      ];
      const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : stub()), apply: () => stub() });
      A.sb = new Proxy({}, { get: (t, k) => (k === 'rpc' ? async n => (n === 'audit_recent' ? { data: rows } : n === 'safekeep_status' ? { data: { last_backup: null } } : n === 'doc_history_keys' ? { data: [] } : { data: null }) : stub()) });
    },
    [at1, at2, at3],
  );
  await go('#/backups');
  await page.waitForTimeout(600);
  const rc = page.locator('main .card', { has: page.locator('h2:text-is("Recent changes")') }).first();
  t = await rc.innerText();
  ok(await rc.locator('input[type=checkbox]').isChecked(), '3. "Only the important ones" is on');
  ok(/Sales tax periods marked paid/.test(t) && /Estimated income tax payment/.test(t) && /Pay run marked paid/.test(t), '3. money actions have their own names: ' + t.replace(/\s+/g, ' ').slice(0, 260));
  ok(!/Owner duties changed|Payroll changed/.test(t), '3. no "Owner duties changed" / "Payroll changed" for them');
  ok(!/Notes changed/.test(t), '3. a plain notes save still stays out of the important list');

  // ---------- 4. the why card folds after the first visit; Store rules ----------
  await page.evaluate(() => {
    const A = SSApp;
    A.demo = true;
    localStorage.removeItem('ss-why-seen');
    if (A.setHelpLevel) A.setHelpLevel('new');
  });
  await go('#/expenses');
  ok((await page.locator('main details.fillwhy').count()) === 0 && (await page.locator('main details.whyfoot').count()) === 1, '4. Expenses: no why card above the form, one row at the foot (anchor 6)');
  await go('#/expenses');
  ok((await page.locator('main details.whyfoot').count()) === 1, '4. a redraw keeps one row');
  await go('#/week');
  await go('#/expenses');
  ok((await page.locator('main details.fillwhy').count()) === 0 && (await page.locator('main details.fillwhy-mini').count()) === 1, '4. next visit: one closed "Why" row');
  ok((await page.locator('main .lt-mini').count()) <= 1 && (await page.locator('main details.learnthis').count()) === 0, '4. Learn this is one line too');
  const formTop = await page.locator('main form').first().evaluate(e => e.getBoundingClientRect().top + scrollY);
  ok(formTop < 844, '4. the Expenses form starts on the first phone screen (' + Math.round(formTop) + 'px)');
  await shot('w14-expenses-second');
  await page.locator('main details.fillwhy-mini > summary').click();
  ok(/What good looks like/.test(await page.locator('main details.fillwhy-mini').innerText()), '4. nothing deleted: the row opens to the same words');
  await go('#/rules');
  const order = await page.evaluate(() => {
    const kids = [...document.querySelectorAll('main .view > *')];
    const own = kids.findIndex(e => e.matches('details.ownrule')),
      sug = kids.findIndex(e => /Suggested rules/.test((e.querySelector('h2') || {}).textContent || ''));
    return [own, sug, document.querySelectorAll('main details.ownrule').length];
  });
  ok(order[0] >= 0 && order[2] === 1 && (order[1] < 0 || order[0] < order[1]), '4. Store rules: "Write your own rule" comes before the suggestions (' + order + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
