// Run: node tests/sales-w10-test.js [screenshot folder]
// Wave 10 sales and money (Dec 25 playtests zv331, zv334, zv335, zv337; council r127 E), demo app on Dec 24, no Shopify:
//   1. Today's sales: cash + card that match neither total + tips nor the total get one soft "Check?" line (500 + 900
//      vs 1,299 + 130), on the form and when saved; saving a past day moves on to the next day, not today
//   2. A "rate limit" from the server while sending says the change is kept on this device (sync.js), never the
//      sign-in wording, and waits a minute
//   3. "Sales missing N of M days" counts from the opening day; on opening day it says nothing
//   4. Set-aside with supplier costs missing says what is missing, links to it, and a figure labelled "rough"
//   5. Weekly: stock bought says it counts the week paid; a month's rent shows as "this week's share"
//   6. Weekly: "pay missing" lets the owner type a week's hours, saved as added clock-ins marked as typed there
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  // ---------- 2. static: the sync wording for a rate limit ----------
  const sync = fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8');
  ok(/slow \? 'Saved on this device\. The server is busy, so sending waits a minute and goes by itself\.'/.test(sync), '2. a rate limit while sending says "Saved on this device", not the sign-in wording');
  ok(/Math\.max\(slow \? 60000 : 0,/.test(sync), '2. and waits at least a minute before sending again');
  ok(!/check_pin|desk_pin_fails/.test(fs.readFileSync(path.join(ROOT, 'app/daysales.js'), 'utf8')), '2. sales saves never touch the PIN limit');

  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00')); // a Thursday; this week starts Sun Dec 20
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && window.SSShifts && SSApp.laborDetail, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1200); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' '));
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { days: {} };
    SSApp.save(true); });

  // ---------- 1. cash + card vs total + tips ----------
  await go('#/sales/2026-12-22'); await page.waitForSelector('main input[name=total]');
  await page.fill('main input[name=total]', '1299'); await page.fill('main input[name=cash]', '500');
  await page.fill('main input[name=card]', '900'); await page.fill('main input[name=tips]', '130'); await page.waitForTimeout(150);
  let line = await page.locator('main .ccoff').innerText();
  ok(line === 'Cash + card is $29.00 less than total + tips. Check?', '1. one soft line on the form (' + line + ')');
  await shot('sales-w10-check');
  await page.locator('main form.card button[type=submit]').first().click(); await page.waitForTimeout(400);
  ok(/Cash \+ card is \$29\.00 less than total \+ tips\. Check\?/.test(await toasts()), '1. and the same line when saved');
  ok(/#\/sales\/2026-12-23$/.test(await page.evaluate(() => location.hash)), '1. after saving Dec 22 the form moves on to Dec 23, not today');
  await page.fill('main input[name=total]', '480'); await page.fill('main input[name=cash]', '170'); await page.fill('main input[name=card]', '310'); await page.fill('main input[name=tips]', '72'); await page.waitForTimeout(150);
  ok(!(await page.locator('main .ccoff').innerText()), '1. cash + card = the total (tips on top): no line');
  await page.fill('main input[name=card]', '382'); await page.waitForTimeout(150);
  ok(!(await page.locator('main .ccoff').innerText()), '1. cash + card = total + tips: no line');
  await page.fill('main input[name=tips]', ''); await page.fill('main input[name=card]', '320'); await page.waitForTimeout(150);
  ok((await page.locator('main .ccoff').innerText()) === 'Cash + card is $10.00 more than the total. Check?', '1. no tips: "more than the total"');
  // a refused save keeps the form and its day
  await page.fill('main input[name=untaxed]', '999'); await page.locator('main form.card button[type=submit]').first().click(); await page.waitForTimeout(300);
  ok(/#\/sales\/2026-12-23$/.test(await page.evaluate(() => location.hash)) && (await page.locator('main input[name=total]').inputValue()) === '480', '1. a refused save keeps the day and the numbers');

  // ---------- 3. missing days from the opening day ----------
  const gap = (opened, days) => page.evaluate(async ([o, d]) => { const S = SSApp.state(); S.tax = Object.assign({}, S.tax); if (o) S.tax.opened = o; else delete S.tax.opened;
    S.cashflow[S.site] = { days: d }; SSApp.save(true); return (await SSApp.daySales.thisMonth()).gap; }, [opened, days]);
  let g = await gap('2026-12-24', { '2026-12-24': { total: 300 } });
  ok(g === null, '3. opening day, its sales typed: nothing missing (' + JSON.stringify(g) + ')');
  g = await gap('2026-12-24', {});
  ok(g === null, '3. opening day, nothing typed yet: nothing missing');
  g = await gap('2026-12-19', { '2026-12-24': { total: 300 } });
  ok(g && g.miss === 5 && g.of === 6, '3. opened Dec 19: 5 of 6 days missing, not 23 of 24 (' + JSON.stringify(g) + ')');
  await go('#/money', 2000);
  const t3 = await txt();
  ok(/Sales missing for 5 of 6 days/.test(t3) && !/of 24 days/.test(t3), '3. Money says 5 of 6');

  // ---------- 4. set-aside: what is missing, and a rough figure ----------
  await page.evaluate(async () => { const S = SSApp.state(); const Y = await SSApp.books.DB.year(2026);
    Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.begInv; delete Y.endInv; await SSApp.books.DB.saveYear(2026, Y);
    S.tax.opened = '2026-01-01';
    const days = {}; for (let m = 1; m <= 12; m++) days['2026-' + String(m).padStart(2, '0') + '-10'] = { total: 2000, tax: 100 };
    S.cashflow[S.site] = { days }; S.exp = [{ id: 'w10s', site: S.site, date: '2026-11-03', cat: 'Supplies', amt: 840, payee: 'Yarn supplier' }];
    SSApp.save(true); });
  const d4 = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { unsure: d.unsure, why: d.why, rough: d.rough, src: (await SSApp.books.compute(2026, 'all')).cogsSrc }; });
  ok(d4.unsure && d4.why && (d4.src === 'books' ? /Jan 1 shelf/.test(d4.why.t) : /No stock bought is logged for 2026\. \$840 is logged as Supplies/.test(d4.why.t)), '4. it says exactly what is missing (' + (d4.why && d4.why.t) + ')');
  ok(typeof d4.rough === 'number', '4. a rough figure is worked out (' + d4.rough + ')');
  await go('#/money', 2500);
  const t4 = await txt();
  ok(/Rough, from sales minus logged costs: about \$[\d,]+/.test(t4) && /Too high while supplier costs are missing|item costs are a guess/.test(t4), '4. Money labels the figure rough');
  ok(await page.locator('main a:text-matches("Add stock bought|Check them on Tax year")').count() > 0, '4. with a link to fix it');
  await shot('sales-w10-setaside');

  // ---------- 5. weekly: stock and rent ----------
  await page.evaluate(() => { const S = SSApp.state(), site = S.site;
    S.cashflow[site] = { days: { '2026-12-22': { total: 1000 }, '2026-12-23': { total: 1000 } } };
    S.exp = [{ id: 'r1', site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 3100 }, { id: 'k1', site, date: '2026-12-21', cat: 'Inventory purchases', amt: 600 }];
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; S.shifts.team[site] = [{ id: 'w10a', n: 'Pat', tier: 'staff' }, { id: 'w10b', n: 'Lee', tier: 'staff' }];
    S.pay = { people: { w10a: { rate: 15 }, w10b: { rate: 20 } } }; SSApp.save(true); });
  await go('#/week/2026-12-20', 1500);
  let t5 = await txt();
  ok(/Stock bought this week \(Expenses\)\s+\$600\.00/.test(t5) && /count stock the day you paid for it/.test(t5), '5. stock bought: said the week paid, and how Tax year counts it (fixw35: one sentence)');
  ok(/Other costs \(Expenses\)\s+\$700\.00\s+with rent: this week's share, \$700\.00/.test(t5), '5. rent: 7 of 31 days of $3,100 = $700, "this week\'s share" (' + (t5.match(/Other costs[^\n]*\n?[^\n]*/) || [''])[0] + ')');
  ok(/Rent is this week's share: \$700\.00 of the \$3,100\.00 rent (logged|for the month)/.test(t5), '5. the note says it');
  const rcpt = fs.readFileSync(path.join(ROOT, 'app/receiptread.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'app/books.js'), 'utf8');
  ok(!/'Counts when it sells, through cost of goods sold'/.test(rcpt) && /Money and the weekly summary count it the week you pay/.test(rcpt), '5. Expenses wording matches what Money and Weekly do');

  // ---------- 6. weekly: type hours for pay missing ----------
  // w22 (a04): nobody has worked yet, so no "⚠ pay missing" warning; the note and the hours box stay
  ok(!/⚠ pay missing/.test(t5) && /Pat and Lee( have hourly pay but no clock-ins or shifts this week|: not clocked in yet this week)/.test(t5), '6. no shift worked yet: no warning, the note names them (w22)');
  await page.locator('main .weekhrsbox summary').click();
  await page.locator('main input[aria-label="Hours Pat worked that week"]').fill('20');
  await shot('sales-w10-hours');
  // w31 (a03): one "Save hours" for every box
  await page.locator('main .weekhrsbox button', { hasText: 'Save hours' }).click(); await page.waitForTimeout(800);
  const pu = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].filter(p => p.pid === 'w10a'); });
  const mins = pu.reduce((a, p) => a + (new Date(p.out) - new Date(p.in)) / 60000, 0);
  ok(pu.length >= 2 && mins === 1200 && pu.every(p => p.via === 'added' && /Hours typed on the Weekly summary/.test(p.added.why) && p.in.slice(0, 10) >= '2026-12-20' && p.out < '2026-12-24'), '6. 20 h saved as added clock-ins on the week\'s sales days (w31), marked as typed (' + pu.length + ' punches, ' + mins + ' min)');
  t5 = await txt();
  ok(/Lee(?! and)( has hourly pay but no clock-ins or shifts|: not clocked in yet this week)/.test(t5) && /Labor \(20 h\)\s+\$333\.00/.test(t5), '6. Pat now counts in labor (20 h x $15 + 11%), Lee still missing');
  // w33: the fold now stays open after a Save (the redraw waits for the screen); open it only if it is shut
  if (!(await page.locator('main details.weekhrsbox').evaluate(d => d.open).catch(() => false))) await page.locator('main .weekhrsbox summary').click().catch(() => {});
  await page.locator('main input[aria-label="Hours Lee worked that week"]').fill('90');
  await page.locator('main .weekhrsbox button', { hasText: 'Save hours' }).click(); await page.waitForTimeout(300);
  ok(/Lee: more than \d+ hours in the \d+ days? open so far/.test(await toasts()), '6. more hours than the days so far is turned down');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
