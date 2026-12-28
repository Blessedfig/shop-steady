// Run: node tests/units-test.js [screenshot folder]. Your units (app/units.js + app/rental-data.js) and the unit-aware
// turnover: the shared data is store-neutral and every source exists and is graded; par follows beds/baths/sleeps; a
// manager brings in unit sheets from a file; the sheet shows basics, things to know, plans, its turnover extras, par and
// the deep-clean schedule; Done today moves a job on; "What the rules ask" shows law / platform / best practice; a door
// code can't be saved on a sheet; the turnover for a unit adds the rule steps (marked law) and its feature's steps and
// supply chips; staff see the sheet without the edit form.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || os.tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const SAMPLE = {units:[
  {name:'Unit A (sample)', status:'live', region:'WI', sleeps:6, bedrooms:2, baths:1, beds:'3 queen, daybed', feat:['kitchen', 'tub', 'sofabed', 'keypad'], checkin:'15:00', checkout:'11:00',
    entry:'Side door, up the stairs', keys:'Codes come from the owner', supplies:'Hall closet, top shelf', quirks:['The bathroom fan switch is outside the door'],
    plans:[{t:'New curtains', st:'doing', when:'January'}, {t:'Repaint the hall', st:'idea'}], rules:['No pets'], links:[{t:'Listing', url:'https://example.com/a'}]},
  {name:'Unit B (sample)', status:'getting', sleeps:2, bedrooms:1, baths:1, beds:'queen', feat:['kitchen', 'snackbar', 'slippers', 'books']}]};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  const file = path.join(os.tmpdir(), 'unit-sheets-sample.json'); fs.writeFileSync(file, JSON.stringify(SAMPLE));
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:label === 'phone' ? 2 : 1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    p.on('dialog', d => d.accept());
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const clearToasts = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

    if (label === 'phone'){
      const d = await p.evaluate(() => { const R = SSRentalData, U = SSUpkeepData, E = SSEvidence, all = Object.assign({}, U.SRC, R.SRC);
        const missing = [...R.RULES, ...R.EXTRA, ...R.DEEP].flatMap(x => (x.src || []).filter(k => !all[k]).map(k => x.id + ':' + k));
        const shop = [...R.RULES, ...R.EXTRA, ...R.DEEP, ...R.FEATURES].filter(x => /bookstore|manga|shopify|blessed fig|antigo|aurora|bento|clermont/i.test(JSON.stringify(x))).map(x => x.id);
        const ungraded = Object.values(R.SRC).filter(s => !E.byUrl[s[2]]).map(s => s[2]);
        const at = R.RULES.filter(r => r.at !== 'owner' && !r.at.startsWith('guide:') && !r.at.startsWith('u_') && ![...U.TURNOVER, ...R.EXTRA].some(s => s.id === r.at)).map(r => r.id);
        const deepAt = R.RULES.filter(r => r.at.startsWith('u_') && !R.DEEP.some(t => t.id === r.at)).map(r => r.id);
        const par = R.par({beds:'2 queen, twin', sleeps:5, baths:2, feat:['kitchen']}), n = item => (par.find(r => r.item === item) || {}).n;
        const plain = R.steps(U.TURNOVER, {}).length, rich = R.steps(U.TURNOVER, {feat:['kitchen', 'snackbar', 'tub']}).length;
        return {missing, shop, ungraded, at, deepAt, queen:n('Queen sheet sets'), twin:n('Twin sheet sets'), towels:n('Bath towels'), hand:n('Hand towels'), prot:n('Mattress protectors (waterproof)'),
          plain, rich, std:U.TURNOVER.length, always:R.EXTRA.filter(x => !x.feat).length, bedList:R.bedList('2 queen, twin; Daybed').join(','),
          secret:R.SECRET.test('Door code is 4417') && !R.SECRET.test('Codes come from the owner'), sick:!!SSBasicsData.lessons.sickclean,
          clean:R.clean({name:'X', status:'weird', feat:['kitchen', 'rocket'], links:[{url:'javascript:alert(1)'}]}) };
      });
      if (!d.missing.length) ok('every source a rule, step or job names exists'); else bad('missing sources ' + d.missing);
      if (!d.shop.length) ok('shared rental content names no business or place'); else bad('place words in shared content: ' + d.shop);
      if (!d.ungraded.length) ok('every rental source is a graded evidence record'); else bad('ungraded ' + d.ungraded);
      if (!d.at.length && !d.deepAt.length) ok('every rule points at a real turnover step, schedule job, guide or the owner'); else bad('rules point nowhere: ' + d.at + ' ' + d.deepAt);
      if (d.queen === 6 && d.twin === 3 && d.towels === 15 && d.hand === 6 && d.prot === 6) ok('par: 3 sheet sets per bed by size, towels by guests, hand towels by baths'); else bad('par ' + JSON.stringify(d));
      if (d.plain === d.std + d.always && d.rich > d.plain) ok('a unit\'s turnover: standard + ' + d.always + ' rule steps, more with features'); else bad('steps ' + d.plain + ' ' + d.rich);
      if (d.bedList === 'queen,queen,twin,daybed') ok('beds typed as "2 queen, twin; Daybed" are read right'); else bad('bedList ' + d.bedList);
      if (d.secret) ok('a door code is caught; "where it\'s kept" is not'); else bad('secret check');
      if (d.sick) ok('sick-guest cleanup is a lesson (the written steps the law asks for)'); else bad('no sickclean lesson');
      if (d.clean.status === 'live' && d.clean.feat.join() === 'kitchen' && !d.clean.links.length) ok('a unit from a file keeps only known fields and safe links'); else bad('clean ' + JSON.stringify(d.clean));
    }

    // manager: bring in sheets
    await setTier('manager'); await p.evaluate(() => { const s = SSApp.state(); s.site = 'stays'; SSApp.save(true); }); await go('#/home'); await go('#/units');
    let t = await main();
    if (/Your units/.test(t) && /What the rules ask/.test(t)) ok(label + ': Your units opens on the rental location'); else bad(label + ' no units screen');
    await p.click('summary:has-text("Add a unit")'); await p.setInputFiles('input[aria-label="Unit sheets file"]', file); await p.waitForTimeout(300);
    t = await main();
    if (/Unit A \(sample\)/.test(t) && /Unit B \(sample\)/.test(t) && /Getting ready/.test(t)) ok(label + ': unit sheets brought in from a file'); else bad(label + ' bring-in failed');
    await p.evaluate(() => { const d = document.getElementById('un-rules'); if (d) d.open = true; });
    t = await main();
    if (/The law/.test(t) && /Airbnb \/ Vrbo/.test(t) && /Best practice/.test(t) && /hand towels|Hand towels/.test(t) && /strip beds/.test(t)) ok(label + ': the rules show law, Airbnb/Vrbo and best practice'); else bad(label + ' rules card');
    if (label === 'phone'){ await clearToasts(); await p.evaluate(() => document.querySelector('.un-list').scrollIntoView()); await p.screenshot({path:OUT + '/units-1-list-phone.png'}); }
    if (label === 'desktop'){ await clearToasts(); await p.screenshot({path:OUT + '/units-2-rules-desktop.png', fullPage:true}); }

    await go('#/units/' + encodeURIComponent('Unit A (sample)'));
    t = await main();
    for (const w of ['The basics', 'Hall closet, top shelf', 'Things to know', 'bathroom fan switch', 'What we\'re doing with it', 'New curtains', 'Doing now', 'Its turnover', 'tub ring', 'What it keeps on hand', 'Queen sheet sets', 'Deep clean and seasons', 'Change this sheet'])
      if (!t.includes(w)) bad(label + ' sheet missing "' + w + '"');
    if (/Queen sheet sets\s*9/.test(t)) ok(label + ': the sheet\'s par list follows its beds (9 queen sets)'); else bad(label + ' par on sheet');
    if (label === 'phone'){ await clearToasts(); await p.evaluate(() => document.querySelector('.un-sheet').scrollIntoView()); await p.screenshot({path:OUT + '/units-3-sheet-phone.png'}); }
    const before = await p.locator('.un-deep button:has-text("Done today")').count();
    await p.locator('.un-deep button:has-text("Done today")').first().click(); await p.waitForTimeout(250);
    t = await main();
    if (/last .* by /.test(t)) ok(label + ': Done today logs a deep-clean job with who and when'); else bad(label + ' done today');
    // a code can't be saved
    await p.click('summary:has-text("Change this sheet")');
    await p.fill('.un-edit label:has-text("Keys and door codes") input', 'Door code is 4417'); await p.click('button:has-text("Save the sheet")'); await p.waitForTimeout(200);
    if (await p.evaluate(() => /4417/.test(JSON.stringify(SSApp.state().upkeep.stays.info)))) bad(label + ' a door code was saved'); else ok(label + ': a door code is refused on the sheet');
    await p.fill('.un-edit label:has-text("Keys and door codes") input', 'Lockbox by the back door, owner has the code');
    await p.fill('.un-edit label:has-text("Things to know") textarea', 'The bathroom fan switch is outside the door\nThe kitchen tap drips: turn it hard');
    await p.click('button:has-text("Save the sheet")'); await p.waitForTimeout(300);
    if (/kitchen tap drips/.test(await main())) ok(label + ': a manager changes the sheet in place'); else bad(label + ' edit not saved');
    if (label === 'desktop'){ await clearToasts(); await p.screenshot({path:OUT + '/units-4-sheet-desktop.png', fullPage:true}); }

    // the turnover knows the unit
    await setTier('staff'); await go('#/turnover');
    await p.click('button:has-text("Unit A (sample)")'); await p.waitForTimeout(250);
    t = await main();
    if (/Before you start: Unit A/.test(t) && /kitchen tap drips/.test(t)) ok(label + ': the turnover opens with the unit\'s things to know'); else bad(label + ' no before-you-start');
    if (/mattress seams/.test(t) && /Sanitize cycle/.test(t) && /tub ring/.test(t) && /⚖️ law/.test(t) && /Keypad batteries/.test(t)) ok(label + ': rule steps (marked law), feature steps and feature supplies are on this unit\'s turnover'); else bad(label + ' unit turnover');
    if (/Summary|Change this sheet/.test(t)) bad(label + ' staff see the edit form');
    if (label === 'phone'){ await clearToasts(); await p.evaluate(() => document.querySelector('.to-know').scrollIntoView()); await p.screenshot({path:OUT + '/units-5-turnover-phone.png'}); }
    await go('#/units/' + encodeURIComponent('Unit A (sample)'));
    if (/Change this sheet/.test(await main())) bad(label + ' staff can edit the sheet'); else ok(label + ': staff read the sheet without the edit form');
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log(errs.length + ' failed'); process.exit(1); } console.log('all passed');
})();
