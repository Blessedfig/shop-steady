// Run: node tests/claim-p18-test.js [screenshot folder]
// fixp18 (p42, a manager with a crushed publisher box):
//   1. the claim's photo step comes before "I sent it", and "Add a photo" updates the count and the claim text
//   2. "Customers waiting on these" on the claim: the customer order for a short book, a ready text, "I told them" kept
//   3. "Credit or refund received" asks the amount (prefilled) and memo, then a minus line in Expenses; Undo takes it back
//   4. a check-in on terms saves a bill "Due on" (not spent), and the credit comes off that bill
//   5. a replacement box: the customer order matches at check-in, links back to its claim; a box with no number asks it
//   6. "+ Add a line you ordered (not in the box)" when there is no packing list
//   7. open claims on the manager's Today; Expenses "See the claim" opens the claim; no Edit on a credit line
//   8. a shift lead sees a count, never the customer's name; the claim page fits a 390 px phone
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
  const c = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    serviceWorkers: 'block',
  });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort()); // never the live database (*.supabase.co) or anything else
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-04T15:10:00') });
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
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const LH = '9780000000301',
    DC = '9780000000318',
    OK = '9780000000325';
  await page.evaluate(
    ([LH, DC, OK]) => {
      const S = SSApp.state();
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      SSApp.peopleData();
      const prh = S.people.vendors[S.site].find(v => /Penguin/.test(v.name));
      if (prh) prh.terms = 'Net 30 (test)';
      S.people.customers[S.site] = [
        {
          id: 'cu1',
          n: 'Dana Test',
          phone: '555-0142',
          email: '',
          orders: [
            { id: 'o1', at: '2026-12-20', item: 'The Lake Road (' + LH + ')', ven: 'Penguin Random House', price: 20, paid: 20, status: 'Ordered' },
          ],
        },
      ];
      S.receiving = [
        {
          id: 'cl1', site: S.site, ven: 'Penguin Random House', ref: 'PRH-2001', at: '2027-01-02', arrivedAt: '2027-01-02',
          status: 'done', doneAt: '2027-01-02T16:00:00Z', claimBy: '2027-01-12', charges: [], by: 'Owner',
          lines: [
            { id: 'l1', code: LH, t: 'The Lake Road', qty: 1, got: 0, bad: 0, cost: 12 },
            { id: 'l2', code: DC, t: 'Copper Hill', qty: 3, got: 3, bad: 2, cost: 11.4 },
            { id: 'l3', code: OK, t: 'Fine Book', qty: 4, got: 4, bad: 0, cost: 10 },
          ],
        },
        {
          id: 'cl2', site: S.site, ven: 'Penguin Random House', ref: 'PRH-2002', at: '2027-01-04', arrivedAt: '2027-01-04',
          status: 'arrived', charges: [], by: 'Owner',
          lines: [{ id: 'm1', code: '9780000000332', t: 'Net Book', qty: 5, got: 4, bad: 0, cost: 10 }],
        },
        {
          id: 'cl3', site: S.site, ven: 'Penguin Random House', ref: '', at: '2027-01-04', arrivedAt: '2027-01-04',
          status: 'arrived', charges: [], by: 'Owner', lines: [{ id: 'r1', code: LH, t: 'The Lake Road', qty: 0, got: 1, bad: 0 }],
        },
        { id: 'cl4', site: S.site, ven: 'Small Press', ref: 'SP-9', at: '2027-01-04', status: 'arrived', charges: [], by: 'Owner', lines: [] },
      ];
      S.exp = (S.exp || []).filter(e => e.site !== S.site);
      S.exp.push({ id: 'e-cl1', site: S.site, date: '2027-01-02', cat: 'Inventory purchases', amt: 96.2, payee: 'Penguin Random House', note: 'Shipment PRH-2001 (3 lines)', ship: 'cl1', status: 'ok' });
      SSApp.save(true);
    },
    [LH, DC, OK],
  );
  const ship = id => page.evaluate(i => JSON.parse(JSON.stringify(SSApp.state().receiving.find(x => x.id === i))), id);
  const main = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');

  // ---------- 1. photos first, the count updates ----------
  await step('1', async () => {
    await go('#/damage/cl1', 'manager');
    const card = page.locator('main .shipclaim');
    ok((await card.count()) === 1, '1. one claim card for the shipment');
    const order = await card.evaluate(el => {
      const ph = el.querySelector('.claimphotos'),
        send = [...el.querySelectorAll('h3')].find(x => /Send it to/.test(x.textContent)),
        btn = [...el.querySelectorAll('button')].find(x => x.textContent === 'I sent it');
      return {
        ph: !!ph,
        before: !!(ph && send && ph.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING),
        beforeBtn: !!(ph && btn && ph.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING),
        send: send ? send.textContent : '',
      };
    });
    ok(order.ph && order.before && order.beforeBtn, '1. the photo step comes before "Send it to" and "I sent it"');
    ok(/^2\. Send it to/.test(order.send), '1. steps are numbered: "2. Send it to …"');
    ok(/0 so far/.test(await card.innerText()), '1. "0 so far" before a photo');
    ok(!/Photos attached/.test(await card.locator('pre').innerText()), '1. the claim text has no "Photos attached" yet');
    await page.evaluate(() => {
      SSApp.scanner.photo = async () => 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
      const mem = {};
      SSApp.photos = { put: async (k, d) => (mem[k] = d), get: async k => mem[k] || null };
    });
    await card.locator('button', { hasText: 'Add a photo' }).first().click();
    await page.waitForTimeout(400);
    ok(/1 so far/.test(await card.innerText()), '1. "1 so far" right after "Add a photo"');
    ok(/Photos attached/.test(await card.locator('pre').innerText()), '1. the claim text now says "Photos attached"');
    const s = await ship('cl1');
    ok((s.lines[1].badPhotos || []).length === 1, '1. the photo is kept on the damaged line (for the claim it becomes)');
    await shot('claim-p18-1-photos');
  });

  // ---------- 2. customers waiting on these ----------
  await step('2', async () => {
    const cw = page.locator('main .custwait');
    ok((await cw.count()) === 1, '2. "Customers waiting on these" on the claim');
    const t = (await cw.innerText()).replace(/\s+/g, ' ');
    ok(/Dana Test: The Lake Road/.test(t), '2. names the customer and the short book');
    ok(/paid \$20\.00/.test(t), '2. says what they paid');
    ok(/wasn't in the box\. A new copy is on its way, about Jan \d+/.test(t), '2. a ready text with an about date');
    ok((await cw.locator('a[href^="sms:5550142"]').count()) === 1, '2. a Text button with the message');
    await cw.locator('button', { hasText: 'I told them' }).click();
    await page.waitForTimeout(400);
    const s = await ship('cl1');
    ok(s.told && s.told.o1 && s.told.o1.k === 'late', '2. "I told them" is kept on the claim');
    ok(/Told Jan 4/.test(await page.locator('main .custwait').innerText()), '2. the row now says Told Jan 4');
    const o = await page.evaluate(() => SSApp.state().people.customers[SSApp.state().site][0].orders[0].status);
    ok(o === 'Ordered', '2. the customer order itself is left as it was (read only)');
  });

  // ---------- 3. credit amount + memo -> Money; Undo ----------
  await step('3', async () => {
    await page.locator('main .shipclaim input[name=n]').fill('Claim 5512');
    await page.locator('main .shipclaim button', { hasText: 'I sent it' }).click();
    await page.waitForTimeout(500);
    const sc = page.locator('main .sentclaim');
    ok((await sc.count()) === 1, '3. one sent claim card');
    await sc.locator('button', { hasText: 'Credit or refund received' }).click();
    await page.waitForTimeout(300);
    const ask = sc.locator('form.crask');
    ok((await ask.count()) === 1, '3. "How much did they credit?" asks in the card');
    ok((await ask.locator('input[name=amt]').inputValue()) === '34.8', '3. the amount is prefilled with the pending credit (1 × $12 + 2 × $11.40)');
    ok((await ask.locator('input[name=day]').inputValue()) === '2027-01-04', '3. the day it came starts on today');
    let s = await ship('cl1');
    ok(s.claims.every(c => !c.outcome), '3. nothing is answered until the credit is saved');
    await ask.locator('input[name=amt]').fill('30.80');
    await ask.locator('input[name=memo]').fill('CM-778');
    await ask.locator('button', { hasText: 'Save the credit' }).click();
    await page.waitForTimeout(500);
    const ex = await page.evaluate(() => SSApp.state().exp.filter(e => e.ship === 'cl1' && e.credit));
    ok(ex.length === 1 && ex[0].amt === -30.8 && ex[0].date === '2027-01-04' && ex[0].cat === 'Inventory purchases', '3. a -$30.80 Inventory purchases line on the day the credit came');
    ok(/memo CM-778/.test(ex[0].note) && /PRH-2001/.test(ex[0].note), '3. the line names the memo and the shipment');
    s = await ship('cl1');
    ok(s.claims.every(c => c.outcome && c.outcome.k === 'credited' && c.cr), '3. the claim lines are answered, tied to the credit');
    ok(await page.evaluate(() => SSApp.shipCredit(SSApp.state().receiving.find(x => x.id === 'cl1')) === 0), '3. no credit pending after it');
    ok(/Credit \$30\.80 · Jan 4, 2027 Memo CM-778/.test(await main()), '3. the claim shows "Credit $30.80 · Jan 4 · Memo CM-778"');
    await shot('claim-p18-3-credit');
    await page.locator('.toast button, #toast button', { hasText: 'Undo' }).first().click();
    await page.waitForTimeout(500);
    const ex2 = await page.evaluate(() => SSApp.state().exp.filter(e => e.ship === 'cl1' && e.credit).length);
    s = await ship('cl1');
    ok(ex2 === 0 && !(s.credits || []).length && s.claims.every(c => !c.outcome), '3. Undo takes the line and the answers back');
    // a replacement answer records no money
    await page.locator('main .sentclaim select').first().selectOption('replaced');
    await page.waitForTimeout(400);
    const ex3 = await page.evaluate(() => SSApp.state().exp.filter(e => e.ship === 'cl1' && e.credit).length);
    ok(ex3 === 0, '3. "Replacement arrived" on a line records no credit');
    // the rest credited for real
    await page.locator('main .sentclaim button', { hasText: 'Credit or refund received' }).click();
    await page.waitForTimeout(300);
    ok((await page.locator('main form.crask input[name=amt]').inputValue()) === '22.8', '3. the rest prefills only its own lines (2 × $11.40)');
    await page.locator('main form.crask button', { hasText: 'Save the credit' }).click();
    await page.waitForTimeout(400);
  });

  // ---------- 4. check-in on terms: a bill; the credit comes off it ----------
  await step('4', async () => {
    await go('#/shipment/cl2', 'manager');
    const due = page.locator('main .rcvpaid input[value=due]');
    ok((await due.count()) === 1 && (await due.isChecked()), '4. "Not paid yet, due on" is picked for a vendor on net 30 terms');
    ok((await page.locator('main .rcvpaid input[type=date]').inputValue()) === '2027-02-03', '4. due 30 days out');
    await page.locator('main button', { hasText: 'Check in shipment' }).click();
    await page.waitForTimeout(600);
    const st = await page.evaluate(() => {
      const S = SSApp.state(),
        acc = ((S.cashflow || {})[S.site] || {}).accounts || [];
      return { bill: acc.find(a => a.ship === 'cl2'), exp: S.exp.filter(e => e.ship === 'cl2').length };
    });
    ok(st.bill && st.bill.balance === 50 && st.bill.due === '2027-02-03' && st.exp === 0, '4. a $50.00 bill due Feb 3, not an expense');
    const s = await ship('cl2');
    ok(!!s.claimBy, '4. the short copy sets a claim date');
    ok(/Bill \$50\.00 due Feb 3: pay \$40\.00 if the \$10\.00 credit comes first/.test(await main()), '4. the claim card says what to pay after the credit');
    await page.evaluate(() => {
      const x = SSApp.state().receiving.find(y => y.id === 'cl2');
      x.claimed = { at: '2027-01-04T16:00:00Z', by: 'Manager', note: '' };
      SSApp.save(true);
    });
    await go('#/shipment/cl2', 'manager');
    await page.locator('main button', { hasText: 'Credit came' }).click();
    await page.waitForTimeout(300);
    ok((await page.locator('main form.crask input[name=amt]').inputValue()) === '10', '4. "Credit came" asks, prefilled with $10');
    ok(/comes off the \$50\.00 bill/.test(await page.locator('main form.crask').innerText()), '4. it says it comes off the bill');
    await page.locator('main form.crask button', { hasText: 'Save the credit' }).click();
    await page.waitForTimeout(500);
    const b2 = await page.evaluate(() => {
      const S = SSApp.state();
      return { bill: S.cashflow[S.site].accounts.find(a => a.ship === 'cl2'), exp: S.exp.filter(e => e.ship === 'cl2').length };
    });
    ok(b2.bill.balance === 40 && b2.exp === 0 && /less credit \$10\.00/.test(b2.bill.note), '4. the bill comes down to $40.00; nothing in spent');
    ok((await ship('cl2')).settled && (await ship('cl2')).settled.k === 'credited', '4. the shipment is settled');
    // the earlier shipment's invoice was logged as paid: it can be made a bill
    await go('#/shipment/cl1', 'manager');
    ok((await page.locator('main details.rcvlater').count()) === 1, '4. "Invoice not paid yet? Make it a bill" (folded) on a paid shipment');
    ok((await page.locator('main a[href="#/damage/cl1"]', { hasText: 'Open the claim' }).count()) === 1, '7. the shipment links to its claim');
  });

  // ---------- 5. replacement box: customer order + link back to the claim; a number for a box with none ----------
  await step('5', async () => {
    await go('#/shipment/cl3', 'manager');
    ok((await page.locator('main form.rcvref').count()) === 1, '5. a box with no number asks for one');
    await page.locator('main form.rcvref input').fill('RPL-77');
    await page.locator('main form.rcvref button').click();
    await page.waitForTimeout(500);
    ok((await ship('cl3')).ref === 'RPL-77' && /RPL-77 · /.test(await main()), '5. the heading shows its number');
    await page.locator('main button', { hasText: 'Check in shipment' }).click();
    await page.waitForTimeout(700);
    const t = await main();
    ok(/Customer orders in this box/.test(t) && /Dana Test: The Lake Road/.test(t), '5. the check-in matches Dana\'s paid customer order');
    ok(!/No customer order, series hold/.test(t), '5. no "nothing matches" line');
    ok(/Replacement for the claim on Penguin Random House PRH-2001/.test(t), '5. links back to the claim it answers');
    ok(/is in! It is on the hold shelf/.test(t), '5. a ready "it\'s in" text');
    await shot('claim-p18-5-replacement');
  });

  // ---------- 6. add a line you ordered ----------
  await step('6', async () => {
    await go('#/shipment/cl4', 'manager');
    const btn = page.locator('main button', { hasText: '+ Add a line you ordered (not in the box)' });
    ok((await btn.count()) === 1, '6. "+ Add a line you ordered (not in the box)" with no packing list');
    await btn.click();
    await page.locator('main form.rcvaddord input[aria-label="Title or ISBN ordered"]').fill('River Days');
    await page.locator('main form.rcvaddord input[aria-label="How many ordered"]').fill('2');
    await page.locator('main form.rcvaddord button').click();
    await page.waitForTimeout(400);
    const s = await ship('cl4');
    ok(s.lines.length === 1 && s.lines[0].qty === 2 && s.lines[0].got === 0 && s.lines[0].t === 'River Days', '6. the line is Ordered 2, Received 0');
    ok(/2 short/.test(await main()), '6. it shows "2 short"');
  });

  // ---------- 7. Today, Expenses ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.receiving.push({
        id: 'cl5', site: S.site, ven: 'Penguin Random House', ref: 'PRH-2005', at: '2027-01-03', arrivedAt: '2027-01-03',
        status: 'done', doneAt: '2027-01-03T16:00:00Z', claimBy: '2027-01-05', charges: [], by: 'Owner',
        lines: [{ id: 'n1', code: '9780000000349', t: 'Bent Book', qty: 1, got: 1, bad: 1, cost: 9 }],
      });
      SSApp.save(true);
    });
    await go('#/home', 'manager');
    const needs = (await page.locator('main .card.needs').first().textContent().catch(() => '')).replace(/\s+/g, ' ');
    ok(/Send the claim for Penguin Random House PRH-2005 by Jan 5/.test(needs), '7. Today: "Send the claim for … by Jan 5"');
    ok((await page.locator('main .card.needs a[href="#/damage/cl5"]').count()) === 1, '7. the line opens the claim');
    ok(!/PRH-2001|PRH-2002/.test(needs), '7. claims answered in full or settled are off Today');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'e-cr', site: S.site, date: '2027-01-04', cat: 'Inventory purchases', amt: -5, payee: 'Penguin Random House', note: 'Credit memo X', ship: 'cl5', credit: true, status: 'ok' });
      S.exp.push({ id: 'e-cl5', site: S.site, date: '2027-01-03', cat: 'Inventory purchases', amt: 9, payee: 'Penguin Random House', note: 'Shipment PRH-2005 (1 lines)', ship: 'cl5', status: 'ok' });
      SSApp.save(true);
    });
    await go('#/expenses', 'manager');
    const rows = page.locator('main .item', { hasText: 'Credit memo X' });
    ok((await rows.count()) === 1, '7. the credit line is in Expenses');
    ok((await rows.locator('a[href="#/damage/cl5"]').count()) === 1, '7. it has "See the claim" to the claim page');
    ok((await rows.locator('button', { hasText: 'Edit' }).count()) === 0, '7. no Edit on a credit line');
    const sh = page.locator('main .item', { hasText: 'Shipment PRH-2005' });
    ok((await sh.locator('a[href="#/damage/cl5"]', { hasText: 'See the claim' }).count()) === 1, '7. Expenses "See the claim" opens the claim, not the shipment');
  });

  // ---------- 8. a shift lead: a count only; phone width ----------
  await step('8', async () => {
    await page.evaluate(() => {
      const x = SSApp.state().receiving.find(y => y.id === 'cl1');
      delete x.told;
      x.claims.forEach(c => c.line === 'l1' && delete c.outcome); // the Lake Road still on its way
      SSApp.save(true);
    });
    await go('#/damage/cl1', 'lead');
    const t = await main();
    ok(/1 customer order waits on these\. A manager tells them/.test(t), '8. a lead sees "1 customer order waits on these"');
    ok(!/Dana/.test(t), '8. and never the customer\'s name');
    await go('#/damage/cl2', 'manager');
    const sw = await page.evaluate(() => document.scrollingElement.scrollWidth);
    ok(sw <= 392, '8. the claim page fits 390 px (' + sw + ')');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
