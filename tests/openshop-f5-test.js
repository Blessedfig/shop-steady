// Run: node tests/openshop-f5-test.js [screenshot folder]
// Feature 5 (Dec 31, Christian OK'd the list): opening a new bookstore (app/openshop.js, #/openshop). Demo app, clock
// pinned to Thu Dec 31 2026, 11 AM:
//   A. rules: the budget total, reserve months, progress (first stage with a step left)
//   B. the owner's page: 8 stages, each with a "When not to" line; a tick saves in the owner-only 'bizplan' area; a step
//      done on its own screen (EIN in Start or register a business) ticks itself
//   C. the startup budget: no dollar ranges, total and months of reserve, saved
//   D. Today: no card while the store has sales; "We're not open yet" shows "Stage N of 8 · X of Y steps"; Hide from Today
//   E. managers and staff can't open it; 'bizplan' is owner only in sync.js
//   F. another kind of store (a cafe) reads in its own words: no book club, no used books
//   G. What it takes links to it while the store isn't selling
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const O = require(path.join(ROOT, 'app', 'openshop.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. rules
{
  const b = O.budget({ stock: 20000, fixtures: '5000', reserve: 9000, mo: 3000, signs: '' });
  ok(
    b.total === 34000 && b.start === 25000 && b.reserve === 9000 && b.months === 3 && b.filled === 3,
    'A. budget: total, to open, reserve, 3 months (' + JSON.stringify(b) + ')',
  );
  ok(O.budget({ reserve: 1000 }).months === null && O.budget({}).total === 0, 'A. no monthly costs: no months figure');
  const st = [{ steps: [{ id: 'a' }, { id: 'b' }] }, { steps: [{ id: 'c' }] }, { steps: [{ id: 'd' }] }];
  const p = O.progress(st, x => x.id === 'a' || x.id === 'b' || x.id === 'd');
  ok(
    p.stage === 2 && p.of === 3 && p.done === 3 && p.all === 4 && p.next.id === 'c',
    'A. progress: stage 2 of 3, 3 of 4, next c',
  );
  ok(O.progress(st, () => true).next === null, 'A. all done: no next step');
}

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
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
    rt.fulfill({
      status: 200,
      body: fs.readFileSync(fl),
      contentType: types[path.extname(fl)] || 'application/octet-stream',
    });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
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
  const flat = t =>
    String(t || '')
      .replace(/\s+/g, ' ')
      .trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const op = () =>
    page.evaluate(() => {
      const S = SSApp.state();
      return ((S.bizplan || {})[S.site] || {}).open || {};
    });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    if (S.bizplan && S.bizplan[S.site]) delete S.bizplan[S.site].open;
    if (S.govpath && S.govpath.done) delete S.govpath.done.ein;
    S.tax = S.tax || {};
    delete S.tax.notOpen;
    SSApp.save(true);
  });

  await step('D1', async () => {
    await go('#/home', 'owner');
    ok(!/Opening a bookstore/.test(await txt()), 'D. a store with sales: no opening card on Today');
  });

  await step('B', async () => {
    await go('#/openshop', 'owner');
    let t = flat(await page.locator('main').textContent());
    ok(/Opening a bookstore/.test(t) && /Stage 1 of 8 · 0 of \d+ steps/.test(t), 'B. the page: Stage 1 of 8');
    ok((await page.locator('main details.os-stage').count()) === 8, 'B. 8 stages');
    ok(
      (await page.locator('main .os-not').count()) === 8 &&
        /When not to: don't sign a lease before you know your numbers/.test(t) &&
        /don't buy all your stock on terms/.test(t),
      'B. every stage has a "When not to" line',
    );
    ok(/Talk to two bookstore owners/.test(t), 'B. bookstore words first');
    await page.getByLabel('Count the hours').check();
    await page.waitForTimeout(400);
    let o = await op();
    ok(o.tick && o.tick.hours === '2026-12-31', 'B. a tick saves in bizplan[site].open (owner-only area)');
    ok(/0?1 of \d+ steps/.test(await txt()), 'B. the count goes up');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.govpath = S.govpath || {};
      S.govpath.done = S.govpath.done || {};
      S.govpath.done.ein = { st: 'done', on: '2026-12-30' };
      SSApp.save(true);
    });
    await go('#/openshop', 'owner');
    const row = page.locator('main li.os-step', { hasText: 'Get your EIN' });
    ok(
      (await row.locator('input').isChecked()) &&
        (await row.locator('input').isDisabled()) &&
        /Done in the app/.test(await row.textContent()),
      'B. EIN done in Start or register a business ticks itself',
    );
    ok(/#\/govpath$/.test(await row.locator('a').getAttribute('href')), 'B. the step links to the screen that does it');
    await shot('openshop-1-page');
  });

  await step('C', async () => {
    await go('#/openshop/budget', 'owner');
    const card = page.locator('#os-budget');
    let t = flat(await card.innerText());
    ok(/no dollar ranges/.test(t) && !/\$\d[\d,]* ?(to|-) ?\$\d/.test(t), 'C. boxes only, no made-up dollar ranges');
    await card.getByLabel('Opening stock (books, new and used) ($)').fill('20,000');
    await card.getByLabel('Shelves, tables and fixtures ($)').fill('5000');
    await card.getByLabel('Reserve: cash kept back for slow months ($)').fill('$9,000');
    await card.getByLabel('Monthly costs once open (rent, pay, bills) ($)').fill('3000');
    await card.getByLabel('Monthly costs once open (rent, pay, bills) ($)').blur();
    await page.waitForTimeout(300);
    t = flat(await card.innerText());
    ok(/Total: \$34,000\.00 \(\$25,000\.00 to open, \$9,000\.00 kept back\)/.test(t), 'C. total, to open, kept back');
    ok(
      /covers about 3 months of costs/.test(t) && /common goal is 3 months of fixed costs/.test(t),
      "C. months of reserve, with the cash lesson's goal",
    );
    const o = await op();
    ok(o.bud.stock === 20000 && o.bud.reserve === 9000 && o.mo === 3000, 'C. saved');
    await go('#/openshop', 'owner');
    ok(
      await page.locator('main li.os-step', { hasText: 'Fill in your startup budget' }).locator('input').isChecked(),
      'C. the budget step ticks itself',
    );
    await shot('openshop-2-budget');
  });

  await step('D2', async () => {
    await page.getByLabel("We're not open yet (taxes count from the first sale)").check();
    await page.waitForTimeout(300);
    ok(
      await page.evaluate(() => SSApp.state().tax.notOpen === '2026-12-31'),
      'D. "We\'re not open yet" keeps the same answer as Quick start',
    );
    await go('#/home', 'owner');
    const c = page.locator('main .openshop-today');
    const t = flat(await c.innerText());
    ok(/Stage \d of 8 · \d+ of \d+ steps/.test(t) && /Next: /.test(t), 'D. Today: ' + t.slice(0, 80));
    await shot('openshop-3-today');
    await c.getByRole('button', { name: 'Hide from Today' }).click();
    await page.waitForTimeout(400);
    ok(!(await page.locator('main .openshop-today').count()) && (await op()).hide === true, 'D. Hide from Today');
  });

  await step('E', async () => {
    for (const tier of ['manager', 'staff']) {
      await go('#/openshop', tier);
      ok(!/Startup budget|Stage \d of 8/.test(await txt()), 'E. ' + tier + ' cannot open it');
    }
    const sync = fs.readFileSync(path.join(ROOT, 'app', 'sync.js'), 'utf8');
    const only = (sync.match(/const OWNER_ONLY = \[([^\]]*)\]/) || [])[1] || '';
    ok(/'bizplan'/.test(only), 'E. bizplan is an owner-only area in sync.js');
  });

  await step('F', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site] = Object.assign({}, S.setup[S.site], { type: 'cafe' });
      delete S.mods[S.site];
      SSApp.save(true);
    });
    await go('#/openshop', 'owner');
    const t = await txt();
    ok(
      /Opening your store/.test(t) && !/book club|used books|bookstore owners|Decide your book mix/i.test(t),
      'F. a cafe: its own words, no book-only steps',
    );
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].type = 'bookstore';
      delete S.mods[S.site];
      SSApp.save(true);
    });
  });

  await step('G', async () => {
    await go('#/whatittakes/bookstore', 'owner');
    ok(
      (await page.locator('main a[href="#/openshop"]').count()) > 0,
      'G. What it takes links to the path while not selling',
    );
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
