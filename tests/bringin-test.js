// Run: node tests/bringin-test.js [screenshot folder]
// Bring in your old system (app/bringin.js, app/lib/bringin-read.js). All names and numbers are made up.
// Homebase, Square and Owner don't publish their exact file layouts, so the files here follow the columns their help
// pages name, plus awkward versions (title lines, grouped names, totals rows).
//   A. the reader: each kind is recognised and read right, private columns never come through
//   B. the screen: saved where it belongs, a second time adds nothing, Undo takes it back
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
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
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const is = (got, want, m) =>
  ok(
    JSON.stringify(got) === JSON.stringify(want),
    m + (JSON.stringify(got) === JSON.stringify(want) ? '' : ': got ' + JSON.stringify(got)),
  );

// ---------- the files ----------
const HOMEBASE = `Pine Street Books
Timesheets,12/01/2026 to 12/14/2026

Name,Date,Role,Wage Rate,Clock In,Clock Out,Unpaid Breaks,Scheduled Hours,Actual Hours,OT Hours,Estimated Wages
Dana Fields,12/01/2026,Shift Lead,$15.50,9:00 AM,5:30 PM,0.5,8,8.00,0,$124.00
,12/02/2026,Shift Lead,$15.50,9:00 AM,1:15 PM,0,4,4.25,0,$65.88
Totals for Dana Fields,,,,,,,12,12.25,0,$189.88
"Moss, Eli",12/03/2026,Bookseller,$6.50,2:00 PM,6:00 PM,0,4,4.00,0,$26.00
Ana Reyes,10/02/2026,Bookseller,"$45,000/yr",2:00 PM,6:00 PM,0,4,4.00,0,$0.00
Totals,,,,,,,20,20.25,0,$215.88`;
const TEAM = `First Name,Last Name,Email,Phone,Job Title,Hourly Rate,Date of Birth,SSN
Dana,Fields,dana@example.com,555-0101,Shift Lead,15.50,1/2/1999,000-00-0000
Eli,Moss,,555-0102,Bookseller,12,3/4/2001,000-00-0001`;
const ITEMS = `Token,Item Name,Variation Name,SKU,GTIN,Category,Default Vendor Name,Price,Default Unit Cost,Current Quantity Pine Street,Tax - Sales Tax (5.5%)
A1,Fig Candle,Small,FC-S,,Candles,Glow Co,12.00,5.00,7,Y
A2,Fig Candle,Large,FC-L,,Candles,Glow Co,20.00,9.00,-2,Y
A3,The Made-Up Book,Regular,,9780306406157,Books,,18.99,,3,Y
A4,Mystery Mug,Regular,MUG,,Gifts,,variable,,1,Y`;
const SHOPIFY_ITEMS = `Handle,Title,Vendor,Type,Option1 Name,Option1 Value,Variant SKU,Variant Inventory Qty,Variant Price,Variant Taxable,Variant Barcode,Image Src,Cost per item
tote,Canvas Tote,Fig,Bags,Color,Green,T-G,4,15.00,true,,a.png,6
tote,,,,,Red,T-R,2,15.00,false,,b.png,6
tote,,,,,,,,,,,c.png,`;
const CUSTOMERS = `First Name,Surname,Email Address,Email Subscription Status,Phone Number,Street Address 1,Birthday,Memo
Rosa,Lind,rosa@example.com,subscribed,555-0110,1 Main St,1/1/1990,Likes mysteries
,,nobody@example.com,subscribed,,,,`;
const OWNER_GUESTS = `Name,Email,Phone,Created,Last Order On,Following Email,Following SMS,Points Used,Points Remaining
Tom Birch,tom@example.com,555-0111,2026-01-02,2026-11-02,true,true,10,120`;
const SQUARE_SALES = `Date,Time,Time Zone,Gross Sales,Discounts,Net Sales,Tax,Tip,Total Collected,Card,Cash,Transaction ID
12/01/2026,10:02:00,Central,$20.00,$0.00,$20.00,$1.10,$0.00,$21.10,$21.10,$0.00,x1
12/01/2026,11:02:00,Central,$10.00,$0.00,$10.00,$0.55,$1.00,$11.55,$0.00,$11.55,x2
12/02/2026,11:02:00,Central,($5.00),$0.00,($5.00),($0.28),$0.00,($5.28),($5.28),$0.00,x3`;
const SHOPIFY_ORDERS = `Name,Email,Financial Status,Paid at,Subtotal,Shipping,Taxes,Total,Created at,Lineitem quantity,Lineitem name,Refunded Amount
#1001,a@example.com,paid,2026-03-01 23:30:00 -0600,20.00,0.00,1.10,21.10,2026-03-01 23:30:00 -0600,1,Book,0.00
#1001,a@example.com,,,,,,,2026-03-01 23:30:00 -0600,1,Pen,
#1002,b@example.com,voided,,9.00,0.00,0.50,9.50,2026-03-01 09:00:00 -0600,1,Pen,0.00`;

