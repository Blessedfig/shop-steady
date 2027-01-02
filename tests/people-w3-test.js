// Run: node tests/people-w3-test.js [screenshot folder]
// Wave 3 (zv276, zv272, zv273; council r121 items 3, 15, 16, 21, 23), in the demo store:
//   A. Someone leaving: the schedule's Who list leaves them out after their last day, adding them then warns and
//      offers an open shift, and their Team row lists the shifts open now with a link to Keys and access.
//   B. Keys and access says "Leaving <date>" before the day, their login step happens on its own, and
//      "What does X have?" (asked first for a manager) fills the keys list and adds steps; a No takes it back.
//   C. Schedule says which days have nobody yet, and the Day picker moves to the next day after adding a shift.
//      Add someone takes an optional first day.
//   D. Out sick or time off: a shift's "Time off", and a past day per person in Timesheets, shown per person;
//      paid hours only when given.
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
  const T = await iso(0);
  // the last day of this schedule week that comes after today (or today on a Saturday)
  const wkEnd = await page.evaluate(() => {
    const t = SSApp.isoDay(new Date());
    return SSApp.addDays(t, 6 - new Date(t + 'T12:00:00').getDay());
  });

  // ---------- A. leaving and the schedule ----------
  await page.evaluate(([t, e]) => {
    const st = SSApp.state(),
      s = st.shifts.sched[st.site];
    st.shifts.sched[st.site] = s.filter(x => x.who !== 'Sam (sample)' || x.date < t);
    if (e > t) st.shifts.sched[st.site].push({ id: 'w3a', date: e, start: '10:00', end: '15:00', who: 'Sam (sample)' });
    SSApp.save();
  }, [T, wkEnd]);
  await go('#/team');
  let item = page.locator('main .item', { hasText: 'Sam (sample)' }).first();
  await item.locator('button:has-text("This person left")').click();
  await page.waitForTimeout(250);
  ok(/What's Sam's last day\?/.test(await item.locator('.leaveform').innerText()), 'the leaving question is in future tense');
  await item.locator('.leaveform input[type=date]').fill(await iso(-1));
  await page.waitForTimeout(100);
  ok(/What was Sam's last day of work\?/.test(await item.locator('.leaveform').innerText()), 'and in past tense for a past day');
  await item.locator('.leaveform input[type=date]').fill(T);
  dialogs.length = 0;
  await item.locator('.leaveform button:has-text("Save last day")').click();
  await page.waitForTimeout(500);
  if (wkEnd > T) ok(dialogs.some(d => /uncovered now:\n· /.test(d)), 'the confirm lists the shifts after the last day');
  item = page.locator('main .item', { hasText: 'Sam (sample)' }).first();
  const row = await item.innerText();
  ok(/Leaving /.test(row) && (await item.locator('a[href^="#/access/leave-sam"]').count()) === 1, 'their row links to Keys and access');
  if (wkEnd > T) ok(/Open now: /.test(row), 'their row lists the shifts open now');
  await shot('w3-team-leaving');

  await go('#/schedule');
  const whoOn = d =>
    page.evaluate(d => {
      const f = [...document.querySelectorAll('main form')].find(x => x.querySelector('select[name=who]'));
      f.querySelectorAll('input[name=rep]').forEach(b => (b.checked = b.value === d)); // anchor 10: the day boxes are the Day
      f.querySelector('input[name=rep][value="' + d + '"]').dispatchEvent(new Event('change', { bubbles: true }));
      return [...f.querySelectorAll('select[name=who] option')].map(o => o.textContent);
    }, d);
  ok((await whoOn(T)).some(o => /^Sam \(sample\) \(last day /.test(o)), 'on their last day they are offered, with "(last day ...)"');
  if (wkEnd > T) {
    ok(!(await whoOn(wkEnd)).some(o => /Sam/.test(o)), 'after their last day they are left out of Who');
    // force them in (an old choice): adding warns and offers an open shift
    await page.evaluate(() => {
      const sel = document.querySelector('main select[name=who]');
      sel.append(new Option('Sam (sample)', 'Sam (sample)', true, true));
    });
    await page.click('main form button[type=submit]:has-text("Save shift")');
    await page.waitForTimeout(300);
    const warn = await page.locator('main .dupwarn').innerText();
    ok(/Sam's last day is .+\. Make this an open shift\?/.test(warn), 'adding them after the last day warns (' + warn.trim() + ')');
    const n0 = await page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].length);
    await page.click('main .dupwarn button:has-text("Make it an open shift")');
    await page.waitForTimeout(400);
    const added = await page.evaluate(n => SSApp.state().shifts.sched[SSApp.state().site].slice(n), n0);
    ok(added.length === 1 && added[0].who === null, '"Make it an open shift" adds it with nobody');
  }

  // ---------- B. Keys and access ----------
  await go('#/access/leave-sam');
  let t = await text();
  ok(/Sam · Leaving .+( · list)? started/.test(t) && !/Sam · Left/.test(t), 'Keys and access says "Leaving <date>", not "Left"');
  ok(/turns off on its own after their last day/.test(t), 'their login step happens on its own after the last day');
  // a manager leaving: asked what they have first
  await go('#/team');
  await page.evaluate(() => {
    const st = SSApp.state(),
      p = st.shifts.team[st.site].find(x => x.n === 'Jordan (sample)');
    p.leaving = SSApp.addDays(SSApp.isoDay(new Date()), 3);
    SSAccess.leftSweep();
  });
  await go('#/access/leave-jordan');
  const card = page.locator('#acc-leave-jordan');
  ok((await card.locator('details.hasbox[open]').count()) === 1 && /may have a key or the door code/.test(await card.innerText()), 'for a manager, "What does Jordan have?" is open and asks');
  await card.locator('button[aria-label="A store key: yes"]').click();
  await page.waitForTimeout(250);
  await page.locator('#acc-leave-jordan button[aria-label="The door code: yes"]').click();
  await page.waitForTimeout(250);
  let st = await page.evaluate(() => {
    const x = SSApp.state().handmoney[SSApp.state().site].access,
      L = x.leaving.find(l => l.who === 'Jordan');
    return {
      steps: L.steps.map(s => s.t),
      key: (x.items.find(i => i.kind === 'key') || {}).holders || [],
      code: (x.items.find(i => i.name === 'Store door code') || {}).holders || [],
      json: JSON.stringify(x),
    };
  });
  ok(st.key.includes('Jordan') && st.code.includes('Jordan'), 'Yes puts them on the keys list');
  ok(st.steps.some(s => /Get their .*key.* back/.test(s)) && st.steps.some(s => /Change the store door code/.test(s)), 'and adds "get keys back" and "change the door code"');
  ok(!st.steps.some(s => /Did they know a door/.test(s)), 'the plain code question goes once answered');
  await page.locator('#acc-leave-jordan button[aria-label="A store key: no"]').click();
  await page.waitForTimeout(250);
  st = await page.evaluate(() => {
    const x = SSApp.state().handmoney[SSApp.state().site].access;
    return { steps: x.leaving.find(l => l.who === 'Jordan').steps.map(s => s.t), key: (x.items.find(i => i.kind === 'key') || {}).holders || [] };
  });
  ok(!st.key.includes('Jordan') && !st.steps.some(s => /Get their .*key/.test(s)), 'No takes the key and its step back');
  await shot('w3-access-has');
  await page.evaluate(() => {
    const st = SSApp.state(),
      p = st.shifts.team[st.site].find(x => x.n === 'Jordan (sample)');
    delete p.leaving;
  });

  // ---------- C. covered days, next day, first day ----------
  await page.evaluate(([t, e]) => {
    const st = SSApp.state();
    st.shifts.sched[st.site] = st.shifts.sched[st.site].filter(x => x.date < t || x.date > e);
    SSApp.save();
  }, [T, wkEnd]);
  await go('#/schedule');
  t = await text();
  ok(/Nobody yet: /.test(t), 'the week says which days have nobody yet');
  await page.evaluate(t => {
    const f = [...document.querySelectorAll('main form')].find(x => x.querySelector('select[name=who]'));
    f.querySelectorAll('input[name=rep]').forEach(b => (b.checked = b.value === t));
    f.querySelector('select[name=who]').value = 'Alex (sample)';
    // w34 (a09): after a save the times start empty, so type them
    const s = f.querySelector('input[name=start]'), e = f.querySelector('input[name=end]');
    if (s && !s.value) s.value = '09:00';
    if (e && !e.value) e.value = '17:00';
  }, T);
  await page.click('main form button[type=submit]:has-text("Save shift")');
  await page.waitForTimeout(400);
  const nextPick = await page.evaluate(() => [[...document.querySelectorAll('main input[name=rep]:checked')].map(b => b.value).join(','), document.querySelector('main select[name=who]').value]);
  // anchor 9 (a08, a09): Day moving on with Who kept saved an extra shift by accident. w23 (a09): the day boxes clear too
  // w25 (a09): Who stays as picked; the day boxes clear so a second tap adds nothing
  ok(nextPick[0] === '', 'after adding a shift the day boxes are cleared (Who stays: ' + nextPick[1] + ')');
  await page.evaluate(([t, e]) => {
    const st = SSApp.state();
    for (let d = t; d <= e; d = SSApp.addDays(d, 1))
      st.shifts.sched[st.site].push({ id: 'cv' + d, date: d, start: '10:00', end: '15:00', who: 'Alex (sample)' });
    SSApp.save();
  }, [T, wkEnd]);
  await go('#/schedule');
  t = await text();
  ok(/All \d open days covered|All 7 days covered|Every day left this week is covered/.test(t), 'with every day filled it says so');
  await shot('w3-schedule');
  await go('#/team');
  const firstDay = await iso(5);
  await page.evaluate(d => {
    const f = [...document.querySelectorAll('main form')].find(x => x.querySelector('input[name=pin]'));
    f.querySelector('input[name=n]').value = 'Casey (sample)';
    f.querySelector('input[name=start]').value = d;
    f.querySelector('input[name=pin]').value = '3579';
  }, firstDay);
  await page.click('main button:has-text("Add to team")');
  await page.waitForTimeout(600);
  const casey = await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].find(p => p.n === 'Casey (sample)'));
  ok(casey && casey.start === firstDay, 'Add someone keeps an optional first day');
  ok(/First day /.test(await page.locator('main .item', { hasText: 'Casey (sample)' }).first().innerText()), 'and their row shows it');

  // ---------- D. out sick and time off ----------
  await go('#/schedule');
  await page.locator('main .item', { hasText: 'Alex (sample)' }).filter({ hasText: '10am to 3pm' }).last().locator('button.outoff').click();
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].some(s => s.out && s.out.why === 'off' && s.out.who === 'Alex (sample)')), '"Time off" on a shift keeps who and why');
  const yest = await iso(-1);
  await go('#/timesheets');
  await page.click('main .awaycard summary');
  await page.selectOption('main .awayform select[name=who]', 'Alex (sample)');
  await page.fill('main .awayform input[name=date]', yest);
  await page.selectOption('main .awayform select[name=why]', 'sick');
  await page.click('main .awayform button:has-text("Save")');
  await page.waitForTimeout(500);
  const rec = await page.evaluate(() => SSApp.state().shifts.away[SSApp.state().site]);
  // Wave 9 (zv329 #1): "Time off" on the shift above is kept as its own record too, so look for the sick one
  const sick = rec.filter(r => r.why === 'sick');
  ok(sick.length === 1 && sick[0].date === yest && !('hours' in sick[0]), 'a past sick day is saved, with no paid hours unless given');
  t = await page.locator('main .awaycard').innerText();
  ok(/Alex \(sample\): .*Sick/.test(t), 'Timesheets lists it per person (' + t.replace(/\n/g, ' / ').slice(0, 120) + ')');
  // paid hours show when given
  await page.evaluate(() => {
    SSApp.state().shifts.away[SSApp.state().site].find(r => r.why === 'sick').hours = 5;
  });
  await go('#/timesheets');
  t = await page.locator('main .awaycard').innerText();
  ok(/5 h paid/.test(t), 'paid sick hours show when the store records them');
  await shot('w3-timesheets');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
