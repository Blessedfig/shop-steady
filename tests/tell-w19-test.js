// Run: node tests/tell-w19-test.js [screenshot folder]
// Round 19 "tell people what changed", from anchor 8 bots a09, a11, a12 (Dec 27), in the demo app:
//   1. after Time off / Give to / Remove / Add, Schedule offers "Tell <name>"; the note shows on that person's Today and
//      Schedule until Got it (nobody else's), and the manager sees Seen
//   2. Approve on a staff day-off ask posts the same note
//   3. Add a shift: "Repeat on" adds the same times on several days, each with the single add's checks
//   4. Changes: a missing clock-out fix says "Added missing clock-out 5:00 PM ... (clock-in 12:02 PM kept)"
//   5. a manager's I need the owner: page says Manager; "Just so you know" sends an FYI the owner marks Seen
//   6. #/away/refund opens on the refund topic; the other topics fold under "Other topics ›"
//   7. the refund send carries a note typed after Check, and the phone; the owner's list shows the phone
//   8. Let it out: a rude-customer link on top; a rude-customer post reads "Customer was abusive"; offices folded
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pickDay = async (f, d) => { while (await f.locator('input[name=rep]:checked').count()) await f.locator('input[name=rep]:checked').first().uncheck(); await f.locator('input[name=rep][value="' + d + '"]').check(); }; // anchor 10: the day boxes are the Day

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const main = () => page.locator('main').innerText();
  const lastToast = () => page.evaluate(() => { const l = [...document.querySelectorAll('.toast')]; return l.length ? l[l.length - 1].textContent : ''; });
  const set = (fn, arg) => page.evaluate(fn, arg);
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const tells = () => page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []); });
  const tom = '2026-12-29', tomName = 'Tue Dec 29';
  const dayCard = () => page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: /^Tue Dec 29/ }) });
  const me = await page.evaluate(() => { SSApp.state().tier = 'manager'; return SSShifts.meName().replace(' (sample)', ''); });

  // ---------- 1. Tell them ----------
  await set(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w1', date: d, start: '10:00', end: '16:00', who: 'Alex (sample)' }]; s.shifts.away = {}; s.shifts.tell = {}; SSApp.save(true); }, tom);
  await go('#/schedule');
  await dayCard().locator('button.outoff').click(); await page.waitForTimeout(700);
  ok(await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).count() === 1, 'after Time off: "Tell Alex" on Schedule');
  await dayCard().locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(700);
  const btns = await page.locator('main .tellcard button.tellbtn').allInnerTexts();
  ok(btns.includes('Tell Alex') && btns.includes('Tell Sam'), 'after Give to: Tell Alex and Tell Sam (' + btns.join(', ') + ')');
  ok(/^Saved: Sam has the shift \(Tue Dec 29/.test(await lastToast()) && await page.locator('.toast button', { hasText: 'Tell Sam' }).count() === 0, 'the Give to message has no second Tell Sam (anchor 22: the shift has it): ' + await lastToast());
  if (OUT) await page.screenshot({ path: path.join(OUT, 'tell-w19-offer.png') });
  await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).click(); await page.waitForTimeout(600);
  let T = await tells();
  const samNote = T.find(n => n.to === 'Sam (sample)');
  ok(samNote && samNote.text === 'Schedule change: you work ' + tomName + ', 10 AM to 4 PM (covering for Alex). From ' + me + '.', 'Sam\'s note is written for Sam: ' + (samNote || {}).text);
  ok(await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).count() === 1 && await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).count() === 0, 'Tell Sam goes once sent; Tell Alex stays');
  await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).click(); await page.waitForTimeout(600);
  T = await tells();
  const alexNote = T.find(n => n.to === 'Alex (sample)');
  ok(alexNote && /^Approved: you're off Tue Dec 29 \(10 AM to 4 PM\)\. From /.test(alexNote.text), 'Alex\'s note: ' + (alexNote || {}).text);
  // staff (the demo's staff person is Alex) see their own note only, on Today and Schedule
  const staffMe = await page.evaluate(() => { SSApp.state().tier = 'staff'; return SSShifts.meName(); });
  ok(staffMe === 'Alex (sample)', 'staff view is Alex (' + staffMe + ')');
  await go('#/home', 'staff');
  let card = page.locator('main .tellmine');
  ok(await card.count() === 1 && /^Approved: you're off Tue Dec 29/m.test(await card.innerText()) && !/\(Alex is off\)/.test(await card.innerText()), 'Alex\'s Today shows her note, not Sam\'s');
  const top = await page.evaluate(() => { const v = document.querySelector('main .view'); const kids = [...v.children].filter(x => x.offsetHeight); return kids.findIndex(x => x.classList.contains('tellmine')); });
  ok(top >= 0 && top <= 3, 'near the top of Today (card ' + top + ')');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'tell-w19-today.png') });
  await go('#/schedule', 'staff');
  ok(await page.locator('main .tellmine').count() === 1, 'and on her Schedule');
  await page.locator('main .tellmine button', { hasText: 'Got it' }).click(); await page.waitForTimeout(600);
  ok(await page.locator('main .tellmine').count() === 0 && (await tells()).find(n => n.to === 'Alex (sample)').seen, 'Got it: gone, and marked seen');
  await go('#/schedule');
  const sent = page.locator('main details.tellsent');
  await sent.locator('summary').click();
  const st = await sent.innerText();
  ok(/Alex: .*Seen/.test(st) && /Sam: .*Not sent: text it to Sam · Copy/.test(st), 'the manager sees Seen for Alex and "No login" for Sam (anchor 17: no login, never "Not seen yet")');
  // Remove offers a note; Undo takes it back
  await dayCard().locator('button', { hasText: 'Remove Sam\'s shift' }).click(); await page.waitForTimeout(600);
  ok(await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).count() === 1, 'Remove offers Tell Sam');
  await page.locator('.toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(600);
  ok(await page.locator('main .tellcard button.tellbtn').count() === 0, 'Undo takes the offer back');

  // ---------- 2. Approve posts the note ----------
  await set(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'o1', date: d, start: '09:00', end: '13:00', who: 'Alex (sample)' }]; s.shifts.tell = {}; s.shifts.away = {};
    const p = s.shifts.team[s.site].find(x => x.n === 'Alex (sample)'); SSApp.state().tier = 'staff'; SSApp.myName = 'Alex (sample)';
    SSApp.knowAsk('TIME OFF: Alex asks for Thu Dec 31 off.', { off: d, pid: p.id }); SSApp.myName = undefined; SSApp.save(true); }, '2026-12-31');
  await go('#/asked');
  const row = page.locator('.askrow', { hasText: 'TIME OFF' });
  ok(await row.count() === 1, 'the manager sees the staff ask under Asked of you');
  await row.locator('button', { hasText: 'Approve' }).click(); await page.waitForTimeout(200); await row.locator('button.offsend').click(); await page.waitForTimeout(800); // round 22: the message shows first, then Send the OK
  T = await tells();
  ok(T.length === 1 && T[0].to === 'Alex (sample)' && /^Schedule change: your day off Thu Dec 31 is approved\. You don't work 9 AM to 1 PM that day\. From /.test(T[0].text), 'Approve posts a note to Alex: ' + (T[0] || {}).text);

  // ---------- 3. Repeat on ----------
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'd1', date: '2026-12-30', start: '08:00', end: '12:00', who: 'Alex (sample)' }]; s.shifts.away = {}; s.shifts.tell = {}; SSApp.save(true); });
  await go('#/schedule');
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  ok(await f.locator('fieldset.repeaton input[name=rep]').count() === 7, 'Add a shift has "Repeat on" with 7 days');
  await pickDay(f, '2026-12-28');
  await f.locator('input[name=start]').fill('09:00'); await f.locator('input[name=end]').fill('17:00');
  await f.locator('select[name=who]').selectOption('Alex (sample)');
  for (const d of ['2026-12-29', '2026-12-30', '2026-12-31']) await f.locator('input[name=rep][value="' + d + '"]').check();
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  ok(/Alex is already on Wed Dec 30/.test(await f.locator('.offwarn').innerText().catch(() => '')) && (await sched()).length === 1, 'an overlap on one day asks first, nothing added yet');
  await f.locator('.offwarn button', { hasText: 'Skip those days' }).click(); await page.waitForTimeout(700);
  let L = (await sched()).filter(s => s.who === 'Alex (sample)' && s.start === '09:00');
  ok(L.map(s => s.date).join(',') === '2026-12-28,2026-12-29,2026-12-31', 'Skip those days: Mon, Tue, Thu added, Wed left alone (' + L.map(s => s.date).join(',') + ')');
  ok(/Saved: Alex, Mon Dec 28, Tue Dec 29, Thu Dec 31, 9am to 5pm\./.test(await lastToast()), 'one toast says it all: ' + await lastToast());
  ok(await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).count() === 1, 'and one Tell Alex');
  await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).click(); await page.waitForTimeout(500);
  ok(/you work Mon Dec 28, Tue Dec 29, Thu Dec 31, 9 AM to 5 PM\./.test(((await tells())[0] || {}).text || ''), 'one note for the whole week: ' + ((await tells())[0] || {}).text);
  // a minor's hours rule still applies per day
  await set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); p.under16 = true; SSApp.save(true); });
  await go('#/schedule');
  await pickDay(f, '2026-12-28');
  await f.locator('input[name=start]').fill('06:00'); await f.locator('input[name=end]').fill('12:00');
  await f.locator('select[name=who]').selectOption('Sam (sample)');
  await f.locator('input[name=rep][value="2026-12-29"]').check();
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(600);
  ok((await sched()).filter(s => s.who === 'Sam (sample)').length === 0 && /^Nothing added: Mon Dec 28: .*under 16.*; Tue Dec 29: .*under 16/.test(await lastToast()), 'each day runs the under-16 check: ' + (await lastToast()).slice(0, 160));

  // ---------- 4. Changes wording ----------
  await set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); delete p.under16;
    const at = h => new Date('2026-12-26T' + h + ':00').toISOString();
    s.shifts.punches[s.site] = [{ id: 'm1', pid: p.id, who: p.n, in: at('12:02'), out: at('17:00'), brk: 0, edits: [{ at: at('18:00'), by: 'Max', was: { in: at('12:02'), out: null }, why: 'forgot to clock out' }] }];
    SSApp.save(true); });
  await go('#/changes', 'owner');
  let t = await main();
  ok(/Added missing clock-out 5:00 PM for Sam on Dec 26, 2026 \(clock-in 12:02 PM kept\): forgot to clock out/.test(t) && !/\(was 12:02/.test(t), 'Changes names the end that changed (' + (t.match(/Added missing[^\n]*/) || [''])[0] + ')');

  // ---------- 5. a manager's FYI ----------
  await go('#/needowner', 'manager');
  ok(await page.locator('main .head .eyebrow').textContent() === 'Manager', 'the page says Manager for a manager');
  await page.fill('main textarea[aria-label="Your note to the owner"]', 'Gave Sam Tuesday so Alex could be off.');
  await page.locator('main input.fyibox').check();
  await page.locator('main button', { hasText: 'Send to the owner' }).first().click(); await page.waitForTimeout(600);
  const my = page.locator('main section[aria-label$="questions"]');
  ok(/FYI: Gave Sam Tuesday/.test(await my.innerText()) && /Sent · no answer needed/.test(await my.innerText()) && !/Waiting/.test(await my.innerText()), 'My questions: "Sent · no answer needed", not Waiting');
  await go('#/asked', 'owner');
  const frow = page.locator('.askrow', { hasText: 'FYI: Gave Sam' });
  ok(await frow.locator('button.fyiseen').count() === 1 && await frow.locator('button', { hasText: /^Reply$/ }).count() === 0, 'the owner gets Seen, not Reply');
  await frow.locator('button.fyiseen').click(); await page.waitForTimeout(500);
  await go('#/needowner', 'manager');
  ok(/FYI: Gave Sam[\s\S]*Seen/.test(await page.locator('main section[aria-label$="questions"]').innerText()), 'the manager sees Seen');
  await go('#/needowner', 'staff');
  ok(await page.locator('main .head .eyebrow').textContent() === 'Front desk' && await page.locator('main input.fyibox').count() === 0, 'staff: Front desk, no FYI box');

  // ---------- 6. refund opens on its topic ----------
  await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.away = Object.assign({}, hb.away); hb.away.lim = Object.assign({}, hb.away.lim, { refund: 25 }); SSApp.setStoreTax(5.5); SSApp.save(true); });
  await go('#/away/refund', 'staff');
  const pos = await page.evaluate(() => { const a = document.querySelector('main .away-ans'), d = document.querySelector('main details.othertopics'), g = document.querySelector('main .sit-grid');
    return { ans: !!a, fold: !!d, open: d && d.open, inFold: !!(d && g && d.contains(g)), order: a && d ? !!(a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) : false }; });
  ok(pos.ans && pos.fold && !pos.open && pos.inFold && pos.order, 'refund answer first; the topic buttons fold under "Other topics ›" below it ' + JSON.stringify(pos));
  if (OUT) await page.screenshot({ path: path.join(OUT, 'tell-w19-refund.png') });

  // ---------- 7. the refund send carries the phone and a note typed after Check ----------
  const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
  await answer([['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']]);
  await page.locator('main input[aria-label="Amount in dollars"]').fill('40');
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(500);
  const noteBox = page.locator('main label.f', { hasText: 'Note' }).locator('input, textarea').first();
  await noteBox.fill('Gift, cover torn');
  await page.fill('main .awayres input[type=tel]', '715-555-0142');
  await page.locator('main button', { hasText: 'Send to the owner (needed today)' }).click(); await page.waitForTimeout(500);
  const ent = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog.find(x => x.sit === 'refund' && x.amt === 40); });
  const askQ = await page.evaluate(id => (SSApp.knowAsksAbout(a => a.id === id)[0] || {}).q || '', ent && ent.askId);
  ok(/Note: Gift, cover torn/.test(askQ) && /Customer phone on file\./.test(askQ) && !/555/.test(askQ), 'the owner\'s ask has the note and says a phone is on file (fixp12: no number in its words): ' + askQ);
  await go('#/needowner', 'staff');
  ok(/Note: Gift, cover torn[\s\S]*Customer phone on file/.test(await main()) && !/555-0142/.test(await main()), 'the sender sees both under My questions (no number below manager)');
  await go('#/away', 'owner');
  ok(await page.locator('main .retphone', { hasText: '715-555-0142' }).count() === 1, 'the owner\'s list of decisions shows the phone');
  await go('#/away', 'manager');
  ok(await page.locator('main .retphone', { hasText: '715-555-0142' }).count() === 1, 'a manager\'s copy shows it too (fixp12 (p21): managers call back as well)');

  // ---------- 8. Let it out ----------
  await page.evaluate(() => { SSApp.myName = 'Kayla'; });
  await go('#/teamvoice', 'staff');
  const link = page.locator('main .rudelink a');
  ok(await link.count() === 1 && await link.getAttribute('href') === '#/away/rudeme' && /Rude or angry customer\? What to do now/.test(await link.innerText()), 'Let it out has the rude-customer link');
  const first = await page.evaluate(() => { const k = [...document.querySelector('main .view').children], i = k.findIndex(x => x.classList.contains('rudelink')); return { i, head: k.findIndex(x => x.classList.contains('head')), who: k.findIndex(x => x.classList.contains('heardwho')) }; });
  ok(first.i > first.head && first.i < first.who, 'at the top, under the title and before the rest ' + JSON.stringify(first));
  await page.fill('main textarea[name=what]', 'A customer screamed at me and called me stupid because we did not have his book');
  await page.click('text=Next: check what I heard'); await page.waitForTimeout(400);
  t = await main();
  ok(!/Customer was abusive/.test(t), 'a harassment post keeps the normal label (security read: never guessed from the words)');
  const off = page.locator('main .card.warn details.outsideoffices');
  ok(await off.count() === 1 && !(await off.evaluate(d => d.open)) && /Outside offices that can help/.test(await off.locator('summary').innerText()), 'the offices fold under "Outside offices that can help ›"');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'tell-w19-letout.png') });
  await page.click('text=I just needed to say it'); await page.waitForTimeout(300);
  await page.fill('main textarea[name=what]', 'My manager called me stupid in front of a customer');
  await page.click('text=Next: check what I heard'); await page.waitForTimeout(400);
  ok(/Harassment\./.test(await main()), 'a post about a manager keeps the Harassment label');
  await page.click('text=I just needed to say it');
  await page.evaluate(() => { SSApp.myName = undefined; });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0); }
