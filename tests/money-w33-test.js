// Run: node tests/money-w33-test.js [screenshot folder]
// fixw33 money (anchor 21): typed things that drop, and numbers with no reason. Demo store, Wisconsin, no register sync.
//   1. (a03) Weekly "Type their hours": a sync redraw between two boxes keeps the fold open and both numbers; one Save
//      saves every row and the toast names each ("Saved: Sam 7 h, Kayla 8 h") and any row left empty.
//   2. (a01) Quick start and Team: a refused easy PIN says it once (no toast, no "Not saved" copy); the pay stays and
//      "Added Maddie, $10.70/h".
//   3. (a03) Rent: the month picked sticks; a refused save keeps every box.
//   4. (a06) Monday 8 AM, Sam worked Sunday, no Sunday sales: "Sunday's sales aren't in yet: Type them ›" by the week's
//      figure; Type their hours asks which days (never puts hours on a day by itself).
//   5. (a01) A $640 bill due in 30 days: "After bills you've logged: $X" right under Free to spend.
//   6. (a03) "December so far (December's rent in full)"; "Sales minus stock bought this week" in place of Gross profit.
//   7. (a04) Days typed so far: a card per day on a phone, closed days listed as Closed.
//   8. (a01) Another register: the sales-so-far hint doesn't name Shopify's menus.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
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
const flat = x => String(x || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async when => {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept());
    await page.clock.install({ time: when });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.books && window.SSShifts && SSApp.payroll,
      null,
      { timeout: 60000 },
    );
    await page.evaluate(() => SSShifts.ensure());
    return page;
  };
  let page = await open(new Date(2026, 11, 28, 10));
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const text = async s => flat(await page.locator(s || 'main').first().innerText().catch(() => ''));
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t));
  const num = t => +String(t || '').replace(/[^\d.]/g, '');

  // A store with no register sync, opened Dec 1, sales typed for the given days; Sam, Kayla and Lee hourly.
  const reset = days =>
    page.evaluate(async ds => {
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      await SSApp.facts.set('business.year_started', 2026);
      SSApp.setStoreTax(5.5);
      const S = SSApp.state(),
        site = S.site;
      S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
      S.exp = [];
      S.cashflow = S.cashflow || {};
      S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: {}, accounts: [], demoSeeded: true });
      S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2026-12-01' });
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.duties = S.duties || {};
      S.duties[site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' };
      const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
      S.shifts.team[site] = own.concat([
        { id: 'w31s', n: 'Sam', tier: 'staff' },
        { id: 'w31k', n: 'Kayla', tier: 'staff' },
        { id: 'w31l', n: 'Lee', tier: 'staff' },
      ]);
      S.pay = Object.assign({}, S.pay, { people: { w31s: { rate: 15 }, w31k: { rate: 12.5 }, w31l: { rate: 14 } } });
      S.shifts.punches[site] = [];
      S.shifts.sched[site] = [];
      S.shifts.away = S.shifts.away || {};
      S.shifts.away[site] = [];
      S.shifts.closed = {};
      const d = S.cashflow[site].days;
      ds.forEach(k => (d[k] = { total: 1055, tax: 55, cash: 400, card: 655 }));
      SSApp.save(true);
    }, days);
  const dec = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => '2026-12-' + String(a + i).padStart(2, '0'));


  const toastT = () => page.evaluate(() => [...document.querySelectorAll('#toasttray .toast, .toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

  // ---------- 1. fast fill of two hours boxes, a sync between, one Save ----------
  await step('1', async () => {
    await reset(dec(1, 26).concat(['2026-12-27']));
    await go('#/week/2026-12-20', 'owner', 2500);
    await page.locator('details.weekhrsbox summary').first().click();
    const ins = page.locator('details.weekhrsbox input[type=number]');
    ok((await ins.count()) === 3, '1. three hours boxes');
    await ins.nth(0).fill('7');
    // a sync lands between the two boxes (a background redraw of the same screen)
    await page.evaluate(() => {
      SSApp.keepTyped = true;
      SSApp.route();
    });
    await ins.nth(1).fill('8');
    ok(await page.locator('details.weekhrsbox').first().evaluate(d => d.open), '1. the fold stays open across the redraw');
    ok((await ins.nth(0).inputValue()) === '7', '1. the first box keeps 7');
    await clearToasts();
    await page.locator('details.weekhrsbox button:has-text("Save hours")').click();
    await page.waitForTimeout(600);
    const t = await toastT();
    ok(/Saved: Sam 7 h, Kayla 8 h\./.test(t) && /Not saved \(no hours typed\): Lee\./.test(t), '1. toast: "' + t + '"');
    const p = await page.evaluate(() => SSApp.state().shifts.punches[SSApp.state().site].filter(x => x.typedWk).map(x => x.who));
    ok(p.includes('Sam') && p.includes('Kayla') && !p.includes('Lee'), '1. both rows saved: ' + p.join(', '));
  });

  // ---------- 2. Quick start and Team: refused easy PIN ----------
  const weak = async () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && /too easy to guess/.test(e.textContent) && e.offsetParent !== null).length);
  await step('2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].quick = { step: 2 };
      SSApp.save(true);
    });
    await go('#/start', 'owner', 1500);
    await page.fill('main input[aria-label="Their name"]', 'Maddie');
    await page.fill('main input[aria-label^="Their PIN"]', '1717');
    await page.fill('main input[aria-label^="Their hourly pay"]', '10.70');
    await clearToasts();
    await page.click('main button:has-text("Add")');
    await page.waitForTimeout(700);
    ok((await weak()) === 1, '2. Quick start: the easy-PIN message shows once (' + (await weak()) + ')');
    ok(!(await toastT()), '2. no toast copy');
    ok((await page.inputValue('main input[aria-label^="Their hourly pay"]')) === '10.70', '2. pay still typed');
    await page.fill('main input[aria-label^="Their PIN"]', '2580');
    await page.click('main button:has-text("Add")');
    await page.waitForTimeout(700);
    const t = await toastT();
    ok(/Added Maddie, \$10\.70\/h\./.test(t), '2. toast: "' + t + '"');
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        p = S.shifts.team[S.site].find(x => x.n === 'Maddie');
      return p && (S.pay.people[p.id] || {}).rate;
    });
    ok(r === 10.7, '2. pay saved: ' + r);
    // Team's own Add someone: one message too
    await go('#/team', 'owner', 1500);
    const f = 'main form.addperson ';
    await page.fill(f + 'input[name=n]', 'Rosa');
    await page.fill(f + 'input[name=rate]', '11');
    await page.fill(f + 'input[name=pin]', '1717');
    await clearToasts();
    await page.click(f + 'button[type=submit]');
    await page.waitForTimeout(700);
    ok((await weak()) === 1 && !(await toastT()) && !(await page.locator('main .notsaved').count()), '2. Team: the easy-PIN message shows once');
    ok((await page.inputValue(f + 'input[name=rate]')) === '11', '2. Team: pay still typed');
  });

  // ---------- 3. Rent: month sticks, a refused save keeps every box ----------
  await step('3', async () => {
    await go('#/expenses', 'owner', 1500);
    await page.selectOption('main form select[name=cat]', 'Rent or mortgage');
    await page.fill('main form input[name=payee]', 'Lakeview Properties');
    await page.selectOption('main form select[name=covers]', { label: 'January 2027' });
    await page.click('main form button[type=submit]'); // no amount yet: refused
    await page.waitForTimeout(500);
    const kept = await page.evaluate(() => { const f = document.querySelector('main form.card.grid'); return [f.cat.value, f.payee.value, f.covers.value]; });
    ok(kept.join('|') === 'Rent or mortgage|Lakeview Properties|2027-01', '3. refused save keeps every box: ' + kept.join('|'));
    await page.fill('main form input[name=amt]', '1800');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(700);
    const x = await page.evaluate(() => (SSApp.state().exp || []).find(e => e.payee === 'Lakeview Properties'));
    ok(x && x.covers === '2027-01' && x.amt === 1800, '3. saved as January rent: ' + JSON.stringify(x && { covers: x.covers, amt: x.amt }));
  });

  // ---------- 4. Monday 8 AM, Sunday worked, no Sunday sales ----------
  await step('4', async () => {
    await page.close();
    page = await open(new Date(2026, 11, 28, 8));
    await reset(dec(1, 26));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches[S.site].push({ id: 'w33p1', pid: 'w31s', who: 'Sam', in: new Date(2026, 11, 27, 11, 0).toISOString(), out: new Date(2026, 11, 27, 17, 0).toISOString(), brk: 0, via: 'phone' });
      S.exp = [{ id: 'w33r', site: S.site, date: '2026-12-01', amt: 1200, cat: 'Rent or mortgage', payee: 'Landlord' }];
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 2500);
    const m = await text('main .weekmisssales');
    ok(m === "Sunday's sales aren't in yet: Type them ›" && (await page.locator('main .weekmisssales a').getAttribute('href')) === '#/sales/2026-12-27', '4. by the week figure: "' + m + '"');
    // above the table, next to the first figure
    ok(await page.evaluate(() => { const a = document.querySelector('main .weekmisssales'), t = document.querySelector('main table.tbl'); return !!(a && t && a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); }), '4. said above the table');
    await page.locator('details.weekhrsbox summary').first().click();
    const ticks = page.locator('details.weekhrsbox .weekhrsdays input[type=checkbox]');
    ok((await ticks.count()) === 1, '4. asks which days (past days only): ' + (await ticks.count()));
    await page.locator('details.weekhrsbox input[type=number]').first().fill('5');
    await clearToasts();
    await page.locator('details.weekhrsbox button:has-text("Save hours")').click();
    await page.waitForTimeout(400);
    ok(/Tick the days they worked/.test(await toastT()), '4. no day ticked: nothing saved, asks for the days');
    ok(!(await page.evaluate(() => SSApp.state().shifts.punches[SSApp.state().site].some(p => p.typedWk))), '4. no hours dated by themselves');
    await shot('4-week');
  });

  // ---------- 5. a bill due in 30 days ----------
  await step('5', async () => {
    await page.evaluate(() => {
      SSApp.billAdd({ name: 'Skein Supply', amt: 640, due: '2027-01-27', cat: 'Inventory purchases' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 2500);
    const fr = await text('main .weekfree p b'),
      ab = flat(await page.locator('main .weekallbills').textContent().catch(() => '')); // fixw35: under How we got this
    const v = s2 => (/−/.test(s2) ? -1 : 1) * num(String(s2).split(': ').pop());
    ok(/^Free to spend: −?\$[\d,]+$/.test(fr) && /^If you also paid the bills due after \w+ \d+ \(\$[\d,]+\): −?\$[\d,]+$/.test(ab) && Math.abs(v(fr) - 640 - v(ab)) <= 1, '5. "' + fr + '" then "' + ab + '"');
    await shot('5-free', 'main .weekfree');
  });

  // ---------- 6. labels that say what they count ----------
  await step('6', async () => {
    await page.close();
    page = await open(new Date(2026, 11, 30, 10));
    await reset(dec(1, 29));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = [
        { id: 'w33r', site: S.site, date: '2026-12-01', amt: 1200, cat: 'Rent or mortgage', payee: 'Landlord' },
        { id: 'w33j', site: S.site, date: '2026-12-27', amt: 1200, cat: 'Rent or mortgage', payee: 'Landlord', covers: '2027-01' },
        { id: 'w33s', site: S.site, date: '2026-12-28', amt: 450, cat: 'Inventory purchases', payee: 'Supplier' },
        { id: 'w33s2', site: S.site, date: '2026-12-21', amt: 3000, cat: 'Inventory purchases', payee: 'Supplier' },
      ];
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 2500);
    const ml = await text('main .monthlink');
    // fixw35: Money's own top figure, with its span
    ok(/^Money, Dec 1–30: −?\$[\d,]+ (left|short)( after [a-z ]+)? ›$/.test(ml), '6. month link: "' + ml + '"');
    const rows = await page.evaluate(() => [...document.querySelectorAll('main table.tbl tbody tr td:first-child')].map(td => td.innerText.trim()));
    ok(rows.includes('Sales minus stock bought this week') && !rows.includes('Gross profit'), '6. row: ' + rows.join(' | '));
  });

  // ---------- 7. Days typed so far on a phone ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      delete S.cashflow[S.site].days['2026-12-20'];
      S.duties[S.site].shut = { '2026-12-20': true };
      SSApp.save(true);
    });
    await go('#/sales', 'owner', 2000);
    const card = await page.evaluate(() => {
      const t = document.querySelector('main table.daystack');
      if (!t) return null;
      const tr = t.querySelector('tbody tr:not(.dayshut)'),
        w = t.closest('.tablewrap');
      return { disp: getComputedStyle(tr).display === 'grid' ? 'block' : getComputedStyle(tr).display, fits: w.scrollWidth <= w.clientWidth + 1, label: getComputedStyle(tr.querySelectorAll('td')[1], '::before').content };
    });
    ok(card && card.disp === 'block' && card.fits && /Total/.test(card.label), '7. a card per day, nothing cut off: ' + JSON.stringify(card));
    const shut = await text('main table.daystack tr.dayshut');
    ok(/Dec 20, 2026 Closed/.test(shut), '7. closed day listed: "' + shut + '"');
    await shot('7-days', 'main table.daystack');
  });

  // ---------- 8. another register: no Shopify menus ----------
  await step('8', async () => {
    await page.evaluate(() => {
      SSApp.setRegister('other');
      const S = SSApp.state();
      delete S.cashflow[S.site].days['2026-12-30'];
      SSApp.save(true);
    });
    const sf = await page.evaluate(async () => (await SSApp.daySales.soFar()) || {});
    ok(sf.t && !/Shopify/.test(sf.t) && /your register's daily report/.test(sf.t), '8. "' + sf.t + '"');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
