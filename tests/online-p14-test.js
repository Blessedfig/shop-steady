// Run: node tests/online-p14-test.js [screenshot folder]
// Pass 14 (bot p31, bookstore owner planning online orders, pickup and local delivery). app/guides-data.js (online
// guide), guides.js (live line), shopify.js, website.js, shell.js (Modules line), june.js (Ask), facts-data.js/facts.js
// (local delivery facts), weekly.js (Orders row), knowhow.js (place chip), styles.css (scroll padding).
// Demo app, clock pinned to Sun Jan 3 2027, 11 AM (CI is UTC). Made-up store, names and numbers.
//   A. Ask: online/pickup/delivery words get the honest Shopify answer with links, not special orders or a COD driver
//   B. #/guide/online: Shopify steps, what the app sees and doesn't, "Checked" date
//   C. Shopify screen: the online line; the Connect guide is a link, not a fold three deep
//   D. Website setup: Shopify shows the online line, GitHub boxes only for GitHub
//   E. Modules: online orders are not a module here (one line)
//   F. Store facts "Tell the app": a delivery sentence becomes area, fee, who; shown on the guide and in Ask
//   G. Weekly: no Orders row when no count is known
//   H. Teach your store: a tapped place stays picked across a redraw, and says so
//   I. Phone: a button scrolled into view stops above the area tabs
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
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && SSApp.facts, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const ask = q =>
    page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href || '']) })), q);

  await step('A', async () => {
    await go('#/home', 'owner');
    for (const q of ['can customers order online and pick up in store?', 'local delivery fee and driver', 'we want online orders with pickup and local delivery']) {
      const r = await ask(q);
      ok(/happen in Shopify, not in this app/.test(r.t) && /does not list them in Customer pickup/.test(r.t) && !/driver wants|C\.?O\.?D/i.test(r.t), 'A. "' + q + '" gets the Shopify answer (' + r.t.slice(0, 90) + ')');
      ok(r.acts.some(a => a[1] === '#/guide/online') && r.acts.some(a => a[1] === '#/pickup'), 'A. with links to the online page and Customer pickup (' + JSON.stringify(r.acts) + ')');
    }
    const cod = await ask('the delivery driver wants cash');
    ok(!/happen in Shopify/.test(cod.t), 'A. a vendor delivery driver is not the online answer');
  });

  await step('B', async () => {
    await go('#/guide/online', 'owner');
    const t = await txt();
    ok(/Online orders, pickup and delivery/.test(t) && /Shipping and delivery › Pickup in store/.test(t) && /Shipping and delivery › Local delivery/.test(t), 'B. the guide has the Shopify steps (' + t.slice(0, 120) + ')');
    ok(/What this app sees/.test(t) && /On Checkout each order says "Online" or "In store"/.test(t), 'B. says what this app sees');
    ok(/do not show in Customer pickup/.test(t) && /cannot tell whether an online order is for pickup, delivery or shipping/.test(t), 'B. says what it does not do');
    ok(/Checked Jan 1, 2027/.test(t), 'B. dated: checked Jan 1, 2027');
    await go('#/guide/online', 'staff');
    ok(/not in this app's Customer pickup/.test(await txt()), 'B. front desk reads its own part');
    await shot('online-p14-b-guide');
  });

  await step('C', async () => {
    await go('#/shopify', 'owner');
    ok((await page.locator('main .onlineline a[href="#/guide/online"]').count()) === 1, 'C. Shopify screen links to the online page');
    ok((await page.locator('main .shopguide a[href="#/guide/shopify"]').count()) === 1, 'C. the Connect steps open on their own page');
    ok((await page.locator('main .gbody').count()) === 0, 'C. no guide folded inside the Shopify screen');
  });

  await step('D', async () => {
    await go('#/website', 'owner');
    ok((await page.locator('main a[href="#/guide/online"]').count()) >= 1, 'D. Website has the online orders button');
    await page.locator('#websetup summary').click();
    const sel = page.locator('#websetup select[aria-label="Built with"]');
    await sel.selectOption('shopify');
    ok(await page.locator('#websetup .webkindsay a[href="#/guide/online"]').isVisible(), 'D. Shopify picked: the online line shows');
    ok(!(await page.locator('#websetup input[aria-label=Repository]').isVisible()), 'D. the GitHub boxes hide');
    await sel.selectOption('github');
    ok(await page.locator('#websetup input[aria-label=Repository]').isVisible() && !(await page.locator('#websetup .webkindsay').isVisible()), 'D. GitHub picked: the GitHub boxes show');
  });

  await step('E', async () => {
    await go('#/modules', 'owner');
    ok((await page.locator('main .modonline a[href="#/guide/online"]').count()) === 1, 'E. Modules says online orders are Shopify\'s');
  });

  await step('F', async () => {
    const got = await page.evaluate(() => SSApp.facts.parse('We deliver within 5 miles for $5, Sam drives Saturdays').map(x => [x.key, x.val]));
    const m = Object.fromEntries(got);
    ok(m['delivery.area'] === 'Within 5 miles of the store' && m['delivery.fee'] === 5 && m['delivery.who'] === 'Sam drives on Saturdays', 'F. the sentence is read (' + JSON.stringify(got) + ')');
    const free = await page.evaluate(() => SSApp.facts.parse('Free delivery within 3 miles').map(x => [x.key, x.val]));
    ok(JSON.stringify(free).includes('["delivery.fee",0]'), 'F. free delivery is a $0 fee (' + JSON.stringify(free) + ')');
    const none = await page.evaluate(() => SSApp.facts.parse('The UPS delivery comes at 2').length);
    ok(none === 0, 'F. a vendor delivery sentence saves nothing');
    await go('#/facts', 'owner');
    const ta = page.locator('main .factsay textarea');
    await ta.fill('We deliver within 5 miles for $5, Sam drives Saturdays');
    await page.locator('main .factsay button', { hasText: 'Read it' }).click();
    await page.waitForTimeout(300);
    const heard = flat(await page.locator('main .factsay').innerText());
    ok(/Local delivery: where you deliver: Within 5 miles/.test(heard) && /Local delivery: fee: \$5/.test(heard) && /Sam drives on Saturdays/.test(heard), 'F. Store facts shows what it heard (' + heard.slice(0, 200) + ')');
    await page.locator('main .factsay button', { hasText: 'Save these' }).click();
    await page.waitForTimeout(800);
    const line = await page.evaluate(() => SSApp.deliveryLine());
    ok(line === 'Our local delivery: Within 5 miles of the store · $5.00 fee · Sam drives on Saturdays. Orders and the fee go through Shopify.', 'F. saved (' + line + ')');
    await go('#/guide/online', 'staff');
    ok((await page.locator('main .glive').innerText()).includes('Sam drives on Saturdays'), 'F. the front desk sees it on the guide');
    const r = await ask('do we do local delivery?');
    ok(r.t.includes('Within 5 miles of the store'), 'F. Ask gives it too');
    await shot('online-p14-f-guide-staff');
  });

  await step('G', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(), c = (S.cashflow = S.cashflow || {}), d = (c[S.site] = c[S.site] || {});
      d.days = d.days || {};
      d.days['2026-12-28'] = { total: 500, tax: 25 };
      S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { pos: 'none' }); // typed sales only, no register
      SSApp.save(true);
    });
    await go('#/week', 'owner');
    const rows = await page.locator('main table.tbl tr td:first-child').allInnerTexts();
    ok(rows.length > 3 && !rows.some(x => x.trim() === 'Orders'), 'G. no Orders row with no count (' + rows.slice(0, 6).join(' | ') + ')');
  });

  await step('H', async () => {
    await go('#/capture/s:pickup/0', 'owner');
    await page.locator('main textarea').first().fill('Find the order\nPull the book\nShelve it by last name');
    await page.locator('main button', { hasText: /^Next$/ }).click();
    await page.waitForTimeout(700);
    const h1 = await page.evaluate(() => location.hash);
    await page.evaluate(h => { location.hash = h.replace(/\/1$/, '/2'); }, h1);
    await page.waitForTimeout(700);
    const chip = page.locator('main .chips .chip', { hasText: 'Hold shelf' });
    await chip.click();
    ok((await chip.innerText()).startsWith('✓') && (await chip.getAttribute('aria-checked')) === 'true', 'H. the picked place says ✓ (' + (await chip.innerText()) + ')');
    await page.evaluate(() => SSApp.route());
    await page.waitForTimeout(700);
    const again = page.locator('main .chips .chip', { hasText: 'Hold shelf' });
    ok((await again.getAttribute('aria-checked')) === 'true', 'H. still picked after a redraw');
    await page.locator('main button', { hasText: /^Next$/ }).click();
    await page.waitForTimeout(700);
    const z = await page.evaluate(h => { const id = h.split('/')[2], k = SSApp.state().knowhow || SSApp.state().handbook; const all = JSON.stringify(SSApp.state()); return all.includes('"zone":"hold"'); }, h1);
    ok(z, 'H. the lesson keeps the place');
  });

  await step('I', async () => {
    await go('#/capture/s:pickup/0', 'owner');
    const pad = await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom);
    ok(parseFloat(pad) >= 120, 'I. the page keeps room above the area tabs (' + pad + ')');
    const nb = page.locator('main button', { hasText: /^Next$/ });
    await page.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => x.textContent === 'Next'); window.scrollBy(0, b.getBoundingClientRect().top - 800); });
    await nb.scrollIntoViewIfNeeded();
    const top = await page.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => x.textContent === 'Next'), r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; });
    ok(top, 'I. Next is not under the area tabs after scrolling to it');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
