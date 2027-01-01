// Pass 3 (p06 rescore, a blind bookseller with VoiceOver): what a screen reader still heard.
// Buttons, menu items, tiles and messages are read without their emoji (also when drawn later); the clock card,
// cash training topics, holds, "Do we have it?" and the return questions are real headings; each return question
// names its answers' group; the hold form is not read out whole, and a saved hold says one thing; repeated buttons
// carry their item in words inside them; the count-out fold, the "?" buttons, the ⏱ link and the help menu have
// names; a checklist tick reads the new count; "Do we have it?" reads its steps too.

// Run: NODE_PATH=/opt/node-tools/node_modules node tests/a11y-p3-test.js [screenshot folder]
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
  const tag = sel => page.locator(sel).first().evaluate(e => e.tagName).catch(() => '');

  // 1. emoji: buttons, tiles, menu, messages, and a button drawn later
  await go('staff', '#/ringup');
  let s = await snap('main [role=group][aria-labelledby=ringpayq]');
  ok(/button "Cash" \[pressed\]|button "Cash"/.test(s) && /button "Two cards"/.test(s) && !EMO.test(s), '1. Ring up buttons are read "Cash", "Two cards" (' + s.split('\n').slice(1, 3).join(' ').trim() + ')');
  ok(/💵/.test(await page.locator('main [role=group] button').first().innerText()), '1. the emoji still shows on the button');
  await go('staff', '#/home');
  s = await snap('main');
  ok(!EMO.test(s), '1. Home: no emoji in any name (tiles, buttons, links)');
  await page.click('#menuBtn'); await page.waitForTimeout(300);
  ok(!EMO.test(await snap('#topMore')), '1. ☰ Menu: no emoji in names');
  await page.click('#menuBtn'); await page.waitForTimeout(200);
  await page.evaluate(() => { SSApp.toast('✅ Balanced'); const bt = document.createElement('button'); bt.type = 'button'; bt.id = 'p3late'; bt.textContent = '📷 Scan the book'; document.querySelector('main .view').append(bt); });
  await page.waitForTimeout(100);
  s = await snap('#toasttray');
  ok(/status: Balanced|status:\s*\n?\s*- text: Balanced|"Balanced"|Balanced/.test(s) && !EMO.test(s), '1. a message reads "Balanced" (' + s.replace(/\n/g, ' ') + ')');
  s = await snap('#p3late');
  ok(/button "Scan the book"/.test(s), '1. a button drawn later is read "Scan the book" (' + s.trim() + ')');
  await page.evaluate(() => { document.getElementById('p3late').textContent = '🎙️ Talk'; }); await page.waitForTimeout(50);
  ok(/button "Talk"/.test(await snap('#p3late')), '1. a button whose words change ("🎙️ Talk") is read "Talk"');
  await go('staff', '#/cwant');
  ok(!EMO.test(await snap('main')), '1. Customer wants choices: no emoji in names');

  // 2. real headings (look unchanged: styles.css .hb)
  await go('staff', '#/home');
  ok(await tag('main section.myclock h2') === 'H2' && /heading "You are clocked out" \[level=2\]/.test(await snap('main section.myclock')), '2. the clock card status is an h2');
  ok(/heading "Today's checklist" \[level=2\]/.test(await snap('main a.tile[href="#/checklists"]')), '2. Home: "Today\'s checklist" has an h2');
  await go('staff', '#/cashtrain');
  const topics = await page.locator('main ol.grid > li > h2').count();
  ok(topics >= 4 && await page.locator('main [role=heading]:not(h1,h2,h3,h4,h5,h6)').count() === 0, '2. cash training topics are h2 elements (' + topics + '), no role=heading stand-ins');
  await go('staff', '#/cwant');
  ok(await tag('main section[aria-label="Do we have it?"] h2') === 'H2', '2. "Do we have it?" is an h2');

  // 3. return questions: h3 + group named by it
  await go('staff', '#/away/refund');
  const grp = page.locator('main .seg[role=group]').first();
  const lab = await grp.evaluate(g => { const l = document.getElementById(g.getAttribute('aria-labelledby')); return l ? l.tagName + ':' + l.textContent : ''; });
  ok(lab === 'H3:Did they buy it here?', '3. the first question is an h3 that names its group (' + lab + ')');
  s = await snap('main');
  ok(/heading "How is it\?" \[level=3\]/.test(s) && /group "How is it\?"/.test(s), '3. "How is it?" is a heading and its answers\' group name');
  await shot('a11y-p3-refund');

  // 4 + 5. hold form: not read out whole; a save says one thing
  await page.evaluate(() => { SSApp.state().wants = { list: [] }; SSApp.save(true); });
  await go('staff', '#/jot/hold');
  await page.locator('[aria-label="What do they want"]').fill('Hold: Moon Atlas');
  await page.locator('[aria-label="Customer name (optional)"]').fill('Rey Cho');
  // pass 7/8: with name and phone typed Save now saves at once; with no phone yet the hold form opens (what 4 and 5
  // are about), and the phone goes in there
  await page.locator('main button:visible', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(300);
  const form = page.locator('main [data-keepopen="hold-page"]');
  await form.locator('[aria-label="Their phone or email"]').fill('608-555-0102');
  ok(await form.isVisible() && (await form.getAttribute('role')) === null && await form.locator('[aria-live],[role=status],[role=alert]').evaluateAll(l => l.filter(e => !e.closest('.sr') && !e.classList.contains('sr') && e.offsetParent && e.textContent.trim().length > 60).length) === 0, '4. the open hold form is not a live region');
  ok((await form.locator('p.sr[role=status]').textContent()) === 'Hold form open', '4. one short line is read: "Hold form open"');
  await page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(400);
  const msgs = await page.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(t => t.textContent));
  ok(msgs.length === 1 && /^Hold saved: Moon Atlas · for Rey Cho/.test(msgs[0]) && /Undo/.test(msgs[0]), '5. one message after saving a hold, with its Undo (' + msgs.join(' | ') + ')');
  ok((await page.evaluate(() => SSApp.state().wants.list.filter(x => x.hold).length)) === 1, '5. the hold is saved');

  // 6. repeated buttons: the item in words inside the button
  await go('staff', '#/pickup');
  const pb = page.locator('main button', { hasText: 'It\'s here: picked up' }).first();
  ok((await pb.getAttribute('aria-label')) === null && (await pb.locator('span.sr').textContent()) === ': Moon Atlas, for Rey Cho', '6. "It\'s here: picked up" holds ": Moon Atlas, for Rey Cho" in hidden words, no aria-label');
  ok(/It's here: picked up ?: Moon Atlas, for Rey Cho/.test(await pb.innerText().catch(() => '') + (await pb.textContent())), '6. its visible + hidden words carry the item');
  await go('staff', '#/jot/mine');
  const mine = page.locator('main .mysaved');
  if (await mine.count()) {
    s = await mine.ariaSnapshot();
    ok(/button "Fix ?: Moon Atlas, for Rey Cho"/.test(s) && /button "Remove ?: Moon Atlas, for Rey Cho"/.test(s) && await mine.locator('button[aria-label]').count() === 0, '6. Saved by you today: Fix / Remove say which one, in words inside');
  } else ok(false, '6. Saved by you today shows the hold');

  // 7. names: count-out fold, "?" buttons, ⏱ link, help menu
  ok(/'card tillout-fold', 'aria-label': 'End of shift: count out'/.test(fs.readFileSync(path.join(ROOT, 'app/till.js'), 'utf8')), '7. the count-out fold is named "End of shift: count out"');
  await go('staff', '#/checklists');
  ok(/button "Help for this screen"/.test(await snap('main .helpq')), '7. the title\'s "?" is "Help for this screen"');
  const fab = page.locator('.junefab');
  ok(await fab.count() === 1 && /button "Ask a question"/.test(await fab.ariaSnapshot()), '7. the top "?" is "Ask a question" (its label: words inside it would match tests\' "Ask" buttons)');
  const tm = await page.evaluate(() => { const d = document.createElement('div'); const was = SSApp.demo; SSApp.demo = false; try { SSApp.setHelpLevel && SSApp.setHelpLevel('expert'); SSApp.timing.decorate(d, 'checkin'); } finally { SSApp.demo = was; SSApp.setHelpLevel && SSApp.setHelpLevel('new'); } const a = d.querySelector('.timingmini a'); return a ? [a.textContent, a.getAttribute('aria-label')] : null; });
  ok(tm && tm[0] === '⏱Why this screen is timed' && tm[1] === null, '7. the ⏱ link says "Why this screen is timed" in hidden words (' + JSON.stringify(tm) + ')');
  const hl = await page.evaluate(() => { const s = document.getElementById('helpSel'), l = s.labels && s.labels[0]; return l ? [l.textContent, !!l.querySelector('select,option')] : null; });
  ok(hl && hl[0] === 'How much help' && !hl[1], '7. the help menu has a label "How much help" with no option words in it');

  // 8. a tick reads the new count
  const say = page.locator('main .cl-say[aria-live=polite]').first();
  const before = await say.textContent();
  const row = page.locator('main .cl-steps label.checkrow:not(.done)').filter({ hasText: /shelf|Check/ }).first();
  await row.locator('input[type=checkbox]').check(); await page.waitForTimeout(400);
  const after = await say.textContent();
  ok(before === '' && /^\d+ of \d+ done$|^All \d+ done/.test(after), '8. ticking a step reads "' + after + '" once');

  // 9. Do we have it? the steps are part of the read-out line
  await page.evaluate(() => { const S = SSApp.state(); S.inv = S.inv || {}; S.inv[S.site] = []; SSApp.save(true); });
  await go('staff', '#/cwant');
  await page.locator('main input[aria-label^="Do we have it?"]').fill('Moon Atlas'); await page.waitForTimeout(700);
  const live = await page.locator('main section[aria-label="Do we have it?"] [role=status]').textContent();
  ok(/instead: 1\. On the register.*2\. Walk to the section.*3\. Not there\?/.test(live), '9. read out whole: ' + live.slice(0, 90) + '…');
  await shot('a11y-p3-have');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
