// Run: node tests/events-p6-test.js [screenshot folder]
// Pass 6 (p15, author signing night): app/events.js, demo app, clock pinned to Sat Jan 2 2027, 4:30 PM (local):
//   A. rules: copies wanted per party for a signing (book club math unchanged), who came, phone match, started
//   B. the plan form starts on "Pick a kind"; a signing with a book gets a copies box; "Copies" per row changes it
//   C. the same person twice asks "Already signed up: … Add anyway?"
//   D. a time change after reminders: "Date changed: remind again" on the row and on Today; Today counts who can be texted
//   E. whoever runs it is not on the Schedule: "Give X a shift" adds it
//   F. event night: "Here" ticks and "+ Walk-in" fill "How many came"; before the start the log is folded and asks first
//   G. a logged event stays openable: sign-ups, "Copies sold", changes saved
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
  const sign = { kind: 'author', signups: [{ qty: 2 }, { qty: 2, want: 1 }, { qty: 1, want: 0 }, {}] };
  const c = EV.copiesNeed(sign, 1);
  ok(c.want && c.signed === 3 && c.order === 2, 'A. signing: 1 + 1 + 0 + 1 wanted - 1 on the shelf = 2 (' + JSON.stringify(c) + ')');
  const club = { kind: 'club', signups: [{ qty: 2 }, { qty: 1, got: true }, {}] };
  const k = EV.copiesNeed(club, 1);
  ok(!k.want && k.signed === 4 && k.got === 1 && k.order === 2, 'A. book club math unchanged (' + JSON.stringify(k) + ')');
  ok(EV.wantOf({}) === 1 && EV.wantOf({ want: 0 }) === 0 && EV.wantOf({ want: '3' }) === 3, 'A. copies wanted: 1 a party unless changed');
  const x = { signups: [{ qty: 2, here: true }, { qty: 3 }], walk: [{ qty: 1 }] };
  ok(EV.cameGuess(x) === 3, 'A. who came: 2 here + 1 walk-in');
  ok(EV.cameGuess({ signups: [{ qty: 2 }, { qty: 3 }] }) === 5, 'A. nobody ticked: the sign-ups');
  ok(EV.phone10('+1 (608) 555-0142') === EV.phone10('608.555.0142'), 'A. phones match on the last 10 digits');
  const ev = { date: '2027-01-02', start: '18:30' };
  ok(!EV.started(ev, new Date('2027-01-02T16:30:00')) && EV.started(ev, new Date('2027-01-02T18:31:00')), 'A. started at the start time');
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
  await page.clock.install({ time: new Date('2027-01-02T16:30:00') });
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
  const DAY = '2027-01-02';
  const ev = () => page.evaluate(() => (SSApp.state().events || []).find(x => x.title === 'Signing night p6'));
  // the person who runs it: a staff member with no shift that day
  const runner = await page.evaluate(d => {
    const S = SSApp.state(),
      T = (S.shifts.team[S.site] = S.shifts.team[S.site] || []);
    if (!T.some(p => p.id === 'p6run')) T.push({ id: 'p6run', n: 'Kayla Tester', tier: 'staff' });
    const t = T.find(p => p.id === 'p6run');
    S.events = (S.events || []).filter(x => x.title !== 'Signing night p6');
    S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).filter(s => !(t && s.who === t.n && s.date === d));
    S.inv = S.inv || {};
    S.inv[S.site] = (S.inv[S.site] || []).filter(i => i.isbn !== '9780000000026');
    S.inv[S.site].push({ id: 'evp6', t: 'A Sample Memoir', isbn: '9780000000026', have: 1, cost: 9, price: 18 });
    SSApp.save(true);
    return t ? t.n : '';
  }, DAY);
  const first = runner.replace(' (sample)', '').split(' ')[0];

  let id = '';
  await step('B', async () => {
    await go('#/events/plan', 'manager');
    const f = page.locator('main form.evplan').first();
    ok((await f.getByLabel('Kind').inputValue()) === '', 'B. Kind starts on "Pick a kind", not Book club');
    await f.getByLabel('Name').fill('Signing night p6');
    await f.getByLabel('Date').fill(DAY);
    await f.getByLabel('Starts').fill('18:30');
    await f.getByLabel('Ends').fill('20:00');
    await f.getByLabel('The book (optional)').fill('A Sample Memoir');
    await f.getByLabel('ISBN (optional)').fill('9780000000026');
    if (runner) await f.getByLabel('Who runs it').selectOption({ label: runner });
    await f.getByRole('button', { name: 'Save the plan' }).click();
    await page.waitForTimeout(500);
    ok(!(await ev()), 'B. no kind picked: not saved');
    await f.getByLabel('Kind').selectOption('author');
    await f.getByRole('button', { name: 'Save the plan' }).click();
    await page.waitForTimeout(700);
    const e = await ev();
    id = e && e.id;
    ok(e && e.kind === 'author' && e.plan, 'B. saved as an author signing');
    const add = async (n, qty, ph) => {
      const a = page.locator('main form.evadd');
      await a.getByLabel('Name').fill(n);
      await a.getByLabel('How many').fill(String(qty));
      if (ph) await a.getByLabel('Phone or email (optional, for a reminder)').fill(ph);
      await a.getByRole('button', { name: 'Add to the list' }).click();
      await page.waitForTimeout(500);
    };
    await add('Linda Park', 2, '608-555-0142');
    await add('Sam Sample', 2, 'sam@example.com');
    await add('Jo Tester', 2, '');
    let t = await txt();
    ok(/Copies of A Sample Memoir/.test(t) && /Copies needed: 2 = 3 wanted − 1 on the shelf/.test(t), 'B. a signing gets a copies box: 3 parties want 1 each - 1 on the shelf = 2 (' + (t.match(/Copies needed[^.]*\./) || [''])[0] + ')');
    ok(!/Has the book/.test(t), 'B. no "Has the book" ticks for a signing');
    await page.getByLabel('Copies Linda Park wants').fill('2');
    await page.getByLabel('Copies Linda Park wants').dispatchEvent('change');
    await page.waitForTimeout(500);
    ok(/Copies needed: 3 = 4 wanted − 1 on the shelf/.test(await txt()), 'B. "Copies" on a row changes the count');
    await shot('events-p6-1-signing');
  });

  await step('C', async () => {
    said.length = 0;
    answer = false;
    const a = page.locator('main form.evadd');
    await a.getByLabel('Name').fill('Linda Park');
    await a.getByLabel('Phone or email (optional, for a reminder)').fill('(608) 555-0142');
    await a.getByRole('button', { name: 'Add to the list' }).click();
    await page.waitForTimeout(500);
    answer = true;
    ok(said.some(m => /^Already signed up: Linda Park ×2\. Add anyway\?$/.test(m)), 'C. same name and phone: "Already signed up: Linda Park ×2. Add anyway?" (' + said.join(' | ') + ')');
    ok((await ev()).signups.length === 3, 'C. Cancel: not added twice');
    said.length = 0;
    answer = false;
    await a.getByLabel('Name').fill('L Park');
    await a.getByLabel('Phone or email (optional, for a reminder)').fill('608 555 0142');
    await a.getByRole('button', { name: 'Add to the list' }).click();
    await page.waitForTimeout(500);
    answer = true;
    ok(said.length === 1 && (await ev()).signups.length === 3, 'C. the same phone under another name asks too');
  });

  await step('D', async () => {
    await page.evaluate(i => {
      const x = SSApp.state().events.find(y => y.id === i);
      x.signups[0].remAt = '2027-01-01T15:10:00.000Z';
      SSApp.save(true);
    }, id);
    await go('#/events/' + id, 'manager');
    await page.locator('main .evedit summary').click();
    const f = page.locator('main .evedit form.evplan');
    await f.getByLabel('Starts').fill('18:45');
    await f.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForTimeout(600);
    const e = await ev();
    ok(!e.signups[0].remAt && e.signups[0].remWas === '2027-01-01T15:10:00.000Z', 'D. a time change: the reminded mark moves to remWas (its time kept)');
    ok(/Date changed: remind again \(reminded Jan 1/.test(await txt()), 'D. the row says "Date changed: remind again"');
    await go('#/home', 'manager');
    const n = await needs();
    ok(/Remind me: Signing night p6 is today\. Date changed: remind again\. Text the 2 with a phone or email \(6 signed up\)/.test(n), 'D. Today: "Date changed" and "Text the 2 with a phone or email (6 signed up)" (' + (n.match(/Remind me[^›]*/) || [''])[0] + ')');
  });

  await step('E', async () => {
    if (!runner) return ok(true, 'E. (no staff member in the demo)');
    await go('#/events/' + id, 'manager');
    const btn = page.locator('main .evrun button');
    ok((await btn.count()) === 1 && new RegExp('Give ' + first + ' a shift 6:30 PM–8 PM\\?').test(await btn.innerText()), 'E. "Give ' + first + ' a shift 6:30 PM–8 PM?" (' + ((await btn.count()) ? await btn.innerText() : 'none') + ')');
    await btn.click();
    await page.waitForTimeout(500);
    const sh = await page.evaluate(
      ([d, n]) => {
        const S = SSApp.state();
        return S.shifts.sched[S.site].filter(s => s.date === d && s.who === n);
      },
      [DAY, runner],
    );
    ok(sh.length === 1 && sh[0].start === '18:30' && sh[0].end === '20:00', 'E. the shift is on the Schedule, 15 minutes early (' + JSON.stringify(sh) + ')');
    ok(!(await page.locator('main .evrun').count()), 'E. the offer goes away');
  });

  await step('F', async () => {
    await go('#/events/' + id, 'manager');
    const order = await page.evaluate(() => [...document.querySelectorAll('main .evsignups, main .evlater')].map(e => e.className));
    ok(/evsignups/.test(order[0]) && /evlater/.test(order[1] || ''), 'F. before the start: sign-ups first, "How did it go?" after');
    ok(!(await page.locator('main details.evlater').evaluate(d => d.open)), 'F. "How did it go? (after the event)" starts folded');
    await page.getByLabel('Linda Park is here').check();
    await page.waitForTimeout(500);
    await page.locator('main details.evwalkins summary').click();
    const w = page.locator('main form.evwalk');
    await w.getByLabel('How many').fill('3');
    await w.getByRole('button', { name: 'Add walk-in' }).click();
    await page.waitForTimeout(500);
    const e = await ev();
    ok(e.signups[0].here === true && (e.walk || []).length === 1 && e.walk[0].qty === 3, 'F. "Here" tick and a walk-in are saved');
    ok(/6 people signed up · free · 2 here \+ 3 walk-ins/.test(await txt()), 'F. the count line says who is here');
    await page.locator('main details.evlater summary').click();
    const f = page.locator('main form.evafter');
    ok((await f.getByLabel(/How many came/).inputValue()) === '5', 'F. "How many came" = 2 here + 3 walk-ins');
    await shot('events-p6-2-night');
    said.length = 0;
    answer = false;
    await f.getByRole('button', { name: 'Save how it went' }).click();
    await page.waitForTimeout(500);
    answer = true;
    ok(said.some(m => /The event hasn't started yet\. Save anyway\?/.test(m)) && (await ev()).plan, 'F. saving before the start asks first; Cancel keeps the plan');
  });

  await step('G', async () => {
    await page.clock.setFixedTime(new Date('2027-01-02T21:00:00'));
    await go('#/events/' + id, 'manager');
    const order = await page.evaluate(() => [...document.querySelectorAll('main .evsignups, main .evafter')].map(e => e.className));
    ok(/evafter/.test(order[0]), 'G. after the start: "How did it go?" first');
    let f = page.locator('main form.evafter');
    await f.getByLabel('Sales at the event ($, optional)').fill('180');
    await f.getByLabel('Copies sold (optional)').fill('9');
    said.length = 0;
    await f.getByRole('button', { name: 'Save how it went' }).click();
    await page.waitForTimeout(600);
    ok(!said.length, 'G. after the start: no question');
    let e = await ev();
    ok(e && !e.plan && e.people === 5 && e.sales === 180 && e.copiesSold === 9, 'G. logged: 5 came, $180, 9 copies sold');
    const row = page.locator('main a[href="#/events/' + id + '"]');
    ok((await row.count()) === 1 && /9 copies sold/.test(await txt()), 'G. Logged events: the row opens and says "9 copies sold"');
    await row.click();
    await page.waitForTimeout(600);
    const t = await txt();
    ok(/How it went/.test(t) && /Linda Park ×2/.test(t) && /608-555-0142/.test(t), 'G. a logged event opens with its sign-ups and phones');
    f = page.locator('main form.evafter');
    ok((await f.getByLabel('Copies sold (optional)').inputValue()) === '9' && (await f.getByLabel(/How many came/).inputValue()) === '5', 'G. the log shows what was saved');
    await f.getByLabel('Copies sold (optional)').fill('11');
    await f.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForTimeout(600);
    e = await ev();
    ok(e.copiesSold === 11 && !e.plan && (await page.evaluate(() => location.hash)) === '#/events/' + id, 'G. the log can be changed and stays open');
    await shot('events-p6-3-logged');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  done();
})();
function done() {
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}
