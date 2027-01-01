// Run: node tests/newstore-import-test.js [screenshot folder]
// A brand-new store brings in its Square, Homebase and hand-made files (tests/newstore/files), and every screen after
// that says what came in, what did not, and what a number is missing. All names and numbers are made up.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  FILES = path.join(__dirname, 'newstore', 'files'),
  OUT = process.argv[2] || '',
  APP = 'https://shop.test/shop-steady/app/';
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
const ok = (c, m, got) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m + (c || got == null ? '' : '\n     got: ' + String(got).slice(0, 900)));
  if (!c) fails++;
};

// ---------- the reader ----------
global.window = {};
require('../app/lib/bringin-read.js');
const R = global.window.SSBringRead;
{
  const items = (head, row) => R.items(R.read(head + '\n' + row, 'x.csv', '2027-01-01')).items[0];
  const H =
    'Item Name,Variation Name,Category,Price,Current Quantity Shop,Stock Alert Enabled Shop,Stock Alert Count Shop';
  ok(items(H, 'Emma,Used - Good,Used books,5,1,Y,2').used === true, 'reader: used books are used');
  ok(items(H, 'Emma,Regular,Pre-owned,5,1,Y,2').used === true, 'reader: pre-owned is used');
  ok(items(H, 'Emma,Regular,New & used books,5,1,Y,2').used === false, 'reader: "New & used" is not taken as used');
  ok(items(H, 'The Used World,Regular,Fiction,5,1,Y,2').used === false, 'reader: a title with "Used" in it stays new');
  ok(items(H, 'Emma,Regular,Fiction,5,1,Y,2').min === 2, 'reader: the stock alert count is kept');
  ok(items(H, 'Emma,Regular,Fiction,5,1,N,2').min === 0, 'reader: an alert switched off is not a minimum');
  ok(
    items(H, 'Emma,Regular,Fiction,5,,,').blank && !items(H, 'Emma,Regular,Fiction,5,0,,').blank,
    'reader: blank is not 0',
  );
  const heads = ['likes', 'Customer notes', 'Preferences', 'Favorite genre', 'what they like'];
  ok(
    heads.every(x => R.meaning(x) === 'notes'),
    'reader: likes, notes and preferences are a Note',
    heads.map(R.meaning),
  );
  ok(R.meaning('Medical notes') === 'never', 'reader: medical notes still never come in');
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    timezoneId: 'America/Chicago',
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  await ctx.route('https://shop.test/**', r => {
    let p = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'text/plain' });
  });
  const p = await ctx.newPage(),
    errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date('2027-01-01T16:00:00Z') });
  await p.clock.resume();
  await p.goto(APP + '?demo');
  await p.waitForFunction(() => window.SSApp && SSApp.VIEWS && SSApp.VIEWS.bringin && SSApp.allLoaded(), null, {
    timeout: 20000,
  });
  await p.waitForTimeout(500);
  const main = () => p.locator('main').innerText();
  let shots = 0;
  const go = async hash => {
    await p.evaluate(x => {
      SSApp.state().tier = 'owner';
      SSApp.save(true);
      if (location.hash === x) SSApp.route();
      else location.hash = x;
    }, hash);
    await p.waitForTimeout(700);
    if (OUT) await p.screenshot({ path: path.join(OUT, String(++shots).padStart(2, '0') + '.png'), fullPage: true });
    return main();
  };
  const drop = async (name, text) => {
    const buffer = text ? Buffer.from(text) : fs.readFileSync(path.join(FILES, name));
    await p.setInputFiles('main input[type=file]', { name, mimeType: 'text/csv', buffer });
    await p.waitForTimeout(400);
    return main();
  };
  const tap = async t => {
    await p.locator('main button', { hasText: t }).first().click();
    await p.waitForTimeout(500);
    if (OUT) await p.screenshot({ path: path.join(OUT, String(++shots).padStart(2, '0') + '.png'), fullPage: true });
    return main();
  };

  // ---------- an empty store, not signed in to a server ----------
  await p.evaluate(() => {
    SSApp.demo = false;
    const s = SSApp.state(),
      x = s.site;
    s.inv[x] = [];
    s.people = { vendors: {}, customers: { [x]: [] } };
    s.custmem = {};
    s.shifts.team[x] = [{ id: 'own', n: 'Dev', tier: 'owner' }];
    s.shifts.punches[x] = [];
    s.shifts.sched[x] = [];
    s.exp = [];
    s.receiving = [];
    s.pay = { people: {} };
    s.payroll = {};
    s.cashflow = {};
    s.register = {};
  });

  // ---------- where the importer is offered ----------
  const offered = async sel => p.locator(sel + ' a[href="#/bringin"]').count();
  await p.evaluate(() => SSApp.setRegister('shopify'));
  await go('#/customers');
  ok(!(await offered('main')), 'offer: a Shopify store’s Customers does not offer a customer file');
  await p.evaluate(() => {
    const s = SSApp.state();
    (s.setup[s.site] = s.setup[s.site] || {}).quick = { step: 3 };
  });
  await go('#/start');
  let t = await tap('Another register');
  ok((await offered('.qsbring')) === 1, 'offer: picking "Another register" in setup offers it', t);
  await p.evaluate(() => SSApp.setRegister('shopify'));
  await go('#/start');
  ok(!(await offered('.qsbring')), 'offer: not for a Shopify store in setup');
  await p.evaluate(() => SSApp.setRegister('other'));
  for (const x of ['customers', 'whois', 'team', 'timesheets', 'inventory']) {
    await go('#/' + x);
    ok((await offered('main')) >= 1, 'offer: ' + x + ' has a way to it');
  }

  // ---------- her own customer list ----------
  await go('#/bringin');
  await drop('my customer list.csv');
  t = await tap('Bring them in');
  ok(/4 new/.test(t) && !/Left out/.test(t), 'customers: 4 in, nothing left out', t);
  const notes = await p.evaluate(() =>
    Object.values(SSApp.state().custmem[SSApp.state().site].cards).flatMap(k => (k.notes || []).map(n => n.t)),
  );
  ok(notes.includes('what they like: history'), 'customers: what they like is a note', notes);
  ok(/Undo works only until you close the app or pick another file/.test(t), 'undo: says when it ends', t);
  await p.evaluate(() => (location.hash = '#/whois'));
  await p.waitForTimeout(500);

  // a column nobody could guess
  await go('#/bringin');
  t = await drop('more.csv', 'Name,Phone,Shelf\nPat Lake,555-0199,B4\nLee Oak,555-0198,C2');
  ok(/Left out: Shelf\./.test(t), 'left out: said before saving', t);
  t = await tap('Bring them in');
  ok(/2 new/.test(t) && /Left out: Shelf\./.test(t), 'left out: said in the result', t);
  await tap('Bring it in');
  ok(await p.locator('.bringcols[open]').count(), 'left out: one tap opens the file again at its columns');
  await p.locator('.bringcols select').nth(2).selectOption('notes');
  await p.waitForTimeout(200);
  t = await tap('Bring them in');
  const shelf = await p.evaluate(() => {
    const s = SSApp.state(),
      c = s.people.customers[s.site].filter(x => x.n === 'Pat Lake');
    return [c.length, c[0] && s.custmem[s.site].cards[c[0].id].notes.map(n => n.t).join()];
  });
  ok(shelf[0] === 1 && shelf[1] === 'Shelf: B4', 'left out: then it comes in, once', shelf);

  await drop('square-customers-export.csv');
  await tap('Bring them in');
  const marcy = await p.evaluate(() => {
    const s = SSApp.state();
    return s.people.customers[s.site].find(x => x.n === 'Marcy Olsen').id;
  });
  t = await go('#/regular/' + marcy);
  ok(/likes mysteries/.test(t) && !/Nothing to remember yet/.test(t), 'card: a note is something to remember', t);

  // ---------- the Square items ----------
  await go('#/bringin');
  t = await drop('square-catalog-export.csv');
  ok(/60 items marked used/.test(t) && /60 items have no cost/.test(t), 'items: used and no cost said first', t);
  t = await tap('Add to Inventory');
  ok(
    /69 items added/.test(t) && /60 items have no cost, so they count as \$0/.test(t),
    'items: no cost in the result',
    t,
  );
  t = await go('#/inventory');
  ok(/4\s*at or below minimum/.test(t), 'inventory: the four at their Square alert, not the uncounted bag', t);
  ok(/60 items have no cost, so they count as \$0/.test(t), 'inventory: no cost beside the value');
  const row = n => p.locator('main table tr', { hasText: n }).first().innerText();
  ok(/not counted/.test(await row('Lantern tote bag')), 'inventory: blank in Square is "not counted"');
  const kinds = await p.evaluate(() => SSApp.state().inv[SSApp.state().site].filter(x => x.src === 'used').length);
  ok(
    kinds === 60 && (await p.locator('main td .chip', { hasText: /^Used$/ }).count()) === 60,
    'inventory: 60 say Used',
    kinds,
  );
  ok(
    !/Nothing to order|Nothing to suggest/.test(t) && /No vendor yet/.test(t),
    'inventory: the two at 0 are suggested',
    t,
  );
  await p.locator('main input[type=search]').fill('hobbit');
  ok((await p.locator('main tbody tr:visible').count()) === 1, 'inventory: search finds one title');
  await p.evaluate(() => SSApp.route());
  await p.waitForTimeout(400);
  ok((await p.locator('main tbody tr:visible').count()) === 1, 'inventory: a redraw keeps the search');
  await p.locator('main input[type=search]').fill('');
  t = await go('#/stock');
  ok(/60 items have no cost/.test(t), 'stock: no cost beside "Stock on hand is worth"', t);

  // ---------- the Homebase hours, and December's profit ----------
  await p.evaluate(() => {
    const s = SSApp.state();
    s.cashflow[s.site] = {
      days: { '2026-12-01': { total: 300, cash: 100, card: 200, tax: 15, at: '2026-12-01T20:00:00Z' } },
    };
  });
  const close = async () => {
    await p.evaluate(() => SSApp.daySales.showLast());
    await go('#/money');
    await p.locator('.cashprofit').first().waitFor({ timeout: 8000 });
    return p.locator('.cashprofit').first().innerText();
  };
  t = await close();
  ok(/Not in these numbers: any bills you haven’t logged/.test(t), 'money: no bills logged is said', t);
  await go('#/bringin');
  await drop('homebase-timesheets-december.csv');
  t = await tap('Save the hours');
  ok(!/already here/.test(t), 'hours: the first time says nothing about "already here"');
  await drop('homebase-timesheets-december.csv');
  t = await tap('Save the hours');
  ok(/All of these hours were already here\. Nothing is doubled/.test(t), 'hours: the same file again says so', t);
  t = await close();
  ok(
    /Taken off as an estimate: about \$3,858 pay for the hours you brought in, plus about \$\d+ payroll taxes\. Not in these numbers: any bills/.test(t),
    'money: takes the pay off as an estimate, and says so',
    t,
  );
  ok(await p.locator('.cashprofit a[href="#/expenses"]').count(), 'money: with the link to add it');
  ok(!(await p.evaluate(() => SSApp.state().exp.length)), 'money: no wages were added to the books');
  await p.evaluate(() => {
    const s = SSApp.state();
    s.exp.push({ id: 'p1', site: s.site, date: '2026-12-31', cat: 'Payroll', amt: 3900 });
  });
  t = await close();
  ok(!/Taken off as an estimate|Not in these numbers/.test(t), 'money: gone once December’s payroll is logged', t);

  ok(!errs.length, 'no script errors', errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
