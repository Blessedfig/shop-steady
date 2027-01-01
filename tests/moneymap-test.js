// Run: node tests/moneymap-test.js [screenshot folder]
// Where your money is (#/moneymap), My day (#/myday) and quick close (#/till), in the demo app with made-up numbers:
//   A. reading a bank's file: CSV and OFX, the same line never added twice, card and unreadable files refused
//   B. the owner's map: in, accounts, out; own transfers left out of the totals; sorting a line; typed moves count once
//   C. manager: only the stock money; staff: not this screen
//   D. extra sales: logged with a receipt, checked by someone else, paid only when the owner taps
//   E. quick close: off by default; leaves the set amount, one envelope; feeds the Safe log and the map; full count still there
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const B = require('../app/lib/bankfile.js');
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

// ---------- A. files ----------
const d = new Date(),
  pad = n => String(n).padStart(2, '0'),
  prev = new Date(d.getFullYear(), d.getMonth() - 1, 1),
  ym = prev.getFullYear() + '-' + pad(prev.getMonth() + 1),
  us = day => pad(prev.getMonth() + 1) + '/' + day + '/' + prev.getFullYear();
const CSV = [
  'Date,Description,Amount,Balance',
  us('03') + ',SHOPIFY PAYOUT 8812345678,1200.00,3200.00',
  us('05') + ',"FAIRE WHOLESALE, INC",-500.00,2700.00',
  us('06') + ',GUSTO PAYROLL,-300.00,2400.00',
  us('07') + ',ONLINE TRANSFER TO SAVINGS,-200.00,2200.00',
  us('08') + ',MYSTERY PLACE,-40.00,2160.00',
  us('08') + ',MYSTERY PLACE,-40.00,2120.00',
  us('09') + ',ODD SHOP,-75.00,2045.00',
].join('\n');
const SAVE = ['Date,Description,Debit,Credit', us('08') + ',ONLINE TRANSFER FROM CHECKING,,200.00'].join('\n');
const OFX =
  '<OFX><BANKACCTFROM><ACCTID>000111222<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST>' +
  '<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>' +
  ym.replace('-', '') +
  '03<TRNAMT>1200.00<FITID>1<NAME>SHOPIFY</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>2045.00<DTASOF>' +
  ym.replace('-', '') +
  '09</LEDGERBAL></OFX>';
