// Run: node tests/people-w2-test.js [screenshot folder]
// Wave 2 (zv264, zv265, zv269, zv263; council r120 item 15), in the demo store:
//   A. "This person left" asks for the last day. A future day keeps them on the team as "Leaving <date>" with their
//      PIN, uncovers only the shifts after it, and "Not leaving after all" undoes it. Once the day has passed they
//      are off the team at once, and the next manager visit ends their PIN. "Today, right now" ends it at once.
//      Undo under People who left brings them back with their open shifts. Your own row has no "This person left".
//   B. Asked of you: managers see staff questions, with Reply; with nothing waiting, More on Today says where they
//      land; a question sent from "View as" under your own login shows, marked as a test
//   C. Hire someone you can trust, in a bookstore: no clients' homes, janitorial bond, commercial auto or
//      house-cleaning medians
//   D. Timesheets name the week you look at; "Who could cover today" names each person on the button; a long
//      message never blocks a tap on the button under it
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errs = [],
    dialogs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && window.SSShifts && window.SSAccess && document.querySelector('main .view'),
    null,
    { timeout: 60000 },
  );
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.askedCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(450);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    }
  };
  const iso = n => page.evaluate(n => SSApp.isoDay(new Date(Date.now() + n * 864e5)), n);
  const sam = () =>
    page.evaluate(() => {
      const s = SSApp.state().shifts,
        site = SSApp.state().site,
        t = SSApp.isoDay(new Date());
      const p = s.team[site].find(x => x.n === 'Sam (sample)');
      return {
        left: p.left || null,
        leaving: p.leaving || null,
        pin: !!p.pinHash,
        now: SSApp.teamNow().some(x => x.id === p.id),
        fut: s.sched[site].filter(x => x.who === p.n && x.date >= t).map(x => x.date),
        gone: s.sched[site].filter(x => !x.who && x.gone === p.n && x.date >= t).map(x => x.date),
      };
    });

  // ---------- A. the last day ----------
  const tomorrow = await iso(1),
    yesterday = await iso(-1);
  // a shift for Sam on each of the next 4 days, so "through tomorrow" has something on both sides
  await page.evaluate(() => {
    const s = SSApp.state().shifts.sched[SSApp.state().site];
    for (let i = 0; i < 4; i++) {
      const d = SSApp.isoDay(new Date(Date.now() + i * 864e5));
      if (!s.some(x => x.date === d && x.who === 'Sam (sample)'))
        s.push({ id: 'w2' + i, date: d, start: '10:00', end: '15:00', who: 'Sam (sample)' });
    }
    SSApp.save();
  });
  const before = await sam();
  await go('#/team');
  let item = page.locator('main .item', { hasText: 'Sam (sample)' }).first();
  await item.locator('button:has-text("This person left")').click();
  await page.waitForTimeout(250);
  const form = item.locator('.leaveform');
  ok((await form.count()) === 1, 'tapping "This person left" asks for the last day first');
  ok(
    (await form.locator('input[type=date]').inputValue()) === (await iso(0)) &&
      (await form.locator('button:has-text("Today, right now")').count()) === 1,
    'the last day starts at today, with "Today, right now" for a firing',
  );
  await shot('w2-leave-form');
  await form.locator('input[type=date]').fill(tomorrow);
  dialogs.length = 0;
  await form.locator('button:has-text("Save last day")').click();
  await page.waitForTimeout(500);
  let a = await sam();
  ok(dialogs.some(d => /works through/.test(d)), 'it confirms the last day');
  ok(a.leaving === tomorrow && !a.left && a.now && a.pin, 'through the last day they stay on the team, PIN on');
  ok(
    a.fut.every(d => d <= tomorrow) &&
      a.gone.length === before.fut.filter(d => d > tomorrow).length &&
      a.fut.length === before.fut.filter(d => d <= tomorrow).length,
    'only the shifts after the last day are uncovered (' + a.gone.length + ')',
  );
  let t = await text();
  ok(/Leaving /.test(t) && /Works through/.test(t), 'their row says "Leaving <date>"');
  await shot('w2-leaving');
  item = page.locator('main .item', { hasText: 'Sam (sample)' }).first();
  await item.locator('button:has-text("Not leaving after all")').click();
  await page.waitForTimeout(500);
  a = await sam();
  ok(!a.leaving && a.now && a.fut.length === before.fut.length && !a.gone.length, '"Not leaving after all" undoes it, shifts back');

  // the last day passes: off the team at once, and a manager's visit ends their PIN
  await page.locator('main .item', { hasText: 'Sam (sample)' }).first().locator('button:has-text("This person left")').click();
  await page.waitForTimeout(200);
  await page.locator('main .leaveform input[type=date]').fill(tomorrow);
  await page.locator('main .leaveform button:has-text("Save last day")').click();
  await page.waitForTimeout(400);
  await page.evaluate(y => {
    SSApp.state().shifts.team[SSApp.state().site].find(x => x.n === 'Sam (sample)').leaving = y;
  }, yesterday);
  a = await sam();
  ok(!a.now, 'the day after the last day they are off the team, even before the sweep');
  await go('#/home', 'manager');
  await page.waitForTimeout(400);
  a = await sam();
  ok(a.left === yesterday && !a.leaving && !a.pin, 'the next manager visit marks them as left and ends their PIN');
  await go('#/access');
  ok(/Sam · Left · started/.test(await text()), 'Keys and access has their leaving checklist');

  // Undo under People who left
  await go('#/team');
  await page.click('main summary:has-text("People who left")');
  await page.locator('main .item.gone', { hasText: 'Sam' }).locator('button.undoleft').click();
  await page.waitForTimeout(500);
  a = await sam();
  ok(!a.left && a.now && a.pin && !a.gone.length, 'Undo under People who left brings them back, PIN and open shifts too');
  await go('#/access');
  ok(!/Sam · Left · started/.test(await text()), 'and takes back their leaving checklist');

  // "Today, right now"
  await go('#/team');
  await page.locator('main .item', { hasText: 'Sam (sample)' }).first().locator('button:has-text("This person left")').click();
  await page.waitForTimeout(200);
  dialogs.length = 0;
  await page.locator('main .leaveform button:has-text("Today, right now")').click();
  await page.waitForTimeout(500);
  a = await sam();
  ok(dialogs.some(d => /right now/.test(d)) && !!a.left && !a.now && !a.pin && !a.fut.length, '"Today, right now" ends it at once');
  // your own row: the manager's sample person has no "This person left"
  await go('#/team', 'manager');
  const mgrName = await page.evaluate(() => (SSApp.teamNow().find(p => p.tier === 'manager') || {}).n);
  const ownBtn = await page
    .locator('main .item:not(.gone)', { hasText: mgrName })
    .first()
    .locator('button:has-text("This person left")')
    .count();
  ok(!!mgrName && ownBtn === 0, 'your own row has no "This person left" (' + mgrName + ')');

  // ---------- B. Asked of you ----------
  await go('#/home', 'manager');
  await page.evaluate(() => {
    const m = document.querySelector('main details.todaymore');
    if (m) m.open = true;
  });
  t = await text();
  ok(/Questions from your team come to Asked of you/.test(t) && !/0 waiting/.test(t), 'with nothing waiting, Today says where staff questions land, without counting zero');
  await go('#/needowner', 'staff');
  await page.evaluate(() => SSApp.ownerAsk('Can I give 10% off a scuffed cover?'));
  await go('#/home', 'manager');
  t = await text();
  ok(/Asked of you \(1\)/.test(t) && /scuffed cover/.test(t), 'a manager sees the staff question on Today');
  ok((await page.locator('main .askedcard').getByRole('button', { name: 'Reply', exact: true }).count()) === 1, 'with a Reply button');
  // signed in as the owner, viewing as Front desk: the question goes out under the owner's own login
  await page.evaluate(() => {
    SSApp.myRole = 'owner';
    SSApp.state().tier = 'staff';
    SSApp.ownerAsk('Test from the counter: where are the gift bags?');
  });
  const toastB = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | '));
  ok(/Test sent/.test(toastB), 'sending from View as says it is a test under your own login');
  await go('#/asked', 'owner');
  t = await text();
  ok(/gift bags/.test(t) && /Test from View as/.test(t), 'the owner sees it, marked "Test from View as"');
  await shot('w2-asked');
  await page.evaluate(() => {
    delete SSApp.myRole;
  });

  // ---------- C. hiring words for a bookstore ----------
  await go('#/hire', 'owner');
  await page.getByRole('button', { name: 'Full', exact: true }).click();
  await page.waitForTimeout(200);
  t = await page.locator('main').textContent();
  ok(/Bookstore|bookstore/.test(await page.evaluate(() => SSApp.btype().name + SSApp.btype().base)), 'the demo store is a bookstore');
  ok(!/clients' homes/.test(t), 'no "Will they work inside clients\' homes?"');
  ok(!/janitorial|house-cleaning|Commercial auto|clean a kitchen/i.test(t), 'no janitorial bond, commercial auto or house-cleaning medians');
  ok(/Employee theft|crime cover/.test(t) && /workers' comp/i.test(t), 'shop insurance words instead');

  // ---------- D. timesheets, cover, messages ----------
  await go('#/timesheets', 'owner');
  // anchor 9: before anyone clocks in this week (a Sunday in the demo), Timesheets opens on last week and says so
  if (/; showing last week\./.test(await text())) { await page.click('main button:has-text("Back to this week")'); await page.waitForTimeout(400); }
  t = await text();
  ok(/Clock-ins this week/.test(t), 'this week: "Clock-ins this week"');
  await page.click('main button:has-text("‹ Last week")');
  await page.waitForTimeout(400);
  t = await text();
  ok(/Clock-ins, week of /.test(t) && !/Clock-ins this week/.test(t), 'a past week: "Clock-ins, week of <date>"');
  await page.evaluate(() => {
    const st = SSApp.state(),
      d = SSApp.isoDay(new Date());
    st.shifts.sched[st.site] = st.shifts.sched[st.site].filter(x => x.date !== d);
  });
  await go('#/schedule/cover', 'owner');
  const coverBtns = await page.locator('#sched-cover button').allTextContents();
  ok(
    coverBtns.length > 1 && new Set(coverBtns).size === coverBtns.length && coverBtns.every(x => /^(Add \w+ to cover |\w+ is sick)/.test(x)), // wave 10: who is sick, everyone listed
    'each cover button names the person (' + coverBtns.join(' / ') + ')',
  );
  const pe = await page.evaluate(() => {
    SSApp.toast('A long message that goes on for well over seventy characters so it is the long kind of toast.');
    const t = [...document.querySelectorAll('.toast')].pop();
    return getComputedStyle(t).pointerEvents;
  });
  ok(pe === 'none', 'a long message does not block taps on the buttons under it');
  await shot('w2-cover');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
