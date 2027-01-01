// Run: node tests/events-p7-test.js [screenshot folder]
// Pass 7 (p15 signing follow-ups, p17 repeating events): app/events.js, demo app, clock pinned to Fri Jan 1 2027, 10 AM:
//   A. rules: repeating days (weekly, every 2 weeks, same weekday each month, until, at most 12)
//   B. "Repeats: every week" makes one planned event per day, each on the Schedule; "Save and plan another" stays
//   C. copies go on the running order list, named for the event ("for <event> on <date>"), counted once there
//   D. "Copies" per row changes the total as it is typed; "Reminded" has ✓ only when ticked
//   E. a date change asks to remind again; changing it back puts the Reminded mark back
//   F. "Change the plan" closes after Save changes
//   G. the log: Note starts empty under "Plan notes"; "Copies sold" typed before a redraw is kept and saved
//   H. "Log an event" starts on "Pick a kind"
//   I. tomorrow's event on Today: the manager's line and the front desk tile
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const EV = require(path.join(ROOT, 'app', 'events.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. rules
{
  const j = a => a.join(' ');
  ok(j(EV.repDates('2027-01-02', 'week', 4)) === '2027-01-02 2027-01-09 2027-01-16 2027-01-23', 'A. every week, 4 times');
  ok(j(EV.repDates('2027-01-02', '2week', 3)) === '2027-01-02 2027-01-16 2027-01-30', 'A. every 2 weeks');
  ok(j(EV.repDates('2027-01-19', 'month', 3)) === '2027-01-19 2027-02-16 2027-03-16', 'A. every month on the 3rd Tuesday');
  ok(j(EV.repDates('2027-01-29', 'month', 2)) === '2027-01-29 2027-02-26', 'A. a 5th Friday becomes the last Friday');
  ok(j(EV.repDates('2027-01-02', 'week', '', '2027-01-20')) === '2027-01-02 2027-01-09 2027-01-16', 'A. until a day');
  // fixp8 (p17): at most 52 weekly (a year of story times), 12 monthly
  ok(EV.repDates('2027-01-02', 'week', 60).length === 52 && EV.repDates('2027-01-19', 'month', 20).length === 12 && EV.repDates('2027-01-02', 'no', 4).length === 1, 'A. at most 52 weekly, 12 monthly; "No" is one day');
  ok(EV.whenKey({ date: '2027-01-02', start: '18:30' }) === '2027-01-02 18:30', 'A. reminded-for key');
}

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [],
    said = [];
  let answer = true;
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => {
    said.push(d.message());
    return answer ? d.accept() : d.dismiss();
  });
  await page.clock.install({ time: new Date('2027-01-01T10:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(600);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const needs = async () => flat(await page.evaluate(() => (document.querySelector('main .card.needs') || {}).textContent || ''));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    SSShifts.ensure();
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
  });
  const TODAY = '2027-01-01',
    TMW = '2027-01-02';
  const ev = t => page.evaluate(n => (SSApp.state().events || []).filter(x => x.title === n && x.site === SSApp.state().site), t);
  await page.evaluate(() => {
    const S = SSApp.state();
    S.events = (S.events || []).filter(x => !/p7$/.test(x.title || ''));
    S.inv = S.inv || {};
    S.inv[S.site] = (S.inv[S.site] || []).filter(i => i.isbn !== '9780000000033');
    S.inv[S.site].push({ id: 'evp7', t: 'A Sample Novel', isbn: '9780000000033', have: 1, cost: 9, price: 18 });
    SSApp.save(true);
  });

  await step('B', async () => {
    await go('#/events/plan', 'manager');
    const f = page.locator('main form.evplan').first();
    await f.getByLabel('Name').fill('Story time p7');
    await f.getByLabel('Kind').selectOption('story');
    await f.getByLabel('Date').fill(TMW);
    await f.getByLabel('Starts').fill('10:30');
    await f.locator('details.evrep summary').click();
    await f.getByLabel('Repeats').selectOption('week');
    await f.getByLabel(/How many times/).fill('4');
    ok(/4 events: Jan 2, Jan 9, Jan 16, Jan 23/.test(await f.locator('.evrepdays').innerText()), 'B. the days show before saving');
    await shot('events-p7-1-repeats');
    await f.getByRole('button', { name: 'Save and plan another' }).click();
    await page.waitForTimeout(800);
    const L = await ev('Story time p7');
    ok(L.length === 4 && L.every(x => x.plan && x.kind === 'story' && x.start === '10:30'), 'B. 4 planned events (' + L.length + ')');
    ok(new Set(L.map(x => x.id)).size === 4 && L.every(x => Array.isArray(x.signups) && !x.signups.length), 'B. each its own, with its own sign-ups');
    const notes = await page.evaluate(() => {
      const S = SSApp.state();
      return ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23'].map(d => ((S.shifts.dayNote[S.site] || {})[d] || {}).t || '');
    });
    ok(notes.every(t => /Story time p7 10:30 AM/.test(t)), 'B. all on the Schedule (' + notes.join(' | ') + ')');
    ok((await page.evaluate(() => location.hash)) === '#/events/plan', 'B. "Save and plan another" stays on the plan form');
    const f2 = page.locator('main form.evplan').first();
    ok((await f2.isVisible()) && (await f2.getByLabel('Name').inputValue()) === '', 'B. the form is open and empty for the next one');
  });

  let sid = '';
  await step('C', async () => {
    await go('#/events/plan', 'manager');
    const f = page.locator('main form.evplan').first();
    await f.getByLabel('Name').fill('Signing p7');
    await f.getByLabel('Kind').selectOption('author');
    await f.getByLabel('Date').fill(TODAY);
    await f.getByLabel('Starts').fill('18:30');
    await f.getByLabel('The book (optional)').fill('A Sample Novel');
    await f.getByLabel('ISBN (optional)').fill('9780000000033');
    await f.getByLabel('Notes (optional; the team reads these)').fill('Chairs in the back room');
    await f.getByRole('button', { name: 'Save the plan' }).click();
    await page.waitForTimeout(700);
    sid = (await ev('Signing p7'))[0].id;
    const a = page.locator('main form.evadd');
    for (const [n, ph] of [['Linda Park', '608-555-0142'], ['Sam Sample', 'sam@example.com'], ['Jo Tester', '']]) {
      await a.getByLabel('Name').fill(n);
      if (ph) await a.getByLabel('Phone or email (optional, for a reminder)').fill(ph);
      await a.getByRole('button', { name: 'Add to the list' }).click();
      await page.waitForTimeout(400);
    }
    const btn = page.locator('main .evcopies button', { hasText: 'Add 2 to the order list' });
    ok((await btn.count()) === 1, 'C. "Add 2 to the order list ›" (3 wanted - 1 on the shelf)');
    ok(!(await page.locator('main .evcopies a[href="#/listorder"]').count()), 'C. no link to an empty customer list');
    await btn.click();
    await page.waitForTimeout(600);
    const q = await page.evaluate(i => SSListOrder.ui.Q().filter(x => x.ev === i && !x.gone), sid);
    ok(q.length === 1 && q[0].qty === 2 && q[0].isbn === '9780000000033' && q[0].note === 'for Signing p7 on Fri, Jan 1', 'C. on the running order list: 2, the ISBN, "for Signing p7 on Fri, Jan 1" (' + JSON.stringify(q) + ')');
    const t = await txt();
    ok(/2 on the order list ✓/.test(t) && !/Add \d+ to the order list/.test(t), 'C. the card says it is on the list; no second add');
  });

  await step('D', async () => {
    await go('#/events/' + sid, 'manager');
    await page.getByLabel('Copies Linda Park wants').fill('3');
    await page.waitForTimeout(200);
    let t = await txt();
    ok(/Copies needed: 4 = 5 wanted − 1 on the shelf/.test(t) && /Add 2 to the order list/.test(t), 'D. the total changes while typing (' + (t.match(/Copies needed[^.]*\./) || [''])[0] + ')');
    await page.getByLabel('Copies Linda Park wants').blur();
    await page.waitForTimeout(300);
    const rows = page.locator('main .evremind label.evreminded');
    ok((await rows.count()) === 3 && /^Reminded$/.test(flat(await rows.first().innerText())), 'D. an unticked box says "Reminded" (' + flat(await rows.first().innerText()) + ')');
    await rows.first().locator('input').check();
    ok(/^Reminded ✓$/.test(flat(await rows.first().innerText())), 'D. ticked: "Reminded ✓"');
    const e = (await ev('Signing p7'))[0];
    ok(e.signups[0].remAt && e.signups[0].remFor === TODAY + ' 18:30' && e.signups[0].want === 3, 'D. the tick keeps the day and time reminded for');
  });

  await step('E', async () => {
    const change = async st => {
      await go('#/events/' + sid, 'manager');
      await page.locator('main .evedit summary').click();
      const f = page.locator('main .evedit form.evplan');
      await f.getByLabel('Starts').fill(st);
      await f.getByRole('button', { name: 'Save changes' }).click();
      await page.waitForTimeout(700);
    };
    await change('19:00');
    let s0 = (await ev('Signing p7'))[0].signups[0];
    ok(!s0.remAt && s0.remWas && /Date changed: remind again/.test(await txt()), 'E. a new time: remind again');
    ok(!(await page.locator('main details.evedit').evaluate(d => d.open)), 'F. "Change the plan" closes after Save changes');
    await change('18:30');
    s0 = (await ev('Signing p7'))[0].signups[0];
    ok(s0.remAt && !s0.remWas && !/Date changed: remind again/.test(await txt()), 'E. back to the old time: marked Reminded again');
  });

  await step('G', async () => {
    await go('#/events/' + sid, 'manager');
    await page.locator('main details.evlater summary').click();
    let f = page.locator('main form.evafter');
    ok((await f.getByLabel('Note (optional)').inputValue()) === '', 'G. the log note starts empty');
    ok(/Plan notes: Chairs in the back room/.test(await f.innerText()), 'G. the plan notes show above it');
    await f.getByLabel('Sales at the event ($, optional)').fill('180');
    await f.getByLabel('Copies sold (optional)').fill('6');
    await page.getByLabel('Sam Sample is here').check();
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      SSApp.keepTyped = true;
      SSApp.route();
    });
    await page.waitForTimeout(600);
    f = page.locator('main form.evafter');
    ok((await f.getByLabel('Copies sold (optional)').inputValue()) === '6', 'G. "Copies sold" is still there after redraws');
    said.length = 0;
    await f.getByRole('button', { name: 'Save how it went' }).click();
    await page.waitForTimeout(700);
    const e = (await ev('Signing p7'))[0];
    ok(e && !e.plan && e.copiesSold === 6 && e.sales === 180, 'G. saved with 6 copies sold (' + (e && e.copiesSold) + ')');
    ok(e.note === '' && e.planNote === 'Chairs in the back room', 'G. the plan notes are kept apart from the log note');
  });

  await step('H', async () => {
    await go('#/events', 'manager');
    const f = page.locator('main form', { has: page.locator('h2', { hasText: 'Log an event' }) });
    ok((await f.getByLabel('Kind').inputValue()) === '', 'H. "Log an event" starts on "Pick a kind"');
    await f.getByLabel('What it was').fill('Logged p7');
    const n = (await ev('Logged p7')).length;
    await f.getByRole('button', { name: 'Save event' }).click();
    await page.waitForTimeout(500);
    ok((await ev('Logged p7')).length === n, 'H. no kind: not saved');
  });

  await step('I', async () => {
    await go('#/home', 'manager');
    const line = flat(await page.evaluate(() => (document.querySelector('main .workingline') || {}).textContent || ''));
    ok(/Tomorrow: Story time p7 10:30 AM\./.test(line), 'I. manager Today: "Tomorrow: Story time p7 10:30 AM" (' + line.slice(0, 160) + ')');
    await go('#/home', 'staff');
    const tile = page.locator('main a[href="#/signups"]');
    const tt = (await tile.count()) ? flat(await tile.first().innerText()) : '';
    // pass 9 (p20): today's event stays at the door once logged (Signing p7 was logged early in G), so it leads the tile
    ok(/Today: Signing p7 6:30 PM · \d+ signed up/.test(tt), 'I. front desk tile: today\'s logged "Signing p7" still leads (' + tt + ')');
    await shot('events-p7-2-today');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  done();
})();
function done() {
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}
