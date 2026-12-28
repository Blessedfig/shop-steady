// w23 (anchor 12 owners a01, a03, a04, a05, a06): one story for the owner's money.
//   1. a short month says why in Money's headline (all of the month's rent, the biggest payee) + "This week alone"
//   2. Add expense: "Due on <date>" saves a supplier bill on Bills and accounts, not spent
//   3. a new supplier bill shows what you owe, due and Net first; "I paid this ›" is folded
//   4. Weekly: "after bills due" next to Left over
//   5. Weekly: hourly people with no hours are said on Left over itself, with "Type their hours ›"
//   6. developer text (invite, Plaid, backups) only under Finish setup > For whoever set up your app
//   7. Ask: "lock the tablet for the counter" → Store mode; "how much should I set aside for taxes" → the number
// Run: node tests/owner2-w23-test.js [screenshot folder]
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
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      location.hash = '#/x';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(wait || 700);
  };
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && document.querySelector('main .view') && SSApp.VIEWS.bills && SSApp.VIEWS.week && SSApp.billAdd && SSApp.weekLeft && window.SSJune,
    null,
    { timeout: 30000 },
  );
  // a month of typed sales ($100 a day), December's rent and one big supplier; no pay, no other bills
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.tier = 'owner';
    S.setup = S.setup || {};
    S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none' }); // no sample register sales: only the typed days
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = S.cashflow[site] || {};
    S.cashflow[site].days = {};
    S.cashflow[site].accounts = [];
    S.cashflow[site].bills = [];
    for (let d = 1; d <= 24; d++) S.cashflow[site].days['2026-12-' + String(d).padStart(2, '0')] = { total: 105.5, tax: 5.5 };
    S.exp = (S.exp || []).filter(x => x.site !== site);
    S.exp.push(
      { id: 'w23r', site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 2200, payee: 'Landlord', note: '' },
      { id: 'w23s', site, date: '2026-12-03', cat: 'Inventory purchases', amt: 1346.8, payee: 'Sysco', note: '' },
    );
    S.shifts.punches[site] = [];
    S.shifts.sched[site] = [];
    S.shifts.team[site] = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
    S.pay = { people: {} };
    SSApp.save(true);
  });

  // ---------- 1. Money headline ----------
  await go('#/money', 1500);
  const hd = await page.locator('main .head .headline').innerText();
  ok(/short so far this month \(Dec 1–24\)[^:]*: all of December's rent \(\$2,200\) is counted, and \$1,346\.80 for Sysco/.test(hd), '1. the reason is in the headline: ' + hd.replace(/\s+/g, ' ').slice(0, 200));
  // fixw35: the week's figure is the Weekly summary's own top figure, under How we got this; the button opens that week
  const wf = await page.evaluate(() => SSApp.weekFree());
  const wTxt = (wf.v < 0 ? '−' : '') + '$' + Math.round(Math.abs(wf.v)).toLocaleString('en-US');
  const hw = (await page.locator('main .head .headline .headwk').textContent()).replace(/\s+/g, ' ');
  ok(hw.includes(' ' + wf.span + ': ' + wTxt + ', the Weekly summary') && (await page.locator('main .head .headline a.act').innerText()) === 'Weekly summary ›' && (await page.locator('main .head .headline a.act').getAttribute('href')) === '#/week/' + wf.wk, '1. "' + hw + '" and Weekly summary › opens that week');
  await shot('w23-money');

  // ---------- 2. Add expense: Due on ----------
  await go('#/expenses');
  const n0 = await page.evaluate(() => SSApp.state().exp.length);
  ok((await page.locator('main .paidwhen input[value=paid]').isChecked()) && (await page.locator('main .paidwhen input[name=due]').isHidden()), '2. "Paid already" is picked; the due date waits');
  await page.fill('main form input[name=amt]', '842.60');
  await page.fill('main form input[name=payee]', 'Book supplier');
  await page.selectOption('main form select[name=cat]', 'Inventory purchases');
  await page.check('main .paidwhen input[value=due]');
  await page.fill('main .paidwhen input[name=due]', '2027-01-07');
  await page.click('main form button[type=submit]');
  await page.waitForTimeout(600);
  const bill = await page.evaluate(() => {
    const S = SSApp.state();
    return { n: S.exp.length, a: S.cashflow[S.site].accounts.find(x => x.name === 'Book supplier') };
  });
  ok(bill.n === n0 && bill.a && bill.a.kind === 'vendor' && bill.a.balance === 842.6 && bill.a.due === '2027-01-07' && bill.a.cat === 'Inventory purchases', '2. "Due on" saved a supplier bill, not an expense');
  ok((await page.locator('main .billsaved a[href="#/bills"]').count()) === 1, '2. ...with a link to Bills and accounts: ' + (await page.locator('main .billsaved').innerText()));

  // ---------- 3. a new supplier bill: owe/due/Net first, "I paid this" folded ----------
  await go('#/bills');
  const card = page.locator('main details.billacct', { hasText: 'Book supplier' });
  await card.evaluate(d => (d.open = true));
  const order = await card.evaluate(d => {
    const t = d.querySelector('.termsbox'),
      f = d.querySelector('details.paidfold');
    return { both: !!t && !!f, first: t && f ? !!(t.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) : false, inFold: !!(f && f.querySelector('form.billpaid')), closed: f && !f.open };
  });
  ok(order.both && order.first && order.inFold && order.closed, '3. Amount you owe them comes first; "I paid this ›" is folded under it');
  await shot('w23-bill');

  // ---------- 4. Weekly: after bills due ----------
  // fixw31 (a01): only bills due in the next 7 days count here, so the bill is due Dec 30 for this check
  const due0 = await page.evaluate(() => { const a = SSApp.state().cashflow[SSApp.state().site].accounts.find(x => x.name === 'Book supplier'), d = a.due; a.due = '2026-12-30'; SSApp.save(true); return d; });
  await go('#/week/2026-12-20', 1500);
  // fixw35: "after bills due" is part of the one top figure (Free to spend), the step under How we got this
  const ab = (await page.locator('main .weekfree').first().textContent()).replace(/\s+/g, ' ');
  await page.evaluate(d => { SSApp.state().cashflow[SSApp.state().site].accounts.find(x => x.name === 'Book supplier').due = d; SSApp.save(true); }, due0);
  ok(/^Free to spend: −?\$[\d,]+ this week so far \(Dec 20–24\), after bills due by Dec 31/.test(ab) && /− bills due by Dec 31 \$842\.60/.test(ab) && !(await page.locator('main .afterbills').count()), '4. after bills due in the top figure: "' + ab.slice(0, 220) + '"');

  // ---------- 5. Weekly: hourly people with no hours ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.team[S.site].push({ id: 'w23p', n: 'Robin', tier: 'staff' });
    S.pay.people.w23p = { rate: 15 };
    SSApp.save(true);
  });
  await go('#/week/2026-12-20', 1500);
  const nh = page.locator('main .nohrsleft');
  ok((await nh.count()) === 1 && /pay for Robin/.test(await nh.innerText()) && (await nh.locator('a', { hasText: 'Type their hours ›' }).count()) === 1, '5. on Left over itself: "' + ((await nh.count()) ? await nh.innerText() : '') + '"');
  await nh.locator('a').click();
  await page.waitForTimeout(300);
  ok(await page.locator('main details.weekhrsbox').evaluate(d => d.open), '5. Type their hours opens the hours boxes');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site].push({ id: 'w23q', pid: 'w23p', who: 'Robin', in: '2026-12-10T15:00:00.000Z', out: '2026-12-10T20:00:00.000Z', brk: 0, via: 'phone' });
    SSApp.save(true);
  });
  await go('#/week/2026-12-20', 1500);
  // fixw37 (a05): in the week still going it says "not clocked in yet"
  ok(/⚠ (pay missing for 1 person \(Robin\): not in Left over|Not clocked in yet this week: Robin\. Their pay is not in Left over)/.test(await page.locator('main .nohrsleft').innerText()), '5. once they have worked here: the ⚠ line in bold');
  await shot('w23-weekly');

  // ---------- 6. developer text only under Finish setup ----------
  await go('#/logins');
  const inv = await page.evaluate(() => {
    const cd = SSApp.inviteTrouble('pat@example.com', 'Pat Lee');
    return { t: cd.innerText, det: cd.querySelectorAll('details').length };
  });
  ok(!inv.det && !/function|Authentication|supabase/i.test(inv.t), '6. the invite card has no server words and no fold');
  await go('#/bills');
  ok(!/Plaid|Liabilities|production/.test(await main()), '6. Bills and accounts has no Plaid text');
  await go('#/golive', 1200);
  const fold = await page.locator('main details.techfold').evaluate(e => {
    e.querySelectorAll('details').forEach(d => (d.open = true));
    e.open = true;
    return e.innerText;
  });
  ok(/invite-member function/.test(fold) && /Plaid/.test(fold) && /Nightly backups/.test(fold), '6. Finish setup > For whoever set up your app holds the invite, bank link and backup notes');

  // ---------- 7. Ask ----------
  const ask = q => page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1] && a[1].href]) })), q);
  for (const q of ['lock the tablet for the counter', "how do I lock the tablet so staff can't see the money"]) {
    const r = await ask(q);
    ok(/Store mode/.test(r.t) && r.acts.some(a => a[1] === '#/kiosk'), '7. "' + q + '" → Store mode');
  }
  const r7 = await ask('how much should I set aside for taxes');
  const o = await page.evaluate(() => SSApp.daySales.taxOwed().then(o => ({ known: o.known && !o.st.unknown, left: o.left })));
  const m$ = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ok(r7.acts.some(a => a[1] === '#/money') && (o.known ? r7.t.startsWith('Set aside about ' + m$(o.left) + ' for tax.') : /Money works out/.test(r7.t)), '7. set aside → ' + r7.t.split('\n')[0]);
  const st = await page.evaluate(() => {
    SSApp.state().tier = 'staff';
    return SSJune.answer('how much should I set aside for taxes').then(r => r.t);
  });
  ok(/owner's job/.test(st) && !/\$\d/.test(st), '7. staff get no number');
  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
