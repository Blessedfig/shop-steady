// Fixes from the zero-experience bot test (Dec 10): a 19-year-old with no store experience couldn't run the store
// alone. Each check is one of her dead ends.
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
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  await page.addInitScript(() => new MutationObserver(() => document.querySelectorAll('details.tillout-fold:not([open])').forEach(d => { d.open = true; })).observe(document, { subtree: true, childList: true })); // Dec 27 anchor 8: count-out folds until the shift's end
  page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.depositFor && window.SSApp.ringSteps && document.querySelector('main .view'));
  await page.waitForTimeout(1500);
  const txt = () => page.locator('main').innerText();
  const open = (tier, hash) => page.evaluate(([t, hs]) => { const A = SSApp; A.state().tier = t; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === hs) A.route(); else location.hash = hs; }, [tier, hash]).then(() => page.waitForTimeout(500)).then(() => page.evaluate(() => document.querySelectorAll('details.othertopics').forEach(d => { d.open = true; })));
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;

  // 1. ring up a cash sale on the real register
  await open('staff', '#/home');
  ok(await page.locator('main a[href="#/ringup"]').count() > 0, 'Front desk home has a "Ring up a sale" button (a main tile since round 15)');
  await open('staff', '#/ringup');
  let t = await txt();
  ok(/Tap Checkout/.test(t) && /Tap Cash/.test(t) && /Tap Accept/.test(t) && /Count the change into their hand/.test(t), 'cash steps name the register\'s buttons: Checkout, Cash, Accept, then count back the change');
  await shot('beginner-ringup-phone');
  await page.getByRole('button', { name: 'Card', exact: true }).click(); await page.waitForTimeout(150);
  ok(/Tap Card/.test(await txt()), 'card steps switch in');
  await open('staff', '#/till');
  ok(/Step by step on the register/.test(await txt()), 'the Cash drawer links to the register steps');
  // Ask answers it right here (demo too, no question used)
  await open('staff', '#/ask');
  const ask = async q => { await page.fill('textarea[aria-label="Your question"]', q); await page.click('button:has-text("Ask")'); await page.waitForTimeout(300); return page.locator('.askmsg.bot').last().innerText(); };
  let a = await ask('which button do I press for cash?');
  ok(/Tap Checkout/.test(a) && /Tap Cash/.test(a) && /Open Ring up a sale/.test(a), 'Ask: "which button for cash" gets the register steps and a link');
  a = await ask('what is a float?');
  ok(/stays in the drawer to make change/.test(a), 'Ask: "what is a float" in plain words');
  a = await ask('what does shrink mean');
  ok(/disappears without being sold/.test(a), 'Ask: shrink in plain words');

  // 2. a box nobody expected
  await page.evaluate(() => { const S = SSApp.state(); S.receiving = (S.receiving || []).filter(x => x.site !== S.site); SSApp.save(true); if (window.SSAllIn) SSAllIn.expected = () => []; });
  await open('staff', '#/checkin');
  t = await txt();
  ok(!/tell a shift lead/i.test(t) && /A box nobody expected/.test(t), 'no dead end: "A box nobody expected?" is right there');
  await shot('beginner-surprise-phone');
  await page.fill('input[aria-label="Who the box is from"]', 'Faire');
  await page.click('button:has-text("Start checking it in")'); await page.waitForTimeout(500);
  ok(/#\/checkin\/.+/.test(await page.evaluate(() => location.hash)) && /A box nobody expected/.test(await txt()), 'it starts a check-in for the box');
  await page.fill('main input[aria-label="Barcode"]', '9780000000200'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const msg = await page.locator('main .msg.big').innerText();
  ok(/✓/.test(msg) && !/Not on the slip/.test(msg), 'scanning an item counts it, without "not on the slip" alarms');
  // round 8: who it's from stays on the screen, and an unknown barcode asks for the title on the cover
  ok(/From:\s*Faire/.test(await page.locator('main .fromline').innerText()), 'the sender typed before starting shows on the check-in (as text, round 12)');
  await page.fill('main input[aria-label="Barcode"]', '9781111111113'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  const tbox = page.locator('main input[placeholder="Type the title"]');
  if (await tbox.count()){ await tbox.first().fill('Test Book Title'); const sv = page.locator('main .titleask button', { hasText: 'Save title' }); if (await sv.count()) await sv.first().click(); else await tbox.first().press('Tab'); await page.waitForTimeout(300); } // w29: the title ask right after the scan has Save title
  await shot('beginner-surprise-title-phone');
  ok(/Test Book Title/.test(await txt()), 'an unknown barcode can be named with the title on the cover');

  // 3. the deposit
  const dep = await page.evaluate(() => { const A = SSApp; A.depositFor(1); const m = A.state().people.margin; delete m.depUnder; delete m.depPct;
    const r = [A.depositFor(40).amount, A.depositFor(8).amount];
    m.depUnder = 20; m.depPct = 0.5; r.push(A.depositFor(15).amount, A.depositFor(40).amount, A.depositFor(15).text); delete m.depUnder; delete m.depPct; return r; });
  ok(dep[0] === 8 && dep[1] === 5, 'default rule: 20% with a $5 floor ($40 -> $8, $8 -> $5)');
  ok(dep[2] === 0 && dep[3] === 20 && /no deposit under \$20/.test(dep[4]), 'owner rule "none under $20, 50% otherwise" is followed and said');
  await open('owner', '#/pricing');
  ok(/No deposit for orders under/.test(await txt()), 'owner sets the deposit rule on Order pricing');

  // 4. opening and closing
  const shiftSrc = fs.readFileSync(path.join(ROOT, 'app/shifts.js'), 'utf8');
  ok(/open:\['Get in and unlock[^\]]*[Cc]lock in/.test(shiftSrc), 'opening list (new stores) includes clock-in');
  ok(/close:\[[^\]]*[Cc]lock out/.test(shiftSrc), 'closing list (new stores) ends with clock-out');
  ok(/door code/i.test(shiftSrc.match(/open:\['Get in[^\]]*\]/)[0]) && /alarm/i.test(shiftSrc.match(/open:\['Get in[^\]]*\]/)[0]), 'opening steps start with getting in: door code or key, and the alarm if there is one');

  // 5. drawer: words, and what to do with the cash after counting out
  await open('staff', '#/till');
  ok(/What do these words mean/.test(await txt()), 'Cash drawer explains float, drop, paid-out');
  await page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; const st = (S.till.sites[S.site] = S.till.sites[S.site] || {}); const me = SSApp.me(); (S.till.trained = S.till.trained || {})[me] = new Date().toISOString();
    (st.sessions = st.sessions || []).push({ id: 'x1', site: S.site, who: me, inAt: new Date(Date.now() - 4 * 36e5).toISOString(), inTotal: 150, events: [], sales: 3.5, refunds: 0, outTotal: 153.5, expected: 153.5, diff: 0, closeAt: new Date().toISOString(), closedBy: me, left: 150, toSafe: 3.5 }); SSApp.save(true); });
  await open('staff', '#/till');
  t = await txt(); if (!/deposit envelope/.test(t)) console.log(t.slice(0, 900));
  ok(/Put \$3\.50 in the deposit envelope/.test(t) && /Leave \$150(\.00)? in the drawer/.test(t), 'after counting out: "Put $3.50 in the deposit envelope... Leave $150 in the drawer" stays on screen');

  // Round 2 (bot playtest with 4 variants, Dec 10)
  // a. a short drawer says what to do, with a note box
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; const x = st.sessions[st.sessions.length - 1]; x.outTotal = 133.5; x.diff = -20; x.left = 133.5; x.toSafe = 0; SSApp.save(true); });
  await open('staff', '#/till');
  t = await txt();
  ok(/Count it again/.test(t) && /Don't add your own money/.test(t) && !/initials on the envelope/.test(t), 'short drawer: what to do is on screen (and no envelope line when nothing goes in one)');
  await page.fill('input[aria-label="What might have happened"]', 'maybe gave change for a 20 as a 10');
  await page.click('button:has-text("Save note")'); await page.waitForTimeout(400);
  ok(/Your note: maybe gave change/.test(await txt()), 'the note saves and shows');
  // b. count-in typed wrong: checked first, then a recount; the checklist ticks itself
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; delete st.floatAsk; SSApp.save(true); });
  await open('staff', '#/till');
  await page.fill('input[name="b20"]', '5'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(300);
  // council r109: clocked out, the first Start pauses with Clock in now; "Count without clocking in" goes on
  ok(await page.locator('.clockpause').count() === 1, 'clocked out: Start pauses once with Clock in now');
  await page.click('.clockpause button:has-text("Count without clocking in")'); await page.waitForTimeout(300);
  const started = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.length; });
  ok(await started() === 0 && /should be \$150/.test(await page.locator('.toast, [role="status"], .inoff').allInnerTexts().then(x => x.join(' '))), 'count-in that does not match is checked first, not saved');
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(400);
  ok(await started() === 1 && /Typed it wrong\? Recount/.test(await txt()), 'tapping again keeps it, and a recount is offered');
  await page.click('summary:has-text("Recount")'); await page.fill('input[aria-label="Recounted total, in dollars"]', '150'); await page.click('button:has-text("Save the recount")'); await page.waitForTimeout(400);
  ok(/Counted in: \$150\.00/.test(await txt()), 'the recount replaces the total');
  const ticked = await page.evaluate(() => { const L = SSShifts.lists().open, i = L.findIndex(t => /drawer in/i.test(t)); const S = SSApp.state(); const k = S.site + ':' + new Date().toLocaleDateString('en-CA'); return i >= 0 && !!(((S.shifts || {}).checks || {})[k] || {})['open' + i]; });
  ok(ticked, 'counting the drawer in ticks it on the opening checklist');
  // c. Ask: returns and a short drawer have answers
  await open('staff', '#/ask');
  a = await ask('customer wants to return a book with no receipt');
  ok(/Need a decision\?/.test(a), 'Ask: a no-receipt return points to the owner\'s rule');
  a = await ask('my drawer is $20 short');
  ok(/Count it again/.test(a), 'Ask: a short drawer gets what to do');
  // d. an order when the book can't be found: what to say, the deposit, and it shows up under Customer wants
  await open('staff', '#/wantbook');
  await page.fill('textarea[aria-label="What did they ask for"]', 'zzqx no such book');
  await page.fill('input[aria-label="Customer name"]', 'Ruth Ann');
  await page.fill('input[aria-label="Phone or email"]', '715-555-0177');
  await page.locator('main .seg button').first().click(); await page.waitForTimeout(300);
  ok(await page.inputValue('input[aria-label="Customer name"]') === 'Ruth Ann', 'picking the needed-by date keeps the name typed');
  await page.click('main button:has-text("Find it")'); await page.waitForTimeout(1200);
  t = await txt();
  ok(/What to tell them/.test(t) && /Deposit taken now/.test(t), 'no price yet: what to tell them, the deposit rule and a box for money taken');
  await page.fill('input[aria-label="Deposit taken now, in dollars"]', '10');
  await page.click('button:has-text("Save it as a request")'); await page.waitForTimeout(400);
  await open('staff', '#/cwant');
  t = await txt();
  ok(/Saved requests/.test(t) && /Ruth Ann/.test(t) && /\$10\.00 deposit taken/.test(t), 'the saved request is listed under Customer wants, with the deposit');
  await shot('beginner-saved-requests-phone');

  // Round 3 (four more variants, Dec 10)
  await open('staff', '#/ringup');
  t = await page.evaluate(() => document.querySelector('main').textContent);
  ok(/card reader stops working/.test(t) && /big bill/i.test(t) && !/Those wait for them/.test(t), 'Ring up: Stuck? covers a dead card reader and a big bill; returns point to the owner\'s rule');
  await open('staff', '#/ask');
  a = await ask('the card reader is not working and a customer is waiting');
  ok(/Offer cash/.test(a), 'Ask: card reader down gets 1-2-3 steps');
  a = await ask('someone paid for a $4 bookmark with a $100 bill');
  ok(/anything smaller, or a card/.test(a) && /feel it, tilt it/.test(a), 'Ask: a $100 bill gets what to do');
  await open('staff', '#/pickup');
  await page.fill('input[aria-label="Customer name or phone"]', 'Zebulon Nobody'); await page.waitForTimeout(300);
  t = await txt();
  ok(/Another name in the household/.test(t) && /hold shelf/.test(t) && !/Ask a shift lead to add them/.test(t), 'pickup not found: tries other names, the title and the hold shelf');
  // count-out survives a reload, and an empty count is checked first
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = [{ id: 'd1', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 36e5).toISOString(), inTotal: 150, inWant: 150, events: [], sales: null, refunds: null }]; SSApp.save(true); });
  await open('staff', '#/till');
  await page.fill('input[name="sales"]', '0'); await page.fill('input[name="b20"]', '3');
  await page.reload(); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await page.waitForTimeout(1200);
  await open('staff', '#/till');
  ok(await page.inputValue('input[name="b20"]') === '3' && /Picked up where you left off/.test(await txt()), 'a reload mid count-out keeps what was typed');
  await page.fill('input[name="b20"]', ''); await page.locator('input[name="b20"]').dispatchEvent('input');
  await page.click('button:has-text("Finish my drawer")'); await page.waitForTimeout(300);
  const closed = () => page.evaluate(() => { const S = SSApp.state(); return !!S.till.sites[S.site].sessions[0].closeAt; });
  ok(!(await closed()), 'an empty count-out is checked before it is saved as short');
  // round 8: $1 short (inside the store's limit) asks once to count again, and the note is kept
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b5"]', '1'); await page.fill('input[name="b1"]', '4');
  await page.locator('input[name="b1"]').dispatchEvent('input');
  await page.click('button:has-text("Finish my drawer")'); await page.waitForTimeout(300);
  ok(!(await closed()), 'a small difference asks to count again before it is kept');
  await page.fill('input[name="outnote"]', 'Gave $1 too much change at 2 pm');
  await page.click('button:has-text("Finish my drawer")'); await page.waitForTimeout(400);
  const kept = await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions[0]; return [!!x.closeAt, x.outNote, x.diff]; });
  ok(kept[0] && kept[1] === 'Gave $1 too much change at 2 pm' && kept[2] === -1, 'second Finish keeps the count and the note (' + kept.join(' | ') + ')');
  // What-ifs: the results stay on screen after a redraw
  await open('staff', '#/room/whatifs');
  for (let i = 0; i < 5; i++) { await page.locator('.rw-choices button').first().click(); await page.waitForTimeout(150); await page.locator('.rw-lock button.btn:not(.ghost):not(.quiet)').last().click(); await page.waitForTimeout(150); }
  ok(/of 5 right/.test(await txt()), 'What-ifs ends on a results screen');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(/of 5 right/.test(await txt()) && !/What-if 1 of 5/.test(await txt()), 'the results stay after a redraw (no jump back to 1 of 5)');

  // a sync redraw keeps unsaved typing and picks (Team voice: "Question" came back as "Idea")
  await open('staff', '#/teamvoice');
  const kind = await page.locator('main select[name="kind"] option').nth(1).getAttribute('value');
  await page.selectOption('main select[name="kind"]', kind); await page.fill('main textarea[name="what"]', 'Where is the alarm code kept?');
  await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(300);
  ok(await page.inputValue('main textarea[name="what"]') === 'Where is the alarm code kept?' && await page.inputValue('main select[name="kind"]') === kind, 'a sync redraw keeps what was typed and picked');

  // 6. Need a decision? opens its answer where you are looking
  await open('staff', '#/away');
  const btn = page.locator('.sit-grid button').first();
  await btn.click(); await page.waitForTimeout(900);
  const vis = await page.evaluate(() => { const r = document.querySelector('.away-ans').getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight * 0.6; });
  ok(vis, 'the answer scrolls into view after a tap');

  // 7. Round 4 (8 bots, Dec 10): one "I need the owner" door, saved orders findable, opening alone, returns, order draft
  await open('staff', '#/home');
  t = await txt();
  ok(/I need the owner/.test(t) && /Need a decision\?/.test(t), 'Home shows I need the owner and Need a decision?');
  await open('staff', '#/needowner');
  await page.fill('main textarea[aria-label="What do you need the owner for?"]', 'Where is the shop key kept?');
  await page.click('text=Send to the owner'); await page.waitForTimeout(500);
  t = await txt();
  ok(/My questions/.test(t) && /Where is the shop key kept\?/.test(t) && /Waiting/.test(t), 'I need the owner lists my question as waiting');
  await page.evaluate(() => SSApp.jotAdd('The Wild Robot', 'Ruth Ann', '715-555-0177', { needBy: '2026-12-12', paid: 5 }));
  await open('staff', '#/pickup');
  await page.fill('input[aria-label="Customer name or phone"]', 'Ruth'); await page.waitForTimeout(300);
  t = await txt();
  ok(/Saved requests \(not ordered yet\)/.test(t) && /The Wild Robot/.test(t) && /\$5\.00 deposit taken/.test(t), 'Pickup finds a saved request with its deposit');
  await open('staff', '#/cwant');
  t = await txt();
  ok(/Saved requests \(\d+\) ↓/.test(t) && /needed by/.test(t), 'Customer wants shows saved requests at the top, with the date');
  await open('staff', '#/checklists');
  await page.locator('.seg button', { hasText: /^Opening/ }).first().click(); await page.waitForTimeout(300);
  t = await txt();
  ok(/Opening alone/.test(t), 'the opening checklist has an Opening alone card');
  await open('staff', '#/away');
  if (!(await page.locator('text=Looks read or used').count())) { await page.locator('.sit-grid button', { hasText: /refund/i }).first().click(); await page.waitForTimeout(800); } // section 6 may have it open already
  await page.locator('[aria-label="Did they buy it here?"] button', { hasText: /^Yes$/ }).click(); await page.click('text=Looks read or used'); await page.click('text=In the last 30 days'); await page.locator('button', { hasText: /^No receipt/ }).first().click(); await page.waitForTimeout(200);
  t = await txt();
  ok(/Store credit( if it's \$[\d.]+ or less)?\./.test(t), 'a read book with no receipt gets store credit, not a refund');
  await open('staff', '#/wantbook');
  const ta = page.locator('main textarea').first();
  if (await ta.count()) {
    await ta.fill('Project Hail Mary'); await page.waitForTimeout(200);
    await page.reload(); await page.waitForFunction(() => window.SSApp && !document.getElementById('app').hidden); await page.waitForTimeout(800);
    await open('staff', '#/wantbook');
    ok(/Picked up where you left off/.test(await txt()) && (await page.locator('main textarea').first().inputValue()) === 'Project Hail Mary', 'a customer order survives a reload');
  } else ok(false, 'wantbook has a text box');

  // 8. Round 5 (8 more bots): over-limit discount, decisions list, gift return, closing words, owner prompt
  await open('staff', '#/away');
  await page.locator('.sit-grid button', { hasText: /discount/i }).first().click(); await page.waitForTimeout(600);
  await page.fill('.away-ans input[aria-label="Discount in percent"]', '20');
  await page.locator('.away-ans button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(300);
  t = await txt();
  ok(/You can offer up to 10% now/.test(t) && /Send to the owner \(needed today\)/.test(t), 'over the discount limit: offer what you can, and send it in one tap');
  await page.locator('text=Send to the owner (needed today)').click(); await page.waitForTimeout(300);
  ok(/Sent to the owner( ✓| at )/.test(await txt()), 'the send button confirms');
  await open('staff', '#/away');
  ok(/What you asked or decided today/.test(await txt()), 'Need a decision? lists what I decided today');
  await page.locator('.sit-grid button', { hasText: /refund/i }).first().click(); await page.waitForTimeout(600);
  if (!(await page.locator('text=Gift receipt').count())) { await page.locator('.sit-grid button', { hasText: /refund/i }).first().click(); await page.waitForTimeout(600); }
  await page.locator('.away-ans [aria-label="Did they buy it here?"] button', { hasText: /^Yes$/ }).click(); for (const w of ['Like new or unopened', 'In the last 30 days', 'Gift receipt (it was a present)']) await page.locator('.away-ans button', { hasText: w }).first().click();
  await page.waitForTimeout(200);
  t = await page.locator('main').textContent(); // w15: the full rule and register steps sit in a "Why?" fold
  ok(/Store credit( if it's \$[\d.]+ or less)?, or swap it/.test(t) && /On the register:/.test(t), 'a gift return gets store credit, with the register steps');
  await open('staff', '#/checklists');
  await page.locator('.seg button', { hasText: /^Closing/ }).first().click(); await page.waitForTimeout(300);
  ok(/we close in 10 minutes/.test(await txt()), 'the last-customer step carries the words to say');
  ok(await page.evaluate(() => typeof SSShifts.openNoteMissing === 'function' && SSShifts.openNoteMissing() === true), 'the app knows the Opening alone card is still empty (owners get asked)');

  // 9. Round 6 (8 more bots): split payment, starter answers for odd moments, a safe line when nothing is written
  await open('staff', '#/ringup');
  await page.locator('button', { hasText: 'Both' }).first().click(); await page.waitForTimeout(200);
  ok(/Some cash, rest on card/.test(await txt()) && /Only the cash part goes in the drawer/.test(await txt()), 'Ring up a sale covers part cash, part card');
  await open('staff', '#/away');
  t = await txt();
  ok(['small injury', 'wrong change', 'Where\'s my order', 'restroom', 'feels off', 'Alarm, lock', 'can\'t get in'].every(w => t.includes(w)), 'Need a decision? has the odd moments new people hit alone');
  await page.locator('.sit-grid button', { hasText: 'restroom' }).first().click(); await page.waitForTimeout(500);
  ok(/staff only/.test(await txt()), 'the restroom answer gives a kind sentence');
  await page.locator('.sit-grid button', { hasText: 'Something else' }).first().click(); await page.waitForTimeout(500);
  await page.fill('.away-ans input[placeholder="What do you need to know?"]', 'zzq a question nobody wrote down');
  await page.locator('.away-ans button', { hasText: /^Ask$/ }).first().click(); await page.waitForTimeout(400);
  t = await txt();
  ok(/If a customer is waiting, say/.test(t) && /Send it now as needed today/.test(t) && !/Ask The owner/.test(t), 'nothing written: a safe line to say and one tap to the owner');
  ok(/Sent to the owner's list/.test(t) && /Their answer shows under I need the owner/.test(t), 'asking says it was sent and where the answer shows');
  await page.locator('.away-ans button', { hasText: 'Send it now as needed today' }).first().click(); await page.waitForTimeout(300);
  ok(/Sent with "needed today" at/.test(await txt()), 'sending it as needed today says so, once');

  // 10. Round 7 (8 more bots): seven more odd moments, Ask routes to them, needed-by "Tomorrow" and weekday buttons
  await open('staff', '#/away/lostchild');
  t = await txt();
  ok(/Watch the door/.test(t) && /call 911/.test(t), '#/away/lostchild opens the lost-child steps');
  ok(['stealing', 'check', 'picking up for a friend', 'sell us used books', 'website order', 'card reader'].every(w => t.includes(w)), 'Need a decision? lists theft, checks, pickup for a friend, used-book sellers, website returns, a dead register');
  const routes = await page.evaluate(() => ['older lady wants to pay $42 by personal check', 'a mom cant find her 5 year old kid', 'teen pocketed a manga in his backpack', 'counter tablet is dead after the power flicker', 'man wants to sell a box of used books', 'return a puzzle from a website order', 'someone picking up a special order for her friend'].map(q => (SSApp.askLocal(q) || {}).href || 'none'));
  ok(routes.join() === ['#/away/check', '#/away/lostchild', '#/away/theft', '#/away/registerdown', '#/away/buyused', '#/away/webreturn', '#/away/pickupother'].join(), 'Ask sends each round-7 surprise to its rule (' + routes.join(' ') + ')');
  await open('staff', '#/wantbook');
  t = await txt();
  ok(/Tomorrow/.test(t) && /By \w{3}/.test(t), 'needed-by offers Tomorrow and by-a-day buttons');
  await open('staff', '#/pickup');
  ok(/picking up for a friend/.test(await txt()), 'Customer pickup says what to check when someone picks up for a friend');

  // 11. Round 8: seven more everyday asks, a word box on Need a decision?, a make-change helper
  const routes8 = await page.evaluate(() => ['a man keeps asking for my personal number', 'her card was declined twice', 'can you hold these until payday', 'the school is tax exempt and has a form', 'can I get gift wrap and a gift receipt', 'can I film a tiktok in here', 'will you donate a basket for the school raffle'].map(q => (SSApp.askLocal(q) || {}).href || 'none'));
  ok(routes8.join() === ['uncomfortable', 'declined', 'holds', 'taxexempt', 'giftwrap', 'filming', 'donation'].map(x => '#/away/' + x).join(), 'Ask sends each round-8 ask to its rule (' + routes8.join(' ') + ')');
  await open('staff', '#/away/uncomfortable');
  ok(/can't give that out/.test(await txt()), 'someone making staff uncomfortable: words to say');
  await page.fill('main input[type=search]', 'tax');
  const shown = await page.evaluate(() => [...document.querySelectorAll('.sit-grid button')].filter(b => !b.hidden).map(b => b.dataset.sit));
  ok(shown.includes('taxexempt') && shown.length < 8, 'the word box narrows the situations (' + shown.join(',') + ')');
  const ch = await page.evaluate(() => SSApp.changeFor(15.25, 20.25));
  ok(ch && ch.change === 5 && ch.parts.join() === '1 $5 bill', 'make change: $20.25 on $15.25 is one $5 bill');
  ok(ch.extra === 0.25 && (await page.evaluate(() => SSApp.changeFor(16, 21).extra)) === 1, 'make change explains the odd amount (extra $0.25 for an even $5; $21 on $16)');
  const ch2 = await page.evaluate(() => SSApp.changeFor(17.5, 20));
  ok(ch2.parts.join() === '2 $1 bills,2 quarters' && ch2.steps.join() === ['$17.75', '$18.00', '$19.00', '$20.00'].join(), 'make change counts up from the total (' + ch2.steps.join(' ') + ')');
  await open('staff', '#/wantbook');
  ok(/Tomorrow \(\w{3} \d+\)/.test(await txt()), 'Tomorrow shows its weekday');
  // after saving a request (lookup down or not found), one tap tells the owner with the details
  await page.locator('button', { hasText: /^Tomorrow/ }).first().click(); await page.waitForTimeout(200);
  await page.fill('textarea[aria-label="What did they ask for"]', 'zzq some book nobody lists');
  await page.fill('input[aria-label="Customer name"]', 'Pat Test'); await page.fill('input[aria-label="Phone or email"]', '715-555-0100');
  await page.locator('button', { hasText: 'Find it' }).first().click(); await page.waitForTimeout(2500);
  const saveReq = page.locator('button', { hasText: 'Save it as a request' });
  if (await saveReq.count()){ await saveReq.first().click(); await page.waitForTimeout(500); }
  t = await txt();
  ok(/Special order to look up: zzq some book nobody lists for Pat Test/.test(t) && /needed by/.test(t) && /Tell the owner now/.test(t), 'after saving, the details stay with a Tell the owner now button');
  ok(!/needed today\)/.test(t) && /(Do it: this one is needed soon|Not needed\. The owner will see it)/.test(t), 'the button says what it does, not a date');
  await page.locator('button', { hasText: 'Tell the owner now' }).first().click(); await page.waitForTimeout(300);
  await shot('beginner-saved-tellowner-phone');
  ok(/Sent to the owner ✓/.test(await txt()), 'Tell the owner now confirms');

  // 12. Council-backed (Dec 12): when Ask has no answer, a line to say to a waiting customer and an optional call back.
  await page.evaluate(() => { location.hash = '#/ask'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('textarea[aria-label="Your question"]', 'Do we plow the alley behind the building ourselves?');
  await page.locator('main button', { hasText: /^Ask$/ }).first().click(); await page.waitForTimeout(2500);
  t = await txt();
  ok(/If a customer is waiting, say:/.test(t) && /as soon as I can/.test(t), 'no answer still gives a line to say to the customer');
  await page.fill('input[aria-label="Their name and number"]', 'Pat 715-555-0100');
  await page.locator('button', { hasText: 'Save for a call back' }).first().click(); await page.waitForTimeout(300);
  ok(/Saved for the owner ✓/.test(await txt()), 'call back saved for the owner');
  await shot('beginner-ask-holdline-phone');

  // 13. Round 9 (council-backed): five more starters, everyday words find them, and a search never comes up empty.
  await page.evaluate(() => { location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(400);
  const vis9 = async () => page.$$eval('.sit-grid button', bs => bs.filter(b => !b.hidden).map(b => b.dataset.sit));
  for (const [word, sit] of [['dizzy', 'faint'], ['smashed', 'broke'], ['sticker', 'pricetag'], ['gift card', 'giftcard'], ['walmart', 'coupon']]) {
    await page.fill('main input[type=search]', word); await page.waitForTimeout(150);
    ok((await vis9()).includes(sit), '"' + word + '" finds ' + sit);
  }
  await page.fill('main input[type=search]', 'zzq allergic reaction'); await page.waitForTimeout(150);
  t = await txt(); ok(/Anyone sick, hurt or unsafe/.test(t) && /911/.test(t), 'no match with a health word: safety first');
  await page.fill('main input[type=search]', 'zzq layaway'); await page.waitForTimeout(150);
  t = await txt(); ok(/Nothing written for that yet/.test(t) && /Something else/.test(t), 'no match at all: a line to say and where to send it');
  await page.fill('main input[type=search]', ''); await page.waitForTimeout(150);
  await page.locator('.sit-grid button[data-sit="faint"]').click(); await page.waitForTimeout(400);
  t = await txt(); ok(/Don't make them stand up/.test(t) && /Call 911/.test(t), 'faint answer: stay, sit, 911 if unsure');
  await shot('beginner-away-faint-phone');

  // 14. Round 9 (council-backed): the surprise box's sender field has a visible label, and what's typed carries over.
  await page.evaluate(() => { location.hash = '#/checkin'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.evaluate(() => { const d = document.querySelector('.surprisebox'); if (d) d.open = true; });
  ok(await page.locator('.surprisebox label', { hasText: 'Who is it from?' }).count() > 0, 'surprise box: the sender field has a visible label');
  await page.fill('input[aria-label="Who the box is from"]', 'Ingram');
  await page.locator('button', { hasText: 'Start checking it in' }).first().click(); await page.waitForTimeout(500);
  ok(/From:\s*Ingram/.test(await page.locator('main .fromline').innerText()), 'the sender carries over to the next screen');

  // 15. Round 10 (council-backed): the return helper asks where it was bought, and the amount check agrees with it.
  await page.evaluate(() => { location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.locator('.sit-grid button[data-sit="refund"]').click(); await page.waitForTimeout(400);
  await page.locator('[aria-label="Did they buy it here?"] button', { hasText: 'Somewhere else' }).click(); await page.waitForTimeout(200);
  t = await txt(); ok(/No refund: it wasn't bought here/.test(t), 'bought elsewhere: a firm, kind no');
  await page.fill('input[aria-label="Amount in dollars"]', '18'); await page.locator('.away-ans button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(200);
  t = await txt(); ok(!/Yes, go ahead/.test(t), 'the amount check never says yes for something bought elsewhere');
  await page.locator('[aria-label="Did they buy it here?"] button', { hasText: /^Yes$/ }).click();
  await page.locator('[aria-label="How is it?"] button', { hasText: 'Like new' }).click();
  await page.locator('[aria-label="When did they buy it?"] button', { hasText: 'In the last 30 days' }).click();
  await page.locator('[aria-label="Proof they bought it here?"] button', { hasText: 'No receipt' }).click(); await page.waitForTimeout(200);
  await page.locator('.away-ans button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(200);
  t = await txt(); ok(/Yes, as store credit \(not cash\)/.test(t), 'no receipt: the amount check says store credit, not cash');
  await shot('beginner-return-elsewhere-phone');

  // 16. Round 10 (council-backed): scrolling with a mouse wheel over a focused money box never changes the number.
  await page.evaluate(() => { location.hash = '#/ringup'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'number'; i.step = '0.01'; i.id = 'wheeltest'; i.value = '21.49'; document.querySelector('main').prepend(i); });
  await page.focus('#wheeltest'); const bx = await page.locator('#wheeltest').boundingBox();
  await page.mouse.move(bx.x + 5, bx.y + 5); await page.mouse.wheel(0, 120); await page.waitForTimeout(200);
  ok(await page.inputValue('#wheeltest') === '21.49', 'a mouse wheel over a focused money box leaves the number alone');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
