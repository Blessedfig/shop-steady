// Jan 1 2027, second round of bot reports (k01-k12: coffee shop, home cleaning, game shop): lessons, rules, modules,
// the opening plan and the starter drink cards say what fits the kind of business.
//   1. Modules: no broken word swaps, no publisher or manga lines, book tools folded away
//   2. a quiz with a question left out names it, and the message goes once it is answered
//   3. Insurance: a cleaner's own lesson with sourced figures; the state the store picked, not Wisconsin
//   4. Events: a game shop reads about game nights; no book club outside a bookstore
//   5. first days: opening Supplies does not finish Day 3; "Do one job" opens something for a cleaner
//   6. Learn this matches the screen
//   7. rules ideas by kind: no bookstore box, cafe remake, cleaning keys (number only, never the address)
//   8. opening plan: no shelves or register for a cleaner, every budget line says how to get a real number, comes back to the step
//   9. Store Sim has a game night, and "How this store runs" drops the delivery truck for a cleaner
//  10. drink cards: cafe only, managers and the owner only, drafts until Ready, no repeats
//  11. Teach your store asks only what fits; a bookstore's list is unchanged
// Run: node tests/kinds2-lessons-test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(300); };
  const main = () => page.evaluate(() => document.querySelector('main').textContent);
  const kind = (k, tier) => page.evaluate(([k, t]) => { SSApp.setSiteType('main', k); SSApp.state().tier = t || 'owner'; SSApp.save(true); }, [k, tier]);
  const state = s => page.evaluate(s => SSApp.facts.set('business.state', s, { site: 'main' }), s);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.trainingCourse && SSApp.storeSim && window.SSKnow && window.SSRamp && SSRamp.TRACKS.week && SSApp.VIEWS.openshop && window.SSReferee, null, { timeout: 20000 });
  let t;

  // 1
  for (const k of ['cafe', 'cleaning', 'games']) { await kind(k); await go('#/modules'); t = await main();
    const open = await page.evaluate(() => { const m = document.querySelector('main').cloneNode(true); m.querySelectorAll('.modbooks').forEach(x => x.remove()); return m.textContent; });
    ok(!/master item|ready to item|your own items|your items, facts/i.test(t), '1. ' + k + ': no broken word swaps on Modules');
    ok(!/ONIX|publisher|manga|Old and rare/i.test(open), '1. ' + k + ': no publisher or manga lines among its own modules'); }
  await kind('bookstore'); await go('#/modules'); ok(/ONIX/.test(await main()), '1. a bookstore keeps its own lines');

  // 2
  await kind('cafe'); await go('#/course/frontdesk/quiz'); await page.waitForTimeout(200);
  if (!await page.locator('main form input[type=radio]').count()) { await go('#/course/frontdesk'); }
  const msg = await page.evaluate(() => { const r = [...document.querySelectorAll('main form input[type=radio]')]; return [...new Set(r.map(x => x.dataset.need))]; });
  ok(msg.length > 1 && /^Answer question 1 first\.$/.test(msg[0]) && /question 2/.test(msg[1]), '2. each unanswered question says its own number (' + msg.slice(0, 2).join(' / ') + ')');

  // 3
  await kind('cleaning'); await state('TX'); await go('#/lesson/insurance'); t = await main();
  ok(/Janitorial bond/.test(t) && /\$48 a month/.test(t) && /\$136 a month/.test(t) && /Commercial auto/.test(t), '3. cleaning insurance: liability, bond, workers\' comp, vehicle');
  ok(!/holiday peak|coinsurance|landlord|sidewalk/i.test(t), '3. cleaning insurance: no stock peak or building parts');
  ok(!/Wisconsin/.test(t) && /Texas/.test(t), '3. a Texas cleaner reads Texas, not Wisconsin');
  ok(await page.evaluate(() => [...document.querySelectorAll('main a')].some(a => /insureon\.com\/blog\/steps/.test(a.href))), '3. the source is linked');
  await state('WI'); await kind('bookstore'); await go('#/lesson/insurance'); t = await main();
  ok(/Coinsurance: the trap/.test(t) && /OCI/.test(t) && !/Janitorial/.test(t), '3. a Wisconsin bookstore keeps its lesson');

  // 4
  await kind('games'); await go('#/lesson/events'); t = await main();
  ok(/Running a game night/.test(t) && /rough guide/.test(t) && !/signing|book club|story hour/i.test(t.split('What the research says')[0]), '4. games: game nights, no signings');
  await kind('cafe'); await go('#/lesson/events'); ok(!/club or a signing/.test(await main()), '4. cafe: no book club part');
  await kind('bookstore'); await go('#/lesson/events'); ok(/Running a book club or a signing/.test(await main()), '4. a bookstore keeps it');

  // 5
  await kind('cleaning');
  const day = await page.evaluate(() => { const T = SSRamp.TRACKS.week.days.flatMap(d => d.tasks), A = SSApp, S = A.state(), g = id => T.find(x => x.id === id), plan = { start: '2020-01-01', done: {}, site: S.site }, c = { plan, who: 'Zed Test' };
    const keep = S.requests; S.requests = []; S.seen = Object.assign({}, S.seen); const before = !!g('wsup').auto(c);
    S.requests = [{ id: 'q1', site: S.site, at: new Date().toISOString(), by: 'Zed Test', kind: 'out', t: 'Floor soap', status: 'new' }]; const after = !!g('wsup').auto(c); S.requests = keep;
    return { before, after, visit: g('wsup').visit, href: g('wjob0').href }; });
  ok(!day.before && day.after && !day.visit, '5. Supplies ticks after one is saved, not on opening');
  ok(day.href === '#/turnover', '5. "Do one job" has somewhere to go');

  // 6
  for (const k of ['cafe', 'cleaning', 'games']) { await kind(k); await go('#/knowhow'); t = await main(); ok(!/Learn this[^]{0,40}checklist/i.test(t), '6. ' + k + ': How we do it here has no checklist lesson'); }

  // 7
  const rules = async k => { await kind(k); await go('#/rules'); return page.evaluate(() => { const d = document.querySelector('main details.rulesug'); return d ? d.textContent : ''; }); };
  const rc = await rules('cafe'), rk = await rules('cleaning'), rg = await rules('games'), rb = await rules('bookstore');
  ok([rc, rk, rg].every(x => x && !/Rules written for bookstores/.test(x)), '7. no bookstore box for the three kinds');
  ok(/make it again, free/i.test(rc) && !/gift wrap/i.test(rc), '7. cafe: remake rule, no gift wrap');
  ok(/Every key has a number tag\. Never a name or an address/.test(rk) && /Lost one\? Call the owner now/.test(rk) && !/alarm code|door code/i.test(rk), '7. cleaning: the key rule');
  ok(!/Gift cards \(|S-211/.test(rk) && /gift wrap/i.test(rb) && !/house keys/.test(rb + rc + rg), '7. no counter rules for a cleaner; a bookstore keeps its own');
  for (const [k, x] of [['cafe', rc], ['cleaning', rk]]) { const n = +(x.match(/Ideas \((\d+)\)/) || [])[1], sum = [...x.matchAll(/\b[A-Z][A-Za-z ]* \((\d+)\)/g)].map(m => +m[1]).slice(1).reduce((a, z) => a + z, 0); ok(n && n === sum, '7. ' + k + ': "Ideas (' + n + ')" is the number shown (' + sum + ')'); }

  // 8
  await kind('cleaning'); await go('#/openshop'); await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; })); t = await main();
  ok(/Starting your business/.test(t) && !/written for bookstores|lease|shelv|cash drawer/i.test(t), '8. cleaning plan: no lease, shelves or drawer');
  await page.evaluate(() => sessionStorage.removeItem('ss-os-left'));
  const left = await page.evaluate(() => { const a = [...document.querySelectorAll('main [data-step] a[href^="#/"]')].pop(); if (!a) return null; const id = a.closest('[data-step]').dataset.step; a.click(); return { id, kept: sessionStorage.getItem('ss-os-left') }; });
  ok(left && left.kept && left.kept.includes(left.id), '8. leaving for a step remembers it');
  await go('#/openshop'); ok(left && await page.evaluate(id => { const e = document.querySelector('main [data-step="' + id + '"]'); return !!e && !e.closest('details:not([open])'); }, left.id), '8. coming back opens that step');
  await kind('games'); await go('#/openshop'); ok(/weekly game night/i.test(await main()) && !/written for bookstores/.test(await main()), '8. games: a weekly game night');

  // 9
  await kind('games'); const sim = await page.evaluate(() => { const L = SSApp.storeSim && SSApp.storeSim.levels ? SSApp.storeSim.levels : null; return L ? JSON.stringify(L.map(x => x.t)) : ''; });
  await go('#/sim'); t = await main(); ok(/Game night/.test(sim + t), '9. Store Sim has a game night');
  await kind('cleaning'); await go('#/handbook'); ok(!/delivery truck/.test(await main()), '9. no delivery truck for a cleaner');

  // 10
  await kind('cafe'); await go('#/teach'); ok(await page.locator('main .drinkstart').count() === 1, '10. cafe owner is offered drink cards');
  await page.locator('main .drinkstart button').click(); await page.waitForTimeout(300);
  const dr = await page.evaluate(() => SSApp.state().knowhow.items.filter(x => /^drink-/.test(x.task || '')).map(x => ({ s: x.status, t: x.t, n: x.steps.length })));
  ok(dr.length === 3 && dr.every(x => x.s === 'draft' && /\(starter\)/.test(x.t) && x.n <= 7), '10. three short drafts, marked as starters');
  ok(await page.locator('main .drinkstart').count() === 0, '10. not offered twice');
  await kind('cafe', 'staff'); await go('#/knowhow'); ok(!/Espresso shot|drink cards/.test(await main()), '10. the team does not see drafts');
  for (const k of ['bookstore', 'games', 'cleaning']) { await kind(k); await go('#/teach'); ok(await page.locator('main .drinkstart').count() === 0, '10. ' + k + ': no drink cards'); }

  // 11
  const teach = async k => { await kind(k); await go('#/teach'); return page.evaluate(() => [...document.querySelectorAll('main details .item')].map(x => x.textContent).join(' | ')); };
  const tb = await teach('bookstore'), tc = await teach('cleaning'), tf = await teach('cafe');
  ok(/book jar/.test(tb) && /Shelving new stock/.test(tb) && /Helping someone find a book/.test(tb), '11. a bookstore is asked what it was');
  ok(!/jar|Shelving|Ringing up|register|gift card/i.test(tc) && /Leaving a customer's home/.test(tc), '11. cleaning: its own questions');
  ok(!/\bbooks?\b|Shelving/i.test(tf) && /drink or a plate/.test(tf), '11. cafe: no book questions');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' / ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
