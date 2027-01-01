// Run: node tests/staff8-w28-test.js [screenshot folder]
// Dec 27 anchor 16 playtests (a10, a11, a12), front desk round 8, in the demo:
//   1. Rough moment: who reads it is said above the box, before typing; the button says who it goes to; Today counts it once
//   2. A box nobody expected: Done checking in says "Checked in 3 items from Ingram. Set the packing slip aside…" and goes back
//   3. The closing drawer step opens the count-out (#/till/out); a line says it is a blind count (no expected amount)
//   4. Untrained at closing: two big buttons (quiz / lock the drawer in the safe); on tonight's closing, one line at clock-in
//   5. The closer's Clock out lists closing steps not done, each with Done / Left for the owner, then clocks out
//   6. "Note anything sold out" asks what sold out before it ticks ("Nothing sold out" is fine)
//   7. "Tell the owner" about someone still on the clock is a real button; "No shift lead, manager or owner is on the clock"
//   8. Store mode: ← Home goes back to the tablet's "Hi" screen
//   9. Return card: the answers picked are repeated in the result ("Cash · receipt · like new")
//  10. "How much help?": the pick shows "✓ Show me around" at once
//  11. Do we have it?: fast typing then Enter searches (not taken for a scanner)
//  12. Safety rows are one named group each (screen readers)
//  13. The cash quiz answer about a coworker reads plainly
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
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  let answer = true; page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-28T18:00:00') }); // a Monday evening (closing)
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard && SSApp.upkeepDueLine, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(async () => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const T = S.shifts.team[site].filter(p => !p.left && !p.leaving), st = T.filter(p => p.tier === 'staff'), mg = T.find(p => p.tier === 'manager');
    st[0].pinHash = await SSShifts.hashPin(site, '2580'); st[1].pinHash = await SSShifts.hashPin(site, '2468'); mg.pinHash = await SSShifts.hashPin(site, '1357');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained[st[0].n] = true; S.till.trained[st[1].n] = true; S.till.trained[SSApp.me()] = true;
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n, mgr: mg.n }; });
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);

  // ---------- 1. Rough moment ----------
  await step('1', async () => {
    await go('#/away/rudeme', 'staff');
    const pre = await page.locator('main .away-ans .roughwho').innerText().catch(() => '');
    ok(/^The owner and managers will read this\./.test(pre) && /Let it out ›/.test(pre), '1. before typing: "The owner and managers will read this." and Let it out (' + pre + ')');
    const btn = page.locator('main .away-ans button', { hasText: 'Send to the owner and managers' });
    ok(await btn.count() === 1, '1. the button says "Send to the owner and managers"');
    await page.locator('main .away-ans input[maxlength="300"]').fill('A man yelled at me about a price.');
    await btn.click(); await page.waitForTimeout(500);
    const ask = await page.evaluate(() => SSApp.knowMine().find(a => /^Rough moment with a customer: A man yelled/.test(a.q)));
    ok(!!ask && ask.rough === true, '1. it still goes to the owner as before');
    await go('#/home', 'staff');
    const lab = await page.locator('main .mysavedlink').first().innerText().catch(() => '');
    ok(/1 thing that happened/.test(lab) && !/question/.test(lab), '1. Today counts it once (' + lab + ')');
    await page.evaluate(() => { SSApp.knowAsksAbout(a => /^Rough moment/.test(a.q)).forEach(a => { a.done = 'closed'; }); SSApp.save(true); });
  });

  // ---------- 2. surprise delivery done ----------
  await step('2', async () => {
    await go('#/checkin', 'staff');
    await page.evaluate(() => { const d = document.querySelector('main .surprisebox'); if (d) d.open = true; });
    await page.locator('main .surprisebox input').fill('Ingram');
    await page.locator('main button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(600);
    const sc = () => page.locator('main input[aria-label="Barcode"]');
    for (const c of ['9780593321201', '9780593321201', '9780525559474']) { await sc().fill(c); await sc().press('Enter'); await page.waitForTimeout(900); }
    await clearToasts();
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(600);
    const t = await toasts(), hs = await page.evaluate(() => location.hash);
    ok(/Checked in 3 items from Ingram\. Set the packing slip aside for the owner\./.test(t) && hs === '#/checkin', '2. toast and back to deliveries (' + t.trim() + ', ' + hs + ')');
  });

  // ---------- 3. count-out open from the closing list; blind count line ----------
  await step('3', async () => {
    await page.evaluate(() => { const S = SSApp.state(), site = S.site, t = S.till.sites[site]; t.float = 150;
      t.sessions = [{ id: 'w28s', site, who: SSApp.me(), inAt: new Date(Date.now() - 4 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null }];
      Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const href = await page.locator('main .cl-steps a.cl-go', { hasText: 'Cash drawer' }).first().getAttribute('href').catch(() => '');
    ok(href === '#/till/out', '3. the closing drawer step links to the count-out (' + href + ')');
    await go('#/till/out', 'staff');
    const bl = await page.locator('main .blindline').innerText().catch(() => '');
    ok(/This is a blind count: you count without seeing the expected amount\. The app checks it when you tap Finish/.test(bl) && await page.locator('main .tillout-fold').count() === 0, '3. count-out open, with the blind count line');
    ok(!/[Ss]hould be \$/.test(await main()), '3. no expected amount shown while counting');
    await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
  });

  // ---------- 4. cash training at closing ----------
  await step('4', async () => {
    const was = await page.evaluate(() => { const S = SSApp.state(), w = Object.assign({}, S.till.trained); S.till.trained = {}; SSApp.save(true); return w; });
    await go('#/till', 'staff');
    const a = page.locator('main a.cashtrainnow'), b = page.locator('main button.nosafe');
    ok(await a.count() === 1 && /Take the 5-min quiz now, then count/.test(await a.innerText()), '4. one big button at closing (w32)');
    ok(!(await page.locator('main details.tillcant').evaluate(d => d.open)), '4. the long steps stay folded');
    await page.locator('main details.tillcant > summary').click(); await page.waitForTimeout(150);
    ok(await b.count() === 1 && /No time: lock the drawer in the safe/.test(await b.innerText()), '4. "No time" is first under Can\'t now?');
    await b.click(); await page.waitForTimeout(300);
    const f = await page.evaluate(() => [document.querySelector('main details.tillcant').open, document.querySelector('main details.tillclose').open, document.activeElement && document.activeElement.classList.contains('safeuncounted')]);
    ok(f[0] && f[1] && f[2], '4. "No time" opens the safe steps and goes to their button (' + f + ')');
    await shot('staff8-gate');
    await page.evaluate(w => { const S = SSApp.state(); S.till.trained = w; SSApp.save(true); }, was);
    // clock-in on tonight's closing, untrained
    await page.evaluate(P => { const S = SSApp.state(), site = S.site, d = '2026-12-28', t = S.till.sites[site]; delete S.till.trained[P.n];
      S.shifts.sched[site] = [{ id: 'w28a', date: d, start: '10:00', end: '15:00', who: P.n2 }, { id: 'w28b', date: d, start: '14:00', end: '20:00', who: P.n }];
      t.sessions = [{ id: 'w28o', site, who: P.n2, inAt: new Date(Date.now() - 6 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null }];
      S.shifts.punches[site] = [{ id: 'w28in', pid: P.id, who: P.n, in: new Date(Date.now() - 60000).toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/kiosk', 'staff');
    const tl = await page.locator('main .traincloser').first().innerText().catch(() => '');
    ok(/Before close: 5-min cash quiz \(needed to count the drawer\) ›/.test(tl), '4. clock-in: "Before close: 5-min cash quiz (needed to count the drawer) ›" (fixw36) (' + tl + ')');
    await kiosk(false);
    await page.evaluate(P => { const S = SSApp.state(); S.till.trained[P.n] = true; S.till.sites[S.site].sessions = []; S.shifts.sched[S.site] = []; S.shifts.punches[S.site] = []; SSApp.save(true); }, P);
  });

  // ---------- 5. closer's clock-out with closing steps not done ----------
  await step('5', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; S.shifts.checks[site + ':2026-12-28'] = {};
      S.shifts.punches[site] = [{ id: 'w28c', pid: P.id, who: P.n, in: new Date(Date.now() - 4 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/home', 'staff');
    await clearToasts(); await page.locator('main .homeout button', { hasText: 'Clock out' }).click(); await page.waitForTimeout(500);
    const box = page.locator('main .stepsask');
    const rows = await box.locator('.stepsrow').count();
    const still = await page.evaluate(() => !(SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'w28c') || {}).out);
    ok(rows >= 3 && still && /closing steps? not done/.test(await box.innerText()), '5. Clock out lists ' + rows + ' closing steps not done first (still on the clock: ' + still + ')');
    const r1 = box.locator('.stepsrow', { hasText: 'Reshelve' }), r2 = box.locator('.stepsrow', { hasText: 'Tidy' });
    await r1.locator('button', { hasText: 'Done' }).click(); await r2.locator('button', { hasText: 'Leave for the owner' }).click(); await page.waitForTimeout(300);
    ok(/✓ Done/.test(await r1.innerText()) && /↷ Left for the owner/.test(await r2.innerText()), '5. rows say ✓ Done and ↷ Left for the owner');
    const st = await page.evaluate(() => { const S = SSApp.state(), c = S.shifts.checks[S.site + ':2026-12-28'] || {}; return [Object.values(c).some(x => x && /^Reshelve/.test(x.t)), (S.shifts.reports || []).some(r => r.left && /^Tidy/.test(r.task))]; });
    ok(st[0] && st[1], '5. Done ticks the step; Left for the owner goes to the owner as a report (' + st + ')');
    await shot('staff8-steps');
    await box.locator('button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(600);
    const out = await page.evaluate(() => (SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'w28c') || {}).out);
    ok(!!out, '5. then it clocks out');
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.shifts.checks[S.site + ':2026-12-28'] = {}; S.shifts.reports = []; SSApp.save(true); });
  });

  // ---------- 6. sold out step ----------
  await step('6', async () => {
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const row = page.locator('main .cl-steps label.checkrow', { hasText: 'sold out' });
    await row.locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
    const bx = page.locator('main .cl-soldbox');
    ok(await bx.count() === 1 && !(await row.locator('input[type=checkbox]').isChecked()), '6. ticking asks "What sold out?" first, not ticked yet');
    await bx.locator('input').fill('Dog Man 12'); await bx.locator('button', { hasText: 'Save' }).click(); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const S = SSApp.state(), c = S.shifts.checks[S.site + ':2026-12-28'] || {}, x = Object.values(c).find(y => y && /sold out/.test(y.t || ''));
      return [x && x.note, (S.requests || []).some(q => q.t === 'Dog Man 12' && q.kind === 'out')]; });
    ok(r[0] === 'Dog Man 12' && r[1], '6. ticked with the note, and it is on the reorder list (' + r + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; SSApp.save(true); });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    await page.locator('main .cl-steps label.checkrow', { hasText: 'sold out' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(300);
    await page.locator('main .cl-soldbox button', { hasText: 'Nothing sold out' }).click(); await page.waitForTimeout(600);
    const n = await page.evaluate(() => { const S = SSApp.state(), c = S.shifts.checks[S.site + ':2026-12-28'] || {}, x = Object.values(c).find(y => y && /sold out/.test(y.t || '')); return x && x.note; });
    ok(n === 'Nothing sold out', '6. "Nothing sold out" ticks it too (' + n + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; SSApp.save(true); });
  });

  // ---------- 7 + 12. still on the clock button; safety rows ----------
  await step('7', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; S.upkeep = S.upkeep || {}; S.upkeep[site] = { done: {}, hist: {}, every: {}, off: {}, left: {} };
      S.shifts.punches[site] = [{ id: 'w28old', pid: P.id2, who: P.n2, in: new Date('2026-12-27T12:02:00').toISOString(), out: null, brk: 0, via: 'tablet' },
        { id: 'w28me', pid: P.id, who: P.n, in: new Date(Date.now() - 36e5).toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    // anchor 18 (a10, a12): front desk sees no name and no button for an old clock-in; the owner is told by itself
    ok(await page.locator('main .stillon button.stillgone').count() === 0 && await page.locator('main .stillon .stillanon').count() === 1, '7. front desk: no "Tell the owner" button, one line with no name');
    const tx = await main();
    ok(/No shift lead, manager or owner is on the clock/.test(tx) && !/Nobody above you/.test(tx), '7. "No shift lead, manager or owner is on the clock"');
    const g = await page.locator('main .up-safety [data-task]').evaluateAll(rs => rs.map(r => [r.getAttribute('role'), r.getAttribute('aria-label')]));
    ok(g.length > 0 && g.every(x => x[0] === 'group' && x[1]), '12. each safety row is a named group (' + JSON.stringify(g.slice(0, 2)) + ')');
    await shot('staff8-close');
    // 8. ← Home in store mode
    await go('#/cwant', 'staff');
    const hh = await page.locator('main .backhome').getAttribute('href').catch(() => '');
    ok(hh === '#/kiosk', '8. store mode: ← Home goes to the tablet\'s Hi screen (' + hh + ')');
    await go('#/kiosk', 'staff');
    ok(await page.locator('main .backhome').count() === 0, '8. and the Hi screen has no second Home');
    await kiosk(false);
    await go('#/cwant', 'staff');
    const h2 = await page.locator('main .backhome').getAttribute('href').catch(() => '');
    ok(h2 === '#/home' || h2 === null, '8. not in store mode: as before (' + h2 + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 9. return card ----------
  await step('9', async () => {
    await go('#/away/refund', 'staff');
    const pick = async (q, a) => { await page.locator('main .seg[aria-label="' + q + '"] button', { hasText: a }).first().click(); await page.waitForTimeout(150); };
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Like new'); await pick('When did they buy it?', 'In the last'); await pick('Proof they bought it here?', 'Receipt'); await pick('How did they pay?', 'Cash');
    const c = await page.locator('main .retchosen').innerText().catch(() => '');
    ok(/Your answers: Bought here: yes · Condition: like new · When: last \d+ days · Proof: receipt · Paid: cash/.test(c), '9. the result repeats the answers (' + c + ')');
    const ys = await page.locator('main .seg button').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().top + scrollY)).join(','));
    await pick('How did they pay?', 'Card'); await pick('How is it?', 'Looks read');
    const ys2 = await page.locator('main .seg button').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().top + scrollY)).join(','));
    ok(ys === ys2, '9. the answer buttons stay put while tapping');
  });

  // ---------- 10. help choice ----------
  await step('10', async () => {
    await page.evaluate(() => { const S = SSApp.state(); localStorage.removeItem('shop-steady-helpwho'); localStorage.removeItem('shop-steady-mode'); if (S.ramp) delete S.ramp.modes; SSApp.save(true); });
    await go('#/home', 'staff');
    const b = page.locator('main .modeask button', { hasText: 'Show me around' });
    if (!(await b.count())) return ok(false, '10. the help card shows');
    // read in the same turn as the tap, before any redraw
    const t = await page.evaluate(() => { const b = [...document.querySelectorAll('main .modeask button')].find(x => /Show me around/.test(x.textContent)); b.click();
      const c = document.querySelector('main .modeask'); return c ? c.innerText + (c.querySelector('button') ? ' +buttons' : '') : '(gone)'; });
    const m = await page.evaluate(() => JSON.parse(localStorage.getItem('shop-steady-helpwho') || '{}'));
    ok((/✓ Show me around/.test(t) && !/buttons/.test(t)) || t === '(gone)', '10. right after the tap: "✓ Show me around", no choices left (' + t + ')');
    ok(Object.values(m).includes('new'), '10. the pick is kept per person (shop-steady-helpwho)');
    await page.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('expert'));
  });

  // ---------- 11. Do we have it? Enter ----------
  await step('11', async () => {
    await go('#/cwant', 'staff');
    const q = page.locator('main input[aria-label^="Do we have it?"]');
    await q.click(); await page.keyboard.type('The Overstory'); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    const v = await page.locator('main input[aria-label^="Do we have it?"]').inputValue();
    const r = await page.locator('main section[aria-label="Do we have it?"] [role=status]').innerText();
    ok(v === 'The Overstory' && r.trim().length > 0, '11. fast typing then Enter keeps the words and searches (' + v + ' | ' + r.slice(0, 60) + ')');
    await q.fill(''); await q.click(); await page.keyboard.type('Overstory'); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    ok(await page.locator('main input[aria-label^="Do we have it?"]').inputValue() === 'Overstory', '11. one word, fast, then Enter: kept too');
  });

  // ---------- 13. quiz wording ----------
  await step('13', async () => {
    await go('#/cashtrain', 'staff');
    const tx = await main();
    ok(!/or you make the change yourself/.test(tx), '13. the odd answer wording is gone');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  else ok(true, 'no page errors');
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
