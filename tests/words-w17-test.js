// Run: node tests/words-w17-test.js [screenshot folder]
// Anchor 6 (a03, a04, a05, a07): words that fit the owner's choices.
//   1. Payroll with "I do it myself": the choice is never pasted into a sentence; one plain line on what the app
//      does not work out, with a link to IRS Publication 15-T. No Gusto steps.
//   2. Gusto or QuickBooks: the submit deadline is a date, counted back in business days from payday; red when passed.
//   3. Backups: plain owner words ("Automatic backups aren't set up yet", "Your copy from … is on this device").
//   4. Bills: the Plaid notes stay in the closed "For whoever set up your app" row. Rent, payroll and utilities
//      expenses say "No receipt (bank transfer or lease)", not "Missing", and leave the no-receipt count.
//   5. The receipt photo label says "reads it" only when reading is on.
//   6. Today's sales: total and tips "From your register report", then cash and card "How it was paid (tips included)".
//   7. Expenses, Payroll, Timesheets and Weekly summary: the form first; the why sits in one closed row at the foot.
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

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  // Wednesday Dec 23, 2026, 9 PM
  await ctx.clock.install({ time: new Date(2026, 11, 23, 21) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.payroll && SSApp.payPeriods, null, {
    timeout: 20000,
  });
  await page.evaluate(() => SSShifts.ensure());
  const go = async hash => {
    await page.evaluate(h => {
      SSApp.state().tier = 'owner';
      location.hash = h;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(700);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    }
  };

  // Weekly pay, Sunday Dec 13 to Saturday Dec 19, payday Monday Dec 21
  const setPay = provider =>
    page.evaluate(pv => {
      const S = SSApp.state();
      S.pay = S.pay || {};
      S.pay.period = { freq: 'weekly', anchor: '2026-12-13', lag: 2, at: '2026-12-01', ok: true };
      S.payPer = { start: '2026-12-13', end: '2026-12-19' };
      S.payroll = { settings: { provider: pv }, runs: [] };
      SSApp.save(true);
    }, provider);

  // ---------- 1. I do it myself ----------
  await setPay('self');
  await go('#/payroll');
  let t = await text();
  ok(!/I do it myself/.test(t), '1. before saving: the choice is not pasted into a sentence');
  ok(/works out pay before taxes/.test(t), '1. the title line does not claim the app does the tax math');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(500);
  t = await text();
  ok(!/I do it myself/.test(t), '1. saved run: no "I do it myself" in any sentence');
  ok(/1\. Pay your team/.test(t) && !/Send the hours to/.test(t) && !/In Gusto/.test(t), '1. heading "1. Pay your team", no Gusto steps');
  ok(
    /This app shows pay before taxes and the store's share of payroll taxes\. It doesn't work out take-home pay or withholding: use IRS Publication 15-T and your state's withholding tables, or a payroll service\./.test(
      t,
    ),
    '1. the plain line on what the app does not work out',
  );
  ok(
    (await page.locator('main a[href="https://www.irs.gov/publications/p15t"]').count()) >= 1,
    '1. IRS Publication 15-T is a link',
  );
  ok(/Type what you paid so the books match/.test(t) && !/payroll summary/.test(t), '2. After payday: "Type what you paid"');
  await shot('w17-payroll-self');
  await page.fill('main input[name=on]', '2026-12-22');
  await page.click('main button:has-text("Mark as paid")');
  await page.waitForTimeout(500);
  const payees = await page.evaluate(() =>
    SSApp.state()
      .exp.filter(x => String(x.src || '').startsWith('payroll:'))
      .map(x => x.payee + '|' + x.note),
  );
  ok(payees.length && payees.every(p => !/I do it myself/.test(p)), '1. the expenses do not say "I do it myself" (' + payees[0] + ')');

  // ---------- 2. Gusto: the deadline as a date ----------
  await setPay('gusto');
  await go('#/payroll');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(500);
  t = await text();
  ok(/Submit by Dec 15, 2026/.test(t), '2. Gusto: submit by Dec 15 (4 business days before Monday Dec 21)');
  ok(
    (await page.locator('main b.chip.red', { hasText: 'Dec 15, 2026' }).count()) === 1 && /That day has passed|before this period ended/.test(t),
    '2. a passed deadline is red and says so',
  );
  ok(!/I do it myself|your own payroll/.test(t), '2. Gusto words only');
  // a later payday: Thursday Dec 31 counts back past Christmas and the weekend to Thursday Dec 24, not passed
  await page.evaluate(() => {
    SSApp.state().payroll.runs[0].payday = '2026-12-31';
    SSApp.save(true);
  });
  await go('#/payroll');
  t = await text();
  ok(/Submit by Dec 24, 2026/.test(t) && !/That day has passed|before this period ended/.test(t), '2. skips the weekend and Christmas; not red before the day');
  ok((await page.locator('main b.chip.red').count()) === 0, '2. not red');
  await page.evaluate(() => {
    const P = SSApp.state().payroll;
    P.settings.provider = 'quickbooks';
    P.runs[0].provider = 'quickbooks';
    SSApp.save(true);
  });
  await go('#/payroll');
  t = await text();
  ok(/Submit by Dec 30, 2026 at 5 PM Pacific/.test(t), '2. QuickBooks: the business day before payday');
  await shot('w17-payroll-qb');

  // ---------- 3. backups words (signed-in owner, no nightly backups) ----------
  const sf = fs.readFileSync(path.join(ROOT, 'app', 'safety.js'), 'utf8');
  ok(!/Backups: not running yet/.test(sf) && /Automatic backups aren\\'t set up yet/.test(sf), '3. plain words: "Automatic backups aren\'t set up yet"');
  ok(/'Your copy from '\+stamp\(t\)\+' is on this device/.test(sf), '3. after a full download: "Your copy from <date> is on this device."');
  await page.evaluate(() => {
    const A = SSApp;
    A.demo = false;
    A.myRole = 'owner';
    A.backupNoteReset();
    localStorage.removeItem('shop-steady-backup-note');
    delete A.state().lastExport;
    A.sb = { rpc: async n => (n === 'safekeep_status' ? { data: { last_backup: null }, error: null } : { data: [], error: null }) };
  });
  await go('#/backups');
  t = await text();
  ok(/Automatic backups aren't set up yet/.test(t) && !/Supabase|GitHub|BACKUPS\.md/.test(t), '3. Backups page: plain line, tech words only in the closed row');
  await page.evaluate(() => {
    SSApp.state().lastExport = new Date().toISOString();
    SSApp.backupNoteReset();
  });
  await go('#/backups');
  t = await text();
  ok(/Your copy from .* is on this device\./.test(t) && !/not running yet/.test(t), '3. after a full download: "Your copy from … is on this device."');
  await go('#/payroll');
  ok((await page.locator('main .early').count()) === 0, '3. with a copy from this week, Payroll shows no backup line');
  await page.evaluate(() => {
    SSApp.demo = true;
    SSApp.sb = null;
  });

  // ---------- 4. bills fold; no receipt for rent, payroll, utilities ----------
  await go('#/bills');
  t = await text();
  const fold = page.locator('main details.techfold', { hasText: 'live balances' });
  ok((await fold.count()) === 1 && !(await fold.evaluate(d => d.open)) && !/Plaid/.test(t), '4. Plaid notes only inside the closed row');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.exp = (S.exp || []).filter(x => !/^w17/.test(x.id));
    S.exp.push(
      { id: 'w17rent', site: S.site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord', note: '' },
      { id: 'w17util', site: S.site, date: '2026-12-02', cat: 'Utilities', amt: 140, payee: 'Power co', note: '' },
      { id: 'w17sup', site: S.site, date: '2026-12-03', cat: 'Supplies', amt: 80, payee: 'Hardware', note: '' },
    );
    SSApp.save(true);
  });
  await go('#/expenses');
  const row = n => page.locator('main .item', { hasText: n });
  const rent = await row('Landlord').first().innerText(),
    sup = await row('Hardware').first().innerText();
  ok(/No receipt \(bank transfer or lease\)/.test(rent) && !/Missing/.test(rent), '4. rent: "No receipt (bank transfer or lease)", not Missing');
  ok(/No receipt \(bank transfer or lease\)/.test(await row('Power co').first().innerText()), '4. utilities too');
  ok(/Missing/.test(sup) && /receipt photo/.test(sup), '4. supplies still ask for the receipt photo');
  const cnt = await page.evaluate(() => {
    const S = SSApp.state();
    return S.exp.filter(x => /^w17/.test(x.id) && x.amt >= 75 && !x.receipt && !SSApp.noRcptOk(x)).length;
  });
  ok(cnt === 1, '4. the no-receipt count leaves rent and utilities out (' + cnt + ')');
  ok(/!\(A\.noRcptOk && A\.noRcptOk\(x\)\)/.test(fs.readFileSync(path.join(ROOT, 'app', 'taxlog.js'), 'utf8')), '4. Tax summary uses the same rule');

  // ---------- 7. the form first; the why at the foot ----------
  const foot = async hash => {
    await go(hash);
    await page.waitForTimeout(500);
    return page.evaluate(() => {
      const v = document.querySelector('main .view'),
        kids = [...v.children],
        box = v.querySelector(':scope > details.whyfoot'),
        i = kids.indexOf(box),
        rest = kids.slice(i + 1).filter(k => !k.classList.contains('confusedwrap'));
      return {
        one: v.querySelectorAll('details.whyfoot').length === 1,
        closed: !!box && !box.open,
        sum: box ? box.querySelector('summary').textContent : '',
        last: i >= 0 && rest.length === 0,
        top: v.querySelectorAll('details.fillwhy, .fillcard, .fillok').length - (box ? box.querySelectorAll('.fillcard, .fillok').length : 0),
        kept: box ? /Go deeper/.test(box.textContent) : false,
      };
    });
  };
  for (const [hash, name] of [
    ['#/expenses', 'Expenses'],
    ['#/payroll', 'Payroll'],
    ['#/timesheets', 'Timesheets'],
    ['#/week', 'Weekly summary'],
  ]) {
    const f = await foot(hash);
    ok(f.one && f.closed && f.sum === 'Why this screen ›' && f.last && f.top === 0 && f.kept, '7. ' + name + ': one closed "Why this screen ›" row at the foot, nothing above the form (' + JSON.stringify(f) + ')');
  }
  await go('#/expenses');
  await shot('w17-expenses');

  // ---------- 5. receipt label ----------
  t = await page.locator('main form').first().innerText();
  ok(/the app reads it and fills in the rest/.test(t), '5. demo (reading on): "the app reads it"');
  await page.evaluate(() => {
    SSApp._r = SSApp.ai.ready;
    SSApp.ai.ready = () => false;
    SSApp.demo = false;
  });
  await go('#/expenses');
  t = await page.locator('main form').first().innerText();
  ok(!/reads it/.test(t) && /Receipt photo \(keep it for the IRS\)/.test(t), '5. reading off: no "reads it"');
  await page.evaluate(() => {
    SSApp.ai.ready = SSApp._r;
    SSApp.demo = true;
  });

  // ---------- 6. Today's sales grouping ----------
  await go('#/sales/2026-12-22');
  await page.waitForSelector('main input[name=total]');
  t = await page.locator('main form').first().innerText();
  ok(
    /From your register report\s*Total, no tips \(\$\)[\s\S]*Tips \(\$\)[\s\S]*How it was paid \(tips included\)\s*Cash \(\$\)[\s\S]*Card \(\$\)/.test(t),
    '6. total and tips from the register report, then how it was paid',
  );
  ok(
    (await page.evaluate(() => ['total', 'tips', 'cash', 'card', 'refunds', 'untaxed', 'tax'].every(k => document.querySelector('main input[name=' + k + ']')))),
    '6. the same field ids',
  );
  await shot('w17-sales');

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
