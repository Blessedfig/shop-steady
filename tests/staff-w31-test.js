// Run: node tests/staff-w31-test.js [screenshot folder]
// Dec 28 anchor 19 playtests (a08, a10, a11, a12), front desk round 11, in the demo:
//   1. Closing "Note anything sold out": the box stands open under the step; "Nothing sold out" ticks it ("✓ Nothing sold out today")
//   2. Nothing moves under the thumb: ticking the sold-out step or answering it keeps the safety buttons where they were;
//      the store tablet's PIN pad doesn't move when the names come in
//   3. Each safety check on the closing list is one boxed row, with its buttons inside and named after it
//   4. Clock-in turned down, start time sent: no Clock in, no NOT saved note, one calm line; after the stop time too,
//      "Shift sent to the owner. See you next time." (the refusal rule itself is not changed)
//   5. A count within the limit asks for a recount by the button in calm words ("Count it once more to be sure."), no "Not saved"
//   6. What you asked or decided today leads with "Waiting for the owner: $25.32 cash refund (over your limit)"
//   7. Refund amount: "Receipt total, tax included. That's $22.75 before tax." (w32 changed the line); Check waits for every question ("Answer: …")
//   8. Pass on today's numbers: a blank last week is left out (tests/sharenums19-test.js checks it)
//   9. wantbook drafts: kept keys found with A.storeKeys; drafts past 12 hours are deleted on load and on ss-lock
//  10. "the register (the POS app you ring sales on)" on Do we have it? and the refund steps when the register is Shopify POS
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
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // a Monday morning
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (!window.__regPicked) { window.__regPicked = 1; const G = SSApp.state(); G.register = G.register || {}; G.register.sites = G.register.sites || {}; const r = (G.register.sites[G.site] = G.register.sites[G.site] || {}); r.set = r.set || {}; if (!r.set.kind) r.set.kind = 'shopify'; } if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(() => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const T = S.shifts.team[site].filter(p => !p.left && !p.leaving), st = T.filter(p => p.tier === 'staff'), mg = T.find(p => p.tier === 'manager');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = {}; S.till.sites[site].sessions = [];
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n, mid: mg.id, mgr: mg.n }; });
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);

  // ---------- 1 + 2 + 3. sold-out step and safety rows on the store tablet ----------
  await step('1', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; S.upkeep = S.upkeep || {}; S.upkeep[site] = { done: {}, hist: {}, every: {}, off: {}, left: {} };
      S.shifts.checks[site + ':2026-12-28'] = {};
      S.shifts.punches[site] = [{ id: 'w31me', pid: P.id, who: P.n, in: new Date(Date.now() - 36e5).toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await page.clock.setSystemTime(new Date('2026-12-28T16:00:00'));
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/kiosk', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const row = page.locator('main .cl-steps label.checkrow', { hasText: 'sold out' });
    const bx = page.locator('main .cl-soldbox');
    ok(await bx.count() === 1 && await bx.locator('button', { hasText: 'Nothing sold out' }).count() === 1, '1. the sold-out box stands open under the step before any tap');
    const btnY = () => page.evaluate(() => { const b = document.querySelector('main .up-safety button'); return b ? Math.round(b.getBoundingClientRect().top + scrollY) : null; });
    const y0 = await btnY();
    await row.locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
    ok(!(await row.locator('input[type=checkbox]').isChecked()) && await bx.count() === 1, '1. ticking with nothing typed asks first (not ticked)');
    const y1 = await btnY();
    ok(y0 != null && y0 === y1, '2. the tick moved nothing below it (' + y0 + ' → ' + y1 + ')');
    await clearToasts();
    await bx.locator('button', { hasText: 'Nothing sold out' }).click(); await page.waitForTimeout(600);
    ok(await row.locator('input[type=checkbox]').isChecked(), '1. "Nothing sold out" ticks the step');
    ok(/✓ Nothing sold out today/.test(await row.innerText()), '1. it says "✓ Nothing sold out today" (' + (await row.innerText()).replace(/\n/g, ' ').slice(-60) + ')');
    ok(/Ticked\. Nothing sold out today\./.test(await toasts()), '1. and a toast says so');
    const y2 = await btnY();
    ok(Math.abs(y2 - y0) <= 1, '2. answering moved nothing below it either (' + y0 + ' → ' + y2 + ')');
    const n = await page.evaluate(() => { const S = SSApp.state(), c = S.shifts.checks[S.site + ':2026-12-28'] || {}, x = Object.values(c).find(y => y && /sold out/.test(y.t || '')); return x && x.note; });
    ok(n === 'Nothing sold out', '1. saved with its note (' + n + ')');
    // 3. safety rows: boxed, buttons inside, named
    const rows = await page.evaluate(() => [...document.querySelectorAll('main .up-safety [data-task]')].map(r => ({ b: parseFloat(getComputedStyle(r).borderTopWidth) || 0, t: r.getAttribute('aria-label'),
      btn: [...r.querySelectorAll('button')].map(x => x.getAttribute('aria-label') || '') })));
    ok(rows.length > 0 && rows.every(r => r.b > 0), '3. each safety row has its own border (' + rows.length + ' rows)');
    ok(rows.filter(r => r.btn.length).length > 0 && rows.every(r => r.btn.every(l => l.includes(r.t))), '3. each row\'s buttons sit inside it and carry its name');
    await shot('staff-w31-close');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; SSApp.save(true); });
  });

  // ---------- 2b. PIN pad stays put while the names come in ----------
  await step('2b', async () => {
    await kiosk(true, null);
    const ys = await page.evaluate(async () => { location.hash = '#/kiosk'; SSApp.route(); await new Promise(r => setTimeout(r, 0));
      const pad = () => { const p = document.querySelector('main .pinpad'); return p ? Math.round(p.getBoundingClientRect().top + scrollY) : null; };
      const a = pad(); await new Promise(r => setTimeout(r, 900)); return [a, pad(), document.querySelectorAll('main .whotile:not(.whoph)').length]; });
    ok(ys[0] != null && ys[0] === ys[1] && ys[2] > 0, '2. the PIN pad is where it was before the names came in (' + ys.join(', ') + ')');
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 4. start time sent: calm line, no Clock in ----------
  await step('4', async () => {
    await page.clock.setSystemTime(new Date('2026-12-28T10:05:00'));
    await go('#/clock', 'staff');
    ok(await page.locator('main .myclock button', { hasText: /^Clock in$/ }).count() === 1, '4. before: Clock in on the card');
    await page.evaluate(() => SSApp.ownerAsk('TIME FIX: The app did not save my clock-in on Mon, Dec 28 (the phone showed 10:04 AM). I started at 9:56 AM. Please add my start time.'));
    await go('#/clock', 'staff');
    const card = await page.locator('main .myclock').innerText();
    ok(/Start time sent at 9:56 AM: the owner OKs it\. You're working/.test(card), '4. one calm line (' + card.split('\n').slice(0, 2).join(' ') + ')');
    ok(await page.locator('main .myclock button', { hasText: /^Clock in$/ }).count() === 0 && !/NOT saved/.test(card), '4. no Clock in and no NOT saved after the start is sent');
    await go('#/home', 'staff');
    const home = await main();
    ok(/Start time sent at 9:56 AM/.test(home) && await page.locator('main .hiclockin').count() === 0 && !/Clock in below/.test(home), '4. Home says it too, with no Clock in button at the top');
    await page.evaluate(() => SSApp.ownerAsk('TIME FIX: The app did not record my time right on Mon, Dec 28. I stopped at 4:00 PM. Please add my end time.'));
    await go('#/home', 'staff');
    ok(/Shift sent to the owner\. See you next time\./.test(await main()), '4. after the stop time: "Shift sent to the owner. See you next time."');
    await go('#/clock', 'staff');
    ok(/Shift sent to the owner\. See you next time/.test(await page.locator('main .myclock').innerText()) && await page.locator('main .myclock button', { hasText: /^Clock in$/ }).count() === 0, '4. the clock card says the same');
    // a start fix sent for another reason (forgot to clock in) keeps Clock in: "Clock in now" is still how that one goes on
    await page.evaluate(() => { SSApp.knowMine().forEach(a => { a.done = 'closed'; }); SSApp.ownerAsk('TIME FIX: I forgot to clock in on Mon, Dec 28. I started at 9:00 AM. Please fix my start time.'); SSApp.save(true); });
    await go('#/clock', 'staff');
    ok(await page.locator('main .myclock button', { hasText: /^Clock in$/ }).count() === 1, '4. a plain forgot-to-clock-in fix still leaves Clock in');
    await page.evaluate(() => { SSApp.knowMine().forEach(a => { a.done = 'closed'; }); SSApp.save(true); });
  });

  // ---------- 5. calm recount ask by the button ----------
  await step('5', async () => {
    await go('#/home', 'staff');
    const r = await page.evaluate(() => { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Finish my drawer'; const row = document.createElement('div'); row.className = 'row'; row.append(b);
      document.querySelector('main').append(row); b.addEventListener('click', () => SSApp.toast('You are $1.00 short. Count once more.', { ask: 'Count it once more to be sure.' })); b.click();
      const m = row.nextElementSibling; const out = m ? [m.textContent, m.className] : ['', '']; row.remove(); if (m) m.remove(); return out; });
    ok(r[0] === 'Count it once more to be sure.' && !/\berr\b/.test(r[1]), '5. by the button: "Count it once more to be sure." in calm color (' + r.join(' | ') + ')');
    const src = fs.readFileSync(path.join(ROOT, 'app/till.js'), 'utf8');
    ok(/within the limit; one quick recount to be sure/.test(src) && /outSay\(/.test(src), '5. the count-out asks for a recount in the page, by Finish (fixw37: no message over the button)');
  });

  // ---------- 6 + 7 + 10. refund ----------
  await step('6', async () => {
    await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.handbook = S.handbook || {}; const hb = S.handbook[site] = S.handbook[site] || {}; hb.awayLog = hb.awayLog || [];
      hb.away = Object.assign({}, hb.away, { on: false, lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) });
      hb.awayLog.unshift({ id: 'w31ref', at: new Date().toISOString(), by: SSApp.me(), sit: 'refund', seen: false, amt: 25.32, ok: false, lim: 25, how: 'full', paid: 'cash', res: 'Full refund in cash', sent: new Date().toISOString() }); SSApp.save(true); });
    await go('#/away/refund', 'staff');
    const sec = await page.locator('main section[aria-label="What you asked or decided today"]').innerText();
    ok(/Waiting for the owner: \$25\.32 cash refund \(over your limit\)/.test(sec), '6. the row leads with the status (' + sec.replace(/\n/g, ' ').slice(0, 140) + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].awayLog = S.handbook[S.site].awayLog.filter(x => x.id !== 'w31ref'); SSApp.save(true); });
  });
  await step('7', async () => {
    await page.evaluate(() => { window.__tax = SSApp.salesTax; SSApp.salesTax = () => 5.5; });
    await page.reload(); await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 30000 });
    await page.evaluate(() => { SSApp.salesTax = () => 5.5; });
    await go('#/away/refund', 'staff');
    const chk = page.locator('main button.chkbtn');
    ok(await chk.isDisabled() && /^Answer: Did they buy it here\?/.test(await page.locator('main .chkneed').innerText()), '7. Check waits, and says which question (' + await page.locator('main .chkneed').innerText() + ')');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('24'); await page.waitForTimeout(150);
    const tin = await page.locator('main .taxin').innerText();
    ok(tin === "Receipt total, tax included. That's $22.75 before tax.", '7. the tax line (' + tin + ')');
    const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
    await answer([['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last'], ['Proof they bought it here?', 'Receipt, or I found it under their name']]);
    ok(await chk.isDisabled() && (await page.locator('main .chkneed').innerText()) === 'Answer: How did they pay?', '7. a full refund still waits for "Answer: How did they pay?"');
    await answer([['How did they pay?', 'Cash']]);
    ok(!(await chk.isDisabled()) && await page.locator('main .chkneed').isHidden(), '7. all answered: Check is on');
    await page.evaluate(() => document.querySelectorAll('main details.retrulefold').forEach(d => { d.open = true; })); // fixp4: folded on a phone
    // 10. the register is named
    ok(/do the return on the register \(the POS app you ring sales on\)/.test(await main()), '10. refund steps: "the register (the POS app you ring sales on)"');
    await shot('staff-w31-refund');
  });
  await step('10', async () => {
    const k = await page.evaluate(() => [SSApp.registerKind && SSApp.registerKind(), SSApp.regSay && SSApp.regSay()]);
    ok(k[0] === 'shopify' && k[1] === 'the register (the POS app you ring sales on)', '10. regSay with Shopify POS (' + k + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.inv = S.inv || {}; window.__inv = S.inv[S.site]; S.inv[S.site] = []; SSApp.save(true); });
    await go('#/cwant', 'staff');
    await page.locator('main input[type=search]').first().fill('Dune'); await page.waitForTimeout(700);
    ok(/Check on the register \(the POS app you ring sales on\) instead:/.test(await main()), '10. Do we have it?: "Check on the register (the POS app you ring sales on) instead"');
    await page.evaluate(() => { const S = SSApp.state(), r = S.register.sites[S.site].set; window.__kind = r.kind; r.kind = 'square'; });
    const sq = await page.evaluate(() => [SSApp.registerKind(), SSApp.regSay()]);
    ok(sq[0] === 'square' && sq[1] === 'your register', '10. another register: "your register" (' + sq + ')');
    await page.evaluate(() => { const S = SSApp.state(), r = S.register.sites[S.site].set; if (window.__kind) r.kind = window.__kind; else delete r.kind; S.inv[S.site] = window.__inv || []; SSApp.save(true); });
  });

  // ---------- 9. wantbook drafts ----------
  await step('9', async () => {
    await page.evaluate(() => { localStorage.setItem('ss-wantdraft:pold', JSON.stringify({ ask: 'x', title: 'Old', paid: 5, byN: 'Sam', at: Date.now() - 13 * 36e5 }));
      localStorage.setItem('ss-wantdraft:pnew', JSON.stringify({ ask: 'y', title: 'New book', paid: 10, byN: 'Sam', at: Date.now() - 36e5 })); });
    await page.evaluate(() => document.dispatchEvent(new Event('ss-lock')));
    const r = await page.evaluate(() => [localStorage.getItem('ss-wantdraft:pold'), !!localStorage.getItem('ss-wantdraft:pnew'), JSON.stringify(SSApp.wantLeft ? SSApp.wantLeft() : null)]);
    ok(r[0] === null && r[1], '9. on a lock the draft past 12 hours is deleted, the fresh one kept');
    ok(/New book/.test(r[2]) && !/Old/.test(r[2]), '9. wantLeft finds the kept one (' + r[2] + ')');
    const src = fs.readFileSync(path.join(ROOT, 'app/wantbook.js'), 'utf8');
    ok(!/Object\.keys\(localStorage\)\s*\.filter/.test(src.replace(/A\.storeKeys \? A\.storeKeys\(\) : Object\.keys\(localStorage\)/, '')) && /A\.storeKeys\(\)/.test(src), '9. wantbook reads keys with A.storeKeys');
    await page.evaluate(() => localStorage.setItem('ss-wantdraft:pold2', JSON.stringify({ ask: 'x', at: Date.now() - 13 * 36e5 })));
    await page.reload(); await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.wantLeft, null, { timeout: 30000 });
    ok(await page.evaluate(() => localStorage.getItem('ss-wantdraft:pold2') === null), '9. and on load');
    await page.evaluate(() => localStorage.removeItem('ss-wantdraft:pnew'));
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
