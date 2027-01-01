// Pass 9 (p20: a clerk at an author night's door with bad signal). Signed in as a Front desk login against a stand-in
// server, clock pinned to Fri Jan 1 2027, 6 PM UTC (CI is UTC):
//   A. logged before the end, the event stays open on the day: "Logged: 8 came. Change it", Here ticks and walk-ins
//   B. Event sign-ups still lists it ("Logged: 8 came (change it)"); someone who doesn't run it can open it and tick Here
//   C. Ask the app still sees today's logged event
//   D. Today: the event's name in "Today at the store" links to it; the phone's counter row leads with it
//   E. no signal: the waiting list says "Event sign-ups: 2 Here ticks, 1 walk-in"; a toast after that says it waits
//   F. Try now with no signal says so and starts no send
//   G. "Changes from earlier" (after reopening with changes waiting) opens to say where they are
//   H. signal back (the browser never says "online"): sent within a few seconds, no second Try now
// Run: node tests/door-p9-test.js [screenshot folder]
const T = require('./helpers-signedin.js');
const path = require('path');
const OUT = process.argv[2] || '';
const TEAM = { main: [{ id: 'o1', n: 'Olive', tier: 'owner' }, { id: 'k1', n: 'Kayla', tier: 'staff' }, { id: 'r1', n: 'Rob', tier: 'staff' }] };
const EVENT = () => ({
  id: 'ev1',
  site: 'main',
  plan: true,
  kind: 'author',
  title: 'Author night',
  date: '2027-01-01',
  start: '17:30',
  end: '20:00',
  run: 'Kayla',
  signups: [
    { id: 's1', n: 'Dana Fisk', qty: 2 },
    { id: 's2', n: 'Priya Shah', qty: 3 },
    { id: 's3', n: 'Lee Park', qty: 1 },
  ],
});
(async () => {
  const db = {
    roles: { 'kayla@t.local': 'staff', 'rob@t.local': 'staff' },
    docs: {
      setup: { version: 1, data: { main: { name: 'Pine Street Books', quick: { done: true }, type: 'bookstore' } } },
      shifts: { version: 1, data: { v: 1, team: TEAM, sched: { main: [] }, punches: { main: [] } } },
      events: { version: 1, data: [EVENT()] },
    },
    rpc: { my_name: (a, me) => ({ 'kayla@t.local': 'Kayla', 'rob@t.local': 'Rob' })[me.email] || null },
  };
  const t = await T.open(db),
    p = t.p;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.clock.install({ time: new Date('2027-01-01T18:00:00Z') });
  await p.clock.resume();
  T.ok(await t.start('kayla@t.local'), 'signed in as Front desk');
  const go = async hash => {
    await p.evaluate(x => {
      location.hash = x;
    }, hash);
    await p.waitForTimeout(900);
  };
  const main = () => p.locator('main').innerText();
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(x => x.textContent).join(' | '));
  const bar = () => p.evaluate(() => {
    const b = document.getElementById('netbar');
    return b && !b.hidden ? b.innerText : '';
  });
  const here = n => p.locator('main input[aria-label="' + n + ' is here"]');
  const walkIn = async (n, q) => {
    if (!(await p.locator('main form.evwalk').isVisible())) await p.locator('main details.evwalkins summary').click();
    await p.locator('main form.evwalk input[name="n"]').fill(n);
    await p.locator('main form.evwalk input[name="qty"]').fill(String(q));
    await p.locator('main form.evwalk button[type="submit"]').click();
    await p.waitForTimeout(400);
  };

  // A. logged before the end
  await go('#/signups/ev1');
  await p.locator('main form.evafter input[name="people"]').fill('8');
  await p.locator('main form.evafter button[type="submit"]').click();
  await p.waitForTimeout(700);
  let m = await main();
  T.ok((await p.evaluate(() => location.hash)) === '#/signups/ev1', 'A. logging on the day stays on the event');
  T.ok(/Logged: 8 came\.\s*Change it/.test(m), 'A. "Logged: 8 came. Change it" on the event');
  T.ok(/Late arrivals can still be ticked Here/.test(await toasts()), 'A. the toast says late arrivals can still be ticked');
  T.ok(m.indexOf('Sign-ups') < m.indexOf('How it went'), 'A. sign-ups come before the log on the day');
  await here('Lee Park').check();
  await walkIn('Marco', 2);
  await p.waitForTimeout(4000);
  let ev = db.docs.events.data[0];
  T.ok(ev.plan === false && ev.people === 8 && ev.signups[2].here === true && (ev.walk || []).length === 1, 'A. a late Here tick and a walk-in after the log reached the server');
  if (OUT) await p.screenshot({ path: path.join(OUT, 'door-p9-logged.png'), fullPage: false });

  // B. the list keeps it
  await go('#/signups');
  m = await main();
  T.ok(/Author night/.test(m) && /Logged: 8 came \(change it\)/.test(m) && !/No events planned/.test(m), 'B. Event sign-ups still lists it: ' + m.replace(/\s+/g, ' ').slice(0, 160));
  await p.evaluate(() => {
    SSApp.state().events[0].run = 'Rob';
  });
  await go('#/home');
  await go('#/signups');
  m = await main();
  T.ok(/Logged: 8 came ›/.test(m) && !/change it/.test(m), 'B. someone who does not run it: "Logged: 8 came", no change');
  await go('#/signups/ev1');
  m = await main();
  T.ok(/Logged: 8 came\.\s*Late arrivals can still be ticked Here\./.test(m) && (await here('Dana Fisk').count()) === 1 && !/How it went/.test(m), 'B. they can open it and tick Here, without the log');
  await p.evaluate(() => {
    SSApp.state().events[0].run = 'Kayla';
  });

  // C. Ask the app
  const a = await p.evaluate(() => ({ say: SSApp.eventAsk.say(), href: SSApp.eventAsk.href() }));
  T.ok(/Author night/.test(a.say) && /Logged: 8 came/.test(a.say) && a.href === '#/signups/ev1', 'C. Ask sees today\'s logged event: ' + a.say.slice(0, 80));

  // D. Today
  await go('#/home');
  const d = await p.evaluate(() => {
    const l = [...document.querySelectorAll('main .simplehead p a')].find(x => x.textContent === 'Author night'),
      r = document.querySelector('main .rushrow a');
    return { head: (document.querySelector('main .simplehead p') || {}).textContent || '', link: l ? l.getAttribute('href') : '', rush: r ? r.textContent + ' ' + r.getAttribute('href') : '' };
  });
  T.ok(/Today at the store: .*Author night/.test(d.head) && d.link === '#/signups/ev1', 'D. the header\'s event name links to it: ' + d.head + ' → ' + d.link);
  T.ok(/Author night #\/signups\/ev1/.test(d.rush), 'D. the counter row leads with tonight\'s event: ' + d.rush);
  if (OUT) await p.screenshot({ path: path.join(OUT, 'door-p9-today.png'), fullPage: false });

  // E. no signal (the browser still says online)
  await go('#/signups/ev1');
  db.mode = 'net';
  await here('Dana Fisk').check();
  await p.waitForTimeout(600);
  await here('Priya Shah').check();
  await p.waitForTimeout(11000);
  await p.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(x => x.remove()));
  await walkIn('Jo', 1);
  const tw = await toasts();
  T.ok(/Walk-in added: Jo\. Saved on this phone\. Sends when the signal is back\./.test(tw), 'E. the walk-in toast says it waits: ' + tw.slice(0, 100));
  await p.waitForTimeout(1500);
  await p.locator('#netbar button', { hasText: 'See them' }).click();
  let b = await bar();
  T.ok(/Event sign-ups: 2 Here ticks, 1 walk-in/.test(b), 'E. the waiting list counts them: ' + b.replace(/\s+/g, ' ').slice(0, 200));
  T.ok(!/Priya|Dana|Jo\b/.test(b), 'E. no names in the waiting list');

  // F. Try now with no signal
  const pushes = () => p.evaluate(() => window.__pushes || 0);
  await p.evaluate(() => {
    const s = SSApp.sync,
      f = s.push;
    s.push = (...x) => ((window.__pushes = (window.__pushes || 0) + 1), f(...x));
  });
  await p.locator('#netbar button', { hasText: 'Try now' }).click();
  await p.waitForTimeout(800);
  b = await bar();
  T.ok(/No signal yet\. It sends by itself as soon as it is back\./.test(b) && (await pushes()) === 0, 'F. Try now says no signal and starts no send: ' + (await pushes()));

  // G. reopened with changes waiting: "Changes from earlier" opens
  // the pinned clock is ahead of the stand-in's sign-in times: give the kept sign-in an hour from the page's clock, so it
  // opens with no signal (a sign-in that ran out waits for the server: see the pass 9 report)
  await p.evaluate(() => {
    const k = Object.keys(localStorage).find(x => /-auth-token$/.test(x)),
      s = JSON.parse(localStorage.getItem(k));
    s.expires_at = Math.floor(Date.now() / 1000) + 3600;
    localStorage.setItem(k, JSON.stringify(s));
  });
  await p.reload();
  for (let i = 0; i < 40 && !(await p.evaluate(() => !!window.SSApp && !document.getElementById('app').hidden && !!SSApp.allLoaded && SSApp.allLoaded())); i++) await p.waitForTimeout(500);
  await go('#/signups/ev1');
  await here('Lee Park').uncheck();
  await p.waitForTimeout(11000);
  if (!/Hide/.test(await bar())) await p.locator('#netbar button', { hasText: 'See them' }).click();
  const early = p.locator('#netbar details.offearly');
  T.ok((await early.count()) === 1, 'G. "Changes from earlier" is a fold');
  if (await early.count()) {
    await early.locator('summary').click();
    const e = await early.innerText();
    T.ok(/Changes from earlier \(\d+\)/.test(e) && /Waiting to send from: .*Events/.test(e), 'G. it opens to say where: ' + e.replace(/\s+/g, ' '));
  }
  if (OUT) await p.screenshot({ path: path.join(OUT, 'door-p9-waiting.png'), fullPage: false });

  // H. signal back, no "online" event
  db.mode = 'ok';
  const t0 = Date.now();
  let sent = false;
  while (Date.now() - t0 < 12000 && !sent) {
    await p.waitForTimeout(500);
    ev = db.docs.events.data[0];
    sent = (ev.walk || []).some(w => w.n === 'Jo') && ev.signups[0].here === true && ev.signups[2].here === false;
  }
  T.ok(sent, 'H. sent by itself ' + Math.round((Date.now() - t0) / 1000) + ' s after the signal came back (under 12 s)');
  await p.waitForTimeout(1500);
  b = await bar();
  T.ok(!/Can.t reach|Still not sent/.test(b), 'H. the banner no longer says it can\'t reach the server: ' + b.slice(0, 60));

  T.ok(!t.errs.length, 'no page errors: ' + t.errs.join(' | ').slice(0, 200));
  await t.b.close();
  T.end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
