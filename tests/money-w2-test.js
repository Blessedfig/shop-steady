// Run: node tests/money-w2-test.js [screenshot folder]
// Wave 2 (Dec 24 playtest zv263; council r120 item 2), in the demo app on Dec 24:
//   1. Year-end plan with one typed month: no stretching to 12 months, labelled an estimate, and the set-aside is the
//      same number as the Tax year screen
//   2. Bills: "I paid this" shows "Paid <date> $X" on the card, and "Log it as an expense" opens Expenses filled in;
//      once saved, the card says it was logged
//   3. Bills: "+ Any other" asks for a name first and saves nothing until it has one
//   4. Can I pay my bills?: no "type it in above" under the box; each chart bar has its own name
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async hash => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(900); };
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const statFor = label => page.evaluate(l => { const s = [...document.querySelectorAll('main .stat')].find(x => x.querySelector('span') && x.querySelector('span').textContent.startsWith(l)); return s ? s.querySelector('b').textContent : null; }, label);
  const num = s => +String(s || '').replace(/[^\d.-]/g, '');

  // ---------- 1. Year-end plan agrees with Tax year ----------
  await page.evaluate(() => { const S = SSApp.state(); S.booksLocal = S.booksLocal || { years: {}, assets: [], inv: [] };
    S.booksLocal.years[2026] = Object.assign({}, S.booksLocal.years[2026] || {}, { salesTyped: { '2026-12': 14250 } }); SSApp.save(true); });
  await go('#/books');
  const taxYear = await statFor('Set aside for tax');
  await go('#/yearend');
  const yeSet = await statFor('Set aside for tax (estimate)');
  const profitSoFar = await statFor('Profit so far'), profitUsed = await statFor('Profit used');
  let t = await txt();
  ok(taxYear && yeSet && Math.round(num(taxYear)) === num(yeSet), 'Year-end set-aside matches Tax year (' + taxYear + ' / ' + yeSet + ')');
  ok(profitUsed && num(profitUsed) === num(profitSoFar), 'one typed month is not stretched to 12 (' + profitSoFar + ' / ' + profitUsed + ')');
  ok(!/at this pace \$|Profit by Dec 31 at this pace/.test(t) && /An estimate\./.test(t), 'labelled an estimate, no "at this pace" guess in December');
  const jan = (t.match(/pay about (\$[\d,.]+) by Jan 15/) || [])[1];
  ok(!jan || num(jan) <= num(yeSet), 'the Jan 15 payment is no more than the set-aside (' + jan + ')');
  ok(!/No sales yet for/.test(t) || /Type those months there to get your real tax/.test(t), 'missing months, if any, are asked for');
  if (OUT) await page.locator('main .card', { hasText: 'Where you stand' }).first().screenshot({ path: path.join(OUT, 'w2-yearend.png') });

  // ---------- 3. + Any other asks for a name first ----------
  await go('#/bills');
  const count = () => page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].accounts.length);
  const n0 = await count();
  await page.click('main button:has-text("+ Any other")'); await page.waitForTimeout(200);
  ok((await count()) === n0, '+ Any other saves nothing yet');
  ok(await page.locator('main input[name=name]').isVisible(), 'it asks for the name first');
  await page.click('main button:has-text("Add it")'); await page.waitForTimeout(200);
  ok((await count()) === n0, 'no name, no account');
  await page.fill('main input[name=name]', 'Gas and electric'); await page.click('main button:has-text("Add it")'); await page.waitForTimeout(600);
  const made = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].accounts.slice(-1)[0]);
  ok((await count()) === n0 + 1 && made.name === 'Gas and electric', 'with a name it is added under that name');
  ok(!/New account/.test(await txt()), 'no unnamed "New account"');
  await page.evaluate(() => { const a = SSApp.state().cashflow[SSApp.state().site].accounts.slice(-1)[0]; a.kind = 'utility'; SSApp.save(true); });

  // ---------- 2. I paid this leaves a record ----------
  await go('#/bills');
  const card = page.locator('details.billacct', { hasText: 'Gas and electric' });
  if (!(await card.evaluate(d => d.open))) await card.locator('summary').first().click();
  await card.locator('input[aria-label="Amount you paid"]').fill('612.40');
  await card.locator('input[name=exp]').uncheck(); // wave 4: logged at once when ticked; unticked, the card offers it later
  await card.locator('button:has-text("I paid this")').click(); await page.waitForTimeout(600);
  const card2 = page.locator('details.billacct', { hasText: 'Gas and electric' });
  ok(/Paid Dec 24(, 2026)? \$612\.40/.test(await card2.locator('summary').first().innerText()), 'the card shows "Paid Dec 24 $612.40" even when closed');
  ok(await card2.locator('button:has-text("Log it as an expense")').count() === 1, 'it offers Log it as an expense');
  if (OUT) await card2.screenshot({ path: path.join(OUT, 'w2-bill-paid.png') });
  await card2.locator('button:has-text("Log it as an expense")').click(); await page.waitForTimeout(900);
  const form = await page.evaluate(() => { const f = document.querySelector('main form.card'); return f && { amt: f.amt.value, date: f.date.value, payee: f.payee.value, cat: f.cat.value }; });
  ok(/#\/expenses/.test(page.url()) && form && +form.amt === 612.4 && form.date === '2026-12-24' && form.cat === 'Utilities' && /Gas and electric/.test(form.payee), 'Expenses opens filled in (' + JSON.stringify(form) + ')');
  const ex0 = await page.evaluate(() => SSApp.state().exp.length);
  await page.click('main form.card button[type=submit]'); await page.waitForTimeout(700);
  ok((await page.evaluate(() => SSApp.state().exp.length)) === ex0 + 1, 'Add expense saves it');
  await go('#/bills');
  const card3 = page.locator('details.billacct', { hasText: 'Gas and electric' });
  if (!(await card3.evaluate(d => d.open))) await card3.locator('summary').first().click();
  ok(/logged as an expense/.test(await card3.innerText()) && !(await card3.locator('button:has-text("Log it as an expense")').count()), 'the card then says it was logged');
  const sample = page.locator('details.billacct', { hasText: 'Store credit card (sample)' });
  if (await sample.count()) { await sample.locator('summary').first().click(); await sample.locator('input[aria-label="Amount you paid"]').fill('50'); await sample.locator('button:has-text("I paid this")').click(); await page.waitForTimeout(500);
    ok(/not a new expense/.test(await page.locator('details.billacct', { hasText: 'Store credit card (sample)' }).innerText()), 'a card payment is not offered as a new expense'); }

  // ---------- 4. Can I pay my bills? ----------
  await page.evaluate(() => { const S = SSApp.state(); delete S.cashflow[S.site].bank; SSApp.save(true); });
  await go('#/cashflow');
  t = await txt();
  ok(!/Type it in above/.test(t) && /Type the number in this box/.test(t), 'the empty state points at the box, not "above"');
  await page.fill('input[aria-label="Cash in the business bank account today"]', '5000');
  await page.click('main button:has-text("Use this")'); await page.waitForTimeout(600);
  const bars = await page.evaluate(() => [...document.querySelectorAll('svg.cfchart g.cfbar')].map(g => [g.getAttribute('role'), g.getAttribute('aria-label')]));
  ok(bars.length === 13 && bars.every(([r, l]) => r === 'img' && /^Week ending .+: -?\$[\d,.]+ left/.test(l || '')), 'each of the 13 bars has its own name (' + (bars[0] || []).join(' ') + ')');
  const snap = await page.locator('svg.cfchart').first().ariaSnapshot().catch(() => '');
  ok(!/SVGAnimatedString/.test(snap) && /Week ending/.test(snap), 'the screen reader reads the bars by week');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w2-cashflow.png') });

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
