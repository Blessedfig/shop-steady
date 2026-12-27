// Wave 9 (Dec 24, bot reports zv324 bike shop, zv325 owner day, zv328 hardware store, zv330 fabric shop;
// council r126 G):
//   1. Finish setup: GitHub, Supabase and key steps sit in a "For whoever set up your app" fold; Today counts owner steps
//      only (golive-test.js checks the counts with a fake database)
//   2. a failed invite says "Copy the invite link and send it yourself" first; server words only in the fold
//   3. backups: one owner line on Today with "Download a copy now"; pay screens keep a one-line link only
//   4. Bills and accounts: another kind of store gets plain choices (card, loan, supplier, utility), not the home
//      store's own banks; the Plaid notes sit under "For whoever set up your app"
//   5. no bookstore text for a hardware store on Business details, the S-211 guide or the margin hint
//   6. "March 2025" in Year started is kept, and the opening day box is right under it
// Run: node tests/owner-w9-test.js [screenshot folder]
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
    console.log('SKIP: no playwright');
    return;
  }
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
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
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
  await page.clock.install({ time: new Date('2026-12-24T12:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const go = async hash => {
    await page.evaluate(hs => {
      location.hash = '#/x';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(500);
  };
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && SSApp.backupLine && SSApp.VIEWS.bills && SSApp.VIEWS.bizinfo, null, { timeout: 20000 });
  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
    SSApp.save(true);
  });

  // ---------- 1. Finish setup: the tech helper fold ----------
  const gsrc = fs.readFileSync(path.join(ROOT, 'app', 'golive.js'), 'utf8');
  ok(/For whoever set up your app/.test(gsrc) && /filter\(x => !tech\(x\) && x\.done !== true\)/.test(gsrc), '1. Today counts only owner steps; the rest sit under "For whoever set up your app"');

  // ---------- 2. invite trouble ----------
  await go('#/team');
  const inv = await page.evaluate(() => {
    const card = SSApp.inviteTrouble('pat@example.com', 'Pat Lee');
    document.querySelector('main .view').append(card);
    // w23 (a01, a06): no fold on the card; the server words are under Finish setup > For whoever set up your app
    return { plain: card.innerText, det: card.querySelectorAll('details').length, note: (SSApp.techNotes || []).some(x => /invite/.test(x.t)), first: card.querySelector('.row button').textContent };
  });
  ok(/Copy this link and open it on the tablet instead/.test(inv.plain) && !/supabase|function|deployed/i.test(inv.plain), '2. invite trouble: one plain line, no server words');
  ok(inv.first === 'Copy the invite link' && inv.det === 0 && inv.note, '2. Copy the invite link comes first; the rest is under Finish setup > "For whoever set up your app"');

  // ---------- 3. backups ----------
  const as = ago =>
    page.evaluate(ago => {
      const A = SSApp;
      A.demo = false;
      A.myRole = 'owner';
      A.backupNoteReset(); localStorage.removeItem('shop-steady-backup-note');
      A.sb = { rpc: async () => ({ data: { last_backup: ago == null ? null : { at: new Date(Date.now() - ago * 36e5).toISOString() } }, error: null }) };
    }, ago);
  await as(null);
  await go('#/home');
  await page.waitForTimeout(300);
  ok((await page.locator('main .backupline').count()) === 1 && /Automatic backups aren't set up yet/.test(await page.locator('main .backupline').innerText()), '3. Today: one owner line says backups aren\'t running yet');
  ok((await page.locator('main .backupline button:has-text("Download a copy now")').count()) === 1, '3. ...with "Download a copy now"');
  await shot('w9-today-backups');
  await go('#/timesheets');
  const ts = await page.locator('main .early').allInnerTexts();
  ok(ts.length === 1 && !/aren't running/.test(ts[0]) && /Download a copy now ›/.test(ts[0]), '3. Timesheets keeps a one-line link only (' + ts.join(' | ') + ')');
  await go('#/payroll');
  ok(!/nightly backups aren't running/i.test(await main()), '3. Payroll no longer says nightly backups aren\'t running');
  await as(3);
  await go('#/home');
  ok((await page.locator('main .backupline').count()) === 0, '3. backups working: no line on Today');
  await page.evaluate(() => {
    SSApp.demo = true;
    SSApp.sb = null;
    SSApp.myRole = null;
  });

  // ---------- 4. Bills and accounts ----------
  const kind = k =>
    page.evaluate(k => {
      SSApp.setSiteType('main', k);
      SSApp.save(true);
    }, k);
  await go('#/bills');
  let t = await main();
  ok(/\+ CoVantage Credit Union/.test(t), '4. the home bookstore keeps its own quick buttons');
  await kind('hardware');
  await go('#/bills');
  t = await main();
  ok(!/U\.S\. Bank|CoVantage|City utility/.test(t), '4. a hardware store sees no other store\'s banks');
  ok(/\+ Credit card/.test(t) && /\+ Loan/.test(t) && /\+ Supplier bill \(pay later\)/.test(t) && /\+ Utility/.test(t), '4. ...but plain choices: card, loan, supplier, utility');
  ok(!/Plaid/.test(t), '4. Plaid notes are folded away');
  ok(await page.evaluate(() => (SSApp.techNotes || []).some(x => /Live balances/.test(x.t))), '4. ...under Finish setup > "For whoever set up your app" (w23)');
  const n0 = await page.evaluate(() => SSApp.state().cashflow.main.accounts.length);
  await page.click('main button:has-text("+ Loan")');
  await page.fill('main form input[name=name]', 'Equipment loan');
  await page.click('main form button:has-text("Add it")');
  await page.waitForTimeout(300);
  const added = await page.evaluate(() => SSApp.state().cashflow.main.accounts.slice(-1)[0]);
  ok((await page.evaluate(() => SSApp.state().cashflow.main.accounts.length)) === n0 + 1 && added.kind === 'loan' && added.name === 'Equipment loan', '4. + Loan adds a loan with the typed name');
  await shot('w9-bills-hardware');

  // ---------- 5 and 6. Business details for a hardware store ----------
  await go('#/bizinfo');
  t = await main();
  ok(!/Independent bookstore/.test(t), '5. no "Independent bookstore" example for a hardware store');
  ok(!/PRH|Scholastic|Bookazine|Hachette/.test(t), '5. no book vendors in the browser helper text');
  const guides = fs.readFileSync(path.join(ROOT, 'app', 'guides-data.js'), 'utf8');
  ok(!/retail bookstore/.test(guides), '5. the S-211 guide no longer says "retail bookstore"');
  const ripple = fs.readFileSync(path.join(ROOT, 'app', 'lib', 'ripple.js'), 'utf8');
  ok(/isBook\s*\?\s*''\s*:\s*' Bookstores often run 38 to 46%\.'/.test(ripple), '5. "Bookstores often run 38 to 46%" only for a bookstore');
  await page.fill('main input[name=year_started]', 'March 2025');
  await page.waitForTimeout(200);
  ok((await page.inputValue('main input[name=year_started]')) === 'March 2025', '6. "March 2025" is kept whole, not cut to "Marc"');
  ok((await page.inputValue('main input[aria-label="Day the store opened"]')) === '2025-03-01' && (await page.evaluate(() => SSApp.state().tax.opened)) === '2025-03-01', '6. the opening day box right there fills in and saves March 1, 2025');
  await shot('w9-bizinfo-hardware');
  await page.click('main form#bizinfo button[type=submit]');
  await page.waitForTimeout(500);
  ok(String(await page.evaluate(() => (SSApp.state().bizDemo || {}).year_started)) === '2025', '6. Save keeps the year as 2025');
  await page.evaluate(() => {
    SSApp.state().tax = { opened: '2025-03-01' };
    SSApp.save(true);
  });
  await go('#/taxsum');
  ok(!errs.some(e => /sqft/.test(e)), '6. Tax summary opens when only the opening day is saved');
  await kind('bookstore');
  await go('#/bizinfo');
  ok(/Independent bookstore/.test(await main()), '5. a bookstore still sees its own example');

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
