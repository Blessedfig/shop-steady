// Wave 4 (Dec 24, bot reports zv282 new clerk, zv284 lead closing alone; council r122):
//  15. refund card on Need a decision?: picks stay through a redraw, a short answer line shows by the questions once all
//      four are answered, and the rule doesn't say "Use Need a decision?" there. Ask: "how do I do a return" links
//      Guide me first and the rule second; no "..".
//  16. closing lead jobs: "All N lead jobs marked ✓. N closing steps left" until the list is done, rows keep their place,
//      yearly / book-a-pro jobs stay off the closing list unless due tonight, each button names its job.
//  21. cash drawer: coin boxes say "(how many)" and each row shows "= $x.xx"; Clock out's "Count out now" opens the
//      count-out and, once saved, a big "Clock out now" clocks out; "Pass on today's numbers" is explained.
// Run: node tests/counter-w4-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-24T20:40:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillNext && window.SSUpkeep && window.SSPosGuide && SSApp.askLocal, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();
  const sessions = () => page.evaluate(() => { const S = SSApp.state(); return ((S.till.sites || {})[S.site] || {}).sessions || []; });
  const myPunch = () => page.evaluate(() => { const S = SSApp.state(), me = SSShifts.meName(); return (S.shifts.punches[S.site] || []).find(p => !p.out && p.who === me) || null; });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'lead'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.shifts.lists[S.site] = { open: ['Clock in', 'Count the drawer in'], close: ['Count the drawer out', 'Lights off, doors locked', 'Clock out'] }; S.shifts.checks = {};
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).map(p => Object.assign(p, { out: p.out || p.in }));
    S.till = S.till || {}; S.till.trained = {}; S.till.trained[SSApp.me()] = { at: new Date().toISOString() }; S.till.trained[SSShifts.meName()] = { at: new Date().toISOString() };
    ((S.till.sites || {})[S.site] || {}).sessions = []; SSApp.save(true); });

  // ---------- 15. Ask: how do I do a return ----------
  await go('#/ask');
  await page.fill('main textarea', 'How do I do a return?'); await page.click('main form button[type=submit]'); await page.waitForTimeout(400);
  const bot = page.locator('main .asklist .bot').last();
  const links = await bot.locator('a').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.textContent]));
  ok(links.length === 2 && links[0][0] === '#/posguide/return' && /^#\/away/.test(links[1][0]), 'Guide me first, the rule second: ' + JSON.stringify(links));
  await page.fill('main textarea', 'a customer wants a refund'); await page.click('main form button[type=submit]'); await page.waitForTimeout(400);
  ok(!/[^.]\.\.(?!\.)/.test(await page.locator('main .asklist').innerText()), 'no double period in the answers');
  ok(await page.locator('main .asklist .bot').last().locator('a').getAttribute('href') === '#/away/refund', 'not a "how" question: one link, straight to the refund answer');

  // ---------- 15. the refund card keeps its picks ----------
  await page.locator('main .asklist .bot').last().locator('a').click(); await page.waitForTimeout(600);
  const card = page.locator('main .card.away');
  ok(!/Use Need a decision/.test(await card.innerText()), 'on Need a decision?, the rule does not send you to Need a decision?');
  for (const t of ['Yes', 'Like new or unopened', 'In the last 30 days']) { await card.locator('.seg button', { hasText: t }).first().click(); await page.waitForTimeout(150); }
  ok(await card.locator('.retpin').isHidden(), 'no answer line before all four are answered');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  const picked = await page.evaluate(() => [...document.querySelectorAll('main .card.away .seg button[aria-pressed=true]')].map(x => x.textContent));
  ok(picked.length === 3, 'after a redraw the three picks are still picked: ' + picked.join(' | '));
  await card.locator('.seg button', { hasText: 'Receipt, or I found it under their name' }).click(); await page.waitForTimeout(400);
  const pin = await card.locator('.retpin').innerText().catch(() => '');
  ok(/→ You can do this\. Full refund, the way they paid/.test(pin), 'all four answered: the answer line shows by the questions: ' + pin);
  ok(await page.evaluate(() => document.activeElement && /Receipt/.test(document.activeElement.textContent || '')), 'focus stays on the answer tapped (pass 9: no jump away from the questions)');
  await clearToasts(); await shot('counter-w4-refund');
  await card.locator('.seg button', { hasText: /^Card$/ }).click(); await page.waitForTimeout(150); // w31: Check waits for How did they pay?
  await card.locator('input[type=number]').fill('12'); await card.locator('button:text-is("Check my limit")').click(); await page.waitForTimeout(300);
  ok(/Yes, refund it the way they paid/.test(await card.innerText()), 'Check my limit uses the answers (no "answer the questions first")');

  // ---------- 21. coin boxes, count out from Clock out, Clock out now ----------
  await go('#/home');
  await page.locator('main .myclock button:text-is("Clock in")').click(); await page.waitForTimeout(300);
  ok(!!(await myPunch()), 'clocked in');
  await go('#/till');
  await page.evaluate(() => { const d = document.querySelector('main details.tillinfold'); if (d) d.open = true; }); // fixw35: after 2 PM the count-in waits in a fold
  const lab = await page.locator('main form label:has(input[name="c25"])').innerText();
  ok(/Quarters \(how many\)/.test(lab), 'coin box says "Quarters (how many)"');
  await page.fill('main input[name="c25"]', '8'); await page.waitForTimeout(100);
  ok(/= \$2\.00/.test(await page.locator('main form label:has(input[name="c25"])').innerText()), '8 quarters shows "= $2.00" beside the row');
  await page.fill('main input[name="c25"]', '0');
  await page.fill('main input[name="b20"]', '7'); await page.fill('main input[name="b10"]', '1');
  for (let i = 0; i < 3 && !(await sessions()).length; i++) { await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(300); }
  ok((await sessions()).length === 1, 'counted in');
  await page.clock.fastForward(3000); await go('#/home');
  await page.locator('main .myclock button:text-is("Clock out")').click(); await page.waitForTimeout(300);
  const cn = page.locator('main .drawerask a:text-is("Count out now")');
  ok(await cn.getAttribute('href') === '#/till/out', 'Count out now goes to #/till/out');
  await cn.click(); await page.waitForTimeout(700);
  const top = await page.evaluate(() => { const h2 = [...document.querySelectorAll('main h2')].find(x => x.textContent === 'Count the drawer out'); return h2 ? h2.getBoundingClientRect().top : 9999; });
  ok(top >= -5 && top < 300, 'it jumps to the count-out section (top at ' + Math.round(top) + 'px)');
  const outF = page.locator('main form:has(button:text-is("Finish my drawer"))');
  await page.locator('main input[name="sales"]').fill('0');
  await outF.locator('input[name="b20"]').fill('7'); await outF.locator('input[name="b10"]').fill('1');
  for (let i = 0; i < 4 && !(await sessions()).every(x => x.closeAt); i++) { await outF.locator('button:text-is("Finish my drawer")').click(); await page.waitForTimeout(300); }
  ok((await sessions())[0].closeAt, 'counted out');
  const res = page.locator('main .tillresult');
  ok(await res.locator('button.clockoutnow').count() === 1, 'after the count: a big "Clock out now" button');
  ok(/"Pass on" puts these numbers in the Note for the next shift/.test(await res.innerText()) && /only if a manager told you/i.test(await res.innerText()), '"Pass on today\'s numbers" and "Last week\'s same day" each have one line');
  await clearToasts(); await shot('counter-w4-clockoutnow');
  await page.clock.fastForward(3000); await res.locator('button.clockoutnow').click(); await page.waitForTimeout(400); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(400); } // w28: closing steps not done are asked first
  ok(!(await myPunch()), 'Clock out now clocks out');

  // ---------- 16. closing lead jobs ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.shifts.checks = {};
    S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { extmonth: { d: '2026-11-01', by: 'Sample' }, emlights90: { d: '2025-12-24', by: 'Sample' }, flapper: { d: '2020-01-01', by: 'Sample' }, filter: { d: '2026-10-01', by: 'Sample' }, chemshelf: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: { chemshelf: 30 }, off: {}, left: {} };
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = new Date().toISOString(); }); SSApp.save(true); });
  await go('#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  const box = page.locator('main .up-notyours');
  await box.locator('summary').click(); await page.waitForTimeout(150);
  const names = await box.locator('li b').allInnerTexts(), all = await page.locator('main .up-dueline').innerText();
  ok(!/Yearly extinguisher service|by a pro/.test(all), 'no book-a-pro jobs on the closing list');
  // Dec 27 anchor 11 (a10): a safety check due tonight is in the safety box, once, not in the lead jobs list again
  ok(/Yearly 90-minute emergency light test/.test(await page.locator('main .up-safety').innerText()) && !names.includes('Yearly 90-minute emergency light test'), 'a yearly safety job due tonight shows, once, in the safety box');
  ok(!/Replace the toilet flappers|Show everyone the shutoffs/.test(all), 'yearly jobs late or never logged stay off tonight\'s list');
  const labels = await box.locator('button').evaluateAll(bs => bs.map(x => x.getAttribute('aria-label') || ''));
  ok(labels.length && labels.every(l => /^(Done|Leave for the owner|How to do it): \S/.test(l)), 'each button names its job');
  const first = names[0];
  await box.locator('li').first().locator('button:text-is("Done")').click(); await page.waitForTimeout(200);
  ok((await box.locator('li b').allInnerTexts())[0] === first, 'a row marked Done stays where it was');
  for (let i = 0; i < 20; i++) { const bt = box.locator('button:text-is("Leave for the owner")').first(); if (!await bt.count()) break; await bt.click(); await page.waitForTimeout(80); }
  let sm = await box.locator('summary').innerText();
  ok(/^All \d+ lead jobs marked: 1 done ✓, \d+ left for the owner ↷\. 3 closing steps left\.$/.test(sm), 'closing steps still open: ' + sm);
  await go('#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  ok((await page.locator('main .up-notyours li b').allInnerTexts())[0] === first, 'after a redraw the order holds');
  await page.locator('main .cl-steps .checkrow', { hasText: 'Lights off' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(300);
  sm = await page.locator('main .up-notyours summary').innerText();
  ok(/^All \d+ lead jobs marked: 1 done ✓, \d+ left for the owner ↷\. 2 closing steps left\.$/.test(sm), 'a tick updates the count: ' + sm);
  await page.evaluate(() => { const S = SSApp.state(), k = S.site + ':' + SSApp.isoDay(new Date()); S.shifts.checks[k] = { close0: { by: 'x', at: new Date().toISOString() }, close1: { by: 'x', at: new Date().toISOString() }, close2: { by: 'x', at: new Date().toISOString() } }; SSApp.save(true); });
  await go('#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  sm = await page.locator('main .up-notyours summary').innerText();
  ok(/^All \d+ marked: 1 done ✓, \d+ left for the owner ↷\. Nothing more before you leave\.$/.test(sm), 'whole list done: ' + sm);

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'counter-w4: all passed'); process.exit(fails ? 1 : 0); }
