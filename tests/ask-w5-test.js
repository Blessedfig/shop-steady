// Wave 5 (zv290, zv292, zv294, zv289; council r123 B12, B13, B14): the ? box says "not sure" on a weak match and
// knows handoff notes and store rules; a starter rule links to writing it (owner) or asking the owner (staff);
// Store rules has a Settings tile; the note for the next shift is a main tile; Recent notes says "No notes yet";
// Gift card balance's "Ask the owner" carries the topic over; I need the owner keeps its buttons still and says "Not sent".

// Run: node tests/ask-w5-test.js [screenshot folder]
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
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const go = async (tier, hash) => { await page.evaluate(([t, hh]) => { SSApp.state().tier = t; location.hash = hh; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(500); };
  const ask = (tier, q) => page.evaluate(async ([t, q]) => { SSApp.state().tier = t; const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : 'fn']) }; }, [tier, q]);
  const hrefs = r => r.acts.map(a => a[1]).join(' ');

  // 1. weak matches and the new topics
  await page.evaluate(() => { SSApp.state().handoff = []; SSApp.save(); });
  let r = await ask('staff', 'where do I find a note my coworker left me');
  ok(!/rude/i.test(r.t) && /No notes yet/.test(r.t) && /#\/handoff/.test(hrefs(r)), 'a note from a coworker: no rude-coworker script, says no notes yet, links the note screen: ' + r.t);
  r = await ask('staff', 'Did anyone leave me a note from the last shift?');
  ok(!/phone/i.test(r.t) && /#\/handoff/.test(hrefs(r)), 'a note from the last shift: not phone charging, links the note screen');
  r = await ask('staff', 'how do I change a store rule');
  ok(!/wrong change/i.test(r.t) && /#\/rules/.test(hrefs(r)) && /#\/needowner/.test(hrefs(r)), 'change a store rule (staff): Store rules and ask the owner, not change-counting');
  r = await ask('owner', 'how do I change a store rule');
  ok(/Edit/.test(r.t) && /#\/rules/.test(hrefs(r)), 'change a store rule (owner): how to edit it on Store rules');
  r = await ask('staff', 'where do I keep track of what I owe my consignors');
  ok(/^Not sure/.test(r.t) && !/phone/i.test(r.t + hrefs(r)) && !/favor/.test(hrefs(r)), 'consignors: "Not sure", no phone charging: ' + r.t + ' ' + hrefs(r));
  await page.evaluate(() => { SSApp.handoffAdd({ left: 'Boxes in the back' }); });
  r = await ask('staff', 'did anyone leave me a note?');
  ok(/newest note is from/.test(r.t), 'with a note: says who left the newest one');
  r = await ask('staff', 'a customer wants to charge their phone');
  ok(/Charge a phone/.test(r.t), 'a clear question still gets its answer');

  // 2. starter rule: owner writes it, staff asks the owner with the topic filled in
  r = await ask('owner', 'a customer wants to charge their phone');
  ok(/#\/rules\/favor/.test(hrefs(r)), 'owner: the starter answer links to writing the store\'s own rule');
  r = await ask('staff', 'a customer wants to charge their phone');
  ok(r.acts.some(a => a[0] === 'Ask the owner'), 'staff: the starter answer offers Ask the owner');
  await page.evaluate(async () => { SSApp.state().tier = 'staff'; const x = await SSJune.answer('a customer wants to charge their phone'); x.acts.find(a => a[0] === 'Ask the owner')[1](); });
  await page.waitForTimeout(600);
  ok(/needowner/.test(await page.evaluate(() => location.hash)) && /Charge a phone/.test(await page.locator('main textarea').first().inputValue()), 'Ask the owner opens I need the owner with the topic written in');
  await page.evaluate(() => localStorage.removeItem('ss-needowner-draft:' + SSApp.me()));
  await go('owner', '#/rules/favor');
  const ta = page.locator('main textarea[name="rule"]');
  ok(/phone/i.test(await ta.inputValue()), '#/rules/favor opens the starter rule ready to write');
  await ta.fill('Phones can charge at the counter outlet. Bags stay with the customer.');
  await page.locator('main button[type="submit"]', { hasText: 'Save rule' }).click(); await page.waitForTimeout(600);
  ok((await page.evaluate(() => location.hash)) === '#/rules' && await page.evaluate(() => SSApp.storeRules().some(x => x.sid === 'favor' && /counter outlet/.test(x.rule))), 'saving it adds the store\'s own rule and goes back to Store rules');
  r = await ask('staff', 'a customer wants to charge their phone');
  ok(/counter outlet/.test(r.t) && !r.acts.some(a => a[0] === 'Ask the owner'), 'after that, Ask answers with the store\'s rule, no starter links');

  // Store rules tile in Settings
  await go('owner', '#/settings');
  ok(await page.locator('main a.tile[href="#/rules"]').count() >= 1, 'Settings has a Store rules tile');

  // 3. note for next shift: a main tile for staff; empty Recent notes says so
  await go('staff', '#/home');
  const t = page.locator('main .bigtiles:not(details .bigtiles) a[href="#/handoff"]');
  ok(await t.count() === 1 && !(await page.locator('main details a[href="#/handoff"]').count()), 'staff Home: Note for next shift is a main tile, not under More');
  const order = await page.locator('main .bigtiles').first().locator('a').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(order.indexOf('#/handoff') > -1 && order.indexOf('#/handoff') <= 3 && order.indexOf('#/ringup') <= 2, 'it sits near Today\'s checklist: ' + order.slice(0, 4).join(' '));
  await shot('ask-w5-home');
  await page.evaluate(() => { SSApp.state().handoff = []; SSApp.save(); });
  await go('staff', '#/handoff');
  ok(/Recent notes\s*No notes yet/.test(await page.locator('main').innerText()), 'Recent notes with none: "No notes yet"');

  // 4. Gift card balance: Ask the owner survives a redraw and carries the topic
  await go('staff', '#/away');
  await page.locator('main').getByText('Gift card balance').last().click(); await page.waitForTimeout(400);
  await page.locator('main input[placeholder^="Write down what happened"]').fill('Customer wants to cash out a $10 gift card');
  await page.locator('main button', { hasText: 'Save note' }).click(); await page.waitForTimeout(300);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400); // a sync redraw
  const link = page.locator('main button', { hasText: 'Need an answer? Ask the owner' });
  ok(await link.count() === 1, 'after a redraw the "Ask the owner" link is still there');
  await link.click(); await page.waitForTimeout(600);
  const q = page.locator('main textarea').first();
  ok(/needowner/.test(await page.evaluate(() => location.hash)) && /^Gift card balance: Customer wants to cash out/.test(await q.inputValue()), 'it opens I need the owner with the topic filled in');
  ok(!(await page.locator('main .startfix').isVisible()), 'no start-time field for a gift card question');
  await q.fill('A customer wants to cash out a gift card balance, can I?'); await page.waitForTimeout(1000);
  ok(!(await page.locator('main .startfix').isVisible()), 'typing a question never shows the start-time field');
  const below = await page.evaluate(() => { const r = document.querySelector('main .readyans'), s = [...document.querySelectorAll('main button')].find(x => /Send to the owner/.test(x.textContent)), l = document.querySelector('main .startfixlink');
    return !!r && !!(s.compareDocumentPosition(r) & 4) && !!(l.compareDocumentPosition(r) & 4); });
  ok(below, '"Maybe already decided" sits below Send and every other button');
  await shot('ask-w5-needowner');
  await q.fill('');
  await page.locator('main button', { hasText: 'Send to the owner' }).first().click(); await page.waitForTimeout(300);
  ok(await page.locator('main .sendfail').isVisible() && /Not sent/.test(await page.locator('main .sendfail').innerText()), 'an empty Send says clearly "Not sent"');
  await page.locator('main .startfixlink').click(); await page.waitForTimeout(200);
  ok(await page.locator('main .startfix').isVisible(), 'the start-time field shows for the clock fix');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