const r = B.read(CSV);
ok(
  r.rows && r.rows.length === 7 && r.balance === 2045 && r.rows[0].amt === 1200,
  'CSV: 7 lines, signed, with the last balance',
);
ok(!/8812345678/.test(JSON.stringify(r)), 'CSV: long numbers in a description are masked');
const sv = B.read(SAVE);
ok(sv.rows && sv.rows[0].amt === 200, 'CSV with debit and credit columns');
const o = B.read(OFX);
ok(
  o.rows && o.rows.length === 1 && o.rows[0].amt === 1200 && o.balance === 2045 && o.last4 === '1222',
  'OFX: line, balance and last four',
);
ok(!!B.read('%PDF-1.4 x').error && !!B.read('hello').error, 'A PDF or a random file is refused in words');
ok(
  B.sort('FAIRE WHOLESALE', -5) === 'stock' && B.sort('SHOPIFY PAYOUT', 5) === 'sales',
  'Plain rules sort Faire as inventory and Shopify as sales',
);

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [
    [{ width: 390, height: 844 }, 'phone'],
    [{ width: 1280, height: 900 }, 'desktop'],
  ]) {
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block', deviceScaleFactor: 2 });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await ctx.newPage(),
      errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text());
    });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () => window.SSApp && SSApp.moneymap && SSApp.myday && document.querySelector('main .view'),
    );
    const go = async (tier, hash) => {
      await page.evaluate(
        x => {
          const A = window.SSApp;
          A.state().tier = x.tier;
          A.save(true);
          location.hash = x.hash;
          A.route();
        },
        { tier, hash },
      );
      await page.waitForTimeout(350);
    };
    const txt = () => page.locator('main').innerText();
    const shot = async n => OUT && page.screenshot({ path: path.join(OUT, n + '-' + tag + '.png'), fullPage: true });
    const clean = async what => {
      const s = await txt();
      ok(!/\bnull\b|NaN|undefined/.test(s), tag + ': ' + what + ' shows no null or NaN');
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(wide <= 1, tag + ': ' + what + ' fits the screen (' + wide + ')');
      return s;
    };

    // ---------- B. owner ----------
    await go('owner', '#/moneymap');
    await clean('the empty owner map');
    await shot('1-owner-empty');
    await page.getByRole('button', { name: 'Show an example' }).click();
    await page.waitForTimeout(200);
    ok(
      /made-up numbers\. Nothing here is saved/.test(await clean('the example')),
      tag + ': the example says it is one',
    );
    await shot('2-owner-example');
    await page.getByRole('button', { name: 'Back to my store' }).click();
    ok(await page.evaluate(() => !SSApp.moneymap.M().accts.length), tag + ': the example saved nothing');

    await page.evaluate(
      ([csv, save]) => {
        const A = SSApp,
          MM = A.moneymap,
          m = MM.M();
        A.state().cashflow = A.state().cashflow || {};
        delete (A.state().cashflow[A.state().site] || {}).bank;
        m.accts.push(
          { id: 'chk', t: 'Checking', use: 'spend', bal: null, tx: [] },
          { id: 'sav', t: 'Savings', use: 'save', bal: 900, at: A.isoDay(new Date()), tx: [] },
          { id: 'me', t: 'My own account', use: 'mine', bal: 50, at: A.isoDay(new Date()), tx: [] },
        );
        window.__n = [
          MM.takeFile(m.accts[0], SSBankFile.read(csv)),
          MM.takeFile(m.accts[0], SSBankFile.read(csv)),
          MM.takeFile(m.accts[1], SSBankFile.read(save)),
        ];
        A.save();
      },
      [CSV, SAVE],
    );
    ok((await page.evaluate(() => window.__n.join())) === '7,0,1', tag + ': loading the same file again adds nothing');
    const get = () =>
      page.evaluate(k => {
        const x = SSApp.moneymap.month(k);
        return {
          inn: x.inn,
          out: x.out,
          between: x.between.length,
          by: Object.fromEntries(x.outs.map(g => [g.k, g.amt])),
          bank: x.bank,
        };
      }, ym);
    let m = await get();
    ok(
      m.bank && m.inn === 1200 && m.out === 955 && m.between === 1,
      tag + ': $1,200 in, $955 out, the savings transfer left out (' + JSON.stringify(m) + ')',
    );
    ok(m.by.stock === 500 && m.by.payroll === 300, tag + ': inventory and staff pay sorted by themselves');
    const paid = await page.evaluate(k => {
      const MM = SSApp.moneymap,
        bal = MM.M().accts[0].bal;
      const v = MM.addMove({ d: k + '-09', amt: 75, from: 'chk', to: 'out:you', note: '' });
      const x = MM.month(k).outs.find(g => g.k === 'you').amt,
        out = MM.month(k).out;
      const t = MM.addMove({ d: SSApp.isoDay(new Date()), amt: 100, from: 'chk', to: 'me', note: '' });
      const after = MM.M().accts[0].bal;
      MM.dropMove(t);
      const back = MM.M().accts[0].bal;
      MM.dropMove(v);
      return { x, out, moved: bal - after, back: back === bal };
    }, ym);
    ok(paid.x === 75 && paid.out === 955, tag + ': a typed move that is also in the file counts once');
    ok(paid.moved >= 100 && paid.back, tag + ': a new move changes the balance, and removing it puts it back');
    await go('owner', '#/moneymap');
    await page.getByLabel('Month', { exact: true }).selectOption(ym);
    await page.waitForTimeout(250);
    let s = await clean('the loaded map');
    ok(
      /not sorted yet/i.test(s) && (await page.locator('svg.mmap').count()) === 1,
      tag + ': the map draws and says what is not sorted',
    );
    await page.locator('.mreason > summary', { hasText: 'Not sorted yet' }).click();
    await page
      .getByLabel(/What was this\? MYSTERY/)
      .first()
      .selectOption('bills');
    await page.waitForTimeout(250);
    m = await get();
    ok(m.by.bills === 80, tag + ': sorting one line sorts the other with the same wording');
    await shot('3-owner-map');
    const shared = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].bank);
    ok(shared === 2045, tag + ': Can I pay my bills? starts from the same balance (' + shared + ')');
    ok(/Free to use/.test(s) && /cushion/.test(s), tag + ': free to use, with the cushion named');

    // stock money
    await page.locator('#mm-stock input[type=range]').evaluate(e => {
      e.value = 500;
      e.dispatchEvent(new Event('input'));
      e.dispatchEvent(new Event('change'));
    });
    await page.waitForTimeout(200);

    // ---------- C. manager and staff ----------
    await go('manager', '#/moneymap');
    s = await clean('the manager view');
    ok(
      /Your stock money/.test(s) && /of \$500 used/.test(s) && !/Checking|Paid to you|Free to use/.test(s),
      tag + ': the manager sees the stock money and none of the accounts',
    );
    await shot('4-manager');
    await go('manager', '#/buybudget');
    ok(/The owner set \$500/.test(await txt()), tag + ': Buying budget shows the owner’s limit');
    await go('staff', '#/moneymap');
    ok(!/Checking|stock money/i.test(await txt()), tag + ': staff can’t see it');

    // ---------- D. extra sales ----------
    await go('staff', '#/myday');
    s = await clean('My day');
    ok(/hasn’t set a cut/.test(s), tag + ': no cut is promised until the owner sets one');
    await go('owner', '#/myday');
    await page.getByLabel('Their cut, percent').evaluate(e => {
      e.value = 10;
      e.dispatchEvent(new Event('input'));
    });
    s = await clean('the owner’s cut rule');
    ok(
      /They get \$2\.00/.test(s) && /You keep/.test(s) && /Break-even/.test(s),
      tag + ': the slider shows what a cut costs',
    );
    await page.getByRole('button', { name: 'Switch it on' }).click();
    await shot('5-owner-cut');
    await go('staff', '#/myday');
    const log = async (add, amt, rec) => {
      const f = page.locator('main details', { hasText: 'Log an extra sale' }).first();
      if (!(await f.evaluate(e => e.open))) await f.locator('summary').click();
      await page.getByLabel('You added', { exact: true }).fill(add);
      await page.getByLabel(/Price of what you added/).fill(amt);
      await page.getByLabel('Receipt number').fill(rec);
      await page.getByRole('button', { name: 'Log it' }).click();
      await page.waitForTimeout(200);
    };
    await log('gift book', '20', '#1042');
    await log('gift book', '20', '1042');
    ok(
      (await page.evaluate(() => SSApp.state().quests.extra.length)) === 1,
      tag + ': the same receipt can’t be logged twice',
    );
    s = await clean('My day with a sale');
    ok(
      /\$20\.00 extra/.test(s) && /Waiting for a check/.test(s) && /Your cut: \$2\.00/.test(s),
      tag + ': staff see the extra, and a cut that waits for a check',
    );
    await shot('6-staff-day');
    await page.evaluate(() => {
      const x = SSApp.state().quests.extra[0],
        t = SSApp.state().shifts.team[SSApp.state().site].find(p => p.tier === 'staff');
      x.pid = t.id;
      x.by = t.n;
      x.d = SSApp.addDays(SSApp.isoDay(new Date()), -8);
      x.at = new Date().toISOString();
      SSApp.save();
    });
    const bon = () =>
      page.evaluate(() => ((SSApp.state().payroll || {}).bonuses || []).filter(b => /^cut:/.test(b.src)).length);
    await go('manager', '#/myday');
    await page.getByRole('button', { name: 'On the receipt' }).click();
    await page.waitForTimeout(200);
    ok((await bon()) === 0, tag + ': a manager’s check pays nothing');
    await go('owner', '#/myday');
    await page.getByRole('button', { name: /^OK \$/ }).click();
    await page.waitForTimeout(200);
    ok((await bon()) === 1, tag + ': the owner’s tap puts it on the pay run');
    const ot = await page.evaluate(() => [SSApp.myday.overtimePart(45, 45 * 60), SSApp.myday.overtimePart(45, 2400)]);
    ok(ot[0] === 2.5 && ot[1] === 0, tag + ': 45 hours and a $45 cut owe $2.50 more overtime; 40 hours owe none');

    // ---------- E. quick close ----------
    await page.evaluate(() => {
      const A = SSApp;
      A.state().till = { sites: { [A.state().site]: { sessions: [], seeded: true } }, trained: {} };
      A.state().safe = {};
      A.save();
    });
    await go('manager', '#/till');
    ok(
      /Count the drawer in/.test(await txt()) && !(await page.locator('.quickclose').count()),
      tag + ': full counts until someone switches it',
    );
    await page.locator('.quickoffer summary').click();
    await page.getByRole('button', { name: 'Use quick close' }).click();
    await page.waitForTimeout(250);
    s = await clean('quick close');
    ok(/Leave \$100\.00 in the drawer/.test(s) && !/Count the drawer in\b/.test(s), tag + ': quick close, no count-in');
    await shot('7-quick-close');
    await page.locator('.qenv').fill('150');
    await page.getByLabel('Cash sales on the register ($)').fill('180');
    ok(
      (await page.locator('.quicksay').innerText()).trim() === '',
      tag + ': no live over/short while counting (security rule)',
    );
    const shut = page.getByRole('button', { name: 'Drawer closed and locked' });
    await shut.click();
    await shut.click();
    const n = () =>
      page.evaluate(() => SSApp.state().till.sites[SSApp.state().site].sessions.filter(x => x.closeAt).length);
    ok((await n()) === 0, tag + ': off by more than the limit needs a second look and a note');
    await page.locator('.qenv').fill('180');
    await page.locator('input[name=qfloat]').fill('100');
    await shut.click();
    await page.waitForTimeout(300);
    ok((await n()) === 1 && /Balanced/.test(await txt()), tag + ': closed, balanced');
    const x = await page.evaluate(() => SSApp.state().till.sites[SSApp.state().site].sessions[0]);
    ok(x.left === 100 && x.toSafe === 180 && x.diff === 0 && x.quick, tag + ': $100 stays, $180 in the envelope');
    await go('owner', '#/safe');
    ok(/Should be in the safe: \$180\.00/.test(await clean('the Safe log')), tag + ': the envelope is in the Safe log');
    await go('owner', '#/moneymap');
    s = await txt();
    ok(/Cash not in the bank yet: \$180/.test(s), tag + ': and on the map as cash not in the bank');
    await page.getByRole('button', { name: 'I deposited it' }).click();
    await page.waitForTimeout(250);
    ok(/Cash not in the bank yet: \$0/.test(await txt()), tag + ': depositing it empties the safe and logs the move');
    ok(
      await page.evaluate(() => SSApp.moneymap.M().accts[0].bal === 2225 && SSApp.tillTrail().waiting === 0),
      tag + ': the bank went up by $180',
    );
    await go('manager', '#/till');
    await page.locator('details', { hasText: 'Closing again today' }).first().locator('summary').first().click();
    await page.locator('.quickclose details', { hasText: 'When a full count' }).locator('summary').click();
    await page.getByRole('button', { name: 'Do a full count instead' }).click();
    await page.waitForTimeout(300);
    ok(/Count the drawer out/.test(await txt()), tag + ': a full count is one tap away');

    ok(!errs.length, tag + ': no errors on the page ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
