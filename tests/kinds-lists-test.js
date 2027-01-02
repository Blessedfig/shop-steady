// Jan 1 2027 (k01-k12): checklists, temperatures, upkeep, turnover, places and rules in a coffee shop, a cleaning
// company, a game shop and a bookstore. A how-to marked ready is added to the built-in lists, never in their place; a
// fridge step needs its reading; a drawer count ticks every wording; rules and jobs fit the kind.
// Run: node tests/kinds-lists-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 600, height: 960 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await c.newPage(), errs = []; p.on('pageerror', x => errs.push(x.message)); p.on('dialog', d => d.accept());
  const shot = n => OUT ? p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await p.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await p.waitForTimeout(350); };
  const text = () => p.locator('main').innerText();
  const start = async k => { await p.goto('about:blank'); await p.goto('https://shop.test/shop-steady/app/?demo#/home');
    await p.waitForFunction(() => window.SSApp && SSApp.VIEWS.checklists && SSApp.VIEWS.teach && SSApp.VIEWS.rules && SSApp.VIEWS.upkeep && SSApp.upkeepDueLine && SSApp.drawerTick && window.SSShifts && document.querySelector('main .view'), null, { timeout: 20000 });
    await p.evaluate(k => { const S = SSApp.state(); S.tier = 'owner'; SSApp.setSiteType(S.site, k); const st = S.facts; if (st && st.routines) st.routines = []; if (S.shifts && S.shifts.lists) S.shifts.lists = {}; if (S.knowhow){ S.knowhow.items = []; S.knowhow.seeded = true; } SSApp.save(true); }, k); await go('#/checklists'); };
  const lists = () => p.evaluate(() => JSON.parse(JSON.stringify(SSShifts.lists())));

  for (const k of ['bookstore', 'cafe', 'cleaning', 'games']) {
    await start(k);
    const was = await lists();
    ok(was.open.length > 3 && was.close.length > 3 && await p.evaluate(() => SSApp.facts.ready()), k + ': built-in lists to start with');
    // (a) a how-to for closing, published the way the page does it: the routine is saved and linked
    await p.evaluate(async () => { const S = SSApp.state(), id = crypto.randomUUID(); S.knowhow = S.knowhow || {}; (S.knowhow.items = S.knowhow.items || []).push({ id: 'k1', rid: id, site: S.site, t: 'Water the plants', when: 'close', steps: ['Fill the can'], status: 'ready', for: 'staff' });
      await SSApp.facts.saveRoutine({ id, site: S.site, title: 'Water the plants', when: 'close', steps: [{ text: 'Fill the can' }], sort: 900 }); });
    let now = await lists();
    ok(JSON.stringify(now.open) === JSON.stringify(was.open) && JSON.stringify(now.close) === JSON.stringify(was.close.concat('Water the plants')), k + ': (a) the how-to is added to the closing list, both lists stay');
    await p.evaluate(() => SSApp.checklistAdd('open', 'Feed the cat')); now = await lists();
    ok(now.open.length === was.open.length + 1 && now.open.includes('Feed the cat') && now.close.length === was.close.length + 1, k + ': (a) one step added to one list leaves the other whole');
    await p.evaluate(() => SSApp.facts.setChecklist('close', ['Water the plants'])); now = await lists();
    ok(now.close.join() === 'Water the plants', k + ': (a) steps an owner took off stay off');
    // (c) a count in or out ticks this kind's drawer step
    if (k !== 'cleaning') { await p.evaluate(() => { const S = SSApp.state(); S.facts.routines = []; S.shifts.lists = {}; S.shifts.checks = {}; SSApp.drawerTick('open', 'Ann'); SSApp.drawerTick('close', 'Ann'); });
      const t = await p.evaluate(() => Object.values(Object.values(SSApp.state().shifts.checks)[0] || {}).map(x => x.t));
      ok(t.length === 2 && t.every(x => /drawer/.test(x)), k + ': (c) the drawer count ticks "' + t.join('" and "') + '"'); }
  }

  // (a) through the page itself: Ready for the team
  await start('cafe');
  await p.evaluate(() => { SSApp.state().knowhow.items.push({ id: 'kx', site: SSApp.state().site, t: 'Lock the patio', when: 'close', area: 'close', steps: ['Chain the chairs'], status: 'draft', for: 'staff', where: { zone: '', text: '' } }); });
  await go('#/capture/kx/5'); await p.locator('main button', { hasText: 'Ready for the team' }).first().click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => { const L = SSShifts.lists(); return L.close.includes('Lock the patio') && L.close.length === SSApp.btype().checklists.close.length + 1 && L.open.length === SSApp.btype().checklists.open.length; }), 'cafe: (a) Ready for the team adds one line');

  // (b) the temperature box
  await p.evaluate(() => { SSApp.state().shifts.checks = {}; SSApp.state().shifts.reports = []; }); await go('#/checklists');
  await p.locator('main .seg button[data-part=open]').click(); await p.waitForTimeout(200);
  const row = p.locator('main .cl-steps .checkrow', { hasText: '41°F' }).first(), box = row.locator('input[type=checkbox]');
  await box.click(); await p.waitForTimeout(200);
  ok(!(await box.isChecked()), 'cafe: (b) no reading, no tick');
  await p.locator('.cl-tempbox button', { hasText: 'Another fridge' }).first().click();
  const ins = p.locator('.cl-tempbox').first().locator('input[type=number]'); await ins.nth(0).fill('38'); await ins.nth(1).fill('47');
  await p.locator('.cl-tempbox button', { hasText: 'Save reading' }).first().click(); await p.waitForTimeout(300);
  // round 2 (k03, k04): a warm reading is kept, and the step stays open until a good one
  ok(!(await box.isChecked()) && /38°F, 47°F at .*\(too warm\)/.test(await p.locator('.cl-tempmore').first().innerText()), 'cafe: (b) too warm: not ticked, both readings under the step');
  ok(/Too warm: 47°F/.test(await text()) && await p.locator('.cl-warm a[href="#/away/coolwarm"]').count() === 1 && await p.locator('.cl-warm li').count() === 5, 'cafe: (b) over 41: red, the five shared steps and the answer');
  await shot('temps-warm');
  await p.locator('.cl-tempmore button').first().click(); await p.locator('.cl-tempbox').first().locator('input[type=number]').nth(0).fill('37'); await p.locator('.cl-tempbox').first().locator('input[type=number]').nth(1).fill('39');
  await p.locator('.cl-tempbox button', { hasText: 'Save reading' }).first().click(); await p.waitForTimeout(300);
  ok(await box.isChecked() && await p.locator('.cl-warm').count() === 0, 'cafe: (b) a good second reading clears the red box');
  await box.click(); await p.waitForTimeout(300);
  ok(!(await box.isChecked()) && await p.locator('.cl-tempbox').count() >= 1, 'cafe: (b) unticked, the box is back');
  await go('#/checklists'); await p.locator('.cl-temps summary').click();
  ok(/47°F · TOO WARM/.test(await p.locator('.cl-temps').innerText()) && /37°F, 39°F/.test(await p.locator('.cl-temps').innerText()), 'cafe: (b) the record keeps both readings, also after an untick');
  ok(await p.evaluate(() => { window.open = () => { const f = document.createElement('iframe'); document.body.append(f); f.contentWindow.print = () => {}; window.__f = f; return f.contentWindow; }; [...document.querySelectorAll('.cl-temps button')].find(x => /Print/.test(x.textContent)).click(); const t = window.__f.contentDocument.body.textContent; window.__f.remove(); return /47°F/.test(t) && /Yes/.test(t); }), 'cafe: (b) the printed page has the readings');
  // (d) (f)
  let d = await p.evaluate(() => { const t = id => SSUpkeepData.TASKS.find(x => x.id === id); return SSApp.suits({ not: t('kidswipe').not }); });
  await go('#/upkeep'); let t = await p.locator('main').textContent();
  ok(!d && !/kids' area|Dust books/.test(t) && /condenser coils/.test(t) && /ice machine/.test(t), 'cafe: (d) no kids\' toys or books; the coils and the ice machine are there');
  const places = () => p.evaluate(() => SSKnow.places().map(x => x.name).join(', '));
  ok(/Kitchen/.test(await places()) && !/Kids|Sales floor/.test(await places()), 'cafe: (f) ' + await places());

  await start('cleaning');
  ok(/client's home/.test(await places()) && !/Hold shelf|Kids|Sales floor/.test(await places()), 'cleaning: (f) ' + await places());
  await p.evaluate(() => { const S = SSApp.state(); S.upkeep = {}; }); await go('#/checklists'); await p.locator('main .seg button[data-part=close]').click(); await p.waitForTimeout(200);
  ok(await p.locator('.up-safety, .up-dueline').count() === 0, 'cleaning: (d) no smoke alarms or exits on the crew\'s closing list');
  ok(await p.locator('.cl-photo button').count() === 1, 'cleaning: (g) "done photos" offers a photo');
  await p.evaluate(() => { SSApp.scanner.photo = async () => 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; }); await p.locator('.cl-photo button').click(); await p.waitForTimeout(300);
  ok(await p.locator('.cl-photo img').count() === 1 && await p.locator('.cl-steps .checkrow', { hasText: 'done photos' }).locator('input').isChecked(), 'cleaning: (g) the photo ticks the step and can be seen');
  // (e)
  await p.evaluate(() => { const S = SSApp.state(); S.turnover = undefined; }); await go('#/turnover');
  // round 2: a house is the default here; a place marked as a rental (units.js) keeps the guest list
  await p.evaluate(() => { const S = SSApp.state(); S.upkeep = { [S.site]: { units: ['Oak St', 'Loft'], info: { Loft: SSRentalData.clean({ name: 'Loft', kind: 'rental' }) } } }; }); await go('#/turnover');
  await p.locator('main button', { hasText: 'Oak St' }).click(); await p.waitForTimeout(300);
  t = await text(); ok(!/null/.test(t) && !/freezer of guest food|in drawers|next guest|listing photos|lodging/i.test(t) && /Clean the bathroom/.test(t), 'cleaning: (e) their fridge and drawers are left alone, and no "null"');
  await shot('home-clean');
  await p.locator('main button', { hasText: 'Cancel this cleaning' }).click(); await p.waitForTimeout(200);
  await p.locator('main button', { hasText: 'Loft' }).click(); await p.waitForTimeout(300);
  t = await text(); ok(!/null/.test(t) && /Empty the fridge/.test(t), 'cleaning: (e) a rental keeps the full list');

  // (h)
  await p.evaluate(() => { const H = SSApp.state().handbook; if (H && H[SSApp.state().site]) H[SSApp.state().site].rules = []; }); await go('#/rules');
  t = await p.locator('main .rulesug').textContent();
  ok(!/Count the drawer|behind the counter|on a gift card|bookstores|ordered book|only the owner takes them/.test(t) && /made out to the company/.test(t), 'cleaning: (h) no counter or book rules; a check can be taken');
  const n0 = await p.evaluate(() => SSApp.storeRules().length);
  await p.evaluate(() => document.querySelectorAll('main details').forEach(x => (x.open = true)));
  await p.locator('main .rulesug button', { hasText: 'Change the words' }).first().click(); await p.waitForTimeout(300);
  ok(await p.locator('main textarea[name=rule]').inputValue() !== '', 'cleaning: (h) Change the words opens the form');
  await p.locator('main button', { hasText: 'Cancel' }).first().click(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => SSApp.storeRules().length) === n0, 'cleaning: (h) Cancel saves nothing');
  await p.evaluate(() => document.querySelectorAll('main details').forEach(x => (x.open = true)));
  await p.locator('main .rulesug button', { hasText: 'Change the words' }).first().click(); await p.waitForTimeout(300);
  await p.locator('main button', { hasText: 'Save rule' }).first().click(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => SSApp.storeRules().length) === n0 + 1, 'cleaning: (h) Save rule saves it once');

  await start('bookstore'); await p.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const h = S.handbook[S.site] = S.handbook[S.site] || {}; h.rules = [{ id: 'r1', sid: 'paidorder', area: 'Money', rule: 'Old one', you: ['orderin', 'Money', 'x'], store: 'For you', broken: 'For the store' }]; }); await go('#/rules');
  t = await p.locator('main').textContent(); ok(!/orderin,/.test(t) && /Why it helps you: For you/.test(t) && /A customer's ordered book came in/.test(t), 'bookstore: (h) no raw data, a kept rule is put right, and the hidden rule is offered');
  ok(/Sales floor/.test(await places()) && /Kids' corner/.test(await places()) && /Hold shelf/.test(await places()), 'bookstore: (f) the places are as they were');
  ok(!(await p.evaluate(() => SSReferee.RULES.some(r => r.length !== 6 || r.some(x => typeof x !== 'string')))), 'every starter rule has six plain parts');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
