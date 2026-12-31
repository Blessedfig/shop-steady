// Run: node tests/owner-w32-test.js [screenshot folder]
// fixw32 owner (anchor 20). Demo store, Monday Dec 28, 2026.
//   1. (a03) A salon: Ask's search shows no PRH / publisher guides, and the home chips have no "How do I place an order?".
//      A bookstore still finds the PRH guide.
//   2. (a03) Stock has a "Log stock you bought" tile that opens Expenses with Inventory purchases picked.
//   3. (a04) $2.13/h with "Gets tips": a tipped-wage question (not the plain minimum-wage one); without the tick the
//      plain warning stays.
//   4. (a07) Payroll setup: a payday guessed from past pay (Dec 15, 0 days after) stays when "ourselves" is picked.
//   5. (a07) Doing payroll yourself: a saved run lists "Form 940 (federal unemployment) ... by Feb 1".
//   6. (a06) "View as" Front desk: no "Good morning, <owner's name>".
//   7. (a06) Wisconsin with 3 staff and no workers' comp ticked: an owner Needs you line; ticking it takes it away.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const M = require('./playtest/books-seed.js');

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
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const dialogs = [];
  page.on('dialog', d => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.books.monthsOpen,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        const S = SSApp.state();
        S.tier = t || 'owner';
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 6000);
  };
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
  const text = async () => flat(await page.locator('main').innerText());
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const base = (o = {}) =>
    page.evaluate(async o => {
      const S = SSApp.state();
      S.site = 'main';
      S.tier = 'owner';
      await SSApp.facts.set('business.state', o.state || 'wisconsin');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true }, type: o.type || 'bookstore' });
      delete S.mods.main;
      SSApp.save(true);
      SSApp.fillSwitchers && SSApp.fillSwitchers();
    }, o);

  // ---------- 1. Ask: guides by kind ----------
  await step('1', async () => {
    await base({ type: 'salon' });
    await go('#/home', 3000);
    const r = await page.evaluate(() => ({
      hits: ['How do I place an order?', 'PRH self-service ordering', 'Penguin Random House'].flatMap(q => SSApp.helpSearch(q).map(x => x.t)),
      chips: (SSApp.setHelpLevel && SSApp.setHelpLevel('expert'), SSJune.prompts('home')),
    }));
    ok(!r.hits.some(t => /PRH|Penguin|Simon|Hachette|Harper|Macmillan|Scholastic|Bookazine/.test(t)), '1. salon: no publisher guides in Ask (' + r.hits.join(' | ') + ')');
    ok(!r.chips.some(t => /place an order/.test(t)), '1. salon: no "How do I place an order?" chip (' + r.chips.join(' | ') + ')');
    await base({ type: 'bookstore' });
    const bk = await page.evaluate(() => SSApp.helpSearch('PRH self-service ordering').map(x => x.t)),
      bc = await page.evaluate(() => SSJune.prompts('home'));
    ok(bc.some(t => /place an order/.test(t)), '1. bookstore keeps the chip (' + bc.join(' | ') + ')');
    ok(bk.some(t => /PRH/.test(t)), '1. bookstore still finds the PRH guide (' + bk.join(' | ') + ')');
  });

  // ---------- 2. Stock: Log stock you bought ----------
  await step('2', async () => {
    await base();
    await go('#/stock', 3000);
    const t = page.locator('main a.buystock');
    ok((await t.count()) === 1 && /Log stock you bought/.test(await t.innerText()), '2. Stock has the "Log stock you bought" tile');
    await shot('2-stock');
    await t.click();
    await page.waitForTimeout(3000);
    const cat = await page.evaluate(() => {
      const s = [...document.querySelectorAll('main select')].find(x => [...x.options].some(o => o.value === 'Inventory purchases'));
      return [location.hash, s && s.value];
    });
    ok(cat[0] === '#/expenses' && cat[1] === 'Inventory purchases', '2. it opens Expenses with Inventory purchases picked (' + cat.join(' ') + ')');
    await go('#/stock', 2500, 'staff');
    ok((await page.locator('main a.buystock').count()) === 0, '2. not for front desk');
  });

  // ---------- 3. Tipped wage ----------
  const savePay = async (tick, state) => {
    await base({ state });
    const id = await page.evaluate(() => {
      const S = SSApp.state(),
        T = (S.shifts.team.main = S.shifts.team.main || []);
      let p = T.find(x => x.n === 'Tipsy');
      if (!p) T.push((p = { id: 'tipsy1', n: 'Tipsy', tier: 'staff' }));
      S.pay = S.pay || { people: {} };
      S.pay.people = S.pay.people || {};
      delete S.pay.people[p.id];
      SSApp.save(true);
      return p.id;
    });
    await go('#/team', 3000);
    dialogs.length = 0;
    await page.locator('main button[aria-label="Set pay for Tipsy"]').click();
    const f = page.locator('main form.paybox');
    await f.locator('input[name=rate]').fill('2.13');
    if (tick) await f.locator('input[name=tipped]').check();
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(800);
    return page.evaluate(i => SSApp.state().pay.people[i] || {}, id);
  };
  await step('3', async () => {
    let e = await savePay(true, 'texas');
    ok(dialogs.some(d => /Tipped wage: \$2\.13\/h is allowed federally/.test(d) && /check your state's tipped wage/.test(d)), '3. Texas + Gets tips: tipped-wage question (' + dialogs.join(' | ') + ')');
    ok(e.tipped === true && +e.rate === 2.13, '3. saved with tipped');
    e = await savePay(true, 'wisconsin');
    ok(dialogs.some(d => /\$2\.33/.test(d)), '3. Wisconsin + Gets tips: says $2.33 (' + dialogs.join(' | ') + ')');
    e = await savePay(false, 'texas');
    ok(dialogs.some(d => /below the federal minimum wage of \$7\.25/.test(d)) && !dialogs.some(d => /Tipped/.test(d)), '3. no tick: the plain warning (' + dialogs.join(' | ') + ')');
    ok(!e.tipped, '3. no tick: not tipped');
  });

  // ---------- 4. payday kept on "ourselves" ----------
  await step('4', async () => {
    await base();
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll').concat([
        { id: 'w32p1', site: 'main', date: '2026-11-15', cat: 'Payroll', amt: 900 },
        { id: 'w32p2', site: 'main', date: '2026-11-30', cat: 'Payroll', amt: 900 },
        { id: 'w32p3', site: 'main', date: '2026-12-15', cat: 'Payroll', amt: 900 },
      ]);
      S.payroll = { settings: { provider: 'gusto', sui: 3.05 }, runs: [], people: {}, check: {} };
      if (S.paySched) delete S.paySched;
      SSApp.save(true);
    });
    await go('#/payrollsetup', 4000);
    const lag0 = await page.locator('main input[name=lag]').inputValue();
    await page.locator('main select[name=provider]').selectOption('self');
    await page.waitForTimeout(500);
    const lag1 = await page.locator('main input[name=lag]').inputValue();
    ok(lag0 === '0' && lag1 === '0', '4. payday guessed from past pay stays on "ourselves" (' + lag0 + ' -> ' + lag1 + ')');
    const say = flat(await page.locator('main .lagstays').innerText().catch(() => ''));
    ok(!/moved/.test(say), '4. no "Payday moved" line when it did not move (' + say + ')');
    await page.locator('main select[name=provider]').selectOption('gusto');
    await page.waitForTimeout(500);
    const lag2 = await page.locator('main input[name=lag]').inputValue(),
      say2 = flat(await page.locator('main .lagstays').innerText().catch(() => ''));
    // fixw40 (r09): a payday guessed from past pay is never moved quietly: it stays and asks "Use N days?"
    ok(lag2 === '0' && /Gusto needs 4 business days.*Use \d+ days\?/.test(say2), '4. Gusto needs more days: asks first, number kept (' + lag2 + ', ' + say2 + ')');
  });

  // ---------- 5. Form 940 ----------
  await step('5', async () => {
    await base();
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = { settings: { provider: 'self', picked: true, sui: 3.05 }, runs: [], people: {}, check: {} };
      S.payroll.runs.push({ id: 'run-main-w32', site: 'main', start: '2026-12-01', end: '2026-12-15', payday: '2026-12-18', provider: 'self',
        rows: [{ id: 'a1', n: 'Sam', name: 'Sam', rate: 15, reg: 30, ot: 0, gross: 450 }] });
      SSApp.save(true);
      return SSApp.payroll.taxDue().map(e => e.say(e.amt));
    });
    ok(r.some(t => /^Form 940 \(federal unemployment\) about \$2\.70 for 2026\b.*by Feb 1/.test(t)), '5. Form 940 line with the amount (' + r.join(' | ') + ')');
    const nd = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
    ok(nd.some(t => /Form 940/.test(t)), '5. in Needs you too');
  });

  // ---------- 6. preview greeting ----------
  await step('6', async () => {
    await base();
    const r = await page.evaluate(() => {
      SSApp.myName = 'Marta';
      const own = SSApp.firstName();
      sessionStorage.setItem('ss-preview-from', 'owner');
      SSApp.state().tier = 'staff';
      const pv = SSApp.firstName();
      return [own, pv, SSAreas.greeting()];
    });
    ok(r[0] === 'Marta' && r[1] === '' && !/Marta/.test(r[2]), '6. preview as Front desk: no owner name (' + r.join(' | ') + ')');
    await page.evaluate(() => {
      sessionStorage.removeItem('ss-preview-from');
      delete SSApp.myName;
      SSApp.state().tier = 'owner';
    });
  });

  // ---------- 7. workers' comp ----------
  await step('7', async () => {
    await base();
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = { settings: { provider: 'gusto', sui: 3.05 }, runs: [], people: {}, check: {} };
      S.shifts.team.main = [{ id: 'o', n: 'Own', tier: 'owner' }, { id: 'x1', n: 'Ann', tier: 'staff' }, { id: 'x2', n: 'Bo', tier: 'staff' }];
      const two = SSAreas.needsList().filter(x => /Workers' comp/.test(x.t)).length;
      S.shifts.team.main.push({ id: 'x3', n: 'Cy', tier: 'staff' });
      const three = SSAreas.needsList().filter(x => /Workers' comp/.test(x.t)).map(x => x.t);
      S.payroll.check.wc = '2026-12-28';
      const done = SSAreas.needsList().filter(x => /Workers' comp/.test(x.t)).length;
      return { two, three, done };
    });
    ok(r.two === 0, '7. two staff: no line');
    ok(r.three.length === 1 && /Wisconsin requires it now \(3 employees\)/.test(r.three[0]), '7. three staff: the line (' + r.three.join(' | ') + ')');
    ok(r.done === 0, '7. ticked on Payroll setup: gone');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