// ---------- A. the reader ----------
global.window = {};
require('../app/lib/bringin-read.js');
const R = global.window.SSBringRead,
  T = '2026-12-27';
{
  is(
    ['12/1/2026', '2026-12-01 09:00', 'Tue, Dec 1, 2026', '12/01/26', 'Dec 1', '2/30/2026'].map(R.dateOf),
    ['2026-12-01', '2026-12-01', '2026-12-01', '2026-12-01', null, null],
    'A. days',
  );
  is(
    ['9:05 AM', '12:00 am', '12:30PM', '9a', '17:45', '2026-12-01 09:02 PM', '25:00', 'n/a'].map(R.timeOf),
    ['09:05', '00:00', '12:30', '09:00', '17:45', '21:02', null, null],
    'A. times',
  );
  is(['$1,204.50', '($5.00)', '-3', '', 'free'].map(R.numOf), [1204.5, -5, -3, null, null], 'A. money');
  is(['7.5', '7:30', '7h 30m'].map(R.hoursOf), [7.5, 7.5, 7.5], 'A. hours');

  let s = R.read(HOMEBASE, 'timesheets.csv', T),
    c = R.cards(s);
  is(s.kind, 'hours', 'A. a timesheet under a title line is hours worked');
  is(
    c.cards.map(x => [x.n, x.date, x.h]),
    [
      ['Dana Fields', '2026-12-01', 8],
      ['Dana Fields', '2026-12-02', 4.25],
      ['Eli Moss', '2026-12-03', 4],
      ['Ana Reyes', '2026-10-02', 4],
    ],
    'A. blank names carry down, "Last, First" turns round, totals rows are not hours',
  );
  is(
    c.cards.map(x => x.rate),
    [15.5, 15.5, 6.5, null],
    'A. a yearly salary is not an hourly rate',
  );
  is(
    R.cards(R.read('Name,Clock In,Clock Out,Unpaid Break\nJo Day,12/5/2026 10:00 PM,12/6/2026 2:30 AM,0.5', 'x.csv', T))
      .cards[0].h,
    4,
    'A. hours past midnight, less the unpaid break',
  );
  is(
    R.read('Employee,Date,Start,End\nJo Day,12/29/2026,9:00 AM,1:00 PM', 'x.csv', T).kind,
    'shifts',
    'A. days still to come are shifts',
  );

  s = R.read(TEAM, 'team-members-2026-12-27.csv', T);
  is(
    [s.kind, s.dropped],
    ['team', ['Date of Birth', 'SSN']],
    'A. a team file, with birth dates and SSNs named as left out',
  );
  ok(!/000-00|1999/.test(JSON.stringify(s)), 'A. the private values are not kept anywhere');
  is(
    R.team(s).people.map(p => [p.n, p.email, p.role, p.rate]),
    [
      ['Dana Fields', 'dana@example.com', 'Shift Lead', 15.5],
      ['Eli Moss', '', 'Bookseller', 12],
    ],
    'A. names, jobs and pay',
  );

  s = R.read(ITEMS, 'catalog.csv', T);
  is(s.kind, 'items', 'A. an item library');
  is(
    R.items(s).items.map(x => [x.t, x.have, x.price, x.code]),
    [
      ['Fig Candle (Small)', 7, 12, ''],
      ['Fig Candle (Large)', 0, 20, ''],
      ['The Made-Up Book', 3, 18.99, '9780306406157'],
      ['Mystery Mug', 1, null, ''],
    ],
    'A. sizes, counts, prices and barcodes',
  );
  s = R.read(SHOPIFY_ITEMS, 'products_export.csv', T);
  is(
    R.items(s).items.map(x => [x.t, x.sku, x.tax]),
    [
      ['Canvas Tote (Green)', 'T-G', undefined],
      ['Canvas Tote (Red)', 'T-R', false],
    ],
    'A. a product file that names each product once; extra photo rows are not items',
  );

  s = R.read(CUSTOMERS, 'export.csv', T);
  const cu = R.customers(s);
  is([s.kind, cu.count, cu.nameless], ['customers', 1, 1], 'A. a customer file');
  ok(
    /rosa@example\.com/.test(cu.csv) && !/subscribed|Main St|1990/.test(cu.csv),
    'A. the email is kept; the sign-up status, street and birthday are not',
  );
  s = R.read(OWNER_GUESTS, 'guests.csv', T);
  ok(
    s.kind === 'customers' &&
      /tom@example\.com/.test(R.customers(s).csv) &&
      /Points at the old system: 120/.test(R.customers(s).csv),
    'A. an Owner guest list, points kept as a note',
  );

  s = R.read(SQUARE_SALES, 'transactions.csv', T);
  let x = R.sales(s);
  is([s.kind, x.days, x.net], ['sales', ['2026-12-01', '2026-12-02'], 25], 'A. sales add up by day, refunds come off');
  is(
    x.csv.split('\n')[1],
    '"2026-12-01","30.00","1.65","1.00","11.55","21.10"',
    'A. net, tax, tips, cash and card for the day',
  );
  s = R.read(SHOPIFY_ORDERS, 'orders_export.csv', T);
  x = R.sales(s);
  is(
    [s.kind, x.days, x.net, x.skipped],
    ['sales', ['2026-03-01'], 20, 1],
    'A. an order with two items counts once, on the store’s own day; a voided one does not count',
  );

  ok(
    /Excel/.test(R.read('PK\u0003\u0004zzz', 'a.xlsx', T).err) &&
      R.read('hello', 'a.txt', T).err &&
      R.read('', 'a.csv', T).err,
    'A. an Excel file, a stray file and an empty one say what to do',
  );
}
delete global.window;

