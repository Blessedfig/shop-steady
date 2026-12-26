// Run: node tests/firststock-test.js [screenshot folder]
// Choosing what to sell (#/firststock): the rules, then the screen on a phone and a desktop in the demo build.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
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
  const b = await chromium.launch();
  for (const [vp, tag] of [
    [{ width: 390, height: 844 }, 'phone'],
    [{ width: 1280, height: 900 }, 'desktop'],
  ]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      let p = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text());
    });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSApp.firststock && document.querySelector('main .view'));
    const view = async (tier, hash) => {
      await page.evaluate(
        o => {
          const A = window.SSApp;
          A.state().tier = o.tier;
          A.save(true);
          if (location.hash === o.hash) A.route();
          else location.hash = o.hash;
        },
        { tier, hash },
      );
      await page.waitForTimeout(300);
    };
    const txt = () => page.locator('main').innerText();
    const mine = () =>
      page.evaluate(() => ((window.SSApp.state().cashflow || {})[window.SSApp.state().site] || {}).firstLines);

    // the rules
    const rules = await page.evaluate(() => {
      const F = window.SSApp.firststock;
      const all = { know: 'y', like: 'y', gap: 'y', want: 'y', back: 'y', pays: 'y', small: 'y' };
      return {
        good: F.verdict(all),
        noWant: F.verdict({ ...all, want: 'n' }),
        noPay: F.verdict({ ...all, pays: 'n' }),
        unsure: F.verdict({ ...all, want: 'u' }),
        half: F.verdict({ want: 'y', pays: 'y' }),
        oneNo: F.verdict({ ...all, gap: 'n' }),
        uphill: F.verdict({ ...all, know: 'n', like: 'n', gap: 'n' }),
        order: F.sizeOrder({ sales: 100000, margin: 45, turns: 4, hold: 30, cash: 10000, regular: 200 }),
        none: F.sizeOrder({ margin: 45, turns: 4, hold: 30 }),
        hit: F.testResult({ goal: 10, got: 10 }, '2027-01-01'),
        late: F.testResult({ goal: 10, got: 4, until: '2026-12-31' }, '2027-01-01'),
      };
    });
    ok(rules.good.level === 'calm', tag + ': seven yeses is worth a test');
    ok(
      rules.noWant.level === 'red' && rules.noPay.level === 'red',
      tag + ': no demand or no margin stops a line, whatever else is true',
    );
    ok(
      /Find out/.test(rules.unsure.label) && /Find out/.test(rules.half.label),
      tag + ': an open question is the next thing to find out',
    );
    ok(
      rules.oneNo.level === 'calm' && /clear difference/.test(rules.oneNo.say),
      tag + ': one weak spot is something to plan around',
    );
    ok(rules.uphill.level === 'amber', tag + ': three weak spots is uphill');
    const o = rules.order;
    ok(
      Math.round(o.full) === 13750 && Math.round(o.first) === 9625 && Math.round(o.back) === 4125,
      tag + ': $100,000 at 45% and 4 turns is $13,750 full, $9,625 first, $4,125 back',
    );
    ok(
      o.weeks === 13 && Math.round(o.short) === 3750 && o.regulars === 500,
      tag + ': weeks, shortfall and buyers needed',
    );
    ok(rules.none === null, tag + ': no sales guess, no made-up order');
    ok(
      rules.hit[0] === 'calm' && rules.late[0] === 'amber' && /6 short/.test(rules.late[1]),
      tag + ': test result read against the number set before',
    );

    // who sees it, and that looking saves nothing
    await view('staff', '#/firststock');
    ok(!/Compare what you could sell/.test(await txt()), tag + ': front desk does not get the planning screen');
    await view('owner', '#/firststock');
    ok(/Compare what you could sell/.test(await txt()), tag + ': owner sees it');
    ok(!(await mine()), tag + ': opening the screen saves nothing');

    // add, answer, pick
    const add = async name => {
      await page.getByLabel('Something you could sell').fill(name);
      await page.getByRole('button', { name: 'Add it' }).click();
      await page.waitForTimeout(200);
    };
    await add('Board games');
    const card = page.locator('details.cl-step', { hasText: 'Board games' });
    for (const q of ['Do you know it well?', 'Do enough people here want it?', 'Does each sale leave you enough?']) {
      await card.getByRole('group', { name: q }).getByRole('button', { name: 'Yes' }).click();
      await page.waitForTimeout(120);
    }
    ok(await card.evaluate(e => e.open), tag + ': the line stays open while you answer');
    ok(/Find out next/.test(await card.innerText()), tag + ': says what to find out next');
    ok(
      await page.evaluate(() => /-pays-y$/.test((document.activeElement.dataset || {}).fs || '')),
      tag + ': keyboard focus stays on the answer',
    );
    if (tag === 'phone') await page.screenshot({ path: path.join(OUT, 'firststock-1-phone.png'), fullPage: true });
    await add('Yarn');
    await page.getByText('See them side by side').click();
    ok((await page.locator('.fs-compare thead th').count()) === 3, tag + ': two lines side by side');
    await page.locator('details.cl-step', { hasText: 'Board games' }).evaluate(e => (e.open = true));
    await page.getByRole('button', { name: 'Make this my main line' }).first().click();
    await page.waitForTimeout(200);
    ok(/Main line\s+Board games/.test(await txt()), tag + ': the owner picks, not the screen');

    // the order and the test are saved
    const fill = async (label, value) => {
      await page.getByLabel(label).fill(value);
      await page.getByLabel(label).press('Tab');
      await page.waitForTimeout(150);
    };
    await fill('Sales in a year, your low guess ($)', '100000');
    await fill('Money you have for stock ($)', '10000');
    await fill('What one regular buyer spends in a year ($)', '200');
    ok(
      /\$9,625/.test(await txt()) && /\$3,750 more than you have/.test(await txt()) && /500/.test(await txt()),
      tag + ': first order, shortfall and buyers on the page',
    );
    await fill('How many buyers would convince you?', '10');
    await fill('How many bought so far?', '10');
    ok(/You hit your number/.test(await txt()), tag + ': the test passes when the number is hit');
    const saved = await mine();
    ok(
      saved.lines.length === 2 && saved.order.sales === 100000 && saved.test.goal === 10,
      tag + ': saved with the cash plan (managers and the owner only)',
    );
    ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      tag + ': nothing runs off the side',
    );
    await page.screenshot({ path: path.join(OUT, 'firststock-2-' + tag + '.png'), fullPage: true });

    // removing a line, and kinds of business that don't sell goods
    await page.locator('details.cl-step', { hasText: 'Yarn' }).evaluate(e => (e.open = true));
    await page.locator('details.cl-step', { hasText: 'Yarn' }).getByRole('button', { name: 'Remove' }).click();
    await page.waitForTimeout(200);
    ok((await mine()).lines.length === 1, tag + ': a line can be removed');
    const kinds = await page.evaluate(() => {
      const T = window.SSApp.D.BUSINESS_TYPES;
      return ['cleaning', 'gift', 'bakery', 'carlot', 'bookstore'].map(k => (T[k].hide || []).includes('firststock'));
    });
    ok(String(kinds) === 'true,false,false,false,false', tag + ': off for cleaning, on for shops, food and car lots');
    ok(await page.evaluate(() => !!window.SSWhy.screens.firststock), tag + ': the screen has a why line');
    ok(errs.length === 0, tag + ': no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
