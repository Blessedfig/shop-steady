// Run: NODE_PATH=/opt/node-tools/node_modules node tests/pile-p11-test.js [screenshot folder]
// Pass 11 (p23 rescore, a clerk on the busy Saturday of a trade-in week): app/usedin.js, app/glance.js.
// Demo app, clock pinned to Sat Jan 2 2027, 11 AM (CI is UTC):
//   A. PAYING-BLOCKER: a book handed back with a general reason leaves the pile (the reason goes on it); the next seller
//      starts with only their own books; unticked books go back unless "Keep in the pile"; the owner's form ticks none
//   B. "They took all of it back" saves a $0 visit in one tap, with "Take this back" on the message
//   C. "Take this back" on the clerk's own rows from today; a paid visit says "Ask a manager to fix it"
//   D. the wants-cash words (cash back on the day after the trade-in week, take them home) and "Wants cash: they took them back"
//   E. the "Record the visit" heading only opens; the save button keeps its name with a second line
//   F. the pile's step headings have no numbers that skip; G. a tap on the greyed Cash says why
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
  await page.clock.install({ time: new Date('2027-01-02T11:00:00') });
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
    await page.waitForTimeout(600);
  };
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  // fixp11: the books are the clerk's own (a visit's books are the ones that person priced)
  const me = await page.evaluate(() => {
    const S = SSApp.state(),
      t = S.tier;
    S.tier = 'staff';
    const n = SSApp.me();
    S.tier = t;
    return n;
  });
  const fresh = (set, noLines) =>
    page.evaluate(
      ([who, st, none]) => {
        const S = SSApp.state(),
          now = new Date().toISOString();
        S.usedin = S.usedin || {};
        S.usedin[S.site] = {
          set: st,
          visits: [],
          lines: none
            ? []
            : [
                { id: 'l1', kind: 'used', status: 'pile', printed: 0, by: who, at: now, code: 'U9780140449136G', title: 'The Odyssey', cond: 'G', price: 9, qty: 1 },
                { id: 'l2', kind: 'used', status: 'pile', printed: 0, by: who, at: now, code: 'U9780141439518G', title: 'Emma', cond: 'G', price: 6, qty: 1 },
              ],
        };
        Object.keys(localStorage)
          .filter(k => /^ss-ubvisit/.test(k))
          .forEach(k => localStorage.removeItem(k));
        document.dispatchEvent(new Event('ss-lock')); // the visit typed in memory goes too
        SSApp.save(true);
      },
      [me, set, !!noLines],
    );
  const U = () => page.evaluate(() => SSApp.state().usedin[SSApp.state().site]);
  const visitBox = () => page.locator('#ub-visit');
  const radio = n => visitBox().getByRole('radio', { name: n, exact: true });
  const USUAL = { buyMax: 20, buyAt: '2027-01-01T10:00:00Z', offerAt: '2027-01-01T10:00:00Z' };
  const WEEK = Object.assign({}, USUAL, { tmp: { name: 'Trade-in week', from: '2027-01-01', to: '2027-01-07', credit: 0.45, buyMax: 0, dayMax: 0 } });


  const toasts = () => page.locator('#toasttray').innerText();
  const addLine = (id, title, price) =>
    page.evaluate(
      ([i, t, p, who]) => {
        const S = SSApp.state();
        S.usedin[S.site].lines.unshift({ id: i, kind: 'used', status: 'pile', printed: 0, by: who, at: new Date().toISOString(), code: 'U978000000' + i + 'G', title: t, cond: 'G', price: p, qty: 1 });
        SSApp.save(true);
      },
      [id, title, price, me],
    );
  const line = async id => (await U()).lines.find(l => l.id === id);

  await step('A', async () => {
    await fresh(WEEK, true);
    await addLine('h1', 'Sample Tale', 9);
    await go('#/usedin/buy', 'staff');
    await visitBox().getByRole('checkbox', { name: /Sample Tale/ }).uncheck();
    ok(/goes back to them when you save/.test(await visitBox().locator('.ub-vrow', { hasText: 'Sample Tale' }).innerText()), 'A. an unticked book of this visit says it goes back');
    await visitBox().getByLabel('Other reason').fill('wanted cash');
    await visitBox().locator('.ub-hb').getByRole('button', { name: 'Add' }).click();
    await visitBox().getByLabel("Seller's name").fill('Ron Sample');
    await visitBox().getByRole('button', { name: 'Save the visit: handed back, nothing bought' }).click();
    await page.waitForTimeout(500);
    let u = await U();
    const v = u.visits[0], l = u.lines.find(x => x.id === 'h1');
    ok(v && v.deal === 'none' && v.hb.n === 1 && v.hb.why['wanted cash'] === 1, 'A. saved as nothing bought, 1 handed back (' + JSON.stringify(v && v.hb) + ')');
    ok(l.status === 'back' && l.hbWhy === 'wanted cash' && l.visit === v.id, 'A. the general reason went on the one unticked book, and it left the pile');
    ok(!/Sample Tale/.test(await page.locator('main').innerText()), 'A. the book is nowhere on the page (pile or form)');
    // the next seller: only their books, ticked
    await addLine('p1', 'Next Seller Book', 9);
    await go('#/usedin/buy', 'staff');
    ok(await visitBox().getByRole('checkbox', { name: /Next Seller Book/ }).isChecked(), "A. the next seller's book is ticked");
    ok(/Offer \$4\.05 in store credit/.test(await page.locator('.ub-pileoffer').innerText()), 'A. the pile offer is for that book alone: ' + (await page.locator('.ub-pileoffer').innerText()).split('\n')[0]);
    // a normal buy: the unticked book goes back ("No reason given"), a kept one stays, unticked, for later
    await addLine('p2', 'Unwanted Book', 5);
    await addLine('p3', 'Kept Book', 5);
    await go('#/usedin/buy', 'staff');
    await visitBox().getByRole('checkbox', { name: /Unwanted Book/ }).uncheck();
    await visitBox().getByRole('checkbox', { name: /Kept Book/ }).uncheck();
    await visitBox().locator('.ub-vrow', { hasText: 'Kept Book' }).getByRole('button', { name: 'Keep in the pile' }).click();
    ok(/stays in the pile/.test(await visitBox().locator('.ub-vrow', { hasText: 'Kept Book' }).innerText()), 'A. "Keep in the pile" says so');
    await visitBox().getByLabel("Seller's name").fill('Priya Sample');
    await visitBox().getByLabel('Amount').fill('4.05');
    ok(/1 book, \$4\.05 store credit/.test(await visitBox().locator('.ub-vsave2').innerText()), 'E. the save button says what it saves');
    await visitBox().getByRole('button', { name: /^Save the visit/ }).click();
    await page.waitForTimeout(500);
    u = await U();
    ok((await line('p1')).visit === u.visits[0].id && (await line('p2')).status === 'back' && (await line('p2')).hbWhy === 'No reason given', 'A. bought one; the unticked one went back ("No reason given")');
    ok((await line('p3')).status === 'pile' && !(await line('p3')).visit && u.visits[0].hb.n === 1, 'A. the kept one is still in the pile and not counted as handed back');
    await go('#/usedin/buy', 'staff');
    ok(!(await visitBox().locator('.ub-earlier label', { hasText: 'Kept Book' }).locator('input').isChecked()) && /Already in the pile before this seller \(1\)/.test(await visitBox().innerText()), 'A. for the next seller it waits unticked under "Already in the pile"');
    await go('#/usedin/buy', 'owner');
    ok((await visitBox().locator('.ub-vbooks input:checked').count()) === 0, "A. the owner's form ticks none of the clerk's books");
    await shot('pile-p11-1-next');
  });

  await step('B', async () => {
    await fresh(WEEK);
    await go('#/usedin/buy', 'staff');
    await visitBox().getByLabel("Seller's name").fill('Ron Sample');
    await visitBox().getByLabel('How many books they brought').fill('5');
    await visitBox().getByRole('button', { name: 'They took all of it back' }).click();
    await page.waitForTimeout(500);
    let u = await U();
    const v = u.visits[0];
    ok(v && v.deal === 'none' && v.status === 'done' && v.hb.n === 5 && v.hb.why['Took them all back'] === 5 && v.brought === 5, 'B. one tap saved a $0 visit: ' + JSON.stringify(v && v.hb));
    ok(u.lines.every(l => l.status === 'back' && l.visit === v.id), 'B. both priced books left the pile');
    const t = await toasts();
    ok(/Saved: nothing bought from Ron Sample/.test(t) && /Take this back/.test(t), 'B. the message says it and offers Take this back');
    await shot('pile-p11-2-allback');
    await page.locator('#toasttray').getByRole('button', { name: 'Take this back' }).click();
    await page.waitForTimeout(500);
    u = await U();
    ok(u.back && u.back[v.id] && u.lines.every(l => l.status === 'pile' && !l.visit), 'B. Take this back: the books are back in the pile');
    ok((await visitBox().getByLabel("Seller's name").inputValue()) === 'Ron Sample' && (await visitBox().getByRole('checkbox', { name: /Emma/ }).isChecked()), 'B. and the seller and the ticks are back in the form');
    await go('#/usedin/visits', 'owner');
    ok(/taken back by/.test(await page.locator('.ub-visits').innerText()) && /No buying visits yet this month/.test(await page.locator('.ub-month').innerText()), 'B. the owner sees it taken back, not counted');
  });

  await step('C', async () => {
    await fresh(WEEK);
    await go('#/usedin/buy', 'staff');
    await visitBox().getByRole('checkbox', { name: /Emma/ }).uncheck();
    await visitBox().locator('.ub-vrow', { hasText: 'Emma' }).getByRole('button', { name: 'Keep in the pile' }).click();
    await radio('Donation ($0)').click();
    await visitBox().getByRole('button', { name: /^Save the visit/ }).click();
    await page.waitForTimeout(400);
    await go('#/usedin/buy', 'staff');
    await visitBox().locator('.ub-earlier summary').click();
    await visitBox().getByRole('checkbox', { name: /Emma/ }).check();
    await radio('Store credit').click();
    await visitBox().getByLabel("Seller's name").fill('Kim Sample');
    await visitBox().getByLabel('Amount').fill('2.70');
    await visitBox().getByRole('button', { name: /^Save the visit/ }).click();
    await page.waitForTimeout(400);
    const last = await page.locator('#toasttray .toast').last().innerText();
    ok(!/Take this back/.test(last) && /Ask a manager to fix it/.test(last), 'C. a store credit save has no Take this back: ask a manager');
    await go('#/usedin/visits', 'staff');
    const rows = page.locator('.ub-visits .item');
    ok((await rows.count()) === 2, 'C. the clerk sees both visits');
    ok(/Paid\. A mistake\? Ask a manager to fix it\./.test(await rows.filter({ hasText: 'store credit' }).innerText()), 'C. the paid one says ask a manager');
    await shot('pile-p11-3-rows');
    await rows.filter({ hasText: 'donation' }).getByRole('button', { name: 'Take this back' }).click();
    await page.waitForTimeout(400);
    const o = await line('l1');
    ok(o.status === 'pile' && !o.visit && !o.donated && o.cost == null, 'C. the donation taken back: the book is back, no $0 cost');
    ok(/taken back/.test(await page.locator('.ub-visits').innerText()), 'C. the row says taken back');
  });

  await step('D', async () => {
    await fresh(WEEK);
    await go('#/usedin/buy', 'staff');
    const say = await visitBox().locator('.ub-say').innerText();
    ok(/Cash buying is back Jan 8\./.test(say) && /You're welcome to take them home\./.test(say), 'D. the words say when cash is back and that they may take them home: ' + say);
    await visitBox().getByRole('button', { name: 'Wants cash: they took them back' }).click();
    await page.waitForTimeout(400);
    const v = (await U()).visits[0];
    ok(v && v.deal === 'none' && v.hb.why['Wanted cash'] === 2, 'D. "Wants cash" saves it as handed back: ' + JSON.stringify(v && v.hb));
    await fresh(USUAL);
    await go('#/usedin/buy', 'staff');
    ok((await visitBox().locator('.ub-cashback').count()) === 0, 'D. with cash buying on, no "Wants cash" button');
  });

  await step('E', async () => {
    await fresh(USUAL);
    await go('#/usedin', 'staff');
    ok(await visitBox().evaluate(d => d.open), 'E. the form is open');
    await visitBox().locator('summary').first().click();
    await page.waitForTimeout(200);
    ok(await visitBox().evaluate(d => d.open), 'E. a tap on its heading keeps it open');
    ok((await visitBox().getByRole('button', { name: /^Save the visit/ }).count()) === 1, 'E. the button is "Save the visit"');
  });

  await step('F', async () => {
    await fresh(USUAL);
    await go('#/usedin', 'staff');
    const hs = await page.locator('main h2, main h3').allInnerTexts();
    ok(hs.includes('Print the stickers') && hs.includes('Into Shopify') && !hs.some(x => /^[45]\./.test(x)), 'F. no 4. / 5. with no book open: ' + hs.filter(x => /^\d\./.test(x)).join(', '));
  });

  await step('G', async () => {
    await fresh(WEEK);
    await go('#/usedin/buy', 'staff');
    await radio('Cash').click();
    ok(/Cash is off this week: the owner set store credit only until Jan 7\./.test(await toasts()), 'G. a tap on the greyed Cash says why');
    ok((await radio('Store credit').getAttribute('aria-checked')) === 'true', 'G. Store credit stays picked');
    await shot('pile-p11-4-cashoff');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => {
  console.log('FAIL crashed: ' + e.message);
  process.exit(1);
});
function done() {
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}
