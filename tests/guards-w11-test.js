// Run: node tests/guards-w11-test.js [screenshot folder]
// "No silent taps" and guards from bot wave 11 (Dec 26; zv339-zv348; roadmap step 1), in the demo app:
//   1. pay below $7.25 asks first; in Wisconsin it can be the opportunity wage, with its end on the row
//   2. Add to team clears Under 16; Quick start's age checkboxes are not full width
//   3. the leaving checklist: a step's words open it, only the box ticks it
//   4. Save the fix with no reason says "Type why first"; any form says which box is empty
//   5. Quick start: the store-talk questions survive a redraw; a saved kind changes only on yes; Done says the rate
//   6. Money: a month that can't be added up says "Nothing typed for <month> yet"
//   7. Owner duties guess "Anyone on payroll?" from the team's pay rates
//   8. estimated tax: months with sales and no stock bought are named; the Jan 15 figure is split by payment
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-26T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); SSApp.state().tier = 'owner'; SSApp.save(true); });
  const go = async (hash, wait) => { await page.evaluate(x => { SSApp.state().tier = 'owner'; location.hash = '#/x'; location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const lastToast = () => page.evaluate(() => { const l = [...document.querySelectorAll('.toast')]; return l.length ? l[l.length - 1].textContent : ''; });

  // ---------- 1 + 2. Team: pay below the minimum, the form clears ----------
  ok(await page.evaluate(() => SSApp.taxState().wi), 'the demo store is in Wisconsin');
  await go('#/team', 1500);
  let f = page.locator('main form.addperson');
  await f.locator('[name=n]').fill('Kid A'); await f.locator('[name=u16]').check(); await f.locator('[name=rate]').fill('6.5'); await f.locator('[name=pin]').fill('4821');
  dialogs.length = 0; await f.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
  ok(dialogs.length === 1 && /below the \$7\.25 minimum wage/.test(dialogs[0]) && /opportunity wage: under 20, in the first 90 days/.test(dialogs[0]) && /from Mar 26, 2027/.test(dialogs[0]), '1. $6.50 asks about the opportunity wage, with the day full pay starts: ' + dialogs[0]);
  ok(/Opportunity wage until Mar 25/.test(await page.locator('main .chip.oppwage').first().innerText().catch(() => '')), '1. the row says until when');
  f = page.locator('main form.addperson');
  ok(!(await f.locator('[name=u16]').isChecked()) && (await f.locator('[name=n]').inputValue()) === '' && (await f.locator('[name=rate]').inputValue()) === '', '2. after Add to team, Under 16, name and pay are clear');
  // the owner says no: nothing is added
  await f.locator('[name=n]').fill('Low B'); await f.locator('[name=rate]').fill('5'); await f.locator('[name=pin]').fill('4822');
  page.removeAllListeners('dialog'); page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  dialogs.length = 0; await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  ok(/below the federal minimum wage of \$7\.25|below the \$7\.25/.test(dialogs[0] || '') && /Change the pay/.test(await page.locator('main .adderr').innerText()), '1. $5 asks, and "no" keeps them off the team with a reason');
  ok(!(await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].some(p => p.n === 'Low B'))), '1. Low B was not added');
  page.removeAllListeners('dialog'); page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  // the reminder on Today a week before it ends
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.n === 'Kid A'); S.pay.people[p.id].oppUntil = SSApp.addDays(SSApp.isoDay(new Date()), 5); SSApp.save(true); });
  ok((await page.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).map(x => x.t).join(' | '))).includes('Opportunity wage ends'), '1. Today reminds a week before the opportunity wage ends');
  // Quick start's age boxes at tablet width
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.evaluate(() => { SSApp.state().setup.main.quick = { step: 2 }; SSApp.save(true); }); await go('#/start');
  const w = await page.evaluate(() => document.querySelector('main .qs .checkrow input').getBoundingClientRect().width);
  ok(w > 0 && w < 40, '2. Quick start age checkbox is box-sized at 768 wide (' + Math.round(w) + 'px)');
  await page.setViewportSize({ width: 390, height: 844 });

  // ---------- 3. leaving checklist ----------
  await page.evaluate(() => { const s = SSApp.state(); s.handmoney = s.handmoney || {}; const m = (s.handmoney[s.site] = s.handmoney[s.site] || {}); m.access = m.access || {}; m.access.leaving = [{ id: 'x1', who: 'Max', why: 'quit', started: '2026-12-26', done: {} }]; SSApp.save(true); });
  await go('#/access/leave-max', 1200);
  const row = page.locator('main .leavestep', { hasText: 'Final pay' });
  await row.locator('a').click(); await page.waitForTimeout(600);
  ok(/#\/payperiod\/final:Max/.test(await page.evaluate(() => location.hash)) && await page.evaluate(() => !Object.keys(SSApp.state().handmoney[SSApp.state().site].access.leaving[0].done).length), '3. tapping "Final pay and their file" opens it and does not tick it');

  // ---------- 4. no silent taps ----------
  await go('#/timesheets', 1500);
  const d = page.locator('main details', { hasText: 'Fix times' }).first();
  await d.locator('summary').click(); await d.locator('[name=why]').fill(''); await d.locator('button', { hasText: 'Save the fix' }).click(); await page.waitForTimeout(300);
  ok(/Type why first\. It's kept with the record\./.test(await d.locator('.needmsg').innerText().catch(() => '')) && await d.locator('.needmsg').count() === 1 && await d.locator('.notsaved').count() === 0, '4. Save the fix with no reason says "Type why first" once, by the box (anchor 20, a06)');
  await go('#/expenses', 1200);
  await page.selectOption('main form select[name=cat]', 'Supplies'); // fixw36: no category is picked for you
  await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(300);
  ok(/Fill in "Amount" first\./.test(await page.locator('main .needmsg').first().innerText().catch(() => '')), '4. Add expense with no amount says which box');

  // ---------- 5. Quick start ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: '', quick: { step: 0 } }; SSApp.setStoreTax(null); SSApp.save(true); SSApp.fillSwitchers(); });
  await page.evaluate(() => SSApp.facts.set('business.state', null));
  await go('#/start', 800);
  await page.fill('main .qs input[aria-label="Business name"]', 'Gift Spot');
  await page.locator('main .qs .qstype[data-kind=gift]').click();
  await page.selectOption('main .qs select[aria-label="State the store is in"]', 'MN');
  await page.fill('main .qs input[aria-label="Sales tax rate (%), optional"]', '8.025');
  await page.locator('main .qs button.btn', { hasText: 'Next' }).click(); await page.waitForTimeout(500);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400); // a sync redraw
  ok(await page.locator('main .qs .storeway').count() === 1 && await page.locator('main .qs .qstype[data-kind]').count() === 0, '5. a redraw keeps the store-talk questions; no kind tiles under the finger');
  await page.locator('main .storeway .qstype').nth(1).click();
  ok(await page.locator('main .storeway').count() === 1, '5. an answer only highlights');
  await page.locator('main .storeway button.btn', { hasText: 'Next' }).click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => SSApp.state().setup.main.quick.step === 1 && SSApp.setupOf('main').type === 'gift' && SSApp.storeTax('main') === 8.025), '5. Next goes to step 2, kind and rate kept');
  await page.evaluate(() => { SSApp.state().setup.main.quick.step = 4; SSApp.save(true); }); await go('#/start');
  ok(/Sales tax: 8\.025% \(Minnesota\)/.test(await page.locator('main .qstax').innerText()), '5. the Done step says the rate back');
  await shot('guards-w11-done');
  await page.evaluate(() => { SSApp.state().setup.main.quick.step = 0; SSApp.save(true); }); await go('#/start');
  await page.locator('main .qs .qstype[data-kind=bookstore]').click();
  page.removeAllListeners('dialog'); page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  dialogs.length = 0; await page.locator('main .qs button.btn', { hasText: 'Next' }).click(); await page.waitForTimeout(500);
  ok(/Change your kind of store from "Gift shop"/.test(dialogs[0] || '') && await page.evaluate(() => SSApp.setupOf('main').type === 'gift'), '5. changing a saved kind asks, and "no" keeps it');
  page.removeAllListeners('dialog'); page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: 'The Blessed Fig Tree', type: 'bookstore', quick: { step: 4, done: true } }; S.setup.main.way = { joke: 'full', names: 'first', money: 'cash' }; SSApp.save(true); SSApp.fillSwitchers(); SSApp.facts.set('business.state', 'WI'); });

  // ---------- 6. Money month card ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].pos = 'none'; S.exp = []; (S.cashflow = S.cashflow || {})[S.site] = {}; SSApp.save(true); window.__of = SSApp.books.openedFor; SSApp.books.openedFor = () => { throw new Error('test'); }; });
  await go('#/money', 2500);
  ok(/Nothing typed for December yet\. Type it here ›/.test(await main()) && !/Could not add up/.test(await main()), '6. "Nothing typed for December yet. Type it here ›"');
  await page.evaluate(() => { SSApp.books.openedFor = window.__of; });

  // ---------- 7. owner duties ----------
  await go('#/duties/answers', 1500);
  let t = await main(); const i = t.indexOf('Anyone on payroll');
  ok(/Guessed: yes, \d+ people with pay rates/.test(t.slice(i, i + 160)), '7. "Anyone on payroll?" guessed from the team: ' + t.slice(i + 19, i + 80).replace(/\n+/g, ' '));

  // ---------- 8. estimated tax from partial data ----------
  await page.evaluate(() => { const S = SSApp.state(); S.exp = []; const sal = {}, st = {}; for (let m = 1; m <= 12; m++) { const k = '2026-' + String(m).padStart(2, '0'); sal[k] = 9000; if (m >= 9) st[k] = 4500; }
    S.booksLocal = { years: { 2026: { salesTypedBy: { [S.site]: sal }, stockTypedBy: { [S.site]: st } } }, assets: [], inv: [] }; if (S.payroll) S.payroll.est = []; SSApp.save(true); });
  const due = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { text: d.text, amount: d.amount, q4: d.quarters[3].suggest, notRec: d.notRec.length }; });
  ok(/^Rough: no stock bought is logged for Jan to Aug, so this is too high\./.test(due.text), '8. the headline names the months with no stock bought: ' + due.text);
  // wave 12 (a05): nothing recorded for the year: the figure is this payment's own share, the earlier ones "not recorded yet"
  ok(due.amount === due.q4 && !/for earlier ones/.test(due.text) && due.notRec === 3, '8. the Jan 15 figure is this payment = the Q4 row ($' + due.q4 + '); 3 earlier ones not recorded yet');
  await go('#/books', 2500);
  ok(/Rough: no stock bought is logged for Jan to Aug/.test(await page.locator('main .taxdue').first().innerText()), '8. Tax year shows it at the top');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
