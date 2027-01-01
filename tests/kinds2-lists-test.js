// Jan 1 2027, round 2 (k01-k12): checklists, houses, waste and incidents in a coffee shop, a cleaning company and a game
// shop. A warm fridge reading never ticks the step; waste has a form and a weekly total; "How" on the coffee steps; an
// event step only on a day with one; two steps for one job can be joined; a client's home is not a vacation rental and
// its phone and price stay with managers; finishing with open steps asks; incidents ask what fits.
// Run: node tests/kinds2-lists-test.js [screenshot folder]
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
  const lists0 = () => p.evaluate(() => SSShifts.lists().open.slice());
  const tier = t => p.evaluate(t => { SSApp.state().tier = t; SSApp.save(true); }, t);
  const part = async k => { await p.locator('main .seg button[data-part=' + k + ']').click(); await p.waitForTimeout(250); };
  const steps = () => p.locator('main .cl-steps').innerText();
  const count = () => p.locator('main .cl-progress b').first().innerText();

  // ---------- coffee shop ----------
  await start('cafe'); await p.evaluate(() => { const S = SSApp.state(); S.shifts.checks = {}; S.upkeep = {}; S.requests = []; }); await go('#/checklists'); await part('open');
  const box = p.locator('main .cl-steps .checkrow', { hasText: '41°F' }).first().locator('input[type=checkbox]'), n0 = await count();
  await p.locator('.cl-tempbox input').first().fill('47'); await p.locator('.cl-tempbox button', { hasText: 'Save reading' }).click(); await p.waitForTimeout(300);
  ok(!(await box.isChecked()) && await count() === n0 && /stays open/.test(await steps()), 'cafe: 47°F does not tick or count');
  ok(/last 90 days: 1/.test(await p.locator('.cl-temps').innerText()), 'cafe: the record shows it at once');
  await go('#/checklists'); await part('open'); ok(/Too warm: 47°F/.test(await steps()), 'cafe: the warning is still there after a redraw');
  await p.locator('.cl-tempmore button').click(); await p.locator('.cl-tempbox input').first().fill('38'); await p.locator('.cl-tempbox button', { hasText: 'Save reading' }).click(); await p.waitForTimeout(400);
  ok(await box.isChecked() && /47°F at .*too warm.*38°F at/.test((await steps()).replace(/\s+/g, ' ')), 'cafe: 38°F ticks it, both readings shown');
  ok(/last 90 days: 2/.test(await p.locator('.cl-temps').innerText()), 'cafe: the count is 2 with no reload');
  ok(await p.locator('.cl-how').count() === 2, 'cafe: How on the espresso and sanitizer steps');
  await shot('open-cafe'); await part('close');
  ok(await p.locator('.cl-how').count() === 1 && /blind filter/.test(await p.locator('.cl-how').textContent()), 'cafe: How on the backflush step');
  await p.locator('.cl-waste summary').click(); const w = p.locator('.cl-waste input'); await w.nth(0).fill('Whole milk'); await w.nth(1).fill('2 gallons'); await w.nth(2).fill('7.5'); await p.locator('.cl-waste button', { hasText: 'Save' }).click(); await p.waitForTimeout(200);
  ok(/1 today/.test(await p.locator('.cl-waste summary').innerText()) && /Whole milk, 2 gallons/.test(await p.locator('.cl-waste').innerText()), 'cafe: waste is logged under the step');
  await go('#/checklists'); ok(/1 entry · about \$7\.50/.test(await p.locator('.up-waste').innerText()), 'cafe: the week\'s total for the owner');
  await part('close'); await p.evaluate(() => SSApp.lowTick('Oat milk')); await go('#/checklists');
  ok(await p.locator('main .cl-steps .checkrow', { hasText: 'low supplies' }).locator('input').isChecked(), 'cafe: a low item noted at closing ticks the step');
  await tier('staff'); await go('#/checklists'); ok(await p.locator('.up-waste').count() === 0 && await p.locator('.cl-waste').count() === 1, 'cafe: a barista can log waste, not see the total'); await tier('owner');
  // one job, two steps
  await p.evaluate(async () => { const S = SSApp.state(), id = crypto.randomUUID(); S.knowhow.items.push({ id: 'k9', rid: id, site: S.site, t: 'Take the fridge temperatures', when: 'open', steps: ['Use the thermometer on the door'], status: 'ready', for: 'staff' });
    await SSApp.facts.saveRoutine({ id, site: S.site, title: 'Take the fridge temperatures', when: 'open', steps: [{ text: 'Use the thermometer on the door' }], sort: 900 }); });
  const before = (await lists0()).length; await go('#/checklists'); await p.locator('.cl-twin button', { hasText: 'Keep one step' }).click(); await p.waitForTimeout(300);
  const after = await lists0(); ok(after.length === before - 1 && !after.includes('Take the fridge temperatures') && await p.evaluate(t => SSApp.knowFor(t), after[0]) === '#/know/k9', 'cafe: joined: one step, and its "how?" opens the how-to');
  // incidents
  await go('#/incidents'); await p.selectOption('main select[name=kind]', 'sick');
  ok(/ate or drank/.test(await text()) && !/look like \(for/.test(await text()), 'cafe: a sick customer: what and when, not what they look like');
  await p.selectOption('main select[name=kind]', 'theft'); ok(/look like \(for/.test(await text()), 'cafe: a theft still asks what they look like');

  // ---------- game shop ----------
  await start('games'); await p.evaluate(() => { SSApp.state().events = []; }); await go('#/checklists'); await part('open');
  ok(!/play tables/.test(await steps()), 'games: no event today, no "Set up the play tables"');
  await p.evaluate(() => { const S = SSApp.state(); S.events = [{ id: 'e1', site: S.site, plan: true, title: 'Friday Magic', date: SSApp.isoDay(new Date()), start: '18:00' }]; }); await go('#/checklists'); await part('open');
  ok(/play tables for Friday Magic/.test(await steps()), 'games: with one, the step names it');

  // ---------- cleaning company ----------
  await start('cleaning'); await p.evaluate(() => { const S = SSApp.state(); S.upkeep = {}; S.shifts.checks = {}; });
  await go('#/checklists'); await part('open'); ok(await p.locator('main .cl-steps .checkrow', { hasText: 'Load the car' }).locator('a.knowhow-link').count() === 0, 'cleaning: loading the car is not a mopping lesson');
  await part('close'); ok(await p.locator('main .cl-steps .checkrow', { hasText: 'mop heads' }).locator('a.knowhow-link').count() === 0, 'cleaning: nor is washing the mop heads');
  await p.evaluate(() => { SSApp.scanner.photo = async () => 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; });
  const pr = p.locator('main .cl-steps .checkrow', { hasText: 'done photos' }); await pr.locator('input').click(); await p.waitForTimeout(300);
  await p.locator('.cl-photo button').click(); await p.waitForTimeout(300); ok(await p.locator('.cl-photo img').count() === 1, 'cleaning: a photo can join a ticked step');
  await go('#/units'); let t = await text(); ok(/No houses yet/.test(t) && /Add a house/.test(t) && !/unit|What the rules ask/i.test(t), 'cleaning: houses, no units or lodging rules');
  await p.evaluate(() => document.querySelectorAll('main details').forEach(x => (x.open = true))); await p.locator('main input[aria-label="New house name"]').fill('Oak St'); await p.locator('main button', { hasText: /^Add$/ }).click(); await p.waitForTimeout(400);
  t = await p.locator('main').innerText(); ok(!/license|Evacuation|Guest|Linens|ATCP|turnover/i.test(t) && /Address/.test(t) && /How often/.test(t), 'cleaning: a house sheet, not a rental');
  const fld = l => p.locator('main .un-edit label.f', { hasText: l }).locator('input, select, textarea').first();
  await fld('How you get in').fill('Keypad 4417'); await p.locator('main button', { hasText: 'Save the sheet' }).click(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !SSApp.unitInfo('Oak St').entry), 'cleaning: a door code is not saved');
  await fld('How you get in').fill('They are home'); await fld('Phone').fill('715-555-0100'); await fld('Price').fill('$140 a visit'); await fld('Address').fill('1 Oak St'); await fld('Pets').fill('One cat'); await fld('How often').selectOption('Every 2 weeks');
  await p.locator('main button', { hasText: 'Save the sheet' }).click(); await p.waitForTimeout(400); t = await text();
  ok(/715-555-0100/.test(t) && /\$140/.test(t) && /Every 2 weeks/.test(t), 'cleaning: the owner sees it all'); await shot('house-owner');
  ok(await p.evaluate(() => !/0100|\$140/.test(JSON.stringify(SSApp.state().upkeep))), 'cleaning: phone and price are not in the shared sheet');
  await tier('staff'); await go('#/units/Oak%20St'); t = await text(); ok(/1 Oak St/.test(t) && /One cat/.test(t) && !/0100|\$140|Managers and the owner/.test(t), 'cleaning: the crew sees the address and pets, not the phone or price');
  await go('#/home'); ok(await p.locator('main a.tile[href="#/turnover"]', { hasText: 'Clean a house' }).count() === 1 && await p.locator('main a.tile[href="#/units"]').count() === 1, 'cleaning: both are on the cleaner\'s Home');
  await shot('cleaner-home');
  await go('#/turnover'); t = await text(); ok(/Clean a house/.test(t) && /Clean the bathroom/.test(t) && !/guest|turnover|unit\b/i.test(t), 'cleaning: the steps can be read before starting');
  await shot('clean-a-house'); await p.locator('main button', { hasText: 'Oak St' }).click(); await p.waitForTimeout(300); ok(/One cat/.test(await p.locator('.to-know').innerText()), 'cleaning: pets and the way in come first');
  await p.locator('.to-steps input').first().click(); await p.waitForTimeout(200); ok(/Saved/.test(await p.locator('.to-saved').innerText()), 'cleaning: a tick says Saved');
  await p.locator('main button', { hasText: 'Finish cleaning' }).click(); await p.waitForTimeout(200);
  ok(/steps are not ticked/.test(await p.locator('.to-left').innerText()) && await p.evaluate(() => { const u = SSApp.state().upkeep[SSApp.state().site]; return !u.turns[0].end; }), 'cleaning: open steps are asked about first');
  await p.locator('main button', { hasText: 'Finish anyway' }).click(); await p.waitForTimeout(200); ok(await p.evaluate(() => !!SSApp.state().upkeep[SSApp.state().site].turns[0].end), 'cleaning: Finish anyway finishes');
  await tier('owner'); await go('#/incidents'); await p.selectOption('main select[name=kind]', 'broke'); const inc = l => p.locator('main form label.f', { hasText: l }).locator('input, select').first();
  await inc('Which customer').fill('Oak St'); await inc('What broke').click(); ok(await inc('Address').inputValue() === '1 Oak St', 'cleaning: the address fills in from the house');
  await inc('What broke').fill('Lamp'); await inc('What it costs').fill('40'); await p.locator('main textarea[name=what]').fill('Fell off the table.'); await p.locator('main button', { hasText: 'Save to the log' }).click(); await p.waitForTimeout(300);
  t = await text(); ok(/Not settled yet/.test(t) && /\$40\.00/.test(t) && !/\d{4}-\d\d-\d\d/.test(t), 'cleaning: logged with cost and not settled, in a readable time'); await shot('incident');
  await p.locator('main details', { hasText: 'Change' }).last().locator('summary').click(); await p.locator('main details[open] select').last().selectOption('replaced'); await p.locator('main details[open] button', { hasText: 'Save' }).last().click(); await p.waitForTimeout(300);
  ok(/Replaced/.test(await p.locator('main .chip.calm').first().innerText()), 'cleaning: marked settled later');
  // a rental marked as one keeps the rental sheet
  await p.evaluate(() => { const S = SSApp.state(), u = S.upkeep[S.site]; u.units.push('Loft'); u.info.Loft = SSRentalData.clean({ name: 'Loft', kind: 'rental' }); }); await go('#/units/Loft'); ok(/What it keeps on hand/.test(await text()), 'cleaning: a place marked as a rental keeps its sheet');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
