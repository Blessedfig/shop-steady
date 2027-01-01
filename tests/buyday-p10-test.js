// Run: node tests/buyday-p10-test.js [screenshot folder]
// Pass 10 (p23, a clerk buying used books on a busy Saturday; p22, an owner linking a trade-in week to an event):
// app/usedin.js, app/events.js. Demo app, clock pinned to Sat Jan 2 2027, 11 AM (CI is UTC):
//   A. the visit being typed comes back after a reload ("Your unsent visit is back"); Take this back puts it back in the form
//   B. Hand back: per book or for the whole bag, with the don't-buy reasons; saved on the visit and shown to the owner
//   C. the words for a seller who wants cash (usual rule, store credit only week); the step has no number; the
//      cash-training refusal is said once and goes when the choice changes; the look-count follows the ticks;
//      the price-tier sticker line leaves out book-club editions when we don't buy them
//   D. Event sign-ups with no event: take their name for the owner; the owner adds them to a planned event
//   E. buying rules <-> a sale event: plan it from the rules (filled in), no sign-ups/tickets/places for a sale, the list
//      says no "0 signed up", "Change buying rules for these days ›"; the Coming up note is cut at a word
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
  const src = fs.readFileSync(path.join(ROOT, 'app/usedin.js'), 'utf8');
  ok(!/Step 6/.test(src), 'C. the screen tip no longer says "Step 6"');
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
  await c.route(/^https:\/\/openlibrary\.org\/search/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"docs":[]}' })); // it answers: no record of it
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

  await step('A', async () => {
    // a seller's name and phone kept for someone who never comes back to the screen go by themselves
    const left = await page.evaluate(() => {
      const at = h => Date.now() - h * 36e5,
        put = (k, x) => localStorage.setItem(k, JSON.stringify(x));
      put('ss-ubvisit:old', { seller: 'Old Sample', phone: '555-0100', kept: at(9) });
      put('ss-ubvisit:new', { seller: 'New Sample', phone: '555-0101', kept: at(1) });
      put('ss-ubvisit-back:p', { v1: { seller: 'Old Sample', sentAt: at(50) }, v2: { seller: 'New Sample', sentAt: at(5) }, kept: at(5) });
      document.dispatchEvent(new Event('ss-lock'));
      return Object.keys(localStorage).filter(k => /^ss-ubvisit/.test(k)).map(k => localStorage.getItem(k)).join(' ');
    });
    ok(!/Old Sample/.test(left) && (left.match(/New Sample/g) || []).length === 2, 'A. an old unsent visit and an old sent one leave the device; newer ones stay');
    await fresh(USUAL);
    await go('#/usedin/buy', 'staff');
    await visitBox().getByLabel("Seller's name").fill('Dana Sample');
    await visitBox().getByLabel("Seller's phone (optional)").fill('555-0142');
    await visitBox().getByLabel('How many books they brought').fill('12');
    await radio('Store credit').click();
    await page.reload();
    await boot();
    await go('#/usedin/buy', 'staff');
    ok((await visitBox().getByLabel("Seller's name").inputValue()) === 'Dana Sample', 'A. the seller is back after a reload');
    ok((await visitBox().getByLabel('How many books they brought').inputValue()) === '12' && (await visitBox().getByLabel("Seller's phone (optional)").inputValue()) === '555-0142', 'A. books brought and phone too');
    ok((await radio('Store credit').getAttribute('aria-checked')) === 'true', 'A. the deal stays Store credit (not back to Cash)');
    ok(/Your unsent visit is back \(Dana Sample\)/.test(await visitBox().innerText()), 'A. says "Your unsent visit is back"');
    await shot('buyday-p10-1-back');
    // over the limit, sent to the owner, then taken back: the form is filled in again
    await radio('Cash').click();
    await visitBox().getByLabel('Amount').fill('25');
    await visitBox().getByRole('button', { name: /Save the visit: it goes to the owner for an OK/ }).click();
    await page.waitForTimeout(500);
    ok((await visitBox().getByLabel("Seller's name").count()) === 0 || (await visitBox().getByLabel("Seller's name").inputValue()) === '', 'A. after sending, the form is empty');
    await visitBox().getByRole('button', { name: 'Take this back' }).first().click();
    await page.waitForTimeout(500);
    ok((await visitBox().getByLabel("Seller's name").inputValue()) === 'Dana Sample' && (await visitBox().getByLabel('Amount').inputValue()) === '25', 'A. Take this back puts the seller and the amount back');
    ok((await visitBox().getByRole('checkbox', { name: /The Odyssey/ }).isChecked()) && (await visitBox().getByRole('checkbox', { name: /Emma/ }).isChecked()), 'A. and the books ticked again');
  });

  await step('B', async () => {
    await fresh(USUAL);
    await go('#/usedin/buy', 'staff');
    await visitBox().locator('.ub-vrow', { hasText: 'Emma' }).getByRole('button', { name: 'Hand back' }).click();
    ok(/Why hand back Emma\?/.test(await visitBox().locator('.ub-hb').innerText()), 'B. "Hand back" on a book asks why');
    const chips = visitBox().locator('.ub-hbchips');
    await chips.getByRole('button', { name: /^Water damage or mold/ }).click();
    ok(await visitBox().getByRole('checkbox', { name: /Emma/ }).isDisabled(), 'B. the book is unticked and marked handed back');
    await chips.getByRole('button', { name: /^Book club editions/ }).click();
    await chips.getByRole('button', { name: /^Book club editions/ }).click();
    ok(/Handed back 3: 2 book club editions, 1 water damage or mold/.test(await visitBox().locator('.ub-hbsay').innerText()), 'B. the count and reasons show');
    await radio('Store credit').click();
    await visitBox().getByLabel("Seller's name").fill('Dana Sample');
    await visitBox().getByLabel('Amount').fill('3');
    await shot('buyday-p10-2-handback');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(500);
    let u = await U();
    const v = u.visits[0];
    ok(v && v.taken === 1 && v.hb && v.hb.n === 3 && v.hb.why['Book club editions'] === 2 && v.brought === 4, 'B. saved on the visit: ' + JSON.stringify(v && { hb: v.hb, taken: v.taken, brought: v.brought }));
    ok(u.lines.find(l => l.id === 'l2').status === 'back', 'B. the handed-back book left the pile');
    await go('#/usedin/visits', 'owner');
    ok(/Handed back 3: 2 book club editions, 1 water damage or mold/.test(await page.locator('.ub-visits').innerText()), "B. shown on the owner's visits list");
    ok(/3 handed back/.test(await page.locator('.ub-month').innerText()), 'B. and in This month');
    // a bag turned down whole
    await fresh(USUAL, true);
    await go('#/usedin/buy', 'staff');
    await visitBox().locator('.ub-allback summary').click();
    await visitBox().locator('.ub-hbchips').getByRole('button', { name: /^Old textbooks/ }).click();
    await visitBox().locator('.ub-hbchips').getByRole('button', { name: /^Old textbooks/ }).click();
    await visitBox().getByLabel('Other reason').fill('Smells of smoke');
    await visitBox().locator('.ub-hb').getByRole('button', { name: 'Add' }).click();
    await visitBox().getByRole('button', { name: 'Save the visit: handed back, nothing bought' }).click();
    await page.waitForTimeout(500);
    u = await U();
    const w = u.visits[0];
    ok(w && w.deal === 'none' && w.taken === 0 && w.status === 'done' && w.hb.n === 3 && w.hb.why['Smells of smoke'] === 1, 'B. a whole bag handed back is a $0 visit: ' + JSON.stringify(w && { deal: w.deal, hb: w.hb, status: w.status }));
    await go('#/usedin/visits', 'owner');
    ok(/nothing bought[\s\S]*Handed back 3: 2 old textbooks, 1 smells of smoke/.test(await page.locator('.ub-visits').innerText()), 'B. the owner sees it');
  });

  await step('C', async () => {
    await fresh(USUAL);
    await go('#/usedin/buy', 'staff');
    const say = await visitBox().locator('.ub-say').innerText();
    ok(/If they want cash, say: "Today we pay up to \$20(\.00)? cash a visit; more needs the owner's OK\."/.test(say), 'C. the usual rule in words: ' + say);
    ok((await visitBox().locator('summary').first().innerText()).trim() === 'Buying these from someone? Record the visit', 'C. the step is named, not numbered');
    await fresh(Object.assign({}, USUAL, { tmp: { name: 'Trade-in week', from: '2027-01-01', to: '2027-01-08', credit: 0.45, buyMax: 0, dayMax: 0 } }));
    await go('#/usedin/buy', 'staff');
    ok(/Say: "This week we're paying store credit only: 45% of our price\. Cash buying is back Jan 9\. You're welcome to take them home\."/.test(await visitBox().locator('.ub-say').innerText()), 'C. store credit only week in words');
    // the cash-training refusal: once, and gone after picking the safe
    await fresh(USUAL);
    await page.evaluate(() => {
      SSApp.drawerOn = () => true;
      SSApp.tillCashOk = () => false;
    });
    await go('#/usedin/buy', 'staff');
    await visitBox().getByLabel("Seller's name").fill('Dana Sample');
    await visitBox().getByLabel('Amount').fill('5');
    await page.evaluate(() => {
      const s = document.querySelector('#ub-visit select[aria-label="Cash from"]');
      s.value = 'drawer';
      s.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(400);
    const alerts = await page.locator('[role=alert]', { hasText: 'cash training' }).count(),
      toasts = await page.locator('#toasttray .toast', { hasText: 'cash training' }).count();
    ok(alerts === 1 && toasts === 0 && (await page.locator('.ub-refuse').count()) === 0, 'C. the refusal is said once (' + alerts + ' alerts, ' + toasts + ' toasts)');
    await visitBox().getByLabel('Cash from').selectOption('other');
    ok((await page.locator('[role=alert]', { hasText: 'cash training' }).count()) === 0, 'C. and goes when the safe is picked');
    ok((await U()).visits.length === 0, 'C. nothing saved by the refused tap');
    await page.evaluate(() => {
      delete SSApp.drawerOn;
    });
    await page.reload();
    await boot();
    // the look-count follows the ticks: a book nothing knows is ticked "Nothing turns up"
    await go('#/usedin', 'staff');
    const isbn = page.getByLabel('ISBN of the used book');
    await isbn.fill('9780000000002');
    await isbn.press('Enter');
    await page.waitForSelector('#ub-draft', { timeout: 10000 });
    await page.locator('#ub-draft').getByRole('radio', { name: 'Good', exact: true }).click();
    const sum = page.locator('#ub-draft details summary');
    ok(/\(1 ticked\)/.test(await sum.innerText()), 'C. "(1 ticked)" for the lookup that found nothing');
    await page.locator('#ub-draft details').getByRole('checkbox', { name: /Nothing turns up/ }).uncheck();
    ok(!/ticked/.test(await sum.innerText()), 'C. unticked: the count goes');
    await page.locator('#ub-draft').getByRole('button', { name: 'Cancel' }).click();
    // the price-tier sticker line (its hint shows with full help)
    await page.evaluate(() => SSApp.setHelpLevel('new'));
    await go('#/usedin', 'staff');
    const tierText = async () => page.locator('details', { hasText: 'Price-tier stickers' }).last().textContent();
    await page.locator('summary', { hasText: 'No barcode? Price-tier stickers' }).click();
    ok(/without an ISBN/.test(await tierText()) && !/book-club/.test(await tierText()), 'C. book-club editions are not on the sticker line while we don\'t buy them');
    await fresh(Object.assign({}, USUAL, { noBuy: ['Water damage or mold: mold spreads'] }));
    await go('#/usedin', 'staff');
    ok(/book-club editions/.test(await tierText()), 'C. and are, when the list doesn\'t have them');
  });

  await step('D', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.site !== S.site);
      SSApp.save(true);
    });
    await go('#/signups', 'staff');
    const main = page.locator('main');
    ok(/No event planned yet\. Take their name for the owner below\./.test(await main.innerText()), 'D. the empty list says what to do');
    const f = page.locator('form.evwait');
    await f.getByLabel('Their name').fill('Pat Sample');
    await f.getByLabel('How many').fill('2');
    await f.getByLabel(/Which event/).fill('Poetry night');
    await f.getByLabel(/Phone or email/).fill('555-0199');
    await shot('buyday-p10-3-waitlist');
    await f.getByRole('button', { name: 'Save for the owner' }).click();
    await page.waitForTimeout(500);
    const a = await page.evaluate(() => SSApp.knowAsksAbout(x => !!x.evw)[0]);
    ok(a && a.evw.n === 'Pat Sample' && a.evw.qty === 2 && /Poetry night/.test(a.q) && !/555/.test(a.q), 'D. saved as an ask for the owner (no phone in its words)');
    const ph = await page.evaluate(id => ((SSApp.state().custmem[SSApp.state().site] || {}).evc || {})[id], a.evw.id);
    ok(ph && ph.ph === '555-0199', 'D. the phone in the private area');
    // the owner plans one and adds them
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events.push({ id: 'evp', site: S.site, plan: true, title: 'Poetry night', kind: 'other', date: '2027-01-20', signups: [], people: 0, partners: [], raised: 0, hours: 0, price: 0 });
      SSApp.save(true);
    });
    await go('#/events', 'owner');
    const card = page.locator('.evwaits');
    ok(/Waiting for an event \(1\)[\s\S]*Pat Sample ×2[\s\S]*555-0199/.test(await card.innerText()), 'D. the owner sees the name on Events');
    await card.getByRole('button', { name: 'Add to its sign-ups' }).click();
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        x = S.events.find(e => e.id === 'evp'),
        s = x.signups[0];
      return { s, ct: ((S.custmem[S.site] || {}).evc || {})[s && s.id], left: SSApp.knowAsksAbout(y => !!y.evw && !y.done).length };
    });
    ok(r.s && r.s.n === 'Pat Sample' && r.s.qty === 2 && r.ct && r.ct.ph === '555-0199' && r.left === 0, 'D. added to its sign-ups with the phone, and the ask answered');
  });

  let eid = '';
  await step('E', async () => {
    await fresh(Object.assign({}, USUAL, { tmp: { name: 'Trade-in week', from: '2027-01-11', to: '2027-01-17', credit: 0.45, buyMax: 0, dayMax: 0 } }));
    await go('#/usedin', 'owner');
    await page.locator('summary', { hasText: 'Pricing rules' }).click();
    await page.locator('.ub-tmpev a', { hasText: 'Plan it as an event and tell the team' }).click();
    await page.waitForTimeout(800);
    const f = page.locator('main form.evplan').first();
    ok((await f.getByLabel('Name').inputValue()) === 'Trade-in week' && (await f.getByLabel('Kind').inputValue()) === 'sale', 'E. the plan is filled in: name and kind');
    ok((await f.getByLabel('Date', { exact: true }).inputValue()) === '2027-01-11' && (await f.getByLabel(/Runs until/).inputValue()) === '2027-01-17', 'E. same days');
    ok(/Store credit only, 45% of sticker\./.test(await f.getByLabel(/Notes/).inputValue()), 'E. the rule in the note');
    ok((await f.getByLabel(/Places/).isHidden()) && (await f.getByLabel(/Ticket price/).isHidden()), 'E. a sale has no places or ticket price');
    await shot('buyday-p10-4-planned');
    await f.getByLabel(/Notes/).fill('Store credit only all week, 45% of sticker. No cash buys. Expect bags of books Saturday (busy) and plan extra hands');
    await f.getByRole('button', { name: 'Save the plan' }).click();
    await page.waitForTimeout(800);
    eid = await page.evaluate(() => (SSApp.state().events.find(x => x.title === 'Trade-in week' && x.plan) || {}).id);
    ok(!!eid && (await page.locator('.evsignups').count()) === 0, 'E. the sale event page has no Sign-ups card');
    ok((await page.locator('.evrules a', { hasText: 'Change buying rules for these days' }).count()) === 1, 'E. "Change buying rules for these days ›" is there');
    await page.getByRole('button', { name: 'Tell the team ›' }).click();
    await page.waitForTimeout(400);
    const soon = await page.evaluate(() => ((SSApp.state().handoff || []).find(x => x.soon) || {}).soon || '');
    const inner = (/\((.*)\)$/.exec(soon) || [])[1] || '';
    ok(/…\)$/.test(soon) && (inner.match(/\(/g) || []).length === (inner.match(/\)/g) || []).length, 'E. the Coming up note is cut with "…" and brackets closed: ' + soon);
    const words = inner.replace(/…\)*$/, '').split(' ');
    ok(/\b(books|Saturday|busy)\b/.test(words[words.length - 1]) || 'Store credit only all week, 45% of sticker. No cash buys. Expect bags of books Saturday (busy) and plan extra hands'.split(/[ ()]/).includes(words[words.length - 1].replace(/[()]/g, '')), 'E. cut at a whole word: "' + words[words.length - 1] + '"');
    await go('#/events', 'owner');
    const row = await page.locator('.evcoming').innerText();
    ok(/Trade-in week/.test(row) && !/signed up/.test(row.split('\n').find(l => /Jan 11-17/.test(l)) || ''), 'E. the list row has no "0 signed up"');
    await go('#/usedin', 'owner');
    await page.locator('summary', { hasText: 'Pricing rules' }).click();
    ok(/Planned as an event: Trade-in week/.test(await page.locator('.ub-tmpset').innerText()), 'E. the rules link to the planned event');
    await go('#/events/' + eid, 'owner');
    await page.locator('.evrules a').click();
    await page.waitForTimeout(700);
    ok(/#\/usedin\/rules$/.test(await page.evaluate(() => location.hash)) && (await page.locator('.ub-tmpset').evaluate(x => x.open)), 'E. the event opens the buying rules for its days');
    ok(/Days from the event "Trade-in week"/.test(await page.locator('.ub-tmpset').innerText()) && (await page.locator('.ub-tmpset input[name=from]').inputValue()) === '2027-01-11', 'E. the days are filled in from the event');
    await go('#/signups', 'staff');
    ok(!/Trade-in week/.test(await page.locator('main').innerText()), 'E. a sale is not on Event sign-ups');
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
