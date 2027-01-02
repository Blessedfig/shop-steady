// Run: NODE_PATH=/opt/node-tools/node_modules node tests/a11y-p9-test.js [screenshot folder]
// Pass 9 (p21, a blind store manager with a screen reader). Demo app, clock pinned to Fri Jan 1 2027, 10 AM:
//   A. Return questions: a tap keeps the focus on the answer tapped (it jumped to the result); "Your answers:" keeps its
//      place from the start (Check doesn't move down) and names every question ("Bought here: yes · Paid: cash")
//   B. Sign-ups: Remove, "has the book" and "Add phone or email" name the person; "×2" is read with the name; the toast
//      says whether a phone was kept; the plan-ahead fold and "How did it go?" are headings
//   C. Today: the big figure is the page heading, "Asked of you" is a heading, "Go: Open …" has no " : "; glance's
//      "Open" and "Add it on Bills" links name their item
//   D. Ask the app: "look up a gift card by customer name" leads with the app's own lookup; numbered steps are a list
//   E. Gift card Find and Check my limit are read out (one status line, short words); over the limit says "Not sent
//      yet", Send says "Sent to the owner"; "Add their name ›" puts the focus in the Name box
//   F. Note to the owner (manager): Needed today / Just so you know / Answer when you can are one radio group;
//      "Solved it myself" names its question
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
  console.log(fails ? fails + ' failed' : 'all passed');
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T10:00:00') }); // pinned clock (CI is UTC)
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
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const snap = sel => page.locator(sel).first().ariaSnapshot();
  const sr = () => page.evaluate(() => (document.getElementById('srsay') || {}).textContent || '');
  const clearRet = () =>
    page.evaluate(() => {
      const S = SSApp.state();
      S.handbook = S.handbook || {};
      (S.handbook[S.site] = S.handbook[S.site] || {}).awayLog = [];
      Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
  const pick = async (q, a) => {
    await page.locator('main .seg[aria-label="' + q + '"] button', { hasText: a }).first().click();
    await page.waitForTimeout(150);
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());

  // ---------- A. return questions ----------
  await step('A', async () => {
    await clearRet();
    await go('#/away/refund', 'staff');
    const ch = page.locator('main .retchosen');
    const y0 = await page.locator('main .chkbtn').evaluate(e => Math.round(e.getBoundingClientRect().top + scrollY));
    ok((await ch.count()) === 1 && (await ch.evaluate(e => getComputedStyle(e).visibility)) === 'hidden', 'A. "Your answers:" holds its place before the first tap');
    const yes = page.locator('main .seg[aria-label="Did they buy it here?"] button', { hasText: 'Yes' });
    await yes.click();
    await page.waitForTimeout(300);
    ok(await yes.evaluate(e => e === document.activeElement), 'A. the focus stays on the answer tapped');
    const y1 = await page.locator('main .chkbtn').evaluate(e => Math.round(e.getBoundingClientRect().top + scrollY));
    ok(y0 === y1, 'A. Check my limit did not move down after the first tap (' + y0 + ' → ' + y1 + ')');
    ok(/Your answers: Bought here: yes · Condition: not yet/.test(flat(await ch.innerText())), 'A. questions not answered say "not yet" (' + flat(await ch.innerText()) + ')');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    const t = flat(await ch.innerText());
    ok(/^Your answers: Bought here: yes · Condition: like new · When: last \d+ days · Proof: receipt · Paid: card$/.test(t), 'A. every question by name (' + t + ')');
    ok((await page.locator('main .seg[aria-label="How did they pay?"] button[aria-pressed=true]').innerText()) === 'Card', 'A. the picked answer is pressed');
    await shot('a11y-p9-1-return');
  });

  // ---------- E1. Check my limit is read out; over the limit: not sent yet, then sent ----------
  await step('E1', async () => {
    await page.locator('main input[aria-label="Amount in dollars"]').fill('5');
    await page.waitForTimeout(200);
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(400);
    ok(/^Yes, refund it the way they paid\./.test(await sr()), 'E. a yes is read out (' + (await sr()) + ')');
    await clearRet();
    await go('#/away/refund', 'staff');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('900');
    await page.waitForTimeout(300);
    const nx = page.locator('main .retpin button.sendnext');
    ok((await nx.getAttribute('aria-label')) === 'Send to the owner. Next: add their phone, then send', 'E. over the limit: the button says the phone box comes next');
    await nx.click();
    await page.waitForTimeout(400);
    ok(/^Over your .* limit: send it to the owner\..* Not sent yet\./.test(await sr()), 'E. "Not sent yet" is read out (' + (await sr()) + ')');
    await page.locator('main button.sendown').click();
    await page.waitForTimeout(400);
    // fixp12 (p21): one message for Send: the pop-up "Sent to the owner at …" (the read-out line no longer repeats it)
    ok((await sr()) === '' && /Sent to the owner at /.test(await page.locator('#toasttray').innerText()), 'E. after Send: one message, "Sent to the owner at …"');
    await clearRet();
  });

  // ---------- E2. gift card Find, Add their name ----------
  await step('E2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.gift = S.gift || {};
      const g = (S.gift[S.site] = S.gift[S.site] || {});
      g.cards = (g.cards || []).filter(x => x.id !== 'p9card');
      g.cards.push({ id: 'p9card', no: 'GC-9009', kind: 'gift', from: 'sold', day: '2026-12-20', amt: 20, hist: [] });
      SSApp.save(true);
    });
    await go('#/gift', 'staff');
    const q = page.locator('main input[type=search]').first();
    await q.fill('GC-9009');
    await page.locator('main .gclook button', { hasText: 'Find' }).click();
    // a slow machine needs longer than 300 ms to read it out (site check, Jan 1): look again for up to 5 seconds
    for (let i = 0; i < 50 && (await sr()) !== 'Found 1 card: GC-9009, $20.00.'; i++) await page.waitForTimeout(100);
    ok((await sr()) === 'Found 1 card: GC-9009, $20.00.', 'E. Find is read out (' + (await sr()) + ')');
    ok((await page.locator('main .gcfound').getAttribute('aria-live')) === null, 'E. the list itself is not read out whole');
    await q.fill('NOPE-1');
    await page.locator('main .gclook button', { hasText: 'Find' }).click();
    await page.waitForTimeout(300);
    ok((await sr()) === 'Not found.', 'E. "Not found." is read out');
    // a manager's return made as store credit: Add their name › lands in the Name box
    await clearRet();
    await go('#/away/refund', 'manager');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Looks read');
    await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'No receipt');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('8');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(500);
    await page.locator('main button', { hasText: /^Make the store credit/ }).click();
    await page.waitForTimeout(400);
    await page.locator('main .gcmade a', { hasText: 'Add their name' }).click();
    await page.waitForTimeout(900);
    ok(await page.locator('main details.gcmgr').evaluate(x => x.open), 'E. "Add their name ›" opens the name box');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Name'), 'E. the focus is in the Name box');
    await clearRet();
  });

  // ---------- B. sign-ups ----------
  await step('B', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.id !== 'evp9');
      S.events.push({ id: 'evp9', site: S.site, plan: true, kind: 'club', date: '2027-01-01', start: '19:00', title: 'Club night p9', cap: 12, signups: [{ id: 'sp91', n: 'Tom Example', qty: 2 }] });
      SSApp.save(true);
    });
    await go('#/events/evp9', 'manager');
    const row = page.locator('main .evsignups li', { hasText: 'Tom Example' });
    ok((await row.getByRole('button', { name: 'Remove Tom Example' }).count()) === 1, 'B. "Remove Tom Example"');
    ok((await row.getByRole('checkbox', { name: 'Tom Example has the book' }).count()) === 1, 'B. "Tom Example has the book"');
    ok((await row.locator('summary').getAttribute('aria-label')) === 'Add phone or email for Tom Example', 'B. "Add phone or email for Tom Example"');
    ok((await row.locator('b').first().innerText()) === 'Tom Example ×2', 'B. the name, then ×2');
    const f = page.locator('main form.evadd');
    await f.locator('input[name=n]').fill('Lin Sample');
    await f.locator('input[name=c]').fill('608-555-0111');
    await f.locator('button[type=submit]').click();
    await page.waitForTimeout(300);
    ok(/Added Lin Sample, phone saved\./.test(await page.locator('#toasttray').innerText()), 'B. "Added Lin Sample, phone saved"');
    await page.locator('main form.evadd input[name=n]').fill('Ana Test');
    await page.locator('main form.evadd button[type=submit]').click();
    await page.waitForTimeout(300);
    ok(/Added Ana Test, no phone or email\./.test(await page.locator('#toasttray').innerText()), 'B. "Added Ana Test, no phone or email"');
    const kept = await page.evaluate(() => {
      const S = SSApp.state();
      const x = S.events.find(e => e.id === 'evp9');
      const s = x.signups.find(y => y.n === 'Lin Sample');
      return ((S.custmem[S.site] || {}).evc || {})[s.id] || null;
    });
    ok(kept && kept.ph === '608-555-0111', 'B. the phone typed with the first sign-up is kept');
    ok(/heading "How did it go\?" \[level=2\]/.test(await snap('main')), 'B. "How did it go?" is a heading');
    await go('#/events', 'manager');
    ok(/heading "\+ Plan an event ahead" \[level=2\]/.test(await snap('main')), 'B. "Plan an event ahead" is a heading');
    await shot('a11y-p9-2-signups');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = S.events.filter(x => x.id !== 'evp9');
      SSApp.save(true);
    });
  });

  // ---------- C. Today and glance ----------
  await step('C', async () => {
    await go('#/home', 'manager');
    const s = await snap('main');
    ok(/heading "\$?[\d,.]+[^"]*" \[level=1\]/.test(s), 'C. the big figure is the page heading (' + (s.match(/heading "[^"]*" \[level=1\]/) || [''])[0] + ')');
    ok(/heading "Asked of you: 0 waiting" \[level=2\]/.test(s) || (await page.locator('main .askedempty').count()) === 0, 'C. "Asked of you" is a heading');
    const goNames = await page.locator('main a.nextgo').evaluateAll(as => as.map(a => a.getAttribute('aria-label') || a.textContent));
    ok(goNames.every(n => /^Go: \S/.test(n) || !/^Go/.test(n)), 'C. "Go: …" reads with no " : " (' + goNames.join(' | ') + ')');
    await go('#/glance', 'manager');
    const opens = await page.locator('main .glauto a').evaluateAll(as => as.map(a => a.getAttribute('aria-label') || a.textContent));
    ok(opens.length > 0 && opens.every(n => /^Open \S/.test(n)), 'C. glance "Open" links name their item (' + opens.join(' | ') + ')');
    const bills = await page.locator('main a', { hasText: 'Add it on Bills' }).evaluateAll(as => as.map(a => a.getAttribute('aria-label')));
    ok(bills.every(n => /^Add .+ on Bills$/.test(n || '')), 'C. "Add it on Bills" names its bill (' + (bills.join(' | ') || 'none shown') + ')');
  });

  // ---------- D. Ask the app ----------
  await step('D', async () => {
    await go('#/home', 'manager');
    const i = page.getByRole('textbox', { name: 'Ask the app' });
    await i.fill('look up a gift card by customer name');
    await i.press('Enter');
    await page.waitForTimeout(1500);
    const bub = page.locator('.junesheet .bub.bot').last();
    const t = flat(await bub.innerText());
    ok(/This app keeps the store's gift cards and store credit\. Look it up first/.test(t), 'D. the app\'s own lookup first (' + t.slice(0, 120) + ')');
    ok((await bub.locator('ol.bubsteps li').count()) >= 3, 'D. the numbered steps are a list');
    const first = await page.locator('.junesheet .junebody').last().locator('.row a').first().innerText();
    ok(first === 'Look up a card', 'D. the first link is "Look up a card" (' + first + ')');
    await page.keyboard.press('Escape');
  });

  // ---------- F. Note to the owner ----------
  await step('F', async () => {
    await page.evaluate(() => {
      Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k));
    });
    await go('#/needowner', 'manager');
    const g = page.locator('main [role=radiogroup]');
    ok((await g.count()) === 1 && (await g.locator('input[type=radio]').count()) === 3, 'F. one radio group with three choices');
    ok(await page.locator('main input[name=askhow][value=plain]').isChecked(), 'F. "Answer when you can" to start');
    await page.locator('main .checkrow', { hasText: 'Needed today' }).locator('input').check();
    await page.locator('main .checkrow', { hasText: 'Just so you know' }).locator('input').check();
    ok(!(await page.locator('main .checkrow', { hasText: 'Needed today' }).locator('input').isChecked()), 'F. picking one unpicks the other');
    await page.locator('main textarea').first().fill('Is the spare tape in the back p9?');
    await page.locator('main input[name=askhow][value=plain]').check();
    await page.locator('main button', { hasText: /^Send to the owner/ }).click();
    await page.waitForTimeout(600);
    const sb = page.locator('main li', { hasText: 'spare tape in the back p9' }).locator('button.solvedme');
    ok((await sb.getAttribute('aria-label')) === 'Solved it myself: Is the spare tape in the back p9?', 'F. "Solved it myself" names its question');
    await shot('a11y-p9-3-note');
  });

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
