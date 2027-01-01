// Run: node tests/openshop-p4-test.js [screenshot folder]
// Pass 4 (bot p11: a new owner opening a bookstore in Iowa, with savings). Demo app, clock pinned to Thu Dec 31 2026:
//   A. rules: "Can I afford it?" (left after opening, months covered with own pay, break-even sales a week)
//   B. Decision planner: an "Open a store" kind leads while not open; no write-off figure; what is deducted when; own
//      tax rate; "Something else" shows no write-off for a store not open; a typed amount moves the slider's end
//   C. #/openshop "Can I afford it?" card, sharing the monthly costs box with the startup budget; Stage 1 links
//   D. the resale certificate follows the store's state (Iowa: no S-211; Wisconsin: S-211)
//   E. not open: the opening card leads Today; book mix has a not-open note; Events has an opening kind; vendor
//      "Years in business" says what to pick; the papers count only counts what is on file
//   F. "Read what it takes" ticks once opened from the path; opened stages stay open; back link to the path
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
  const a = O.afford({ save: 85000, open: 60000, mo: 4000, pay: 2000, margin: 46.6 });
  ok(a.left === 25000 && a.burn === 6000 && a.months === 4.1, 'A. left 25,000, 6,000 a month, 4.1 months (' + JSON.stringify(a) + ')');
  ok(a.week === Math.ceil(6000 / 0.466 / 4.33), 'A. break-even a week at the margin: ' + a.week);
  const b = O.afford({ save: 50000, open: 60000, mo: 3000 });
  ok(b.left === -10000 && b.months === 0 && b.week === null, 'A. short: negative left, 0 months, no margin no break-even');
  ok(O.afford({}).left === null && O.afford({}).months === null, 'A. nothing typed: nulls');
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


  const setState = st => page.evaluate(async s => await SSApp.facts.set('business.state', s), st).then(() => page.waitForTimeout(300));
  await page.evaluate(() => {
    const S = SSApp.state();
    S.bizplan = S.bizplan || {};
    S.bizplan[S.site] = Object.assign({}, S.bizplan[S.site], {
      open: { tick: {}, bud: { stock: 40000, fixtures: 8000, pos: 2000, deposit: 3000, signs: 1000, reserve: 6000 } },
    });
    S.tax = S.tax || {};
    S.tax.notOpen = '2026-12-31';
    S.decisions = (S.decisions || []).filter(x => x.site !== S.site);
    SSApp.save(true);
  });
  await setState('Iowa');

  await step('B', async () => {
    await go('#/decide', 'owner');
    const first = flat(await page.locator('main .grid.g3 .tile').first().innerText());
    ok(/Open a store/.test(first), 'B. "Open a store" leads the kinds while not open: ' + first);
    await go('#/decide/open', 'owner');
    await page.waitForTimeout(400);
    ok(/^#\/decision\//.test(await page.evaluate(() => location.hash)), 'B. #/decide/open opens a plan');
    const d = await page.evaluate(() => SSApp.state().decisions.find(x => x.kind === 'open'));
    ok(
      d && d.nums.stock === 40000 && d.nums.fixtures === 10000 && d.nums.deposit === 3000 && d.nums.before === 1000 && d.nums.margin === 46.6,
      'B. starts from the startup budget: ' + JSON.stringify(d && d.nums),
    );
    let t = await txt();
    ok(/Cash it takes before the first sale \$54,000/.test(t), 'B. cash before the first sale (no reserve)');
    ok(/What is deducted when \(rough guide\)/.test(t) && /Opening stock: not deducted when you buy it/.test(t) && /Rent deposit: not an expense/.test(t), 'B. what is deducted when');
    ok(!/write-off saves|after the write-off|really \$/i.test(t), 'B. no write-off figure');
    ok(/ask your accountant/i.test(t), 'B. points to an accountant, no unchecked law link');
    const rate = page.locator('main label.f', { hasText: 'Your tax rate on profit (%)' }).locator('input');
    await page.locator('main label.f', { hasText: 'Monthly costs once open' }).locator('input').fill('4000');
    await page.locator('main label.f', { hasText: 'Pay for yourself each month' }).locator('input').fill('2000');
    await rate.fill('25');
    await page.waitForTimeout(200);
    t = await txt();
    const need = (4000 + 2000 / 0.75) / 0.466;
    ok(
      t.includes('Sales that cover costs and your pay $' + Math.round(need).toLocaleString('en-US')) || new RegExp('Sales that cover costs and your pay \\$' + Math.round(need).toLocaleString('en-US').slice(0, 3)).test(t),
      'B. own tax rate changes the sales needed (~' + Math.round(need) + ')',
    );
    ok(/at 25%/.test(t), 'B. the rate typed is the one used');
    if (OUT) await page.locator('main .card', { hasText: 'What is deducted when' }).screenshot({ path: path.join(OUT, 'p4-1-decide-open.png') });
    // Something else, in a store not open: no write-off line; a typed 60,000 moves the slider's end
    await page.evaluate(() => {
      const S = SSApp.state();
      S.decisions.unshift({ id: 'p4other', site: S.site, at: '2026-12-31', by: 'Owner', kind: 'other', title: 'Open', nums: {}, status: 'open' });
      SSApp.save(true);
    });
    await go('#/decision/p4other', 'owner');
    await page.waitForSelector('main .rp-sliders input[type=number]', { timeout: 10000 });
    const box = page.locator('main .rp-sliders input[type=number]').first();
    await box.fill('60000');
    await page.waitForTimeout(300);
    const rg = await page.locator('main .rp-sliders input[type=range]').first().evaluate(e => ({ max: +e.max, v: +e.value }));
    ok(rg.max >= 60000 && rg.v === 60000, 'B. slider end follows the typed amount: ' + JSON.stringify(rg));
    t = await txt();
    ok(!/Write-off saves|after the write-off/.test(t) && /Not open yet: opening costs aren't one write-off/.test(t), 'B. "Something else" shows no write-off while not open');
    ok(!/\$60,000 write-off can be thrown out/.test(t), 'B. proof box counts no opening write-off');
  });

  await step('C', async () => {
    await go('#/openshop', 'owner');
    const row = id => page.locator('main li.os-step', { hasText: id }).locator('a');
    ok((await row('Can I afford it?').getAttribute('href')) === '#/openshop/afford', 'C. money picture -> Can I afford it? (not the hand-over)');
    ok((await row('See how prices and margins work').getAttribute('href')) === '#/ripple/price', 'C. margins -> the price tab');
    ok((await row('Plan the decision to open').getAttribute('href')) === '#/decide/open', 'C. decision -> Open a store');
    const vend = flat(await page.locator('main li.os-step', { hasText: 'Open a wholesaler account' }).textContent());
    ok(/national book wholesaler/.test(vend) && /booksellers' association/.test(vend), 'C. vendors: general words');
    await go('#/openshop/afford', 'owner');
    const card = page.locator('#os-afford');
    await card.getByLabel('Savings you can put in ($)').fill('85,000');
    await card.getByLabel('Monthly costs once open (rent, pay, bills) ($)').fill('4000');
    await card.getByLabel('Pay for yourself each month ($)').fill('2000');
    await card.getByLabel('Pay for yourself each month ($)').blur();
    await page.waitForTimeout(300);
    const t = flat(await card.innerText());
    ok(/\$31,000\.00 left after opening \(\$54,000\.00 to open/.test(t), 'C. left after opening: ' + t.slice(0, 160));
    ok(/covers about 5\.1 months of costs and your pay \(\$6,000\.00 a month\) if sales covered nothing/.test(t), 'C. months covered with own pay');
    ok(/Break-even: about \$2,974(\.00)? in sales a week/.test(t), 'C. break-even a week');
    ok(/46\.6% is the typical independent bookstore margin \(ABA, 2018 data\)/.test(t), 'C. default margin labelled');
    ok((await page.locator('#os-budget').getByLabel('Monthly costs once open (rent, pay, bills) ($)').inputValue()) === '4000', 'C. one monthly costs number with the budget');
    const o = await op();
    ok(o.save === 85000 && o.pay === 2000 && o.mo === 4000, 'C. saved in the owner-only bizplan area');
    await go('#/openshop', 'owner');
    ok(await page.locator('main li.os-step', { hasText: 'Can I afford it?' }).locator('input').isChecked(), 'C. the step ticks itself');
    await go('#/openshop/afford', 'owner');
    if (OUT) await page.locator('#os-afford').screenshot({ path: path.join(OUT, 'p4-2-afford.png') });
  });

  await step('D', async () => {
    await go('#/whatittakes/bookstore', 'owner');
    let t = await txt();
    ok(!/S-211|Wisconsin seller/.test(t) && /resale certificate/.test(t), 'D. Iowa: What it takes names no Wisconsin form');
    await go('#/guide/bookazine', 'owner');
    t = await txt();
    ok(!/S-211/.test(t) && /Resale certificate/.test(t), 'D. Iowa: the Bookazine guide asks for a resale certificate');
    ok(/Not open yet: pick the lowest choice/.test(t), 'E. vendor form "Years in business" says what to pick');
    const rd = (t.match(/(\d+) of (\d+) ready/) || []).slice(1).map(Number);
    const pre = await page.evaluate(() => SSApp.state().papersPrepay !== false);
    ok(rd.length === 2 && rd[1] === (pre ? 3 : 5) && rd[0] === 1, 'E. papers count only what is on file (was "2 of 5": EIN yes; resale, signature no; credit-only left out): ' + rd.join(' of '));
    await go('#/papers', 'owner');
    t = await txt();
    ok(!/S-211/.test(t.replace(/S-211 Faire sample\.pdf/g, '')), 'D. Iowa: the papers kit names no S-211');
    await go('#/guide/s211', 'owner');
    ok(/This guide is for Wisconsin's form\. Iowa has its own resale certificate/.test(await txt()), 'D. the S-211 guide says it is Wisconsin\'s');
    await setState('wisconsin');
    await go('#/whatittakes/bookstore', 'owner');
    ok(/S-211/.test(await txt()), 'D. Wisconsin: the S-211 stays');
    await setState('Iowa');
  });

  await step('E', async () => {
    await go('#/home', 'owner');
    const first = await page.locator('main .view > .card:not(.seeas)').first().getAttribute('class');
    ok(/openshop-today/.test(first || ''), 'E. not open: the opening card leads Today (' + first + ')');
    await shot('p4-3-today');
    await go('#/bookmix', 'owner');
    const t = await txt();
    ok(/Not open yet\?/.test(t) && !/Fig Tree|50% margin rule|order log/.test(t), 'E. book mix: not-open note, no running-store jargon');
    await go('#/events', 'owner');
    const sel = page.locator('main select[name=kind]').first();
    if (await sel.count()) ok((await sel.inputValue()) === 'opening', 'E. Events: a new plan starts on "Opening day or grand opening"');
    else ok(/Opening day or grand opening/.test(await page.content()), 'E. Events has an opening kind');
  });

  await step('F', async () => {
    await page.evaluate(() => localStorage.clear());
    await go('#/openshop', 'owner');
    await page.locator('main li.os-step', { hasText: 'Read what it takes to run one' }).locator('a').click();
    await page.waitForTimeout(600);
    ok((await op()).tick.what === '2026-12-31', 'F. "Read what it takes" ticks once opened from the path');
    ok(/← Opening a bookstore/.test(flat(await page.locator('main').innerText())), 'F. back link names the path');
    await page.locator('main a.crumb').click();
    await page.waitForTimeout(600);
    await page.locator('main details.os-stage summary', { hasText: '5. Vendors' }).click();
    await page.waitForTimeout(300);
    await go('#/home', 'owner');
    await go('#/openshop', 'owner');
    ok(await page.locator('main details.os-stage').nth(4).evaluate(e => e.open), 'F. an opened stage stays open on return');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
