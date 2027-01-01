// Wave 8 (Dec 24, bot reports zv316 bike repair, zv317 fabric shop, zv318 records and vintage, zv321 dog grooming,
// zv322 ice cream; council r125 D + F):
//   1. the Today setup card offers every kind Quick start does, and keeps the typed name and the picked kind when
//      Today redraws
//   2. other kinds don't see book words or icons (Inventory 📚, the SAN, the bookstore example, "Order a book for a
//      customer", "where the book went", "a book fair"); book-only and Wisconsin-only starter rules wait in a closed
//      box; rules already kept stay; rental tools only where the store rents
//   3. "Starter version" is explained; no "an another kind of shop"
//   4. Day's sales: cash and card include tips (said in the labels); cash and card that add up without the tips get a
//      read-back, not a contradicting warning; the total never changes
//   5. the help choice is read under any of a sign-in's keys and saved under all of them
//   6. the header shows only the store's name (fixw22: no "Downtown Stube app" line under it)
// Run: node tests/kinds-w8-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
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
  await page.clock.install({ time: new Date('2026-12-24T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  const kind = k => page.evaluate(k => { SSApp.setSiteType('main', k); SSApp.save(true); }, k);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.siteSetupBanner && SSApp.VIEWS.rules && SSApp.VIEWS.sales && SSApp.VIEWS.facts && SSApp.setHelpLevel && SSApp.VIEWS.start, null, { timeout: 15000 });
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });

  // ---------- 1. Today setup card ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: '' }; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/home');
  const opts = await page.evaluate(() => [...document.querySelectorAll('main .sitesetup .qstype')].map(o => o.dataset.kind));
  const all = await page.evaluate(() => Object.keys(SSApp.D.BUSINESS_TYPES));
  ok(opts.length === all.length && all.every(k => opts.includes(k)) && opts.includes('salon') && opts.includes('autorepair'), '1. the Today card lists every kind Quick start has (' + opts.length + ')');
  await page.fill('main .sitesetup input', 'Happy Paws');
  await page.locator('main .sitesetup .qstype[data-kind=salon]').click();
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(await page.inputValue('main .sitesetup input') === 'Happy Paws' && await page.getAttribute('main .sitesetup .qstype[data-kind=salon]', 'aria-checked') === 'true', '1. a redraw keeps the typed name and the picked kind');
  await page.locator('main .sitesetup .sitesave').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const s = SSApp.setupOf('main'); return s.name === 'Happy Paws' && s.type === 'salon'; }), '1. Save keeps both');

  // ---------- 6. header ----------
  ok(await page.evaluate(() => !document.querySelector('header .brand-app') && document.querySelector('header .brand').textContent === 'Happy Paws'), '6. the header shows only the store name');

  // ---------- 3. grammar and Starter version ----------
  ok(await page.evaluate(() => [SSApp.aKind('retail'), SSApp.aKind('autorepair'), SSApp.aKind('gift')].join('|')) === 'another kind of shop|an auto repair shop|a gift shop', '3. "another kind of shop", "an auto repair shop", "a gift shop"');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.quick = { step: 0 }; SSApp.save(true); });
  await go('#/start');
  ok(/Starter version: checklists and guides made for this kind of business are coming\. Money and tax numbers work the same for every store\./.test(await main()), '3. Quick start says what "Starter version" means');
  await kind('retail');
  await page.evaluate(() => { SSApp.state().setup.main.quick = { step: 4 }; SSApp.save(true); }); await go('#/start');
  let t = await main();
  ok(/filled in for another kind of shop/.test(t) && !/an another/.test(t), '3. done screen: "filled in for another kind of shop"');
  await shot('kinds-w8-start-done');
  await go('#/whatittakes');
  ok(/Starter version: checklists and guides made for that kind of business are coming/.test(await main()), '3. What it takes explains "Starter version" too');

  // ---------- 2. book words for other kinds ----------
  await kind('salon'); await go('#/home');
  const ic = await page.evaluate(() => [SSApp.VIEWS.inventory && SSApp.VIEWS.inventory.ic, SSApp.VIEWS.keepstock && SSApp.VIEWS.keepstock.ic]);
  ok(ic[0] === '📦' && (!ic[1] || ic[1] === '📦'), '2. salon: Inventory shows 📦, not 📚 (' + ic + ')');
  await go('#/facts'); await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  t = await main();
  ok(!/\bSAN\b/.test(t) && !/Independent bookstore/.test(t) && !/Order a book for a customer/.test(t), '2. salon Store facts: no SAN, no bookstore example, no "Order a book for a customer"');
  await go('#/bizinfo'); await page.waitForTimeout(400);
  ok(await page.locator('main input[name=san]').count() === 0, '2. salon Business details: no SAN box');
  await go('#/rules'); t = await main();
  const fitsTxt = await page.evaluate(() => { const b = [...document.querySelectorAll('main .card')].find(x => /Suggested rules/.test(x.textContent)); if (!b) return ''; const c = b.cloneNode(true); c.querySelectorAll('details:not(.rulesugtopic)').forEach(d => d.remove()); return c.textContent; });
  ok(fitsTxt && !/Book club|ISBN|used books|looks read/.test(fitsTxt), '2. salon rules: no book-only rules in the main suggestions');
  ok(/looks used/.test(fitsTxt), '2. the return rule says "looks used" for a salon');
  ok(/Rules written for bookstores \(\d+\)/.test(await page.evaluate(() => document.querySelector('main details.rulesug').textContent)), '2. they wait in a closed box, still one tap away (inside Ideas, fixw38)');
  // outside Wisconsin, the S-211 rule waits in the box too (no state typed keeps Wisconsin's, as the rest of the app)
  await page.evaluate(() => SSApp.facts.set('business.state', 'MN', { site: 'main' })); await go('#/rules');
  ok(!/S-211/.test(await page.evaluate(() => { const b = [...document.querySelectorAll('main .card')].find(x => /Suggested rules/.test(x.textContent)); const c = b.cloneNode(true); c.querySelectorAll('details:not(.rulesugtopic)').forEach(d => d.remove()); return c.textContent; })), '2. a Minnesota store: no S-211 rule in the main suggestions');
  await page.evaluate(() => SSApp.facts.set('business.state', null, { site: 'main' }));
  // a book rule the owner already kept stays, whatever the kind
  await kind('bookstore'); await go('#/rules');
  await page.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Keep rule: Book club/.test(x.getAttribute('aria-label') || '')); b && b.click(); }); await page.waitForTimeout(300);
  await kind('retail'); await go('#/rules'); t = await main();
  ok(/Book club/.test(await page.evaluate(() => [...document.querySelectorAll('main .rulecard')].map(x => x.textContent).join(' '))), '2. a book rule the owner kept stays on the list in a shop');
  await kind('bookstore'); await go('#/bizinfo'); await page.waitForTimeout(400);
  ok(await page.locator('main input[name=san]').count() === 1, '2. a bookstore keeps its SAN box');
  await go('#/facts'); ok(/SAN/.test(await main()), '2. and Store facts still says SAN for a bookstore');
  ok(await page.evaluate(() => SSApp.VIEWS.inventory.ic) === '📚', '2. a bookstore keeps 📚');
  // training and the mileage line
  await kind('pets'); await go('#/training/frontdesk'); t = await main();
  ok(!/where the book went/.test(t), '2. Front desk basics: no "where the book went"');
  // rental tools
  await kind('autorepair');
  ok(await page.evaluate(() => !SSApp.viewOn('units') && !SSApp.viewOn('turnover') && !SSApp.viewOn('stays')), '2. auto repair: no Your units, Turnover or Rental money');
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {}; S.upkeep.main = Object.assign(S.upkeep.main || {}, { units: ['Loaner bay'] }); SSApp.save(true); });
  ok(await page.evaluate(() => SSApp.viewOn('units') && SSApp.viewOn('turnover')), '2. once the store has a unit, they come back');
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep.main.units = []; SSApp.save(true); });
  await kind('services');
  ok(await page.evaluate(() => SSApp.viewOn('units')), '2. "Another kind of service" keeps them (a rental location starts as that)');

  // ---------- 4. Day's sales and tips ----------
  await kind('salon'); await go('#/sales/2026-12-23'); await page.waitForSelector('main input[name=total]');
  t = await main();
  ok(/How it was paid \(tips included\)\s*Cash/.test(t) && /Total, no tips/.test(t), "4. the labels say cash and card include tips, the total does not");
  const day = async (cash, card) => {
    await go('#/sales/2026-12-23'); await page.waitForSelector('main input[name=total]');
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(x => x.remove()));
    await page.fill('main input[name=total]', '480'); await page.fill('main input[name=cash]', cash); await page.fill('main input[name=card]', card); await page.fill('main input[name=tips]', '72');
    await page.locator('main form.card button[type=submit]').first().click(); await page.waitForTimeout(300);
    return { toast: await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' ')), total: await page.evaluate(() => { const S = SSApp.state(); return ((S.daysales || {}).sites || {}); }) };
  };
  let r = await day('170', '310');
  ok(/add up to the total, \$480\.00, so the \$72\.00 in tips is on top/.test(r.toast) && !/Check\?/.test(r.toast), '4. cash + card = total without tips: read back, no warning (' + r.toast.slice(0, 120) + ')');
  ok(await page.evaluate(() => { const S = SSApp.state(); const f = Object.values(S).find(v => v && typeof v === 'object' && v[S.site] && v[S.site].days && v[S.site].days['2026-12-23']); return f ? f[S.site].days['2026-12-23'].total : null; }) === 480, '4. the total stays $480');
  r = await day('170', '382');
  ok(!/Cash and card add up/.test(r.toast), '4. cash + card = total + tips: nothing to say');
  r = await day('100', '100');
  ok(/Cash \+ card is \$\d[\d,.]* (less|more) than total \+ tips\. Check\?/.test(r.toast), '4. neither way adds up: one soft "Check?" line (wave 10)');

  // ---------- 5. help choice under every key ----------
  const hl = await page.evaluate(() => {
    const S = SSApp.state(); S.ramp = S.ramp || {}; S.ramp.modes = {}; localStorage.removeItem('shop-steady-mode');
    const d0 = SSApp.demo, p0 = SSApp.myPay, e0 = SSApp.myEmail;
    SSApp.demo = false; SSApp.myEmail = 'owner@example.com'; SSApp.myPay = null;
    SSApp.setHelpLevel('new'); // chosen before the team link loads: saved under the email key
    const first = Object.keys(S.ramp.modes).length;
    SSApp.myPay = { id: 'x1' }; localStorage.removeItem('shop-steady-mode'); // another device, linked now
    const seen = SSApp.helpLevel();
    SSApp.setHelpLevel('expert'); const keys = Object.keys(S.ramp.modes).length;
    SSApp.myPay = null; const back = SSApp.helpLevel();
    SSApp.demo = d0; SSApp.myPay = p0; SSApp.myEmail = e0;
    return { first, seen, keys, back };
  });
  ok(hl.first === 1 && hl.seen === 'new', '5. a choice saved before the team link is still read after it (' + JSON.stringify(hl) + ')');
  ok(hl.keys === 2 && hl.back === 'expert', '5. a new choice is saved under both keys');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
