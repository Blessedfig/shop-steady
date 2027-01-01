// Run: node tests/dept-p12-test.js [screenshot folder]
// Pass 12 (bot p27, bookstore owner growing a gift and snack side). app/changeline.js, daysales.js, books.js, areas.js,
// oneoff.js, june.js, knowhow.js, counter.js, frontdesk.js, shell.js (front desk Menu), compare.js.
// Demo app, clock pinned to Thu Jan 14 2027, 11 AM (CI is UTC). Made-up store numbers.
//   A. Changing what you sell: every box saves as typed ("Saved ✓") and is still there after a reload (step 1 and 5)
//   B. Today's sales: optional split by department, saved as dept; more than the total is refused; Money and Tax year
//      show Sales by department with a margin per department; #/sales/depts renames and saves
//   C. Monthly goal: set on Money, "January: $X of $22,000" and "Gifts & cards: N% of sales (goal 20%)" on Money and Today
//   D. Ask the app: margin math ($9.25 at 50% = $18.50), keystone, set/see the goal, non-book sales, snacks taxed
//   E. New gift line: case cost and pieces give the shelf price (.99 rounding), scents become items in today's batch
//   F. Tax teaching: Ring up a sale has the food/candy fold; a rule lesson's quick check is True or false
//   G. Front desk: Training in the Menu; a store lesson about ringing up shows on Ring up a sale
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
  await page.clock.install({ time: new Date('2027-01-14T11:00:00') });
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
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && window.SSJune, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const site = await page.evaluate(() => SSApp.state().site);

  await step('A', async () => {
    await go('#/changeline', 'owner');
    // typed one after another with no pause and no Tab, the way the bot's driver did
    const typeIn = async (l, v) => {
      const x = page.getByLabel(l, { exact: true });
      await x.click();
      await x.pressSequentially(v, { delay: 5 });
    };
    await typeIn('Moving away from', 'Used books');
    await typeIn('Moving toward', 'Gifts and snacks');
    await typeIn('The number that means it is working', 'Gifts are a fifth of sales');
    await page.getByLabel('Check it on', { exact: true }).fill('2027-06-30');
    await typeIn('Hours a week the old line takes you', '12');
    await page.waitForTimeout(700);
    ok(/Saved ✓/.test(await page.locator('#cl-decide .cl-saved').innerText()), 'A. "Saved ✓" by the plan boxes');
    await page.locator('#cl-phaseout summary').first().click();
    await page.locator('#cl-phaseout').getByLabel('Start the phase-out on').fill('2027-02-01');
    const notes = page.locator('#cl-phaseout textarea');
    await notes.click();
    await notes.pressSequentially('One shelf a week', { delay: 5 });
    await page.waitForTimeout(700);
    await page.reload();
    await boot();
    const c = await page.evaluate(() => SSApp.state().changeline[SSApp.state().site]);
    ok(c.from === 'Used books' && c.to === 'Gifts and snacks' && c.number === 'Gifts are a fifth of sales' && c.checkOn === '2027-06-30' && c.hoursOld === '12', 'A. every step 1 box is kept after a reload (' + JSON.stringify([c.to, c.number, c.checkOn, c.hoursOld]) + ')');
    ok(c.start === '2027-02-01' && c.notes.phaseout === 'One shelf a week', 'A. step 5 date and notes are kept (' + JSON.stringify([c.start, c.notes.phaseout]) + ')');
    await go('#/changeline', 'owner');
    ok((await page.getByLabel('Moving toward', { exact: true }).inputValue()) === 'Gifts and snacks', 'A. the box shows it again');
  });

  await step('B', async () => {
    await go('#/sales/2027-01-13', 'owner');
    await page.locator('input[name=total]').fill('1000');
    await page.locator('summary', { hasText: 'Split by department' }).click();
    await page.locator('input[name=dp_books]').fill('700');
    await page.locator('input[name=dp_gifts]').fill('250');
    await page.locator('input[name=dp_food]').fill('90');
    ok(/more than the total/.test(await page.locator('.deptsay').innerText()), 'B. the split says when it is more than the total');
    await page.locator('main form button[type=submit]').first().click();
    await page.waitForTimeout(500);
    let d = await page.evaluate(s => (((SSApp.state().cashflow || {})[s] || {}).days || {})['2027-01-13'], site);
    ok(!d || !d.dept, 'B. more than the total is not saved');
    await page.locator('input[name=dp_books]').fill('600');
    await page.locator('main form button[type=submit]').first().click();
    await page.waitForTimeout(700);
    d = await page.evaluate(s => SSApp.state().cashflow[s].days['2027-01-13'], site);
    ok(d && d.total === 1000 && JSON.stringify(d.dept) === JSON.stringify({ books: 600, gifts: 250, food: 90 }), 'B. the day keeps dept (' + JSON.stringify(d) + ')');
    await go('#/money', 'owner');
    await page.waitForSelector('main .deptcard', { timeout: 8000 });
    const m = flat(await page.locator('main .deptcard').innerText());
    ok(/Gifts & cards \$250\.00 26\.6% \$125\.00 at 50%/.test(m) && /Books \$600\.00 63\.8% \$252\.00 at 42%/.test(m), 'B. Money: Sales by department with a margin each (' + m.slice(0, 160) + ')');
    const est = await page.evaluate(() => SSApp.daySales.thisMonth(false).then(x => x.cogsEst));
    ok(!est || est.dept, 'B. Money\'s item-cost estimate uses the departments\' margins when it estimates (' + JSON.stringify(est) + ')');
    await go('#/books', 'owner');
    await page.waitForSelector('main .deptcard', { timeout: 10000 });
    ok(/Sales by department, 2027/.test(await page.locator('main .deptcard').innerText()), 'B. Tax year shows the split');
    await go('#/sales/depts', 'owner');
    await page.locator('.depteditor input[type=text]').nth(2).fill('Cards and gifts');
    await page.locator('button', { hasText: 'Save departments' }).click();
    await page.waitForTimeout(300);
    const dl = await page.evaluate(s => SSApp.state().cashflow[s].depts, site);
    ok(dl && dl[1].n === 'Cards and gifts' && dl[1].m === 50 && /Saved ✓/.test(await page.locator('.depteditor').innerText()), 'B. departments renamed and saved (' + JSON.stringify(dl) + ')');
    ok(/Taxed differently in Wisconsin/.test(await page.locator('.depteditor').innerText()) || /taxed differently/i.test(await page.locator('.depteditor').innerText()), 'B. the editor says food and candy are taxed differently');
    await page.evaluate(s => { delete SSApp.state().cashflow[s].depts; SSApp.save(true); }, site);
    await shot('dept-p12-b-depts');
  });

  await step('C', async () => {
    await go('#/money', 'owner');
    await page.waitForSelector('main .goalcard', { timeout: 8000 });
    await page.locator('input[name=goalamt]').fill('22000');
    await page.locator('select[name=goaldept]').selectOption('gifts');
    await page.locator('input[name=goalpct]').fill('20');
    await page.locator('button', { hasText: 'Save goal' }).click();
    await page.waitForTimeout(2500);
    const g = await page.evaluate(s => SSApp.state().cashflow[s].goal, site);
    ok(g && g.amt === 22000 && g.dept === 'gifts' && g.pct === 20, 'C. the goal is saved (' + JSON.stringify(g) + ')');
    const t = flat(await page.locator('main .goalcard').innerText());
    ok(/January: \$[\d,]+ of \$22,000/.test(t) && /Gifts & cards: 26\.6% of sales \(goal 20%\)/.test(t), 'C. Money: "January: $X of $22,000" and the share (' + t.slice(0, 140) + ')');
    await shot('dept-p12-c-money');
    await go('#/home', 'manager');
    await page.waitForSelector('main .goalcard', { timeout: 8000 });
    ok(/January: \$[\d,]+ of \$22,000/.test(await page.locator('main .goalcard').innerText()), 'C. Today shows the goal (manager)');
    await go('#/home', 'staff');
    ok(!(await page.locator('main .goalcard').count()), 'C. front desk does not see it');
  });

  await step('D', async () => {
    await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });
    const ask = q => page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : a[1].href)) })), q);
    let r = await ask('what price for 50% margin on a $9.25 cost');
    ok(/\$18\.50/.test(r.t) && /keystone/i.test(r.t), 'D. 50% margin on $9.25 is $18.50 (' + flat(r.t).slice(0, 80) + ')');
    r = await ask('candles cost 9.25, what should I charge for 40% margin');
    ok(/\$15\.42/.test(r.t), 'D. 40% margin on $9.25 is $15.42 (' + flat(r.t).slice(0, 80) + ')');
    r = await ask('set a monthly goal');
    ok(r.acts.includes('#/money/goal'), 'D. "set a monthly goal" opens the goal box');
    r = await ask('how are we doing on the goal');
    ok(/of \$22,000/.test(r.t) && /Gifts & cards: 26\.6%/.test(r.t), 'D. the goal so far (' + flat(r.t).slice(0, 90) + ')');
    r = await ask('non-book sales this month');
    ok(/Not books: \$340\.00 \(36\.2%\)/.test(r.t), 'D. non-book sales this month (' + flat(r.t).slice(0, 120) + ')');
    r = await ask('are snacks and candy taxed');
    ok(/candy, soda/.test(r.t) && !/Not sure/.test(r.t), 'D. snacks and candy taxed (' + flat(r.t).slice(0, 80) + ')');
  });

  await step('E', async () => {
    await go('#/stock', 'owner');
    ok((await page.locator('main a[href="#/oneoff/line"]').count()) >= 1, 'E. Stock links to New gift line');
    await go('#/oneoff/line', 'owner');
    const L = page.locator('#oo-line');
    await L.getByLabel('What is it?').fill('Soy candle 8 oz');
    await L.getByLabel('Case cost ($)').fill('111');
    await L.getByLabel('Pieces in a case').fill('12');
    await L.getByLabel('Scents or styles (optional, one a line, with how many)').fill('Lavender x 12\nCedar x 6');
    const t = flat(await L.innerText());
    ok(/Cost a piece \$9\.25 · shelf price \$18\.99 · margin 51\.3%/.test(t) && /Keystone \(twice the cost\) would be \$18\.50/.test(t), 'E. the shelf price from the case cost (' + (t.match(/Cost a piece[^.]*\.\d\d[^%]*%/) || [''])[0] + ')');
    await L.getByLabel('Round prices to').selectOption('50');
    ok(/shelf price \$18\.50/.test(flat(await L.innerText())), 'E. .50 rounding gives $18.50');
    await shot('dept-p12-e-giftline');
    await L.locator('button', { hasText: 'Add 2 items' }).click();
    await page.waitForTimeout(500);
    const lines = await page.evaluate(s => (SSApp.state().oneoff[s].lines || []).filter(l => /Soy candle/.test(l.title)).map(l => [l.title, l.price, l.qty, l.cost, l.cat]), site);
    ok(JSON.stringify(lines) === JSON.stringify([['Soy candle 8 oz - Lavender', 18.5, 12, 9.25, 'Gift'], ['Soy candle 8 oz - Cedar', 18.5, 6, 9.25, 'Gift']]), 'E. one item per scent in today\'s batch (' + JSON.stringify(lines) + ')');
  });

  await step('F', async () => {
    await go('#/ringup', 'staff');
    const f = page.locator('main details.taxfold');
    ok((await f.count()) === 1, 'F. Ring up a sale has "Food, candy or a gift card? Taxed differently"');
    await f.locator('summary').click();
    ok(/candy, soda/.test(await f.innerText()), 'F. the fold names candy and soda');
    const q = await page.evaluate(() => {
      const S = SSApp.state();
      const k = (S.knowhow = S.knowhow || {});
      k.items = (k.items || []).filter(x => x.id !== 'kp12');
      k.items.push({ id: 'kp12', site: S.site, task: null, area: 'counter', t: 'Ringing up snacks and candles', steps: ['Candy is taxed', 'Plain snacks like nuts are not taxed', 'Candles are taxed'], why: '', where: { zone: '', text: '' }, status: 'ready', for: 'staff', when: 'during', by: 'Sample', at: '2027-01-10' });
      SSApp.save(true);
      return true;
    });
    await go('#/know/kp12', 'staff');
    const t = await txt();
    ok(/True or false: "/.test(t) && !/What do you do first\?/.test(t), 'F. a rule lesson asks True or false (' + (t.match(/True or false: "[^"]*"/) || [''])[0] + ')');
    ok(/taxed differently|Taxed differently/.test(t), 'F. a lesson about tax shows the state rule line');
  });

  await step('G', async () => {
    await go('#/ringup', 'staff');
    ok((await page.locator('main .knowon a[href="#/know/kp12"]').count()) === 1, 'G. the store lesson shows on Ring up a sale');
    const menu = await page.evaluate(() => [...document.querySelectorAll('#menuLinks a')].map(a => a.getAttribute('href')));
    ok(menu.includes('#/training'), 'G. Training is in the front desk Menu');
    await shot('dept-p12-g-ringup');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
