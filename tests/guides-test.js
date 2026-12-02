// Run: node tests/guides-test.js [screenshot folder]. Demo-mode check of the how-to guides: every guide renders for every role, ticking steps shows progress, helpers show on their screens, no page errors.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm'};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport:{width:390, height:900}, deviceScaleFactor:1, serviceWorkers:'block'});
  await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
  const setTier = async t => { await p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t); };
  const ids = await p.evaluate(() => Object.keys(SSApp.guideData.guides));
  for (const tier of ['staff','lead','manager','owner']){
    await setTier(tier);
    for (const id of ids){
      await p.evaluate(id => { location.hash = '#/guide/' + id; }, id); await p.waitForTimeout(60);
      const txt = await p.evaluate(() => document.querySelector('main').innerText);
      if (/not found/i.test(txt) || txt.length < 80) errs.push(tier + ' ' + id + ': empty or not found');
    }
  }
  // customer version
  await setTier('owner');
  await p.evaluate(() => { location.hash = '#/guide/orderin'; }); await p.waitForTimeout(150);
  await p.selectOption('main select', 'customer'); await p.waitForTimeout(100);
  await p.screenshot({path: OUT + '/orderin-customer.png', fullPage:true});
  await setTier('staff');
  await p.evaluate(() => { location.hash = '#/guide/prh'; }); await p.waitForTimeout(150);
  await p.screenshot({path: OUT + '/prh-staff.png', fullPage:true});
  await setTier('owner');
  await p.evaluate(() => { location.hash = '#/guide/s211'; }); await p.waitForTimeout(150);
  await p.screenshot({path: OUT + '/s211-owner.png', fullPage:true});
  await p.evaluate(() => { location.hash = '#/guide/stripe'; }); await p.waitForTimeout(150);
  const ticks = p.locator('main .gtick'); await ticks.nth(0).check(); await ticks.nth(1).check(); await p.waitForTimeout(100);
  const prog = await p.evaluate(() => document.querySelector('main .gprog').innerText); if (!/2 of/.test(prog)) errs.push('progress: ' + prog);
  await p.screenshot({path: OUT + '/stripe-owner.png', fullPage:true});
  await p.evaluate(() => { location.hash = '#/guides'; }); await p.waitForTimeout(150);
  if (!(await p.evaluate(() => document.querySelector('main').innerText)).includes('Pick up where you left off')) errs.push('no pick-up card');
  await p.screenshot({path: OUT + '/list.png', fullPage:true});
  await p.fill('main input[type=search]', 'resale'); await p.waitForTimeout(100);
  const hits = await p.evaluate(() => document.querySelectorAll('main .item').length); if (!hits) errs.push('search resale: no hits');
  await p.evaluate(() => { location.hash = '#/vendorbasics'; }); await p.waitForTimeout(150);
  await p.evaluate(() => document.querySelectorAll('main details').forEach(d => d.open = true));
  await p.screenshot({path: OUT + '/basics.png', fullPage:true});
  // helpers on their screens
  const where = {vendors:'How to open this account', customers:'How ordering a book in works', phone:'Where to find this info', social:'', bizinfo:'Where to find it', taxsum:'QuickBooks', training:'How vendor accounts work'};
  for (const [v, want] of Object.entries(where)){
    await p.evaluate(v => { location.hash = '#/' + v; }, v); await p.waitForTimeout(400);
    if (v === 'phone'){ await p.evaluate(() => { const t = [...document.querySelectorAll('main [role=tab]')].find(x => /Settings/.test(x.textContent)); t && t.click(); }); await p.waitForTimeout(400); }
    const txt = await p.evaluate(() => document.querySelector('main').innerText);
    if (want && !txt.includes(want)) errs.push('#/' + v + ': missing "' + want + '"');
    if (v === 'phone') await p.screenshot({path: OUT + '/phone-settings.png', fullPage:true});
  }
  console.log(ids.length + ' guides x 4 roles checked');
  console.log(errs.length ? errs.join('\n') : 'no errors');
  await b.close();
})();
