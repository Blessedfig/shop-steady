// Round 2 of the kinds money fixes (bot reports k01-k12): one rule for labor %, a plain "did I make money" line, typed
// hours on every ticked day, food cost for the month, same-shift cash refunds, the true cost of an hour, price a cleaning.
// Made-up numbers only. Run: node tests/kinds2-money-test.js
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

  // ---------- typed hours: every ticked day, from opening, never flagged; labor % waits everywhere ----------
  await kind('cafe', 'OH'); await set({ '2027-01-15': { total: 600, tax: 0 } });
  await set({ '2027-01-11': { total: 600, tax: 0 } }, [{ date: '2027-01-11', cat: 'Payroll', amt: 500 }]); await go('#/week'); let t = await main();
  ok(/waits for sales on 3 days/.test(t) && !/Labor was \d+% of sales/.test(t), 'labor % is hidden below the table too while days are missing');
  ok(/So far this week you made about \$\d+|So far this week you came out about/.test(t) && /3 open days have no sales typed/.test(t), 'one plain sentence says how the week went and what is missing');
  ok(/Tue, Jan 12; Wed, Jan 13 and Thu, Jan 14/.test(t), 'the days are listed in order, one by one');
  const flagged = await page.evaluate(() => { const S = SSApp.state(), p = (d, o) => ({ id: 'p' + d, pid: 't1', who: 'Ana', in: new Date(d + 'T09:00:00').toISOString(), out: new Date(d + 'T17:00:00').toISOString(), via: 'added', typedWk: !!o }); S.shifts.punches.main = [p('2027-01-11', 1), p('2027-01-12', 0)]; SSApp.save(true); const l = SSApp.clockChecks().map(x => x.p.id); S.shifts.punches.main = []; return l; });
  ok(flagged.length === 1 && flagged[0] === 'p2027-01-12', 'a weekly total typed as hours is never "after closing"; a real late one still is');
  await set({}, [{ date: '2027-01-11', cat: 'Supplies', amt: 20 }]); await page.evaluate(() => { SSApp.state().shifts.sched.main = [{ id: 's0', who: 'Ana', date: '2027-01-04', start: '09:00', end: '12:00' }]; SSApp.save(true); });
  await go('#/week/2027-01-10'); await page.evaluate(() => { document.querySelector('details.weekhrsbox').open = true; });
  for (const x of await page.locator('.weekhrsdays input').all()) await x.check();
  await page.locator('.weekhrs input').first().fill('24'); await page.click('.weekhrsbox button'); await page.waitForTimeout(300);
  const pu = await page.evaluate(() => SSApp.state().shifts.punches.main.map(p => [new Date(p.in).getDate(), new Date(p.in).getHours(), (new Date(p.out) - new Date(p.in)) / 36e5]));
  ok(pu.length === 4 && pu.every(p => p[1] === 7 && p[2] === 6), '24 h over 4 ticked days is 6 h a day from 7 AM: ' + JSON.stringify(pu));

  // ---------- food cost of the month, owner only; what is coming ----------
  const dec = {}; for (let i = 1; i <= 31; i++) dec['2026-12-' + String(i).padStart(2, '0')] = { total: 1000, tax: 0 };
  await kind('cafe', 'OH'); await set(Object.assign({ '2027-01-13': { total: 500, tax: 0 } }, dec), [{ date: '2026-12-18', cat: 'Food and ingredients', amt: 16120, payee: 'Roaster' }, { date: '2026-11-18', cat: 'Food and ingredients', amt: 9000, payee: 'Roaster' }]);
  await go('#/week'); await page.waitForTimeout(600); t = await main();
  ok(/Food cost in December: 52% of sales/.test(t) && /30-35%/.test(t), 'the month\'s food cost sits beside the rough range');
  ok(/Coming up, not taken off above: Roaster, about \$16,120 \(around the 18th/.test(t), 'an order that goes out every month about now is named');
  ok(await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; const r = SSApp.foodCostLine(10, 20, 'x'); S.tier = 'owner'; return r === null; }), 'a manager never gets it');
  ok(await page.evaluate(() => { SSApp.setSiteType('main', 'bookstore'); const r = SSApp.foodCostLine(10, 20, 'x'); SSApp.setSiteType('main', 'cafe'); return r === null; }), 'a bookstore never gets it');

  // ---------- sales tax ----------
  ok(await page.evaluate(() => /does not tax food taken to go/.test(SSApp.foodTaxNote('OH').t) && SSApp.foodTaxNote('WI') === null), 'to-go food: said for Ohio only, where its tax site was read');
  await go('#/sales/2027-01-15'); ok(/To-go orders go here/.test(await main()), 'the part not taxed box says to-go for an Ohio coffee shop');
  await kind('cleaning', 'TX'); await page.evaluate(() => { SSApp.state().setup.main.svcTax = 'no'; SSApp.setStoreTax(null); });
  await go('#/sales/2027-01-15'); ok(/Texas taxes house cleaning/.test(await main()), 'a Texas cleaning business is told its state taxes cleaning');
  await page.fill('main input[name=svc]', '305'); await page.waitForTimeout(200);
  ok(!/can't tell yet/.test(await page.locator('main .taxest').innerText()), 'all of it not taxed: no "can\'t tell yet"');

  // ---------- pay under the state's minimum ----------
  await kind('cafe', 'OH'); await go('#/team'); await page.waitForTimeout(300);
  ok(await page.locator('form.addperson input[name=tipped]').count() === 1, 'a coffee shop is asked about tips when adding someone');
  await page.fill('form.addperson input[name=n]', 'Zed'); await page.fill('form.addperson input[name=rate]', '8'); await page.fill('form.addperson input[name=pin]', '4826'); said = '';
  await page.click('form.addperson button[type=submit]'); await page.waitForTimeout(500);
  ok(/Ohio's minimum wage is \$11\.40/.test(said), 'pay under Ohio\'s own minimum asks first: ' + said.slice(0, 70));

  // ---------- the true cost of a hire, and the price of a cleaning ----------
  await kind('cleaning', 'WI'); await go('#/hire');
  const rp = await page.evaluate(async () => { const d = document.createElement('div'); document.querySelector('main').append(d); const out = {}; for (const w of [50, 26]) { d.textContent = ''; SSApp.ripplePanel(d, 'hire', { rate: 13.5, weeks: w }); await new Promise(r => setTimeout(r, 700)); out[w] = d.textContent.replace(/\s+/g, ' '); } d.remove(); return out; });
  const per = w => +((rp[w].match(/About \$([\d.]+) for each hour they work/) || [])[1] || 0);
  ok(per(50) > 15 && per(26) > 15, 'the cost per hour uses the weeks they work: $' + per(50) + ' and $' + per(26));
  ok(!/42% margin/.test(rp[50]) && /You sell hours, not goods/.test(rp[50]) && /a guess, and cleaning work may cost more/.test(rp[50]), 'no shop margin for cleaning, and workers\' comp is called a guess');
  ok(await page.locator('.pricelink a').count() === 1, 'the hire screen links the price worksheet');
  await go('#/hire/price'); for (const [k, v] of [['people', '2'], ['hours', '3'], ['drive', '30'], ['rate', '10'], ['comp', '9'], ['supplies', '16'], ['keep', '20']]) await page.fill('.pricejob input[name=' + k + ']', v);
  const tax = await page.evaluate(() => SSApp.PAYROLL_TAX), want = Math.ceil((7 * 10 * (1 + tax + 0.09) + 16) / 0.8 - 1e-9);
  ok((await main()).includes('About $' + want + ' a visit'), 'price a cleaning: 7 paid hours, supplies and 20% kept is $' + want);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; }); await go('#/hire/price'); ok(!(await page.locator('.pricejob').count()), 'a manager does not get it (it shows pay)');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; });

  // ---------- owed ----------
  await page.evaluate(() => { SSApp.state().cashflow.main.owed = [{ id: 'o1', who: 'Pat', amt: 120, due: '2027-01-05', what: '1 cleaning', sent: '2026-12-05' }]; SSApp.save(true); });
  await go('#/owed'); t = await main(); ok(/Customers who pay later/.test(t) && !/Schools/.test(t) && await page.locator('.owedremind').count() === 1, 'Owed to us says customers, with a reminder to copy');

  // ---------- drawer: same-shift refund, big bills ----------
  await kind('cafe', 'WI'); await page.evaluate(() => { SSApp.state().handbook = SSApp.state().handbook || {}; });
  await page.evaluate(() => { const S = SSApp.state(), now = new Date(), me = (SSApp.me && SSApp.me()) || 'Owner'; S.till = S.till || {}; S.till.sessions = undefined; window.__now = now.toISOString(); });
  await go('#/till'); // the drawer: count in, then a cash refund for a drink sold this same shift
  await page.evaluate(() => { const S = SSApp.state(), H = S.handbook[S.site] = S.handbook[S.site] || {}; H.awayLog = H.awayLog || []; window.__ref = { id: 'w1', at: new Date(Date.now() + 1000).toISOString(), sit: 'refund', paid: 'cash', how: 'full', ok: true, amt: 5.27 }; });
  const first = page.locator('main form input[name=b20]').first(); await first.evaluate(e => { let p = e; while ((p = p.parentElement)) if (p.tagName === 'DETAILS') p.open = true; });
  await first.fill('2'); await page.locator('main form input[name=b100]').first().fill('1'); await page.locator('main form input[name=b10]').first().fill('1');
  await page.locator('main button[type=submit]', { hasText: /Start my drawer/ }).first().click(); await page.waitForTimeout(500);
  await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].awayLog.unshift(window.__ref); SSApp.save(true); }); await page.clock.fastForward(4 * 3600e3); await go('#/till/out');
  const ref = page.locator('main input[name=refunds]').first(), box = page.locator('main .crsame');
  ok(await box.count() === 1 && /on this same shift\?/.test(await box.textContent()) && await ref.inputValue() === '0', 'a food store is asked if the refund was this same shift, and it is left out until told');
  await box.locator('button').nth(1).click(); const no = await ref.inputValue(); await box.locator('button').nth(0).click();
  ok(no === '5.27' && await ref.inputValue() === '0', '"an earlier sale" counts it, "this shift" leaves it out');
  await page.fill('main input[name=sales]', '20'); const f2 = page.locator('main form', { has: page.locator('button', { hasText: 'Finish my drawer' }) });
  await f2.locator('input[name=b100]').fill('1'); await f2.locator('input[name=b10]').fill('5'); await f2.locator('input[name=b20]').fill('1');
  await f2.locator('button[type=submit]').click(); await page.waitForTimeout(600); t = await main();
  ok(/Balanced/.test(t) && /Swap the \$50s and \$100s/.test(t), 'a right drawer balances, and a $100 bill left as change is named');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 2).join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
