// Run: node tests/reinvest-test.js [screenshot folder]
// Reorder and reinvest (#/reinvest):
//   A. the plan without a browser: order of steps (manga 1-2, refills, new volumes that sell, other new volumes, grow),
//      already-ordered and already-listed copies taken off, margin rule (books 50%, games 40%), budget filled top down,
//      the book mix decides ties, new volumes only for series the store carries
//   B. in the demo app: a manager sets a budget, sees refills and new volumes, ticks lines onto the running order list;
//      a shift lead can't open it; no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'reinvest.js'), 'utf8'), ctx);
const X = ctx.window.SSReinvest;
ok(!!(X && X.plan), 'reinvest.js loads without the app (pure part)');
const base = {now:'2026-12-06', margins:{book:0.5, game:0.4},
  refill:[{isbn:'9781974700001', title:'Chainsaw Man, Vol. 1', series:'Chainsaw Man', qty:2, why:'Manga rule: vol 1 at 0 while vol 3 is on the shelf', cost:5.99, list:11.99},
          {isbn:'9781974700002', title:'Spy x Family, Vol. 4', series:'Spy x Family', qty:1, why:'Below keep-in-stock (0 of 1)', cost:5.99, list:11.99},
          {isbn:'9781974700003', title:'Kaguya-sama, Vol. 2', series:'Kaguya-sama', qty:2, why:'Below keep-in-stock (1 of 3)', cost:6.50, list:12.99, core:true}],
  releases:[{isbn:'9781974700100', title:'Chainsaw Man, Vol. 23', series:'Chainsaw Man', pub:'2026-12-20', list:11.99, cost:5.99, have:0},
            {isbn:'9781974700101', title:'Witch Hat Atelier, Vol. 15', series:'Witch Hat Atelier', pub:'2026-11-20', list:13.99, cost:7.50, have:0},
            {isbn:'9781974700102', title:'A Series We Never Carried, Vol. 9', series:'Never Carried', pub:'2026-12-10', list:11.99, cost:5.99, have:0},
            {isbn:'9781974700103', title:'Chainsaw Man, Vol. 22', series:'Chainsaw Man', pub:'2026-11-01', list:11.99, cost:5.99, have:3},
            {isbn:'9780000009999', title:'Dungeon Party Card Game', series:'Dungeon Party', pub:'2026-12-01', list:20, cost:11.5, have:0, cls:'games'},
            {isbn:'9780000009998', title:'Thin Margin Atlas, 2nd ed.', series:'Thin Margin Atlas', pub:'2026-12-01', list:30, cost:18, have:0}],
  carried:[{series:'Chainsaw Man', sold:6}, {series:'Witch Hat Atelier', sold:0}, {series:'Dungeon Party', sold:0}, {series:'Thin Margin Atlas', sold:0}]};
const run = x => X.plan(Object.assign({}, base, x));
let p = run({});
const L = t => p.lines.find(l => l.title === t);
ok(p.lines.map(l => l.step).join(',').startsWith('manga12,refill,refill,newsells,newcarry'), 'steps in order: manga vol 1-2, refills, new volumes in series that sell, then other carried series');
ok(L('Kaguya-sama, Vol. 2').step === 'refill' && p.lines.indexOf(L('Kaguya-sama, Vol. 2')) < p.lines.indexOf(L('Spy x Family, Vol. 4')), 'a Core series refills before a Carry one');
ok(L('Chainsaw Man, Vol. 23').want === 2 && /Comes out 2026-12-20/.test(L('Chainsaw Man, Vol. 23').why), 'a coming volume of a series that sold 6 lately: 2 copies, with the date');
ok(!L('A Series We Never Carried, Vol. 9'), 'new volumes only for series the store carries');
ok(!L('Chainsaw Man, Vol. 22'), 'a new volume already on the shelf is left out');
ok(L('Dungeon Party Card Game').state === 'ok' && Math.round(L('Dungeon Party Card Game').margin * 100) === 43, 'a game at 43% passes the 40% games margin');
ok(L('Thin Margin Atlas, 2nd ed.').state === 'margin' && !L('Thin Margin Atlas, 2nd ed.').inBudget, 'a book at 40% is under the 50% books margin and stays out of the budget');
ok(p.budget === null && p.lines.filter(l => l.state === 'ok').every(l => l.inBudget), 'with no budget, everything that passes is in');
p = run({budget:30});
ok(p.spent <= 30 && L('Chainsaw Man, Vol. 1').inBudget && L('Chainsaw Man, Vol. 1').qty === 2 && L('Kaguya-sama, Vol. 2').inBudget, 'a $30 budget fills top down: manga vol 1 first, then the Core refill');
ok(!L('Witch Hat Atelier, Vol. 15').inBudget && p.left >= 0, 'lines past the budget stay listed but unticked ($' + p.spent + ' planned, $' + p.left + ' left)');
p = run({budget:20});
ok(L('Kaguya-sama, Vol. 2').inBudget && L('Kaguya-sama, Vol. 2').qty === 1 && L('Kaguya-sama, Vol. 2').cut === 1, 'a line that doesn\'t fit whole takes the copies that fit, and says how many more');
p = run({onOrder:l => l.isbn === '9781974700001' ? 2 : 0, queued:l => l.isbn === '9781974700100' ? 1 : 0});
ok(L('Chainsaw Man, Vol. 1').state === 'ordered' && L('Chainsaw Man, Vol. 1').qty === 0, 'already ordered (the order log guard): nothing more to buy');
ok(L('Chainsaw Man, Vol. 23').qty === 1 && L('Chainsaw Man, Vol. 23').queued === 1, 'one already on the running order list: one more');
p = run({releases:[{isbn:'1', title:'Alpha Fiction, Vol. 2', series:'Alpha', pub:'2026-12-01', list:20, cost:9, have:0}, {isbn:'2', title:'Beta Kids, Vol. 2', series:'Beta', pub:'2026-12-01', list:20, cost:9, have:0}],
  carried:[{series:'Alpha'}, {series:'Beta'}], refill:[], mixDir:l => /Kids/.test(l.title) ? 'toward' : 'away'});
