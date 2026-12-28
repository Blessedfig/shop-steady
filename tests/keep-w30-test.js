// Run: node tests/keep-w30-test.js [screenshot folder]      (ONLY=sales,expenses for some screens; ROOT=/other/copy)
// Fixw30 (anchor 18: a01, a05, a06, a07, a08): "the first thing typed on a newly opened screen disappears".
// Each screen is opened fresh (a new page load, so late modules, cards and redraws all land), typed into at once
// (0 ms, 300 ms, 1 s and 2 s after it shows) while sync-style redraws land 0.5 to 3 s after the load (the same two
// lines sync.js refresh() runs), plus a plain redraw like a late card or a tap elsewhere. Then Save, and the saved
// record must hold what was typed. Also:
//   - a Save right after a redraw reads the boxes as they are at the tap
//   - a redraw keeps a tick (checkbox) changed and not yet saved, and a pick in a dropdown
//   - a05: the past-taxes card says "Save these answers" and "Save rate", and the ticks' Save keeps typed amounts
//   - a06: "Count it once more" keeps the typed cash sales (or says which figure it used), and a saved day's redraw
//     does not open the next day's late-count form
const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), OUT = process.argv[2] || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };
const DELAYS = [0, 300, 1000, 2000];

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null;
  const ready = () => page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && window.SSShifts && SSApp.daySales && SSApp.books, null, { timeout: 30000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
  // the whole device copy (state, drafts, "sent" marks) as it is now: every run starts from it
  const base = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); SSShifts.ensure(); SSApp.save(true); return JSON.stringify(Object.assign({}, localStorage)); });
  const st = fn => page.evaluate(fn);
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast, main .msg.err:not([hidden])')].map(t => t.textContent).join(' | '));

  // One run: start from the demo state, prep it, open the screen with a new page load, type after `wait` ms while
  // redraws land, Save, check.
  async function run(sc, wait) {
    // (on a plain page of the same site: the app writes its drafts as it closes)
    await page.goto('https://shop.test/shop-steady/privacy.html');
    await page.evaluate(s => { localStorage.clear(); sessionStorage.clear(); Object.entries(JSON.parse(s)).forEach(([k, v]) => localStorage.setItem(k, v)); }, base);
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
    if (sc.prep) await page.evaluate(sc.prep);
    await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });
    await page.goto('https://shop.test/shop-steady/app/?demo' + sc.hash);
    // sync-style redraws 0.5-3 s after the load, and one plain redraw (a late card, a toast's route) in between
    await page.evaluate(() => { [500, 1300, 2200, 3000].forEach(t => setTimeout(() => { if (!window.SSApp || !SSApp.route) return; SSApp.keepTyped = true; if (SSApp.fillSwitchers) SSApp.fillSwitchers(); SSApp.route(); }, t));
      setTimeout(() => window.SSApp && SSApp.route && SSApp.route(), 1700); });
    await page.locator(sc.first).first().waitFor({ state: 'attached', timeout: 20000 });
    if (sc.open) await sc.open();
    if (wait) await page.waitForTimeout(wait);
    if (process.env.TRACE) await page.evaluate(sel => { const t0 = performance.now(); let last = ''; window.__tr = []; const sv = SSApp.save; SSApp.save = function(l){ window.__tr.push(Math.round(performance.now() - t0) + ' save local=' + !!l + ' ' + new Error().stack.split('\n')[2].trim().slice(0, 90)); return sv.apply(this, arguments); }; const r = SSApp.route; SSApp.route = function(){ window.__tr.push(Math.round(performance.now() - t0) + ' route kt=' + SSApp.keepTyped + ' focus=' + (document.activeElement && document.activeElement.name)); return r.apply(this, arguments); };
      setInterval(() => { const v = [...document.querySelectorAll(sel)].map(x => x.name + '=' + x.value).join(','); if (v !== last){ last = v; window.__tr.push(Math.round(performance.now() - t0) + ' ' + v); } }, 20); }, process.env.TRACE);
    await sc.type();
    await sc.save();
    await page.waitForTimeout(900);
    const r = await sc.check();
    if (process.env.TRACE && !r) console.log((await page.evaluate(() => window.__tr || [])).join('\n'));
    return r;
  }
  // types like a person: the keys go into whatever box has focus, so a box replaced while typing keeps getting them
  const typeIn = async (sel, text) => { const l = page.locator(sel).first(); await l.click({ timeout: +(process.env.CT || 30000) }); await page.keyboard.type(text, { delay: 25 }); };
  const LATE = 'main .missday[data-day="2026-12-23"] details.missfix:has(input[aria-label="Cash counted ($)"])';
  // a Wisconsin store opened Apr 12, 2025, its months typed, no tax payment saved or answered (as tests/taxin-w25-test.js)
  const PASTTAX = async () => { const S = SSApp.state(); S.site = 'main';
    await SSApp.facts.set('business.state', 'wisconsin');
    S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
    S.exp = [{ id: 'nov-stock', site: 'main', date: '2026-11-10', cat: 'Inventory purchases', amt: 900, payee: 'Book supplier' }];
    S.cashflow = S.cashflow || {}; S.cashflow.main = { bank: 20000, accounts: [], days: { '2026-12-21': { total: 1055, tax: 55, at: '2026-11-30T21:00:00Z' } } };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] }); delete S.payroll.rateSeen;
    S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } }; S.loanready = {}; S.booksSite = 'all'; delete S.booksYear;
    const ms = (y, l, v) => Object.fromEntries(l.map(m => [y + '-' + m, v]));
    for (const [y, l] of [[2025, ['04', '05', '06', '07', '08', '09', '10', '11', '12']], [2026, ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']]]) {
      const Y = await SSApp.books.DB.year(y);
      Y.salesTypedBy = { main: ms(y, l, 30000) }; Y.taxTypedBy = { main: ms(y, l, 1650) }; Y.stockTypedBy = { main: ms(y, l, 15000) }; Y.rentTypedBy = { main: ms(y, l, 2500) };
      await SSApp.books.DB.saveYear(y, Y); }
    SSApp.save(true); };
  const NEWBILL = 'main .card.billacct:has(input[value="Prairie Yarn Supply"])';
  const tick = async sel => { await page.locator(sel).first().check(); };

  const SCREENS = [
    {
      name: 'Quick start step 2 (your name and PIN)', key: 'start2', hash: '#/start', first: 'main input[aria-label="Your name"]',
      prep: () => { const S = SSApp.state(), site = S.site; S.setup[site] = Object.assign({}, S.setup[site], { quick: { step: 1 } }); S.shifts.team[site] = S.shifts.team[site].filter(p => p.tier !== 'owner'); SSApp.save(true); },
      type: async () => { await typeIn('main input[aria-label="Your name"]', 'Dana'); await typeIn('main input[aria-label^="Your PIN"]', '4826'); },
      save: () => page.locator('main button', { hasText: /^Next$/ }).first().click(),
      check: () => st(() => SSApp.state().shifts.team[SSApp.state().site].some(p => p.n === 'Dana' && p.tier === 'owner')),
    },
    {
      name: 'Quick start step 3 (helper name, 16 or 17 tick, PIN)', key: 'start3', hash: '#/start', first: 'main input[aria-label="Their name"]',
      prep: () => { const S = SSApp.state(), site = S.site; S.setup[site] = Object.assign({}, S.setup[site], { quick: { step: 2 } }); SSApp.save(true); },
      type: async () => { await typeIn('main input[aria-label="Their name"]', 'Kylie'); await tick('main .qs input[type=checkbox] >> nth=1'); await typeIn('main input[aria-label^="Their PIN"]', '1357'); },
      save: () => page.locator('main button', { hasText: /^(Add|Add and go on)$/ }).first().click(),
      check: () => st(() => SSApp.state().shifts.team[SSApp.state().site].some(p => p.n === 'Kylie' && p.band === '16-17')),
    },
    {
      name: 'Team add (name, pay, 16 or 17)', key: 'team', hash: '#/team', first: 'main input[name=n]',
      type: async () => { await typeIn('main input[name=n]', 'Riley'); await typeIn('main input[name=rate]', '14.50'); await tick('main input[name=a1617]'); await typeIn('main input[name=pin]', '2468'); },
      save: () => page.locator('main button', { hasText: 'Add to team' }).first().click(),
      check: () => st(() => { const p = SSApp.state().shifts.team[SSApp.state().site].find(x => x.n === 'Riley'); // pay is kept apart from the team list
        return !!(p && p.band === '16-17' && new RegExp('"' + p.id + '":\\{[^}]*14\\.5').test(JSON.stringify(SSApp.state()))); }),
    },
    {
      name: 'Expenses (amount, paid to)', key: 'expenses', hash: '#/expenses', first: 'main form input[name=amt]',
      type: async () => { await typeIn('main form input[name=amt]', '61.40'); await typeIn('main form input[name=payee]', 'Paper Co'); await page.selectOption('main form select[name=cat]', 'Supplies'); }, // fixw36: no category picked for you
      save: () => page.locator('main form button[type=submit]').first().click(),
      check: () => st(() => SSApp.state().exp.some(x => x.payee === 'Paper Co' && +x.amt === 61.4)),
    },
    {
      name: "Today's sales (total, cash, card)", key: 'sales', hash: '#/sales', first: 'main input[name=total]',
      prep: () => { const S = SSApp.state(); S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({ days: {} }, S.cashflow[S.site]); delete S.cashflow[S.site].days['2026-12-28']; SSApp.save(true); },
      type: async () => { await typeIn('main input[name=total]', '940'); await typeIn('main input[name=cash]', '300'); await typeIn('main input[name=card]', '640'); },
      save: () => page.locator('main form button[type=submit]').first().click(),
      check: () => st(() => { const d = (SSApp.state().cashflow[SSApp.state().site].days || {})['2026-12-28'] || {}; return +d.total === 940 && +d.cash === 300 && +d.card === 640; }),
    },
    {
      name: 'Bills: a new supplier bill (amount due)', key: 'bills', hash: '#/bills', first: 'main button:has-text("+ Any other")',
      open: async () => { await page.locator('main button', { hasText: '+ Any other' }).click(); await page.locator('main input[name=name]').fill('Prairie Yarn Supply');
        await page.locator('main button', { hasText: 'Add it' }).click(); await page.locator(NEWBILL).first().waitFor();
        await page.locator(NEWBILL + ' details summary', { hasText: 'Change the details' }).first().click(); },
      type: async () => { await typeIn(NEWBILL + ' input[aria-label="Due now: minimum or invoice ($)"]', '612.40'); },
      save: () => page.locator(NEWBILL + ' button', { hasText: 'Save details' }).first().click(),
      check: () => st(() => /"name":"Prairie Yarn Supply"[^}]*"min":612\.4|"min":612\.4[^}]*"name":"Prairie Yarn Supply"/.test(JSON.stringify(SSApp.state()))),
    },
    {
      name: 'Timesheets: fix a missed clock-out (time, reason)', key: 'fix', hash: '#/timesheets/fix.w30a', first: 'main [data-pu="w30a"]',
      prep: () => { const S = SSApp.state(), site = S.site, p = S.shifts.team[site].find(x => x.tier !== 'owner');
        S.shifts.punches[site] = [{ id: 'w30a', pid: p.id, who: p.n, in: new Date('2026-12-26T09:00:00').toISOString(), brk: 0 }]; SSApp.save(true); },
      open: () => page.locator('main [data-pu="w30a"] details').first().evaluate(d => { d.open = true; }),
      type: async () => { const f = 'main [data-pu="w30a"] form:has(input[name=why]) '; await page.locator(f + 'input[name=out]').first().fill('2026-12-26T18:00'); await typeIn(f + 'input[name=why]', 'Sam said 6 PM'); },
      save: () => page.locator('main [data-pu="w30a"] form:has(input[name=why]) button[type=submit]').first().click(),
      check: () => st(() => { const p = SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w30a'); return !!(p && p.out); }),
    },
    {
      name: 'Payroll: withholding boxes (federal, state)', key: 'payroll', hash: '#/payroll', first: 'main button:has-text("Save this pay run")',
      prep: () => { const S = SSApp.state(), site = S.site;
        S.pay = S.pay || {}; S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag: 5, at: '2026-12-27', ok: true }; S.payPer = { start: '2026-11-29', end: '2026-12-12' };
        S.payroll = { settings: { provider: 'self', picked: true }, runs: [], people: {} };
        S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
        const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0], pn = (id, a, z) => ({ id, pid: p.id, who: p.n, in: a, out: z, brk: 0 });
        S.shifts.punches[site] = [pn('w2', '2026-12-01T09:00:00', '2026-12-01T17:00:00'), pn('w3', '2026-12-08T09:00:00', '2026-12-08T17:00:00')]; SSApp.save(true); },
      open: async () => { await page.locator('main button:has-text("Save this pay run")').first().click(); await page.locator('main form.takehome input[name$=":fit"]').first().waitFor(); },
      type: async () => { await typeIn('main form.takehome input[name$=":fit"]', '30'); if (await page.locator('main form.takehome input[name$=":sit"]').count()) await typeIn('main form.takehome input[name$=":sit"]', '12'); },
      save: () => page.locator('main form.takehome button[type=submit]').first().click(),
      check: () => st(() => JSON.stringify(SSApp.state().payroll.runs).includes('"fit":30') || /"fit":"?30/.test(JSON.stringify(SSApp.state().payroll))),
    },
    {
      name: 'Drawer: a late count (cash counted, cash sales, where)', key: 'drawer', hash: '#/drawerlog', first: 'main .missday[data-day="2026-12-23"] details.missfix',
      prep: () => { const S = SSApp.state(), site = S.site, T = S.shifts.team[site], p = T.find(x => x.tier !== 'owner');
        S.register = S.register || {}; S.register.sites = S.register.sites || {}; S.register.sites[site] = Object.assign(S.register.sites[site] || {}, { set: { kind: 'square' } });
        S.cashflow = S.cashflow || {}; S.cashflow[site] = Object.assign({ days: {} }, S.cashflow[site]); S.cashflow[site].days['2026-12-23'] = { total: 250, cash: 90, card: 160, tax: 12, at: '2026-12-23T20:00:00Z' };
        S.shifts.punches[site] = [{ id: 'w30d', pid: p.id, who: p.n, in: new Date('2026-12-23T10:00:00').toISOString(), out: new Date('2026-12-23T16:00:00').toISOString(), brk: 0, via: 'tablet' }];
        S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.sites[site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [] }; SSApp.save(true); },
      open: () => page.locator(LATE + ' summary', { hasText: 'Add a late count' }).first().click(),
      type: async () => { await typeIn(LATE + ' input[aria-label="Cash counted ($)"]', '250'); await typeIn(LATE + ' input[aria-label="That day\'s cash sales ($)"]', '100');
        await typeIn(LATE + ' input[aria-label="Where it was counted"]', 'envelope in the safe'); },
      save: () => page.locator(LATE + ' button[type=submit]').first().click(),
      check: () => st(() => { const f = ((SSApp.state().till.sites[SSApp.state().site].missFix || {})['2026-12-23'] || [])[0]; return !!(f && +f.amt === 250 && +f.cash === 100); }),
    },
    {
      name: 'Past taxes: "Type the amounts" then the ticks\' Save', key: 'pasttax', hash: '#/money', first: 'main .catchtop .yrrow[data-y="2026"]',
      prep: PASTTAX,
      open: async () => { const r = page.locator('main .catchtop .yrrow[data-y="2026"]'); await r.locator('button:text-is("Some")').click();
        await r.locator('details.yrestamt summary').first().click(); },
      type: async () => { await typeIn('main .catchtop .yrrow[data-y="2026"] .estbefore input[type=number]', '1700'); },
      save: () => page.locator('main .catchtop .yrrow[data-y="2026"] .yrsome > button', { hasText: 'Save' }).first().click(),
      check: () => st(() => ((SSApp.state().payroll || {}).est || []).some(r => +r.amt === 1700 && r.before)),
    },
    {
      name: 'I need the owner (what you need)', key: 'needowner', hash: '#/needowner', first: 'main textarea',
      type: async () => { await typeIn('main textarea', 'The card reader is down'); },
      save: () => page.locator('main button', { hasText: 'Send to the owner' }).first().click(),
      check: () => st(() => JSON.stringify(SSApp.state()).includes('The card reader is down')),
    },
    {
      name: 'Rough moment (what happened)', key: 'rough', hash: '#/away/rudeme', first: 'main input[aria-label="What happened (a few words)"]',
      type: async () => { await typeIn('main input[aria-label="What happened (a few words)"]', 'Yelled about a return'); },
      save: () => page.locator('main button', { hasText: /^Send/ }).first().click(),
      check: () => st(() => JSON.stringify(SSApp.state()).includes('Yelled about a return')),
    },
  ];

  const table = [];
  for (const sc of SCREENS) {
    if (ONLY.length && !ONLY.includes(sc.key)) continue;
    const res = [];
    for (const w of DELAYS) {
      let r = false, why = '';
      try { r = await run(sc, w); } catch (e) { why = e.message.split('\n')[0].slice(0, 120); }
      if (!r && !why) why = (await toasts()).slice(0, 160);
      if (!r && process.env.DBG) console.log(await page.evaluate(() => JSON.stringify((SSApp.state().payroll || {}).est) + JSON.stringify(((SSApp.state().payroll || {}).runs || []).map(r => r.rows))));
      if (!r && process.env.DBG) console.log(await page.evaluate(() => location.hash + ' open:' + [...document.querySelectorAll('main details')].filter(d => d.open).map(d => d.querySelector('summary').textContent.trim().slice(0, 30)).join('/')));
      if (!r && process.env.DBG) console.log(await page.evaluate(() => [...document.querySelectorAll('main input,main textarea,main button')].map(e => e.tagName + ':' + (e.value || e.textContent).trim().slice(0, 40)).join(' | ')));
      res.push(r ? 'ok' : 'LOST');
      if (!r) console.log('   ' + sc.key + ' @' + w + ' ms: ' + why);
      if (!r && OUT) await shot('keep-w30-' + sc.key + '-' + w);
    }
    table.push([sc.name, res.join(' ')]);
    ok(res.every(x => x === 'ok'), sc.name + ': typed at ' + DELAYS.join('/') + ' ms after it opened, saved as typed (' + res.join(' ') + ')');
  }
  console.log('\n' + table.map(([n, r]) => '  ' + n.padEnd(58) + r).join('\n') + '\n');
  if (ONLY.length && !ONLY.includes('rule')) { ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')'); await b.close(); return done(); }

  // ---------- the keep rule itself (demo, no reload) ----------
  await page.goto('https://shop.test/shop-steady/privacy.html');
  await page.evaluate(s => { localStorage.clear(); Object.entries(JSON.parse(s)).forEach(([k, v]) => localStorage.setItem(k, v)); }, base);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
  const go = async hs => { await page.evaluate(h => { location.hash = '#/x'; location.hash = h; SSApp.route(); }, hs); await page.waitForTimeout(600); };
  const syncRedraw = () => page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); });
  const plainRedraw = () => page.evaluate(() => SSApp.route());
  // a. Team add: a tick and a level pick, then a sync redraw and a plain one (a late card): both stay; the Save reads them
  await go('#/team');
  await page.fill('main input[name=n]', 'Casey'); await page.check('main input[name=a1617]'); await page.selectOption('main select[name=tier]', 'lead');
  await page.locator('main h1').first().click();
  await syncRedraw(); await page.waitForTimeout(300);
  ok(await page.locator('main input[name=a1617]').isChecked() && await page.locator('main select[name=tier]').inputValue() === 'lead' && await page.locator('main input[name=n]').inputValue() === 'Casey', 'a. a sync redraw keeps a typed name, a tick and a pick');
  await plainRedraw(); await page.waitForTimeout(300);
  ok(await page.locator('main input[name=n]').inputValue() === 'Casey' && await page.locator('main select[name=tier]').inputValue() === 'lead', 'a. a plain redraw (a late card, a tap elsewhere) keeps the typed name and pick');
  // b. a Save with a box missing says "Not saved: …" by the button, and the boxes stay
  await page.locator('main button', { hasText: 'Add to team' }).first().click(); await page.waitForTimeout(400);
  // w33 (a01): Team's Add someone says it once, in its own line right above the button (no toast, no "Not saved" copy)
  const ns = (await page.locator('main .notsaved').allInnerTexts()).concat(await page.locator('main form.addperson .adderr:visible').allInnerTexts());
  ok(ns.length === 1 && /^(Not saved: )?The PIN needs 4 to 6 digits\.?$/.test(ns[0]) && await page.locator('main input[name=n]').inputValue() === 'Casey', 'b. a refused Save says it by the button: "' + ns.join(' | ') + '"');
  await page.fill('main input[name=pin]', '8642'); await page.waitForTimeout(100);
  ok(await page.locator('main .notsaved').count() === 0, 'b. typing again takes the line away');
  await page.locator('main button', { hasText: 'Add to team' }).first().click(); await page.waitForTimeout(600);
  const added = await st(() => SSApp.state().shifts.team[SSApp.state().site].find(p => p.n === 'Casey'));
  ok(!!added && added.tier === 'lead' && added.band === '16-17', 'b. then it saves what the boxes held at the tap (' + JSON.stringify(added && [added.tier, added.band]) + ')');
  ok(await page.locator('main input[name=n]').inputValue() === '' && await page.locator('main .notsaved').count() === 0, 'b. after a good save the form is empty again (the Save used its own boxes)');
  // c. a box typed in one card stays when a Save in another card redraws the screen (Bills: a new bill's name, then
  // "Save details" on another bill)
  await go('#/bills');
  await page.locator('main button', { hasText: '+ Any other' }).click(); await page.fill('main input[name=name]', 'Halfway typed');
  await page.locator('main button', { hasText: 'Save details' }).first().evaluate(b => b.click()); await page.waitForTimeout(500);
  ok(await page.locator('main input[name=name]').inputValue().catch(() => '') === 'Halfway typed', 'c. a Save elsewhere on the screen keeps a half-typed box');
  // d. a05: the past-taxes card's buttons say what they save
  await page.evaluate(PASTTAX); await go('#/money'); await page.locator('main .catchtop .yrrow[data-y="2026"]').waitFor();
  await page.locator('main .catchtop .yrrow[data-y="2026"] button:text-is("Some")').click(); await page.waitForTimeout(300);
  const labels = await page.locator('main .catchtop .yrrow[data-y="2026"] .yrsome > button').allInnerTexts();
  ok(labels.includes('Save these answers') && !labels.includes('Save'), 'd. the ticks\' button says "Save these answers" (' + labels.join(' | ') + ')');
  const rateBtn = await page.locator('main .raterow button').allInnerTexts();
  ok(!rateBtn.length || rateBtn.every(t => t === 'Save rate'), 'd. the rate button says "Save rate" (' + rateBtn.join(' | ') + ')');
  // e. a06: "Count it once more" keeps the typed numbers and says which cash sales it used; a saved day's redraw
  // does not open the next day's form
  await page.evaluate(SCREENS.find(x => x.key === 'drawer').prep);
  await page.evaluate(() => { const S = SSApp.state(), site = S.site, p = S.shifts.punches[site][0];
    S.shifts.punches[site].push(Object.assign({}, p, { id: 'w30e', in: new Date('2026-12-22T10:00:00').toISOString(), out: new Date('2026-12-22T16:00:00').toISOString() })); SSApp.save(true); });
  await go('#/drawerlog');
  await page.locator(LATE.replace(':has(input[aria-label="Cash counted ($)"])', '') + ' summary').first().click();
  await page.fill(LATE + ' input[aria-label="Cash counted ($)"]', '300'); await page.fill(LATE + ' input[aria-label="Where it was counted"]', 'the envelope');
  await page.locator(LATE + ' button[type=submit]').click(); await page.waitForTimeout(400);
  const t1 = await toasts();
  ok(/\$60\.00 over\. Count it once more.*Using \$90\.00 cash sales from that day's sales\./.test(t1), 'e. once more, with the cash sales it used: ' + t1.slice(0, 160));
  await syncRedraw(); await page.waitForTimeout(400);
  ok(await page.locator(LATE + ' input[aria-label="Cash counted ($)"]').inputValue() === '300' && await page.locator(LATE).evaluate(d => d.open), 'e. a redraw keeps the form open with the count in it');
  await page.fill(LATE + ' input[aria-label="That day\'s cash sales ($)"]', '150'); await page.locator(LATE + ' button[type=submit]').click(); await page.waitForTimeout(600);
  const fx = await st(() => ((SSApp.state().till.sites[SSApp.state().site].missFix || {})['2026-12-23'] || [])[0]);
  ok(!!fx && fx.cash === 150 && fx.amt === 300, 'e. with the cash sales typed it matches and saves (' + JSON.stringify(fx && [fx.amt, fx.cash]) + ')');
  ok(await page.locator('main .missday[data-day="2026-12-22"] details.missfix[open]').count() === 0, 'e. the next day\'s late-count form stays folded');
  await shot('keep-w30-drawer');
  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
