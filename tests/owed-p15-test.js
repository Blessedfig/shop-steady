// Run: node tests/owed-p15-test.js [screenshot folder]
// Pass 15 (bot p34, a manager with a school's order: 60 copies, tax-exempt, purchase order, net 30). app/owed.js (Owed to
// us), june.js (Ask: invoice words before change counting), away.js + referee-data.js (tax-exempt answer: the owner button
// named as on screen, Shopify steps), daysales.js (paid, not rung invoices in Sales in), glance.js, bills.js, custmem.js.
// Demo app, clock pinned to Sun Jan 3 2027, 11 AM (CI is UTC). Made-up school, names and numbers.
//   A. Ask: "make an invoice ... 647.40 net 30" goes to Owed to us, not a cash count-back; change counting still works
//   B. Add one (who, what, amount, PO, date sent, net 30, not rung, tax-exempt form): it lists as late, in amber
//   C. Late ones show on Today's needs and the owner's "Waiting on you" line
//   D. The invoice: store name, Bill to, PO, tax-exempt line, due date; how to pay saved
//   E. Tax-exempt forms on file, with keep-until
//   F. Mark paid with a date and how, Undo; Money counts a paid, not rung invoice once; a rung one never
//   G. Front desk: no Owed to us, no names; the tax-exempt answer has the right owner button and Shopify steps
//   H. Customer memory and Bills link to it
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
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-03T11:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;

        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && SSApp.facts, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const ask = q =>
    page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href || '']) })), q);

  await step('A', async () => {
    await go('#/home', 'manager');
    const r = await ask('make an invoice for Maple Grove Middle School 647.40 net 30');
    ok(/Owed to us keeps/.test(r.t) && !/Change:|Count it back/.test(r.t), 'A. the invoice question gets Owed to us (' + r.t.slice(0, 80) + ')');
    ok(r.acts.some(a => a[1] === '#/owed/new'), 'A. with an Add link');
    const r2 = await ask('the school is tax-exempt and will pay with a purchase order');
    ok(/Owed to us keeps/.test(r2.t) && r2.acts.some(a => a[1] === '#/away/taxexempt'), 'A. tax-exempt + PO: Owed to us with the tax-exempt link');
    const c = await ask('$50 cash for an $18.25 book');
    ok(/Change: \$31\.75/.test(c.t), 'A. change counting still works (' + c.t.slice(0, 40) + ')');
    const v = await ask('our vendor gives us net 30 on the invoice');
    ok(!/Owed to us keeps/.test(v.t) && !/Change:/.test(v.t), 'A. a vendor\'s net 30 is not Owed to us or a count-back');
    await go('#/home', 'staff');
    const s = await ask('make an invoice for the school 647.40 net 30');
    ok(/for the manager or the owner/.test(s.t) && !/Change:/.test(s.t), 'A. front desk: pass it on, no count-back');
  });

  await step('B', async () => {
    await go('#/owed', 'manager');
    ok(/Nobody owes the store money here yet/.test(await txt()), 'B. empty list says so');
    await go('#/owed/new', 'manager');
    const f = page.locator('.owedform');
    await f.getByLabel('Who owes it').fill('Maple Grove Middle School');
    await f.getByLabel('What for').fill('60 copies of a class novel');
    await f.getByLabel('Amount ($)').fill('647.40');
    await f.getByLabel('Their purchase order').fill('PO-55512');
    await f.getByLabel('Invoice date').fill('2026-12-01');
    ok(/Due Dec 31/.test(await f.locator('.owedduesay').innerText()), 'B. net 30 from Dec 1 says due Dec 31');
    await f.getByLabel('No', { exact: true }).check();
    await f.getByLabel('Tax-exempt (they gave').check();
    await f.getByLabel('Number on the form').fill('ES-0000-TEST');
    await f.getByLabel('A copy of the signed form is kept').check();
    await shot('owed-p15-b-form');
    await f.getByRole('button', { name: 'Add it' }).click();
    await page.waitForTimeout(700);
    const t = await txt();
    ok(/1 late: \$647\.40/.test(t) && /3 days late/.test(t) && /PO PO-55512/.test(t) && /Tax-exempt/.test(t) && /Not rung on the register/.test(t), 'B. listed as late (' + t.slice(0, 200) + ')');
    ok(await page.locator('.owedlate').count() === 1, 'B. the late line is amber');
    await shot('owed-p15-b-list');
  });

  await step('C', async () => {
    const n = await page.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).filter(x => x.href === '#/owed').map(x => x.t));
    ok(n.length === 1 && /Maple Grove Middle School owes \$647\.40: 3 days late/.test(n[0]), 'C. Today needs line (' + n + ')');
    await go('#/home', 'owner');
    ok(/Late invoices 1/.test(await page.evaluate(() => (SSApp.inboxLine() || {}).textContent || '')), 'C. owner\'s Waiting on you counts it');
  });

  await step('D', async () => {
    await go('#/owed', 'manager');
    await page.locator('a', { hasText: /^Invoice$/ }).first().click();
    await page.waitForTimeout(600);
    await page.getByLabel('How to pay').fill('Check to the store, mailed or dropped off.');
    await page.getByRole('button', { name: 'Save how to pay' }).click();
    const inv = await page.locator('.owedinv').innerText();
    ok(/INVOICE 1001/.test(inv) && /Bill to: Maple Grove Middle School/.test(inv) && /Purchase order: PO-55512/.test(inv), 'D. invoice heading, bill to, PO (' + inv.replace(/\n/g, ' | ').slice(0, 200) + ')');
    ok(/Tax-exempt: certificate on file \(ES-0000-TEST\)/.test(inv) && /Total due: \$647\.40/.test(inv) && /Due: Dec 31.*\(Net 30\)/.test(inv), 'D. tax-exempt line, total, due with terms');
    ok(/How to pay: Check to the store/.test(inv), 'D. how to pay printed');
    ok(inv.split('\n')[0].length > 0 && !/undefined|null/.test(inv), 'D. store name on top, no blanks');
    await shot('owed-p15-d-invoice');
  });

  await step('E', async () => {
    await go('#/owed/certs', 'manager');
    const t = await txt();
    ok(/Tax-exempt forms on file/.test(t) && /Maple Grove Middle School/.test(t) && /ES-0000-TEST/.test(t) && /Dec 1, 2030|Dec 2, 2030/.test(t), 'E. the form with keep-until (' + t.slice(0, 260) + ')');
    ok(/4 years/.test(t), 'E. the keep rule');
  });

  await step('F', async () => {
    await go('#/owed', 'manager');
    await page.getByRole('button', { name: 'Mark paid' }).click();
    await page.getByLabel('How they paid').selectOption('check');
    await page.getByRole('button', { name: 'Save: paid' }).click();
    await page.waitForTimeout(500);
    ok(/Everything is paid/.test(await txt()), 'F. marked paid');
    await page.locator('#toasttray button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(500);
    ok(/1 late/.test(await txt()), 'F. Undo puts it back');
    await page.getByRole('button', { name: 'Mark paid' }).click();
    await page.getByRole('button', { name: 'Save: paid' }).click();
    await page.waitForTimeout(500);
    const m = await page.evaluate(async () => {
      const c = SSApp.state().cashflow[SSApp.state().site];
      const x = c.owed[0], a = SSApp.owedPaidIn('2027-01-01', '2027-02-01');
      const mo = await SSApp.daySales.thisMonth(false);
      c.owed.push({ id: 'rung1', who: 'Test Library', amt: 100, sent: '2026-12-01', due: '2026-12-31', terms: '30', rung: true, paid: { on: '2027-01-02', how: 'check' } });
      const b = SSApp.owedPaidIn('2027-01-01', '2027-02-01');
      const mo2 = await SSApp.daySales.thisMonth(false);
      c.owed.pop();
      return { paid: x.paid, a, b, inv: mo.invIn, s1: mo.sales, s2: mo2.sales };
    });
    ok(m.paid && m.paid.on === '2027-01-03' && m.paid.how === 'check', 'F. paid today by check (' + JSON.stringify(m.paid) + ')');
    ok(m.a === 647.4 && m.b === 647.4 && m.inv === 647.4 && m.s1 === m.s2, 'F. Money counts the not-rung invoice once, the rung one never (' + JSON.stringify(m) + ')');
    await go('#/money', 'owner');
    await page.locator('main button', { hasText: /^This month$/ }).first().click();
    await page.waitForTimeout(1500);
    ok(/Sales in includes \$647\.40 of invoices paid/.test(await txt()), 'F. Money says it');
  });

  await step('G', async () => {
    await go('#/owed', 'staff');
    const t = await txt();
    ok(!/Maple Grove/.test(t) && /is for/.test(t), 'G. front desk: no list, no names');
    ok(await page.evaluate(() => SSApp.owedLate().length === 0 && SSApp.owedCustLine('Maple Grove Middle School') === null), 'G. front desk helpers give nothing');
    await go('#/away/taxexempt', 'staff');
    const s = await txt();
    ok(/I need the owner/.test(await page.locator('.taxexbox').innerText()) && /How to take the tax off in Shopify/.test(s), 'G. front desk: I need the owner button + Shopify steps');
    ok(/with the I need the owner button \(managers: Note to the owner\)/.test(s), 'G. the answer names the buttons as they are');
    await page.locator('.taxexbox summary').click();
    ok(/Manage tax settings/.test(await page.locator('.taxexbox').innerText()) && /Checked Jan 1, 2027/.test(s + (await page.locator('.taxexbox').innerText())), 'G. Shopify steps, dated');
    await shot('owed-p15-g-taxexempt');
    await go('#/away/taxexempt', 'manager');
    ok(/Note to the owner/.test(await page.locator('.taxexbox').innerText()) && /Add it to Owed to us/.test(await page.locator('.taxexbox').innerText()), 'G. manager: Note to the owner + Owed to us link');
  });

  await step('H', async () => {
    await go('#/bills', 'manager');
    ok(await page.locator('a[href="#/owed"]').count() > 0, 'H. Bills links to Owed to us');
    const l = await page.evaluate(() => { const e = SSApp.owedCustLine('Someone New'); return e ? e.textContent + '|' + e.querySelector('a').getAttribute('href') : ''; });
    ok(/Add it to Owed to us/.test(l) && /#\/owed\/new\.Someone%20New/.test(l), 'H. customer card line (' + l + ')');
    await go('#/owed/new.Someone New', 'manager');
    ok((await page.locator('.owedform').getByLabel('Who owes it').inputValue()) === 'Someone New', 'H. the name carries over');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
