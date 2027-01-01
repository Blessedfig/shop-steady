// Run: node tests/trade-p9-test.js [screenshot folder]
// Pass 9 (p22, an owner planning a used-book trade-in week): app/usedin.js, app/events.js, app/handoff.js. Demo app, clock
// pinned to Sat Jan 2 2027, 11 AM (CI is UTC):
//   A. cash per visit and per day both $0: store credit only. No cash offer on the pile, Store credit picked, Cash greyed
//      with "The owner set buying to store credit only."; a cash save is refused
//   B. the owner's rules "For a set time" (set.tmp): staff see the rule in force ("Trade-in week until Jan 17: store credit
//      only, 50% of sticker."), the credit offer follows it; after the last day the usual rules are back by themselves
//   C. the owner saves the dates in Pricing rules; a manager sees the boxes greyed ("The owner sets these.")
//   D. events: "Sale or promotion" kind, "Runs until" puts one event on each day's Schedule note, the list says "Jan 11-17"
//   E. "Tell the team ›" on the event: a "Coming up" note that stays on staff Today until Got it; Undo takes it back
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  // fixp11: the books are the clerk's own (a visit's books are the ones that person priced)
  const me = await page.evaluate(() => {
    const S = SSApp.state(),
      t = S.tier;
    S.tier = 'staff';
    const n = SSApp.me();
    S.tier = t;
    return n;
  });
  // a pile of today's books ($9 and $6 stickers), the drawer off, and the rules given
  const fresh = set =>
    page.evaluate(
      ([who, st]) => {
        const S = SSApp.state(),
          now = new Date().toISOString();
        S.usedin = S.usedin || {};
        S.usedin[S.site] = {
          set: st,
          visits: [],
          lines: [
            { id: 'l1', kind: 'used', status: 'pile', printed: 0, by: who, at: now, code: 'U9780140449136G', title: 'The Odyssey', cond: 'G', price: 9, qty: 1 },
            { id: 'l2', kind: 'used', status: 'pile', printed: 0, by: who, at: now, code: 'U9780141439518G', title: 'Emma', cond: 'G', price: 6, qty: 1 },
          ],
        };
        SSApp.save(true);
      },
      [me, set],
    );
  const visitBox = () => page.locator('#ub-visit');
  const radio = n => visitBox().getByRole('radio', { name: n, exact: true });

  await step('A', async () => {
    await fresh({ buyMax: 0, dayMax: 0, buyAt: '2027-01-01T10:00:00Z', dayAt: '2027-01-01T10:00:00Z', offerAt: '2027-01-01T10:00:00Z' });
    await go('#/usedin', 'staff');
    const pile = await page.locator('.ub-pileoffer').innerText();
    ok(/Offer \$5\.25 in store credit/.test(pile) && !/cash/i.test(pile), 'A. the pile offer is store credit only: ' + pile.split('\n')[0]);
    ok((await radio('Cash').getAttribute('data-off')) === '1', 'A. Cash is greyed');
    ok((await radio('Store credit').getAttribute('aria-checked')) === 'true', 'A. Store credit is picked');
    ok(/The owner set buying to store credit only\./.test(await visitBox().innerText()), 'A. says why');
    ok(/Use the offer: \$5\.25/.test(await visitBox().innerText()), 'A. the one-tap offer is the credit one');
    await shot('trade-p9-1-creditonly');
    // a tap on the greyed Cash says why and keeps Store credit (fixp11: it said nothing before)
    await radio('Cash').click();
    ok(/Cash is off: the owner set store credit only\./.test(await page.locator('#toasttray').innerText()), 'A. a tap on Cash says why');
    ok((await radio('Store credit').getAttribute('aria-checked')) === 'true', 'A. Store credit stays picked');
    await visitBox().getByLabel("Seller's name").fill('Dana Sample');
    await visitBox().getByLabel('Amount').fill('3');
    await visitBox().getByRole('button', { name: /Save the visit|Send to the owner/ }).click();
    await page.waitForTimeout(400);
    const vs = await page.evaluate(() => SSApp.state().usedin[SSApp.state().site].visits);
    ok(vs.length === 1 && vs[0].deal === 'credit' && !vs[0].cost.cash, 'A. no cash buy is saved (' + JSON.stringify(vs.map(x => x.deal)) + ')');
    // the usual $20 limit: cash is back, offered first
    await fresh({ buyMax: 20, buyAt: '2027-01-01T10:00:00Z' });
    await go('#/usedin', 'staff');
    ok(!((await radio('Cash').getAttribute('data-off')) === '1') && (await radio('Cash').getAttribute('aria-checked')) === 'true', 'A. with a cash limit, Cash is there as before');
  });

  await step('B', async () => {
    const tmp = { name: 'Trade-in week', from: '2027-01-01', to: '2027-01-17', credit: 0.5, buyMax: 0, dayMax: 0 };
    await fresh({ buyMax: 20, buyAt: '2027-01-01T10:00:00Z', offerAt: '2027-01-01T10:00:00Z', tmp });
    await go('#/usedin/buy', 'staff');
    const t = await visitBox().innerText();
    ok(/Trade-in week until Jan 17: store credit only, 50% of sticker\./.test(t), 'B. the rule in force shows to staff');
    ok((await radio('Cash').getAttribute('data-off')) === '1', 'B. Cash greyed during the week');
    ok(/Offer \$7\.50 in store credit/.test(await page.locator('.ub-pileoffer').innerText()), 'B. the credit offer is 50% of the stickers');
    await shot('trade-p9-2-week');
    // after the last day: the usual rules, by themselves
    await fresh({ buyMax: 20, buyAt: '2027-01-01T10:00:00Z', offerAt: '2027-01-01T10:00:00Z', tmp: Object.assign({}, tmp, { from: '2026-12-20', to: '2027-01-01' }) });
    await go('#/usedin', 'staff');
    ok(!/Trade-in week/.test(await visitBox().innerText()) && !((await radio('Cash').getAttribute('data-off')) === '1'), 'B. the day after the last day, the usual rules are back');
    ok(/cash or/.test(await page.locator('.ub-pileoffer').innerText()), 'B. the cash offer is back');
  });

  await step('C', async () => {
    await fresh({ buyMax: 20, buyAt: '2027-01-01T10:00:00Z' });
    await go('#/usedin', 'owner');
    await page.locator('summary', { hasText: 'Pricing rules' }).click();
    await page.locator('.ub-tmpset summary').click();
    const box = page.locator('.ub-tmpset');
    await box.getByLabel('Name of the special rules').fill('Trade-in week');
    await box.getByLabel('First day').fill('2027-01-11');
    await box.getByLabel('Last day').fill('2027-01-17');
    await box.getByLabel('Store credit, percent of our price').fill('50');
    await box.getByLabel('Cash per visit').fill('0');
    await box.getByLabel('Cash a day each').fill('0');
    await box.getByRole('button', { name: 'Save these dates' }).click();
    await page.waitForTimeout(400);
    const t = await page.evaluate(() => SSApp.state().usedin[SSApp.state().site].set.tmp);
    ok(t && t.from === '2027-01-11' && t.to === '2027-01-17' && t.credit === 0.5 && t.buyMax === 0 && t.dayMax === 0 && t.staffMax === undefined, 'C. saved: ' + JSON.stringify(t));
    ok(/Starts Jan 11, ends Jan 17\./.test(await page.locator('.ub-tmpset').innerText()), 'C. says when it starts');
    await go('#/usedin', 'manager');
    await page.locator('summary', { hasText: 'Pricing rules' }).click();
    ok((await page.locator('.ub-tmpset input[name=from]').isDisabled()) && /The owner sets these\./.test(await page.locator('.ub-tmpset').innerText()), 'C. a manager sees them greyed');
  });

  let eid = '';
  await step('D', async () => {
    await go('#/events/plan', 'owner');
    const f = page.locator('main form.evplan').first();
    await f.getByLabel('Name').fill('Trade-in week');
    await f.getByLabel('Kind').selectOption('sale');
    await f.getByLabel('Date', { exact: true }).fill('2027-01-11');
    await f.getByLabel(/Runs until/).fill('2027-01-17');
    await f.getByLabel(/Notes/).fill('store credit only');
    await f.getByRole('button', { name: 'Save the plan' }).click();
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        L = S.events.filter(x => x.title === 'Trade-in week'),
        N = S.shifts.dayNote[S.site] || {},
        days = ['2027-01-10', '2027-01-11', '2027-01-14', '2027-01-17', '2027-01-18'];
      return { n: L.length, x: L[0], notes: days.map(d => (N[d] || {}).t || '') };
    });
    eid = r.x && r.x.id;
    ok(r.n === 1 && r.x.kind === 'sale' && r.x.endDate === '2027-01-17', 'D. one event, a sale, runs until Jan 17');
    ok(!r.notes[0] && r.notes.slice(1, 4).every(t => /Trade-in week/.test(t)) && !r.notes[4], 'D. on each day\'s Schedule note (' + r.notes.join(' | ') + ')');
    ok(/Jan 11 to .*Jan 17/i.test(await page.locator('main').innerText()), 'D. the event page says both days');
    await go('#/events', 'owner');
    ok(/Trade-in week[\s\S]{0,5}Jan 11-17/.test(await page.locator('.evcoming').innerText()), 'D. the list says Jan 11-17');
  });

  await step('E', async () => {
    await go('#/events/' + eid, 'owner');
    await page.getByRole('button', { name: 'Tell the team ›' }).click();
    await page.waitForTimeout(400);
    const n = await page.evaluate(() => (SSApp.state().handoff || []).find(x => x.soon));
    ok(n && n.soon === 'Trade-in week Jan 11-17 (store credit only)', 'E. a Coming up note: ' + (n && n.soon));
    ok(/Told the team/.test(await page.locator('.evtell').innerText()), 'E. the event says it was told');
    await shot('trade-p9-3-told');
    // a clerk opens Today: the note is there (someone else wrote it)
    await page.evaluate(() => {
      const S = SSApp.state();
      S.handoff.forEach(x => {
        if (x.soon) {
          x.by = 'Someone Else';
          x.seen = {};
        }
      });
      SSApp.save(true);
    });
    await go('#/home', 'staff');
    const card = page.locator('.handrule').filter({ hasText: 'Coming up' });
    ok((await card.count()) === 1 && /Trade-in week Jan 11-17 \(store credit only\)/.test(await card.innerText()), 'E. on staff Today');
    await shot('trade-p9-4-today');
    await card.getByRole('button', { name: 'Got it' }).click();
    await page.waitForTimeout(400);
    ok((await page.locator('.handrule').filter({ hasText: 'Coming up' }).count()) === 0, 'E. Got it puts it away');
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
