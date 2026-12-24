// Run: node tests/bizplan-test.js [screenshot folder]
// Business plan (#/bizplan, #/bizplanprint) and Your building (#/building):
//   A. without a browser: the 3-year projection (cost of goods keeps its share, running costs rise, coverage with the new
//      loan), the first year by month shaped like last year, a revenue share's months and yearly rate, what selling a share
//      costs, the building reserve (due dates, now/soon/later, monthly set-aside), and which answers each reader needs
//   B. in the demo app: the owner picks a reader and sees what they look for, the gray lines come from the books and the
//      building, an answer typed here shows on Get loan-ready (one home), the projection and deal cards work, the print
//      version has every section and says "to follow" for blanks, Your building dates the roof and works out the
//      set-aside, own/rent saves to store facts; a manager can't open either; nothing is synced; no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'bizplan-data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'bizplan.js'), 'utf8'), ctx);
const X = ctx.window.SSBizPlan, D = ctx.window.SSBizPlanData;
const near = (a, b, t) => Math.abs(a - b) <= (t || 0.5);
ok(!!(X && X.project && X.reserve && D && D.sections), 'bizplan.js loads without the app (pure part)');

// projection: $160,000 sales, $84,000 cost of goods (52.5%), $38,000 profit -> $38,000 running costs
const base = { sales: 160000, cogs: 84000, profit: 38000, interest: 1600, dep: 2400, debtYear: 9000 };
let p = X.project(base, { g: [10, 0, 0], infl: 0, loanYear: 6000 });
ok(near(p[0].sales, 176000) && near(p[0].cogs, 92400) && near(p[0].profit, 45600), 'year 1 at +10%: sales $176,000, cost of goods keeps 52.5%, profit $45,600');
ok(near(p[0].dscr, (45600 + 4000) / 15000, 0.001) && p[2].sales === p[0].sales, 'coverage counts the new loan; flat years stay flat');
p = X.project(base, { g: [0, 0, 0], infl: 3, extra: [0, 5000, 0] });
ok(near(p[0].opex, 38000 * 1.03) && near(p[1].opex, 38000 * 1.03 * 1.03 + 5000) && p[1].profit < p[0].profit, 'running costs rise 3% a year and new costs land in their year');
ok(X.project(base, { g: [0, 0, 0] })[0].dscr !== null && X.project(Object.assign({}, base, { debtYear: 0 }), {})[0].dscr === null, 'no payments at all: coverage is blank, not infinite');
const months = Array.from({ length: 12 }, (_, i) => ({ sales: i === 11 ? 30000 : 10000 }));
const bm = X.byMonth(140000, months);
ok(near(bm[11], 30000) && near(bm[0], 10000) && near(bm.reduce((a, x) => a + x, 0), 140000, 1), 'year 1 by month follows last year\'s shape (a big December stays big)');
ok(X.byMonth(12000, [{ sales: 5 }]).every(x => x === 1000), 'no full year in the books: equal months');
const rs = X.revShare(25000, 1.5, 5, 10000, 0);
ok(rs.months === 75 && near(rs.first, 500) && rs.apr > 12 && rs.apr < 18, 'revenue share: $25,000 repaid 1.5x at 5% of $10,000 a month takes 75 months, about ' + Math.round(rs.apr) + '% a year');
ok(X.revShare(25000, 1.5, 5, 10000, 20).months < 75, 'growing sales repay a revenue share sooner');
ok(X.revShare(25000, 3, 1, 1000, 0).months === null, 'too slow to repay in 15 years says so (no made-up date)');
ok(near(X.irr(1000, Array(12).fill(1000 / 12)), 0, 0.01) && near(X.irr(10000, Array(12).fill(10000 * 1.12 / 12)), 22.9, 1), 'yearly rate: no interest is 0%; a 12% flat fee over a year is about 23% a year');
ok(X.equityCost(20, 40000, 5, 0) === 40000 && X.equityCost(20, -5000, 3, 0) === 0, 'a 20% share of $40,000 profit costs $40,000 over 5 years; a loss costs nothing');
{ const ex = X.withHire([0, 1000, 0], 18000, 2); ok(ex[0] === 0 && ex[1] === 19000 && ex[2] === 18000, 'a hire from year 2 lands in years 2 and 3 on top of other new costs');
  const withH = X.project(base, { g: [0, 0, 0], extra: X.withHire([0, 0, 0], 18000, 1), loanYear: 6000 }), noH = X.project(base, { g: [0, 0, 0], loanYear: 6000 });
  ok(withH[0].dscr < noH[0].dscr - 1, 'an $18,000 hire cuts coverage hard (' + noH[0].dscr.toFixed(2) + ' -> ' + withH[0].dscr.toFixed(2) + ')');
  ok(near(X.hireSales(18000, 0.55), 2727.27, 0.01), 'an $18,000 hire at a 55% margin needs about $2,727 a month more in sales'); }
