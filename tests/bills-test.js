// Run: node tests/bills-test.js [screenshot folder]
// Bills and accounts (#/bills):
//   A. email readers on sample lender emails: Faire due soon, Amazon invoice, Amazon declined order, U.S. Bank
//      past due, a credit union statement, a card statement. faire-overdue.txt is made-up wording.
//   B. payoff math; only https links are offered
//   C. in the demo app: the screen opens for the owner, sample accounts show, an email is read into an account, "I paid"
//      lowers the balance, each due date appears in the cash forecast, and a manager-only screen stays closed to staff
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  FX = path.join(__dirname, 'fixtures', 'bills');
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const fx = n => fs.readFileSync(path.join(FX, n), 'utf8');

// ---------- A, B: without a browser ----------
const state = { site: 's1', tier: 'owner', cashflow: {} };
const iso = d => d.toISOString().slice(0, 10);
const A = {
  state: () => state,
  isoDay: iso,
  addDays: (d, n) => {
    const x = new Date(d + 'T12:00:00');
    x.setDate(x.getDate() + n);
    return iso(x);
  },
  uid: (() => {
    let i = 0;
    return () => 'id' + ++i;
  })(),
  me: () => 'Tester',
  save: () => {},
  route: () => {},
  h: () => ({}),
  head: () => ({}),
  toast: () => {},
  fmtDate: d => d,
  register: () => {},
  D: { BUSINESS_TYPES: {} },
  demo: true,
};
const ctx = {
  window: { SSApp: A },
  console,
  Date,
  Set,
  Object,
  Array,
  String,
  Math,
  JSON,
  RegExp,
  Number,
  isFinite,
  Infinity,
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'bills.js'), 'utf8'), ctx);
const B = ctx.window.SSBills;
ok(!!B, 'bills.js loads and exposes SSBills');
const REF = '2026-12-01';
let r = B.readBill(fx('faire-due-soon.txt'), REF);
ok(
  r.length === 1 &&
    r[0].acct === 'faire' &&
    r[0].set.dueSoon === 1200.5 &&
    r[0].set.due === '2026-12-02' &&
    r[0].set.autopay === 'on',
  'Faire due soon: $1,200.50, next due Dec 2, charged automatically',
);
r = B.readBill(fx('faire-overdue.txt'), '2026-12-04');
ok(r[0] && r[0].set.pastDue === 500 && r[0].set.status === 'paused', 'Faire overdue: $500.00, ordering paused');
r = B.readBill(fx('amazon-invoice.txt'), REF);
ok(
  r[0] && r[0].acct === 'amazon-credit' && r[0].set.invoice === '100A-AAAA-B2CD' && r[0].set.due === '2026-12-14',
  'Amazon invoice: number and Dec 14 due date go to the Business Credit Account',
);
r = B.readBill(fx('amazon-declined.txt'), REF);
ok(
  r[0] &&
    r[0].problem &&
    /114-0000002-0000002/.test(r[0].problem.t) &&
    /\$23\.76/.test(r[0].problem.t) &&
    /Huggetts/.test(r[0].problem.t),
  'Amazon declined: order, total and item become a payment problem, not a bill (' +
    (r[0] && r[0].problem && r[0].problem.t) +
    ')',
);
r = B.readBill(fx('usbank-past-due.txt'), REF);
ok(
  r[0] && r[0].acct === 'usbank-amazon' && r[0].set.pastDue === 45 && r[0].set.status === 'past-due',
  'U.S. Bank past due: $45 on the Amazon business card',
);
r = B.readBill(fx('credit-union-statement.txt'), REF);
ok(r[0] && r[0].acct === 'creditunion' && /business/.test(r[0].note), 'Credit union: business statement ready');
r = B.readBill(fx('card-statement.txt'), REF);
ok(
  r[0] &&
    r[0].acct === 'usbank-amazon' &&
    r[0].set.balance === 3412.18 &&
    r[0].set.min === 102 &&
    r[0].set.due === '2027-01-05',
  'Card statement: balance, minimum and due date, matched to the right card',
);
ok(B.readBill('hello there', REF).length === 0, 'Unrelated text reads as nothing');
const p1 = B.payoff(2000, 24, 100),
  p2 = B.payoff(2000, 24, 60),
  p3 = B.payoff(2000, 24, 40);
