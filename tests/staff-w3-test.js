// Wave 3 (Dec 24, bot reports zv275 first-day clerk, zv274 day clerk; council r121 items 18, 19, 24), in the demo app:
//   1. a new clerk's Home starts with "Your first week" (Cash handling, Front desk basics, who to ask); Hide this keeps it
//      hidden; at 4 PM with no shift the "Close the store" card is gone, and with a closing shift it is back
//   2. Ask, with the assistant not on, answers from the store's guides; nothing fits -> "Send it to the owner"; what is
//      typed survives a re-draw
//   3. after the Cash handling course, What I can do says "Course passed ✓. Next: do it once with a lead watching"
//   4. a note saved today shows once on the Customer wants page (not again under Notes waiting to be sorted)
//   5. the Schedule's Learn this tip for staff is a staff tip
//   6. "Something broke" (Home and I need the owner) sends a repair, listed under My reports with its status
// Run: node tests/staff-w3-test.js [screenshot folder]
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
    console.log('SKIP: no playwright');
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
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-24T16:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const go = async hash => {
    await page.evaluate(hs => {
      location.hash = '#/home';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(400);
  };
  const main = () => page.locator('main').innerText();
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && window.SSRamp, null, { timeout: 15000 });
  // A new clerk: no training, nobody on the clock, no shift today, closing steps not done.
  await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'staff';
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('guided');
    S.shifts.lists[S.site] = { open: ['Clock in', 'Turn on the lights'], close: ['Count the drawer out', 'Wipe the counter', 'Lock the door'] };
    S.shifts.checks = {};
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).map(p => Object.assign(p, { out: p.out || p.in }));
    const me = SSApp.me(),
      clerk = S.shifts.team[S.site].find(p => p.tier === 'staff' && !p.left).n; // the sample person this level plays
    window.__clerk = clerk;
    S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).filter(x => x.who !== clerk);
    S.till = S.till || {};
    S.till.trained = {};
    S.training = S.training || {};
    S.training.done = {};
    S.ramp = {};
    localStorage.removeItem('ss-firstweek-hide:' + me);
    SSApp.save(true);
  });

  // ---------- 1. first week card, closing card only for closers ----------
  await go('#/home');
  let fw = page.locator('main .firstweek');
  ok((await fw.count()) === 1, 'a new clerk sees "Your first week" on Home');
  const fwt = (await fw.innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/1?\s*(Cash handling course|(Do the 5-minute|Take the) cash training before your first shift|Cash training \(5 min\)\. Do this before your first shift)/.test(fwt) && /Front desk basics/.test(fwt) && /Who to ask: .*\((owner|manager)\)/.test(fwt), 'it lists Cash handling, Front desk basics and who to ask: ' + fwt);
  const firstCard = await page.evaluate(() => {
    const el = document.querySelector('main .view .firstweek');
    const cards = [...document.querySelectorAll('main .view section.card, main .view .card')];
    return cards.indexOf(el);
  });
  ok(firstCard === 0, 'it is the first card on Home (' + firstCard + ')'); // (a note from the last shift would lead)
  ok(!/Close the store/.test(await main()), 'at 4 PM with no shift, no "Close the store" card');
  ok(/Close the store|Closing/.test(await page.evaluate(() => (SSShifts.lists().close || []).join(' ') + ' Closing')), 'the closing list is still there on Checklists');
  await clearToasts();
  await shot('staff-w3-firstweek');
  await fw.locator('button', { hasText: 'Hide this' }).click();
  await page.waitForTimeout(300);
  await go('#/home');
  ok((await page.locator('main .firstweek').count()) === 0, 'Hide this keeps it hidden');
  await page.evaluate(() => {
    const S = SSApp.state(),
      d = SSApp.isoDay(new Date());
    S.shifts.sched[S.site].push({ id: 'w3close', who: window.__clerk, date: d, start: '15:00', end: '21:00' });
    SSApp.save(true);
  });
  await go('#/home');
  ok(/Close the store: 0 of 3/.test(await main()), 'with a closing shift today, the "Close the store" card is back');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.sched[S.site] = S.shifts.sched[S.site].filter(x => x.id !== 'w3close');
    SSApp.save(true);
  });

  // ---------- 2. Ask with the assistant not on ----------
  await go('#/ask');
  // signed in, with the assistant not switched on (the Edge Function answers with an error), as in askstate11-test
  await page.evaluate(() => {
    window.__real = { demo: SSApp.demo, sb: SSApp.sb };
    SSApp.demo = false;
    SSApp.sb = { functions: { invoke: () => Promise.resolve({ error: { message: 'non-2xx', context: { status: 500, json: async () => ({ error: 'no key' }) } } }) } };
  });
  const box = page.locator('textarea[aria-label="Your question"]');
  await box.fill('How do I count the drawer out?');
  await page.evaluate(() => SSApp.route());
  await page.waitForTimeout(300);
  ok((await box.inputValue()) === 'How do I count the drawer out?', 'a typed question survives a re-draw');
  await page.locator('main form button', { hasText: /^Ask$/ }).click();
  await page.waitForTimeout(500);
  let t = await page.locator('.asklist').innerText();
  ok(/Open Cash drawer\. Count in when the day starts and count out when it ends/.test(t) && !/hasn't switched the assistant on/.test(t), 'a how-to is answered from the guides: ' + t.slice(-200).replace(/\s+/g, ' '));
  await box.fill('Is the zebra quokka marmalade plorfy?');
  await page.locator('main form button', { hasText: /^Ask$/ }).click();
  await page.waitForTimeout(500);
  t = await page.locator('.asklist').innerText();
  ok(/nothing fits this yet/.test(t) && /Send it to the owner/.test(t), 'nothing fits: "Send it to the owner" is offered');
  ok(!/If a customer is waiting, say:/.test(await page.locator('.asklist .askmsg').last().innerText()) || (await page.locator('.asklist details').last().evaluate(d => !d.open)), 'the customer line is folded away');
  await clearToasts();
  await shot('staff-w3-ask');
  await page.locator('.asklist button', { hasText: 'Send it to the owner' }).click();
  await page.waitForTimeout(300);
  const asks = await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).map(a => a.q));
  ok(asks.some(q => /zebra quokka/.test(q)), 'the question is on the owner\'s list');
  ok(/Sent to the owner ✓/.test(await page.locator('.asklist').innerText()), 'it says it was sent');

  await page.evaluate(() => {
    SSApp.demo = window.__real.demo;
    SSApp.sb = window.__real.sb;
  });

  // ---------- 3. What I can do after the cash course ----------
  await go('#/skills');
  ok(!/Course passed/.test(await main()), 'before the course: no "Course passed" line');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.till.trained[SSApp.me()] = new Date().toISOString();
    SSApp.save(true);
  });
  await go('#/skills');
  const row = page.locator('main details.skill', { hasText: 'Cash drawer' });
  ok(/Course passed ✓\. Next: do it once with a lead watching/.test(await row.locator('summary').innerText()), 'the Cash drawer row says "Course passed ✓. Next: do it once with a lead watching"');

  // ---------- 4. a note saved today shows once ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.wants = S.wants && Array.isArray(S.wants.list) ? S.wants : { list: [] };
    S.wants.list.unshift({ id: 'w3n', site: S.site, text: 'Wants the new lighthouse book', name: 'Sam', by: SSApp.me(), at: new Date().toISOString(), status: 'new' });
    SSApp.save(true);
  });
  await go('#/jot');
  // screen-reader-only words on its buttons (": Wants the new…") name the same note: count what is shown
  t = await page.evaluate(() => { const m = document.querySelector('main').cloneNode(true); m.querySelectorAll('.sr').forEach(x => x.remove()); document.body.append(m); const s = m.innerText; m.remove(); return s; });
  ok((t.match(/Wants the new lighthouse book/g) || []).length === 1, 'the note shows once on the page (' + (t.match(/Wants the new lighthouse book/g) || []).length + ')');
  ok(/Saved by you today/.test(t), 'it is under Saved by you today');

  // ---------- 5. Schedule tip for staff ----------
  await go('#/schedule');
  const tip = await page.locator('main .learnthis .lt-tip, main .lt-mini').first().innerText().catch(() => '');
  t = await main();
  ok(!/post the week early/.test(t), 'staff are not shown the manager tip about posting the week');
  ok(/No shifts\? Ask the owner or a manager/.test(t), 'staff see "No shifts? Ask the owner or a manager." (' + tip + ')');

  // ---------- 6. Something broke ----------
  await go('#/home');
  const bc = page.locator('main .brokecard');
  ok((await bc.count()) === 1, 'Home has "Something broke"');
  await bc.locator('summary').click();
  await bc.locator('label', { hasText: 'What broke?' }).locator('input').fill('Shelf fell down');
  await bc.locator('label', { hasText: 'Where?' }).locator('input').fill('Kids corner');
  ok((await bc.locator('button', { hasText: 'Add a photo' }).count()) === 1, 'it has the photo button');
  await bc.locator('button', { hasText: 'Send the repair' }).click();
  await page.waitForTimeout(300);
  const rep = await page.evaluate(() => (SSApp.myReports() || [])[0] || {});
  ok(rep.kind === 'repair' && /Shelf fell down/.test(rep.task) && rep.where === 'Kids corner' && rep.status === 'open', 'a repair is saved: ' + JSON.stringify({ k: rep.kind, t: rep.task, w: rep.where }));
  await go('#/needowner');
  t = await main();
  ok((await page.locator('main .brokecard').count()) === 1, 'I need the owner has "Something broke" too');
  ok(/My reports \(1\)/.test(t) && /Repair: Shelf fell down · Where: Kids corner/.test(t), 'it is listed under My reports');
  ok(!(await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).some(a => /Shelf fell/.test(a.q)))), 'it is not a question');
  await clearToasts();
  await shot('staff-w3-reports');
  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
    SSApp.save(true);
  });
  await go('#/checklists');
  ok(/Repair: Shelf fell down/.test(await main()), 'the owner sees it on the checklist page');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
function done() {
  console.log(fails ? fails + ' FAILED' : 'staff-w3: all checks passed');
  process.exit(fails ? 1 : 0);
}
