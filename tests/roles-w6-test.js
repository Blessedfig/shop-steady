// Wave 6 (Dec 24, bot reports zv295, zv296, zv298, zv300, zv302, zv304; council r124 A1, A2, A3, A8, B11):
//   1. On the shared tablet a PIN tap-in acts with ONLY that person's level, not the signed-in owner's: a manager gets
//      no Owner in "View as" or Add someone, no pay change on their own row, no owner to-dos, and is greeted by name.
//      Switch brings the tablet's own level back. Signed in, SSApp.myRole reads the tapped-in level (loginRole stays).
//   2. Ask's "Daily limit" card is the owner's only; others see one read-only line. No "at least 100" vs 30 muddle.
//   3. A manager's fix to their own time (Fix times, Add a missed clock-in) waits for the owner's OK and doesn't count
//      in pay until then; "Who" starts empty; the owner OKs or turns it down on Asked of you. A manager's correction of
//      their own drawer count stays flagged for the owner until Seen.
//   4. "Using the app as Jordan. Not you?" only just after tap-in, never "Clocking in as".
//   5. "My hours and pay" on the Hi card: only that person's own; it closes on Switch. Ask "what is my pay" goes there.
// Run: node tests/roles-w6-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.clock.setSystemTime(new Date('2026-12-24T15:00:00')); // a Thursday: on a Sunday, "yesterday" is in last week's timesheet
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(600); };
  const tile = n => page.locator('main .whotile', { hasText: n }).first();
  const tapIn = async (n, pin) => { await go('#/kiosk', 900); await tile(n).tap(); await pad(pin); };
  const sw = async () => { await page.locator('main .whoswitch').tap(); await page.waitForTimeout(600); };
  const st = () => page.evaluate(() => { const S = SSApp.state(); return { tier: S.tier, role: SSApp.myRole, login: SSApp.loginRole }; });

  // store mode on the owner's tablet, nobody clocked in
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null;
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; }); SSApp.save(true); });

  // ---------- 1. a manager's PIN gets the manager's level ----------
  await tapIn('Jordan', '3333');
  let s = await st();
  ok(s.tier === 'manager', 'manager tapped in on the owner\'s tablet: the app uses Manager, not Owner (' + s.tier + ')');
  // ---------- 4. "Using the app as", just after tap-in ----------
  const as = page.locator('main .clockas');
  // w32 (a11): right after their own PIN there is no "Not you?"; it is for a device left signed in (here: after a reload)
  ok(!/Using the app as/.test(await main()) && !/Clocking in as/.test(await main()), 'just after tap-in: no "Not you?" line');
  await page.evaluate(() => { SSApp.state().kioskWho.since = Date.now() - 180000; SSApp.save(true); });
  await go('#/kiosk');
  ok(await page.locator('main .clockas').count() === 0, 'a few minutes later there is still no "Not you?" line');
  // a tap-in this page saw no PIN for (a device left signed in): the line shows
  const kw0 = await page.evaluate(() => { const S = SSApp.state(), k = S.kioskWho, o = S.shifts.team[S.site].find(p => !p.left && p.id !== k.id && p.tier === 'staff');
    S.kioskWho = { n: o.n, id: o.id, at: Date.now(), since: Date.now() - 180000 }; SSApp.save(true); return { k, f: o.n.split(' ')[0] }; });
  await go('#/kiosk');
  ok(await as.count() === 1 && new RegExp('Using the app as ' + kw0.f + '\\. Not you\\?').test(await as.innerText()), 'left signed in: "Using the app as ' + kw0.f + '. Not you?"');
  await page.evaluate(k => { SSApp.state().kioskWho = Object.assign(k, { at: Date.now() }); SSApp.save(true); }, kw0.k); await go('#/kiosk');
  ok(await page.locator('main .myhourslink').count() === 1, 'the Hi card has "My hours and pay"');
  await shot('roles-w6-hicard');
  const opts = await page.$$eval('#tierSel option', os => os.filter(o => !o.hidden && !o.disabled).map(o => o.value));
  ok(!opts.includes('owner'), '"View as" offers no Owner to a manager: ' + opts.join(','));
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; SSApp.route(); });
  await page.waitForTimeout(300);
  ok((await st()).tier === 'manager', 'setting the level to Owner by hand snaps back to Manager');
  await go('#/home', 1500);
  let t = await main();
  ok(/Jordan/.test(t.split('\n').slice(0, 12).join(' ')) && !/Staff right now|Labor so far this week/.test(t), 'Today greets Jordan and shows no owner cards');
  await go('#/team', 1500);
  const roleOpts = await page.locator('main select[name=tier] option').allInnerTexts();
  ok(roleOpts.length > 0 && !roleOpts.some(o => /owner/i.test(o)), 'Add someone offers no Owner level to a manager: ' + roleOpts.join(', '));
  const jrow = page.locator('main .item', { hasText: 'Jordan (sample)' }).first();
  ok(await jrow.locator('button', { hasText: /pay/i }).count() === 0, 'no "Change pay" on the manager\'s own row');
  // signed in as the owner (the database's level): myRole follows the person tapped in
  await page.evaluate(() => { SSApp.myRole = 'owner'; });
  s = await st();
  ok(s.role === 'manager' && s.login === 'owner', 'signed in as owner, Jordan tapped in: myRole reads manager, the login stays owner');
  await sw();
  s = await st();
  // Security review, Dec 24 2026: this used to be Owner, so anyone at the counter had the owner's views after a Switch
  ok(s.tier === 'staff' && s.role === 'staff' && s.login === 'owner', 'Switch: nobody tapped in reads as Front desk; the login itself stays owner');
  await page.evaluate(() => { SSApp.myRole = undefined; });

  // ---------- 2. Ask's daily limit is the owner's ----------
  await tapIn('Alex', '1111');
  await go('#/ask', 1200);
  t = await main();
  ok(await page.locator('main input[aria-label="Questions per person per day"]').count() === 0 && /The owner sets this/.test(t) && !/Claude Haiku|Anthropic/.test(t), 'a clerk sees no limit box, one read-only line, no jargon');
  ok(await page.evaluate(() => (SSApp.askLocal('what is my pay this week') || {}).href) === '#/myhours', 'Ask "what is my pay this week" points to My hours and pay');
  // ---------- 5. My hours and pay ----------
  await go('#/myhours', 1200);
  // Wave 7 (zv307 #1): on the shared tablet pay starts folded; it shows after "Show my pay".
  ok(await page.locator('main details.mypay[open]').count() === 0, 'My hours and pay: pay starts folded on the shared tablet');
  await page.locator('main details.mypay summary').first().tap(); await page.waitForTimeout(200);
  t = await main();
  ok(/This week: hours and pay/.test(t) && /h worked this week/.test(t) && !/Sam|Jordan/.test(t), 'My hours and pay: Alex\'s own hours and pay only');
  await shot('roles-w6-myhours');
  await sw();
  await go('#/myhours', 1000);
  ok(/#\/kiosk/.test(page.url()) && /Who's working\?/.test(await main()) && !/h worked this week/.test(await main()), 'after Switch, My hours and pay waits for a PIN (Who\'s working?, lock-w17)');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.state().tier = 'owner'; SSApp.save(true); });
  await go('#/ask', 1200);
  t = await main();
  ok(await page.locator('main input[aria-label="Questions per person per day"]').count() === 1 && /You, the owner, always get at least 100/.test(t) && !/Claude Haiku/.test(t), 'the owner gets the limit card, worded plainly');

  // ---------- 3. a manager's own time waits for the owner ----------
  await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk');
    const j = S.shifts.team[S.site].find(p => p.tier === 'manager'), d = SSApp.addDays(SSApp.isoDay(new Date()), -1);
    S.shifts.punches[S.site].push({ id: 'r6own', pid: j.id, who: j.n, in: new Date(d + 'T05:00:00').toISOString(), out: new Date(d + 'T07:00:00').toISOString(), brk: 0, via: 'tablet' }); // early, so it never overlaps the sample shifts
    SSApp.save(true); });
  await tapIn('Jordan', '3333');
  await go('#/timesheets', 1500);
  const add = page.locator('main details.addmissedcard');
  await add.locator('summary').click();
  ok(await add.locator('select[name=who]').inputValue() === '', 'Add a missed clock-in: Who starts empty');
  const item = page.locator('main .item[data-pu="r6own"]');
  // on a Sunday, "yesterday" is in last week's timesheet
  if (!(await item.count())) { await page.locator('main button', { hasText: '‹ Last week' }).first().click(); await page.waitForTimeout(800); }
  await item.locator('summary', { hasText: 'Fix times' }).click();
  const outBox = item.locator('input[name=out]'), outWas = await outBox.inputValue();
  await outBox.fill(outWas.replace('T07:00', 'T08:00'));
  await item.locator('input[name=why]').fill('Stayed late');
  await item.locator('button', { hasText: 'Save the fix' }).click(); await page.waitForTimeout(600);
  let pu = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].find(p => p.id === 'r6own'); });
  ok(new Date(pu.out).getHours() === 7, 'the manager\'s own fix does not change the punch (pay unchanged)');
  ok(/Waiting for the owner's OK/.test(await main()), 'Timesheets say "Waiting for the owner\'s OK"');
  await add.locator('summary').click().catch(() => {});
  if (!(await add.locator('select[name=who]').isVisible())) await add.locator('summary').click();
  await add.locator('select[name=who]').selectOption({ label: 'Jordan (sample)' });
  const d2 = await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), -2));
  await add.locator('input[name=date]').fill(d2);
  await add.locator('input[name=in]').fill('09:00'); await add.locator('input[name=out]').fill('13:00');
  await add.locator('input[name=why]').fill('Forgot to clock in');
  const n0 = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].length; });
  await add.locator('button', { hasText: 'Add the clock-in' }).click(); await page.waitForTimeout(600);
  const r = await page.evaluate(() => { const S = SSApp.state(); return { n: S.shifts.punches[S.site].length, pend: (S.shifts.pendOK[S.site] || []).filter(o => !o.done).map(o => o.kind) }; });
  ok(r.n === n0 && r.pend.join() === 'fix,add', 'a missed clock-in for yourself is not added to pay; both wait for the owner: ' + r.pend.join());
  // a manager corrects their own drawer count: kept, and flagged for the owner
  await page.evaluate(() => { const S = SSApp.state(), j = S.shifts.team[S.site].find(p => p.tier === 'manager'), T = S.till.sites[S.site] = S.till.sites[S.site] || { sessions: [] };
    T.sessions = T.sessions || []; const d = SSApp.addDays(SSApp.isoDay(new Date()), -1);
    T.sessions.push({ id: 'r6drawer', site: S.site, who: j.n, inAt: d + 'T09:00:00', inTotal: 150, inWant: 150, events: [], sales: 50, refunds: 0, outTotal: 200, expected: 200, diff: 0, closeAt: d + 'T13:00:00', closedBy: j.n, left: 150, toSafe: 50 });
    SSApp.save(true); });
  await go('#/drawerlog', 1500);
  const ditem = page.locator('main .item', { has: page.locator('summary', { hasText: 'Correct this count' }) }).filter({ hasText: 'Jordan' }).first();
  await ditem.locator('summary', { hasText: 'Correct this count' }).click();
  await ditem.locator('input[aria-label="The right amount ($)"]').fill('195');
  await ditem.locator('input[aria-label="Why it changed"]').fill('Typo');
  await ditem.locator('button', { hasText: 'Add the correction' }).click(); await page.waitForTimeout(600);
  const fx = await page.evaluate(() => { const S = SSApp.state(); return (S.till.sites[S.site].sessions.find(x => x.id === 'r6drawer').fixes || [])[0]; });
  ok(fx && fx.own && !fx.seen && fx.now === 195, 'the manager\'s own drawer correction is saved and flagged for the owner');
  ok(/Flagged for the owner/.test(await main()), 'Drawer counts says "Flagged for the owner"');
  await sw();

  // the owner OKs one and turns one down on Asked of you, and marks the drawer seen
  await tapIn('Olive', '9999').catch(async () => { await go('#/kiosk'); await pad('9999'); });
  ok((await st()).tier === 'owner', 'the owner tapped in: Owner');
  await go('#/asked', 1500);
  t = await main();
  ok(/Fix my times/.test(t) && /Add a missed clock-in/.test(t) && /corrected their own count-out/.test(t), 'Asked of you lists the time fix, the added clock-in and the drawer correction');
  await shot('roles-w6-asked');
  await page.locator('main .okasks .okrow', { hasText: 'Fix my times' }).locator('button', { hasText: 'OK it' }).click(); await page.waitForTimeout(600);
  await page.locator('main .okasks .okrow', { hasText: 'Add a missed clock-in' }).locator('button', { hasText: 'Turn down' }).click(); await page.waitForTimeout(600);
  await page.locator('main .okasks .drawerflag').locator('button', { hasText: 'Seen' }).click(); await page.waitForTimeout(600);
  const after = await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.punches[S.site].find(x => x.id === 'r6own');
    return { h: new Date(p.out).getHours(), edits: (p.edits || []).length, n: S.shifts.punches[S.site].length, left: (S.shifts.pendOK[S.site] || []).filter(o => !o.done).length,
      seen: !!S.till.sites[S.site].sessions.find(x => x.id === 'r6drawer').fixes[0].seen }; });
  ok(after.h === 8 && after.edits === 1, 'OK it: the fix is applied, with the original times kept');
  ok(after.n === n0 && after.left === 0, 'Turn down: the added clock-in never counts; nothing left waiting');
  ok(after.seen && await page.locator('main .okasks').count() === 0, 'Seen: the drawer flag leaves Asked of you');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
