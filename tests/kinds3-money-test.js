// Round 3 of the kinds money fixes: what the week's number leaves out, labor with hours worked, price a cleaning kept and
// compared, a recount that can fix typed cash sales, no rental screens for customers' homes.
// Made-up numbers only. Run: node tests/kinds3-money-test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 600, height: 960 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(), errs = []; page.on('pageerror', x => errs.push(x.message));
  let said = ''; page.on('dialog', d => { said = d.message(); d.dismiss(); });
  await page.clock.install({ time: new Date('2027-01-15T12:00:00') }); // a Friday; the week starts Sunday Jan 10
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(900); };
  const main = () => page.locator('main').evaluate(m => m.textContent.replace(/\s+/g, ' '));
  const kind = (k, st) => page.evaluate(async ([k, st]) => { const A = SSApp, S = A.state(); A.setSiteType('main', k); S.setup.main.pos = 'none'; S.tier = 'owner'; S.site = 'main'; S.exp = []; S.shifts.punches = { main: [] }; S.shifts.sched = { main: [] }; S.shifts.team = { main: [{ id: 't1', n: 'Ana', tier: 'staff' }] }; S.pay = { people: { t1: { rate: 12 } } };
    S.cashflow = { main: { days: {} } }; await A.facts.set('business.state', st); await A.facts.set('hours.week', { sun: null, mon: ['07:00', '15:00'], tue: ['07:00', '15:00'], wed: ['07:00', '15:00'], thu: ['07:00', '15:00'], fri: ['07:00', '15:00'], sat: null }); A.save(true); A.fillSwitchers(); }, [k, st]);
  const set = (days, exp) => page.evaluate(([days, exp]) => { const S = SSApp.state(); S.cashflow.main.days = days; S.exp = exp.map((x, i) => Object.assign({ id: 'e' + i, site: 'main' }, x)); SSApp.save(true); }, [days, exp || []]);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && SSApp.VIEWS.week && SSApp.VIEWS.owed && SSApp.VIEWS.hire && SSApp.VIEWS.compare, null, { timeout: 20000 });

  const team = n => page.evaluate(n => { const S = SSApp.state(); S.shifts.team = { main: ['Ana', 'Ben', 'Cal'].slice(0, n).map((x, i) => ({ id: 't' + i, n: x, tier: 'staff', rate: 15 })) };
    S.pay = { people: { t0: { rate: 15 }, t1: { rate: 15 }, t2: { rate: 15 } } }; SSApp.save(true); }, n);
  const punch = l => page.evaluate(l => { SSApp.state().shifts.punches.main = l.map((d, i) => ({ id: 'q' + i, pid: 't0', who: 'Ana', in: new Date(d + 'T08:00:00').toISOString(), out: new Date(d + 'T16:00:00').toISOString() })); SSApp.save(true); }, l);
  // ---------- what the week's number leaves out ----------
  const dec = {}; for (let i = 1; i <= 31; i++) dec['2026-12-' + String(i).padStart(2, '0')] = { total: 1000, tax: 0 };
  const wk = {}; ['11', '12', '13', '14', '15'].forEach(d => (wk['2027-01-' + d] = { total: 800, tax: 0 }));
  await kind('cafe', 'OH'); await team(1); await punch(['2027-01-11', '2027-01-12']);
  await set(Object.assign({}, wk, dec), [{ date: '2026-12-09', cat: 'Food and ingredients', amt: 15500, payee: 'Roaster' }, { date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800 }, { date: '2026-12-30', cat: 'Payroll', amt: 1600 }, { date: '2027-01-14', cat: 'Payroll', amt: 1600 }]);
  await go('#/week'); await page.waitForTimeout(700); let t = await main();
  ok(/before food\./.test(t), 'the plain sentence says food is not in it');
  ok(/No food bought is in this week\. In December it was 50% of sales, which is about \$2,000/.test(t), 'its own December share, on this week\'s sales');
  ok(/January rent isn't typed yet \(the last one was \$1,800\)/.test(t), 'missing rent is named');
  ok(/All \$[\d,]+ of the payroll is taken off this week, though it pays for more days/.test(t) && /Left over takes off all \$/.test(t), 'a 15-day payroll: both figures explained');
  await page.evaluate(() => SSApp.setSiteType('main', 'bookstore')); await go('#/week'); await page.waitForTimeout(500);
  ok(await page.locator('.weeknotin').count() === 0, 'a bookstore sees no new box');

  // ---------- master calendar ----------
  await kind('cafe', 'OH'); await team(1); await punch(['2027-01-11', '2027-01-12', '2027-01-13']); await set(Object.assign({}, wk, dec), [{ date: '2026-12-09', cat: 'Food and ingredients', amt: 15500 }]);
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow.main.sales = 4000; S.shifts.sched.main = [{ id: 's1', who: 'Ana', date: '2027-01-16', start: '09:00', end: '12:00' }]; SSApp.save(true); });
  await go('#/calendar'); await page.waitForTimeout(700);
  t = await page.locator('.pccost').innerText();
  ok(/labor is (9|1\d)% of sales \(hours worked so far and shifts still to come\)/.test(t), 'labor counts the hours worked: ' + (t.match(/labor is[^.]*/) || [''])[0]);
  ok(/Restocking is taken as 50% of sales, what you spent in December/.test(t), 'restocking from its own month');

  // ---------- price a cleaning ----------
  await kind('cleaning', 'WI'); await team(3); await punch(['2027-01-04', '2027-01-05']); await set({ '2027-01-04': { total: 1600, tax: 0 } });
  await go('#/hire/price'); await page.locator('.pricejob input[name=hours]').fill('3');
  ok(/The last 4 weeks brought in about \$100\.00 an hour/.test(await main()) && await page.locator('.pricenow.warnc').count() === 1, 'the price is compared with an hour now');
  const kept = await page.evaluate(() => localStorage.getItem('ss-pricejob-main') || Object.keys(localStorage).filter(k => /pricejob/.test(k)).map(k => localStorage.getItem(k))[0]);
  ok(/"hours":"3"/.test(kept) && !/rate/.test(kept), 'what was typed is kept, never the pay rate');
  await go('#/hire'); ok(/You have 3 employees, so Wisconsin requires it now/.test(await main()), 'workers\' comp: needed now with 3');
  ok(await page.evaluate(() => { const S = SSApp.state(); S.upkeep = { main: { units: ['Green house'], info: { 'Green house': { name: 'Green house', kind: 'home' } } } }; const home = SSApp.stayUnits().length, v = SSApp.viewOn('stays'); S.upkeep.main.info['Green house'].kind = 'rental'; return home === 0 && !v && SSApp.stayUnits().length === 1; }), 'a customer\'s home is not a rental unit; a marked rental is');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
