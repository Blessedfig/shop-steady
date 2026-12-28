// Run: node tests/staff-w35-test.js [screenshot folder]
// Dec 28 anchor 23 playtests (a10, a11, a12), front desk round 15, in the demo:
//   1. After 2 PM with nothing counted in: "Count it all now (closing)" leads, Count the drawer in waits in a fold
//   2. A safety Done by someone now clocked out: Undo asks a manager's or the owner's PIN; "Leave for the owner" has an
//      Undo for 2 minutes; no Undo on the store tablet's lock screen
//   3. A refund ask sent to the owner, then Undo: "Taken back" (struck through) under My questions and on the owner's
//      Asked of you, with no Reply there
//   4. "The rule says: Full refund in cash" (or Store credit) above Check my limit as soon as the answers decide it
//   5. After that Undo, the customer's phone comes back in the next Send box
//   6. Lock screen tile: an open clock-in from an earlier day says "clock-in left open (owner told)", not "on the clock"
//   7. "Something's wrong" under the checklist stays closed until tapped
//   8. Delivery: a new book's first scan shows one title box, not two
//   9. Two quick scans (Enter, Enter) count two; a barcode scanned into the title box counts too
//  10. Security: a manager clocking out on a shared (not store-mode) device is locked at once, no Undo
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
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
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').first().tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').first().tap(); await page.waitForTimeout(700); };
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure()); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
  await page.evaluate(() => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = {}; S.till.sites[site].sessions = [];
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true); });
  const kiosk = on => page.evaluate(on => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); } S.kioskWho = null; SSApp.save(true); }, on);
  const tapIn = async (n, pin) => { await go('#/kiosk', 'owner'); await page.locator('main .whotile', { hasText: n }).first().tap(); await pad(pin); };
  const alexId = () => page.evaluate(() => { const S = SSApp.state(); return S.shifts.team[S.site].find(x => /^Alex/.test(x.n)).id; });
  const refund = async amt => {
    await go('#/away/refund', 'staff');
    const qs = ['Did they buy it here?', 'How is it?', 'When did they buy it?', 'Proof they bought it here?', 'How did they pay?'];
    const pick = { 'Did they buy it here?': /^Yes$/, 'How is it?': 'Like new', 'When did they buy it?': 'In the last 30 days', 'Proof they bought it here?': /Receipt/, 'How did they pay?': 'Cash' };
    for (const q of qs) { const g = page.locator('[aria-label="' + q + '"] button', { hasText: pick[q] }).first(); if (await g.count()) await g.click(); await page.waitForTimeout(120); }
    await page.locator('main input[aria-label="Amount in dollars"]').fill(amt); await page.waitForTimeout(150);
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500); };


  const sid = () => page.evaluate(() => SSApp.state().site);
  const jordanId = () => page.evaluate(() => { const S = SSApp.state(); return S.shifts.team[S.site].find(x => /^Jordan/.test(x.n)).id; });
  const answer = async pick => { for (const [q, a] of pick){ const g = page.locator('[aria-label="' + q + '"] button', { hasText: a }).first(); if (await g.count()) await g.click(); await page.waitForTimeout(120); } };
  const ruleText = () => page.evaluate(() => { const r = document.querySelector('main .retrule'); return r ? (r.style.visibility === 'hidden' ? '(hidden)' : r.textContent) : '(none)'; });

  // ---------- 4. the rule's answer above Check ----------
  await step('4', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {}); hb.awayLog = []; hb.away = hb.away || {}; hb.away.on = false; SSApp.save(true); });
    await go('#/away/refund', 'staff');
    ok(await ruleText() === '(hidden)', '4. before any answer: no rule line (its space is kept)');
    await answer([['Did they buy it here?', /^Yes$/], ['How is it?', 'Like new'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', /Receipt/], ['How did they pay?', 'Cash']]);
    const t = await ruleText();
    const above = await page.evaluate(() => { const r = document.querySelector('main .retrule'), c = [...document.querySelectorAll('main button')].find(b => b.textContent === 'Check my limit');
      return !!(r && c && (r.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); });
    ok(t === 'The rule says: Full refund in cash' && above, '4. "The rule says: Full refund in cash" above Check, before any Check (' + t + ')');
    await answer([['How is it?', 'Looks read or used']]);
    ok(await ruleText() === 'The rule says: Store credit', '4. used: "The rule says: Store credit" (' + await ruleText() + ')');
    await answer([['How is it?', 'Like new']]);
    await shot('staff-w35-rule');
  });

  // ---------- 3 + 5. a sent refund ask taken back ----------
  await step('3', async () => {
    await page.locator('main input[aria-label="Amount in dollars"]').fill('300'); await page.waitForTimeout(150);
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500);
    await page.locator('main .awayres input[type=tel]').fill('715-555-0142');
    await page.locator('main .awayres button.sendown').click(); await page.waitForTimeout(500);
    const askId = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog[0].askId; });
    ok(!!askId, '3. sent: the owner\'s list has the ask');
    await page.locator('main .awayres button', { hasText: /^Not doing it\? Undo/ }).click(); await page.waitForTimeout(300);
    const a = await page.evaluate(id => SSApp.knowAsksAbout(y => y.id === id)[0], askId);
    ok(a && a.back && a.done === 'back', '3. Undo: the owner\'s ask is marked taken back (' + JSON.stringify(a && { back: !!a.back, done: a.done }) + ')');
    // 5. Check again: the phone is back in the Send box
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500);
    const ph = await page.locator('main .awayres input[type=tel]').inputValue().catch(() => '(none)');
    ok(ph === '715-555-0142', '5. after Undo, the next Send box has the customer\'s phone (' + ph + ')');
    await page.locator('main .awayres button', { hasText: /^Not doing it\? Undo/ }).click(); await page.waitForTimeout(300);
    await go('#/needowner', 'staff');
    const li = page.locator('main section[aria-label^="My"] li.askback').first();
    ok(await li.count() === 1 && /Taken back/.test(await li.innerText()) && await li.locator('s').count() === 1, '3. My questions: struck through with "Taken back"');
    // the owner's Asked of you: struck through, no Reply on it (the ask is by someone else: the owner is another login)
    await page.evaluate(id => { const a = SSApp.knowAsksAbout(y => y.id === id)[0]; a.by = 'Alex (sample)'; SSApp.save(true); }, askId);
    await go('#/asked', 'owner');
    const rows = await page.evaluate(() => [...document.querySelectorAll('main .askedcard li')].filter(l => /300\.00|\$300/.test(l.textContent)).map(l => ({ s: !!l.querySelector('s'), back: /Taken back/.test(l.textContent), reply: [...l.querySelectorAll('button')].some(b => /Reply|Done/.test(b.textContent)) })));
    ok(rows.length >= 1 && rows.every(r => r.s && r.back && !r.reply), '3. owner\'s Asked of you: struck through, "Taken back", no Reply or Done (' + JSON.stringify(rows) + ')');
    await shot('staff-w35-askedback');
  });

  // ---------- 1. after 2 PM, nothing counted in ----------
  await step('1', async () => {
    await page.clock.setSystemTime(new Date('2026-12-28T16:30:00'));
    await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.till.sites[S.site].sessions = []; S.till.trained[SSApp.me()] = new Date().toISOString(); SSApp.closingPicked = () => false; SSApp.closesTonight = () => false; SSApp.save(true); });
    await go('#/till', 'staff');
    const st = await page.evaluate(() => { const b = document.querySelector('main .closeallbtn'), d = document.querySelector('main details.tillinfold');
      return { t: b && b.textContent, main: !!b && !b.closest('details'), fold: !!d && !d.open && /Count the drawer in/.test(d.textContent) }; });
    ok(st.t === 'Count it all now (closing)' && st.main, '1. 4:30 PM: "Count it all now (closing)" is the main button (' + st.t + ')');
    ok(st.fold, '1. Count the drawer in waits folded under it');
    await shot('staff-w35-closing');
    await page.clock.setSystemTime(new Date('2026-12-28T11:00:00'));
  });

  // ---------- 7. Something's wrong stays closed ----------
  await step('7', async () => {
    await go('#/checklists', 'staff');
    const w = page.locator('main .wrongbox').first();
    ok(await w.count() === 1 && await w.isHidden(), '7. the "Something\'s wrong" form is closed until tapped');
    await page.locator('main button', { hasText: /^Something's wrong$/ }).first().click(); await page.waitForTimeout(200);
    ok(await w.isVisible(), '7. tapping it opens the form');
  });

  // ---------- 2. safety rows ----------
  await step('2', async () => {
    const id = await alexId();
    await kiosk(true);
    await page.evaluate(id => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w35a', pid: id, who: 'Alex (sample)', in: new Date('2026-12-28T09:00:00').toISOString(), out: null }]; SSApp.save(true); }, id);
    await tapIn('Alex', '1111');
    const setUp = (by, outNow) => page.evaluate(([by, out, id]) => { const S = SSApp.state(), at = new Date(Date.now() - 20000).toISOString(), d = at.slice(0, 10);
      S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { exits: { d: SSApp.isoDay(new Date()), by, at } }, hist: { exits: [{ d: SSApp.isoDay(new Date()), by, at }] }, every: {}, off: {}, left: { smoke: { d: SSApp.isoDay(new Date()), by, at } } };
      S.shifts.punches[S.site] = [{ id: 'w35a', pid: id, who: 'Alex (sample)', in: new Date('2026-12-28T09:00:00').toISOString(), out: out ? new Date().toISOString() : null }]; SSApp.save(true); return d; }, [by, outNow, id]);
    const draw = () => page.evaluate(() => { const el = SSApp.upkeepDueLine('close'); const m = document.querySelector('main'); m.querySelectorAll('.w35box').forEach(x => x.remove());
      if (!el) return null; const w = document.createElement('div'); w.className = 'w35box'; w.append(el); m.prepend(w);
      return [...w.querySelectorAll('button.up-undo')].map(b => b.getAttribute('aria-label')); });
    const me = await page.evaluate(() => SSApp.me());
    await setUp(me, false);
    let u = await draw();
    ok(u && u.some(x => /^Undo Done: Walk the exit routes/.test(x)) && u.some(x => /^Undo Left for the owner: /.test(x)), '2. still on the clock: Undo on the Done and on the Left for the owner (' + JSON.stringify(u) + ')');
    await page.locator('main .w35box button[aria-label^="Undo Left for the owner"]').click(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => { const S = SSApp.state(); return !S.upkeep[S.site].left.smoke; }), '2. Undo takes back "Leave for the owner"');
    await setUp(me, true);
    u = await draw();
    await page.locator('main .w35box button[aria-label^="Undo Done: Walk the exit routes"]').click(); await page.waitForTimeout(200);
    const asked = await page.locator('main .w35box .cl-offask').count();
    const still = await page.evaluate(() => { const S = SSApp.state(); return !!S.upkeep[S.site].done.exits; });
    ok(asked === 1 && still, '2. clocked out since: Undo asks for a manager\'s or the owner\'s PIN and nothing is undone yet (box ' + asked + ', still done ' + still + ')');
    await pad('3333');
    ok(await page.evaluate(() => { const S = SSApp.state(); return !S.upkeep[S.site].done.exits; }), '2. with the manager\'s PIN it is undone');
    // lock screen: no Undo at all
    await setUp(me, false);
    await page.evaluate(() => { SSApp.state().kioskWho = null; SSApp.save(true); });
    await go('#/kiosk', 'staff');
    u = await draw();
    ok(!u || u.length === 0, '2. on the lock screen: no Undo (' + JSON.stringify(u) + ')');
  });

  // ---------- 6. lock screen tile for an old open clock-in ----------
  await step('6', async () => {
    const id = await alexId();
    await page.evaluate(id => { const S = SSApp.state(); S.kioskWho = null; S.shifts.punches[S.site] = [{ id: 'w35old', pid: id, who: 'Alex (sample)', in: new Date('2026-12-27T10:00:00').toISOString(), out: null }]; SSApp.save(true); }, id);
    await go('#/kiosk', 'owner');
    await page.waitForTimeout(800);
    const t = await page.locator('main .whotile', { hasText: 'Alex' }).first().innerText();
    // fixw36 (anchor 24, a10, a11): the public tile says nothing about it now (the person sees it after their PIN)
    ok(!/left open|owner told/.test(t) && !/on the clock/.test(t), '6. Alex\'s tile: plain, not "on the clock" (' + t.replace(/\s+/g, ' ') + ')');
    await shot('staff-w35-tile');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
    await kiosk(false);
  });

  // ---------- 10. shared device: a manager locks at once ----------
  await step('10', async () => {
    const id = await jordanId();
    await page.evaluate(id => { localStorage.setItem('shop-steady-shared', '1'); const S = SSApp.state(); S.kioskWho = null; S.shifts.punches[S.site] = [{ id: 'w35j', pid: id, who: 'Jordan (sample)', in: new Date(Date.now() - 3 * 36e5).toISOString(), out: null }]; SSApp.save(true); }, id);
    await go('#/kiosk', 'owner');
    await page.locator('main .whotile', { hasText: 'Jordan' }).first().tap(); await pad('3333');
    const tapped = await page.evaluate(() => !!(SSApp.whoNow && SSApp.whoNow()));
    const r = await page.evaluate(() => SSApp.clockOutNow(null, {}));
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => ({ who: SSApp.state().kioskWho, undo: [...document.querySelectorAll('#toasttray .toast')].some(t => /Undo/.test(t.textContent)), out: SSApp.state().shifts.punches[SSApp.state().site].every(p => p.out) }));
    ok(tapped && st.out && !st.who && !st.undo, '10. shared device, manager clocks out: locked at once, no Undo (' + JSON.stringify({ tapped, r, ...st }) + ')');
    await page.evaluate(() => { localStorage.removeItem('shop-steady-shared'); SSApp.state().kioskWho = null; SSApp.save(true); });
  });

  // ---------- 8 + 9. delivery ----------
  await step('9', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving = (S.receiving || []).filter(x => x.site !== S.site); SSApp.save(true); });
    await go('#/checkin', 'staff');
    await page.evaluate(() => { const d = document.querySelector('main .surprisebox'); if (d) d.open = true; });
    await page.locator('main .surprisebox input').fill('Ingram');
    await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(600);
    const sc = page.locator('main input[aria-label="Barcode"]');
    const got = () => page.evaluate(() => { const S = SSApp.state(); const x = (S.receiving || []).filter(r => r.site === S.site).pop(); return x ? x.lines.map(l => (l.t || '') + '|' + l.got).join(',') : ''; });
    await sc.focus();
    await page.keyboard.type('9780000000019', { delay: 5 }); await page.keyboard.press('Enter');
    await page.keyboard.type('9780000000019', { delay: 5 }); await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    ok(await got() === '|2', '9. two quick scans of the same book, Enter Enter: 2 copies (' + await got() + ')');
    // 8. a new book: one title box
    await page.keyboard.type('9780000000026', { delay: 5 }); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const boxes = await page.evaluate(() => { const row = [...document.querySelectorAll('main .item')].find(r => /Barcode 9780000000026/.test(r.textContent));
      return (row ? row.querySelectorAll('input[placeholder="Type the title"]').length : 9) + document.querySelectorAll('main .titleask input').length; });
    ok(boxes === 1 && await page.locator('main .titleask').count() === 1, '8. a new book\'s first scan: one title box (' + boxes + ')');
    await shot('staff-w35-delivery');
    // the same barcode typed into that title box (the driver's case) is one more copy, not its title
    await page.locator('main .titleask input').fill('9780000000026'); await page.locator('main .titleask input').press('Enter'); await page.waitForTimeout(500);
    ok(/^\|2,\|2$/.test(await got()), '9. a barcode put into the title box + Enter counts a copy, not a title (' + await got() + ')');
    await page.locator('main button', { hasText: /^Skip$/ }).click().catch(() => {}); await page.waitForTimeout(300);
    const after = await page.evaluate(() => { const row = [...document.querySelectorAll('main .item')].find(r => /Barcode 9780000000026/.test(r.textContent)); return row ? row.querySelectorAll('input[placeholder="Type the title"]').length : -1; });
    ok(after === 1, '8. after Skip, the line\'s own title box is back (' + after + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
