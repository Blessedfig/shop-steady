// Run: node tests/upkeep-test.js [screenshot folder]. Demo-mode check of Cleaning and upkeep (upkeep-data.js, upkeep.js):
// the shared data is complete and store-neutral, due dates follow the schedule (busy season, seasons), staff can log
// a task, managers change how often or take one off, every guide opens as a lesson with its steps and sources, the
// sweep and mop lessons show their path diagram, checklist steps link to a guide, and every source is a graded record.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:label === 'phone' ? 2 : 1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const clearToasts = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

    if (label === 'phone'){
      // the data on its own
      const d = await p.evaluate(() => { const U = SSUpkeepData, E = SSEvidence;
        const ids = U.GUIDES.map(g => g.id).concat(U.TASKS.map(t => t.id));
        const badSrc = [...U.GUIDES, ...U.TASKS].flatMap(x => (x.src || []).filter(k => !U.SRC[k]).map(k => x.id + ':' + k));
        const noOfficial = U.GUIDES.filter(g => !g.src.some(k => U.SRC[k][3] === 'official')).map(g => g.id);
        const ungraded = Object.values(U.SRC).filter(s => !E.byUrl[s[2]]).map(s => s[2]);
        const shop = [...U.GUIDES, ...U.TASKS].filter(x => !x.only && /bookstore|manga|shopify|blessed fig|isbn/i.test(JSON.stringify(x))).map(x => x.id);
        const st = (t, last, today, own) => U.status(U.TASKS.find(x => x.id === t), last, today, own).state;
        return {n:U.GUIDES.length, tasks:U.TASKS.length, badSrc, noOfficial, ungraded, shop,
          lessons:U.GUIDES.every(g => SSBasicsData.lessons[g.id] && SSBasicsData.lessons[g.id].ch === 'upkeep'),
          sweepGem:SSBasicsData.lessons.sweep.gem,
          never:st('smoke', null, '2026-12-06'), fresh:st('smoke', '2026-12-01', '2026-12-06'), late:st('smoke', '2026-10-01', '2026-12-06'),
          kidsWinter:st('kidswipe', '2026-12-02', '2026-12-06'), kidsSummer:st('kidswipe', '2026-07-02', '2026-07-06'),
          gutterWinter:st('gutters', null, '2027-01-15'), gutterFall:st('gutters', null, '2026-10-15'), own:st('smoke', '2026-11-20', '2026-12-06', 7),
          backing:U.GUIDES.map(g => E.backing('lesson:' + g.id, {ev:SSBasicsData.lessons[g.id].ev}).level) }; });
      if (d.n >= 12 && d.tasks >= 20) ok('data: ' + d.n + ' guides, ' + d.tasks + ' upkeep tasks'); else bad('data too small: ' + d.n + '/' + d.tasks);
      if (!d.badSrc.length) ok('every source a guide or task names exists'); else bad('missing sources ' + d.badSrc);
      if (!d.noOfficial.length) ok('every guide has at least one official source'); else bad('no official source: ' + d.noOfficial);
      if (!d.ungraded.length) ok('every source is a graded evidence record'); else bad('ungraded: ' + d.ungraded);
      if (!d.shop.length) ok('shared content names no store (books-only items are marked)'); else bad('store words in shared content: ' + d.shop);
      if (d.lessons && /far corner/.test(d.sweepGem)) ok('every guide is a lesson in "Cleaning and upkeep", with its gem'); else bad('guides missing as lessons');
      if (d.never === 'due' && d.fresh === 'ok' && d.late === 'due') ok('due dates: never logged and late are due, just done is not'); else bad('due dates ' + JSON.stringify(d));
      if (d.kidsWinter === 'due' && d.kidsSummer !== 'due') ok('kids\' area: every 3 days Nov-Mar, weekly otherwise'); else bad('busy season ' + d.kidsWinter + ' ' + d.kidsSummer);
      if (d.gutterWinter === 'off' && d.gutterFall === 'new' && d.never === 'due') ok('gutters only in spring and fall; never-logged safety checks are due, other jobs wait to be started'); else bad('season ' + d.gutterWinter + ' ' + d.gutterFall);
      if (d.own === 'due') ok('a store\'s own "how often" wins'); else bad('own every ' + d.own);
      if (!d.backing.some(l => l === 'none' || l === 'weak')) ok('evidence box: every guide shows official guidance'); else bad('weak backing ' + d.backing);
    }

    // staff: the screen, log a task
    await setTier('staff'); await go('#/upkeep');
    let t = await main();
    for (const w of ['Cleaning and upkeep', 'Due now', 'How to clean it', 'Sweep in a pattern', 'The schedule', 'Safety checks']) if (!t.includes(w)) bad(label + ' missing "' + w + '"');
    if (/We don't have this/.test(t)) bad(label + ' staff see manager controls'); else ok(label + ': staff see the screen without manager controls');
    if (label === 'phone'){ await clearToasts(); await p.screenshot({path:OUT + '/upkeep-1-due-phone.png'}); }
    const before = await p.evaluate(() => SSUpkeep.dueList().length);
    await p.click('#up-exits summary'); await p.click('#up-exits button:has-text("Done")'); await p.waitForTimeout(250);
    const logged = await p.evaluate(() => { const s = SSApp.state(); return ((s.upkeep || {})[s.site] || {}).done.exits; });
    const after = await p.evaluate(() => SSUpkeep.dueList().length);
    if (logged && logged.d && after === before - 1) ok(label + ': Done logs who and when, and the task leaves Due now'); else bad(label + ' log ' + JSON.stringify(logged) + ' ' + before + '>' + after);

    // a lesson: steps, diagram, sources
    await go('#/lesson/sweep'); t = await main();
    const pic = await p.evaluate(() => !!document.querySelector('main svg.up-pic[aria-label*="far corner"]'));
    if (/far corner/.test(t) && /2 to 4 feet/.test(t) && pic) ok(label + ': sweep lesson has the steps and the path diagram'); else bad(label + ' sweep lesson ' + pic);
    if (/St\. Olaf|stolaf/.test(t) && /osha\.gov|OSHA/.test(t)) ok(label + ': sources shown'); else bad(label + ' sweep sources');
    if (label === 'phone'){ await p.evaluate(() => document.querySelector('main .up-fig').scrollIntoView({block:'center'})); await clearToasts(); await p.screenshot({path:OUT + '/upkeep-2-sweep-phone.png'}); }
    await go('#/lesson/mop');
    if (await p.evaluate(() => !!document.querySelector('main svg.up-pic[aria-label*="figure-eight"]'))) ok(label + ': mop lesson shows the figure 8 path'); else bad(label + ' mop diagram');
    if (label === 'desktop'){ await p.evaluate(() => document.querySelector('main .up-fig').scrollIntoView({block:'center'})); await clearToasts(); await p.screenshot({path:OUT + '/upkeep-3-mop-desktop.png'}); }
    await go('#/lesson/restroom'); t = await main();
    if (/Never mix bleach/.test(t)) ok(label + ': restroom lesson carries the bleach warning'); else bad(label + ' restroom safety');
    const links = await p.evaluate(() => [SSApp.knowFor('Sweep the floor'), SSApp.knowFor('Check the bathroom'), SSApp.knowFor('Count the drawer')]);
    if (links[0] === '#/lesson/sweep' && links[1] === '#/lesson/restroom' && !links[2]) ok(label + ': checklist steps link to the matching guide'); else bad(label + ' knowFor ' + links);

    // manager: how often, take off, add to checklist
    await setTier('manager'); await go('#/home'); await go('#/upkeep');
    const openTask = id => p.evaluate(id => { const e = document.querySelector('#up-' + id) || document.querySelector('#upn-' + id) || document.querySelector('#ups-' + id); for (let a = e; a; a = a.parentElement) if (a.tagName === 'DETAILS') a.open = true; }, id);
    await openTask('gutters');
    await p.locator('[data-task=gutters][open] button:has-text("We don\'t have this")').first().click(); await p.waitForTimeout(250);
    t = await main();
    const off = await p.evaluate(() => { const s = SSApp.state(); return s.upkeep[s.site].off.gutters; });
    if (off && /Taken off this store's list \(1\)/.test(t)) ok(label + ': manager takes gutters off this store\'s list'); else bad(label + ' off ' + off);
    await openTask('filter');
    await p.locator('[data-task=filter][open] select').first().selectOption('90'); await p.waitForTimeout(200);
    const every = await p.evaluate(() => { const s = SSApp.state(); return s.upkeep[s.site].every.filter; });
    if (every === 90) ok(label + ': manager changes how often'); else bad(label + ' every ' + every);
    const addBtn = p.locator('button:has-text("Sweep the floor")');
    if (await addBtn.count()){ await addBtn.first().click(); await p.waitForTimeout(250);
      if (await p.evaluate(() => SSApp.checklistHas('close', 'Sweep the floor'))) ok(label + ': a guide goes on the closing checklist in one tap'); else bad(label + ' checklist add'); }
    else if (await p.evaluate(() => SSApp.checklistHas('close', 'Sweep the floor'))) ok(label + ': sweep already on the checklist');
    else bad(label + ' no add-to-checklist button');
    if (label === 'desktop'){ await go('#/upkeep'); await clearToasts(); await p.screenshot({path:OUT + '/upkeep-4-manager-desktop.png'}); }
    if (/Learn this/.test(await main())) ok(label + ': Learn this on the screen'); else bad(label + ' no Learn this');

    // the checklist line
    await setTier('staff'); await go('#/checklists');
    if (/Cleaning and upkeep: \d+ thing/.test(await main())) ok(label + ': Today\'s checklist says what upkeep is due'); else bad(label + ' no due line on the checklist');
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log('\n' + errs.length + ' failed'); process.exit(1); }
  console.log('\nAll upkeep checks passed');
})();
