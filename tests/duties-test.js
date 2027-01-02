// Run: node tests/duties-test.js [screenshot folder]
// Owner duties (#/duties):
//   A. the engine: law dates move off weekends and federal holidays; a missed weekly duty stacks one line per missed
//      week and never drops off; ticking or skipping clears it; duties tick themselves from what the app sees
//      (receipts, estimated tax on Owner pay, bank deposit); a yearly date the owner typed rolls on when ticked;
//      Your answers turn duties on and off; a pasted to-do list adds each line once
//   B. in the demo app: the owner sees Missed / Today / This week, adds a to-do, reads All duties (levels,
//      "Automate it", steps, sources), Everything at a glance lists missed duties, and Front desk can't open it
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- A: without a browser ----------
const state = { site: 's1', tier: 'owner' };
const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
const A = { state: () => state, isoDay: iso, dayOf: t => (!t ? '' : /^\d{4}-\d\d-\d\d$/.test(t) ? t : iso(new Date(t))), addDays, uid: (() => { let i = 0; return () => 'id' + (++i); })(), me: () => 'Owner', save: () => {}, route: () => {},
  h: () => ({}), head: () => ({}), toast: () => {}, fmtDate: d => d, money: n => '$' + n, register: () => {}, D: { BUSINESS_TYPES: {} }, demo: true, VIEWS: {}, viewOn: () => true,
  site: () => ({ name: 'Test', type: 'bookstore' }),
  // wave 10: no state is assumed; this part tests a Wisconsin store (facts.js gives Wisconsin's last-day due date)
  taxState: () => ({ wi: true, code: 'WI', picked: true }), salesDueDay: () => (A.taxState && A.taxState().wi ? 'last' : '') };
