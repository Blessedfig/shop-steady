// The app played as a coffee shop, a home cleaning company and a game shop (k01-k12, Jan 1 2027): events, store credit,
// Home, quick requests and the schedule.
//   a. Events: each kind's own list, nothing picked for it; prizes for games; a walk-in can be marked Paid
//   b. Store credit "Why" per kind, with none picked; a bookstore keeps its list
//   c. A cleaner's Home has no counter buttons, and has I feel unsafe and Supplies are low
//   d. "Saturday" in a café's quick note is kept as the needed-by day; "Not made yet"; a cleaning asks address and how often
//   e. Schedule: Copy last week doesn't book someone twice; "Not told yet" shows on a second phone; a shift removed
//      before anyone was told leaves no "You work"; "+ Note" stays put; a 200-letter note; Running late keeps the shift
//   f. "Hi St Mark church, Linda", not "Hi St"    g. the planning card goes once set up as that kind
// Run: node tests/kinds-people-test.js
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
  await page.clock.install({ time: new Date('2027-01-06T14:05:00') }); // a Wednesday afternoon
  const load = async () => { await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && SSApp.handbook && SSApp.VIEWS.signups && SSApp.VIEWS.gift && SSApp.VIEWS.schedule && document.querySelector('main .view')); await page.waitForTimeout(400); };
  const be = (k, tier) => page.evaluate(([k, t]) => { SSApp.setSiteType('main', k); SSApp.state().tier = t; SSApp.save(true); }, [k, tier]);
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(450); };
  const main = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  const all = async () => (await page.locator('main').textContent()).replace(/\s+/g, ' ');
  await load();

  // a. events
  const kindsOf = () => page.evaluate(() => { const s = document.querySelector('.evplan select[name=kind]'); return { v: s.value, o: [...s.options].map(o => o.text).join('|'), book: !!document.querySelector('.evplan input[name=book], .evplan input[name=isbn]'), game: !!document.querySelector('.evplan input[name=game]') }; });
  await be('games', 'owner'); await go('#/events/plan'); let k = await kindsOf();
  ok(/Tournament\|Weekly game night\|Prerelease\|Learn to play\|Role-playing session/.test(k.o) && !k.v && !k.book && k.game, 'a. a game shop: its own events, none picked, a game box and no book or ISBN: ' + k.o.slice(0, 90));
  await be('cafe', 'owner'); await go('#/events/plan'); k = await kindsOf();
  ok(/Live music/.test(k.o) && /Tasting or class/.test(k.o) && /Group meeting/.test(k.o) && !/Tournament/.test(k.o) && !k.v && !k.book, 'a. a café: music, a tasting, a group meeting: ' + k.o.slice(0, 90));
  await be('bookstore', 'owner'); await go('#/events/plan'); k = await kindsOf();
  ok(k.book && !/Tournament|Live music/.test(k.o), 'a. a bookstore keeps its list and the book boxes');

  await be('games', 'manager');
  await go('#/events/plan');
  const f = page.locator('main form.evplan').first();
  await f.locator('input[name=title]').fill('Friday draft'); await f.getByLabel('Kind').selectOption({ label: 'Tournament' }); await f.getByLabel('Date').fill('2027-01-06'); await f.getByLabel('Ticket price ($, 0 = free)').fill('10');
  await f.getByRole('button', { name: 'Save the plan' }).click(); await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
  const wf = page.locator('main form.evwalk'); await wf.locator('input[name=n]').fill('Robin'); await wf.locator('input[type=checkbox]').check(); await wf.getByRole('button', { name: 'Add walk-in' }).click(); await page.waitForTimeout(400);
  ok(/Robin \(paid\)/.test(await all()), 'a. a walk-in is listed by name, marked paid');

  // b. store credit
  const why = async () => { await go('#/gift'); return page.evaluate(() => { const s = [...document.querySelectorAll('.gccredit select')][0]; return { v: s.value, o: [...s.options].map(o => o.text).join('|') }; }); };
  await be('bookstore', 'owner');
  ok((await why()).o === 'Bought books as a lot|Return|Other (say why)', 'b. a bookstore keeps its reasons');
  await be('games', 'owner'); let w = await why();
  ok(w.v === '' && w.o === 'Pick why|Event prize|Card or game trade-in|Return|Other (say why)', 'b. a game shop: prize, trade-in, return, other, none picked: ' + w.o);

  // c. a cleaner's Home, and a manager's tiles
  await be('cleaning', 'staff'); await go('#/home'); let t = await main(), tx = await all();
  ok(!/Ring up|Customer pickup|Check in a delivery|Return or refund|↩️ Return|Gift card|📌 Hold|Do we have it|📷 Scan|Shopify POS/.test(tx), 'c. a cleaner\'s Home has no counter buttons');
  ok(/Today's checklist/.test(t) && /My schedule/.test(t) && /I feel unsafe/.test(t) && /Supplies are low/.test(t) && /Something broke/.test(t) && /I need the owner/.test(t), 'c. checklist, schedule, unsafe, supplies, broke, owner are there');
  await be('cleaning', 'manager'); await go('#/home'); tx = await all();
  ok(!/Ring up a sale|Check in a delivery|Gift card or store credit|Going downstairs|Do we have it/.test(tx) && /Customer requests/.test(tx), 'c. a manager\'s tiles too; pickup reads Customer requests');
  await be('bookstore', 'staff'); await go('#/home'); tx = await all();
  ok(/Ring up a sale/.test(tx) && /Customer pickup/.test(tx) && !/Supplies are low|I feel unsafe/.test(tx), 'c. a bookstore\'s Home is as before');

  // d. quick requests
  await be('cafe', 'staff'); await go('#/jot');
  await page.locator('main textarea').first().fill('two dozen scones Saturday for Linda 715-555-0134'); await page.locator('main button', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(400);
  const last = () => page.evaluate(() => SSApp.state().wants.list[0]);
  ok((await last()).needBy === '2027-01-09', 'd. "Saturday" is kept as needed by: ' + (await last()).needBy);
  await go('#/pickup'); await page.locator('main input').first().fill('Linda'); await page.waitForTimeout(400); tx = await all();
  ok(/Not made yet/.test(tx) && !/Not ordered yet/.test(tx), 'd. a café order says Not made yet');
  ok(await page.evaluate(() => { SSApp.setSiteType('main', 'bookstore'); const r = SSApp.orderFrom('Saturday by Ian McEwan').needBy; return !r; }), 'd. a bookstore\'s title "Saturday" is not a date');
  await be('cleaning', 'lead'); await go('#/jot'); t = await main();
  await page.locator('main textarea').first().fill('Linda Berg wants the whole house done 715-555-0135');
  await page.locator('.jobask input').first().fill('12 Oak Street'); await page.locator('.jobask select').selectOption('Every 2 weeks'); await page.locator('main button', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(400);
  const j = await last();
  ok(/Someone wants a cleaning/.test(t) && /Address: 12 Oak Street · How often: every 2 weeks/.test(j.text), 'd. a cleaning request keeps the address and how often: ' + j.text);
  await go('#/cwant'); tx = await all();
  await go('#/pickup'); await page.locator('main input').first().fill('Linda Berg'); await page.waitForTimeout(400); tx += await all();
  ok(/New customer request/.test(tx) && /Booked/.test(tx) && !/Not ordered yet|It's here: picked up/.test(tx), 'd. it reads New customer request, with Booked');

  // e. schedule
  await be('cafe', 'owner');
  const people = await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].filter(p => p.tier === 'staff').map(p => p.n)), P = people[0], nm = P.replace(' (sample)', '');
  const plan = L => page.evaluate(L => { const s = SSApp.state(); s.shifts.sched[s.site] = L; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.tellWk = {}; s.shifts.dayNote = {}; SSApp.save(true); }, L);
  const sched = () => page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site]);
  await plan([{ id: 'p1', date: '2026-12-31', start: '09:00', end: '15:00', who: P }, { id: 'n1', date: '2027-01-07', start: '12:00', end: '17:00', who: P }]);
  await go('#/schedule'); await page.locator('button.copylast').click(); await page.waitForTimeout(400);
  const toasts = async () => (await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ')));
  ok((await sched()).filter(s => s.date === '2027-01-07').length === 1 && /already on/.test(await toasts()), 'e. Copy last week skips someone already on that day, and says so: ' + (await toasts()).slice(0, 120));

  await plan([{ id: 'o1', date: '2027-01-08', start: '10:00', end: '14:00', who: null }]);
  await go('#/schedule'); await page.locator('[data-day="2027-01-08"] select.givepick').selectOption(P); await page.waitForTimeout(400);
  await page.evaluate(() => { sessionStorage.removeItem('ss-tellq'); SSApp.save(true); }); await load(); await go('#/schedule'); // another phone: none of this tab's memory
  const day = d => page.locator('[data-day="' + d + '"]').innerText();
  ok(/Not told yet/.test(await day('2027-01-08')) && await page.locator('.tellcard .tellbtn').count() === 1, 'e. Not told yet and its Tell show on a second phone');
  await page.locator('[data-day="2027-01-08"] button', { hasText: 'Remove' }).first().click(); await page.waitForTimeout(400); tx = await all();
  ok(!/You work|You no longer work/.test(tx), 'e. a shift removed before anyone was told leaves nothing to tell');

  await plan([{ id: 'l1', date: '2027-01-06', start: '12:00', end: '18:00', who: P }]);
  await go('#/schedule/cover');
  await page.locator('#sched-cover button.runlate').first().click(); await page.locator('input[name=lateby]').fill('14:30'); await page.locator('.latebox button', { hasText: 'Save' }).click(); await page.waitForTimeout(400);
  let s1 = (await sched())[0];
  ok(s1.who === P && s1.late === '14:30' && !s1.out && /Running late: here by/.test(await all()), 'e. Running late keeps ' + nm + '\'s shift');
  await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('[data-day="2027-01-09"]').scrollIntoView({ block: 'center' })); const y0 = await page.evaluate(() => scrollY);
  await page.locator('[data-day="2027-01-09"] .daynotebtn').click(); await page.waitForTimeout(500);
  const y1 = await page.evaluate(() => scrollY), box = page.locator('input[name=daynote]');
  ok(y0 > 200 && Math.abs(y1 - y0) < 200, 'e. + Note stays where it was tapped (' + y0 + ' to ' + y1 + ')');
  const long = 'The health inspector may stop by in the morning, so please keep the fridge log and the date labels out where they can see them.';
  await box.fill(long); await page.locator('.daynotebox button', { hasText: 'Save note' }).click(); await page.waitForTimeout(400);
  ok((await day('2027-01-09')).includes(long), 'e. a ' + long.length + '-letter day note is kept whole');
  await plan([]); await go('#/schedule/cover');
  const cf = await page.locator('input[name=cfrom]').inputValue();
  ok(cf >= '14:05', 'e. a new cover shift doesn\'t start in the past: ' + cf);

  // f. greeting
  const hi = await page.evaluate(() => ['St Mark church, Linda', 'Linda Berg', 'Oak Street Library', 'Cher', ''].map(n => SSApp.hiName(n)));
  ok(hi.join('|') === 'St Mark church, Linda|Linda|Oak Street Library|Cher|there', 'f. greeted by first name only when it is a person: ' + hi.join(' | '));

  // g. planning card
  await page.evaluate(() => { const s = SSApp.state(); s.setup.main.planning = 'games'; SSApp.setSiteType('main', 'games'); });
  await go('#/home');
  ok(!/Planning: Game/.test(await all()), 'g. set up as the kind they planned: the planning card is gone');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
