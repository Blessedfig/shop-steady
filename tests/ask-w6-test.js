// Wave 6 (zv298, zv302, zv303, zv295; council r124 B12, B13): the ? box matches loose wording to answers it has
// ("...her gift card, can u ask <owner>" finds Gift card balance with Ask the owner first), states the no-receipt rule,
// sends money and pay questions to the right screen instead of guessing, says "not sure" with I need the owner first and
// no unrelated guides, and knows "time fix" means Asked of you. With nothing waiting, managers see one quiet line
// to Asked of you on Today. A note can go to the owner only (the owner and its author see it). A manager is never told their own time fix
// went to themself, or to text themself.

// Run: node tests/ask-w6-test.js [screenshot folder]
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
  const as = (tier, name) => page.evaluate(([t, n]) => { SSApp.state().tier = t; SSApp.myName = n; }, [tier, name || null]);
  const go = async (tier, hash, name) => { await as(tier, name); await page.evaluate(hh => { location.hash = hh; SSApp.route(); }, hash); await page.waitForTimeout(500); };
  const ask = (tier, q) => page.evaluate(async ([t, q]) => { SSApp.state().tier = t; const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : (a[1] && a[1].href) || 'fn']), list: (r.list || []).map(x => x.t) }; }, [tier, q]);
  const hrefs = r => r.acts.map(a => a[1]).join(' ');
  const main = () => page.locator('main').innerText();
  // A sample owner with a first name, and Max the manager (login "Max", team list "Max Ruiz")
  await page.evaluate(() => { const tm = SSApp.state().shifts.team.main; tm.find(p => p.tier === 'owner').n = 'Pat Example';
    tm.push({ id: 'tmax', n: 'Max Ruiz', tier: 'manager', rate: 15 }); SSApp.save(); });

  // ---------- 1. loose wording finds the answer the app has ----------
  let r = await ask('staff', 'how much is left on her gift card, can u ask pat');
  ok(/Gift card balance/.test(r.t), 'loose gift card wording finds Gift card balance: ' + r.t.split('\n')[0]);
  ok(r.acts[0] && r.acts[0][0] === 'Ask the owner', 'the question says ask the owner, so Ask the owner leads: ' + r.acts.map(a => a[0]).join(' | '));
  await page.evaluate(async () => { SSApp.state().tier = 'staff'; const x = await SSJune.answer('how much is left on her gift card, can u ask pat'); x.acts[0][1](); });
  await page.waitForTimeout(600);
  ok((await page.locator('main textarea').first().inputValue()) === 'A customer is asking what\'s left on their gift card: name / last 4 / amount / when bought', 'Ask the owner is filled in with name / last 4 / amount / when bought');
  await page.evaluate(() => localStorage.removeItem('ss-needowner-draft:' + SSApp.me()));
  r = await ask('staff', 'gift card balance');
  ok(/Gift card balance/.test(r.t) && r.acts[0][0] === 'Look up a card' && r.acts[1][0] === 'Open the full answer', 'plain "gift card balance": the app\'s own lookup, then the answer (fixp9)');

  // no receipt: the short rule, and a button with No receipt picked
  r = await ask('staff', 'no receipt return');
  ok(/no receipt/i.test(r.t) && /store credit/i.test(r.t) && /\$25\.00/.test(r.t) && /I need the owner/.test(r.t), 'no receipt return: the short rule with the owner\'s limit, inline: ' + r.t.split('\n').slice(0, 2).join(' / '));
  await page.evaluate(async () => { SSApp.state().tier = 'staff'; const x = await SSJune.answer('customer wants to return a book with no receipt'); x.acts[0][1](); });
  await page.waitForTimeout(600);
  ok(/away\/refund/.test(await page.evaluate(() => location.hash)) && await page.locator('main [aria-label="Proof they bought it here?"] button[aria-pressed="true"]').innerText() === 'No receipt', 'its button opens the return questions with "No receipt" picked');
  await shot('ask-w6-noreceipt');

  // money and pay: never a guess
  r = await ask('owner', 'how much sales tax do I owe');
  ok(!/^Not sure/.test(r.t) && /#\/books/.test(hrefs(r)) && !/\$\d/.test(r.t), 'how much sales tax do I owe: Tax year, no guessed number: ' + r.t.split('\n')[0]);
  r = await ask('staff', 'how much sales tax do I owe');
  ok(!/#\/books/.test(hrefs(r)), 'staff: no Tax year link');
  r = await ask('staff', 'what is my pay this week');
  ok(/#\/schedule/.test(hrefs(r)) && !r.list.length, 'staff "what is my pay": their own hours and pay, no money guides');
  r = await ask('manager', 'what is my pay');
  ok(/#\/timesheets/.test(hrefs(r)), 'manager "what is my pay": Timesheets');
  r = await ask('owner', 'what is my pay');
  ok(/#\/ownerpay/.test(hrefs(r)), 'owner "what is my pay": Owner pay');

  // not sure: I need the owner first, no unrelated guides
  r = await ask('staff', 'where do I keep track of what I owe my consignors');
  ok(/^Not sure/.test(r.t) && r.acts[0][1] === '#/needowner' && !r.list.length, 'not sure: I need the owner first, no unrelated guides: ' + r.list.join(' | '));

  // "time fix" and "staff asked" mean Asked of you
  r = await ask('manager', 'where are the time fix requests');
  ok(/Asked of you: 0 waiting/.test(r.t) && /#\/asked/.test(hrefs(r)), 'manager "time fix": Asked of you, with how many');
  r = await ask('manager', 'what did staff ask me');
  ok(/Asked of you/.test(r.t) && !/rude/i.test(r.t), 'manager "what did staff ask me": Asked of you, not the rude-coworker answer');

  // ---------- 2. Asked of you on Today, one quiet line with nothing waiting ----------
  await go('manager', '#/home', 'Max');
  const top = await page.evaluate(() => { const c = document.querySelector('main .askedempty'), e = document.querySelector('main .areagroup');
    return !!c && !c.closest('details') && (!e || !!(c.compareDocumentPosition(e) & 4)) && /Asked of you/.test(c.textContent) && !/0 waiting/.test(c.textContent); });
  ok(top, 'manager Today: a line to Asked of you above the tools, not under More, and no zero');
  await go('staff', '#/home');
  ok(!(await page.locator('main .askedempty, main .askedcard').count()), 'staff Today: no Asked of you');

  // ---------- 3. own time fix: never "went to ... Max", and never "text Max" ----------
  await as('manager', 'Max');
  await page.evaluate(() => { SSApp.ownerAsk('TIME FIX: I forgot to clock in. I started at 2:00 PM. Please fix my start time.'); });
  await go('manager', '#/home', 'Max');
  const fl = await page.locator('main .ownfixline').first().innerText();
  ok(/It went to the owner/.test(fl) && !/Max/.test(fl), 'own time fix: it went to the owner, the sender is not named: ' + fl);
  await page.evaluate(() => { const tm = SSApp.state().shifts.team.main; tm.find(p => /^Jordan/.test(p.n)).tier = 'staff'; SSApp.save(); });
  await go('manager', '#/home', 'Max');
  ok(/It went to the owner\./.test(await page.locator('main .ownfixline').first().innerText()), 'the only manager: "It went to the owner."');
  await page.evaluate(() => { const tm = SSApp.state().shifts.team.main; tm.find(p => /^Jordan/.test(p.n)).tier = 'manager'; SSApp.save(); });
  await page.evaluate(() => { const s = SSApp.state().shifts; s.openNote = s.openNote || {}; s.openNote.main = { text: 'Max (manager) 715-555-0101, Pat (owner) 715-555-0100' }; SSApp.save(); });
  await go('manager', '#/needowner', 'Max');
  let t = await main();
  ok(/Can't wait\? Text:\s*Pat \(owner\)/.test(t) && !/Max \(manager\)/.test(t), 'I need the owner: Max is not told to text Max');
  await page.evaluate(() => localStorage.removeItem('ss-needowner-draft:' + SSApp.me()));
  await go('staff', '#/needowner', 'Alex');
  ok(/Max \(manager\) 715-555-0101/.test(await main()), 'staff still see the manager\'s number');

  // ---------- 4. a note to the owner only ----------
  await page.evaluate(() => { SSApp.state().handoff = []; SSApp.state().staffnotes = []; SSApp.save(); });
  await go('staff', '#/handoff', 'Alex');
  ok(!(await page.locator('main .whosees').count()) && /Just for the owner\? Use I need the owner/.test(await main()), 'staff: no owner-only choice, a line to I need the owner');
  await go('manager', '#/handoff', 'Max');
  ok(await page.locator('main .whosees').count() === 1, 'manager: "Who sees this: next shift / owner only"');
  await page.locator('main textarea[name="odd"]').fill('Changed a clerk\'s hours on Dec 21; missed a count on Dec 22');
  await page.locator('main .whosees input[value="owner"]').check();
  await shot('ask-w6-ownernote');
  await page.locator('main button[type="submit"]', { hasText: 'Pass it on' }).click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !SSApp.state().handoff.length && SSApp.state().staffnotes.some(x => x.kind === 'owner' && x.by === 'Max' && /missed a count/.test(x.text))), 'saved as a private note, not a next-shift note');
  await go('staff', '#/home', 'Alex');
  ok(!/missed a count/.test(await main()), 'staff Today: the note is not there');
  await go('staff', '#/handoff', 'Alex');
  ok(!/missed a count/.test(await main()), 'staff Note for next shift: not there either');
  await go('manager', '#/handoff', 'Jordan');
  ok(!/missed a count/.test(await main()), 'another manager does not see it');
  await go('manager', '#/notes', 'Jordan');
  ok(!/missed a count/.test(await main()), 'nor on Notes');
  await go('manager', '#/handoff', 'Max');
  // Wave 9 (zv329 #4): the sender now reads it under Recent notes as "Sent to the owner"
  ok(/Sent to the owner[\s\S]*not seen it yet[\s\S]*missed a count/.test(await main()), 'the author sees it, waiting for the owner');
  await go('owner', '#/home', 'Pat');
  ok(/Note to you from Max[\s\S]*missed a count/.test(await main()), 'owner Today: "Note to you from Max" at the top');
  await shot('ask-w6-owner-today');
  await page.locator('main .ownernote button', { hasText: 'Got it' }).click(); await page.waitForTimeout(400);
  ok(!(await page.locator('main .ownernote').count()), 'Got it clears it from the owner\'s Today');
  await go('manager', '#/handoff', 'Max');
  ok(/seen by the owner/.test(await main()), 'the author sees that the owner saw it');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
