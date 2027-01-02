// Money for the kinds that aren't a bookstore (bot reports k01-k12): payroll taxes in the week once, a two-week payroll
// spread for labor %, cash and card that don't add up, names and words that fit a café, a cleaning company, a game shop.
// Made-up numbers only. Run: node tests/kinds-money-test.js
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
  const page = await c.newPage(), errs = []; page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-13T12:00:00') }); // a Wednesday; the week starts Sunday Jan 10
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(700); };
  const main = () => page.locator('main').evaluate(m => m.textContent.replace(/\s+/g, ' '));
  const kind = (k, st) => page.evaluate(([k, st]) => { const A = SSApp, S = A.state(); A.setSiteType('main', k); S.setup.main.pos = 'none'; S.tier = 'owner'; S.site = 'main'; S.exp = []; S.shifts.punches = { main: [] }; S.shifts.sched = S.shifts.sched && Array.isArray(S.shifts.sched) ? [] : S.shifts.sched;
    S.cashflow = S.cashflow || {}; S.cashflow.main = { days: {} }; S.facts = S.facts || {}; if (st && A.facts && A.facts.set) A.facts.set('business.state', st); A.save(true); A.fillSwitchers(); }, [k, st || '']);
  const week = (days, exp) => page.evaluate(([days, exp]) => { const S = SSApp.state(); S.cashflow.main.days = days; S.exp = exp.map((x, i) => Object.assign({ id: 'e' + i, site: 'main' }, x)); SSApp.save(true); }, [days, exp]);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && SSApp.VIEWS.week && SSApp.VIEWS.owed && SSApp.VIEWS.bizplan && SSApp.VIEWS.compare, null, { timeout: 20000 });
  const D = { '2027-01-10': { total: 500, tax: 0 }, '2027-01-11': { total: 500, tax: 0 }, '2027-01-12': { total: 500, tax: 0 } };

  // ---------- a. payroll taxes ----------
  await kind('cafe', 'WI');
  await page.evaluate(() => { SSApp.state().shifts.team = { main: [] }; SSApp.save(true); });
  const left = () => page.evaluate(() => SSApp.weekLeft());
  await week(D, [{ date: '2027-01-11', cat: 'Food and ingredients', amt: 450 }]); const l0 = await left();
  await week(D, [{ date: '2027-01-11', cat: 'Food and ingredients', amt: 450 }, { date: '2027-01-12', cat: 'Payroll taxes', amt: 100 }]); const l1 = await left();
  ok(Math.abs(l0 - l1 - 100) < 0.01, 'a. $100 of payroll taxes logged takes $100 off Left over (' + l0 + ' to ' + l1 + ')');
  await week(D, [{ date: '2027-01-11', cat: 'Payroll', amt: 300 }, { date: '2027-01-12', cat: 'Payroll taxes', amt: 100 }]); await go('#/week');
  ok(/payroll taxes logged: \$100\.00/.test(await main()) && /They count as labor/.test(await main()), 'a. the Labor row names them');
  await week(D, [{ date: '2027-01-11', cat: 'Payroll taxes', amt: 100, src: 'payroll:x' }]); const l2 = await left();
  await week(D, []); ok(Math.abs(l2 - (await left())) < 0.01, 'a. taxes the pay run logged are not taken twice (the clock counts them)');

  // ---------- b. a two-week payroll ----------
  const two = [{ date: '2026-12-29', cat: 'Payroll', amt: 700 }, { date: '2027-01-12', cat: 'Payroll', amt: 700 }];
  await week(D, two); await go('#/week'); let t = await main();
  ok(/23\.3%/.test(t) && /payroll logged covers 14 days/.test(t) && !/46\.7%/.test(t), 'b. $700 for 14 days is $350 of this week: 23.3%, and it says so');
  await week(D, [{ date: '2027-01-05', cat: 'Payroll', amt: 300 }, { date: '2027-01-12', cat: 'Payroll', amt: 300 }]); await go('#/week'); t = await main();
  ok(/20%/.test(t) && !/payroll logged covers/.test(t), 'b. a weekly payroll is left as it was');

  // ---------- c. how people paid ----------
  await week({ '2027-01-12': { total: 612.4, cash: 148, tax: 30 } }, []); await go('#/week'); t = await main();
  ok(/cash \$148\.00 · card not typed/.test(t) && /\$464\.40 not split yet/.test(t) && !/Customers paid \$148/.test(t), 'c. the rest is "not split yet", never "Customers paid $148"');
  await go('#/sales/2027-01-13'); await page.fill('main input[name=total]', '612.40'); await page.fill('main input[name=cash]', '148');
  ok(/Card: \$464\.40\?/.test(await page.locator('main .ccoff').innerText()), 'c. the form offers "Card: $464.40?"');
  await page.click('main .ccrest'); ok(await page.inputValue('main input[name=card]') === '464.40', 'c. one tap fills it in');

  // ---------- h. food cost ----------
  await week(D, [{ date: '2027-01-11', cat: 'Food and ingredients', amt: 450 }]); await page.evaluate(() => sessionStorage.clear()); await go('#/week'); t = await main();
  ok(/Food cost: 30% of sales/.test(t) && /rough guide is about 30-35%, from/.test(t), 'h. a café sees its food cost beside the rough range');

  // ---------- d. collect ----------
  const due = await page.evaluate(() => { const r = SSApp.salesTax; SSApp.salesTax = () => 5.5; const x = SSApp.pickupDue({ price: 60 }), y = SSApp.pickupDue({ price: 60, paid: 20 }); SSApp.salesTax = () => null; const z = SSApp.pickupDue({ price: 60 }); SSApp.salesTax = r; return [x, y, z]; });
  ok(due[0].collect === 'Collect $63.30 (tax included)' && due[1].collect === 'Collect $43.30 (tax included)' && due[2].collect === 'Collect $60.00 + tax', 'd. one figure to collect, tax in it: ' + due.map(x => x.collect).join(' / '));

  // ---------- e. departments ----------
  for (const [k, names] of [['cafe', ['Drinks', 'Food', 'Beans and retail']], ['games', ['Cards', 'Board games', 'Minis and paints', 'Events']], ['cleaning', ['Regular homes', 'One-time cleans', 'Offices']], ['bookstore', ['Books', 'Gifts & cards', 'Food & drink']]]) {
    await kind(k); await go('#/sales/depts'); const v = await page.evaluate(() => [...document.querySelectorAll('#depteditor .deptrow input[maxlength="30"]')].map(x => x.value));
    ok(v.join('|') === names.join('|'), 'e. ' + k + ': ' + v.join(', ')); }

  // ---------- f + g + j + k. a cleaning company ----------
  await kind('cleaning', 'IL'); await go('#/sales'); t = await main();
  ok(!/register/i.test(t) && /Cash and checks/.test(t), "f. Today's sales has no register, and says where a check goes" + (/register/i.test(t) ? ': ' + t.match(/.{50}register.{30}/i)[0] : ''));
  await go('#/owed/new'); t = await main(); ok(/Customer who owes it/.test(t) && !/register|library/i.test(t), 'f. Owed to us says customer, no register');
  await go('#/owed'); ok(!/register|false/i.test(await main()), 'f. the list has no register line');
  await go('#/ripple/hire'); t = await main(); ok(/more cleanings at \$150 each/.test(t) && /for each hour they work/.test(t) && !/\$22 sales/.test(t), 'f. a hire is counted in cleanings, with the cost of an hour');
  await go('#/whatittakes/cleaning'); t = await main(); ok(/Your state sets when it is required/.test(t) && !/Wisconsin/.test(t), 'j. outside Wisconsin the workers\' comp line says your state');
  await go('#/whatittakes/cafe'); ok(!/Wisconsin/.test(await main()), 'j. and the café page too');
  await go('#/expenses'); const gas = await page.evaluate(() => [...document.querySelectorAll('main select[name=cat] option')].map(o => [o.value, o.textContent]).find(o => /^Gas/.test(o[1])));
  ok(gas && gas[0] === 'Vehicle (actual costs)', 'g. "Gas, car and van" is in the list and saves as the same category');
  const bookish = /\b(manga|bookstore|bookshop|book fairs?)\b/i, holders = () => page.evaluate(() => [...document.querySelectorAll('main [placeholder]')].map(x => x.placeholder).join(' | '));
  for (const k of ['cleaning', 'cafe', 'games']) { await kind(k); for (const r of ['bizplan', 'loanready', 'changeline', 'backing']) { await go('#/' + r); await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true))); const x = (await main()) + (await holders()), m = x.match(new RegExp('.{0,60}' + bookish.source + '.{0,30}', 'i')); ok(!m, 'k. ' + k + ' #/' + r + ' has no bookstore words' + (m ? ': ' + m[0] : '')); } }
  await kind('bookstore', 'WI'); await go('#/changeline'); ok(/From an owner who did this/.test(await main()), 'k. a bookstore keeps the owner story');
  await go('#/whatittakes/cleaning'); ok(/3 or more employees, or once you pay \$500/.test(await main()), 'j. a Wisconsin store reads the DWD rule');

  // ---------- i. how you compare ----------
  await kind('cafe'); await page.evaluate(() => { const A = SSApp; A.state().stays = {}; A._c = A.books.compute; A.books.compute = async y => Object.assign({}, await A._c(y, 'main'), { salesTotal: y === 2026 ? 90000 : 0 }); });
  await go('#/compare'); await page.waitForTimeout(800);
  ok(await page.locator('main select[aria-label=Year]').inputValue() === '2026', 'i. an empty new year opens on last year');
  ok(await page.locator('#cmp-sections').count() === 0 && !/Payouts this year|Feet of shelf/.test(await main()), 'i. no shelf feet or rental rows for a café');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
