// Run: NODE_PATH=/opt/node-tools/node_modules node tests/teen-p18-test.js [screenshot folder]
// fixp18-teen (p41: a 16-year-old's first week). Demo app on a phone (390 wide), store time America/Chicago, clock pinned
// to Wed Jan 6 2027, 3:50 PM there (a school day). Store in Wisconsin, open 10 AM to 6 PM.
//   A. The rules (facts.js A.teenFacts): 14-15 and 16-17 in Wisconsin, federal-only words in Texas, "Checked Jan 2027"
//   B. Schedule reminders: meal break over 6 h, 8 h off after a shift past 11 PM (16-17), under-16 7 PM refusal stays
//   C. "Working at 16 or 17" card on My hours and My schedule for the teen only
//   D. Clock card: hours today to the minute, meal-break heads-up at 5 h, under-18 line in Break rules
//   E. Clock-out at 3:50 PM shows no closing list; at 5:10 PM it does, with "I'm not closing today"
//   F. Day by day, payday and the first-check line; G. an empty week with hours worked; staff why line
//   H. Ask: how late, jobs at 16, work permit, payday, who to ask (June and ask.js)
//   I. Training "Working at 14 to 17" for the teen, not for an adult clerk; J. alone needs the owner's OK; K. next lesson
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
};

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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', timezoneId: 'America/Chicago' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort()); // never the live database (*.supabase.co) or anything else
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-06T21:50:00Z') }); // Wed Jan 6, 3:50 PM in Chicago (CI is UTC)
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n').slice(0, 3).join(' '));
    }
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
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
  const ask = q =>
    page.evaluate(async q => {
      const r = await SSJune.answer(q);
      return { t: r.t || '', acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : (a[1] && a[1].href) || '']) };
    }, q);
  const kiosk = (on, who) =>
    page.evaluate(
      ([on, w]) => {
        const S = SSApp.state();
        if (on) {
          localStorage.setItem('shop-steady-kiosk', S.site);
          document.body.classList.add('kiosk');
          S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null;
        } else {
          localStorage.removeItem('shop-steady-kiosk');
          document.body.classList.remove('kiosk');
          S.kioskWho = null;
        }
        SSApp.save(true);
      },
      [on, who],
    );
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && SSApp.teenFacts, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(async () => {
    const S = SSApp.state(),
      site = S.site;
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    await SSApp.facts.set('business.state', 'WI');
    await SSApp.facts.set('hours.week', { mon: ['10:00', '18:00'], tue: ['10:00', '18:00'], wed: ['10:00', '18:00'], thu: ['10:00', '18:00'], fri: ['10:00', '18:00'], sat: ['10:00', '16:00'], sun: null });
    let st = S.shifts.team[site].filter(p => !p.left && !p.leaving && p.tier === 'staff');
    if (st.length < 3) S.shifts.team[site].push({ id: 'teen3', n: 'Jo (sample)', tier: 'staff' });
    st = S.shifts.team[site].filter(p => !p.left && !p.leaving && p.tier === 'staff');
    st[0].band = '16-17';
    delete st[0].under16;
    st[1].under16 = true;
    delete st[1].band;
    delete st[2].band;
    delete st[2].under16;
    if (SSApp.tillSeedDemo) SSApp.tillSeedDemo();
    st.forEach(p => {
      S.till.trained[p.n] = new Date().toISOString();
    });
    S.till.sites[site].sessions = [];
    S.shifts.punches[site] = [];
    S.shifts.sched[site] = [];
    SSApp.save(true);
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n, id3: st[2].id, n3: st[2].n };
  });
  const punches = () => page.evaluate(() => SSApp.state().shifts.punches[SSApp.state().site]);
  const setPunches = L =>
    page.evaluate(L => {
      const S = SSApp.state();
      S.shifts.punches[S.site] = L;
      SSApp.save(true);
    }, L);
  const ago = m => new Date(Date.parse('2027-01-06T21:50:00Z') - m * 6e4).toISOString();
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');

  // ---------- A. the rules ----------
  await step('A', async () => {
    const r = await page.evaluate(() => ({ o: SSApp.teenFacts('16-17'), y: SSApp.teenFacts('14-15') }));
    const o = r.o.hrs.join(' ') + ' ' + r.o.brk + ' ' + r.o.permit + ' ' + r.o.jobs.join(' ');
    ok(/No hour limits at 16 or 17/.test(o) && /school hours/.test(o) && /after 11 PM\? You need 8 hours off/.test(o) && /30-minute meal break/.test(o) && /No work permit needed/.test(o) && /baler or box compactor/.test(o), 'A. 16-17 in Wisconsin: no hour limits, school hours, 8 h after 11 PM, meal break, no permit, baler (' + flat(o).slice(0, 90) + ')');
    const y = r.y.hrs.join(' ') + ' ' + r.y.permit + ' ' + r.y.jobs.join(' ');
    ok(/7 AM and 7 PM \(9 PM from June 1 to Labor Day\)/.test(y) && /3 hours on a school day and 18 in a school week/.test(y) && /6 days a week/.test(y) && /need a work permit/.test(y) && /No ladders/.test(y), 'A. 14-15: 7 AM-7 PM, 3 h / 18 h, 6 days, permit, ladders');
    ok(/Checked Jan 2027/.test(r.o.checked) && /dwd\.wisconsin\.gov/.test(r.o.u), 'A. dated "Checked Jan 2027" with the DWD source');
    const tx = await page.evaluate(async () => {
      await SSApp.facts.set('business.state', 'Texas');
      const f = SSApp.teenFacts('16-17'),
        m = SSApp.teenMeal();
      await SSApp.facts.set('business.state', 'WI');
      return { t: f.hrs.join(' ') + ' ' + f.permit, brk: f.brk, m, u: f.u };
    });
    ok(/Federal law sets no hour limits/.test(tx.t) && /Texas/.test(tx.t) && !/Wisconsin/.test(tx.t) && !tx.brk && !tx.m && /dol\.gov/.test(tx.u), 'A. Texas: federal words only, the state named, no Wisconsin meal rule');
  });

  // ---------- B. schedule reminders ----------
  await step('B', async () => {
    const r = await page.evaluate(P => {
      const L = SSShifts.plan,
        S = SSApp.state(),
        t = L.person(P.n),
        y = L.person(P.n2),
        a = L.person(P.n3);
      const sh = (id, who, date, start, end) => ({ id, who, date, start, end });
      const meal = L.teenWarn(t, sh('x1', P.n, '2027-01-09', '10:00', '17:00'), []).join(' ');
      const shortOk = L.teenWarn(t, sh('x2', P.n, '2027-01-09', '10:00', '15:00'), []).length;
      const late = L.teenWarn(t, sh('x4', P.n, '2027-01-09', '06:00', '10:00'), [sh('x3', P.n, '2027-01-08', '17:00', '23:30')]).join(' ');
      const adult = L.teenWarn(a, sh('x5', P.n3, '2027-01-09', '10:00', '17:00'), []).length;
      const u16 = L.minorProblem(y, sh('x6', P.n2, '2027-01-06', '16:00', '20:00'), []);
      S.shifts.sched[S.site] = [sh('x1', P.n, '2027-01-09', '10:00', '17:00')];
      const say = L.teenSay(P.n, ['2027-01-09']);
      S.shifts.sched[S.site] = [];
      return { meal, shortOk, late, adult, u16, say };
    }, P);
    ok(/under 18: a shift over 6 hours needs a 30-minute meal break, free of work \(Wisconsin law\)/.test(r.meal) && r.shortOk === 0, 'B. over 6 h: meal-break reminder; 5 h: none (' + r.meal.slice(0, 60) + ')');
    ok(/works past 11 PM: 16 and 17 year olds need 8 hours off/.test(r.late), 'B. past 11 PM then 6 AM: 8 hours off reminder');
    ok(r.adult === 0, 'B. an adult gets no reminder');
    ok(/under 16: only between 7 AM and 7 PM/.test(r.u16), 'B. under 16 on a school day to 8 PM is still refused (' + r.u16 + ')');
    ok(/meal break/.test(r.say), 'B. the Save message part (teenSay) carries the reminder');
  });

  // ---------- C. the card ----------
  await step('C', async () => {
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/myhours', 'staff');
    const card = page.locator('main details.teencard');
    ok((await card.count()) === 1 && /Working at 16 or 17: your rules/.test(await card.locator('summary').innerText()), 'C. My hours: "Working at 16 or 17: your rules"');
    await card.locator('summary').click();
    const t = flat(await card.innerText());
    ok(/8 hours off/.test(t) && /30-minute meal break/.test(t) && /baler/.test(t) && /only with the owner's OK/.test(t) && /Checked Jan 2027/.test(t), 'C. the card says late nights, meal break, jobs, alone, checked date');
    await shot('teen-p18-c-card');
    await go('#/schedule', 'staff');
    ok((await page.locator('main details.teencard').count()) === 1, 'C. My schedule shows it too');
    await kiosk(true, { id: P.id3, n: P.n3 });
    await go('#/myhours', 'staff');
    ok((await page.locator('main details.teencard').count()) === 0, 'C. an adult clerk sees no card');
    await kiosk(true, { id: P.id2, n: P.n2 });
    await go('#/myhours', 'staff');
    ok(/Working at 14 or 15/.test(await page.locator('main details.teencard summary').innerText()), 'C. a 15-year-old sees "Working at 14 or 15"');
  });

  // ---------- D. clock card ----------
  await step('D', async () => {
    await setPunches([{ id: 'p18d', pid: P.id, who: P.n, in: ago(310), out: null, brk: 0, via: 'tablet', breaks: [] }]);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/kiosk', 'staff');
    const n = flat(await page.locator('main .mealnudge').innerText().catch(() => ''));
    ok(/worked 5 h 10 min in a row\. Under 18, take your 30-minute meal break before 6 hours/.test(n), 'D. 5 h 10 min in: meal-break heads-up (' + n.slice(0, 70) + ')');
    await shot('teen-p18-d-nudge');
    await setPunches([{ id: 'p18d', pid: P.id, who: P.n, in: ago(310), out: null, brk: 0, via: 'tablet', breaks: [{ s: ago(5), e: null }] }]);
    await go('#/kiosk', 'staff');
    ok((await page.locator('main .mealnudge').count()) === 0 && /Under 18: working more than 6 hours in a row/.test(await page.locator('main details.brkrules').textContent()), 'D. on break: no nudge, Break rules has the under-18 line');
    await setPunches([{ id: 'p18d', pid: P.id3, who: P.n3, in: ago(310), out: null, brk: 0, via: 'tablet', breaks: [] }]);
    await kiosk(true, { id: P.id3, n: P.n3 });
    await go('#/kiosk', 'staff');
    ok((await page.locator('main .mealnudge').count()) === 0, 'D. an adult gets no nudge');
    await kiosk(false);
    const card = await page.evaluate(P => {
      const S = SSApp.state();
      S.shifts.punches[S.site] = [{ id: 'p18d2', pid: P.id3, who: P.n3, in: new Date(Date.now() - 6 * 6e4).toISOString(), out: new Date().toISOString(), brk: 0, via: 'phone' }];
      SSApp.save(true);
      return true;
    }, P);
    await page.evaluate(() => {
      const S = SSApp.state(),
        me = S.shifts.team[S.site].find(p => SSApp.samePerson(p.n, SSShifts.meName()));
      if (me) S.shifts.punches[S.site] = [{ id: 'p18d3', pid: me.id, who: me.n, in: new Date(Date.now() - 6 * 6e4).toISOString(), out: new Date().toISOString(), brk: 0, via: 'phone' }];
      SSApp.save(true);
    });
    await go('#/clock', 'staff');
    const sub = flat(await page.locator('main .myclock').first().textContent().catch(() => ''));
    ok(card && !/\d\.\d h today/.test(sub) && (!sub || /6 min today/.test(sub)), 'D. hours today use the minute format ("6 min today", not "0.1 h today") (' + sub.slice(0, 60) + ')');
  });

  // ---------- E. clock-out: closing list only for the closer ----------
  await step('E', async () => {
    await setPunches([{ id: 'p18e', pid: P.id, who: P.n, in: ago(230), out: null, brk: 0, via: 'tablet', breaks: [] }]);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/kiosk', 'staff');
    await page.locator('main button[data-outfor="' + P.id + '"]').first().click();
    await page.waitForTimeout(500);
    let p = (await punches()).find(x => x.id === 'p18e');
    const t = await toasts();
    ok((await page.locator('.stepsask').count()) === 0 && !!p.out && !/closing checklist/.test(t), 'E. 3:50 PM, not the closer: clocked out with no closing list (' + flat(t).slice(0, 60) + ')');
    await page.clock.fastForward('01:20:00'); // 5:10 PM
    await page.evaluate(P => {
      const S = SSApp.state();
      S.shifts.punches[S.site] = [{ id: 'p18e2', pid: P.id, who: P.n, in: new Date(Date.now() - 4 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet', breaks: [] }];
      SSApp.save(true);
    }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/kiosk', 'staff');
    await page.locator('main button[data-outfor="' + P.id + '"]').first().click();
    await page.waitForTimeout(400);
    const box = page.locator('.stepsask');
    ok((await box.count()) === 1 && (await box.locator('button.notclosing').count()) === 1, 'E. 5:10 PM (within an hour of 6 PM): the closing list, with "I\'m not closing today"');
    await shot('teen-p18-e-steps');
    await box.locator('button.notclosing').click();
    await page.waitForTimeout(400);
    p = (await punches()).find(x => x.id === 'p18e2');
    ok(!!p.out && (await page.locator('.stepsask').count()) === 0, "E. \"I'm not closing today\" clocks out with no steps");
    await kiosk(false);
  });

  // ---------- F + G. day by day, payday, empty week ----------
  await step('F', async () => {
    const d = (day, h, m) => new Date(Date.UTC(2026, 11, day, h + 6, m)).toISOString(); // Chicago is UTC-6
    const e = (day, h, m) => new Date(Date.UTC(2027, 0, day, h + 6, m)).toISOString();
    await setPunches([
      { id: 'f1', pid: P.id, who: P.n, in: d(28, 15, 2), out: d(28, 19, 10), brk: 0, via: 'tablet' },
      { id: 'f2', pid: P.id, who: P.n, in: d(30, 15, 0), out: d(30, 18, 0), brk: 0, via: 'tablet' },
      { id: 'f3', pid: P.id, who: P.n, in: e(4, 15, 0), out: e(4, 19, 0), brk: 0, via: 'tablet' },
    ]);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.pay = S.pay || {};
      S.pay.period = { freq: 'biweekly', anchor: '2026-12-27', lag: 5, ok: true };
      SSApp.save(true);
    });
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/myhours', 'staff');
    const dd = page.locator('main details.daybyday');
    ok((await dd.count()) >= 2, 'F. Day by day on this week and last week');
    const last = flat(await dd.nth(1).textContent());
    ok(/Mon Dec 28: in 3:02 PM, out 7:10 PM · 4 h 8 min/.test(last) && /Wed Dec 30: in 3:00 PM, out 6:00 PM · 3 h/.test(last), 'F. each day: date, in, out, hours (' + last.slice(0, 90) + ')');
    const pl = flat(await page.locator('main .payline').first().textContent());
    ok(/Payday for these hours: Fri Jan 1[45]/.test(pl) || /Payday for these hours: \w+ Jan \d+/.test(pl), 'F. payday from the pay schedule (' + pl.slice(0, 60) + ')');
    ok(/first check will be less than hours x rate: taxes come out first \(Social Security and Medicare, 7\.65%/.test(pl), 'F. the first-check line');
    await shot('teen-p18-f-days');
    await go('#/schedule', 'staff');
    const card = flat(await page.locator('main').textContent());
    ok(/Nothing scheduled that week\. You worked 4 h/.test(card) && !/No shifts this week/.test(card), 'G. an empty week with hours: "Nothing scheduled that week. You worked 4 h"');
    const why = flat(await page.evaluate(() => SSApp.whyBlock('schedule').textContent));
    ok(/plan school/.test(why) && !/sell more/.test(why), 'G. staff why on Schedule is their own line (' + why.slice(0, 60) + ')');
    await kiosk(false);
    await go('#/home'); // the tablet's tap-in ends first
    await go('#/home', 'owner');
    const whyO = await page.evaluate(() => SSApp.whyBlock('schedule').textContent);
    ok(/steady schedule/i.test(whyO), 'G. the owner keeps the steady-schedule why');
  });

  // ---------- H. Ask ----------
  await step('H', async () => {
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/home', 'staff');
    let r = await ask('how late can I work on a school night');
    ok(/8 hours off/.test(r.t) && /school hours/.test(r.t) && /Checked Jan 2027/.test(r.t), 'H. "how late can I work": the 16-17 rule (' + flat(r.t).slice(0, 70) + ')');
    r = await ask("what jobs can't I do at 16");
    ok(/baler or box compactor/.test(r.t) && /1\. /.test(r.t) && /owner's OK/.test(r.t), 'H. "jobs at 16": numbered list with the baler');
    r = await ask('do I need a work permit');
    ok(/No work permit needed at 16 or 17/.test(r.t), 'H. "work permit": none at 16-17 in Wisconsin');
    r = await ask('when is payday');
    ok(/^(Next payday: \w+, \w+ \d+|Payday is today), for work from/.test(r.t) && r.acts.some(a => a[1] === '#/myhours'), 'H. "when is payday": from the pay schedule (' + flat(r.t).slice(0, 60) + ')');
    r = await ask("who do I ask if I'm not sure");
    ok(/^Ask /.test(r.t) && /I need the owner/.test(r.t) && !/switched on/.test(r.t), 'H. "who do I ask": the owner or manager, locally (' + flat(r.t).slice(0, 60) + ')');
    const b2 = await page.evaluate(() => (SSApp.askBasics('When is payday?') || {}).t || '');
    ok(/payday/i.test(b2), 'H. the Ask screen (ask.js) gets the same local answer');
    const none = await page.evaluate(() => SSApp.askBasics('how do I count the drawer'));
    ok(!none, 'H. other questions are left alone');
  });

  // ---------- I. training ----------
  await step('I', async () => {
    await go('#/training', 'staff');
    ok((await page.locator('main a[href="#/course/teen"]').count()) === 1, 'I. the teen sees "Working at 14 to 17" in Training');
    await go('#/course/teen', 'staff');
    const t = flat(await page.locator('main').textContent());
    ok(/8 hours off/.test(t) && /baler/.test(t), 'I. the lesson has her own age rules');
    await shot('teen-p18-i-course');
    await kiosk(true, { id: P.id3, n: P.n3 });
    await go('#/training', 'staff');
    ok((await page.locator('main a[href="#/course/teen"]').count()) === 0, 'I. an adult clerk does not see it');
    await kiosk(false);
    await go('#/training', 'manager');
    ok((await page.locator('main a[href="#/course/teen"]').count()) === 1, 'I. a manager sees it');
  });

  // ---------- J + K. alone needs the owner's OK; next lesson ----------
  await step('J', async () => {
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/checklists/open', 'staff');
    ok(/Under 18: open or close alone only with the owner's OK/.test(await page.locator('main').textContent()), 'J. Opening alone says it needs the owner\'s OK for a minor');
    await go('#/course/safety', 'staff');
    ok(/Under 18\? Work alone or lock up only with the owner's OK/.test(await page.locator('main').textContent()), 'J. the safety lesson says it too');
    await kiosk(false);
    await go('#/lesson/skills', 'staff');
    const nx = flat(await page.locator('main a.bas-next').innerText().catch(() => ''));
    ok(!/Reviews and your Google listing/.test(nx), 'K. staff next after What I can do is not the manager lesson (' + nx + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
