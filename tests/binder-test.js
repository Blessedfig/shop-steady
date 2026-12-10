// Run: node tests/binder-test.js [screenshot folder]
// The paper binder and Keep your hands in (Christian, Dec 10 2026): the binder prints every section from the app's own
// data, never a password, keeps customers and papers to the owner copy, logs the print date, and nags after a month;
// the drills log by hand and feed out-of-date notes back to the binder.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSBinder && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(400); };
  const txt = () => page.locator('main').innerText();
  const shot = n => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });

  // lessons are backed
  const back = await page.evaluate(() => ['paperplan', 'handsin'].map(id => { const l = SSBasicsData.lessons[id], x = SSEvidence.backing('lesson:' + id, {ev:l.ev, ch:l.ch}); return id + ':' + x.level + ':' + x.unchecked.length; }));
  ok(back.every(s => /:0$/.test(s) && !/:none:/.test(s)), 'both lessons backed, every source graded ' + back.join(' '));

  // seed: a login with a "where", one that sneaks a password in, a vendor phone, a customer with spend, safety plan
  await page.evaluate(() => { const A = SSApp, s = A.state(), site = s.site;
    s.handmoney = s.handmoney || {}; const m = s.handmoney[site] = s.handmoney[site] || {};
    m.access = {items:[{id:'a1', kind:'online', name:'Shopify admin', url:'https://admin.shopify.com/', holders:['Owner'], where:'Owner\'s password manager', recovery:'owner@example.com', twofa:'Owner\'s phone'},
      {id:'a2', kind:'online', name:'Wi-Fi', holders:['Owner'], where:'password is Hunter2Rocks9'}], leaving:[], plan:{successor:'Pat Example, 715-555-0100', willAt:'With our lawyer'}};
    const P = A.peopleData(); P.vendors[site][0].phone = '800-555-0199';
    const c = P.customers[site][0]; c.phone = '715-555-0123'; c.orders = [{id:'o1', item:'Black Butler 34', status:'Ordered', at:'2026-12-01'}];
    s.custmem = s.custmem || {}; s.custmem[site] = s.custmem[site] || {}; s.custmem[site].cards = {[c.id]:{spent:420, nOrders:12}};
    s.staysafe = s.staysafe || {}; s.staysafe[site] = s.staysafe[site] || {}; Object.assign(s.staysafe[site].plan = s.staysafe[site].plan || {}, {address:'800 Main St at Elm', policeLine:'715-555-6411'});
    m.binder = {prints:[]}; A.save(); });

  await view('owner', '#/binder'); let t = await txt();
  ok(/Never printed/.test(t) && /Owner copy/.test(t) && /Store copy/.test(t), 'binder screen: never printed, both copies');
  ok(/Fill these in first/.test(t) && /don't say where the password is kept/.test(t), 'lists what is missing (login with no safe "where")');
  await shot('binder-1-make-phone');

  await view('owner', '#/binderprint/owner'); await page.waitForTimeout(800); t = await txt();
  for (const sec of ['If something breaks', 'Who to call', 'Logins and where they live', 'Ringing up and counting', 'Opening and closing', 'Ordering by hand', 'What the app did by itself', 'Emergency plan', 'Business details and papers', 'Top customers', 'If the owner can\'t run the store', 'Paper sales log', 'Paper order log', 'Special-order slips', 'Paper time sheet'])
    ok(t.includes(sec), 'owner copy has ' + sec);
  ok(/Owner's password manager/.test(t) && !/Hunter2Rocks9/.test(t), 'logins say where, never the password (a sneaked-in one is left out)');
  ok(/800-555-0199/.test(t), 'vendor phone printed for ordering by hand');
  ok(/715-555-0123/.test(t) && /Black Butler 34/.test(t), 'top customer with phone and open order');
  ok(/800 Main St at Elm/.test(t) && /715-555-6411/.test(t), 'who to call: 911 address and police line');
  ok(/Pat Example/.test(t), 'succession: who takes over');
  ok(/printed \d{4}-\d\d-\d\d/.test(t) && /OWNER COPY/.test(t), 'printed-on date on the pages, owner copy marked');
  ok(/Sample Books LLC/.test(t), 'business details filled in');
  await shot('binder-2-owner-copy-phone');
  await page.setViewportSize({ width: 900, height: 1100 }); await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: path.join(OUT, 'binder-sample-owner.pdf'), format: 'Letter', printBackground: true, margin: { top: '0.5in', bottom: '0.5in', left: '0.5in', right: '0.5in' } });
  await page.emulateMedia({ media: 'screen' }); await page.setViewportSize({ width: 390, height: 844 });

  await view('manager', '#/binderprint/owner'); t = await txt();
  ok(!/Top customers/.test(t) && !/715-555-0123/.test(t) && !/Business details and papers/.test(t) && !/Pat Example/.test(t), 'a manager gets the store copy: no customers, papers or succession');
  ok(/Logins and where they live/.test(t) && /Emergency plan/.test(t), 'store copy still has logins and the emergency plan');
  await view('staff', '#/binderprint/store'); t = await txt();
  ok(!/Shopify admin/.test(t), 'front desk can\'t open the binder');

  // printing logs the date; a month later it nags
  await view('owner', '#/binderprint/store');
  await page.evaluate(() => { window.print = () => {}; });
  await page.locator('main button', { hasText: 'Print it' }).click(); await page.waitForTimeout(300);
  const lp = await page.evaluate(() => SSBinder.lastPrint());
  ok(lp && lp.copy === 'store', 'print logged with the copy');
  await page.evaluate(() => { const x = SSApp.state().handmoney[SSApp.state().site].binder; x.prints = [{at:'2026-10-01', copy:'owner'}]; SSApp.save(); });
  const needs = await page.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).map(n => n.t).join(' | '));
  ok(/paper binder is \d+ days old/.test(needs), 'a month-old binder shows as a need');
  ok(/Hands-on drill this month/.test(needs), 'no drill in 30 days shows as a need');

  // keep your hands in
  await view('owner', '#/handson'); t = await txt();
  ok(/The honest part/.test(t) && /Where the freed hours go/.test(t) && /This month's drill/.test(t), 'hands-on screen: honest note, freed hours, drill');
  await page.locator('main input[aria-label="Hours a week the app gives back"]').fill('6');
  await page.locator('main input[aria-label="Grow the business, hours a week"]').fill('2');
  t = await txt(); ok(/4 h a week not given a job yet/.test(t), 'unplanned hours shown');
  await page.locator('main button', { hasText: 'Save the plan' }).click();
  const first = await page.evaluate(() => SSBinder.nextDrill().id);
  const card = page.locator('main details.bd-next');
  await card.locator('input').nth(1).fill('PRH phone number changed');
  await card.locator('button', { hasText: 'I did it by hand' }).click(); await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({next:SSBinder.nextDrill().id, freed:SSApp.state().handmoney[SSApp.state().site].binder.freed}));
  ok(after.next !== first, 'the done drill moves off this month (' + first + ' -> ' + after.next + ')');
  ok(after.freed.hours === 6 && after.freed.split.grow === 2, 'freed-hours plan saved');
  await shot('binder-3-handson-phone');
  await view('owner', '#/binder'); t = await txt();
  ok(/PRH phone number changed/.test(t), 'out-of-date note from the drill shows on the binder');
  await shot('binder-4-stale-phone');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
