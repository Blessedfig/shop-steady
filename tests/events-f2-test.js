// Run: node tests/events-f2-test.js [screenshot folder]
// Feature 2 (Dec 31): store events planned ahead (app/events.js, #/events/<id>, the counter's #/signups), demo app,
// clock pinned to Thu Dec 31 2026, 11 AM:
//   A. rules: 6:30 PM, head count, copies needed, the day-note line added to / taken off a note already there, reminder text
//   B. a manager plans a book club: the Schedule's day note keeps "Truck at 10" and adds "Book club night 6:30 PM"
//   C. sign-ups: the phone goes in the private customer area, never in 'events'; the front desk gets a tile, adds a
//      name, and sees names and counts but no phones (pass 10: not even when they run the event)
//   D. copies needed = signed up - have the book - on the shelf, with "Add N to the order list ›" (pass 7)
//   E. reminders: sms: links with date, time and book; "Remind me" on the manager's Today 2 days before
//   F. a time change swaps the day note line and keeps the other note
//   G. after the event: "How did it go?" is filled from the sign-ups; saving logs it for the impact report
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const EV = require(path.join(ROOT, 'app', 'events.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
{
  ok(EV.tShort('18:30') === '6:30 PM' && EV.tShort('09:00') === '9 AM' && EV.tShort('') === '', 'A. times read like people say them');
  const x = { title: 'Book club night', start: '18:30', signups: [{ qty: 2 }, { qty: 1, got: true }, {}] };
  ok(EV.headcount(x) === 4, 'A. head count adds how many each (empty = 1)');
  const c = EV.copiesNeed(x, 1);
  ok(c.signed === 4 && c.got === 1 && c.have === 1 && c.order === 2, 'A. copies: 4 signed - 1 has it - 1 on the shelf = 2 (' + JSON.stringify(c) + ')');
  ok(EV.copiesNeed(x, 9).order === 0, 'A. plenty on the shelf: order 0');
  const bit = EV.noteBit(x);
  ok(bit === 'Book club night 6:30 PM', 'A. the day-note line (' + bit + ')');
  ok(EV.noteBit({ title: 'x'.repeat(90), start: '18:30' }).length <= 60, 'A. a long name still fits the 60-letter note');
  ok(EV.addBit('Truck at 10', bit) === 'Truck at 10 · ' + bit && EV.addBit('', bit) === bit && EV.addBit(bit, bit) === bit, 'A. added to a note already there, never twice');
  ok(EV.dropBit('Truck at 10 · ' + bit, bit) === 'Truck at 10' && EV.dropBit(bit, bit) === '', 'A. taken off without touching the rest');
  const t = EV.remindText(Object.assign({ where: 'Back room', book: 'A Sample Novel' }, x), 'Pat Example', 'Our Store', 'Sat, Jan 2');
  ok(t === 'Hi Pat, a reminder from Our Store: Book club night, Sat, Jan 2 at 6:30 PM (Back room). The book: A Sample Novel. See you there!', 'A. reminder text (' + t + ')');
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(600); };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const needs = async () => flat(await page.evaluate(() => (document.querySelector('main .card.needs') || {}).textContent || '')); // the "N more" fold too
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const DAY = '2027-01-02';
  const ev = () => page.evaluate(() => { const S = SSApp.state(); return (S.events || []).filter(x => x.site === S.site && /Book club night/.test(x.title)); });
  const note = () => page.evaluate(d => { const S = SSApp.state(); return ((((S.shifts || {}).dayNote || {})[S.site] || {})[d] || {}).t || ''; }, DAY);
  const staff = await page.evaluate(() => { const S = SSApp.state(), t = (S.shifts.team[S.site] || []).find(p => p.tier === 'staff' && !p.left) || (S.shifts.team[S.site] || [])[0]; return t ? t.n : ''; });
  await page.evaluate(([d]) => { const S = SSApp.state(); S.events = (S.events || []).filter(x => !/Book club night/.test(x.title)); S.shifts.dayNote = S.shifts.dayNote || {};
    S.shifts.dayNote[S.site] = S.shifts.dayNote[S.site] || {}; S.shifts.dayNote[S.site][d] = { t: 'Truck at 10', by: 'Test', at: new Date().toISOString() };
    S.inv = S.inv || {}; S.inv[S.site] = (S.inv[S.site] || []).filter(i => i.isbn !== '9780000000019');
    S.inv[S.site].push({ id: 'evbook', t: 'A Sample Novel', isbn: '9780000000019', have: 1, cost: 8, price: 17 }); SSApp.save(true); }, [DAY]);

  let id = '';
  await step('B', async () => {
    await go('#/events/plan', 'manager');
    const f = page.locator('main form.evplan').first();
    ok(await f.isVisible(), 'B. "+ Plan an event ahead" opens on #/events/plan');
    await f.getByLabel('Name').fill('Book club night');
    await f.getByLabel('Kind').selectOption('club');
    await f.getByLabel('Date').fill(DAY);
    await f.getByLabel('Starts').fill('18:30'); await f.getByLabel('Ends').fill('20:00');
    await f.getByLabel('Where in the store (optional)').fill('Back room');
    await f.getByLabel('Places (optional, empty = no limit)').fill('10');
    await f.getByLabel('The book (optional)').fill('A Sample Novel');
    await f.getByLabel('ISBN (optional)').fill('978-0-00-000001-9');
    await f.getByLabel('Ticket price ($, 0 = free)').fill('5');
    if (staff) await f.getByLabel('Who runs it').selectOption({ label: staff }).catch(() => {});
    await f.getByRole('button', { name: 'Save the plan' }).click(); await page.waitForTimeout(700);
    const e = await ev();
    id = e[0] && e[0].id;
    ok(e.length === 1 && e[0].plan && e[0].start === '18:30' && e[0].isbn === '9780000000019' && e[0].price === 5 && e[0].cap === 10, 'B. the plan is saved (' + JSON.stringify(e[0] || {}).slice(0, 200) + ')');
    ok(await note() === 'Truck at 10 · Book club night 6:30 PM', 'B. the day note keeps "Truck at 10" and adds the event (' + await note() + ')');
    ok(await page.evaluate(() => location.hash) === '#/events/' + id, 'B. it opens the event');
    const t = await txt();
    ok(/Book club night/.test(t) && /6:30 PM to 8 PM · Back room/.test(t) && /0 people of 10 places/.test(t), 'B. the event page says when, where and places');
    await go('#/events', 'manager');
    ok(/Coming up/.test(await txt()) && /Book club night/.test(await txt()), 'B. Events lists it under Coming up');
    const imp = await page.evaluate(() => { SSApp.state().impactRange = 'year'; return 1; });
    ok(imp && true, 'B. (impact range set)');
  });

  await step('C', async () => {
    await go('#/events/' + id, 'manager');
    const f = page.locator('main form.evadd');
    await f.getByLabel('Name').fill('Pat Example'); await f.getByLabel('How many').fill('2');
    await f.getByLabel('Phone or email (optional, for a reminder)').fill('555-0142');
    await f.getByLabel('Paid?').selectOption('door');
    await f.getByRole('button', { name: 'Add to the list' }).click(); await page.waitForTimeout(500);
    const st = await page.evaluate(() => { const S = SSApp.state(); return { ev: JSON.stringify(S.events), cm: JSON.stringify(((S.custmem || {})[S.site] || {}).evc || {}) }; });
    ok(!/555-0142/.test(st.ev) && /555-0142/.test(st.cm), 'C. the phone is kept in the private customer area, not in events');
    ok(/2 people of 10 places · \$5\.00 a ticket · 0 paid/.test(await txt()) && /Pat Example ×2 · 555-0142/.test(await txt()), 'C. the manager sees the count and the phone');
    // front desk
    await page.evaluate(() => { const S = SSApp.state(); S.kioskWho = null; SSApp.save(true); });
    await go('#/home', 'staff');
    const tile = page.locator('main a[href="#/signups"]');
    ok(await tile.count() === 1, 'C. the front desk gets an "Event sign-ups" tile while an event is coming up');
    ok(/Sat: Book club night · 2 signed up/.test(flat(await tile.innerText())), 'C. the tile names the next event (' + flat(await tile.innerText()) + ')');
    await page.evaluate(i => { const S = SSApp.state(), x = S.events.find(y => y.id === i); x.run = 'Somebody Else'; SSApp.save(true); }, id);
    await go('#/signups/' + id, 'staff');
    let t = await txt();
    ok(/Pat Example ×2/.test(t) && !/555-0142/.test(t), 'C. front desk sees names and counts, not phones');
    ok(!/Text or email them/.test(t) && !/Change the plan/.test(t) && !/How did it go/.test(t), 'C. no reminders or plan changes at the front desk');
    const f2 = page.locator('main form.evadd');
    await f2.getByLabel('Name').fill('Kim Test');
    await f2.getByRole('button', { name: 'Add to the list' }).click(); await page.waitForTimeout(500);
    ok(/3 people of 10 places/.test(await txt()), 'C. the front desk adds a sign-up');
    await shot('events-f2-1-frontdesk-phone');
    const me = await page.evaluate(() => SSApp.me());
    await page.evaluate(([i, m]) => { const S = SSApp.state(), x = S.events.find(y => y.id === i); x.run = m; SSApp.save(true); }, [id, me]);
    await go('#/signups/' + id, 'staff');
    t = await txt();
    ok(!/555-0142/.test(t) && /phone on file/.test(t) && !/Text or email them/.test(t), 'C. the person running it, below manager, sees "phone on file", not the number (pass 10)');
    // a manager adds an email to the front desk's sign-up, later
    await go('#/events/' + id, 'manager');
    const row = page.locator('main .evsignups li', { hasText: 'Kim Test' });
    await row.locator('summary', { hasText: 'Add phone or email' }).click();
    await page.getByLabel('Phone or email for Kim Test', { exact: true }).fill('kim@example.com');
    await row.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(500);
    ok(/Kim Test · kim@example\.com/.test(await txt()) && !/kim@example/.test(await page.evaluate(() => JSON.stringify(SSApp.state().events))), 'C. a manager adds an email later; it stays out of events');
  });

  await step('D', async () => {
    await go('#/events/' + id, 'manager');
    let t = await txt();
    ok(/Copies needed: 2 = 3 signed up − 1 on the shelf/.test(t), 'D. copies needed: 3 signed up - 1 on the shelf = 2 (' + (t.match(/Copies needed[^.]*\./) || [''])[0] + ')');
    ok(await page.locator('main .evcopies button', { hasText: 'Add 2 to the order list ›' }).count() === 1, 'D. "Add 2 to the order list ›" (pass 7: the running order list)');
    await page.getByLabel('Kim Test has the book').check(); await page.waitForTimeout(500);
    t = await txt();
    ok(/Copies needed: 1 = 3 signed up − 1 have the book − 1 on the shelf/.test(t), 'D. a picked-up book comes off');
  });

  await step('E', async () => {
    await go('#/events/' + id, 'manager');
    const a = page.locator('main .evremind a[href^="sms:"]');
    ok(await a.count() === 1 && await page.locator('main .evremind a[href^="mailto:kim@example.com"]').count() === 1, 'E. one Text button (Pat) and one Email button (Kim)');
    await shot('events-f2-2-manager-phone');
    const href = decodeURIComponent(await a.getAttribute('href'));
    ok(/^sms:5550142\?&body=Hi Pat, a reminder from .*: Book club night, .*Sat, Jan 2 at 6:30 PM \(Back room\)\. The book: A Sample Novel\./.test(href), 'E. the text has the day, time and book (' + href.slice(0, 140) + ')');
    await go('#/home', 'manager');
    ok(/Remind me: Book club night is Sat\. Text the 2 with a phone or email \(3 signed up\)/.test(await needs()), 'E. "Remind me" on the manager\'s Today 2 days before');
    await a.count();
  });

  await step('F', async () => {
    await go('#/events/' + id, 'manager');
    const f = page.locator('main .evedit form.evplan');
    await page.locator('main .evedit summary').click();
    await f.getByLabel('Starts').fill('19:00');
    await f.getByRole('button', { name: 'Save changes' }).click(); await page.waitForTimeout(600);
    ok(await note() === 'Truck at 10 · Book club night 7 PM', 'F. the day note follows the new time and keeps the other note (' + await note() + ')');
  });

  await step('G', async () => {
    const n0 = await page.evaluate(() => { const S = SSApp.state(); return (S.events || []).filter(x => x.site === S.site && !x.plan && x.date >= '2026-01-01').length; });
    await page.evaluate(i => { const S = SSApp.state(), x = S.events.find(y => y.id === i); x.date = '2026-12-30'; SSApp.save(true); }, id);
    await go('#/home', 'manager');
    ok(/How did Book club night go\? Log it/.test(await needs()), 'G. Today asks how it went');
    await go('#/events/' + id, 'manager');
    const f = page.locator('main form.evafter');
    ok(await f.getByLabel(/How many came/).inputValue() === '3', 'G. who came is filled from the sign-ups');
    await f.getByLabel('Sales at the event ($, optional)').fill('$42.50');
    await f.getByRole('button', { name: 'Save how it went' }).click(); await page.waitForTimeout(600);
    const e = (await ev())[0];
    ok(e && !e.plan && e.people === 3 && e.sales === 42.5, 'G. logged once: 3 came, $42.50 sales');
    const t = await txt();
    ok(/Logged events/.test(t) && /Book club night/.test(t) && /3 came/.test(t), 'G. it shows under Logged events');
    const n1 = await page.evaluate(() => { const S = SSApp.state(); return (S.events || []).filter(x => x.site === S.site && !x.plan && x.date >= '2026-01-01').length; });
    ok(n1 === n0 + 1, 'G. it now counts toward the impact report');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
