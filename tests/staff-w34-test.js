// Run: node tests/staff-w34-test.js [screenshot folder]
// Dec 28 anchor 22 playtests (a10, a11, a12), front desk round 14, in the demo:
//   1. Return, after Check my limit says yes: one box (no second line with "Next: tap Check my limit"), with
//      "Now in the Shopify POS app (the register): Orders → find the sale → Return → Cash", then Undo
//   2. Cash refund that waits for a manager (cash training not done) with nobody here: "Send to the owner (needed today)"
//      (or "Text the owner now" when the owner's number is saved) and "Nobody here? Say: …"
//   3. No shift today: "Not on today's schedule. That's OK, your hours still count." (calm, not a warning box)
//   4. Safety rows: your own check's button names it ("Done: Walk the exit routes")
//   5. The blank name tiles hold the space, so the PIN keys don't move when the names come
//   6. Tapped in on the tablet: the checklist's button is "Clock out now ›" (no PIN is asked)
//   7. After sending yesterday's stop time: "Yesterday: waiting for the owner's OK (6 h)" on the card and My hours
//   8. "How much help?" is not asked again for a person whose pick is saved for the store (a fresh device)
//   9. Delivery: from the second unknown book, "Skip titles for this box" stops the title questions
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
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (!window.__regPicked) { window.__regPicked = 1; const G = SSApp.state(); G.register = G.register || {}; G.register.sites = G.register.sites || {}; const r = (G.register.sites[G.site] = G.register.sites[G.site] || {}); r.set = r.set || {}; if (!r.set.kind) r.set.kind = 'shopify'; } if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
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

  // ---------- 1 + 2. return after a yes; cash waits for a manager, nobody here ----------
  await step('1', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.till.trained = {}; S.till.sites[S.site].sessions = [];
      S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {}); hb.awayLog = []; hb.away = hb.away || {}; delete hb.away.phone; hb.away.on = false; SSApp.save(true); });
    await refund('20');
    const vis = await page.evaluate(() => [...document.querySelectorAll('main .away .msg, main .away .retpin, main .away .retout')].filter(x => x.offsetParent).map(x => x.className));
    const res = await page.locator('main .awayres').innerText();
    ok(!/Next: tap Check my limit/.test(await page.locator('main .away').innerText()), '1. after the yes: no "Next: tap Check my limit" anywhere');
    ok(await page.locator('main .retpin').isHidden() && await page.locator('main .retout').isHidden(), '1. the line above and the answer below fold away: one box (' + vis.join(' | ') + ')');
    ok(/Now in the Shopify POS app \(the register\): Orders → find the sale → Return → Cash\./.test(res), '1. "Now in the Shopify POS app (the register): Orders → find the sale → Return → Cash" (' + res.replace(/\s+/g, ' ').slice(0, 260) + ')');
    const order = await page.evaluate(() => { const m = document.querySelector('main .awayres .msg'), k = [...m.querySelectorAll('.retnow, .cashalone, button')]; return k.map(x => x.className || x.textContent); });
    ok(/retnow/.test(order[0]) && /Undo/.test(await page.locator('main .awayres .msg button', { hasText: 'Undo' }).last().innerText()), '1. register line first, Undo last (' + order.join(', ') + ')');
    // 2. not cash-trained, nobody above on the clock, no number saved
    ok(await page.locator('main .cashalone button.cashsend', { hasText: 'Ask the owner or a manager to hand over the cash' }).count() === 1 && /Nobody here\? Say: "Sorry for the wait\. A manager has to hand over cash refunds\./.test(res),
      '2. nobody here: "Ask the owner or a manager to hand over the cash" (fixp18) and "Nobody here? Say: …"');
    await shot('staff-w34-refund');
    await page.locator('main .cashalone button.cashsend').click(); await page.waitForTimeout(300);
    ok(/✓ Sent to the owner at .*needed today/.test(await page.locator('main .cashalone').innerText()), '2. after Send: "✓ Sent to the owner at …"');
    // Undo brings the answer line back
    await page.locator('main .awayres button', { hasText: /^Not doing it\? Undo/ }).click(); await page.waitForTimeout(300);
    // fixp17 (p39): one state after Undo ("Undone" only); the answer line is back with the next change
    ok(await page.locator('main .retundone').isVisible() && await page.locator('main .retpin').isHidden(), '1. after Undo only "Undone" shows');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('20'); await page.waitForTimeout(200);
    ok(await page.locator('main .retpin').isVisible(), '1. a change brings the answer line back');
    // security v413: the owner's number shows only when "Reach you for" is "anything over the limits", away or not
    for (const [reach, n] of [['emergency', '21'], [null, '23'], ['none', '24'], ['over', '19']]){
      await page.evaluate(r => { const S = SSApp.state(), hb = S.handbook[S.site]; hb.awayLog = []; hb.away.phone = '(715) 555-0100'; if (r) hb.away.reach = r; else delete hb.away.reach; SSApp.save(true); }, reach);
      await refund(n);
      const href = await page.locator('main .cashalone a.textowner').getAttribute('href').catch(() => '');
      const send = await page.locator('main .cashalone button.cashsend').count();
      if (reach === 'over') ok(new RegExp('^sms:7155550100\\?&body=Cash%20refund%20of%20%24' + n + '\\.00').test(href || ''), '2. reach "over the limits": "Text the owner now" opens a text (' + (href || '').slice(0, 60) + ')');
      else ok(!href && send === 1, '2. reach "' + (reach || 'default (emergencies)') + '": no number, "Send to the owner" instead');
    }
    await page.evaluate(() => { const S = SSApp.state(); delete S.handbook[S.site].away.reach; SSApp.save(true); });
    // trained: no box
    await page.evaluate(() => { const S = SSApp.state(), hb = S.handbook[S.site]; hb.awayLog = []; S.till.trained[SSApp.me()] = new Date().toISOString(); SSApp.save(true); });
    await refund('22');
    ok(await page.locator('main .cashalone').count() === 0, '2. cash-trained: no "nobody here" box');
    await page.evaluate(() => { const S = SSApp.state(), hb = S.handbook[S.site]; hb.awayLog = []; delete hb.away.phone; S.till.trained = {}; SSApp.save(true); });
  });

  // ---------- 3, 6. tablet: no-shift line, Clock out now ----------
  await step('3', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.shifts.sched[S.site] = []; S.till.sites[S.site].sessions = []; SSApp.save(true); });
    await kiosk(true);
    await tapIn('Alex', '1111');
    const as = page.locator('main .clockas');
    const t = await as.innerText().catch(() => ''), cls = await as.getAttribute('class').catch(() => '');
    ok(/Not on today's schedule\. That's OK, your hours still count\./.test(t) && !/not on the schedule today/.test(t) && !/warn/.test(cls || ''), '3. "Not on today\'s schedule. That\'s OK, your hours still count." in a calm box (' + t + ' / ' + cls + ')');
    await page.locator('main button', { hasText: /^Clock in$/ }).first().tap(); await page.waitForTimeout(800);
    const seg = page.locator('main .seg button[data-part="close"]'); if (await seg.count()) { await seg.click(); await page.waitForTimeout(300); }
    const out = page.locator('main label', { hasText: /^Clock out/ }).locator('input[type=checkbox]').first();
    if (await out.count()) { await out.click(); await page.waitForTimeout(400); }
    const btn = page.locator('main .cl-clockbox button.cl-outnow');
    const bt = await btn.innerText().catch(() => '(none)');
    ok(bt === 'Clock out now ›', '6. tapped in on the tablet: "Clock out now ›" with no "(PIN)" (' + bt + ')');
  });

  // ---------- 7. yesterday's stop time sent ----------
  await step('7', async () => {
    const id = await alexId();
    await page.evaluate(id => { const S = SSApp.state(); S.kioskWho = null; S.shifts.punches[S.site] = [{ id: 'w34y', pid: id, who: 'Alex (sample)', in: new Date('2026-12-27T10:00:00').toISOString(), out: null }]; SSApp.save(true); }, id);
    await tapIn('Alex', '1111');
    ok(await page.locator('main .stopask').count() === 1, '7. yesterday\'s open clock-in asks when they left');
    await page.locator('main .stopask select.stophr').selectOption('16'); await page.locator('main .stopask select.stopmin').selectOption('00');
    await page.locator('main .stopask button', { hasText: 'Send my stop time to the owner' }).click(); await page.waitForTimeout(1500);
    const line = await page.locator('main .stopwait').first().innerText().catch(() => '');
    ok(/Yesterday: waiting for the owner's OK \(6 h\)/.test(line), '7. the card: "Yesterday: waiting for the owner\'s OK (6 h)" (' + line + ')');
    await shot('staff-w34-stopwait');
    await go('#/myhours');
    const mh = await page.locator('main .okcard').innerText().catch(() => '');
    ok(/Yesterday: waiting for the owner's OK \(6 h\)/.test(mh), '7. My hours: the same line under Times waiting for an OK (' + mh.replace(/\s+/g, ' ').slice(0, 120) + ')');
  });

  // ---------- 8. help pick kept for the store ----------
  await step('8', async () => {
    const id = await alexId();
    await page.evaluate(id => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.kioskWho = null; S.ramp = S.ramp || {}; S.ramp.modes = {}; S.ramp.modes['p' + id] = { m: 'new', at: new Date().toISOString() };
      localStorage.removeItem('shop-steady-helpwho'); localStorage.removeItem('shop-steady-mode'); SSApp.save(true); }, id);
    await tapIn('Alex', '1111');
    await go('#/home');
    ok(await page.locator('main .modeask').count() === 0, '8. a fresh device: Alex\'s saved pick counts, "How much help?" is not asked');
    await page.evaluate(() => { const S = SSApp.state(); S.ramp.modes = {}; localStorage.removeItem('shop-steady-helpwho'); SSApp.save(true); });
    await go('#/home');
    ok(await page.locator('main .modeask').count() === 1, '8. no pick saved: asked once');
    await page.locator('main .modeask button', { hasText: 'I know my way' }).click(); await page.waitForTimeout(300);
    const k = await page.evaluate(id => (SSApp.state().ramp.modes['p' + id] || {}).m, id);
    ok(k === 'expert', '8. the pick is saved for the store under Alex\'s id (' + k + ')');
    await kiosk(false);
  });

  // ---------- 4. safety rows ----------
  await step('4', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.kioskWho = null;
      S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
    const r = await page.evaluate(() => { const el = SSApp.upkeepDueLine('close'); if (!el) return null;
      const rows = [...el.querySelectorAll('.up-safety p[data-task]')], mine = rows.find(x => x.querySelector('button[aria-label^="Done:"]'));
      const b = mine && mine.querySelector('button[aria-label^="Done:"]');
      return { name: mine && mine.querySelector('b').textContent, text: b && b.textContent, aria: b && b.getAttribute('aria-label'), who: rows.map(x => (x.textContent.match(/Who: ([^.·]+?)(?:\.|Leave|$)/) || [])[1]) }; });
    ok(!r || !r.name || (r.text === 'Done: ' + r.name && r.aria === r.text), '4. your own check: the button reads "Done: ' + (r && r.name) + '" (' + (r && r.text) + ')');
    ok(!r || r.who.every(w => !w || /^(Anyone|shift lead or above|manager or owner|the owner)\s*$/.test(w)), '4. one "Who:" wording on every row (' + (r && r.who.join(' | ')) + ')');
  });

  // ---------- 5. blank name tiles ----------
  await step('5', async () => {
    await kiosk(true); await go('#/kiosk', 'owner');
    await go('#/home');
    // watch the tile area from the blank tiles to the names: it must not grow (the PIN keys below would move)
    const seen = await page.evaluate(() => new Promise(res => { const out = []; let done = false;
      const look = () => { const t = document.querySelector('main .whotiles'); if (!t || done) return; const ph = !!t.querySelector('.whoph'), k = document.querySelector('main .pinkeys');
        if (!out.length || out[out.length - 1].ph !== ph) out.push({ ph, h: t.offsetHeight, keys: k ? Math.round(k.getBoundingClientRect().top - t.getBoundingClientRect().top) : -1 }); // keys below the top of the tiles
        if (!ph){ done = true; mo.disconnect(); res(out); } };
      const mo = new MutationObserver(look); mo.observe(document.body, { childList: true, subtree: true });
      location.hash = '#/kiosk'; SSApp.route(); setTimeout(() => { done = true; mo.disconnect(); res(out); }, 6000); }));
    const a = seen.find(x => x.ph), z = seen.find(x => !x.ph);
    ok(a && z && z.h <= a.h + 2 && Math.abs(z.keys - a.keys) <= 2, '5. blank tiles hold the space: the PIN keys stay put when the names come (' + JSON.stringify(seen) + ')');
    await kiosk(false);
  });

  // ---------- 9. delivery: skip titles for this box ----------
  await step('9', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving = (S.receiving || []).filter(x => x.site !== S.site); SSApp.save(true); });
    await go('#/checkin', 'staff');
    await page.evaluate(() => { const d = document.querySelector('main .surprisebox'); if (d) d.open = true; });
    await page.locator('main .surprisebox input').fill('Ingram');
    await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(600);
    const sc = page.locator('main input[aria-label="Barcode"]');
    await sc.fill('9780000000019'); await sc.press('Enter'); await page.waitForTimeout(700);
    ok(await page.locator('main .titleask').count() === 1 && await page.locator('main .titleask button.skipall').count() === 0, '9. first unknown book: Title from the cover? with Skip only');
    await page.locator('main .titleask button', { hasText: /^Skip$/ }).click(); await page.waitForTimeout(200);
    await sc.fill('9780000000026'); await sc.press('Enter'); await page.waitForTimeout(700);
    const all = page.locator('main .titleask button.skipall');
    ok(await all.count() === 1 && (await all.innerText()) === 'Skip titles for this box', '9. second unknown book: "Skip titles for this box"');
    await all.click(); await page.waitForTimeout(300);
    await sc.fill('9780000000033'); await sc.press('Enter'); await page.waitForTimeout(700);
    ok(await page.locator('main .titleask').count() === 0 && /9780000000033/.test(await main()), '9. after it: the next new book asks nothing, its barcode is kept');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