// ---------- B. the screen ----------
(async () => {
  const b = await chromium.launch();
  for (const [tag, viewport] of [
    ['phone', { width: 390, height: 844 }],
    ['desktop', { width: 1280, height: 900 }],
  ]) {
    const ctx = await b.newContext({
      viewport,
      deviceScaleFactor: OUT ? 2 : 1,
      serviceWorkers: 'block',
      timezoneId: 'America/Chicago',
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    await ctx.route('https://shop.test/**', r => {
      let p = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const p = await ctx.newPage(),
      errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-12-27T16:00:00Z') });
    await p.clock.resume();
    await p.goto(APP + '?demo');
    await p.waitForFunction(() => window.SSApp && SSApp.VIEWS && SSApp.VIEWS.bringin, null, { timeout: 15000 });
    await p.waitForTimeout(500);
    const main = () => p.locator('main').innerText();
    const go = async (hash, tier) => {
      await p.evaluate(
        o => {
          SSApp.state().tier = o.tier;
          SSApp.save(true);
          if (location.hash === o.hash) SSApp.route();
          else location.hash = o.hash;
        },
        { hash, tier: tier || 'owner' },
      );
      await p.waitForTimeout(450);
      return main();
    };
    const drop = async (name, text) => {
      await p.setInputFiles('main input[type=file]', { name, mimeType: 'text/csv', buffer: Buffer.from(text) });
      await p.waitForTimeout(300);
      return main();
    };
    const tap = async t => {
      await p.locator('main button', { hasText: t }).first().click();
      await p.waitForTimeout(450);
      return main();
    };
    const names = () => p.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].map(x => x.n));
    const shot = async n => OUT && p.screenshot({ path: path.join(OUT, n + '-' + tag + '.png'), fullPage: true });

    let t = await go('#/bringin', 'manager');
    ok(!(await p.locator('main input[type=file]').count()), tag + ' B. a manager can’t bring in a file');
    t = await go('#/bringin');
    ok(
      /Homebase/.test(t) && !/Square ·/.test(t.replace(/from Homebase, Square[^\n]*/g, '')),
      tag + ' B. a Shopify store is not shown Square’s steps',
    );
    t = await drop('timesheets.csv', HOMEBASE);
    ok(
      /sample store/.test(t) && !(await p.locator('main button', { hasText: 'Save the hours' }).count()),
      tag + ' B. the sample store shows the preview and saves nothing',
    );

    // A real store, not signed in to a server (the screen's own saving is what is tested here).
    await p.evaluate(() => (SSApp.demo = false));
    await go('#/bringin');
    t = await drop('timesheets.csv', HOMEBASE);
    await shot('bringin-hours');
    ok(
      /20\.25|20h 15m|20 h/.test(t) && /Eli Moss/.test(t),
      tag + ' B. hours: the total and the people are shown first',
    );
    is(
      await p.locator('.bringperson input:checked').count(),
      2,
      tag + ' B. someone not seen for two months is not ticked',
    );
    ok(/below \$7\.25/.test(t), tag + ' B. pay under the minimum is pointed out');
    const punched = () => p.evaluate(() => SSApp.state().shifts.punches[SSApp.state().site].length);
    const before = await names(),
      cards = await punched();
    t = await tap('Save the hours');
    await shot('bringin-done');
    ok(
      /Done\./.test(t) && (await names()).includes('Dana Fields') && !(await names()).includes('Ana Reyes'),
      tag + ' B. the ticked people join the team',
    );
    const who = await p.evaluate(() => {
      const s = SSApp.state(),
        f = n => s.shifts.team[s.site].find(x => x.n === n);
      return {
        tier: f('Dana Fields').tier,
        rate: s.pay.people[f('Dana Fields').id].rate,
        eli: s.pay.people[f('Eli Moss').id].rate,
        shown: 'rate' in f('Dana Fields'),
        old: s.pay.oldHours[s.site]['dana fields'].d,
      };
    });
    is(
      who,
      { tier: 'staff', rate: 15.5, eli: 0, shown: false, old: { '2026-12-01': 8, '2026-12-02': 4.25 } },
      tag + ' B. staff level, pay in the private area only, days kept',
    );
    is(await punched(), cards, tag + ' B. old hours never become time punches');
    await drop('timesheets.csv', HOMEBASE);
    await tap('Save the hours');
    is(
      await p.evaluate(() => SSApp.state().pay.oldHours[SSApp.state().site]['dana fields'].d['2026-12-01']),
      8,
      tag + ' B. the same file twice does not double the hours',
    );
    await tap('Undo');
    ok(
      !!(await p.evaluate(() => SSApp.state().pay.oldHours[SSApp.state().site]['dana fields'])),
      tag + ' B. undoing the second time keeps the first',
    );

    await drop('team.csv', TEAM + '\nNew,Person,new@example.com,,Clerk,13');
    t = await main();
    ok(
      /1 person to add/.test(t) && /2 already here/.test(t),
      tag + ' B. people already on the team are not added again',
    );
    await tap('Add them to the team');
    await tap('Undo');
    is((await names()).length, before.length + 2, tag + ' B. Undo takes back only what that file added');

    await drop(
      'schedule.csv',
      'Employee,Date,Start,End\nDana Fields,12/29/2026,9:00 AM,1:00 PM\nEli Moss,12/30/2026,1:00 PM,5:00 PM',
    );
    t = await tap('Put them on the schedule');
    ok(/2 shifts on the schedule/.test(t), tag + ' B. coming shifts go on the schedule');
    is(
      await p.evaluate(() =>
        SSApp.state()
          .shifts.sched[SSApp.state().site].filter(x => x.who === 'Dana Fields')
          .map(x => [x.date, x.start, x.end]),
      ),
      [['2026-12-29', '09:00', '13:00']],
      tag + ' B. right day and times',
    );

    t = await drop('catalog.csv', ITEMS);
    ok(
      /come in from Shopify by themselves/.test(t) &&
        !(await p.locator('main button', { hasText: 'Add to Inventory' }).count()),
      tag + ' B. a Shopify store’s items are not doubled',
    );
    await p.evaluate(() => {
      const s = SSApp.state();
      s.register = s.register || {};
      SSApp.usesShopify = () => false;
      s.inv[s.site] = [];
    });
    await go('#/bringin');
    await drop('catalog.csv', ITEMS.replace('FC-S,,', 'FC-S,012345678905,'));
    t = await main();
    await shot('bringin-items');
    ok(
      /3 items to add/.test(t) && /count below zero/.test(t) && /with no price/.test(t),
      tag + ' B. items: what was found, and what to look at',
    );
    await tap('Add to Inventory');
    is(
      await p.evaluate(() => SSApp.state().inv[SSApp.state().site].map(x => [x.sku || x.isbn, x.have, x.cost])),
      [
        ['FC-S', 7, 5],
        ['FC-L', 0, 9],
        ['9780306406157', 3, null],
      ],
      tag + ' B. in Inventory, a book by its ISBN',
    );
    t = await drop('catalog.csv', ITEMS);
    is(
      await p.evaluate(() => {
        const l = SSApp.state().inv[SSApp.state().site];
        return l.map(x => x.barcode || '').join('|');
      }),
      '012345678905||',
      tag + ' B. a plain barcode is kept for scanning',
    );
    ok(/already in Inventory/.test(t), tag + ' B. the same items again add nothing');

    await drop('customers.csv', CUSTOMERS);
    t = await tap('Bring them in');
    ok(/1 new, 0 updated/.test(t), tag + ' B. customers come in');
    const rosa = () =>
      p.evaluate(() =>
        (SSApp.state().people.customers[SSApp.state().site] || [])
          .filter(c => c.n === 'Rosa Lind')
          .map(c => [c.email, c.consent]),
      );
    is(await rosa(), [['rosa@example.com', false]], tag + ' B. nobody is signed up for news');
    await tap('Undo');
    is(await rosa(), [], tag + ' B. Undo removes the new customer');

    t = await drop('mystery.csv', 'Who,Thing\nPat Lake,555-0199\nLee Oak,555-0198');
    ok(/What is in this file/.test(t), tag + ' B. an unknown list asks what it is');

    await drop('transactions.csv', SQUARE_SALES);
    ok(/More refunds than sales on/.test(await main()), tag + ' B. a day of refunds only is pointed out');
    await tap('Check the days');
    await p.waitForTimeout(900);
    is(await p.evaluate(() => location.hash), '#/sales/import', tag + ' B. sales go to Today’s sales to be checked');
    ok(
      /1 day, \$30\.00/.test(await main()) && /2026-12-01/.test(await p.locator('#salesimport textarea').inputValue()),
      tag + ' B. with the days already filled in',
    );
    await shot('bringin-sales');

    is(errs, [], tag + ' B. no script errors');
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
