// Early access note (backlog 6): until nightly backups run, the owner's pay screens say to keep your own copy.
// Hidden when the last backup is under 36 hours old, for anyone but the owner, and in the sample store.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.backupNote && document.querySelector('main .view'));
  const note = () => page.locator('main .early').count();
  const open = hash => page.evaluate(h => { if (location.hash === h) SSApp.route(); else location.hash = h; }, hash).then(() => page.waitForTimeout(400));
  // a fake signed-in owner whose database says when the last backup ran
  const as = (role, lastHoursAgo) => page.evaluate(([role, ago]) => {
    const A = SSApp; A.state().tier = role; A.myRole = role; A.save(true); A.fillSwitchers && A.fillSwitchers();
    A.demo = false; A.backupNoteReset(); localStorage.removeItem('shop-steady-backup-note');
    A.sb = { rpc: async () => ({ data: { last_backup: ago == null ? null : { at: new Date(Date.now() - ago * 36e5).toISOString() } }, error: null }) };
  }, [role, lastHoursAgo]);

  await open('#/payroll');
  ok((await note()) === 0, 'sample store: no note');
  await as('owner', null);
  await open('#/payroll');
  { const t = await page.locator('main .early').innerText();
    ok((await note()) === 1 && /Keep your own copy/.test(t) && !/aren't running/.test(t), 'owner, no backup yet: Payroll has one line, keep your own copy (wave 9)'); }
  if (OUT) await page.screenshot({ path: path.join(OUT, 'early-access-payroll-phone.png'), fullPage: false });
  await page.evaluate(() => localStorage.setItem('shop-steady-backup-note', new Date(Date.now() - 5 * 60e3).toISOString()));
  await open('#/payrollpaid');
  ok((await note()) === 0, 'once a day (anchor 6, a05): Paid pay runs does not repeat it');
  await page.evaluate(() => localStorage.removeItem('shop-steady-backup-note'));
  await open('#/timesheets');
  ok((await note()) === 1, 'Timesheets shows it on a new day');
  await as('owner', 50);
  await open('#/timesheets');
  ok((await note()) === 1, 'backups stopped (last one 50 hours ago): still shown');
  await as('owner', 3);
  await open('#/payroll');
  ok((await note()) === 0, 'backups working (3 hours ago): no note');
  await as('manager', null);
  await open('#/timesheets');
  ok((await note()) === 0, 'a manager is not shown the owner\'s setup note');
  await page.evaluate(() => { SSApp.myRole = 'owner'; SSApp.backupNoteReset(); SSApp.sb = { rpc: async () => ({ data: null, error: { message: 'no function' } }) }; });
  await open('#/payroll');
  ok((await note()) === 0, 'can\'t tell (safekeep.sql not run yet): says nothing');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
