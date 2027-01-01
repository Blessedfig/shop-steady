// Run: node tests/govpath-test.js [screenshot folder]. Demo-mode check of "Start or register a business" (govpath.js):
// the business-type picker and questions add and remove the right steps (bookstore, café, cleaning, used cars, rentals),
// Business details fill the copy panel (EIN masked), Done moves the progress, renewal dates list, the "By government"
// view groups federal/state/county/city, Antigo shows its local offices, and staff can't open it.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm'};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async h => { await p.evaluate(h => { if (location.hash === h) SSApp.route(); else location.hash = h; }, h); await p.waitForTimeout(350); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const ans = async (o) => { await p.evaluate(o => { const g = SSApp.state().govpath; Object.assign(g.a, o); SSApp.save(true); SSApp.route(); }, o); await p.waitForTimeout(250); };
    const ids = () => p.evaluate(() => [...document.querySelectorAll('details.gp-step')].map(d => d.id.slice(3)));
    const has = (list, want, not) => { const miss = want.filter(x => !list.includes(x)), extra = (not || []).filter(x => list.includes(x)); return miss.length || extra.length ? 'missing ' + miss + ' / unexpected ' + extra : ''; };

    await setTier('staff'); await go('#/govpath');
    if (/What kind of business/.test(await main())) bad(label + ' staff can see the paperwork path'); else ok(label + ': staff are kept out');
    await setTier('owner'); await go('#/govpath');
    let t = await main();
    if (!/Start or register a business/.test(t) || !/What kind of business/.test(t)) bad(label + ' screen did not open');
    // the demo's main store is a bookstore, so that is picked already
    let l = await ids(); let e = has(l, ['zoning','name','ein','permit','s211','annual','salestax'], ['trh','dealer','foodlic','uiacct']);
    if (e) bad(label + ' bookstore: ' + e); else ok(label + ': bookstore path (' + l.length + ' steps)');
    if (label === 'phone') await p.screenshot({path:OUT + '/govpath-1-top-phone.png'});
    // LLC -> form it + BOI "not needed"; hiring -> employer steps
    await ans({entity:'llc', hire:'soon'}); l = await ids();
    e = has(l, ['llc','boi','withhold','uiacct','wcomp','i9']); if (e) bad(label + ' llc+hire: ' + e); else ok(label + ': LLC and hiring steps appear');
    // food
    await ans({food:'packaged'}); l = await ids(); e = has(l, ['snacks'], ['foodlic']); if (e) bad(label + ' packaged snacks: ' + e); else ok(label + ': sealed snacks need no license');
    await ans({food:'made', used:'yes'}); l = await ids(); e = has(l, ['foodlic','foodmgr','secondhand'], ['snacks']); if (e) bad(label + ' coffee + used discs: ' + e); else ok(label + ': coffee adds the food license, used discs the secondhand license');
    // "anything else" toggles: music, home baking, herbal, foraged, firewood, scales, raffles, online
    l = await ids(); e = has(l, ['tmwi','tmus','tradename','proptax','fire'], ['music','homebake','herbal','forage','firewood','scales','raffle','nexus']);
    if (e) bad(label + ' extras off: ' + e); else ok(label + ': trademarks, DBA, property tax and fire steps show; extras stay off');
    for (const x of ['Play music','home-baked','Herbal teas','Foraged','Firewood','by weight','Raffles','Ship orders']) await p.click('button:has-text("' + x + '")').then(() => p.waitForTimeout(150));
    l = await ids(); e = has(l, ['music','homebake','herbal','forage','firewood','scales','raffle','nexus']); if (e) bad(label + ' extras on: ' + e); else ok(label + ': all eight extras add their steps');
    await p.evaluate(() => { const d = document.getElementById('gp-herbal'); d.open = true; }); await p.click('#gp-herbal button:has-text("Walk me through it")'); await p.waitForTimeout(250);
    t = await p.evaluate(() => document.querySelector('#gp-herbal').textContent);
    if (!/not been evaluated by the Food and Drug Administration/.test(t)) bad(label + ' herbal step missing the FDA disclaimer'); else ok(label + ': herbal step teaches the FDA disclaimer');
    if (label === 'desktop') await p.screenshot({path:OUT + '/govpath-4-extras-desktop.png', fullPage:false});
    await ans({music:false, bake:false, herbal:false, forage:false, wood:false, weigh:false, raffle:false, online:false});
    // copy panel from Business details, EIN masked
    await p.evaluate(() => { const d = document.getElementById('gp-permit'); d.open = true; d.scrollIntoView(); }); await p.waitForTimeout(200);
    const panel = await p.evaluate(() => document.querySelector('#gp-permit .card.soft').textContent);
    if (!/Sample Books LLC/.test(panel) || /12-3456789/.test(panel) || !/••-••/.test(panel)) bad(label + ' copy panel wrong: ' + panel.slice(0, 200)); else ok(label + ': copy panel filled from Business details, EIN masked');
    if (label === 'phone') await p.screenshot({path:OUT + '/govpath-2-step-phone.png'});
    // Just the clicks vs Walk me through it
    await p.click('#gp-permit button:has-text("Just the clicks")'); await p.waitForTimeout(250);
    t = await p.evaluate(() => document.querySelector('#gp-permit').textContent);
    if (/Why: One registration/.test(t) || !/Pay \$20/.test(t)) bad(label + ' simple tab did not switch'); else ok(label + ': Just the clicks shows literal steps');
    // done + renewal date
    const before = /(\d+) of (\d+) done/.exec(await main());
    await p.click('#gp-permit button:has-text("✓ Done")'); await p.waitForTimeout(250);
    const after = /(\d+) of (\d+) done/.exec(await main());
    if (!before || !after || +after[1] !== +before[1] + 1) bad(label + ' Done did not count'); else ok(label + ': Done counts (' + after[0] + ')');
    await p.evaluate(() => { const g = SSApp.state().govpath; g.done.permit.exp = SSApp.addDays(SSApp.isoDay(new Date()), 20); SSApp.save(true); SSApp.route(); }); await p.waitForTimeout(250);
    t = await main(); if (!/Renewals and reports[\s\S]*seller/i.test(t) || !/Add them to my calendar/.test(t)) bad(label + ' renewal not listed'); else ok(label + ': renewal listed with calendar file');
    // by government
    await p.click('button:has-text("By government")'); await p.waitForTimeout(250);
    t = await p.evaluate(() => [...document.querySelectorAll('h2.gp-stage')].map(x => x.textContent).join(' | '));
    if (!/Federal/.test(t) || !/State of Wisconsin/.test(t) || !/City or village/.test(t)) bad(label + ' by-government groups: ' + t); else ok(label + ': By government groups ' + t.replace(/ · \d+ of \d+/g, ''));
    if (label === 'desktop') await p.screenshot({path:OUT + '/govpath-3-bygov-desktop.png'});
    await p.click('button:has-text("In order")'); await p.waitForTimeout(200);
    // rentals
    await p.click('.gp-types button:has-text("Short-term rentals")'); await p.waitForTimeout(250);
    l = await ids(); e = has(l, ['trh','clerkstr','roomtax'], ['permit','s211','foodlic']); if (e) bad(label + ' rentals: ' + e); else ok(label + ': rentals get the rooming-house license, clerk notice and room tax');
    await ans({direct:'yes'}); l = await ids(); if (!l.includes('permit')) bad(label + ' direct bookings should add the seller\'s permit'); else ok(label + ': direct bookings add the seller\'s permit');
    t = await p.evaluate(() => document.querySelector('#gp-trh').textContent); if (!/For example: Three apartments/.test(t)) bad(label + ' rooming house example missing');
    // cleaning
    await p.click('.gp-types button:has-text("Home or office cleaning")'); await p.waitForTimeout(250);
    l = await ids(); e = has(l, ['cleantax'], ['permit','s211','signpermit']); if (e) bad(label + ' cleaning: ' + e); else ok(label + ': house cleaning needs no seller\'s permit');
    await ans({carpets:'yes'}); l = await ids(); if (!l.includes('permit')) bad(label + ' carpet cleaning should add the permit'); else ok(label + ': carpet cleaning adds the permit');
    // cars
    await p.click('.gp-types button:has-text("Used-car lot")'); await p.waitForTimeout(250);
    l = await ids(); e = has(l, ['dealer','buyersguide','permit','s211','zoning']); if (e) bad(label + ' cars: ' + e); else ok(label + ': used-car lot gets the dealer license and Buyer\'s Guide');
    // Antigo local offices (city from store facts or details)
    await p.evaluate(async () => { if (SSApp.facts && SSApp.facts.ready && SSApp.facts.ready()) { await SSApp.facts.set('business.city', 'Antigo'); await SSApp.facts.set('business.state', 'WI'); } }); await go('#/home'); await go('#/govpath');
    t = await main();
    if (await p.evaluate(() => !!(SSApp.facts && SSApp.facts.ready && SSApp.facts.ready()))){ if (!/Your local offices[\s\S]*700 Edison/.test(t)) bad(label + ' Antigo offices missing'); else ok(label + ': Antigo local offices show'); }
    // expert mode: steps closed (except one opened by hand earlier), "Explain this" folded
    await p.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); }); await go('#/home'); await go('#/govpath');
    if (await p.evaluate(() => !!(SSApp.helpLevel && SSApp.helpLevel() === 'expert'))){
      const open = await p.evaluate(() => [...document.querySelectorAll('details.gp-step[open]')].filter(d => d.id !== 'gp-permit').length);
      const ex = await p.evaluate(() => document.querySelectorAll('details.gp-step summary.small').length);
      if (open || !ex) bad(label + ' expert mode: open ' + open + ', explain folds ' + ex); else ok(label + ': Expert mode folds the explanations');
      await p.evaluate(() => SSApp.setHelpLevel('new'));
    }
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log('\n' + errs.length + ' problem(s)'); process.exit(1); }
  console.log('\nAll good');
})();