ok(
  p1.months === 26 && Math.abs(p1.interest - 580) < 5 && p2.interest > p1.interest && p3.months === Infinity,
  'Payoff: $2,000 at 24% at $100 a month takes 26 months and about $580 interest; $60 costs more; $40 (only the interest) never pays off',
);
ok(
  B.safeUrl('https://www.faire.com/x') && !B.safeUrl('javascript:alert(1)') && !B.safeUrl('http://x.com'),
  'Only https links are offered',
);
ok(
  Object.values(B.PRESETS).every(p => !p.login || /^https:\/\//.test(p.login)),
  'Every preset links to an https page',
);
B.apply({ acct: 'faire', set: { min: 100, due: A.addDays(iso(new Date()), 5) } });
B.syncForecast();
ok(
  state.cashflow.s1.bills.some(b => b.id.startsWith('acct-') && b.amt === 100 && b.fromBills),
  'An account with a due date writes one line into the cash forecast',
);
state.cashflow.s1.accounts[0].min = 0;
B.syncForecast();
ok(!state.cashflow.s1.bills.some(b => b.id.startsWith('acct-')), 'Nothing due: the forecast line goes away');
// an account saved earlier under its own name and an older starter keeps getting its statements
state.cashflow.s1.accounts.push({
  id: 'cu',
  preset: 'older',
  name: 'Sample Credit Union',
  who: 'Sample Credit Union',
  kind: 'bank',
});
B.readBill(fx('credit-union-statement.txt'), REF).forEach(B.apply);
const cus = state.cashflow.s1.accounts.filter(a => /credit union/i.test(a.name));
ok(
  cus.length === 1 && cus[0].id === 'cu' && cus[0].statement === REF,
  'A credit union saved under its own name gets the new statement, with no second account made',
);

// ---------- C: in the demo app ----------
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part: no playwright');
    return done();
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
  const mk = async vp => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => {
      const u = new URL(rt.request().url());
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await c.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text());
    });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/bills';
    });
    await page.waitForTimeout(400);
    return page;
  };
  const page = await mk({ width: 390, height: 844 });
  const txt = () => page.textContent('main');
  ok(
    /Bills and accounts/.test(await txt()) && /Store credit card \(sample\)/.test(await txt()),
    'Owner sees the screen with sample accounts',
  );
  ok(/Due in the next 2 weeks/.test(await txt()), 'Top line says what is due in the next 2 weeks');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'bills-1-top-phone.png') });
  // read an email
  await page.fill('textarea[aria-label^="Paste the email"]', fx('amazon-invoice.txt'));
  await page.click('button:has-text("Read it")');
  await page.waitForTimeout(150);
  ok(/100A-AAAA-B2CD/.test(await txt()), 'Pasted Amazon invoice is read before it is used');
  await page.click('button:has-text("Use this")');
  await page.waitForTimeout(300);
  ok(
    /Amazon Business Credit Account/.test(await txt()),
    'Using it adds the Amazon Business Credit Account with its official page',
  );
  await page.fill('textarea[aria-label^="Paste the email"]', fx('amazon-declined.txt'));
  await page.click('button:has-text("Read it")');
  await page.click('button:has-text("Use this")');
  await page.waitForTimeout(300);
  ok(
    /Payment problems/.test(await txt()) && /Huggetts/.test(await txt()),
    'A declined order shows under Payment problems',
  );
  // open the sample card and log a payment
  const card = page.locator('details.billacct', { hasText: 'Store credit card (sample)' });
  await card.locator('summary').first().click();
  await page.waitForTimeout(150);
  ok(
    (await card.locator('text=Pay the minimum, or more?').count()) === 1,
    'Pay the minimum, or more? panel is on the card',
  );
  ok(
    /saves about|never pays the card off/.test(await card.textContent()),
    'It shows the interest saved by paying more',
  );
  if (OUT) await card.screenshot({ path: path.join(OUT, 'bills-2-card-phone.png') });
  await card.locator('input[aria-label="Amount you paid"]').fill('100');
  await card.locator('button:has-text("I paid this")').click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => {
    const c = SSApp.state().cashflow[SSApp.state().site];
    const a = c.accounts.find(x => /sample/.test(x.name) && x.kind === 'card');
    return { bal: a.balance, min: a.min, hist: a.history.length };
  });
  ok(
    Math.abs(after.bal - 2040.55) < 0.01 && after.hist === 1 && !after.min,
    '"I paid $100" lowers the balance, logs it and clears the minimum for this month',
  );
  ok((await page.locator('a[href^="javascript"]').count()) === 0, 'No javascript: links on the screen');
  const ext = await page.$$eval('details.billacct a[target=_blank]', as =>
    as.every(a => /^https:/.test(a.href) && /noopener/.test(a.rel)),
  );
  ok(ext, 'Every outside link is https and opens in a new tab with noopener');
  // the forecast sees it
  await page.evaluate(() => {
    location.hash = '#/cashflow';
  });
  await page.waitForTimeout(300);
  await page.fill('input[aria-label="Cash in the business bank account today"]', '5000');
  await page.click('text=Use this');
  await page.waitForTimeout(300);
  ok(/In Bills and accounts/.test(await txt()), "Cash forecast lists the accounts' due dates, linked back to Bills");
  // Today: something due soon shows in "needs you" (a store past "Start here": a brand-new store's Today shows only Connect Shopify, Dec 9)
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = S.setup[S.site] || {};
    S.setup[S.site].quick = { step: 5, done: true };
    SSApp.save(true);
    location.hash = '#/home';
  });
  await page.waitForTimeout(300);
  ok(/payment problem/i.test(await txt()), 'Today lists the declined-card problem from Bills');
  // staff can't open it
  await page.evaluate(() => {
    SSApp.state().tier = 'staff';
    SSApp.save(true);
    location.hash = '#/bills';
  });
  await page.waitForTimeout(300);
  ok(!/Store credit card \(sample\)/.test(await txt()), "Front desk staff don't see bills");
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT) {
    const d = await mk({ width: 1280, height: 900 });
    await d.screenshot({ path: path.join(OUT, 'bills-3-desktop.png'), fullPage: true });
  }
  await b.close();
  done();
})().catch(e => {
  console.error(e);
  fails++;
  done();
});
function done() {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
