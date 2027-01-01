// Pass 1 fixes (p01 first shift, p02 holiday rush): front desk help that works under pressure.
// ☰ Menu words readable on a phone; Ask says "check Orders first" when money may have been taken; typing a card in
// follows the owner's Store fact; Low on change has an answer; gift receipt; cash quiz tip counts the real cards;
// Stuck? fixes are short numbered steps with More; the "no rule yet" line is for managers and the owner only.

// Run: node tests/desk-p1-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// contrast ratio of two "rgb(r, g, b)" colors
const lum = c => { const [r, g, b] = c.match(/\d+/g).slice(0, 3).map(n => { const v = n / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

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
  const ask = (tier, q) => page.evaluate(async ([t, q]) => { SSApp.state().tier = t; const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : 'fn']) }; }, [tier, q]);
  const setFact = (k, v) => page.evaluate(([k, v]) => { const f = SSApp.facts; const real = f.get; f.get = (x, s) => x === k ? v : real(x, s); f._real = f._real || real; }, [k, v]);
  const unFact = () => page.evaluate(() => { const f = SSApp.facts; if (f._real){ f.get = f._real; delete f._real; } });

  // 1. ☰ Menu words on a phone
  await go('staff', '#/home');
  await page.click('#menuBtn'); await page.waitForTimeout(300);
  const cols = await page.evaluate(() => [...document.querySelectorAll('#menuLinks a')].map(a => [a.textContent.trim(), getComputedStyle(a).color, getComputedStyle(a.closest('header')).backgroundColor]));
  ok(cols.length > 3 && cols.every(([, c, bg]) => ratio(c, bg) >= 4.5), '1. ☰ Menu screen links contrast at least 4.5:1 on the header (' + cols.slice(0, 2).map(x => x[0] + ' ' + ratio(x[1], x[2]).toFixed(1)).join(', ') + ')');
  await shot('desk-p1-menu');
  await page.click('#menuBtn'); await page.waitForTimeout(200);

  // 2. money taken: check Orders first
  for (const q of ['card declined but customer says money was taken', 'customer says they were charged twice', "it said declined but it went through on her bank app"]) {
    const r = await ask('staff', q);
    ok(/^Check Orders on the register first so you don't charge twice\./.test(r.t) && r.acts.some(a => a[1] === '#/ringup/stuck'), '2. "' + q + '" starts with "Check Orders first"');
  }
  let r = await ask('staff', 'card declined');
  ok(/A card is declined/.test(r.t) && !/Check Orders on the register first/.test(r.t), '2. a plain decline still gets the decline steps');
  ok(!(await page.evaluate(() => SSApp.askCharged('how much tax is charged on books'))), '2. "tax is charged" is not a money-taken question');

  // 3. card reader down: typing a card in follows the owner's Store fact
  ok(await page.evaluate(() => !!SSFactsData.FACTS['money.card_by_hand'] && SSFactsData.FACTS['money.card_by_hand'].see === 'staff' && SSFactsData.FACTS['money.card_by_hand'].def === 'unsure'), '3. Store fact money.card_by_hand (staff can read it, not decided by default)');
  await go('staff', '#/ringup/stuck');
  let st = await page.locator('main .ringstuck').innerText();
  ok(/The card reader stops working\?[\s\S]*Card only\? Type it in on the register\./.test(st), '3. not decided: a dropped reader offers typing the card in, like a decline');
  await setFact('money.card_by_hand', 'no'); await go('staff', '#/ringup/stuck');
  st = await page.locator('main .ringstuck').innerText();
  ok(/Card only\? Take cash, or hold the item\./.test(st) && !/Type it in on the register/.test(st) && /Try once more, or they pay cash\./.test(st), '3. owner said no: no typing cards in, for a dropped reader or a decline');
  await go('staff', '#/away/registerdown');
  ok(/The owner says don't type cards in/.test(await page.locator('main').innerText()), '3. the reader card on Need a decision? shows the owner\'s answer');
  r = await ask('staff', 'the card reader stopped working and they only have a card');
  await unFact();
  await go('owner', '#/away/registerdown');
  ok(await page.locator('main .byhand a[href="#/facts"]').count() === 1, '3. owner, not decided yet: a link to choose it in Store facts');

  // 4. low on change
  r = await ask('staff', 'we are low on change');
  ok(/Low on change at the register/.test(r.t) && /any time of day/.test(r.t) && r.acts.some(a => a[1] === '#/away/lowchange'), '4. Ask: "low on change" gets the Low on change steps');
  ok((await ask('staff', 'running out of quarters')).t.includes('Low on change'), '4. "running out of quarters" too');
  await go('staff', '#/away/lowchange');
  let t = await page.locator('main').innerText();
  ok(/Spare change: The owner hasn't said where yet\. Ask a manager\./.test(t) && await page.locator('main .lowchange button').count() === 1, '4. the card says where the rolls are (not set yet) and has "Tell the manager: need change"');
  await setFact('money.change_where', 'Rolls in the office drawer. A manager opens the safe.'); await go('staff', '#/away/lowchange');
  ok(/Spare change: Rolls in the office drawer/.test(await page.locator('main').innerText()), '4. once the owner fills it in, the card shows it');
  await go('staff', '#/ringup/stuck');
  ok(/Low on change\?[\s\S]*Spare change: Rolls in the office drawer/.test(await page.locator('main .ringstuck').innerText()), '4. Stuck? on Ring up has Low on change with the same answer');
  await unFact();
  await go('staff', '#/away/lowchange');
  await page.locator('main .lowchange button').click(); await page.waitForTimeout(500);
  ok((await page.evaluate(() => location.hash)) === '#/needowner' && /Need change at the register/.test(await page.evaluate(() => [...document.querySelectorAll('main textarea')].map(x => x.value).join(' '))), '4. the button fills "Need change at the register" on I need the owner');
  ok(!(await page.evaluate(() => /In the morning the drawer/.test(SSApp.ringSteps.stuck.join(' ')))), '4. no morning-only wording');
  ok(await page.evaluate(() => { const v = SSFactsData.FACTS['money.change_where']; return v && v.nocode; }), '4. the spare-change fact refuses codes');

  // 5. gift receipt
  ok(await page.evaluate(() => /A gift\? Tap Gift receipt\./.test(SSApp.ringSteps.cash.join(' ')) && /A gift\? Tap Gift receipt\./.test(SSApp.ringSteps.card.join(' '))), '5. receipt steps: "A gift? Tap Gift receipt."');

  // 6. cash quiz tip counts the real cards
  const n = await page.evaluate(() => SSApp.cashTrainSize());
  await page.evaluate(() => { localStorage.removeItem('shop-steady-tips'); const S = SSApp.state(); if (S.ramp) S.ramp.tips = {}; if (SSApp.setHelpLevel) SSApp.setHelpLevel('new'); SSApp.save(true); });
  await go('staff', '#/cashtrain');
  t = await page.locator('main').innerText();
  ok(t.includes('answer ' + n.qs + ' questions'), '6. the page says ' + n.qs + ' questions');
  const tip = await page.locator('main aside.coach').innerText().catch(() => '');
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  ok((new RegExp(words[n.cards] + ' short cards and ' + words[n.qs] + ' quick questions', 'i').test(tip)), '6. the tip agrees: ' + (tip.replace(/\s+/g, ' ') || '(tip already seen)'));

  // 7. Stuck? short steps with More
  await go('staff', '#/ringup/stuck');
  const items = await page.$$eval('main .stucklist > li', ls => ls.map(l => ({ q: (l.querySelector(':scope > b') || {}).textContent || '', steps: [...l.querySelectorAll('.stuckshort li')].map(x => x.textContent), more: !!l.querySelector('details.stuckmore'), open: (l.querySelector('details.stuckmore') || {}).open })));
  ok(items.length >= 7 && items.every(x => x.q && x.steps.length >= 1 && x.steps.length <= 3 && x.more && !x.open), '7. every Stuck? fix: a question, 1-3 numbered steps, More folded');
  ok(items.every(x => x.steps.every(s => s.split(/\s+/).length <= 9)), '7. each short step is 9 words or fewer');
  await page.locator('main .stucklist > li').nth(2).locator('summary').click(); await page.waitForTimeout(200);
  ok(/check Orders first so you don't charge twice/.test(await page.locator('main .stucklist > li').nth(2).innerText()), '7. More opens the full steps');
  await shot('desk-p1-stuck');

  // 8. "no rule yet" line only for managers and the owner
  await go('staff', '#/away/declined');
  ok(!/hasn't written their own rule/.test(await page.locator('main').innerText()), '8. staff: no "the owner hasn\'t written" line on a card');
  r = await ask('staff', 'a customer was rude to me what do i do');
  ok(!/hasn't written their own rule/.test(r.t), '8. staff: none in Ask answers');
  await go('staff', '#/ringup/giftcard');
  ok(await page.locator('main #giftcard .starter-mark').count() === 0, '8. staff: none on Sell a gift card');
  await go('manager', '#/away/declined');
  ok(/hasn't written their own rule/.test(await page.locator('main').innerText()), '8. manager: still sees it, with the way to write one');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
