// Run: node tests/goal-p13-test.js [screenshot folder]
// Pass 13 (bot p27 rescore, bookstore owner with a gift and snack side). app/daysales.js, books.js (department card
// only), june.js, oneoff.js, counter.js, knowhow.js, frontdesk.js, areas.js.
// Demo app, clock pinned to Sun Jan 3 2027, 11 AM (CI is UTC), so Money opens on last month. Made-up store numbers.
//   A. Monthly goal: "Everything but Books" share; Money (last month view too), Today and Ask show "Not books: N% of sales"
//   B. Tax year 2026 with no split says so and takes year totals (cashflow[site].deptYear[2026]); Ask "last year" uses them
//   C. New gift line: "Balsam 4", "Cedar & smoke: 4", "4 Pine" read as 4 each; a warning when scents don't add up;
//      its own title, no used-book lesson; a store without Shopify is told what happens instead of "Send to Shopify"
//   D. A lesson with a starter place ("front") saves once: the store routine gets no room id (the server refused words
//      as a room), keeps the place as words, and is linked before the save (one lesson counts once)
//   E. Part of the day has no "Between guests (rentals)" in a bookstore
//   F. Ring up a sale's tax fold starts with the store's own department Taxed ticks
//   G. Stock links to Changing what you sell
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
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && window.SSJune, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const site = await page.evaluate(() => SSApp.state().site);

  await page.evaluate(s => {
    const S = SSApp.state();
    S.cashflow = S.cashflow || {};
    const c = (S.cashflow[s] = S.cashflow[s] || {});
    c.days = c.days || {};
    c.days['2027-01-02'] = { total: 1000, tax: 50, dept: { books: 700, gifts: 200, food: 100 } };
    SSApp.save(true);
  }, site);

  await step('A', async () => {
    await go('#/money', 'owner');
    await page.waitForSelector('main .goalcard', { timeout: 8000 });
    const h2 = flat(await page.locator('main').innerText());
    ok(/December/.test(h2.slice(0, 600)), 'A. Money opens on last month (December) on Jan 3');
    const opts = await page.locator('select[name=goaldept] option').allInnerTexts();
    ok(opts[1] === 'Everything but Books', 'A. the share choice has "Everything but Books" first (' + opts.join(', ') + ')');
    await page.locator('input[name=goalamt]').fill('30000');
    await page.locator('select[name=goaldept]').selectOption('not:books');
    await page.locator('input[name=goalpct]').fill('20');
    await page.locator('button', { hasText: 'Save goal' }).click();
    await page.waitForTimeout(2500);
    const g = await page.evaluate(s => SSApp.state().cashflow[s].goal, site);
    ok(g && g.dept === 'not:books' && g.pct === 20, 'A. the goal keeps not:books (' + JSON.stringify(g) + ')');
    await page.waitForSelector('main .goalcard', { timeout: 8000 });
    const t = flat(await page.locator('main .goalcard').innerText());
    ok(/January: \$[\d,]+ of \$30,000/.test(t) && /Not books: 30% of sales \(goal 20%\)/.test(t), 'A. Money (last month view) shows the goal with Not books (' + t.slice(0, 160) + ')');
    await shot('goal-p13-a-money');
    await go('#/home', 'owner');
    await page.waitForSelector('main .goalcard', { timeout: 8000 });
    await page.waitForTimeout(800);
    ok(/Not books: 30% of sales \(goal 20%\)/.test(flat(await page.locator('main .goalcard').innerText())), 'A. Today shows Not books');
    const r = await page.evaluate(() => SSJune.answer('how are we doing on the goal').then(r => r.t));
    ok(/Not books: 30% of sales \(goal 20%\)/.test(r), 'A. Ask shows Not books (' + flat(r).slice(0, 100) + ')');
  });

  await step('B', async () => {
    await page.evaluate(() => { SSApp.state().booksYear = 2026; SSApp.save(true); });
    await go('#/books', 'owner');
    const sel = page.locator('select.bkyear');
    if ((await sel.inputValue()) !== '2026') {
      await sel.selectOption('2026');
      await page.waitForTimeout(1200);
    }
    await page.waitForSelector('main .deptcard', { timeout: 10000 });
    const card = page.locator('main .deptcard');
    ok(/No department split was typed for 2026/.test(await card.innerText()), 'B. Tax year 2026 says no split was typed');
    await card.locator('input[name=dy_books]').fill('80,000');
    await card.locator('input[name=dy_gifts]').fill('$15,000');
    await card.locator('input[name=dy_food]').fill('5000');
    await card.locator('button', { hasText: 'Save' }).click();
    await page.waitForTimeout(1200);
    const y = await page.evaluate(s => SSApp.state().cashflow[s].deptYear, site);
    ok(y && y[2026] && y[2026].books === 80000 && y[2026].gifts === 15000 && y[2026].food === 5000, 'B. kept in cashflow[site].deptYear[2026] (' + JSON.stringify(y) + ')');
    await page.waitForSelector('main .deptcard table', { timeout: 8000 });
    const t = flat(await page.locator('main .deptcard').innerText());
    ok(/Gifts & cards \$15,000\.00 15%/.test(t) && /Typed as year totals/.test(t), 'B. the 2026 table from the year totals (' + t.slice(0, 160) + ')');
    await shot('goal-p13-b-taxyear');
    const r = await page.evaluate(() => SSJune.answer('non-book sales last year').then(r => r.t));
    ok(/2026/.test(r) && /Not books: \$20,000\.00 \(20%\)/.test(r), 'B. Ask "non-book sales last year" uses them (' + flat(r).slice(0, 140) + ')');
    const r2 = await page.evaluate(() => SSJune.answer('non-book sales this month').then(r => r.t));
    ok(/This month \(January\)/.test(r2) && /Not books: \$300\.00 \(30%\)/.test(r2), 'B. "this month" says which month (' + flat(r2).slice(0, 100) + ')');
    await page.evaluate(() => { delete SSApp.state().booksYear; SSApp.save(true); });
  });

  await step('C', async () => {
    await go('#/oneoff/line', 'owner');
    const t0 = flat(await page.locator('main').innerText());
    ok(/New gift line/.test(await page.locator('main .head h1, main h1').first().innerText()) && !/Antiques, used goods/.test(t0), 'C. the gift line has its own title');
    ok(!/Buying used books from the public/.test(t0), 'C. no used-book lesson on the gift line');
    const L = page.locator('#oo-line');
    await L.getByLabel('What is it?').fill('Soy candle');
    await L.getByLabel('Case cost ($)').fill('111');
    await L.getByLabel('Pieces in a case').fill('12');
    const v = L.getByLabel('Scents or styles (optional, one a line, with how many)');
    await v.fill('Balsam 4\nCedar & smoke: 4\n4 Pine');
    let t = flat(await L.innerText());
    ok(/3 items: Balsam × 4, Cedar & smoke × 4, Pine × 4/.test(t) && !/your scents add to/.test(t), 'C. "Balsam 4", "Cedar & smoke: 4", "4 Pine" are 4 each (' + (t.match(/3 items:[^.]*/) || [''])[0] + ')');
    await v.fill('Balsam\nCedar x4');
    t = flat(await L.innerText());
    ok(/12 in the case, your scents add to 16/.test(t), 'C. the scents not adding up are flagged (' + (t.match(/⚠️[^.]*\./) || [''])[0] + ')');
    ok(/Send to Shopify/.test(t), 'C. a Shopify store still reads Send to Shopify');
    await shot('goal-p13-c-giftline');
    await page.evaluate(() => { const S = SSApp.state(); S.register = S.register || {}; S.register.sites = S.register.sites || {}; const r = (S.register.sites[S.site] = S.register.sites[S.site] || {}); r.set = Object.assign({}, r.set, { kind: 'square' }); SSApp.save(true); });
    await go('#/oneoff/line', 'owner');
    t = flat(await page.locator('#oo-line').innerText());
    ok(!/Send to Shopify/.test(t) && /add each to your register/.test(t), 'C. a store without Shopify is told to add them to its register');
    await page.evaluate(() => { const S = SSApp.state(); S.register.sites[S.site].set.kind = 'shopify'; SSApp.save(true); });
  });

  await step('D', async () => {
    const before = await page.evaluate(() => ({ on: !!(SSApp.facts && SSApp.facts.ready && SSApp.facts.ready() && SSApp.facts.routines), n: SSApp.facts && SSApp.facts.routines ? SSApp.facts.routines({ site: SSApp.state().site }).length : 0 }));
    await page.evaluate(() => {
      const S = SSApp.state(), k = (S.knowhow = S.knowhow || {});
      k.items = (k.items || []).filter(x => x.id !== 'kp13');
      k.items.push({ id: 'kp13', site: S.site, task: null, area: 'counter', t: 'Ringing up snacks and gift cards', steps: ['Candy is taxed', 'Gift cards: no tax'], why: 'Wrong tax costs the store', where: { zone: 'front', text: 'left drawer' }, photo: '', check: '', whatif: '', status: 'draft', for: 'staff', when: 'during', by: 'Sample', at: '2027-01-02' });
      SSApp.save(true);
    });
    await go('#/capture/kp13/5', 'owner');
    await page.locator('button', { hasText: 'Ready for the team' }).click();
    await page.waitForTimeout(1500);
    const a = await page.evaluate(() => {
      const S = SSApp.state(), x = S.knowhow.items.find(y => y.id === 'kp13'), rs = SSApp.facts && SSApp.facts.routines ? SSApp.facts.routines({ site: S.site }) : [];
      const r = rs.filter(y => y.title === 'Ringing up snacks and gift cards');
      return { rid: x.rid, status: x.status, n: rs.length, r: r.map(y => ({ id: y.id, zone: y.zone, text: y.whereText })) };
    });
    if (before.on) {
      ok(a.r.length === 1 && a.r[0].id === a.rid && /^[0-9a-f-]{36}$/.test(a.rid), 'D. one store routine, linked to the lesson by a uuid (' + JSON.stringify(a) + ')');
      ok(a.r[0] && !a.r[0].zone && /left drawer/.test(a.r[0].text) && a.r[0].text.length > 'left drawer'.length, 'D. the starter place goes as words, not as a room id (' + JSON.stringify(a.r[0]) + ')');
    } else ok(a.status === 'ready', 'D. lesson ready (store facts off in this run)');
    await go('#/teach', 'owner');
    const bar = flat(await page.locator('main').innerText()).match(/(\d+) ready for the team/);
    const cnt = await page.evaluate(() => SSApp.state().knowhow.items.filter(x => x.site === SSApp.state().site && x.status === 'ready' && (x.steps || []).length).length);
    ok(bar && +bar[1] === cnt, 'D. "N ready for the team" counts the lesson once (' + (bar && bar[0]) + ', ' + cnt + ' lessons)');
    ok(!errs.some(e => /doesn.t fit/.test(e)), 'D. no "doesn\'t fit" error');
  });

  await step('E', async () => {
    await go('#/capture/new/0', 'owner');
    const o = await page.locator('select[aria-label="Part of the day"] option').allInnerTexts();
    ok(o.length > 5 && !o.some(x => /Between guests/.test(x)), 'E. no "Between guests (rentals)" in a bookstore (' + o.length + ' parts)');
  });

  await step('F', async () => {
    await page.evaluate(s => { SSApp.state().cashflow[s].depts = [{ id: 'books', n: 'Books', tax: true, m: 42 }, { id: 'gifts', n: 'Gifts', tax: true, m: 50 }, { id: 'food', n: 'Snacks', tax: false, m: 40 }]; SSApp.save(true); }, site);
    await go('#/ringup', 'staff');
    const f = page.locator('main details.taxfold');
    await f.locator('summary').click();
    const t = flat(await f.innerText());
    ok(/^.{0,80}In this store: Books taxed · Gifts taxed · Snacks not taxed\./.test(t) && /candy, soda/.test(t), 'F. the store\'s own Taxed ticks first, then the state line (' + t.slice(0, 140) + ')');
    await shot('goal-p13-f-ringup');
  });

  await step('G', async () => {
    await go('#/stock', 'owner');
    ok((await page.locator('main .giftline a[href="#/changeline"]').count()) === 1, 'G. Stock links to Changing what you sell');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
