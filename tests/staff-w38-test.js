// Run: node tests/staff-w38-test.js [screenshot folder]
// Dec 28 anchor 26 playtests (a09, a10, a11, a12), front desk round 38:
//   1. "A new version is ready" updates by itself at a safe moment (Home with nothing typed; a lock on the store tablet),
//      has "Later", and on the store tablet says "Safe to tap: nothing you typed is lost".
//   2. Return answers: aria-pressed, a second tap keeps it on, "Your answers:" right above Check my limit, and changing an
//      answer keeps How much and Note.
//   3. "When did you leave yesterday?" hours start at the clock-in hour.
//   4. On the "Who's working?" screen the keys wait for the names.
//   5. Untrained: the checklist's first line is the cash quiz; the gate's "Can't now?" choices are buttons in view.
//   6. The ticked drawer step says "This step follows the drawer count".
//   7. "Lights off, doors locked" says "Tick it as you lock up".
//   8. Safety rows: each "Leave for the owner" names its check.
//   9. Store tablet saves list: a tapped-in person's own list shows their words (older than 5 minutes too).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  let release = null; // when set, sw.js names this release instead of the real one
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    let body = fs.readFileSync(fl);
    if (release && fl.endsWith(path.join('app', 'sw.js'))) body = String(body).replace(/CACHE = '[^']+'/, "CACHE = '" + release + "'");
    rt.fulfill({ status: 200, body, contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-28T17:30:00') }); // a Monday, closing time
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await ready();
  const P = await page.evaluate(async () => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const st = S.shifts.team[site].filter(p => !p.left && !p.leaving && p.tier === 'staff');
    st[0].pinHash = await SSShifts.hashPin(site, '2580');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = S.till.trained || {}; S.till.trained[st[0].n] = new Date().toISOString();
    S.till.sites[site].sessions = []; S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n }; });
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);
  const punch = (inAt, out) => page.evaluate(([P, inAt, out]) => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w38p', pid: P.id, who: P.n, in: new Date(inAt).toISOString(), out, brk: 0, via: 'tablet' }]; SSApp.save(true); }, [P, inAt, out]);

  // ---------- 2. return answers ----------
  await step('2', async () => {
    await kiosk(false); await go('#/away/refund', 'staff');
    const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
    const pick = async (q, a) => { await seg(q).filter({ hasText: a }).first().click(); await page.waitForTimeout(150); };
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Like new'); await pick('When did they buy it?', 'In the last');
    const amt = page.locator('main .grid.g2 input').first(), note = page.locator('main .grid.g2 input').nth(1);
    await amt.fill('12.50'); await note.fill('torn cover'); await page.waitForTimeout(400);
    await pick('Proof they bought it here?', 'Receipt'); await pick('How did they pay?', 'Cash');
    await pick('How did they pay?', 'Cash'); // a second tap
    const pressed = await seg('How did they pay?').evaluateAll(bs => bs.map(b => b.getAttribute('aria-pressed')).join(','));
    ok(pressed === 'true,false,false', '2. aria-pressed, and a second tap keeps it on (' + pressed + ')');
    await pick('How is it?', 'Looks read'); await pick('How is it?', 'Like new'); await page.waitForTimeout(400);
    ok(await amt.inputValue() === '12.50' && await note.inputValue() === 'torn cover', '2. changing an answer keeps How much and Note');
    const ch = page.locator('main .retchosen');
    ok(await ch.count() === 1 && /^Your answers: Bought here: yes · Condition: like new · When: last \d+ days · Proof: receipt · Paid: cash/.test((await ch.innerText()).trim()) && (await ch.locator('b').innerText()).trim() === 'Your answers:', '2. "Your answers:" in bold (' + (await ch.innerText()).trim() + ')');
    ok(await ch.evaluate(e => !!e.nextElementSibling && e.nextElementSibling.classList.contains('chkbtn')), '2. right above Check my limit');
    await shot('staff-w38-answers');
    await page.evaluate(() => { try { Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k)); } catch (e) {} });
  });

  // ---------- 3. stop time hours start at the clock-in ----------
  await step('3', async () => {
    await punch('2026-12-27T12:02:00', null); await kiosk(true, { id: P.id, n: P.n }); await go('#/kiosk', 'staff');
    const opts = await page.locator('main select.stophr option').evaluateAll(os => os.map(o => o.textContent));
    ok(opts[0] === 'Hour' && opts[1] === '12 PM' && opts.length === 25, '3. hours start at 12 PM, the clock-in (' + opts.slice(0, 3).join(', ') + ')');
    ok(/^11 AM \(next day\)$/.test(opts[24]) && opts.includes('1 AM (next day)'), '3. after midnight says "(next day)" (' + opts[24] + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 4. keys wait for the names ----------
  await step('4', async () => {
    await kiosk(true, null); await go('#/kiosk', 'staff');
    const first = await page.evaluate(() => new Promise(res => { const m = document.getElementById('main');
      const ob = new MutationObserver(() => { const p = m.querySelector('.pinpad'); if (!p) return; ob.disconnect(); res(p.style.visibility + (m.querySelector('button.whotile') ? '+names' : '')); });
      ob.observe(m, { childList: true, subtree: true }); location.hash = '#/kiosk'; SSApp.route(); setTimeout(() => res('none'), 3000); }));
    ok(first === 'hidden', '4. the keys wait while the names load (' + first + ')');
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => { const p = document.querySelector('main .pinpad'); return [p.style.visibility, document.querySelectorAll('main button.whotile').length]; });
    ok(after[0] === '' && after[1] >= 1, '4. then the names, then the keys (' + after + ')');
  });

  // ---------- 5. untrained: quiz first on the list; Can't now? as buttons ----------
  await step('5', async () => {
    await page.evaluate(P => { const S = SSApp.state(); delete S.till.trained[P.n]; SSApp.save(true); }, P);
    await punch('2026-12-28T16:00:00', null); await kiosk(true, { id: P.id, n: P.n }); await go('#/checklists/close', 'staff');
    const first = page.locator('main .cl-steps > :first-child');
    ok(/Take the 5-min cash quiz now \(needed before you count the drawer\)/.test(await first.innerText()) && await first.locator('a[href="#/cashtrain"]').count() === 1, '5. the checklist starts with the quiz');
    await go('#/till', 'staff');
    const row = page.locator('main .tillcantrow');
    const btns = await row.locator('button').evaluateAll(bs => bs.filter(b => b.offsetParent).map(b => b.textContent.trim()));
    ok(await row.isVisible() && btns.length === 3 && btns[0] === 'Count on paper' && /lock the drawer in the safe/.test(btns[1]) && /^Ask /.test(btns[2]), '5. "Can\'t now?" choices are buttons in view: ' + btns.join(' | '));
    ok(!(await page.locator('main details.tillcant').evaluate(d => d.open)), '5. the long steps stay under More');
    await row.locator('button', { hasText: 'Count on paper' }).click(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.querySelector('main details.tillcant').open && document.querySelector('main details.tillclose').open), '5. Count on paper opens the paper steps');
    await shot('staff-w38-gate');
    await page.evaluate(P => { const S = SSApp.state(); S.till.trained[P.n] = new Date().toISOString(); S.shifts.punches[S.site] = []; SSApp.save(true); }, P);
  });

  // ---------- 6 + 7. drawer step words; lock-up step ----------
  await step('6', async () => {
    await punch('2026-12-28T12:00:00', new Date('2026-12-28T17:20:00').toISOString());
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; SSApp.save(true); });
    await kiosk(true, { id: P.id, n: P.n }); await go('#/checklists/close', 'staff');
    const drow = page.locator('main .checkrow', { hasText: 'Count the drawer out' });
    await page.evaluate(P => { SSApp.autoTick('close', /drawer out|count .*\bout\b/i, P.n); SSApp.save(true); SSApp.route(); }, P);
    await page.waitForTimeout(500);
    await drow.locator('input').click(); await page.waitForTimeout(400);
    const tt = await toasts();
    ok(/This step follows the drawer count/.test(tt) && !/time clock/.test(tt), '6. "' + tt.split('\n')[0] + '"');
    ok(await drow.locator('input').isChecked(), '6. it stays ticked');
    const lights = await page.locator('main .checkrow', { hasText: 'Lights off' }).innerText();
    ok(/Tick it as you lock up/.test(lights), '7. "' + lights.split('\n')[0] + '"');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 8. safety rows name their check ----------
  await step('8', async () => {
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff';
      S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
    const r = await page.evaluate(() => { const el = SSApp.upkeepDueLine('close'); if (!el) return null;
      return [...el.querySelectorAll('.up-safety p[data-task]')].map(p => [p.querySelector('b') ? p.querySelector('b').textContent : '', [...p.querySelectorAll('button')].filter(x => /^Leave/.test(x.textContent)).map(x => x.textContent + '|' + x.getAttribute('aria-label'))]); });
    const all = (r || []).filter(x => x[1].length);
    ok(all.length >= 1 && all.every(([t, bs]) => bs.length === 1 && bs[0] === 'Leave for the owner: ' + t + '|Leave for the owner: ' + t), '8. each Leave for the owner names its check (' + (all[0] ? all[0][1][0] : 'none') + ')');
  });

  // ---------- 9. tapped-in person's own tablet saves show their words ----------
  await step('9', async () => {
    await kiosk(true, { id: P.id, n: P.n }); await go('#/jot/mine', 'staff');
    await page.evaluate(() => { const S = SSApp.state(), me = SSApp.me(), now = Date.now();
      S.wants = S.wants || {}; S.wants.list = (S.wants.list || []).concat([{ id: 'w38own', text: 'W38 tide tables', site: S.site, status: 'new', by: me, at: new Date(now - 20 * 60e3).toISOString() }]);
      localStorage.setItem('ss-jot-tabsaves', JSON.stringify({ day: new Date().toDateString(), ids: ['w38own'] })); SSApp.save(true); SSApp.route(); });
    await page.waitForTimeout(600);
    const lt = await page.locator('main .tabsaved').innerText().catch(() => '');
    ok(/W38 tide tables/.test(lt), '9. tapped in: their own save shows its words (' + lt.replace(/\s+/g, ' ').slice(0, 100) + ')');
    await kiosk(true, null); await go('#/jot/mine', 'staff');
    const lt2 = await page.locator('main .tabsaved').innerText().catch(() => '');
    ok(!/W38 tide tables/.test(lt2), '9. locked: not shown (older than 5 minutes, no name split out)');
    await page.evaluate(() => { const S = SSApp.state(); S.wants.list = (S.wants.list || []).filter(x => x.id !== 'w38own'); localStorage.removeItem('ss-jot-tabsaves'); SSApp.save(true); });
  });

  // ---------- 1. the update bar ----------
  await step('1', async () => {
    await kiosk(false); await go('#/inventory', 'staff');
    release = 'shop-steady-w38-a';
    ok(await page.evaluate(() => SSUpdate.check()), '1. a newer release is noticed');
    const bar = page.locator('.ss-update');
    ok(/A new version of the app is ready/.test(await bar.innerText()) && await bar.locator('button', { hasText: 'Later' }).count() === 1, '1. the bar has "Later"');
    await page.evaluate(() => { window.__w38 = 1; });
    await go('#/sales', 'staff'); await page.waitForTimeout(1200);
    ok(await page.evaluate(() => window.__w38 === 1), '1. a screen change away from Home does not reload');
    await bar.locator('button', { hasText: 'Later' }).click();
    ok(await page.locator('.ss-update').count() === 0, '1. Later hides it');
    await Promise.all([page.waitForEvent('load', { timeout: 8000 }), page.evaluate(() => { location.hash = '#/home'; })]);
    await ready();
    ok(await page.evaluate(() => window.__w38 === undefined && location.hash === '#/home'), '1. going Home with nothing typed updates by itself');
    ok(await page.locator('.ss-update').count() === 0, '1. and the bar is gone');
    // store tablet: tapped in, it waits; the words say it is safe; a lock updates
    await kiosk(true, { id: P.id, n: P.n }); await go('#/kiosk', 'staff');
    release = 'shop-steady-w38-b';
    ok(await page.evaluate(() => SSUpdate.check()), '1. tablet: a newer release is noticed');
    ok(/Safe to tap: nothing you typed is lost/.test(await page.locator('.ss-update').innerText()), '1. tablet: "Safe to tap: nothing you typed is lost"');
    await page.evaluate(() => { window.__w38 = 2; });
    await go('#/checklists', 'staff'); await page.waitForTimeout(1200);
    ok(await page.evaluate(() => window.__w38 === 2), '1. tablet: someone tapped in, no reload');
    await shot('staff-w38-update');
    await Promise.all([page.waitForEvent('load', { timeout: 8000 }), page.evaluate(() => SSApp.lockNow())]);
    await ready();
    ok(await page.evaluate(() => window.__w38 === undefined), '1. tablet: the lock updates by itself');
    await kiosk(false);
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  void dialogs;
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
