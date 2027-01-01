// Round 2 of the app played as a coffee shop, a home cleaning company and a game shop (k01-k12, Jan 1 2027): events,
// customer requests, the calendar and the schedule.
//   a. Events: walk-ins take places and say so, can be marked Paid later, the paid count follows at once; a waiting list
//      when full; "Give a prize" opens store credit filled in, and the total shows on the event; a game night repeats
//   b. Cleaning: Booked keeps the customer, opens the calendar filled in, repeats, and shows on the Schedule
//   c. Running late with no shift goes on today's note; a cover at 6:15 AM starts now, not at 10:00; hours with nobody on
//   d. A café's quick note drops the day from the item and says it is for tomorrow
//   e. The note to the owner has who came, what was missing in a box, and the day's sales
//   f. A game shop has Help me pick a game; a bookstore has none of this
// Run: node tests/kinds2-people-test.js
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

  // a. events
  await be('games', 'manager');
  await go('#/events/plan');
  await page.locator('.evplan select[name=kind]').selectOption('gamenight');
  ok((await page.locator('.evplan select[name=rep]').inputValue()) === 'week' && await page.locator('.evrep').evaluate(e => e.open), 'a. a weekly game night is set to repeat every week, in view');
  await page.evaluate(() => { const s = SSApp.state(); s.events.push({ id: 'ev1', site: s.site, plan: true, title: 'Friday draft', kind: 'tournament', date: '2027-01-06', start: '06:00', cap: 2, price: 10, prizes: '1st $20 credit', signups: [{ id: 's1', n: 'Ana Ruiz', qty: 1, paid: 'no', by: SSApp.me(), at: new Date().toISOString() }], walk: [] }); SSApp.save(true); });
  await go('#/events/ev1');
  await page.locator('select.evpaid').selectOption('yes'); await page.waitForTimeout(300);
  ok(/1 paid/.test(await page.locator('.evcount').innerText()), 'a. the paid count follows the tap');
  for (const n of ['Eve', 'Theo']) { await page.evaluate(() => { document.querySelector('main .evwalkins').open = true; }); await page.locator('.evwalk input[name=n]').fill(n); await tap(page.getByRole('button', { name: 'Add walk-in' })); }
  let t = await page.locator('.evcount').innerText();
  ok(/1 person signed up \+ 2 walk-ins = 3 of 2 places \(over by 1\)/.test(t), 'a. walk-ins take places: ' + t);
  await tap(page.locator('.evwalkpaid').first());
  ok(/2 paid/.test(await page.locator('.evcount').innerText()) && /Eve \(paid\)/.test(await all()), 'a. a walk-in is marked paid later');
  await page.locator('.evadd input[name=n]').fill('Sam Lee'); await tap(page.getByRole('button', { name: 'Put on the waiting list' }));
  t = await all();
  ok(/Waiting list \(1\)/.test(t) && /1 person signed up/.test(t), 'a. full: Sam waits and takes no place');
  await tap(page.locator('.evgive')); ok(!/Waiting list \(/.test(await all()) && /2 people signed up/.test(await all()), 'a. Give a place moves Sam up');
  await tap(page.locator('.evprize').first(), 500);
  const gc = page.locator('.gccredit'), v = await gc.evaluate(e => ({ open: e.open, why: e.querySelector('select').value, txt: [...e.querySelectorAll('input')].map(i => i.value).join('|') }));
  ok(v.open && v.why === 'prize' && /Prize: Friday draft, 2027-01-06\|Ana Ruiz/.test(v.txt), 'a. Give a prize opens store credit filled in: ' + v.txt);
  await gc.locator('input').first().fill('20'); await tap(gc.getByRole('button', { name: 'Give store credit' }));
  await go('#/events/ev1'); t = await page.locator('.evprizes').innerText();
  ok(/Entries paid: 2 × \$10\.00 = \$20\.00/.test(t) && /store credit: \$20\.00/.test(t), 'a. entries and prizes side by side: ' + t);

  // e. the note to the owner
  await page.evaluate(() => { const s = SSApp.state(); s.receiving = s.receiving || []; s.receiving.push({ id: 'rx1', site: s.site, ven: 'Hobby distributor', status: 'done', at: new Date().toISOString(), doneAt: new Date().toISOString(), lines: [{ id: 'l1', code: '1', t: 'Booster box', qty: 6, got: 5, cost: 95 }] }); SSApp.save(true); });
  await go('#/needowner'); await tap(page.getByRole('button', { name: "Add today's changes" }), 900);
  t = await page.evaluate(() => [...document.querySelectorAll('main textarea')].map(x => x.value).join(' '));
  ok(/Friday draft \([^)]*\): 2 came, prizes \$20\.00 store credit/.test(t) && /Delivery from Hobby distributor: 1 missing/.test(t), 'e. the owner\'s note: ' + t.slice(0, 260));

  // f. pick a game
  await go('#/cwant'); ok(/Help me pick a game/.test(await all()), 'f. a game shop has Help me pick a game');
  await be('bookstore', 'manager'); await go('#/cwant'); ok(!/Help me pick a game/.test(await all()), 'f. a bookstore does not');
  await go('#/calendar/list'); ok(!/Cleaning visit|Every 2 weeks/.test(await all()), 'f. nor a cleaning visit on its calendar');

  // b. cleaning
  await be('cleaning', 'manager');
  await page.evaluate(() => { const s = SSApp.state(); s.cal = []; s.wants = s.wants || {}; s.wants.list = [{ id: 'w1', site: s.site, at: new Date().toISOString(), by: 'x', status: 'new', name: 'Linda Berg', contact: '715-555-0134', text: 'Whole house · Address: 12 Oak Street · How often: every 2 weeks', needBy: '2027-01-08' }]; SSApp.save(true); });
  await go('#/pickup'); t = await all();
  ok(/New jobs to book/.test(t) && !/not ordered yet|register|picking up for a friend/i.test(t), 'b. New jobs to book, no register or pickup lines');
  await tap(page.locator('.bookedbtn'), 600);
  const f = page.locator('main form').filter({ has: page.locator('input[name=date]') }).first();
  const got = await f.evaluate(e => [e.elements.date.value, e.elements.t.value, e.elements.kind.value, e.elements.rep.value, e.elements.note.value].join('|'));
  ok(got === '2027-01-08|Linda Berg, cleaning|job|2|12 Oak Street · every 2 weeks', 'b. the calendar opens filled in: ' + got);
  await f.locator('input[name=reps]').fill('3'); await tap(f.getByRole('button', { name: 'Add it' }));
  ok((await page.evaluate(() => SSApp.state().cal.map(x => x.date).join())) === '2027-01-08,2027-01-22,2027-02-05', 'b. three visits, two weeks apart');
  await go('#/pickup'); await page.locator('main input[type=search]').fill('oak'); await page.waitForTimeout(300); t = await all();
  ok(/Booked \(1\)/.test(t) && /715-555-0134/.test(t) && !/Not found/.test(t), 'b. found again under Booked, by street');
  await go('#/schedule'); t = await all();
  ok(/Linda Berg, cleaning · 12 Oak Street/.test(await page.locator('[data-day="2027-01-08"]').innerText()) && !/Nobody yet/.test(t), 'b. the visit shows on its day, no "Nobody yet"');

  // c. late and cover
  await be('cafe', 'manager');
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.dayNote = {}; SSApp.save(true); });
  await go('#/schedule/cover');
  ok((await page.locator('input[name=cfrom]').inputValue()) < '10:00', 'c. at 6:15 AM the cover starts ' + await page.locator('input[name=cfrom]').inputValue());
  await tap(page.locator('button.latenote').first()); await page.locator('input[name=lateby]').fill('06:50'); await tap(page.locator('.latebox button', { hasText: 'Save' }));
  ok(/is running late: here by 6:50am/.test(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.dayNote[s.site]['2027-01-06'].t; })), 'c. late with no shift goes on today\'s note');
  await go('#/home'); ok(/running late: here by 6:50am/.test(await all()), 'c. and shows on Today');

  // d. quick note
  await be('cafe', 'staff'); await go('#/jot');
  await page.locator('main textarea').first().fill('3 dozen muffins for tomorrow, Linda Berg 715-555-0134'); await page.locator('main button', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(400);
  const w = await page.evaluate(() => SSApp.state().wants.list[0]), toast = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | '));
  ok(/^3 dozen muffins$/.test(w.text) && w.needBy === '2027-01-07' && /That is tomorrow: tell whoever makes it/.test(toast), 'd. ' + w.text + ' · ' + w.needBy + ' · ' + toast.slice(0, 160));

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
