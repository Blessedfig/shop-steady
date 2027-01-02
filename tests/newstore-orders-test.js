// A brand-new store's first customer order, and the first questions its owner asks. All names are made up.
//   A. a book approved at the counter keeps its supplier, publisher, price and date, and can be recorded straight away
//   B. a request waiting for the owner leads "Needs you"
//   C. another store never sees the first store's own town, suppliers or stories as its own
//   D. Ask answers everyday questions, and still finds the old answers
// Run: node tests/newstore-orders-test.js
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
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

(async () => {
  const b = await chromium.launch(),
    ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });
  await ctx.route('https://shop.test/**', r => {
    let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage(),
    errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  await p.goto('https://shop.test/shop-steady/app/?demo#/home');
  await p.locator('main .view').first().waitFor();
  await p.waitForTimeout(800);
  const go = async h => {
    await p.evaluate(x => {
      location.hash = x;
      SSApp.route();
    }, h);
    await p.waitForTimeout(400);
  };
  const main = () => p.locator('main').innerText();

  // ---------- B, then A ----------
  const promised = await p.evaluate(() => {
    window.STUBE.other = true;
    const A = SSApp,
      s = A.state(),
      day = A.addDays(A.isoDay(new Date()), 2); // Amazon's fastest: two days, one less than its usual three
    s.tier = 'owner';
    s.wants = { list: [] };
    s.wants.list.push({
      id: 'w1',
      site: s.site,
      at: new Date().toISOString(),
      by: 'Kayla',
      text: 'The Women',
      title: 'The Women',
      author: 'Kristin Hannah',
      isbn: '9781250178633',
      pub: "St. Martin's Press",
      list: 30,
      price: 30,
      name: 'Marge Hill',
      contact: '715-555-0188',
      status: 'request',
      pick: { id: 'amazonFast', t: 'Amazon (Prime / fastest shipping)', cost: 18, margin: 0.4, at: day },
    });
    A.save();
    return day;
  });
  const firsts = await p.evaluate(() =>
    SSAreas.needs
      .flatMap(f => f() || [])
      .filter(x => x.first)
      .map(x => x.t),
  );
  ok(
    firsts.some(t => /customer book request waiting for your OK/.test(t)),
    'B. a customer request waiting for an OK goes to the top of Needs you',
  );

  await go('#/wantbook');
  await p.getByRole('button', { name: 'OK, put it on the order list' }).click();
  await p.waitForTimeout(700);
  const t = await main();
  ok(!/undefined/.test(t), 'A. nothing on the next screen says "undefined"');
  ok((await p.getByLabel('Publisher').inputValue()) === 'macmillan', "A. St. Martin's Press is still Macmillan");
  ok((await p.getByLabel('Buy from').inputValue()) === 'amazon', 'A. still from Amazon');
  ok(!/add the ISBN/.test(t), 'A. the ISBN is there, so it is not asked for');
  ok(!/skipped:|first \(or mark what you found\)/.test(t), 'A. no other supplier has to be cleared first');
  const placed = p.getByRole('button', { name: 'I placed this order' });
  ok(await placed.isEnabled(), 'A. "I placed this order" can be tapped right away');
  await placed.click({ timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(500);
  const o = await p.evaluate(() => {
    const c = SSApp.peopleData().customers[SSApp.state().site].find(x => x.n === 'Marge Hill');
    return c && c.orders[0];
  });
  ok(
    o && o.ven === 'Amazon Business' && o.cost === 18 && o.price === 30,
    'A. saved with the supplier, cost and price that were approved',
  );
  ok(o && o.expect === promised, 'A. saved with the day the customer was told (' + (o && o.expect) + ')');

  // Another supplier picked afterwards was not approved: the usual checks come back
  const other = await p.evaluate(() => {
    const L = SSListOrder,
      l = { ch: 'amazon', okCh: 'amazon', okLead: 2, isbn: '9781250178633', g: 'macmillan' };
    return [L.unchecked(l, {}).length, L.unchecked(Object.assign({}, l, { ch: 'ebay' }), {}).length, L.leadOf(l, {})];
  });
  ok(other[0] === 0 && other[1] > 0 && other[2] === 2, 'A. changing the supplier brings the checks back');

  // ---------- C ----------
  await go('#/wantbook');
  ok(!/Dec 5|a week was too slow/.test(await main()), "C. no story from the first store's own counter");
  await go('#/tobuy');
  ok(!/bill is paid/.test(await main()), "C. no word on the first store's Faire bill");
  const words = await p.evaluate(() => {
    const own = SSListOrder.blocked('Ingram');
    window.STUBE.other = false;
    const home = SSListOrder.blocked('Ingram');
    window.STUBE.other = true;
    return [own, home];
  });
  ok(!/store doesn't buy/.test(words[0]) && /store doesn't buy/.test(words[1]), "C. Ingram: the home store's rule only");
  await go('#/vendorbasics');
  ok(!/does not use Ingram/.test(await p.locator('main').textContent()), 'C. vendor basics: no store rule as fact');
  await go('#/trends');
  await p.locator('main .chip').first().waitFor({ state: 'attached' });
  const chips = await p.locator('main .chip').allTextContents();
  ok(chips.includes('Check a vendor') && !chips.includes('Can order today'), 'C. no supplier account is said to be open');

  // ---------- D ----------
  const ask = (tier, q) =>
    p.evaluate(
      async ([k, x]) => {
        SSApp.state().tier = k;
        const r = await SSJune.answer(x);
        return r.t + ' ' + (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : '')).join(' ');
      },
      [tier, q],
    );
  for (const [tier, q, want] of [
    ['owner', 'did I make money today', /#\/money/],
    ['owner', 'are we making money?', /#\/money/],
    ['owner', 'what do I do tomorrow', /#\/schedule/],
    ['staff', 'clock out', /#\/clock/],
    ['staff', 'How do I clock out?', /#\/clock/],
    ['staff', 'when am I working', /#\/schedule/],
    ['staff', 'opening checklist', /#\/checklists/],
    ['staff', 'how do I close', /#\/checklists/],
    ['staff', 'count the drawer', /#\/till/],
    ['staff', 'how do I take a card', /#\/ringup/],
    ['staff', "a customer wants a book we don't have", /#\/(wantbook|neworder)/],
    ['staff', 'a customer hurt themselves', /911[^]*#\/away\/hurt/],
    ['owner', 'how do I add an employee', /#\/team/],
    ['owner', 'how do I pay my employee', /#\/payroll/],
    ['owner', 'how do I add a book', /#\/inventory/],
    ['owner', 'how much did we sell yesterday', /#\/sales/],
    ['owner', 'I forgot my password', /sign-in code/],
    // these had the right answer before, and keep it
    ['staff', 'we ran out of bags', /#\/away\/supplies/],
    ['owner', 'Sam forgot to clock out', /#\/timesheets/],
    ['owner', 'how do I close the month', /#?\/?money|Close /i],
  ]) {
    const a = await ask(tier, q);
    ok(want.test(a), 'D. ' + tier + ': "' + q + '"' + (want.test(a) ? '' : ' got: ' + a.slice(0, 140)));
  }
  const clerk = await ask('staff', 'did we make a profit this month');
  ok(/owner/i.test(clerk) && !/#\/money|\$/.test(clerk), 'D. a clerk asking about profit is sent to the owner');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
