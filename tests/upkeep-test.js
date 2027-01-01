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
    if (/Cleaning and upkeep: \d+ thing|Safety checks due tonight/.test(await main())) /* only tonight's safety checks due: they show in the safety box */ ok(label + ': Today\'s checklist says what upkeep is due'); else bad(label + ' no due line on the checklist');
    // ---------- turnover between guests (rental location) ----------
    await setTier('staff'); await go('#/home');
    if (await p.evaluate(() => SSApp.viewOn('turnover'))) bad(label + ' turnover is on for the bookstore'); else ok(label + ': turnover is off for the store');
    await p.evaluate(() => { const s = SSApp.state(); s.site = 'stays'; SSApp.save(true); }); await go('#/home'); await go('#/turnover');
    t = await main();
    if (/Turnover between guests/.test(t) && /Start a turnover/.test(t)) ok(label + ': staff open Turnover on the rental location'); else bad(label + ' no turnover screen');
    await p.fill('input[aria-label="Unit name"]', 'Unit B'); await p.click('main button:has-text("Add")'); await p.waitForTimeout(150);
    await p.click('button:has-text("Unit B")'); await p.waitForTimeout(200);
    t = await main();
    if (/Unit B · turnover/.test(t) && /Why: /.test(t) && /Different people, different feet/.test(t)) ok(label + ': steps show with their why'); else bad(label + ' turnover steps');
    await p.click('input[aria-label^="Done: Open a window"]'); await p.waitForTimeout(150);
    await p.locator('button:has-text("How I do it")').first().click();
    await p.locator('textarea[aria-label^="How you do it: Open a window"]').fill('Bedroom window sticks: lift the latch first.');
    await p.locator('.to-note:not([hidden]) button:has-text("Save")').click(); await p.waitForTimeout(150);
    if (/Bedroom window sticks/.test(await main())) ok(label + ': "How I do it" saves the cleaner\'s own way under the step'); else bad(label + ' note not shown');
    if (label === 'phone'){ await clearToasts(); await p.screenshot({path:OUT + '/turnover-1-steps-phone.png'}); }
    await p.click('button.to-low:has-text("Furniture polish")'); await p.click('button.to-low:has-text("Mop and bucket")');
    await p.fill('textarea[aria-label="Broken or left behind"]', 'Lamp shade bent in the bedroom');
    if (label === 'phone'){ await p.evaluate(() => document.querySelector('.to-finish').scrollIntoView()); await clearToasts(); await p.screenshot({path:OUT + '/turnover-2-low-phone.png'}); }
    await p.click('button:has-text("Finish turnover")'); await p.waitForTimeout(200); await p.click('.to-left button:has-text("Finish anyway")'); await p.waitForTimeout(200); // k08: open steps are asked about first
    const sup = await p.evaluate(() => { const s = SSApp.state(); return s.upkeep.stays.supplies.map(x => x.item + '|' + x.unit + '|' + x.status); });
    if (sup.length === 2 && sup.every(x => /\|Unit B\|asked$/.test(x))) ok(label + ': tapped items go on the supply list for Unit B'); else bad(label + ' supplies ' + sup);
    await setTier('owner'); await go('#/home');
    const needs = await p.evaluate(() => SSAreas.needs.flatMap(f => { try { return f() || []; } catch(e){ return []; } }).map(n => n.t).join(' | '));
    if (/2 supply items asked for/.test(needs) && /Lamp shade bent/.test(needs)) ok(label + ': owner sees supplies and the broken lamp under Things that need you'); else bad(label + ' needs ' + needs);
    await go('#/turnover/supplies'); await p.click('button:has-text("OK all 2")'); await p.waitForTimeout(150);
    await p.click('button:has-text("I bought these")'); await p.waitForTimeout(400);
    const pre = await p.evaluate(() => ({hash:location.hash, note:document.querySelector('form [name=note]').value, cat:document.querySelector('form [name=cat]').value, msg:document.querySelector('main').textContent}));
    if (pre.hash === '#/expenses' && /Turnover supplies: Furniture polish \(Pledge\), Mop and bucket \(Unit B\)/.test(pre.note) && pre.cat === 'Cleaning and janitorial') ok(label + ': Expenses opens filled in (category, items, unit)'); else bad(label + ' prefill ' + JSON.stringify(pre).slice(0, 300));
    if (label === 'phone'){ await clearToasts(); await p.screenshot({path:OUT + '/turnover-3-expense-phone.png'}); }
    await p.fill('form [name=amt]', '31.47'); await p.fill('form [name=payee]', 'Walmart'); await p.click('form.card button[type=submit]:has-text("Add expense")'); await p.waitForTimeout(300);
    const bought = await p.evaluate(() => { const s = SSApp.state(), e = s.exp.find(x => x.supplies); return {e:e && {site:e.site, unit:e.unit, amt:e.amt}, st:s.upkeep.stays.supplies.map(x => x.status + ':' + (x.exp === (e && e.id))) }; });
    if (bought.e && bought.e.site === 'stays' && bought.e.unit === 'Unit B' && bought.st.every(x => x === 'bought:true')) ok(label + ': receipt saved on the rental\'s books with the unit; both items marked bought against it'); else bad(label + ' bought ' + JSON.stringify(bought));
    await go('#/turnover'); await p.evaluate(() => { const d = [...document.querySelectorAll('details')].find(x => /Asked vs bought/.test(x.textContent)); if (d) d.open = true; });
    t = await main();
    if (/Asked vs bought/.test(t) && /on a \$31\.47 receipt from Walmart/.test(t)) ok(label + ': Asked vs bought shows the receipt for each item'); else bad(label + ' history');
    if (label === 'desktop'){ await clearToasts(); await p.screenshot({path:OUT + '/turnover-4-owner-desktop.png', fullPage:true}); }
    const teach = await p.evaluate(() => { const K = SSKnowData; return K.STARTERS.filter(s => s[1] === 'rental' && s[7] && s[7].includes('services')).length; });
    if (teach === 8) ok(label + ': 8 turnover questions in Teach your store for rental locations'); else bad(label + ' teach starters ' + teach);
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log('\n' + errs.length + ' failed'); process.exit(1); }
  console.log('\nAll upkeep checks passed');
})();
