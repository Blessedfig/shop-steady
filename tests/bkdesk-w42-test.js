// Run: node tests/bkdesk-w42-test.js [screenshot folder]
// Dec 31 bookstore playtests (b01, b02, b03), front desk and used books round 42:
//   1. No-receipt return: the amount box asks for the price on the sticker, and the credit adds the store's sales tax
//      (said in the line under the box). The owner's rule "before tax" keeps it at the sticker price. The logged
//      decision is the credit, with the sticker price kept beside it. With a receipt the box is the receipt total.
//   2. Hold: a date past the store's limit warns right under Hold until, before Save (also on a typed date).
//   3. Safety: "You can do this one:" names the check whose Done is beside it.
//   4. Price used books: We paid shows the cash offer as a hint only (an untouched box saves no cost; "Use this offer"
//      or typing saves one), the book and the pile say "Offer $X cash or $Y
//      store credit", the owner sets the shares; an ISBN nobody knows says "Set it aside for the owner" (owner: "Look
//      it up before you buy"), never "very rare and worth a lot".
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route('https://openlibrary.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: /9780140449136/.test(r.request().url()) ? '{"docs":[{"title":"The Odyssey","author_name":["Homer"]}]}' : '{"docs":[]}' }));
  await c.route(/^https:\/\/(?!shop\.test|openlibrary\.org)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await ready();
  await page.evaluate(() => { const S = SSApp.state(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); S.shifts.punches[S.site] = []; SSApp.save(true); });
  const rate = await page.evaluate(() => +SSApp.salesTax() || 0);
  const m2 = v => '$' + v.toFixed(2);

  // ---------- 1. no-receipt return ----------
  const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
  const pick = async (q, a) => { await seg(q).filter({ hasText: a }).first().click(); await page.waitForTimeout(150); };
  const amtBox = () => page.locator('main input[aria-label="Amount in dollars"]');
  const lab = () => page.locator('main label.f', { has: page.locator('input[aria-label="Amount in dollars"]') }).innerText();
  const noRec = async () => {
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Looks read'); await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'No receipt');
  };
  const clean = () => page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {}); hb.awayLog = [];
    Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  await step('1', async () => {
    ok(rate > 0, '1. the demo store has a sales tax rate (' + rate + '%)');
    await clean(); await go('#/away/refund', 'staff');
    ok(/How much/.test(await lab()) && !/sticker/i.test(await lab()), '1. before the receipt question: "How much"');
    await noRec();
    await amtBox().fill('18'); await page.waitForTimeout(200);
    const want = Math.round(18 * (100 + rate)) / 100;
    const l1 = await lab();
    ok(/^Price on the sticker/.test(l1) && !/Receipt total/.test(l1), '1. no receipt: the box says "Price on the sticker" (' + l1.replace(/\s+/g, ' ') + ')');
    ok(l1.includes('Store credit: ' + m2(want) + ' ($18.00 + ' + rate + '% sales tax).') && /rule doesn't say, so tax is added/.test(l1), '1. the line says the credit with tax, and why tax is added');
    await shot('bkdesk-w42-norec');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500);
    const e = await page.evaluate(() => { const S = SSApp.state(), x = S.handbook[S.site].awayLog.find(y => y.sit === 'refund'); return x && { amt: x.amt, sticker: x.sticker, how: x.how }; });
    ok(e && e.amt === want && e.sticker === 18 && e.how === 'credit', '1. the decision logged is the credit ' + m2(want) + ', sticker $18 kept (' + JSON.stringify(e) + ')');
    ok(await amtBox().inputValue() === '18', '1. the box keeps the sticker price after Check (no tax added twice)');
    await pick('Proof they bought it here?', 'Receipt');
    const l2 = await lab();
    ok(/^How much/.test(l2) && /Receipt total, tax included/.test(l2), '1. with a receipt: "How much" and the receipt total line (' + l2.replace(/\s+/g, ' ').slice(0, 90) + ')');
    // the owner's rule says before tax
    await clean(); await go('#/rules', 'owner');
    await page.locator('main details.ownrule textarea[name="rule"]').fill('Returns: no receipt means store credit for the sticker price, before tax.');
    // pass 7/8: the form now has a Save rule under the box and one in the why fold; use the first
    await page.locator('main details.ownrule button', { hasText: 'Save rule' }).first().click(); await page.waitForTimeout(600);
    await go('#/away/refund', 'staff');
    await noRec(); await amtBox().fill('12'); await page.waitForTimeout(200);
    ok(/Store credit: \$12\.00\. Your store's rule says no tax added\./.test(await lab()), '1. owner\'s rule "before tax": credit stays $12.00 (' + (await lab()).replace(/\s+/g, ' ') + ')');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500);
    const e2 = await page.evaluate(() => { const S = SSApp.state(), x = S.handbook[S.site].awayLog.find(y => y.sit === 'refund'); return x && [x.amt, x.sticker || null]; });
    ok(JSON.stringify(e2) === '[12,null]', '1. logged $12, no tax added (' + JSON.stringify(e2) + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].rules = (S.handbook[S.site].rules || []).filter(r => !/sticker price, before tax/.test(r.rule)); SSApp.save(true); });
    await clean();
  });

  // ---------- 2. hold limit before Save ----------
  await step('2', async () => {
    await go('#/home', 'staff');
    await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
    const box = page.locator('input[aria-label="A customer wants"]').first();
    await box.fill('hold Dune for Sam 555-555-0111'); await box.press('Enter'); await page.waitForTimeout(300);
    const warn = page.locator('label.f:visible', { has: page.locator('input[aria-label="Hold until"]') }).locator('.holdlong');
    ok(await warn.count() === 1 && await warn.isHidden(), '2. a date inside the 3 days: no warning by the date');
    // typed as on a phone keyboard: an input event, no change yet
    await page.evaluate(() => { const i = [...document.querySelectorAll('input[aria-label="Hold until"]')].find(x => x.offsetParent); i.value = '2027-01-09'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(150);
    ok(await warn.isVisible() && /past the store's 3-day hold limit: ask for a deposit/.test(await warn.innerText()), '2. a far date warns right under Hold until, before Save (' + (await warn.innerText()) + ')');
    await shot('bkdesk-w42-hold');
    await page.locator('input[aria-label="Deposit taken, in dollars"]:visible').fill('10'); await page.waitForTimeout(150);
    ok(/with a deposit: OK/.test(await warn.innerText()), '2. with a deposit typed: "with a deposit: OK"');
    await page.locator('main button.holdmax:visible').click(); await page.waitForTimeout(150);
    // fixp1 (p02): the warning now says what it was set to, so the room stays and nothing moves
    ok(await warn.isHidden() || /Set to .*3-day limit/.test(await warn.innerText()), '2. "Use the 3-day limit" clears the warning (' + (await warn.innerText()) + ')');
  });

  // ---------- 3. safety row names its check ----------
  await step('3', async () => {
    const r = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.shifts.punches[S.site] = [];
      S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: {}, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true);
      const el = SSApp.upkeepDueLine('close'); if (!el) return null;
      return [...el.querySelectorAll('.up-safety p[data-task]')].map(p => ({ id: p.dataset.task, yours: (p.querySelector('.up-yours') || {}).textContent || '', done: (p.querySelector('button[aria-label^="Done:"]') || {}).textContent || '' })); });
    const ex = (r || []).find(x => x.id === 'exits'), em = (r || []).find(x => x.id === 'emlights');
    ok(ex && ex.yours === 'You can do this one: Walk the exit routes.' && ex.done === 'Done: Walk the exit routes', '3. "You can do this one: Walk the exit routes." beside its Done (' + JSON.stringify(ex) + ')');
    ok(!em || (!em.yours && !em.done), '3. the exit signs row (shift lead) has no "You can do this one" (' + JSON.stringify(em) + ')');
  });

  // ---------- 4. used books: what to offer ----------
  await step('4', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.usedin = S.usedin || {}; S.usedin[S.site] = { lines: [] }; SSApp.save(true); });
    await go('#/usedin', 'staff');
    const isbn = page.getByLabel('ISBN of the used book');
    await isbn.fill('9780140449136'); await isbn.press('Enter'); await page.waitForSelector('#ub-draft input[aria-label="Title"]');
    await page.getByLabel('New price printed on the book').fill('17.99'); await page.getByLabel('New price printed on the book').dispatchEvent('change');
    await page.getByRole('radio', { name: 'Good', exact: true }).click(); await page.waitForTimeout(150);
    const paid = page.getByLabel('What we paid for each one'), offer = () => page.locator('#ub-draft .ub-offer').innerText();
    ok(await page.getByLabel('Sticker price').inputValue() === '6.00' && await paid.inputValue() === '' && await paid.getAttribute('placeholder') === '1.50', '4. $6 sticker: We paid stays empty, $1.50 (25%) only as a hint (' + (await paid.inputValue()) + ')');
    ok(/Offer \$1\.50 cash or \$2\.10 store credit \(the lesson's guide; the owner can change it\)\./.test(await offer()), '4. "Offer $1.50 cash or $2.10 store credit" (' + (await offer()) + ')');
    await page.getByLabel('Sticker price').fill('8'); await page.waitForTimeout(100);
    ok(await paid.inputValue() === '' && await paid.getAttribute('placeholder') === '2.00' && /Offer \$2\.00 cash or \$2\.80/.test(await offer()), '4. the offer follows the sticker price ($8 → $2.00)');
    // security: an untouched box saves no cost (a donated book must not get a cost nobody paid)
    await page.getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(200);
    const l0 = await page.evaluate(() => { const S = SSApp.state(); return S.usedin[S.site].lines[0]; });
    ok(l0 && l0.cost === null && l0.price === 8, '4. untouched We paid: no cost saved (' + JSON.stringify(l0 && [l0.price, l0.cost]) + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.usedin[S.site].lines = []; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(300);
    await isbn.fill('9780140449136'); await isbn.press('Enter'); await page.waitForSelector('#ub-draft input[aria-label="Title"]');
    await page.getByRole('radio', { name: 'Good', exact: true }).click(); await page.waitForTimeout(150);
    await page.getByLabel('Sticker price').fill('10'); await page.waitForTimeout(100);
    await page.locator('#ub-draft button.ub-useoffer', { hasText: 'Use this offer: $2.50' }).click(); await page.waitForTimeout(100);
    ok(await paid.inputValue() === '2.50', '4. "Use this offer" fills We paid with $2.50');
    await page.getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(200);
    const l = await page.evaluate(() => { const S = SSApp.state(); return S.usedin[S.site].lines[0]; });
    ok(l && l.cost === 2.5 && l.price === 10, '4. the tap saves the cost: price $10, we paid $2.50 (' + JSON.stringify(l && [l.price, l.cost]) + ')');
    const pileOff = await page.locator('main .ub-pileoffer').innerText();
    ok(/Offer \$2\.50 cash or \$3\.50 store credit for the pile \(the lesson's guide\)/.test(pileOff), '4. the pile: "Offer $2.50 cash or $3.50 store credit" (' + pileOff + ')');
    await shot('bkdesk-w42-pile');
    // an ISBN nobody knows
    await isbn.fill('9780000000002'); await isbn.press('Enter'); await page.waitForSelector('#ub-draft input[aria-label="Title"]');
    const t = await page.locator('#ub-draft').innerText();
    // pass 7/8: the not-found text is now "No record found. Type the title and price below to price it, or set it aside for the owner."
    ok(/Not found/.test(t) && /No record found\./.test(t) && /set it aside for the owner\./.test(t) && !/rare|worth a lot/.test(t), '4. staff: "Not found … Set it aside for the owner." (no "rare")');
    await go('#/usedin', 'owner');
    const t2 = await page.locator('#ub-draft').innerText();
    ok(/Look it up before you buy/.test(t2) && !/Set it aside for the owner/.test(t2), '4. owner: "Look it up before you buy"');
    // the owner sets the shares
    await page.locator('main details.card summary', { hasText: 'Pricing rules' }).click();
    const cash = page.getByLabel('Offer in cash: percent of our price');
    ok(await cash.inputValue() === '25' && await page.getByLabel('Offer in store credit: percent of our price').inputValue() === '35', '4. starting guess 25% cash / 35% store credit');
    await cash.fill('30'); await cash.dispatchEvent('change'); await page.waitForTimeout(150);
    const set = await page.evaluate(() => { const S = SSApp.state(), s = S.usedin[S.site].set; return [s.offerCash, !!s.offerAt]; });
    ok(JSON.stringify(set) === '[0.3,true]', '4. the owner\'s 30% is saved (' + JSON.stringify(set) + ')');
    await go('#/usedin', 'manager');
    ok(/Offer \$3\.00 cash .* \(the owner's rule\)/.test(await page.locator('main .ub-pileoffer').innerText()), '4. the pile uses the owner\'s share ($3.00 cash)');
    await page.locator('main details.card summary', { hasText: 'Pricing rules' }).click();
    ok(await page.getByLabel('Offer in cash: percent of our price').isDisabled(), '4. a manager sees the offer shares but can\'t change them');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
