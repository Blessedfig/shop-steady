// Pass 2 (p06, a blind bookseller with VoiceOver): what a screen reader hears.
// Choice buttons say which one is picked and name their question; Menu, titles, links and folds don't read out their
// emoji; the "?" help box gets the focus on its heading; checklist tick boxes are named by their step only; the clock
// card and cash training topics are headings; drawer count boxes say "How many $20 bills" and the total is read out
// once typing stops; one message per action (quiz, I need the owner); pickup buttons name their item; the hold box's
// "They won't give one" has its own label; the late count says the float is included.

// Run: node tests/a11y-p2-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') }); // pinned clock (CI is UTC)
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const go = async (tier, hash) => { await page.evaluate(([t, hh]) => { const A = SSApp; A.state().tier = t; A.save(true); A.fillSwitchers && A.fillSwitchers(); location.hash = '#/x'; location.hash = hh; A.route(); }, [tier, hash]); await page.waitForTimeout(600); };
  const snap = sel => page.locator(sel).first().ariaSnapshot();
  const EMO = /\p{Extended_Pictographic}/u;
  const nested = () => page.evaluate(() => document.querySelectorAll('main label label').length);

  // 1. choice buttons: pressed state and the question as the group's name
  await go('staff', '#/away/refund');
  await page.locator('main .seg').first().locator('button').first().click(); await page.waitForTimeout(200);
  let s = await snap('main .seg');
  ok(/group "Did they buy it here\?"/.test(s) && /button "Yes" \[pressed\]/.test(s), '1. refund question: the group is named by its question, the picked answer is pressed');
  await go('staff', '#/ringup');
  s = await snap('main [role=group][aria-labelledby=ringpayq]');
  ok(/group "2\. How are they paying\?"/.test(s) && /button "Cash" \[pressed\]/.test(s) && /button "Two cards"/.test(s), '1. Ring up: Cash / Card / Both / Two cards are one named group, the picked one pressed');
  await shot('a11y-p2-ringup');

  // 2. emoji: still on screen, not in the names
  ok(/💵/.test(await page.locator('main [role=group] button').first().innerText()), '2. buttons still show their emoji ("💵 Cash"); fixp3: it is not in the name');
  const h2 = await page.locator('main h2', { hasText: 'Paying cash' }).first().ariaSnapshot();
  ok(/heading "Paying cash"/.test(h2), '2. the "💵 Paying cash" heading is read as "Paying cash" (' + h2.trim() + ')');
  await go('staff', '#/home'); await page.click('#menuBtn'); await page.waitForTimeout(300);
  s = await snap('#menuLinks');
  const menuTxt = await page.locator('#menuLinks').innerText();
  ok(/link "Home"/.test(s) && /link "Ring up a sale"/.test(s) && !EMO.test(s) && EMO.test(menuTxt), '2. ☰ Menu links are read without their emoji, which still show');
  await page.click('#menuBtn'); await page.waitForTimeout(200);
  s = await snap('main');
  ok(/button "Something here confusing\? Tell us"/.test(s), '2. "😕 Something here confusing?" is read without the emoji');

  // 3 + 4. the title's "?" is named; the help box takes the focus on its heading
  await go('staff', '#/checklists');
  ok(/button "Help for this screen"/.test(await page.locator('main .helpq').ariaSnapshot()), '3. the title\'s "?" is named "Help for this screen" (fixp3: words inside it)');
  await page.click('main .helpq'); await page.waitForTimeout(200);
  const foc = await page.evaluate(() => { const a = document.activeElement; return a && a.matches('.helpbox h2') ? a.textContent : ''; });
  ok(foc === 'About Checklists', '4. opening "?" moves the focus to the help box heading (' + foc + ')');
  ok(await page.locator('main .helpbox h2').evaluate(e => e.getBoundingClientRect().height <= 1), '4. the heading is for screen readers only (the box looks the same)');

  // 7. checklist tick boxes: the step only
  s = await snap('main .cl-steps');
  ok(/checkbox "Count the cash drawer in on the Cash drawer screen"/.test(s) && /checkbox "Check the special-order and holds shelf"/.test(s), '7. a checklist tick box is named by its step, not its links' + (/shelf"/.test(s) ? '' : ' ' + s.slice(0, 900)));
  ok(/link "Customer pickup ›"/.test(s), '7. the step\'s link is still there on its own');
  ok(await nested() === 0, '7. no label inside a label on Checklists');

  // 8. headings: Today's checklist, clock card, cash training topics
  ok(/heading "Today's checklist"/.test(await snap('main')), '8. Today\'s checklist is a heading');
  await go('staff', '#/home');
  s = await snap('main section.myclock');
  ok(/heading "You are clocked out" \[level=2\]/.test(s), '8. the clock card has a heading (' + (s.match(/heading "[^"]*"/) || [''])[0] + ')');
  await go('staff', '#/cashtrain');
  const topics = await page.locator('main ol.grid > li > h2').count();
  ok(topics >= 4, '8. each cash training topic is a heading (' + topics + ')');

  // 9. quiz: one message, not one per question
  await page.locator('main form button[type=submit]', { hasText: 'Check my answers' }).click(); await page.waitForTimeout(400);
  const quizSt = await page.evaluate(() => [...document.querySelectorAll('main form [role=status], main form [role=alert]')].map(e => e.textContent));
  const marked = await page.locator('main form .msg.err').count();
  ok(marked >= 2 && quizSt.length === 1 && /to look at again/.test(quizSt[0]), '9. empty quiz: ' + marked + ' questions marked, one line read out (' + quizSt.join(' | ') + ')');

  // 9. I need the owner: the send is read out once
  await go('staff', '#/needowner');
  await page.fill('main textarea', 'Where is the key for the back room?');
  await page.locator('main button', { hasText: /^Send to the owner$/ }).click(); await page.waitForTimeout(500);
  const sent = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert]')].filter(e => /Sent/.test(e.textContent)).length);
  ok(sent === 1, '9. Send to the owner: one message read out (' + sent + ')');

  // 10. drawer count boxes and the total
  await go('manager', '#/till');
  const b20 = page.locator('main input[name=b20]').first();
  await b20.fill('5'); await page.waitForTimeout(100);
  const n20 = await b20.ariaSnapshot(), n25 = await page.locator('main input[name=c25]').first().ariaSnapshot();
  ok(/spinbutton "How many \$20 bills"/.test(n20) && /spinbutton "Quarters \(how many\)"/.test(n25), '10. count boxes say "How many $20 bills" (not "= $100.00") / "Quarters (how many)": ' + n20.trim() + ' / ' + n25.trim());
  ok(await b20.getAttribute('aria-label') === null, '10. no aria-label on count boxes (shell.js keeps typed boxes by it)');
  await b20.fill('');
  await page.waitForTimeout(1000);
  const live = page.locator('main form [aria-live=polite].sr').first();
  ok(await live.count() === 1 && (await live.textContent()) === 'Total $0.00', '10. a polite live total');
  await b20.fill('5'); await page.waitForTimeout(100); await b20.fill('');
  await b20.fill('5'); await page.locator('main input[name=b10]').first().fill('5');
  await page.waitForTimeout(300);
  ok((await live.textContent()) === 'Total $0.00', '10. not read while typing');
  await page.waitForTimeout(900);
  ok((await live.textContent()) === 'Total $150.00', '10. read once typing stops: ' + (await live.textContent()));
  await shot('a11y-p2-drawer');

  // 6. pickup: repeated buttons name their item
  await page.evaluate(() => { const S = SSApp.state(); S.wants = S.wants || {}; S.wants.list = (S.wants.list || []).concat([
    { id: 'p2a', site: S.site, status: 'new', text: 'Hold The Night Garden', name: 'Pat Lee', contact: '555-0101', hold: true, holdUntil: '2027-01-05', at: new Date().toISOString() },
    { id: 'p2b', site: S.site, status: 'new', text: 'Moon Atlas', name: 'Rey Cho', contact: '555-0102', at: new Date().toISOString() }]); SSApp.save(true); });
  await go('staff', '#/pickup');
  s = await snap('main');
  ok(/button "Add deposit ?: The Night Garden, for Pat Lee"/.test(s) && /button "Add deposit ?: Moon Atlas, for Rey Cho"/.test(s), '6. Add deposit names its item and customer');
  ok(/button "It'?'s here: picked up ?: Moon Atlas, for Rey Cho"/.test(s) && /button "Mistake or saved twice\? Remove ?: The Night Garden, for Pat Lee"/.test(s), '6. Picked up and Remove name theirs too');
  ok(/heading "On hold behind the counter"/.test(s) && /heading "The Night Garden"/.test(s), '8. "On hold behind the counter" and each hold\'s title are headings');

  // 7. hold box: the tick box has its own label (source check: the box opens deep in the jot flow)
  const jot = fs.readFileSync(path.join(ROOT, 'app/jot.js'), 'utf8');
  ok(/'div',\s*\{ class: 'holdph' \},\s*h\('label', \{ class: 'f' \}, 'Phone or email', hp\),\s*h\('label', \{ class: 'checkrow small' \}, noPh/.test(jot), '7. hold box: "They won\'t give one" is not inside the phone\'s label');

  // b04: the late count says the float is in it
  const till = fs.readFileSync(path.join(ROOT, 'app/till.js'), 'utf8');
  ok(/'aria-describedby': 'ccfloat-' \+ d/.test(till) && /'All the cash, including the ' \+ money\(T\(\)\.float \|\| 0\) \+ ' float\.'/.test(till), 'b04. late count: "All the cash, including the $X float." under Cash counted, read with the box');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
