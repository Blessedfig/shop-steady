// Dec 27 anchor 4 playtests (a05, a07, a09): manager and owner trust.
//   1. Missed clock-outs: "Check these" at the top of Timesheets (open from an earlier day, over 12 h, an hour or more
//      after closing) with Fix times; a line in Today's Needs you (manager and owner); Ask "forgot to clock out"
//   3. Recent changes names an estimated tax payment and sales tax periods marked paid; "I paid it" keeps its time
//   4. Removing a shift on the Schedule says "Removed" with Undo
//   5. Team leaves off "No clock-in from their phone yet" for someone Timesheets shows clocking in on their own phone
//   6. Money > Last month: Download <month> (.csv) for the accountant
// Run: node tests/mgr-w15-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1, acceptDownloads: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-26T20:40:00') }); // a Saturday; the workweek began Sun Dec 20
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 800); };
  const main = () => page.locator('main').innerText();
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(), T = S.shifts.team[S.site];
    const sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
    const at = s => new Date(s).toISOString();
    // closes at 6 PM every day (store hours)
    const wk = {}; ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].forEach(k => { wk[k] = ['10:00', '18:00']; });
    S.handbook = S.handbook || {}; S.handbook[S.site] = Object.assign(S.handbook[S.site] || {}, { hours: wk });
    if (SSApp.facts && SSApp.facts.get && SSApp.facts.get('hours.week')) SSApp.facts.set('hours.week', wk).catch(() => {});
    S.shifts.punches[S.site] = [
      // Sam forgot to clock out last Saturday (last week, so not in this week's list)
      { id: 'w15open', pid: sam.id, who: sam.n, in: at('2026-12-19T12:00:00'), out: null, brk: 0, via: 'tablet' },
      // Alex: 13.5 h on Tuesday, and out at 7:30 PM on Wednesday (store closes at 6)
      { id: 'w15long', pid: alex.id, who: alex.n, in: at('2026-12-22T08:00:00'), out: at('2026-12-22T21:30:00'), brk: 0, via: 'tablet' },
      { id: 'w15late', pid: alex.id, who: alex.n, in: at('2026-12-23T12:00:00'), out: at('2026-12-23T19:30:00'), brk: 0, via: 'phone' },
      // a normal day: never flagged
      { id: 'w15ok', pid: alex.id, who: alex.n, in: at('2026-12-24T10:00:00'), out: at('2026-12-24T17:00:00'), brk: 0, via: 'tablet' },
    ];
    SSApp.save(true); });

  // ---------- 1. Check these ----------
  await go('manager', '#/timesheets', 1200);
  const cc = page.locator('main .clockcheck');
  const cct = await cc.count() ? await cc.innerText() : '';
  ok(/^Check these:/.test(cct) && /Sam: No clock-out \(Dec 19/.test(cct), 'Timesheets: "Check these" names Sam\'s open clock-in from last week (' + cct.replace(/\s+/g, ' ') + ')');
  ok(/Alex: Long: 13\.5 h \(Dec 22/.test(cct), 'and Alex\'s 13.5 h day');
  ok(/Alex: Clocked out 1\.5 h after closing \(Dec 23/.test(cct), 'and Alex out 1.5 h after closing');
  ok(!/Dec 24/.test(cct), 'a normal day is not on it');
  const order = await page.evaluate(() => { const v = document.querySelector('main .view') || document.querySelector('main'), a = v.querySelector('.clockcheck'), t = v.querySelector('table'); return !!a && !!t && !!(a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); });
  ok(order, 'it sits above the hours table');
  ok(await page.locator('main .tsflags').count() === 0 || !/Alex: Long/.test(await page.locator('main .tsflags').innerText()), 'not listed twice in "Check these before payroll"');
  await shot('mgr-w15-check');
  // Today > Needs you, manager and owner
  for (const t of ['manager', 'owner']) {
    await go(t, '#/home', 1000);
    const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t + ' > ' + x.href));
    ok(needs.some(x => /^3 clock times to check \(missed clock-outs or long shifts\)\. Fix .+'s first > #\/timesheets\/fix\./.test(x)), t + ': Needs you has "3 clock times to check" to Timesheets');
  }
  ok(await page.evaluate(() => { SSApp.state().tier = 'staff'; const n = SSAreas.needsList().filter(x => /clock times/.test(x.t)).length; SSApp.state().tier = 'owner'; return n; }) === 0, 'staff: not on their list');
  // Fix times opens that clock-in in its own week
  await go('manager', '#/timesheets', 1200);
  await page.locator('main .clockcheck li', { hasText: 'Sam' }).locator('button', { hasText: 'Fix times' }).click(); await page.waitForTimeout(900);
  const it = page.locator('main [data-pu="w15open"]');
  ok(await it.count() === 1 && await it.locator('details').first().evaluate(d => d.open), 'Fix times goes to the week of Dec 13 with Sam\'s clock-in open (' + (await page.locator('main .ts-top .row b').first().innerText()) + ')');
  await it.locator('input[name="out"]').fill('2026-12-19T17:00');
  await it.locator('input[name="why"]').fill('Forgot to clock out; left at 5 PM');
  await it.locator('button', { hasText: 'Save the fix' }).click(); await page.waitForTimeout(900);
  ok(!/Sam: No clock-out/.test(await page.locator('main').innerText()) && await page.evaluate(() => SSApp.clockChecks().length) === 2, 'after the fix (with a reason) Sam is off the list');
  ok(await page.evaluate(() => { const p = SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w15open'); return !!p.out && p.edits.length === 1 && /Forgot/.test(p.edits[0].why); }), 'the fix keeps the reason and the first times');
  // a fixed long day is not asked about again
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.punches[S.site].find(x => x.id === 'w15long'); p.edits = [{ at: new Date().toISOString(), by: 'Owner', was: { in: p.in, out: p.out }, why: 'Inventory day' }]; SSApp.save(true); });
  ok(await page.evaluate(() => SSApp.clockChecks().map(x => x.p.id).join()) === 'w15late', 'a long day already fixed (with a reason) is not asked again');
  await go('manager', '#/home', 900);
  const one = await page.evaluate(() => SSAreas.needsList().map(x => x.t).find(t => /Alex/.test(t)) || '');
  ok(/^Alex: clocked out 1\.5 h after closing on Wed Dec 23\. Fix it$/.test(one), 'one left: Needs you names it (' + one + ')');
  // Ask
  const ask = (tier, q) => page.evaluate(([t, q]) => { SSApp.state().tier = t; const l = SSApp.askLocal(q); return l ? [l.href, l.t, l.say()] : null; }, [tier, q]);
  for (const q of ['Sam forgot to clock out yesterday', 'missed clock out', 'Someone forgot to clock out']) {
    const a = await ask('manager', q);
    ok(a && a[0] === '#/timesheets' && /Fix times/.test(a[2]), 'Ask (manager) "' + q + '": Timesheets, Fix times');
  }
  const st = await ask('staff', 'I forgot to clock out');
  ok(st && st[0] === '#/clock' && /Tell the owner or a manager/.test(st[2]), 'Ask (staff) "I forgot to clock out": tell the owner or a manager');
  ok((await ask('manager', 'how do I clock out')) === null || (await ask('manager', 'how do I clock out'))[0] !== '#/timesheets', '"how do I clock out" is not sent to Timesheets');

  // ---------- 4. remove a shift: Removed. Undo ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.sched[S.site] = [{ id: 'w15sh', date: '2026-12-28', who: 'Sam (sample)', start: '10:00', end: '14:00' }]; SSApp.save(true); });
  await go('manager', '#/schedule', 1000);
  const nextWk = page.locator('main button[aria-label="Next week"]').first();
  if (!await page.locator('main .item', { hasText: 'Sam (sample)' }).count() && await nextWk.count()) { await nextWk.click(); await page.waitForTimeout(600); }
  const row = page.locator('main .item', { hasText: 'Sam (sample)' }).filter({ has: page.locator('button', { hasText: /^Remove( Sam's shift)?$/ }) }).first();
  ok(await row.count() === 1, 'the shift is on the Schedule');
  await row.locator('button', { hasText: /^Remove( Sam's shift)?$/ }).click(); await page.waitForTimeout(500);
  const toastT = await page.locator('#toasttray .toast').last().innerText().catch(() => '');
  ok(/^Removed the shift for Sam 10am to 2pm on .+\.\s+Undo$/.test(toastT.trim()), 'Remove says "Removed the shift ... Undo" (' + toastT.replace(/\s+/g, ' ') + ')');
  ok(await page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].length) === 0, 'the shift is gone');
  await page.locator('#toasttray .toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].some(s => s.id === 'w15sh')), 'Undo puts it back');

  // ---------- 5. Team: own-phone clock-in counts ----------
  await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site]; S.pay = S.pay || {}; S.pay.people = S.pay.people || {};
    [['Alex (sample)', 'alex@test.local'], ['Sam (sample)', 'sam@test.local']].forEach(([n, em]) => { const p = T.find(x => x.n === n); S.pay.people[p.id] = Object.assign(S.pay.people[p.id] || {}, { email: em }); });
    SSApp.save(true); });
  await go('owner', '#/team', 1200);
  const inv = await page.locator('main .inviteagain').count();
  const alexHas = await page.evaluate(() => [...document.querySelectorAll('main .inviteagain')].some(x => /Alex/.test((x.closest('.item, .card, li, details') || x).innerText)));
  ok(inv >= 1 && !alexHas, 'Team: Alex (a clock-in on their own phone) has no "No clock-in from their phone yet"; Sam (none) still does (' + inv + ')');

  // ---------- 3. change log names ----------
  const names = await page.evaluate(() => { const S = SSApp.state(), at = new Date().toISOString();
    S.payroll = S.payroll || {}; S.payroll.est = [{ id: 'e1', y: 2026, q: 'Q4', date: '2026-12-26', amt: 500, at }];
    S.duties = S.duties || {}; S.duties[S.site] = Object.assign(S.duties[S.site] || {}, { stPaid: [{ id: 's1', from: '2026-01-01', to: '2026-04-01', amt: 10, at }] });
    const W = SSApp.changeWords; return W && W.moneyName ? [W.moneyName({ tbl: 'app_docs', ref: 'payroll', at }), W.moneyName({ tbl: 'app_docs', ref: 'duties', at })] : []; });
  ok(names[0] === 'Estimated income tax payment recorded: $500' && names[1] === 'Sales tax periods marked paid', 'Recent changes: "' + names.join('", "') + '"');
  const bk = fs.readFileSync(path.join(ROOT, 'app/books.js'), 'utf8');
  ok(/const r = \{\s*id: uid\(\),\s*y: x\(\)\.y,\s*q: 'Q' \+ x\(\)\.q,\s*to: to\.value,\s*date: day\.value,\s*amt: v,\s*at: new Date\(\)\.toISOString\(\),?\s*\};/.test(bk), '"I paid it" on the estimated tax block keeps when it was saved');

  // ---------- 6. month export ----------
  await go('owner', '#/money', 1500);
  await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1500);
  const mb = page.locator('main .thismonth button.monthcsv');
  ok(await mb.count() === 1 && /^Download November \(\.csv\)$/.test(await mb.innerText()), 'Money > Last month: "Download November (.csv)"');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), mb.click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/^month-2026-11-main\.csv$/.test(dl.suggestedFilename()), 'file name ' + dl.suggestedFilename());
  const cells = await page.evaluate(() => ['-12.00', '-5', '=1+1', '-1+2', '@x'].map(SSApp.csvCell));
  ok(cells.join('|') === "-12.00|-5|'=1+1|'-1+2|'@x", 'CSV: plain negative numbers stay numbers; formulas are still made harmless (' + cells.join('|') + ')');
  ok(/Sales after discounts, before sales tax/.test(csv) && /Sales tax,Collected/.test(csv) && /Spending,/.test(csv) && /Pay,"?From the time clock/.test(csv), 'it has sales, sales tax, spending by kind and pay');
  ok(/^"?Date"?,"?Paid to"?/m.test(csv) && /2026-11-\d\d/.test(csv) && !/2026-10-\d\d|2026-12-\d\d/.test(csv.split('\n').slice(3).join('\n')), 'then each November expense, and only November');
  await page.locator('main .thismonth .seg button', { hasText: 'This month' }).click(); await page.waitForTimeout(1200);
  ok(await page.locator('main .thismonth button.monthcsv').count() === 0, 'not on This month');
  await go('manager', '#/money', 1200);
  if (await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).count()) { await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1200); }
  ok(await page.locator('main .thismonth button.monthcsv').count() === 0, 'a manager does not get it (owner money)');

  // ---------- lived playtest seed has a missed clock-out ----------
  const seed = fs.readFileSync(path.join(ROOT, 'tests/playtest/seed.js'), 'utf8');
  ok(/id:'pu-open-sam', pid:'p-sam'[^}]*out:null/.test(seed), 'the lived seed has Sam\'s open clock-in from yesterday');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
