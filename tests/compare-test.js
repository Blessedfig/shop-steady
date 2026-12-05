// Run: node tests/compare-test.js [screenshot folder]
// How you compare (owner only): demo sample numbers, benchmarks with source + match, gaps, income rank,
// what's real table, typed rental + own benchmark, owner-only gate, New vs Expert, Learn this, "?" line.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(400); };
    const txt = () => page.locator('main').innerText();
    await view('manager', '#/compare'); let t = await txt();
    ok(/owner/i.test(t) && !/Where you stand/.test(t), tag + ': manager is turned away');
    await view('owner', '#/money'); t = await txt(); ok(/How you compare/.test(t), tag + ': tile in Money');
    await page.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('new'));
    await view('owner', '#/compare'); await page.waitForSelector('.cmphead'); t = await txt();
    ok(/Sample numbers/.test(t), tag + ': demo says sample');
    ok(/Where you stand/.test(t) && /Biggest gap/.test(t), tag + ': headline with biggest gap');
    ok(/46\.6%/.test(t) && /Close match/.test(t) && /ABACUS-18/.test(t), tag + ': ABA margin with match + source');
    ok(/Behind/.test(t) && /One thing to try/.test(t), tag + ': gap words + one thing to try');
    ok(/percentile/.test(t) && /Langlade County/.test(t) && /Wisconsin/.test(t), tag + ': income rank vs US/WI/county');
    ok(/What's real/.test(t) && /Sample/.test(t), tag + ': what\'s real table');
    ok(/Only you see this/.test(t), tag + ': private note');
    ok(await page.locator('.lt-mini, .lt-full, [class*="lt-"]').count() > 0 || /Learn this/.test(t), tag + ': Learn this strip');
    const why = await page.evaluate(() => !!(window.SSWhyData || {}).SCREENS ? !!SSWhyData.SCREENS.compare : true);
    ok(why, tag + ': why line');
    await page.screenshot({ path: path.join(OUT, 'compare-1-' + tag + '.png'), fullPage: false });
    await page.screenshot({ path: path.join(OUT, 'compare-2-full-' + tag + '.png'), fullPage: true });
    // percentile math
    const p = await page.evaluate(() => [SSApp.compare.percentile(49448), SSApp.compare.percentile(50000), SSApp.compare.percentile(83592), SSApp.compare.percentile(1e7)]);
    ok(p[0] === 30 && p[1] === 30 && p[2] === 50 && p[3] === 99, tag + ': percentile ' + p.join(','));
    // typed rental + own benchmark
    await page.evaluate(() => { const c = SSApp.state().compare[SSApp.state().site]; c.rental = {payout:1319.89, nights:12, open:30, costs:300}; c.own = [{id:'x', metric:'turns', v:3.2, label:'ABACUS test stores', src:'my report'}]; SSApp.save(true); SSApp.route(); });
    await page.waitForTimeout(500); t = await txt();
    ok(/Rental occupancy/.test(t) && /40%/.test(t) && /\$109\.99/.test(t), tag + ': rental occupancy 40% and $109.99 a night');
    ok(/Added by you/.test(t) && /ABACUS test stores/.test(t), tag + ': own benchmark shows first');
    ok(/Shawano/.test(t), tag + ': nearest rental market');
    // expert mode folds cards
    await page.evaluate(() => { SSApp.setHelpLevel('expert'); SSApp.route(); }); await page.waitForTimeout(400);
    const open = await page.locator('details.cmpcard[open]').count(); ok(open === 0, tag + ': Expert folds the cards');
    ok(!errs.length, tag + ': no errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
