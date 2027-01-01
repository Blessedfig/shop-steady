// Run: node tests/open-p5-test.js [screenshot folder]
// Pass 5 (bot p11: a new owner opening a bookstore in Iowa, not open yet). Demo app, clock pinned to Thu Dec 31 2026:
//   1. one break-even rule: the decision plan's "with your pay before tax" week = "Can I afford it?"; each line says
//      its basis (reserve line alone vs all savings left, pay before or after tax)
//   2. not open, no sales: no Jan 15 income tax date on Money ("starts after your first sale")
//   3. the Business papers lesson follows the store's state (no S-211, no Wisconsin 5%, the state's tax department)
//   4. the resale certificate step goes to the papers kit; Start or register names the certificate for any state
//   5. the opening card is the one "Start here" on Today
//   6. papers: storefront photos and lease wait "after you have a space"; no game-shop vendors for a new bookstore
//   7. "Read what it takes" ticks when the page is opened directly
//   8. back links name the opening path (decision plan, Can I afford it?)
//   9. Can I pay my bills? offers the opening plan's monthly costs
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


  const setState = st => page.evaluate(async s => await SSApp.facts.set('business.state', s), st).then(() => page.waitForTimeout(300));
  await page.evaluate(() => {
    const S = SSApp.state();
    S.bizplan = S.bizplan || {};
    S.bizplan[S.site] = Object.assign({}, S.bizplan[S.site], {
      open: {
        tick: {},
        bud: { stock: 40000, fixtures: 8000, pos: 2000, deposit: 3000, signs: 1000, reserve: 6000 },
        save: 85000,
        mo: 4000,
        pay: 2000,
      },
    });
    S.tax = S.tax || {};
    S.tax.notOpen = '2026-12-31';
    S.decisions = (S.decisions || []).filter(x => x.site !== S.site);
    SSApp.save(true);
  });
  await setState('Iowa');
  const money = n => '$' + n.toLocaleString('en-US');

  await step('1', async () => {
    await go('#/openshop/afford', 'owner');
    const a = flat(await page.locator('#os-afford').innerText());
    const be = (a.match(/Break-even: about \$([\d,]+)/) || [])[1];
    ok(be && /before tax on your pay/.test(a), '1. Can I afford it? names its basis: ' + a.slice(0, 400));
    ok(/All of it covers about [\d.]+ months of costs and your pay/.test(a), '1. months: all savings left, with your pay');
    const bud = flat(await page.locator('#os-budget').innerText());
    ok(/The reserve line alone covers about 1\.5 months of costs, not counting your pay/.test(bud), '1. budget: the reserve line alone, no pay: ' + bud.slice(-300));
    await go('#/decide/open', 'owner');
    await page.waitForTimeout(400);
    const t = await txt();
    const before = (t.match(/With your pay before tax \$([\d,]+)(\.00)? a week, as on "Can I afford it\?"/) || [])[1];
    ok(before && before === be, '1. decision plan: pay before tax = Can I afford it? (' + before + ' / ' + be + ')');
    ok(/That is about \$[\d,.]+ a week \(your pay after tax\)/.test(t), '1. decision plan: the after-tax week says so');
  });

  await step('3', async () => {
    await go('#/lesson/papers', 'owner');
    const all = await page.locator('main').evaluate(e => e.textContent.replace(/\s+/g, ' '));
    ok(!/Wisconsin|S-211/.test(all), '3. Iowa: the papers lesson names no Wisconsin and no S-211');
    ok(/Iowa's 6% sales tax/.test(all) && /Iowa sales tax6%: on a \$1,000 order, \$60/.test(all), "3. Iowa: the state's own rate");
    ok((await page.locator('main a[href^="https://revenue.iowa.gov"]').count()) > 0, "3. Iowa: links the state's tax department");
    ok(!(await page.locator('main a[href*="revenue.wi.gov"]').count()), '3. Iowa: no Wisconsin link');
    if (OUT) await page.locator('main .sc-nums').first().screenshot({ path: path.join(OUT, 'p5-3-lesson.png') });
    await setState('wisconsin');
    await go('#/lesson/papers', 'owner');
    const wi = await page.locator('main').evaluate(e => e.textContent.replace(/\s+/g, ' '));
    ok(/S-211/.test(wi) && /Wisconsin's 5% state sales tax/.test(wi), '3. Wisconsin: the S-211 lesson stays');
    await setState('Iowa');
  });

  await step('4', async () => {
    await go('#/openshop', 'owner');
    const a = page.locator('main li.os-step', { hasText: 'Fill in a resale certificate' }).locator('a');
    ok((await a.getAttribute('href')) === '#/papers/s211', '4. resale step -> the papers kit resale entry');
    await go('#/govpath', 'owner');
    ok((await page.locator('main a[href="#/papers/s211"]').count()) > 0 && /Resale certificate: your state's form/.test(await txt()), '4. Start or register: a resale certificate line for any state');
  });

  await step('5', async () => {
    await go('#/home', 'owner');
    const first = page.locator('main .view > .card:not(.seeas)').first();
    ok(/openshop-today/.test((await first.getAttribute('class')) || '') && /Start here/i.test(await first.innerText()), '5. the opening card is "Start here"');
    const starts = await page.locator('main .nextkick, main .openshop-today .eyebrow', { hasText: 'Start here' }).count();
    ok(starts === 1, '5. one Start here on Today (' + starts + ')');
    await shot('p5-5-today');
  });

  await step('6', async () => {
    // the demo has storefront photos on file: a store not open yet has none
    await page.evaluate(async () => {
      const S = SSApp.state();
      S.papersDemo = (S.papersDemo || []).filter(r => r.paper !== 'storefront');
      SSApp.save(true);
      await SSApp.papersLoad(true);
    });
    await go('#/papers', 'owner');
    await page.waitForTimeout(500);
    for (const id of ['storefront', 'lease']) {
      const sum = flat(await page.locator('#paper-' + id + ' summary').innerText());
      ok(/after you have a space/.test(sum), '6. ' + id + ': after you have a space');
    }
    const r = await page.evaluate(() => SSApp.papersReady());
    const t = await txt();
    ok(t.includes(r.ready + ' of ' + r.total + ' papers ready') && r.total === 8, '6. the count leaves them out: ' + JSON.stringify(r));
    const by = await page.locator('main details.paper p', { hasText: 'Asked for by' }).allTextContents();
    ok(by.length && !by.some(x => /Games Workshop|Universal|ACD|PHD|Wizards/.test(x)), '6. no game-shop vendors for a new bookstore');
    ok(by.some(x => /Bookazine/.test(x)), '6. book vendors stay');
  });

  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      delete S.bizplan[S.site].open.tick.what;
      SSApp.save(true);
    });
    await go('#/whatittakes/bookstore', 'owner');
    ok((await op()).tick.what === '2026-12-31', '7. "Read what it takes" ticks when opened directly');
  });

  await step('8', async () => {
    await go('#/openshop', 'owner');
    await page.locator('main li.os-step', { hasText: 'Plan the decision to open' }).locator('a').click();
    await page.waitForTimeout(900);
    ok(/^#\/decision\//.test(await page.evaluate(() => location.hash)), '8. the plan opened');
    let c = flat(await page.locator('main a.crumb').first().innerText());
    ok(c === '← Opening a bookstore', '8. decision plan: back link names the path (' + c + ')');
    await page.locator('main a.crumb').first().click();
    await page.waitForTimeout(600);
    await page.locator('main li.os-step', { hasText: 'Can I afford it?' }).locator('a').click();
    await page.waitForTimeout(700);
    c = flat(await page.locator('main a.crumb').first().innerText());
    ok(c === '← Opening a bookstore', '8. Can I afford it?: back link names the path (' + c + ')');
    await page.locator('main a.crumb').first().click();
    await page.waitForTimeout(700);
    ok((await page.locator('main a.crumb', { hasText: 'Opening a bookstore' }).count()) === 0, '8. the path page itself has no "← Opening a bookstore"');
  });

  // a real store with no sales yet (the demo has Shopify sales)
  await page.evaluate(() => {
    const S = SSApp.state();
    SSApp.demo = false;
    delete S.sales;
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = { bank: 20000, bills: [] };
    S.exp = (S.exp || []).filter(e => e.site !== S.site);
    SSApp.save(true);
  });

  await step('2', async () => {
    await go('#/money', 'owner');
    await page.waitForTimeout(800);
    const t = await txt();
    ok(/Income tax for 2026: starts after your first sale/.test(t), '2. Money: income tax starts after the first sale');
    ok(!/Next payment due Jan 15, 2027|Next estimated tax is due Jan 15/.test(t), '2. Money: no Jan 15 payment date while not open');
    ok(/No estimated income tax before you open/.test(t), '2. Estimated income tax block says so');
  });

  await step('9', async () => {
    await go('#/cashflow', 'owner');
    await page.waitForTimeout(800);
    const line = flat(await page.locator('main .cfrentauto').innerText().catch(() => ''));
    ok(/^Monthly costs: \$4,000 a month, from your opening plan/.test(line), '9. the opening plan monthly costs filled in, labelled: ' + line);
    const bills = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].bills);
    ok(bills.length === 1 && bills[0].amt === 4000 && bills[0].every === 'month', '9. one tap adds it: ' + JSON.stringify(bills));
    await shot('p5-9-cashflow');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