const sys = D.systems, R = X.reserve([{ id: 'roof', done: 2010, cost: 24000 }, { id: 'water', done: 2024, cost: 1800 }, { id: 'heat', done: 1990, cost: 15000, cond: 'poor' }], sys, 2026);
const roof = R.list.find(x => x.id === 'roof'), wh = R.list.find(x => x.id === 'water'), heat = R.list.find(x => x.id === 'heat');
ok(roof.due === 2035 && roof.status === 'later' && near(roof.monthly, 24000 / 9 / 12, 0.01), 'roof done 2010 (20-30 years): due about 2035, $222 a month set aside');
ok(heat.status === 'now' && R.list[0].id === 'heat', 'a system in poor condition is due now and listed first');
ok(wh.status === 'later' && R.unknown === R.list.length - 3 && !R.list.some(x => x.id === 'fire' || x.id === 'access'), 'undated systems are "unknown" (not guessed); yearly inspections and the access list aren\'t in the reserve');
ok(near(R.monthly, R.list.reduce((a, x) => a + (x.monthly || 0), 0), 0.01), 'the monthly set-aside adds up every dated system with a cost');
{ const P = X.reserve([{ id: 'roof', cost: 8400, cond: 'poor' }], sys, 2026), r = P.list.find(x => x.id === 'roof');
  ok(r.status === 'now' && near(r.monthly, 700, 0.01) && P.list[0].id === 'roof', 'round 54: a roof marked Poor with a quote and no year is due now ($700 a month over the year)'); }