const WI_STATE = A.taxState;
const ctx = { window: { SSApp: A }, console, Date, Set, Object, Array, String, Math, JSON, RegExp, Number, isFinite, Infinity, location: { hash: '' } };
ctx.window.window = ctx.window; vm.createContext(ctx);
['duties-data.js', 'duties.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx));
const D = ctx.window.SSDuties;
ok(!!D, 'duties-data.js and duties.js load');
ok(D.bizDay('2028-01-15') === '2028-01-18', 'Jan 15 2028 (Saturday, then King Day) moves to Tue Jan 18, as the IRS calendar says');
ok(D.bizDay('2027-01-31') === '2027-02-01', 'Jan 31 2027 (Sunday) moves to Mon Feb 1');
ok(D.bizDay('2027-04-15') === '2027-04-15' && D.bizDay('2027-07-31') === '2027-08-02', 'Apr 15 2027 stays; Jul 31 2027 (Saturday) moves to Mon Aug 2');

const t0 = iso(new Date());
state.duties = { s1: { since: addDays(t0, -21), a: { rentals: 'no', staff: 'no', building: 'no', salesTax: 'quarter', entity: 'llc', llcMonth: '8' } } };
let ag = D.agenda();
const rec = ag.filter(r => r.x.id === 'receipts' && r.kind === 'missed');
ok(rec.length === 3, 'Receipts missed three weeks: three lines stacked under Missed (' + rec.length + ')');
D.mark(rec[0].x, rec[0].due); D.mark(rec[1].x, rec[1].due, true);
ag = D.agenda();
ok(ag.filter(r => r.x.id === 'receipts' && r.kind === 'missed').length === 1, 'Ticking one and skipping one leaves the third waiting');
state.exp = [{ id: 'e1', site: 's1', date: rec[2].due, cat: 'Supplies', amt: 12 }];
ok(D.stateOf(rec[2].x, rec[2].due).by === 'app', 'An expense logged that week ticks the receipts duty by itself');
const dep = ag.find(r => r.x.id === 'deposit' && r.kind === 'missed');
ok(dep && dep.dues.length === 7, 'Daily bank deposit: the missed days of the last week stack on one line (' + (dep && dep.dues.length) + ')');
state.safe = { s1: { log: [{ k: 'deposit', at: addDays(t0, -1) + 'T16:00:00', amt: 300 }] } };
ok(D.agenda().find(r => r.x.id === 'deposit' && r.kind === 'missed').dues.length === 6, 'A deposit on the Safe log ticks that day');
const fed = D.duties().find(x => x.id === 'estfed'), jan = D.dueDates(fed, '2027-01-01', '2027-12-31');
ok(jan.join() === '2027-01-15,2027-04-15,2027-06-15,2027-09-15', 'Federal estimates in 2027: Jan 15 (for 2026 Q4), Apr 15, Jun 15, Sep 15');
state.payroll = { est: [{ y: 2026, q: 'Q4', to: 'fed', amt: 900 }] };
ok(D.stateOf(fed, '2027-01-15').by === 'app' && D.stateOf(D.duties().find(x => x.id === 'estwi'), '2027-01-15').st === 'open', 'A federal Q4 payment recorded on Owner pay ticks federal, not Wisconsin');
const llc = D.duties().find(x => x.id === 'llc');
ok(D.dueDates(llc, '2027-01-01', '2027-12-31').join() === '2027-09-30', 'LLC formed in August: annual report due Sep 30');
const st = D.duties().find(x => x.id === 'salestax');
ok(D.dueDates(st, '2027-01-01', '2027-12-31').join() === '2027-02-01,2027-04-30,2027-08-02,2027-11-01', 'Quarterly sales tax 2027: Feb 1, Apr 30, Aug 2, Nov 1 (weekend moves)');
state.duties.s1.a.salesTax = 'month';
ok(D.dueDates(st, '2027-01-01', '2027-12-31').length === 12, 'Monthly filer: 12 returns a year');
state.duties.s1.a.salesDay = '20';
ok(D.dueDates(st, '2027-01-01', '2027-02-28').join() === '2027-01-20,2027-02-22', 'Due the 20th: Jan 20, and Feb 20 (Saturday) moves to Mon Feb 22');
delete state.duties.s1.a.salesDay;
A.taxState = () => ({ wi: false });
ok(!D.duties().some(x => ['salestax', 'llc', 'trh', 'food', 'estwi'].includes(x.id)) && D.duties().some(x => x.id === 'llcother'), 'Another state: no Wisconsin duties, dates or fees');
const so = D.duties().find(x => x.id === 'salestaxother');
ok(so && D.dueDates(so, '2027-01-01', '2027-12-31').length === 0 && D.setupNeeded().some(s => s.q === 'salesDay'), 'Another state: no sales tax date until the owner picks the day');
state.duties.s1.a.salesDay = '20';
ok(D.dueDates(so, '2027-01-01', '2027-02-28').join() === '2027-01-20,2027-02-22', 'Another state, due the 20th: dates follow the answer');
delete state.duties.s1.a.salesDay; A.taxState = WI_STATE;
state.duties.s1.a.owners = 'more';
ok(D.duties().some(x => x.id === 'f1065') && !D.duties().some(x => x.id === 'return'), 'An LLC with two owners: Form 1065 by March 15, not a Schedule C');
delete state.duties.s1.a.owners; state.duties.s1.a.entity = 'corp';
ok(D.duties().some(x => x.id === 'estfed') && D.duties().some(x => x.id === 'f1120s'), 'An S-corp owner still sees estimated tax, and the 1120-S');
state.duties.s1.a.entity = 'llc';
ok(!D.duties().some(x => x.id === 'trh') && !D.duties().some(x => x.id === 'f941'), 'No rentals, no staff: no rooming-house license or Form 941');
state.duties.s1.a.rentals = 'yes'; state.duties.s1.a.staff = 'yes';
ok(D.duties().some(x => x.id === 'trh') && D.duties().some(x => x.id === 'f941') && D.duties().some(x => x.id === 'proptax'), 'Rentals and staff answered yes: license, guest register, property tax and Form 941 appear');
const ins = D.duties().find(x => x.id === 'insurance');
ok(D.setupNeeded().some(s => s.x && s.x.id === 'insurance'), 'Insurance asks for its renewal date first');
state.duties.s1.dates.insurance = addDays(t0, 5);
D.mark(ins, addDays(t0, 5));
ok(state.duties.s1.dates.insurance === addDays(t0, 5).replace(/^\d{4}/, y => String(+y + 1)), 'Ticking the insurance renewal rolls its date on a year');
ok(D.importTodos('- Call the bank about the old card | 2026-12-15\n[ ] Sign the vendor form\nSign the vendor form\n') === 2 && state.duties.s1.todos.length === 2
  && state.duties.s1.todos[0].due === '2026-12-15', 'A pasted list adds two to-dos once each, with the date');
ok(D.forGlance().filter(x => x.from === 'Owner duties' && /^Missed: \d+ owner dut/.test(x.t)).length === 1, 'Everything at a glance gets the missed duties as one line');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const br = await chromium.launch();
  const mk = async vp => {
    const c = await br.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
      const f = path.join(ROOT, q); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await c.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text()); });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && window.SSDuties && document.querySelector('main .view'));
    await page.evaluate(() => {
      const S = SSApp.state(), t0 = SSApp.isoDay(new Date()), d = n => SSApp.addDays(t0, n);
      S.tier = 'owner'; if (window.SSRamp) SSRamp.setMode('expert');
      (S.duties = S.duties || {})[S.site] = { since: d(-16), a: { rentals: 'yes', building: 'yes', salesTax: 'quarter', entity: 'llc', llcMonth: '8', cash: 'yes' },
        dates: { insurance: d(24) }, todos: [] };
      SSDuties.importTodos('Call the bank about the new card | ' + d(-1) + '\nSign the sample vendor form | ' + d(2) + '\nOrder more gift bags');
      SSApp.save(true); location.hash = '#/duties';
    });
    await page.waitForTimeout(500);
    return page;
  };
  const page = await mk({ width: 390, height: 844 });
  const txt = () => page.textContent('main');
  let t = await txt();
  ok(/Owner duties/.test(t) && /Missed/.test(t) && /This week/.test(t) && /Coming up/.test(t), 'Owner sees Missed, Today, This week and Coming up');
  ok(/Weekly look back[\s\S]{0,80}Missed [23] times/.test(t), 'A weekly duty missed more than once shows how many times, with each date');
  ok(/Call the bank about the new card/.test(t) && /Order more gift bags/.test(t), 'To-dos show: the late one in Missed, the undated one under My to-dos');
  if (OUT){ await page.evaluate(() => { const s = document.querySelector('section[aria-label="Missed"]'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, 'duties-1-agenda-phone.png') }); await page.evaluate(() => window.scrollTo(0, 0)); }
  if (OUT) await page.screenshot({ path: path.join(OUT, 'duties-2-agenda-full-phone.png'), fullPage: true });
  await page.fill('input[aria-label="New to-do"]', 'Ask the city clerk about the room tax'); await page.click('form.dtadd button'); await page.waitForTimeout(200);
  ok(/Ask the city clerk about the room tax/.test(await txt()), 'Adding a to-do puts it on the list');
  const n0 = await page.locator('.dtrow.late').count();
  await page.locator('.dtrow.late button:has-text("Skip this one")').first().click(); await page.waitForTimeout(200);
  ok(await page.locator('.dtrow.late').count() === n0 - 1, 'Skip this one takes one missed line off, the rest stay');
  await page.evaluate(() => { location.hash = '#/duties/all'; }); await page.waitForTimeout(300);
  t = await txt();
  ok(/Runs by itself/.test(t) && /App helps/.test(t) && /By hand for now/.test(t), 'All duties shows how far the app takes each one');
  ok(/Renew the tourist rooming house license/.test(t) && /Federal estimated tax/.test(t) && /Property tax installment/.test(t), 'Business, building and tax duties are all there');
  await page.locator('details.dtduty:has-text("Federal estimated tax") summary').click(); await page.waitForTimeout(150);
  const f = await page.textContent('details.dtduty:has-text("Federal estimated tax")');
  ok(/Automate it:/.test(f) && /EFTPS/.test(f) && /By hand, for now:/.test(f) && /Sources, checked/.test(f), 'A duty opens to Why, What the app does, Automate it, steps and dated sources');
  if (OUT){ await page.waitForTimeout(3000); await page.evaluate(() => { const s = document.querySelector('details.dtduty[open]'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, 'duties-3-all-duties-phone.png') }); }
  await page.evaluate(() => { location.hash = '#/duties/answers'; }); await page.waitForTimeout(250);
  ok(/How often do you file sales tax/.test(await txt()), 'Your answers asks the sales tax schedule');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'duties-4-answers-phone.png') });
  await page.evaluate(() => { location.hash = '#/glance'; }); await page.waitForTimeout(400);
  t = await txt();
  ok(/Owner duties/.test(t) && /Missed: \d+ owner duties/.test(t), 'Everything at a glance lists missed owner duties under Needs you now');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'duties-5-glance-phone.png') });
  await page.evaluate(() => { location.hash = '#/duties'; }); await page.waitForTimeout(300);
  ok(!/Look at Everything at a glance/.test((await page.textContent('section[aria-label="Today"]')).replace(/✓ Look at Everything at a glance/, '')), 'Opening Everything at a glance ticks today\'s "look at it" duty');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); location.hash = '#/duties'; SSApp.route(); }); await page.waitForTimeout(300);
  ok(!/Call the bank about the new card/.test(await txt()), 'A store manager can\'t see the owner\'s duties or to-dos');
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT){ const d = await mk({ width: 1280, height: 900 }); await d.screenshot({ path: path.join(OUT, 'duties-6-desktop.png'), fullPage: true }); }
  await br.close(); done();
})().catch(e => { console.error(e); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
