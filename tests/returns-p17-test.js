// Run: node tests/returns-p17-test.js [screenshot folder]
// fixp17 (bot p39: a Saturday clerk doing returns on the store tablet with big text). Demo app on a tablet (820 x 1180),
// text at 160%, store time America/Chicago, clock pinned to Sat Jan 2 2027, 11:05 AM there:
//   A. Store credit made: no Undo left among the answers; the card opened again from Home starts clean (no last price,
//      note, result or Undo); Undo under "What you asked or decided today" asks by slip number first
//   B. Answer taps keep the page still; a topic found by a word opens its card at the top, the list under it (folded from Home)
//   C. Swap for another book: register steps + what to do about a price difference; Check stays off after "Saved"
//   D. Undo on the card: one clear state (one "Undone" line with Next return; the answers stay for a second try)
//   E. Damaged when bought counts as like new (full refund with a receipt), with "set it aside" words
//   F. Answers not checked yet: "Still the same customer?" + Start a new return
//   G. "← Back to the sale" only when coming from a sale; Note box full width; "Ask the owner when" line
//   H. I need the owner: an app-written draft says "Written for you" and is not brought back after 30 minutes
//   I. Search words: torn page / exchange for a different edition find Return or refund
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.dismiss());
  await page.clock.install({ time: new Date('2027-01-02T17:05:00Z') }); // 11:05 AM in Chicago
  await page.addInitScript(() => {
    const st = () => {
      const e = document.createElement('style');
      e.textContent = 'html{font-size:160% !important}';
      document.head.appendChild(e);
    };
    if (document.head) st();
    else document.addEventListener('DOMContentLoaded', st);
  });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  // a real navigation, the way a person moves (the address changes, the shell draws on hashchange)
  const nav = async hash => {
    await page.evaluate(hs => {
      location.hash = hs;
    }, hash);
    await page.waitForTimeout(700);
  };
  const sy = () => page.evaluate(() => Math.round(scrollY));
  const tap = async loc => {
    await loc.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const bb = await loc.boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(400);
  };
  const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
  const pick = (q, a) => tap(seg(q).filter({ hasText: a }).first());
  const amt = page.locator('main input[aria-label="Amount in dollars"]');
  const note = page.locator('main .retnote input');
  const res = async () => flat(await page.locator('main .awayres').innerText().catch(() => ''));
  const card = async () => flat(await page.locator('main .away-ans').innerText().catch(() => ''));
  const awayLog = () => page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog);
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  const typeIn = async (loc, t) => {
    await tap(loc);
    await page.keyboard.type(t);
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'staff';
    S.handbook = S.handbook || {};
    (S.handbook[S.site] = S.handbook[S.site] || {}).awayLog = [];
    Object.keys(localStorage).filter(k => k.startsWith('ss-ret') || k.startsWith('ss-needowner')).forEach(k => localStorage.removeItem(k));
    SSApp.save(true);
    location.hash = '#/home';
    SSApp.route();
  });
  await page.waitForTimeout(500);

  // ---------- A. store credit, then the next customer ----------
  let cr = null;
  await step('A', async () => {
    await nav('#/away/refund');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'No receipt');
    await typeIn(amt, '16.99');
    await typeIn(note, 'Customer: Test Reader');
    await tap(page.locator('main button.chkbtn'));
    await tap(page.locator('main button', { hasText: /^Make the store credit/ }));
    cr = (await gift()).find(x => x.from === 'return');
    const r = await res();
    ok(cr && r.includes(cr.no), 'A. store credit made (' + (cr && cr.no) + ')');
    ok(!/Undo this/.test(r) && !(await page.locator('main .awayres .retundo').count()), 'A. no Undo left among the answers once the credit is made');
    await shot('returns-p17-1-credit');
    await nav('#/home');
    await page.waitForTimeout(300);
    await nav('#/away/refund');
    const c2 = await card();
    ok((await amt.inputValue()) === '' && (await note.inputValue()) === '', 'A. opened again from Home: no last price or note');
    ok(!/Undo this|Store credit SC-|Saved:/.test(c2) && !(await page.locator('main .retstill').count()), 'A. no last result, Undo or "Still the same customer?" (' + c2.slice(0, 120) + ')');
    ok((await seg('How is it?').filter({ hasText: 'Like new' }).getAttribute('aria-pressed')) === 'false', 'A. the answers are clear too');
    const ub = page.locator('main section[aria-label="What you asked or decided today"] button', { hasText: /Undo \$17\.92/ });
    ok((await ub.count()) === 1, 'A. the credit\'s Undo is under What you asked or decided today');
    await tap(ub);
    const ask = flat(await page.locator('main .undoask').innerText().catch(() => ''));
    ok(cr && ask.includes('already has slip ' + cr.no) && /Take it back\?/.test(ask), 'A. Undo asks first, by slip number (' + ask + ')');
    await shot('returns-p17-2-undoask');
    await tap(page.locator('main .undoask .undono'));
    const still = (await gift()).find(x => x.id === cr.id);
    ok(!(still.hist || []).some(x => x.void) && !(await awayLog())[0].undone, 'A. "No, keep it" changes nothing');
    await tap(page.locator('main section[aria-label="What you asked or decided today"] button', { hasText: /Undo \$17\.92/ }));
    await tap(page.locator('main .undoask .undoyes'));
    const gone = (await gift()).find(x => x.id === cr.id);
    ok((gone.hist || []).some(x => x.void) && (await awayLog())[0].undone, 'A. "Yes, take it back" voids the slip and marks the return taken back');
  });

  // ---------- B. a still page, and a found topic opens at the top ----------
  await step('B', async () => {
    await nav('#/home');
    await nav('#/away/refund');
    const moved = [];
    for (const [q, a] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new'], ['When did they buy it?', 'In the last'], ['Proof they bought it here?', 'Receipt'], ['How did they pay?', 'Card']]) {
      const l = seg(q).filter({ hasText: a }).first();
      await l.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      const y0 = await sy(), bb = await l.boundingBox();
      await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(500);
      moved.push((await sy()) - y0);
    }
    ok(moved.every(d => d === 0), 'B. the page stays still after each answer tap (' + moved.join(',') + ')');
    await nav('#/away');
    ok(!(await page.locator('main .away-ans').count()), 'B. Need a decision? opens on the list, no card under it');
    await page.locator('main input[type="search"]').fill('torn page');
    await page.waitForTimeout(300);
    const rb = page.locator('main .sit-grid button[data-sit="refund"]');
    ok(await rb.isVisible(), 'B. "torn page" finds Return or refund');
    await tap(rb);
    await page.waitForTimeout(500);
    const top = await page.evaluate(() => Math.round(document.querySelector('main .away-ans').getBoundingClientRect().top));
    ok((await page.evaluate(() => location.hash)) === '#/away/refund' && top >= -5 && top < 200, 'B. the tapped topic opens its card at the top (' + top + ' px)');
    ok(await page.evaluate(() => { const c = document.querySelector('main .away-ans'), g = document.querySelector('main .sit-grid'); return !!(c && g && (c.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'B. the topic list is under the card, not above it');
    await nav('#/home');
    await nav('#/away/refund');
    const fold = page.locator('main details.othertopics');
    ok((await fold.count()) === 1 && !(await fold.evaluate(d => d.open)), 'B. opened from Home, the other topics are folded under the card');
    await shot('returns-p17-3-topic');
  });

  // ---------- C. swap for another book ----------
  await step('C', async () => {
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    await pick('Money back, or a swap?', 'Swapping for another book');
    const sw = flat(await page.locator('main .retswap').innerText().catch(() => ''));
    ok(/Orders → find the sale → Return/.test(sw) && /they pay the difference/.test(sw) && /give back the difference to their card/.test(sw), 'C. swap: register steps and the price difference (' + sw.slice(0, 160) + ')');
    ok(/Your answers:.*· Swap/.test(await card()), 'C. the answers line says Swap');
    await typeIn(amt, '18.99');
    await tap(page.locator('main button.chkbtn'));
    await page.waitForTimeout(1700);
    const r = await res(), e = (await awayLog())[0];
    ok(/add the new one to the same exchange/.test(r) && e.swap === true && e.how === 'full', 'C. after Check: the return and the new one rung together, saved as a swap'); // fixp18 (p39)
    ok(await page.locator('main button.chkbtn').isDisabled(), 'C. Check stays off after "Saved" (a lit Check read as still to do)');
    await shot('returns-p17-4-swap');
  });

  // ---------- D. Undo on the card: one clear state ----------
  await step('D', async () => {
    await tap(page.locator('main .awayres .retundo button'));
    const c1 = await card();
    ok(/Undone: Swap \(even exchange\) \(returned one \$18\.99\) taken back/.test(c1), 'D. one "Undone" line'); // fixp18 (p39): a swap says swap
    ok(!/Saved:|Sent to the owner|Next: tap Check/.test(c1), 'D. no "Saved", "Sent" or "Next: tap Check" left (' + c1.slice(0, 160) + ')');
    ok((await amt.inputValue()) === '18.99' && (await page.locator('main .retundone .retnext').count()) === 1, 'D. the amount stays for a second try, with Next return for a new customer');
    await tap(page.locator('main .retundone .retnext'));
    ok((await amt.inputValue()) === '' && !(await page.locator('main .retundone').count()), 'D. Next return: a clean card');
    ok((await awayLog())[0].undone, 'D. the refund is taken back');
    await shot('returns-p17-5-undone');
  });

  // ---------- E. damaged when bought ----------
  await step('E', async () => {
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Damaged when bought');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    const c1 = await card();
    ok(/The rule says: Full refund to their card/.test(c1), 'E. damaged when bought + receipt: full refund, not store credit');
    const d = flat(await page.locator('main .retdmg').innerText().catch(() => ''));
    ok(/Offer a new copy first/.test(d) && /damaged box/.test(d) && /not back on the shelf/.test(d), 'E. "offer a new copy; the damaged box, not the shelf" (' + d + ')'); // fixp18 (p39)
    await pick('How is it?', 'Looks read');
    ok(/The rule says: Store credit/.test(await card()), 'E. looks read stays store credit');
  });

  // ---------- F. answers not checked yet ----------
  await step('F', async () => {
    await nav('#/home');
    await nav('#/away/refund');
    const st = page.locator('main .retstill');
    ok((await st.count()) === 1 && /Still the same customer\?/.test(await st.innerText()), 'F. answers not checked yet: "Still the same customer?"');
    await tap(page.locator('main .retstill .retfresh'));
    await page.waitForTimeout(300);
    ok((await seg('Did they buy it here?').filter({ hasText: 'Yes' }).getAttribute('aria-pressed')) === 'false' && !(await page.locator('main .retstill').count()), 'F. Start a new return clears the answers');
  });

  // ---------- G. back to the sale, Note width, ask-the-owner line ----------
  await step('G', async () => {
    await page.evaluate(() => sessionStorage.setItem('ss-from-sale', String(Date.now())));
    await nav('#/home');
    await nav('#/away/refund');
    ok(!(await page.locator('main .backsale').count()), 'G. no "← Back to the sale" when not coming from a sale');
    await nav('#/ringup');
    await page.evaluate(() => sessionStorage.setItem('ss-from-sale', String(Date.now())));
    await nav('#/away/refund');
    ok((await page.locator('main .backsale').count()) === 1, 'G. "← Back to the sale" when coming from a sale');
    const w = await page.evaluate(() => [document.querySelector('main .retnote input'), document.querySelector('main .away-ans')].map(e => Math.round(e.getBoundingClientRect().width)));
    ok(w[0] > w[1] * 0.8, 'G. the Note box is full width (' + w.join(' of ') + ')');
    ok(/Ask the owner when: it's over your \$25\.00 limit/.test(await card()), 'G. one "Ask the owner when" line on the card');
  });

  // ---------- H. I need the owner drafts ----------
  await step('H', async () => {
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Looks read');
    await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'Receipt');
    await tap(page.locator('main .nocredit button'));
    await page.waitForTimeout(500);
    const t = flat(await page.evaluate(() => document.querySelector('main').innerText));
    ok(/Written for you: check it, then send/.test(t) && !/Your unsent message is back/.test(t), 'H. the app\'s words say "Written for you", not "Your unsent message is back"');
    await page.evaluate(() => {
      const k = SSApp.needOwnerKey();
      const d = JSON.parse(localStorage.getItem(k));
      d.at = Date.now() - 31 * 60e3;
      localStorage.setItem(k, JSON.stringify(d));
    });
    await nav('#/home');
    await nav('#/needowner');
    const q = await page.locator('main textarea').first().inputValue();
    ok(q === '', 'H. 31 minutes later that app-written message is not brought back (' + q.slice(0, 40) + ')');
  });

  // ---------- I. search words ----------
  await step('I', async () => {
    const r = await page.evaluate(() => ['Customer wants to exchange a book for a different edition', 'torn page', 'misprint', 'defective copy'].map(q => (SSApp.findSituations(q, 2)[0] || {}).id));
    ok(r.every(x => x === 'refund'), 'I. exchange / torn / misprint / defective find Return or refund (' + r.join(',') + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