const getAll = () => 'x', getNone = () => '';
ok(X.needed('lender', D.sections, getAll).missing.length === 0 && X.needed('lender', D.sections, getNone).total > 8, 'every lender answer counts toward ready');
ok(X.needed('investor', D.sections, getNone).missing.some(o => o.x.id === 'deal') && !X.needed('lender', D.sections, getNone).missing.some(o => o.x.id === 'deal'), 'the investor deal is needed for investors only');
const lrIds = D.sections.flatMap(s => s.fields).filter(f => f.lr).map(f => f.lr).sort().join(',');
ok(lrIds === 'ask,biz,customers,market,marketing,ops,risks,team,use', 'all nine of Get loan-ready\'s short-plan answers share their homes with the plan');
ok(Object.values(D.src).every(s => s.length === 5 && /^https:\/\//.test(s[2])), 'every source has its fields and a link');
ok(D.sections.every(s => s.what && s.why && s.look && s.look.lender && s.look.investor), 'every section says what goes in it, why, and what each reader looks for');
ok(!/Blessed|Antigo|Fig Tree/.test(fs.readFileSync(path.join(ROOT, 'app', 'bizplan-data.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'app', 'bizplan.js'), 'utf8')), 'no real owner\'s names in the code');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSBizPlan && window.SSBizPlanData && SSApp.capital && SSApp.books, null, { timeout: 15000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('new');
    (S.loanready = {})[S.site] = { over: { sales: 160000, cogs: 84000, profit: 38000, interest: 1600, dep: 2400 }, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true, rate: true, years: true, purpose: true } };
    SSApp.save(true); location.hash = '#/bizplan'; });
  await page.waitForSelector('text=Who is it for?', { timeout: 10000 });
  const txt = () => page.innerText('main');
  const openAll = () => page.evaluate(() => document.querySelectorAll('#bp-sections details.bp-sec').forEach(d => { d.open = true; }));
  await openAll();
  let t = await txt();
  ok(/Master copy/.test(t) && /What they look for/.test(t) && /Do this next/.test(t) && /Write your plan, step by step/.test(t), 'the owner sees the reader pick, what they look for, what to do next and the tutorial');
  ok(/Sales \$160,000, gross margin 47\.5%/.test(t), 'the summary\'s gray line comes from the store\'s numbers');
  await page.locator('button[role=radio]', { hasText: 'A loan' }).click(); await page.waitForTimeout(200); await openAll(); t = await txt();
  ok(/1\.25/.test(t) && /Asking \$25,000/.test(t) && /\$522 a month/.test(t), 'picking a loan shows the coverage lenders want and the loan from Get loan-ready');
  await page.locator('button[role=radio]', { hasText: 'An investor' }).click(); await page.waitForTimeout(200); t = await txt();
  ok(/Honest fit/.test(t) && /ten times/.test(t), 'picking an investor shows the honest fit note');
  await page.locator('#bp-company').evaluate(d => { d.open = true; });
  const biz = page.locator('#bp-company textarea[aria-label="The business"]');
  await biz.fill('A bookstore downtown since 2020.'); await biz.dispatchEvent('change'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.state().loanready[SSApp.state().site].plan.biz) === 'A bookstore downtown since 2020.', 'an answer typed in the plan lands in Get loan-ready\'s short plan (one home)');
  await page.locator('#bp-funding').evaluate(d => { d.open = true; }); await page.waitForTimeout(200); t = await txt();
  ok(/Price the deal/.test(t) && /about \$667 a month/.test(t) && /months/.test(t) && /in interest over 5 years/.test(t), 'the deal card prices a revenue share next to the loan');
  await page.locator('#bp-funding select[aria-label="Kind of deal"]').selectOption('equity'); await page.waitForTimeout(200);
  ok(/20% share costs about/.test(await txt()), 'switching to a share of the business prices it from profit');
  await page.locator('#bp-financials').evaluate(d => { d.open = true; }); await page.waitForTimeout(200); t = await txt();
  ok(/Your projection/.test(t) && /Year 3/.test(t) && /Coverage/.test(t) && /Coverage stays at 1\.25|Coverage under 1\.25/.test(t), 'the projection shows three years and checks coverage');
  const y1 = await page.evaluate(() => document.querySelector('.bp-ptable tbody tr td:nth-child(3)').textContent);
  await page.locator('input[aria-label="Sales growth, year 1"]').fill('20'); await page.waitForTimeout(200);
  const y1b = await page.evaluate(() => document.querySelector('.bp-ptable tbody tr td:nth-child(3)').textContent);
  ok(y1 === '$168,000' && y1b === '$192,000', 'the growth slider moves year 1 sales (' + y1 + ' -> ' + y1b + ')');
  ok(/needs a clear reason/.test(await txt()), 'big growth asks for a reason');
  await page.locator('input[aria-label="A hire: yearly cost with taxes"]').fill('18000'); await page.locator('input[aria-label="A hire: yearly cost with taxes"]').dispatchEvent('change'); await page.waitForTimeout(200);
  t = await txt(); ok(/Coverage without the hire/.test(t) && /pays for itself once sales run about \$3,158 a month/.test(t), 'a planned hire shows coverage with and without it, and the sales that pay for it');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'bizplan-phone.png'), fullPage: true });

  // Your building
  await page.evaluate(() => { location.hash = '#/building'; }); await page.waitForSelector('text=The big systems', { timeout: 8000 });
  await page.locator('select[aria-label="Own or rent"]').selectOption('own'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.facts.get('building.ownership')) === 'own', 'own or rent saves to store facts');
  const yr = new Date().getFullYear();
  await page.locator('input[aria-label="Roof covering: year last done"]').fill(String(yr - 22)); await page.locator('input[aria-label="Roof covering: year last done"]').dispatchEvent('change'); await page.waitForTimeout(200);
  await page.locator('input[aria-label="Roof covering: cost to replace"]').fill('24000'); await page.locator('input[aria-label="Roof covering: cost to replace"]').dispatchEvent('change'); await page.waitForTimeout(200);
  t = await txt();
  ok(/Coming due/.test(t) && /Roof covering: about/.test(t) && /\$3,000 a month|\$2,000 a month|set aside \$/.test(t), 'a roof done 22 years ago comes due soon with a monthly set-aside');
  ok(/costs about \$[\d,]+ a month/.test(t), 'the building\'s monthly cost line includes the set-aside');
  // Round 55 (Dec 23): other repairs join Coming due and the set-aside; no cost = get a quote; safety = fix now; Done leaves the list.
  await page.getByRole('button', { name: '+ Add a repair' }).click(); await page.waitForTimeout(200);
  const rWhat = page.locator('input[aria-label="Repair: what needs fixing"]').last();
  await rWhat.fill('Back door lock'); await rWhat.dispatchEvent('change'); await page.waitForTimeout(250);
  t = await txt(); ok(/Back door lock: due now; no cost yet: get a quote/.test(t) && /1 repair has no cost yet/.test(t), 'a repair with no cost is due now and flagged "get a quote", not $0');
  await page.locator('.bd-repair').last().getByRole('checkbox').check(); await page.waitForTimeout(250);
  ok(/Back door lock: fix now: a safety or security problem shouldn't wait for savings/.test(await txt()), 'a safety repair says fix now');
  await page.getByRole('button', { name: '+ Add a repair' }).click(); await page.waitForTimeout(200);
  const w2 = page.locator('input[aria-label="Repair: what needs fixing"]').last(); await w2.fill('Storefront window'); await w2.dispatchEvent('change'); await page.waitForTimeout(200);
  const y2 = page.locator('input[aria-label="Repair: year needed"]').last(); await y2.fill(String(yr + 2)); await y2.dispatchEvent('change'); await page.waitForTimeout(200);
  const c2 = page.locator('input[aria-label="Repair: cost"]').last(); await c2.fill('1800'); await c2.dispatchEvent('change'); await page.waitForTimeout(250);
  t = await txt(); ok(/Storefront window: about \d+ \(2 years left\); set aside \$75 a month/.test(t), 'a repair two years out spreads its cost: $1,800 over 2 years is $75 a month');
  if (OUT) { await page.locator('.bd-due').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'building-repairs.png') }); }
  await page.locator('.bd-repair').first().getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(250);
  t = await txt(); ok(!/Back door lock: fix now/.test(t) && /Done: Back door lock/.test(t), 'Done takes a repair off Coming due and lists it as done');
  await page.locator('#bd-lender summary').click(); await page.waitForTimeout(100); t = await txt();
  ok(/Environmental review/.test(t) && /51%/.test(t) && /An investor will ask/.test(t), 'what a lender and an investor ask about the building');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'building-phone.png'), fullPage: true });
  await page.evaluate(() => { location.hash = '#/bizplan'; }); await page.waitForSelector('text=Who is it for?');
  await openAll(); await page.waitForTimeout(100);
  ok(/You own the building/.test(await txt()) && /Coming due: [^.]*roof covering/.test(await txt()), 'the plan\'s building section fills from Your building');

  // print
  await page.evaluate(() => { location.hash = '#/bizplanprint'; }); await page.waitForSelector('text=Contents', { timeout: 8000 }); t = await txt();
  ok(/Executive summary/.test(t) && /Financials and projections/.test(t) && /Attached papers/.test(t) && /To follow/.test(t) && /A bookstore downtown since 2020/.test(t), 'the print version has every section, the answers, and "to follow" for blanks');
  ok(/not an offer to sell securities/.test(t), 'the investor version carries the securities line');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'bizplan-print-phone.png'), fullPage: true });
  // Round 54 (Dec 20): owners lost these on a new device; they follow the owner's login now, owner only (never managers or staff).
  const syncAll = fs.readFileSync(path.join(ROOT, 'app', 'sync.js'), 'utf8'), own = syncAll.match(/const OWNER_ONLY = \[[^\]]*\]/)[0], priv = syncAll.match(/const PRIVATE = \[[^\]]*\]/)[0];
  ok(/'bizplan'/.test(own) && /'bizplan'/.test(priv) && /'building'/.test(own) && /'building'/.test(priv), 'the plan and the building: owner-only synced areas (private and owner only)');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); location.hash = '#/home'; location.hash = '#/bizplan'; }); await page.waitForTimeout(500);
  ok(!/Who is it for\?/.test(await txt()), 'a manager doesn\'t see the owner\'s plan');
  await page.evaluate(() => { location.hash = '#/building'; }); await page.waitForTimeout(400);
  ok(!/The big systems/.test(await txt()), 'a manager doesn\'t see the building\'s money');
  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
