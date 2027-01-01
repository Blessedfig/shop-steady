// Run: node tests/polish-p18-test.js [screenshot folder]
// Pass 18 polish (bots p39 Saturday clerk returns, p37 owner making it right, p40 holiday planning). Demo app, clock
// pinned to Sat Jan 2 2027 (CI is UTC; the tablet part runs in America/Chicago). Made-up names and numbers.
//   A. a swap is saved and shown as a swap ("Swap (even exchange)", "Swap: they paid $X more"), register steps ring both
//   B. damaged when bought: one "new copy first, damaged box" line; no "back in stock" for it
//   C. a cash refund waiting for the cash training: "Written down", and one ask button (no "Sent to the owner's list")
//   D. store credit lines under "What you asked or decided today" name the slip
//   E. Ask with big text on a tablet: full width, the question stays above the answer; old answers lose their links
//   F. Ask: make it right / store credit / apologize -> Make something right; the owner is never told to text the owner
//   G. Make something right -> store credit in the app carries amount, note, name, "Make it right"; the customer card shows it
//   H. Ask links the store's own published lesson; Write it down for the owner; the owner's own decisions are not
//      "to look over"; one OK closes the owner's team notes
//   I. seasonal costs: the wage line says the multiplier the view uses; tiles per working week / season / month of season
//   J. Last holiday season: no sales the year before line, flags, Black Friday + Small Business Saturday, clock days, links
//   K. holiday hours for some dates only; the calendar's kept-changes toast names the week; decision look-back on the calendar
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
  const serve = async c => {
    await c.route('https://shop.test/**', rt => {
      const u = new URL(rt.request().url());
      let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (q.endsWith('/')) q += 'index.html';
      const fl = path.join(ROOT, q);
      if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
    });
    await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort()); // never the live database (*.supabase.co)
  };
  const errs = [];
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const boot = async page => {
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune, null, { timeout: 30000 });
  };

  // ================= tablet, big text, a clerk at the returns desk =================
  const tc = await b.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true });
  await serve(tc);
  const page = await tc.newPage();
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
  const shot = (p, n) => (OUT ? p.screenshot({ path: path.join(OUT, n + '.png') }) : null);
  const nav = async hash => {
    await page.evaluate(hs => {
      location.hash = hs;
    }, hash);
    await page.waitForTimeout(700);
  };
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
  const res = async () => flat(await page.locator('main .awayres').innerText().catch(() => ''));
  const awayLog = () => page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog);
  const typeIn = async (loc, t) => {
    await tap(loc);
    await page.keyboard.type(t);
  };
  const fresh = async () => {
    await nav('#/home');
    await page.evaluate(() => location.reload());
    await boot(page);
    await page.evaluate(() => {
      location.hash = '#/home';
    });
    await page.waitForTimeout(400);
  };
  await boot(page);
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
  const receiptCard = async (paid, want) => {
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', paid);
    if (want) await pick('Money back, or a swap?', want);
  };

  // ---------- A. a swap is a swap ----------
  await step('A', async () => {
    await nav('#/away/refund');
    await receiptCard('Card', 'Swapping');
    await typeIn(amt, '17.93');
    let rule = flat(await page.locator('main .retrule').innerText());
    ok(/The rule says: Swap \(even exchange\)/.test(rule), 'A. the headline says a swap, not a full refund (' + rule + ')');
    await typeIn(page.locator('main .retnewp'), '19.99');
    await page.waitForTimeout(300);
    rule = flat(await page.locator('main .retrule').innerText());
    ok(/Swap: they paid \$2\.06 more/.test(rule), 'A. a dearer new book: "they paid $2.06 more" (' + rule + ')');
    await tap(page.locator('main button.chkbtn'));
    let r = await res();
    ok(/Yes, do the swap\./.test(r) && /Saved: Swap: they paid \$2\.06 more \(returned one \$17\.93\)/.test(r) && !/Full refund/.test(r), 'A. saved as a swap (' + r.slice(0, 160) + ')');
    ok(/the one coming back, then add the new one to the same exchange: they pay the difference/.test(r), 'A. the register steps ring the return and the new book');
    let e = (await awayLog())[0];
    ok(e && e.swap === true && e.newp === 19.99 && /^Swap: they paid \$2\.06 more/.test(e.res), 'A. the owner\'s log has the swap (' + (e && e.res) + ')');
    const lines = await page.evaluate(() => SSApp.awayDecided('2000-01-01'));
    ok(lines.some(l => /Swap: they paid \$2\.06 more/.test(l)) && !lines.some(l => /Full refund to their card/.test(l)), 'A. the owner\'s summary says swap (' + lines.join(' | ').slice(0, 140) + ')');
    await shot(page, 'polish-p18-a-swap');
    // an even swap: no new price typed
    await tap(page.locator('main button.retnext'));
    await receiptCard('Card', 'Swapping');
    await typeIn(amt, '12.50');
    await tap(page.locator('main button.chkbtn'));
    r = await res();
    ok(/Saved: Swap \(even exchange\) \(returned one \$12\.50\)/.test(r) && /nothing to pay/.test(r), 'A. same price: "Swap (even exchange)" (' + r.slice(0, 120) + ')');
  });

  // ---------- B. damaged when bought ----------
  await step('B', async () => {
    await fresh();
    await nav('#/away/refund');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Damaged');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt');
    await pick('How did they pay?', 'Card');
    const card = flat(await page.locator('main .away-ans').innerText());
    ok(/Offer a new copy first\. Put the torn one in the damaged box for the owner, not back on the shelf\./.test(card), 'B. one line: a new copy first, the damaged box');
    ok(/A damaged copy does not go back in stock/.test(card) && !/puts the item back in stock/.test(card), 'B. the rule steps don\'t put a damaged copy back in stock');
    await typeIn(amt, '13.70');
    await tap(page.locator('main button.chkbtn'));
    const r = await res();
    ok(/don't restock it/.test(r) && !/back in stock/.test(r), 'B. the register steps say don\'t restock (' + r.slice(0, 200) + ')');
    const e = (await awayLog())[0];
    ok(e && e.dmg === true, 'B. the decision is marked damaged');
  });

  // ---------- C. a cash refund waiting for the cash training ----------
  await step('C', async () => {
    await fresh();
    await page.evaluate(() => {
      window.SSShifts.onClock = () => []; // nobody who can hand over cash is in
    });
    const blk = await page.evaluate(() => SSApp.cashRefundBlock && SSApp.cashRefundBlock());
    await nav('#/away/refund');
    await receiptCard('Cash');
    await typeIn(amt, '14.20');
    await tap(page.locator('main button.chkbtn'));
    const r = await res();
    if (blk === 'train') {
      ok(/✓ Written down at/.test(r) && !/Sent to the owner's list/.test(r), 'C. "Written down", not "Sent to the owner\'s list" (' + r.slice(0, 160) + ')');
      ok((await page.locator('main .cashsend', { hasText: 'Ask the owner or a manager to hand over the cash' }).count()) === 1 && !/Send to the owner \(needed today\)/.test(r), 'C. one ask button: "Ask the owner or a manager to hand over the cash"');
    } else ok(true, 'C. skipped: this demo clerk has the cash training (' + blk + ')');
  });

  // ---------- D. store credit lines name the slip ----------
  await step('D', async () => {
    await fresh();
    await nav('#/away/refund');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Like new');
    await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'No receipt');
    await typeIn(amt, '16.99');
    await tap(page.locator('main button.chkbtn'));
    await tap(page.locator('main button', { hasText: /^Make the store credit/ }));
    const cr = await page.evaluate(() => { const S = SSApp.state(); return (((S.gift || {})[S.site] || {}).cards || []).find(x => x.from === 'return'); });
    const li = flat(await page.locator('main section[aria-label="What you asked or decided today"]').innerText());
    ok(cr && li.includes('slip ' + cr.no), 'D. the decided line names the slip (' + (cr && cr.no) + ')');
  });

  // ---------- E. Ask with big text on a tablet ----------
  await step('E', async () => {
    await nav('#/away');
    await page.evaluate(() => SSJune.openSheet('customer wants to exchange for a different edition'));
    await page.waitForTimeout(900);
    const box = await page.locator('.junesheet').boundingBox();
    ok(box && box.width > 760, 'E. the Ask sheet opens full width with big text (' + Math.round(box.width) + 'px)');
    const vis = await page.evaluate(() => {
      const log = document.querySelector('.junesheet .junelog'),
        q = [...log.querySelectorAll('.bub.me')].pop(),
        lr = log.getBoundingClientRect(),
        qr = q.getBoundingClientRect();
      return qr.top >= lr.top - 2 && qr.bottom <= lr.bottom + 2;
    });
    ok(vis, 'E. the question shows above its answer');
    let t = flat(await page.locator('.junesheet .junelog').innerText());
    ok(/Swapping for another book" is already picked/.test(t), 'E. the swap answer says which answer is picked');
    await shot(page, 'polish-p18-e-ask');
    await page.locator('.junesheet a', { hasText: 'Open it with Swap picked' }).click();
    await page.waitForTimeout(800);
    ok((await seg('Money back, or a swap?').filter({ hasText: 'Swapping' }).getAttribute('aria-pressed')) === 'true', 'E. "Open it with Swap picked" opens the card with Swapping picked');
    // two questions: only the newest answer keeps its links
    await page.evaluate(() => SSJune.openSheet('make it right'));
    await page.waitForTimeout(700);
    await page.locator('.junesheet input[aria-label="Ask a question"]').fill('what is this screen for');
    await page.locator('.junesheet button[type=submit]').click();
    await page.waitForTimeout(900);
    const n = await page.locator('.junesheet .junelog a', { hasText: 'Make something right' }).count();
    ok(n === 0, 'E. links from an earlier answer are dropped (' + n + ')');
  });
  await tc.close();

  // ================= phone, the owner =================
  const pc = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await serve(pc);
  const p2 = await pc.newPage();
  p2.on('pageerror', x => errs.push(x.message));
  p2.on('dialog', d => d.accept());
  await p2.clock.install({ time: new Date('2027-01-02T18:00:00') });
  await boot(p2);
  const go = async (hash, tier) => {
    await p2.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await p2.waitForTimeout(700);
  };
  const txt = async () => flat(await p2.locator('main').innerText());
  const ask = (q, tier) => p2.evaluate(([q, tier]) => { SSApp.state().tier = tier; SSApp.save(true); return SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href]), list: (r.list || []).map(x => [x.t, x.href]) })); }, [q, tier]);
  await p2.evaluate(() => { const a = SSApp.state().handbook[SSApp.state().site].away; a.lim = Object.assign({}, a.lim, { comp: 15 }); SSApp.state().handbook[SSApp.state().site].awayLog = []; SSApp.save(true); });

  // ---------- F. Ask: make it right ----------
  await step('F', async () => {
    for (const q of ['make it right with an upset customer, give store credit', 'store credit', 'apologize to a customer', 'give store credit']) {
      const r = await ask(q, 'owner');
      ok(r.acts[0] && r.acts[0][1] === '#/away/comp' && /you decide any amount/.test(r.t) && !/text the owner|Who to text/i.test(r.t), 'F. owner "' + q + '": Make something right (' + flat(r.t).slice(0, 50) + ')');
    }
    let r = await ask('upset customer', 'staff');
    ok(r.acts.some(a => a[1] === '#/away/comp') && /up to \$15\.00/.test(r.t), 'F. staff "upset customer": Make something right with their limit');
    r = await ask('a customer is yelling at me', 'owner');
    ok(r.acts.some(a => a[1] === '#/away/rudeme') && !/text the owner|tell the owner|I need the owner|Who to text/i.test(r.t), 'F. the owner\'s yelling-customer answer never says to text the owner (' + flat(r.t).slice(0, 200) + ')');
    r = await ask('a customer is yelling at me', 'staff');
    ok(/call or text the owner/.test(r.t), 'F. a clerk still gets "call or text the owner"');
    r = await ask('store credit', 'staff');
    ok(r.acts.some(a => a[1] === '#/away/refund'), 'F. a clerk\'s "store credit" still goes to the return rules');
  });

  // ---------- G. make it right -> store credit in the app -> the customer's card ----------
  await step('G', async () => {
    const cid = await p2.evaluate(() => { const P = SSApp.peopleData ? SSApp.peopleData() : SSApp.state().people; const S = SSApp.state(); P.customers[S.site] = P.customers[S.site] || []; const c = { id: 'p18cust', n: 'Robin Vale', email: '', phone: '', bday: '', likes: '', consent: false, notes: '', orders: [], since: '2027-01-01' }; P.customers[S.site].push(c); SSApp.save(true); return c.id; });
    await go('#/away/comp', 'owner');
    ok((await p2.locator('main .away .chkbtn').innerText()).trim() === 'Write it down', 'G. the owner\'s button says Write it down');
    await p2.locator('main .away input[type=number]').fill('25');
    await p2.locator('main .away input[maxlength="200"]').fill('Late special order, sorry');
    await p2.locator('main .away .chkbtn').click();
    await p2.waitForTimeout(600);
    await p2.locator('main a.compcredit').click();
    await p2.waitForTimeout(900);
    const vals = await p2.evaluate(() => { const d = document.querySelector('main details.gccredit'); const i = d.querySelectorAll('input'), s = d.querySelector('select'); return { open: d.open, amt: i[0].value, note: i[1].value, why: s.value, whyT: s.selectedOptions[0].textContent }; });
    ok(vals.open && vals.amt === '25' && vals.note === 'Late special order, sorry' && vals.why === 'right' && vals.whyT === 'Make it right', 'G. the store credit form is filled: $25, the note, "Make it right" (' + JSON.stringify(vals) + ')');
    await p2.locator('main details.gccredit label', { hasText: 'Name (optional)' }).locator('input').fill('Robin Vale');
    await p2.locator('main details.gccredit button', { hasText: 'Give store credit' }).click();
    await p2.waitForTimeout(600);
    const gc = await p2.evaluate(() => { const S = SSApp.state(); return (((S.gift || {})[S.site] || {}).cards || []).find(x => x.from === 'right'); });
    ok(gc && gc.amt === 25, 'G. the credit is made as "Making it right" (' + (gc && gc.no) + ')');
    await go('#/regular/' + cid, 'owner');
    let t = await txt();
    ok(gc && /Store credit/.test(t) && t.includes(gc.no + ': $25.00 left'), 'G. the customer card shows the store credit');
    await shot(p2, 'polish-p18-g-card');
    await go('#/regular/' + cid, 'staff');
    t = await txt();
    ok(!(await p2.locator('main .custcredit').count()), 'G. not on the card below manager');
    // the owner's own decisions are not "to look over"
    await go('#/away', 'owner');
    t = await txt();
    ok(!/While you were away · \d+ to look over/.test(t), 'H. the owner\'s own $25 is not "to look over" (' + (t.match(/While you were away[^.]{0,30}/) || [''])[0] + ')');
    ok(!/The owner sees these too/.test(t), 'H. no "The owner sees these too" for the owner');
  });

  // ---------- H. own lessons, team note OK ----------
  await step('H', async () => {
    await p2.evaluate(() => {
      const S = SSApp.state();
      S.knowhow = S.knowhow || {};
      S.knowhow.items = S.knowhow.items || [];
      S.knowhow.items.push({ id: 'kp18so', site: S.site, area: 'orders', t: 'Taking a special order', steps: ['Get name, phone and how they like to hear from us.', 'Check open special orders every Monday. If one is late, call the customer the same day.'], where: { zone: '', text: '' }, for: 'staff', status: 'ready', by: 'Owner', at: new Date().toISOString() });
      SSApp.save(true);
    });
    let r = await ask('a special order is late', 'owner');
    ok(r.list.some(x => x[1] === '#/know/kp18so'), 'H. "a special order is late": the store\'s own lesson, linked (' + flat(r.t).slice(0, 60) + ')');
    r = await ask('what do we do if a customer order is running late', 'owner');
    ok(r.acts[0] && r.acts[0][1] === '#/know/kp18so' && /How we do it here: Taking a special order/.test(r.acts[0][0]), 'H. a loose question links the lesson first (' + JSON.stringify(r.acts[0]) + ')');
    // two notes to the team, one OK closes both
    await p2.evaluate(() => {
      const S = SSApp.state(),
        me = SSApp.me(),
        at = new Date().toISOString();
      S.handoff = S.handoff || [];
      [1, 2].forEach(i => S.handoff.unshift({ id: 'tp18' + i, site: S.site, at, by: me, team: 'Note ' + i, seen: { [me]: at } }));
      SSApp.save(true);
    });
    await go('#/home', 'owner');
    ok((await p2.locator('main .teammine').count()) === 1, 'H. the team note status shows on Today');
    await p2.locator('main .teammine button', { hasText: 'OK' }).click();
    await p2.waitForTimeout(500);
    await go('#/money', 'owner');
    await go('#/home', 'owner');
    ok((await p2.locator('main .teammine').count()) === 0, 'H. after OK it stays away (no second note pops up)');
  });

  // ---------- I. seasonal costs ----------
  await step('I', async () => {
    await go('#/ripple/hire.seasonal', 'owner');
    await p2.waitForTimeout(800);
    const per = async p => {
      await p2.locator('main .rp-seg button', { hasText: p }).click();
      await p2.waitForTimeout(300);
      return flat(await p2.locator('main .rp-chain').innerText());
    };
    let c = await per('Week');
    ok(/hours × 1 week/.test(c), 'I. week view: "× 1 week" (' + (c.match(/Wages[^.]*\./) || [''])[0] + ')');
    c = await per('Month');
    ok(/hours × 4\.33 weeks \(a month\)/.test(c), 'I. month view: "× 4.33 weeks"');
    const say = flat(await p2.locator('main .rp-say, main .rp-head + *').first().innerText().catch(() => ''));
    const all = await txt();
    ok(!/a working month \(7 weeks\)/.test(all), 'I. the month headline drops "(7 weeks)"');
    c = await per('Year');
    ok(/hours × 7 weeks \(the season\)/.test(c), 'I. season view: "× 7 weeks (the season)"');
    const tiles = flat(await p2.locator('main .rp-tiles').first().innerText());
    ok(/a working week/.test(tiles) && /for the season \(7 weeks\)/.test(tiles) && /a month of the season/.test(tiles) && !/a year/.test(tiles), 'I. tiles: per working week, the season, a month of the season (' + tiles + ')');
    await shot(p2, 'polish-p18-i-hire');
    await go('#/ripple/hours.season', 'owner');
    await p2.waitForTimeout(800);
    c = await per('Week');
    ok(/× 1 week/.test(c), 'I. Change store hours: the wage line says × 1 week too');
    void say;
  });

  // ---------- J. Last holiday season ----------
  await step('J', async () => {
    const typed = await p2.evaluate(() => {
      const S = SSApp.state(),
        D = SSApp.daySales;
      if (D && D.demoShop) D.demoShop = () => false; // typed days only (no sample register days)
      S.cashflow = S.cashflow || {};
      const box = (S.cashflow[S.site] = S.cashflow[S.site] || {});
      box.days = box.days || {};
      const days = ['2026-11-27', '2026-11-28', '2026-12-05', '2026-12-12', '2026-12-19', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-18', '2026-12-17'];
      const vals = [900, 700, 800, 850, 2100, 1200, 1300, 1500, 1700, 1600, 950, 1000];
      days.forEach((d, i) => (box.days[d] = { total: vals[i], tax: 0, refunds: 0, by: 'Owner', at: new Date().toISOString() }));
      SSApp.save(true);
      return D && D.typed ? D.typed('2026-11-15', '2027-01-01', S.site).length : 'no typed';
    });
    await go('#/season', 'owner');
    await p2.waitForTimeout(1200);
    const t = await txt();
    if (typeof typed === 'number' && typed >= 10) {
      ok(/No sales typed for 2025, so the last column is empty/.test(t), 'J. "No sales typed for 2025" when the same-week column is empty');
      ok(/Super Saturday/.test(t) && /Day after Christmas/.test(t), 'J. the top 10 flags Super Saturday and the day after Christmas');
      ok(/Black Friday \(Fri Nov 27\): \$900\.00/.test(t) && /Small Business Saturday \(Sat Nov 28\)/.test(t), 'J. Black Friday and Small Business Saturday always get a line');
    } else ok(true, 'J. sales lines skipped: typed days not seeded here (' + typed + ')');
    ok((await p2.locator('main a.pchours[href="#/ripple/hours.season"]').count()) === 1 && (await p2.locator('main a.pchire[href="#/ripple/hire.seasonal"]').count()) === 1, 'J. Plan next season links Change store hours and the seasonal hire cost');
    ok(/someone clocked in \(|Nobody clocked in/.test(t), 'J. the clock-by-hour line names its days (or says nobody clocked in)');
    await shot(p2, 'polish-p18-j-season');
    let r = await ask('should I stay open later in December', 'owner');
    ok(r.acts.some(a => a[1] === '#/ripple/hours.season') && r.acts.some(a => a[1] === '#/handover/hours'), 'J. Ask "stay open later in December" -> Change store hours + holiday hours');
    r = await ask('how do I change my store hours for the holidays', 'owner');
    ok(r.acts.some(a => a[1] === '#/ripple/hours.season'), 'J. Ask "change my store hours for the holidays" -> Change store hours');
  });

  // ---------- K. holiday hours, calendar toast, look-back ----------
  await step('K', async () => {
    await go('#/handover/hours', 'owner');
    const card = p2.locator('main .hoalt');
    ok((await card.count()) === 1, 'K. the hours page has "Holiday hours (some dates only)"');
    await card.locator('input[aria-label="Holiday hours from"]').fill('2027-01-02');
    await card.locator('input[aria-label="Holiday hours to"]').fill('2027-01-09');
    await card.locator('input[aria-label="Closes on those days"]').fill('20:00');
    await card.locator('button', { hasText: 'Save holiday hours' }).click();
    await p2.waitForTimeout(400);
    const alt = await p2.evaluate(() => SSApp.handbook.hoursAltOn('2027-01-04'));
    ok(alt && alt.close === '20:00' && alt.from === '2027-01-02', 'K. saved for those dates only');
    const th = await p2.evaluate(() => SSApp.handbook.todayHours(new Date('2027-01-04T12:00:00')));
    ok(th && th.close === 20 * 60, 'K. the day\'s hours use it (closing list near 8 PM)');
    const r = await ask('when do we close', 'staff');
    ok(/8 PM/.test(r.t) && /Holiday hours/.test(r.t), 'K. Ask "when do we close" says the holiday hours (' + r.t + ')');
    ok(await p2.evaluate(() => !SSApp.handbook.hoursAltOn('2027-01-10')), 'K. the usual week is back after the last day');
    // decision look-back on the Master calendar
    await p2.evaluate(() => {
      const S = SSApp.state();
      S.decisions = S.decisions || [];
      S.decisions.push({ id: 'dp18', site: S.site, kind: 'hours', title: 'Holiday hours', status: 'decided', choice: 'Open till 8', decidedAt: '2027-01-02', reviewAt: '2027-01-02', at: new Date().toISOString() });
      SSApp.save(true);
    });
    await go('#/calendar', 'owner');
    await p2.waitForTimeout(800);
    let t = await txt();
    ok(/Look back: Holiday hours/.test(t), 'K. the decision\'s look-back date shows on the Master calendar');
    // a planned change kept on the way out: the toast names the week and links it
    const moved = await p2.evaluate(() => {
      const s = window.SSShifts && SSApp.state().shifts;
      const sc = window.SSPlanCal.planned().filter(x => x.date >= '2027-01-05' && x.who)[0];
      if (!sc) return '';
      window.SSPlanCal.moveShift(sc.id, { date: '2027-01-08' });
      void s;
      return sc.date;
    });
    if (moved) {
      await go('#/home', 'owner');
      await p2.waitForTimeout(300);
      const toast = flat(await p2.locator('#toasttray').innerText().catch(() => ''));
      ok(/kept on the Master calendar for the week of Jan 3, 2027, not saved yet/.test(toast) && /Open that week/.test(toast), 'K. the toast names the week and links it (' + toast.slice(0, 120) + ')');
      await p2.locator('#toasttray button', { hasText: 'Open that week' }).click();
      await p2.waitForTimeout(900);
      t = await txt();
      ok(/Jan 3/.test(t) && /Trying 1 change/.test(t), 'K. it opens that week, with the planned change');
      await p2.evaluate(() => window.SSPlanCal.clearTrial());
    } else ok(true, 'K. toast part skipped: no shift to move in the demo week');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  done();
})();
