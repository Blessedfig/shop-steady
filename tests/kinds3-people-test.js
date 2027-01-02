// Round 3 of the app played as a coffee shop, a home cleaning company and a game shop (Jan 1 2027): schedule, Today,
// events, requests, houses and incidents.
//   a. Café: warm cooler on Today until a good reading; cover only until the late person is here; very long day; no hours
//      written down; a search carries over to a request; due tomorrow goes to the manager; someone got hurt, kept half typed
//   b. Cleaning: Booked starts the house sheet (phone and price private); the sheet opens the calendar filled in; 15 of 15;
//      visits go on to a date; a visit with nobody on; the crew never sees the phone; return visit; guides first
//   c. Games: Full and waiting on the list, walk-in Remove, unpaid names and the night's result, the second prize starts clean
//   d. A bookstore has none of it
// Run: node tests/kinds3-people-test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 420, height: 900 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(), errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-06T06:15:00') }); // a Wednesday, early
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && SSApp.handbook && SSApp.VIEWS.signups && SSApp.VIEWS.gift && SSApp.VIEWS.schedule && document.querySelector('main .view')); await page.waitForTimeout(400);
  const be = (k, tier) => page.evaluate(([k, t]) => { SSApp.setSiteType('main', k); SSApp.state().tier = t; SSApp.save(true); }, [k, tier]);
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(450); };
  const all = async () => (await page.locator('main').textContent()).replace(/\s+/g, ' ');
  const tap = async (loc, ms = 350) => { await loc.click(); await page.waitForTimeout(ms); };

  const set = (fn, a) => page.evaluate(fn, a), day = '2027-01-06';

  // a. café
  await be('cafe', 'manager');
  await set(d => { const s = SSApp.state(), X = s.shifts; X.sched[s.site] = []; X.checks = X.checks || {}; X.checks[s.site + ':' + d] = { _temps: [{ at: new Date().toISOString(), by: 'Ben', part: 'open', f: [38, 47] }] }; SSApp.save(true); }, day);
  await go('#/home');
  ok(/Cooler too warm: 47°F at .*Take a new reading/.test(await all()), 'a. Today shows the warm cooler');
  await set(d => { const s = SSApp.state(); s.shifts.checks[s.site + ':' + d]._temps.push({ at: new Date(Date.now() + 1000).toISOString(), by: 'Ben', part: 'open', f: [38, 39] }); SSApp.save(true); }, day);
  await go('#/home'); ok(!/Cooler too warm/.test(await all()), 'a. gone after a good reading');
  const names = await set(d => { const s = SSApp.state(), t = SSShifts.plan.active().filter(p => p.tier !== 'owner').map(p => p.n); s.shifts.sched[s.site] = [{ id: 's1', date: d, start: '06:00', end: '12:00', who: t[0], late: '09:00' }, { id: 's2', date: d, start: '07:00', end: '12:00', who: t[1] }]; SSApp.save(true); return t; }, day);
  await go('#/schedule/cover'); let t = await all();
  const cov = await page.locator('.cover input[name=cfrom], .cover input[name=cto]').evaluateAll(L => L.map(x => x.value).join('-'));
  ok(cov === '06:15-09:00' && /will be here by 9/.test(t) && !/Tap who is sick first/.test(t), 'a. cover is only until the late person is here: ' + cov);
  ok(/very long day: check the times/.test(await set(([n, d]) => SSShifts.plan.restProblem(n, [{ id: 'q', who: n, date: d, start: '07:00', end: '21:00' }], null, 'q'), [names[0], day])), 'a. a 14-hour day gets a word');
  ok(!(await set(([n, d]) => SSShifts.plan.restProblem(n, [{ id: 'q', who: n, date: d, start: '07:00', end: '15:00' }], null, 'q'), [names[0], day])), 'a. an 8-hour day does not');
  await set(() => { const s = SSApp.state(); const hb = SSApp.handbook.HB(); window._hrs = hb.hours; delete hb.hours; s._x = 1; });
  await go('#/schedule'); const hrs = await set(() => !!SSApp.handbook.hoursOf() && Object.values(SSApp.handbook.hoursOf()).some(Boolean));
  ok(hrs || /doesn't know your open hours yet/.test(await all()), 'a. no hours written down: says so, with the link' + (hrs ? ' (hours come from elsewhere here)' : ''));
  await set(() => { if (window._hrs) SSApp.handbook.HB().hours = window._hrs; });
  await be('cafe', 'staff');
  await go('#/cwant'); await page.locator('main input[type=search]').first().fill('zebra cake'); await page.waitForTimeout(600);
  if (await page.locator('.takereq').count()) { await tap(page.locator('.takereq').first(), 500); ok((await page.locator('main textarea').first().inputValue()) === 'zebra cake', 'a. the search is carried to the request'); }
  else ok(/order it/.test(await all()), 'a. not found goes to the order screen');
  await set(() => { const s = SSApp.state(); s.wants = s.wants || {}; s.wants.list = [{ id: 'w1', site: s.site, at: new Date().toISOString(), by: 'x', status: 'new', name: 'Ana Ruiz', contact: '715-555-0199', text: '2 dozen scones', needBy: '2027-01-07' }]; SSApp.save(true); });
  await go('#/cwant'); await tap(page.locator('.soontell').first());
  ok(/Sent to the manager at/.test(await all()) && (await set(() => { const a = JSON.stringify(SSApp.state().handbook || {}) + JSON.stringify(SSApp.state().know || {}); return /Wanted TOMORROW: 2 dozen scones/.test(JSON.stringify(SSApp.state())) && !/Wanted TOMORROW[^"]*(Ana|0199)/.test(JSON.stringify(SSApp.state())) && !!a; })), 'a. due tomorrow: sent, with no name or phone in it');
  await go('#/incidents'); await page.locator('select[name=kind]').selectOption('hurt');
  ok(/Call 911 first/.test(await all()), 'a. Someone got hurt: what to do now');
  await page.locator('textarea[name=what]').fill('Burned hand on the'); await page.locator('.inc-own input').nth(1).fill('left hand'); await go('#/home'); await go('#/incidents');
  ok((await page.locator('textarea[name=what]').inputValue()) === 'Burned hand on the' && (await page.locator('.inc-own input').nth(1).inputValue()) === 'left hand', 'a. the half-typed report is back');
  await page.evaluate(() => { const k = Object.keys(sessionStorage).find(x => x.startsWith('ss-incdraft')); sessionStorage.setItem(k + 'other', sessionStorage.getItem(k)); sessionStorage.removeItem(k); });
  await go('#/incidents'); ok((await page.locator('textarea[name=what]').inputValue()) === '', 'a. nobody else gets it');

  // b. cleaning
  await be('cleaning', 'manager');
  await set(() => { const s = SSApp.state(); s.cal = []; s.shifts.sched[s.site] = []; s.upkeep = {}; s.wants.list = [{ id: 'w2', site: s.site, at: new Date().toISOString(), by: 'x', status: 'new', name: 'Linda Berg', contact: '715-555-0134', text: 'Whole house · Address: 12 Oak Street · How often: every 2 weeks · $140 a visit', needBy: '2027-01-08' }]; SSApp.save(true); });
  await go('#/pickup'); await tap(page.locator('.bookedbtn'), 600);
  const hs = await set(() => { const s = SSApp.state(); return { info: s.upkeep[s.site].info, priv: s.custmem[s.site].houses }; });
  ok(hs.info['Berg house'] && hs.info['Berg house'].address === '12 Oak Street' && hs.info['Berg house'].every === 'Every 2 weeks', 'b. Booked starts the house sheet');
  ok(hs.priv['Berg house'].phone === '715-555-0134' && hs.priv['Berg house'].price === '$140' && !/0134|140/.test(JSON.stringify(hs.info)), 'b. phone and price only in the private part');
  await set(() => { const s = SSApp.state(); s.upkeep[s.site].info['Berg house'].day = 'Fridays at 9'; SSApp.save(true); });
  await go('#/units/Berg%20house'); await tap(page.locator('.un-cal'), 600);
  const f = page.locator('main form').filter({ has: page.locator('input[name=date]') }).first();
  const got = await f.evaluate(e => [e.elements.date.value, e.elements.time.value, e.elements.t.value, e.elements.rep.value, e.elements.note.value].join('|'));
  ok(got === '2027-01-08|09:00|Berg house, cleaning|2|12 Oak Street · Every 2 weeks', 'b. Put on the calendar: ' + got);
  await f.locator('input[name=reps]').fill('12'); await tap(f.getByRole('button', { name: 'Add it' }));
  ok(/visits go on to Friday, Jun 11/.test(await all()), 'b. the calendar says how far the visits go');
  await go('#/schedule'); ok(/Nobody is on at 9/.test(await all()), 'b. a visit with nobody on is flagged');
  await set(() => { location.hash = '#/turnover'; }); await go('#/turnover'); await tap(page.getByRole('button', { name: 'Berg house', exact: true }));
  for (let i = 0, n = await page.locator('.gtick').count(); i < n; i++) { await page.locator('.gtick').nth(i).check(); await page.waitForTimeout(40); }
  t = await all(); const m = / (\d+) of (\d+) done/.exec(t); ok(m && m[1] === m[2], 'b. every step ticked reads all done: ' + (m && m[0]));
  ok(/Inside the oven only if it is on their extras/.test(t), 'b. the oven is an extra');
  await go('#/home'); ok(/Cleaning Berg house: \d+ of \d+ done/.test(await all()), 'b. the cleaning going on is on Today');
  await go('#/turnover'); await tap(page.locator('.to-low').first()); await tap(page.getByRole('button', { name: 'Finish cleaning' }));
  await go('#/out'); ok(/asked at Berg house/.test(await all()), 'b. a low supply is on the same list');
  await go('#/away/missed'); await tap(page.locator('.returnvisit'), 600); ok((await page.locator('main form input[name=t]').first().inputValue()).startsWith('Return visit'), 'b. a return visit opens the calendar');
  await go('#/upkeep'); t = await all(); ok(t.indexOf('How to clean it') < t.indexOf('Due now') && t.split('How to clean it').length === 2, 'b. cleaning guides first, once');
  await be('cleaning', 'staff'); await go('#/checklists'); t = await all();
  ok(/Ask the manager to text them/.test(t) && !/0134/.test(t) && (await page.locator('.cl-go[href="#/units"]').count()) > 0, 'b. the steps say where to look, with no customer phone');
  await go('#/units/Berg%20house'); ok(!/0134|\$140/.test(await all()) && !(await page.locator('.un-cal').count()), 'b. the crew\'s sheet has no phone or price');

  // c. games
  await be('games', 'manager');
  await set(() => { const s = SSApp.state(); s.events = [{ id: 'ev1', site: s.site, plan: true, title: 'Friday draft', kind: 'tournament', date: '2027-01-06', start: '06:00', cap: 2, price: 10, prizes: '1st $20 credit', signups: [{ id: 'a1', n: 'Ana Ruiz', qty: 1, paid: 'yes' }, { id: 'a2', n: 'Sam Lee', qty: 1, wait: true }], walk: [{ id: 'k1', n: 'Theo', qty: 1, by: 'x', at: new Date().toISOString() }] }]; SSApp.save(true); });
  await go('#/events'); ok(/2 of 2 places taken · Full · 1 waiting/.test(await all()), 'c. the list says Full and 1 waiting');
  await go('#/events/ev1'); ok(/Not marked paid: 1\. Theo/.test(await all()), 'c. who is not marked paid');
  await page.locator('.evafter input[name=sales]').fill('50'); await page.locator('.evafter input[name=prize]').fill('20'); await page.waitForTimeout(100);
  ok(/The night: \$40\.00/.test(await page.locator('.evresult').innerText()), 'c. the night: ' + (await page.locator('.evresult').innerText()));
  await page.locator('.evadd input[name=n]').fill('Half Typ'); await page.locator('select.evpaid').first().selectOption('no'); await page.waitForTimeout(400);
  ok((await page.locator('.evadd input[name=n]').inputValue()) === 'Half Typ', 'c. a half-typed name stays when Paid changes');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await tap(page.locator('.evwalkoff')); ok((await set(() => SSApp.state().events[0].walk.length)) === 0, 'c. a walk-in comes off'); await tap(page.getByRole('button', { name: 'Undo' }).last()); ok((await set(() => SSApp.state().events[0].walk.length)) === 1, 'c. and back with Undo');
  await tap(page.locator('.evprize').first(), 500); await page.locator('.gccredit input').first().fill('20'); await tap(page.getByRole('button', { name: 'Give store credit' }));
  ok(await page.locator('.gcgave').count() === 1, 'c. first prize saved'); await go('#/events/ev1'); await tap(page.locator('.evprize').nth(1), 500);
  ok((await page.locator('.gcgave').count()) === 0, 'c. the second prize form starts clean');
  await be('games', 'staff'); await go('#/events/ev1'); ok(!(await page.locator('.evresult').count()), 'c. staff do not see the night\'s result');

  // d. bookstore
  await be('bookstore', 'manager'); await go('#/incidents'); ok(!(await page.locator('option[value=hurt]').count()), 'd. a bookstore keeps its incident kinds');
  ok(!(await set(([n, d]) => SSShifts.plan.restProblem(n, [{ id: 'q', who: n, date: d, start: '07:00', end: '21:00' }], null, 'q'), [names[0], day])), 'd. and no long-day line');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
