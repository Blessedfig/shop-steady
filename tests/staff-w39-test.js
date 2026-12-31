// Run: node tests/staff-w39-test.js [screenshot folder]
// Dec 28 anchor 27 playtests (a10, a11, a12), front desk round 39:
//   1. Closing safety rows: each row's "Who:" comes after its own name (its own part), and every "Anyone" row has Done.
//   2. Cash quiz: every question is a visible legend that names its answer group.
//   3. Cash drawer at 4 PM, closing: only the count-out form shows; the count-in stays in a closed fold (or is gone).
//   4. "Customer wants…": "Saved by you today (N)" for the tapped-in person's own saved requests; none while locked.
//   5. My hours: a time fix waiting shows "not final" only on the week its day falls in.
//   6. The store tablet's locked PIN screen has no "← Home".
//   7. Opening step "Read the notes from the last shift" (was "Check messages and online orders") opens the notes.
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
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-28T16:00:00') }); // a Monday, 4 PM
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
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
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);
  const punch = out => page.evaluate(([P, out]) => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w39p', pid: P.id, who: P.n, in: new Date('2026-12-28T12:00:00').toISOString(), out, brk: 0, via: 'tablet' }]; SSApp.save(true); }, [P, out]);
  const openNow = () => page.evaluate(() => { const S = SSApp.state(); const p = S.shifts.punches[S.site].find(x => x.id === 'w39p'); return !!p && !p.out; });
  const heads = () => page.evaluate(() => [...document.querySelectorAll('main h2')].filter(e => !e.closest('details:not([open])')).map(e => e.textContent.trim()));

  // ---------- 1. safety rows ----------
  await step('1', async () => {
    await punch(null); await kiosk(true, { id: P.id, n: P.n }); await go('#/checklists/close', 'staff');
    const rows = await page.evaluate(() => [...document.querySelectorAll('main .up-safety p[data-task]')].map(p => {
      const nm = p.querySelector('b'), parts = [...p.childNodes].map(c => c.nodeType === 3 ? c.textContent.trim() : '').filter(Boolean);
      const whoEl = [...p.querySelectorAll('span')].find(s => /Who:/.test(s.textContent) && !s.querySelector('span'));
      return { name: nm && nm.textContent, who: whoEl ? whoEl.textContent.trim() : '', looseText: parts.join('|'),
        whoAfterName: !!(nm && whoEl && (nm.compareDocumentPosition(whoEl) & Node.DOCUMENT_POSITION_FOLLOWING)),
        done: !!p.querySelector('button[aria-label^="Done:"]') }; }));
    ok(rows.length >= 2, '1. safety rows shown (' + rows.length + ')');
    ok(rows.every(r => r.whoAfterName && !/Who:/.test(r.looseText)), '1. every row: "Who:" in its own part after the name (' + rows.map(r => r.name + ' ' + r.who).join(' / ') + ')');
    ok(rows.filter(r => /Anyone/.test(r.who)).every(r => r.done) && rows.some(r => /Anyone/.test(r.who)), '1. every "Anyone" row has a Done button');
    await shot('staff-w39-safety');
  });

  // ---------- 2. quiz questions ----------
  await step('2', async () => {
    await go('#/cashtrain', 'staff');
    const q = await page.evaluate(() => [...document.querySelectorAll('main form fieldset')].map(f => { const l = f.querySelector(':scope > legend'), r = l && l.getBoundingClientRect();
      return { text: l ? l.textContent.trim() : '', shown: !!r && r.height > 0, named: !!l && f.getAttribute('aria-labelledby') === l.id }; }));
    ok(q.length >= 5 && q.every(x => x.shown && x.named && /^\d+\. .{8,}/.test(x.text)), '2. every quiz question is a visible legend naming its answers (' + q.length + ')');
  });

  // ---------- 3. drawer at 4 PM, closing ----------
  await step('3', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
    await go('#/checklists/close', 'staff'); await go('#/till', 'staff');
    let hs = await heads();
    ok(hs.includes('Count the drawer out') && !hs.includes('Count the drawer in'), '3. nothing counted in: count-out leads, count-in folded (' + hs.join(' | ') + ')');
    ok(await page.locator('main details.tillinfold').evaluate(d => !d.open).catch(() => false), '3. the count-in fold is closed');
    await page.evaluate(P => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = [{ id: 'w39s', site: S.site, who: P.n, inAt: new Date('2026-12-28T10:05:00').toISOString(), inTotal: st.float, inWant: st.float, events: [] }]; SSApp.save(true); }, P);
    await go('#/till', 'staff'); hs = await heads();
    ok(hs.includes('Count the drawer out') && !hs.includes('Count the drawer in'), '3. counted in this morning: only the count-out form (' + hs.join(' | ') + ')');
    await shot('staff-w39-drawer');
    await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
  });

  // ---------- 4. Saved by you today on Customer wants ----------
  await step('4', async () => {
    await page.evaluate(P => { const S = SSApp.state(); S.wants = S.wants || { list: [] }; S.wants.list = S.wants.list || [];
      const now = new Date().toISOString();
      S.wants.list.unshift({ id: 'w39a', site: S.site, at: now, by: P.n, text: 'The Night Circus', name: 'Pat Doe', contact: '555-0100', status: 'new' },
        { id: 'w39b', site: S.site, at: now, by: 'Someone Else', text: 'Dune', name: 'Lee Roe', contact: '555-0101', status: 'new' },
        { id: 'w39c', site: S.site, at: new Date('2026-12-26T12:00:00').toISOString(), by: P.n, text: 'Atlas', name: 'Kim Poe', contact: '555-0102', status: 'new' }); SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n }); await go('#/cwant', 'staff');
    const line = page.locator('main .mysavedcw');
    ok(await line.count() === 1 && /Saved by you today \(1\)/.test(await line.innerText()), '4. "Saved by you today (1)": ' + await line.innerText().catch(() => 'none'));
    ok(await line.locator('a').getAttribute('href') === '#/pickup', '4. it opens Customer pickup (Saved requests)');
    await shot('staff-w39-cwant');
    await kiosk(true, null); await go('#/cwant', 'staff');
    ok(await page.locator('main .mysavedcw').count() === 0, '4. locked tablet: no "Saved by you today" line');
    await page.evaluate(() => { const S = SSApp.state(); S.wants.list = S.wants.list.filter(x => !/^w39/.test(x.id)); SSApp.save(true); });
  });

  // ---------- 5. time fix on its own week ----------
  await step('5', async () => {
    await page.evaluate(P => { const S = SSApp.state(); S.knowhow = S.knowhow || {}; S.knowhow.asks = S.knowhow.asks || [];
      S.knowhow.asks.unshift({ id: 'w39k', site: S.site, by: P.n, at: new Date('2026-12-28T09:00:00').toISOString(),
        q: 'TIME FIX: I did not clock out on Sun, Dec 27. I clocked in at 10:00 AM and stopped at 4:00 PM. Please add my end time.' }); SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n }); await go('#/myhours', 'staff');
    const cards = async () => page.evaluate(() => [...document.querySelectorAll('main .card')].filter(c => /^(This|Last) week: hours/.test((c.querySelector('h2') || {}).textContent || ''))
      .map(c => c.querySelector('h2').textContent.slice(0, 9) + '=' + /not final/.test(c.textContent)));
    let c = await cards();
    ok(c.includes('This week=true') && c.includes('Last week=false'), '5. Sun Dec 27 fix: "not final" on this week only (' + c.join(', ') + ')');
    await page.evaluate(() => { const S = SSApp.state(), a = S.knowhow.asks.find(x => x.id === 'w39k'); a.q = a.q.replace('Sun, Dec 27', 'Fri, Dec 25'); SSApp.save(true); });
    await go('#/myhours', 'staff'); c = await cards();
    ok(c.includes('This week=false') && c.includes('Last week=true'), '5. Fri Dec 25 fix: on last week only (' + c.join(', ') + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.knowhow.asks = S.knowhow.asks.filter(x => x.id !== 'w39k'); SSApp.save(true); });
  });

  // ---------- 6. no ← Home on the locked PIN screen ----------
  await step('6', async () => {
    await kiosk(true, null); await go('#/kiosk', 'staff');
    ok(await page.locator('main .whotile').count() > 0, '6. the locked PIN screen shows names');
    ok(await page.locator('main a.backhome, main a.crumb').count() === 0, '6. no "← Home" (or back link) while locked');
    await kiosk(true, { id: P.id, n: P.n }); await go('#/till', 'staff');
    ok(await page.locator('main a.backhome').count() === 1, '6. tapped in, other screens keep "← Home"');
  });

  // ---------- 7. opening step wording ----------
  await step('7', async () => {
    await kiosk(false); await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
    const txt = await page.locator('main .cl-steps').innerText();
    ok(!/online orders/i.test(txt), '7. no "online orders" step');
    const row = page.locator('main .cl-steps .checkrow', { hasText: 'Read the notes from the last shift' }).first();
    const hrefs = await row.locator('a.cl-go').evaluateAll(as => as.map(a => a.getAttribute('href')));
    ok(hrefs.includes('#/handoff/read'), '7. "Read the notes from the last shift" opens the notes (' + hrefs.join(', ') + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