ok(p.lines[0].title === 'Beta Kids, Vol. 2', 'within a step, the pick that moves the book mix toward its aim comes first');
p = run({grow:[{series:'Frieren', qty:1, cat:'Manga', why:'What will sell #2'}]});
ok(L('Frieren, Vol. 1').step === 'grow' && L('Frieren, Vol. 1').state === 'find', 'a series to grow into is listed last, asking for its ISBN');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.keep = [{id:'k1', site:S.site, series:'Sample Manga', v1:8, other:2, tier:'Core'}];
    // The sample shelf's manga vol 1 (6 on hand) stands in for the made-up series the sample new volumes belong to.
    (S.inv[S.site] || []).forEach(x => { if (x.isbn === '9780000000200') x.t = 'Sample Manga, Vol. 1'; }); SSApp.save(true); location.hash = '#/reinvest'; });
  await page.waitForTimeout(700);
  const txt = () => page.innerText('main');
  let t = await txt();
  ok(/Reorder and reinvest/.test(t) && /Refill what you carry/.test(t) && /Sample Manga, Vol\. 1/.test(t), 'the owner opens Reorder and reinvest; Sample Manga vol 1 (6 of 8 kept) is a refill');
  ok(/New volumes in other series you carry|New volumes in series that sell/.test(t) && /Sample Manga, Vol\. 2/.test(t) && /Comes out/.test(t), 'a coming volume of a carried series is listed with its date');
  await page.fill('input[aria-label="Money to put back into stock, in dollars"]', '10'); await page.press('input[aria-label="Money to put back into stock, in dollars"]', 'Enter');
  await page.locator('input[aria-label="Money to put back into stock, in dollars"]').dispatchEvent('change'); await page.waitForTimeout(600);
  t = await txt();
  ok(/of \$10\.00 planned/.test(t) && /1 more if the budget allows/.test(t) && /Over the budget/.test(t), 'a $10 budget: 1 of the 2 refill copies fits, the new volume is over the budget');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'reinvest-1-phone.png'), fullPage: true });
  await page.click('button:has-text("Put ticked lines on the running order list")'); await page.waitForTimeout(500);
  const q = await page.evaluate(() => SSListOrder.ui.Q().filter(x => x.src === 'Reinvest').map(x => x.title + ' x' + x.qty));
  ok(q.length >= 1 && /#\/tobuy/.test(await page.evaluate(() => location.hash)), 'ticked lines go on the running order list (' + q.join(', ') + ')');
  await page.evaluate(() => { location.hash = '#/reinvest'; }); await page.waitForTimeout(600);
  ok(/Already on the running order list/.test(await txt()), 'opening it again shows those lines as already on the list (not added twice)');
  await page.evaluate(() => { SSApp.state().tier = 'lead'; SSApp.save(true); location.hash = '#/home'; location.hash = '#/reinvest'; }); await page.waitForTimeout(300);
  ok(!/Refill what you carry/.test(await txt()), 'a shift lead doesn\'t see the reinvest plan');
  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
