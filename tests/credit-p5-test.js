// Run: node tests/credit-p5-test.js [screenshot folder]
// fixp5 (bots p13 manager, p14 older clerk with big text): store credit and gift cards at the counter. Demo app on a
// phone (390 wide), store time America/Chicago, clock pinned to Sat Jan 2 2027, 11:04 AM there:
//   A. A manager's "Give store credit" for a Return runs the refund limit: over it nothing is given, it goes to the owner
//      (Need a decision? list + a needed-today ask); under it, it is given and shows on the owner's list
//   B. A refund still waiting for the owner (same phone): giving store credit closes it ("Given as store credit SC-…"),
//      Undo reopens it; the owner's own credit has no limit and no list line; a lot credit shows on the list too
//   C. Selling a gift card: the register steps stay on the page in the green box (open after a redraw) until Done
//   D. Using a card: Undo sits in the green box, no Undo toast on top of it
//   E. The owner's pick (discount or payment) gives the clerk one register step, here and on Ring up a sale
//   F. Money boxes are the standard size with a placeholder that can't pass for a value; Find brings the card into view
//   G. The screen tip says number only at the front desk; no drawer "bill" tip on the gift screens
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

// G (source): the front desk tip no longer offers a name search
{
  const src = fs.readFileSync(path.join(ROOT, 'app/gift.js'), 'utf8');
  const tip = (/gift: '(Type the card number[^']*)'/.exec(src) || [])[1] || '';
  ok(tip && !/or the name/.test(tip) && /Managers can also look a card up by name/.test(tip), 'G. tip: number only, managers by name (' + tip.slice(0, 60) + ')');
}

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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true });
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
  await page.clock.install({ time: new Date('2027-01-02T17:04:00Z') }); // 11:04 AM in Chicago
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(600);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  const log = () => page.evaluate(() => { const S = SSApp.state(); return ((S.handbook || {})[S.site] || {}).awayLog || []; });
  const asks = () => page.evaluate(() => (SSApp.knowAsksAbout ? SSApp.knowAsksAbout(() => true) : []));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.handbook = S.handbook || {};
    const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = [];
    hb.away = Object.assign(hb.away || {}, { lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) });
    S.gift = S.gift || {};
    S.gift[S.site] = { set: {}, cards: [{ id: 'gcu1', no: 'GC-3001-0001', kind: 'gift', amt: 50, day: '2026-12-20', from: 'sold', by: 'Sam', at: '2026-12-20T15:00:00Z', hist: [] }] };
    SSApp.save(true);
  });
  const credit = async (amt, why, note, phone) => {
    const f = page.locator('main details.gccredit');
    if (!(await f.evaluate(d => d.open))) await f.locator('summary').click();
    await f.getByLabel('Amount ($)').fill(amt);
    await f.getByLabel('Why').selectOption(why);
    await f.getByLabel('Note').fill(note || '');
    await f.getByLabel('Phone (managers and the owner only)').fill(phone || '');
    await page.waitForTimeout(150);
    return f;
  };

  // ---------- A. the refund limit on Give store credit ----------
  await step('A', async () => {
    await go('#/gift', 'manager');
    const f = await credit('64.19', 'return', '3-book set, receipt Dec 28', '608-555-0142');
    ok(/A return over \$25\.00 \(your refund limit\) goes to the owner first/.test(flat(await f.innerText())), 'A. the limit is said before the tap');
    await f.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    ok(!(await gift()).some(x => x.kind === 'credit'), 'A. over the limit: no store credit made');
    const L = await log();
    const e = L.find(x => x.sit === 'refund' && x.how === 'credit' && x.amt === 64.19);
    // fixp12 (p21): the phone is kept in the private customer area (custmem gcc, by the ask's id), not on the line
    ok(e && e.ok === false && e.lim === 25 && e.sent && !e.phone && e.hasPh && (await page.evaluate(id => { const S = SSApp.state(); return ((((S.custmem || {})[S.site] || {}).gcc || {})[id] || {}).ph || ''; }, e && e.id)) === '608-555-0142', "A. on the owner's list: store credit $64.19 asked, over the $25 limit, sent");
    const a = (await asks()).find(x => e && x.id === e.askId);
    ok(a && /^TODAY: A customer wants a refund or return: \$64\.19 store credit asked, over the \$25\.00 limit\. Not given yet\./.test(a.q), 'A. a needed-today ask to the owner, like a refund (' + (a ? a.q.slice(0, 90) : 'none') + ')');
    const t = flat(await page.locator('main .gcasked').innerText());
    ok(/Over your \$25\.00 limit: not given\./.test(t) && /Sent to the owner at 11:0\d AM/.test(t), 'A. the page says: not given, sent to the owner (' + t.slice(0, 80) + ')');
    await shot('credit-p5-1-over');
    await page.locator('main .gcasked .gcok').click();
    await page.waitForTimeout(400);
    ok(!(await page.locator('main .gcasked').count()), 'A. Done clears it');
    // under the limit: given, and on the owner's list
    await credit('20', 'return', 'Scuffed cover');
    await page.locator('main details.gccredit').getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    const c1 = (await gift()).find(x => x.kind === 'credit' && x.amt === 20);
    const e2 = (await log()).find(x => c1 && x.id === c1.link);
    ok(c1 && c1.id === 'rt-' + c1.link && e2 && e2.ok === true && e2.how === 'credit' && e2.card === c1.no, "A. under the limit: given, with a line on the owner's list tied to the card");
  });

  // ---------- B. a refund waiting for the owner ----------
  await step('B', async () => {
    const wid = await page.evaluate(() => {
      const S = SSApp.state(),
        q = 'A customer wants a refund or return: $64.19 asked, over the $25.00 limit. Not given yet. Customer: 608-555-0142';
      SSApp.ownerAsk(q, true, false, { quiet: true });
      const k = SSApp.knowMine().find(a => a.q === 'TODAY: ' + q);
      const e = { id: 'wpend', at: new Date(Date.now() - 36e5).toISOString(), sent: new Date(Date.now() - 36e5).toISOString(), by: 'Dana', sit: 'refund', amt: 64.19, lim: 25, ok: false, how: 'full', paid: 'card', phone: '608-555-0142', askId: k && k.id, seen: false };
      S.handbook[S.site].awayLog.unshift(e);
      SSApp.save(true);
      return e.id;
    });
    await go('#/gift', 'manager');
    const f = await credit('15', 'return', 'For the wait', '(608) 555-0142');
    // pass 10 (p21): every ask for this phone is listed (step A's store credit ask too); with two, none is pre-ticked
    const w = f.locator('.gcwaitline', { hasText: '$64.19 refund for this customer' }).filter({ hasNotText: '3-book set' });
    ok((await w.count()) === 1 && /A \$64\.19 refund for this customer is waiting for the owner \(sent 10:0\d AM/.test(flat(await w.innerText())), 'B. the waiting refund is offered (same phone)');
    ok((await f.locator('.gcwaitline').count()) === 2 && !(await f.locator('.gcwaitline input:checked').count()), 'B. two asks for this phone: both listed, none pre-ticked');
    await w.locator('input[type=checkbox]').check();
    ok(await w.locator('input[type=checkbox]').isChecked(), 'B. ticked to close it');
    await shot('credit-p5-2-wait');
    await f.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    const c1 = (await gift()).find(x => x.kind === 'credit' && x.amt === 15);
    let pend = (await log()).find(x => x.id === wid);
    let a = (await asks()).find(x => x.id === pend.askId);
    ok(c1 && pend.gc === c1.no, 'B. the waiting refund is marked given as ' + (c1 && c1.no));
    ok(a && a.done === 'reply' && a.reply.startsWith('Given as store credit ' + c1.no + ' instead'), "B. the owner's ask is closed: " + (a && a.reply));
    ok(/The waiting refund is closed: given as store credit/.test(await txt()), 'B. the page says the refund is closed');
    await page.locator('main .gcgave .gcundo').click();
    await page.locator('main .gcgave .gcundoyes').click(); // fixp6: Undo asks first
    await page.waitForTimeout(400);
    pend = (await log()).find(x => x.id === wid);
    a = (await asks()).find(x => x.id === pend.askId);
    const c2 = (await gift()).find(x => x.id === c1.id);
    const e = (await log()).find(x => x.id === c1.link);
    ok(!pend.gc && a && !a.done && c2.hist.some(x => x.void) && e.undone, 'B. Undo: credit at $0, its list line undone, the refund waits again');
    // an amount the same as a refund sent today also matches (no phone)
    const f2 = await credit('64.19', 'return', '');
    ok((await f2.locator('.gcwaitline').count()) === 2, 'B. same amount sent today: offered too (pass 10: both $64.19 asks listed)');
    await f2.getByLabel('Why').selectOption('lot');
    await page.waitForTimeout(100);
    ok(!(await f2.locator('.gcwaitline').count()), 'B. not a return: not offered');
    // a lot credit by a manager shows on the owner's list
    await f2.getByLabel('Amount ($)').fill('30');
    await f2.getByLabel('Note').fill('Box of paperbacks');
    await f2.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    const lot = (await gift()).find(x => x.from === 'lot');
    const le = (await log()).find(x => lot && x.id === lot.link);
    ok(le && le.sit === 'other' && le.ok === true && /Store credit \(Books bought as a lot\): Box of paperbacks/.test(le.note), "B. a lot credit shows on the owner's list");
    // the owner: no limit, no line
    const n0 = (await log()).length;
    await go('#/gift', 'owner');
    const f3 = await credit('64.19', 'return', 'Owner gave it');
    await f3.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    ok((await gift()).some(x => x.kind === 'credit' && x.amt === 64.19) && (await log()).length === n0, 'B. owner: $64.19 given, nothing added to their own list');
    await go('#/away', 'owner');
    const rv = await txt();
    ok(/✓ Store credit: \$20\.00 · Given on Gift cards: Scuffed cover/.test(rv), 'B. While you were away lists the manager\'s store credit');
  });

  // ---------- C. selling a gift card ----------
  await step('C', async () => {
    await go('#/gift', 'staff');
    const s = page.locator('main details.gcsell');
    await s.locator('summary').click();
    await s.getByLabel('Amount ($)').fill('50');
    await s.getByRole('button', { name: 'Save the card' }).click();
    await page.waitForTimeout(400);
    await page.evaluate(() => SSApp.route()); // a redraw (sync, save) used to close the box and hide the steps
    await page.waitForTimeout(400);
    const box = page.locator('main details.gcsell .gcsold');
    ok((await page.locator('main details.gcsell').evaluate(d => d.open)) && (await box.isVisible()), 'C. after a redraw the box is open and the green box shows');
    ok(/On the register: add a custom item named "Gift card" for \$50\.00, with tax off/.test(flat(await box.innerText())), 'C. the register steps are on the page');
    ok(!(await page.locator('#toasttray button', { hasText: 'Undo' }).count()), 'C. no Undo toast over it');
    await shot('credit-p5-3-sold');
    await box.locator('.gcok').click();
    await page.waitForTimeout(400);
    ok(!(await page.locator('main .gcsold').count()), 'C. Done clears it');
  });

  // ---------- D + E. using a card, the owner's register way ----------
  await step('D', async () => {
    await go('#/gift/gcu1', 'staff');
    const tot = page.getByLabel("This sale's total, with tax ($)");
    const hgt = await tot.evaluate(x => x.getBoundingClientRect().height);
    ok(hgt >= 44 && (await tot.getAttribute('placeholder')) === 'type amount', 'F. total box ' + Math.round(hgt) + 'px, placeholder "type amount"');
    await tot.fill('10');
    await page.getByRole('button', { name: 'Use $10.00' }).click();
    await page.waitForTimeout(600);
    const box = page.locator('main .gcdone');
    ok(/ask the owner which way/.test(flat(await box.innerText())), 'E. not picked yet: "ask the owner which way"');
    ok(!(await page.locator('#toasttray button', { hasText: 'Undo' }).count()) && (await box.locator('.gcundo').count()) === 1, 'D. Undo in the green box, not a toast');
    await shot('credit-p5-4-used');
    await box.locator('.gcundo').click();
    await box.locator('.gcundoyes').click(); // fixp6: Undo asks first
    await page.waitForTimeout(500);
    const g = (await gift()).find(x => x.id === 'gcu1');
    ok(g.hist.length === 2 && g.hist[1].amt === 10 && !(await page.locator('main .gcdone').count()), 'D. Undo puts it back and the box goes');
  });
  await step('E', async () => {
    await go('#/giftlist', 'owner');
    await page.locator('main .gcregway button', { hasText: 'As a custom discount' }).click();
    await page.waitForTimeout(400);
    ok((await page.evaluate(() => SSApp.state().gift[SSApp.state().site].set.reg)) === 'discount', 'E. owner picked: discount');
    await go('#/gift/gcu1', 'staff');
    await page.getByLabel("This sale's total, with tax ($)").fill('5');
    await page.getByRole('button', { name: 'Use $5.00' }).click();
    await page.waitForTimeout(600);
    const t = flat(await page.locator('main .gcdone').innerText());
    ok(/take \$5\.00 off as a custom discount named "Gift card GC-3001-0001"/.test(t) && !/ask the owner/.test(t), 'E. one way for the clerk: ' + t.slice(0, 120));
    await page.locator('main .gcdone .gcok').click();
    await go('#/ringup', 'staff');
    await page.locator('main button[data-k="credit"]').click();
    await page.waitForTimeout(200);
    const r = await txt();
    ok(/custom discount named "Store credit SC-…"/.test(r) && !/Ask the owner which way/.test(r), 'E. Ring up a sale says the same one way');
  });

  // ---------- F + G. Find, the tip strip ----------
  await step('F', async () => {
    await go('#/gift', 'staff');
    await page.locator('main .gclook input').fill('GC-3001-0001');
    await page.getByRole('button', { name: 'Find' }).click();
    await page.waitForTimeout(500);
    const foc = await page.evaluate(() => document.activeElement && document.activeElement.className);
    const top = await page.locator('main .gcfound').evaluate(x => x.getBoundingClientRect().top);
    ok(/gcfoundh/.test(foc || '') && top >= 0 && top < 844, 'F. after Find the result is in view and its heading has focus (' + Math.round(top) + ' px)');
    const lt = flat(await page.locator('main .learnthis, main .lt-mini').first().innerText().catch(() => ''));
    ok(!/Leave the customer's bill/.test(lt), 'G. no drawer bill tip on the gift screen (' + lt.slice(0, 60) + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
