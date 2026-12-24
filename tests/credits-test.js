// Run: node tests/credits-test.js [screenshot folder]
// Credits screen: generated data loads, totals + months + areas + guidance show, nothing private, why line, site block.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  // the site block was written by the script, not by hand
  const site = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const blk = site.slice(site.indexOf('<!-- credits:start'), site.indexOf('<!-- credits:end'));
  ok(/prompts he wrote/.test(blk) && /decisions he made/.test(blk), 'site: credits block filled by the script');
  ok(!/\$\d/.test(blk), 'site: no money figures');
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(400); };
    const txt = () => page.locator('main').textContent(); // "How it was built" is a closed <details>
    await view('owner', '#/settings'); let t = await txt(); ok(!/Credits/.test(t), tag + ': Credits pulled from Settings (Dec 6)');
    // Still there for an owner who switches it on under Modules.
    await page.evaluate(() => { const S = window.SSApp.state(); S.mods = S.mods || {}; S.mods[S.site] = Object.assign({}, S.mods[S.site], {credits:{on:true, tiers:['staff','lead','manager','owner']}}); window.SSApp.save(true); });
    await view('owner', '#/credits'); t = await txt();
    const T = await page.evaluate(() => SSCreditsData.totals);
    ok(T.prompts > 0 && T.decisions > 0, tag + ': data loaded (' + T.prompts + ' prompts, ' + T.decisions + ' decisions)');
    ok(t.includes(T.prompts.toLocaleString()) && /prompts he wrote/.test(t) && /decisions he made/.test(t), tag + ': totals shown');
    ok(/By month/.test(t) && /By area/.test(t) && /His guidance/.test(t) && /The why rule/.test(t), tag + ': months, areas, guidance');
    ok(/How this is counted/.test(t), tag + ': how it is counted');
    ok(!/\$\d/.test(t), tag + ': no money figures');
    await view('manager', '#/credits'); t = await txt(); ok(/Credits/.test(t) && /prompts he wrote/.test(t), tag + ': managers can open it too');
    const why = await page.evaluate(() => !!SSWhy.screens.credits); ok(why, tag + ': why line');
    await view('owner', '#/credits');
    await page.screenshot({ path: path.join(OUT, 'credits-' + tag + '.png'), fullPage: true });
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
