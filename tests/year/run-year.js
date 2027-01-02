// One practice bookstore, January 2027 to January 2028, a day at a time, through the real screens: clocking in and out,
// checklists, the drawer, the day's sales, customer orders, gift cards, used books, events, bills, pay days, schedules,
// people leaving and starting. What truly happened is kept beside it (ledger.json), so year-audit.js can ask whether the
// app still says the same a year later. The dice are seeded: the same year every time.
//   sudo bash tests/year/world.sh && node tests/year/seed.js && node tests/year/run-year.js [from day] [to day]
const fs = require('fs'), path = require('path');
const W = require('./world.js'), { errand } = require('./ui.js'), { member } = require('./seed.js'), M = require('../playtest/books-seed.js'), { B } = W;
const FROM = process.argv[2] || '2027-01-02', TO = process.argv[3] || '2028-01-31', OUT = process.env.YEAR_OUT || path.join(W.DIR, 'out');
fs.mkdirSync(OUT, {recursive:true});
const LF = path.join(OUT, 'ledger.json'), L = fs.existsSync(LF) ? JSON.parse(fs.readFileSync(LF)) : {days:{}, punches:[], exp:[], orders:[], gifts:[], events:[], used:[], notes:0, wants:0, returns:[], drawer:[], miss:{}, speed:[], paid:[]};
const r2 = n => Math.round(n * 100) / 100, pad = n => String(n).padStart(2, '0');
const add = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, dow = d => new Date(d + 'T12:00:00Z').getUTCDay();
function dice(seed){ let a = 7; for (const c of seed) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const SEASON = [0.75, 0.7, 0.8, 0.85, 0.95, 1, 1.15, 1.1, 0.95, 0.95, 1.2, 1.85], DOW = [0, 0.9, 0.9, 0.9, 0.95, 1.15, 1.4], UTIL = [310, 290, 240, 180, 150, 170, 210, 215, 160, 190, 260, 320];
const CUST = ['Ann Becker', 'Bill Novak', 'Carla Dietz', 'Don Schultz', 'Eve Larson', 'Fran Kozak', 'Gus Meyer', 'Hope Lind', 'Ivy Brandt', 'Jack Wolfe', 'Kim Tran', 'Lou Peters', 'Mae Olson', 'Ned Fischer', 'Opal Reed', 'Pat Quinn', 'Rita Salas', 'Stan Jonas', 'Tess Aune', 'Uma Patel', 'Vic Marsh', 'Wes Holm', 'Yara Cruz', 'Zeke Hahn'];
const BOOKS = [['The Long Winter', 9.99], ['Braiding Sweetgrass', 20], ['Wisconsin Death Trip', 29.95], ['Frieren vol. 9', 11.99], ['A Sand County Almanac', 16.95], ['The Hobbit', 18.99], ['Dune', 19.99], ['Charlotte\'s Web', 9.99], ['One Piece vol. 104', 11.99], ['The Women', 30], ['Project Hail Mary', 20], ['Little Women', 14]];

// Who works when. from/to: the days they are on the team. The year's comings and goings are in LIFE below.
const CREW = {
  Max:{email:'mgr@test.local', to:'2027-08-27', wk:{1:['09:00', '17:00'], 2:['09:00', '17:00'], 3:['09:00', '17:00'], 4:['09:00', '17:00']}},
  Sam:{email:'sam@test.local', to:'2027-12-31', wk:{3:['15:00', '20:00'], 5:['15:00', '20:00'], 6:['15:00', '20:00']}},
  Kayla:{email:'staff@test.local', to:'2027-05-14', wk:{4:['15:00', '20:00'], 6:['10:00', '16:00']}},
  Tara:{email:'tara@test.local', from:'2027-06-01', wk:{1:['15:00', '20:00'], 2:['15:00', '20:00'], 4:['15:00', '20:00'], 6:['10:00', '16:00']}},
  Priya:{email:'priya@test.local', from:'2027-08-30', wk:{1:['09:00', '17:00'], 2:['09:00', '17:00'], 3:['09:00', '17:00'], 4:['09:00', '17:00']}},
  'Kayla B':{email:'staff@test.local', from:'2027-11-15', to:'2028-01-02', wk:{3:['15:00', '20:00'], 5:['12:00', '18:00'], 6:['11:00', '19:00']}},
  Dana:{email:'owner@test.local', wk:{5:['09:00', '15:00']}},
};
// The second year (bad.js): another crew, other numbers, and the same daily round
const BAD = process.env.YEAR_KIND === 'bad' ? require('./bad.js') : null;
if (BAD){ for (const k of Object.keys(CREW)) delete CREW[k]; Object.assign(CREW, BAD.CREW); const was = M.closed; M.closed = d => was(d) || BAD.shut(d); }
const on = (n, d) => !!CREW[n] && (!CREW[n].from || d >= CREW[n].from) && (!CREW[n].to || d <= CREW[n].to);
const plan = d => M.closed(d) ? [] : (BAD && BAD.LENA_SICKWEEK(d) ? ['Lena'] : Object.keys(CREW).filter(n => on(n, d) && CREW[n].wk[dow(d)] && (!BAD || BAD.works(n, d, dow(d))))).map(n => BAD && BAD.LENA_SICKWEEK(d) ? {n, a:'10:00', b:'16:00'} : ({n, a:CREW[n].wk[dow(d)][0], b:CREW[n].wk[dow(d)][1]})).sort((x, y) => x.a.localeCompare(y.a));
const dev = n => W.device(CREW[n].email, n === 'Dana' ? 'laptop' : n === 'Max' || n === 'Priya' ? 'tablet' : 'phone');
const own = () => dev('Dana'), mgrOn = d => on('Max', d) ? 'Max' : on('Priya', d) ? 'Priya' : 'Dana';

// One errand that may fail without ending the year: what went wrong is counted and kept (the first three of each kind).
async function tryIt(what, day, page, fn, arg){
  const t = Date.now(), e0 = W.errs.length;
  try { const r = await errand(page, fn, arg); L.speed.push([day, what, Date.now() - t]); return r; }
  catch (e){ const m = L.miss[what] = L.miss[what] || {n:0, eg:[]}; m.n++; if (m.eg.length < 3) m.eg.push(day + ': ' + e.message.split('\n')[0].slice(0, 700)); return null; }
  finally { for (const x of W.errs.slice(e0)) x.during = what; }
}
const clockIn = (d, n) => n === 'Dana' ? null : dev(n).then(p => tryIt('clock in', d, p, async u => { await SSApp.sync.pull(); await u.go('#/home'); await u.press("I don't remember", null, true); await u.press('Clock in'); await u.press('Clock in', document.querySelector('.earlyask') || document.createElement('i'), true); await u.send(); await u.nap(50);
  if (!/Clocked in since|clocked in/i.test(u.text())) throw new Error('did not clock in: ' + u.text().slice(0, 300)); return true; }));
const clockOut = (d, n) => n === 'Dana' ? null : dev(n).then(p => tryIt('clock out', d, p, async u => { await SSApp.sync.pull(); await u.go('#/clock'); await u.press('Clock out');
  for (const w of ['Clock out anyway', /^Clock out, /, 'I\'m not closing today', 'Clock out now', 'Clock out']) await u.press(w, null, true);
  await u.send(); await u.go('#/clock'); if (!/clocked out/i.test(u.text())) throw new Error('still in: ' + u.text().slice(0, 500)); return true; }));
const expense = async (d, cat, amt, note, more) => { const p = await own(), ok = await tryIt('expense', d, p, async (u, x) => { await u.go('#/expenses'); u.fill('Date', x.d); u.fill('Category', x.cat); await u.nap(20); u.fill('Amount ($)', String(x.amt)); u.fill('Note', x.note); { const m = document.querySelector('main [name=covers]'); if (m && u.vis(m)){ m.value = x.d.slice(0, 7); m.dispatchEvent(new Event('change', {bubbles:true})); } } await u.press('Add expense');
  await u.nap(40); const e = (SSApp.state().exp || []).find(e => e.date === x.d && e.cat === x.cat && Math.abs(e.amt - x.amt) < .005); if (!e){ for (const w of [/^Add it anyway/, /^Yes/, /^Save anyway/, /^Add anyway/]) if (await u.press(w, null, true)) break; }
  if (!(SSApp.state().exp || []).some(e => e.date === x.d && e.cat === x.cat && Math.abs(e.amt - x.amt) < .005)) throw new Error('not saved: ' + u.toast() + ' ' + u.text().slice(0, 300)); await u.send(); return true; }, {d, cat, amt:r2(amt), note}); if (ok) L.exp.push({d, cat, amt:r2(amt)}); };

async function newOrder(d, rnd, n){ const p = await dev(n), who = CUST[Math.floor(rnd() * CUST.length)], [t, pr] = BOOKS[Math.floor(rnd() * BOOKS.length)], paid = rnd() < .5;
  const id = await tryIt('customer order', d, p, async (u, x) => { await SSApp.sync.pull(); await u.go('#/neworder'); const had = new Set((SSApp.state().people.customers[SSApp.state().site] || []).flatMap(c => (c.orders || []).map(o => o.id)));
    u.fill('Their name', x.who); u.fill('Phone or email', x.ph); u.fill('Book 1', x.t); u.fill('Price $', String(x.pr)); u.fill('Needed by', x.by); u.fill('Paying today', x.paid ? 'In full' : 'Nothing yet'); await u.press('Save the order');
    for (const w of [/^Same person/, /^Yes, same/, /^Yes/, /^Save it anyway/, /^Save anyway/, /^It.s another/, /^New order/]) await u.press(w, null, true);
    await u.nap(60); const o = (SSApp.state().people.customers[SSApp.state().site] || []).flatMap(c => c.orders || []).find(o => !had.has(o.id)); await u.send(); if (!o) throw new Error('not saved: ' + u.toast() + ' ' + u.text().slice(0, 500)); return o.id; },
    {who, ph:'715-555-0' + (100 + CUST.indexOf(who)), t, pr, by:add(d, 14), paid});
  if (id) L.orders.push({id, d, who, t, pr, paid, st:'asked'}); }
// Orders move along by themselves: ordered the next day, in about a week later, picked up after that (one in twelve never is).
const MOVE = {asked:{after:1, to:'ordered'}, ordered:{after:7, to:'here'}, here:{after:0, to:'told'}, told:{after:3, to:'done'}};
async function moveOrders(d, n){ const p = await dev(n);
  // what the app says each order is now: two orders of one book by one person can be tapped in the other order, as in a real store
  const is = await p.evaluate(async () => { await SSApp.sync.pull(); return Object.fromEntries((SSApp.state().people.customers[SSApp.state().site] || []).flatMap(c => c.orders || []).map(o => [o.id, o.status])); });
  const ST = {'To order':'asked', Ordered:'ordered', Arrived:'here', 'Customer told':'told', 'Picked up':'done'};
  for (const o of L.orders) if (ST[is[o.id]] && ST[is[o.id]] !== o.st){ o.st = ST[is[o.id]]; o.said = is[o.id]; o.at = d; }
  for (const o of L.orders.filter(o => MOVE[o.st] && add(o.at || o.d, MOVE[o.st].after) <= d && !(o.st === 'told' && L.orders.indexOf(o) % 12 === 5)).slice(0, 6)){ const to = MOVE[o.st].to;
    const ok = await tryIt('order -> ' + to, d, p, async (u, x) => { const A = SSApp, find = () => (A.state().people.customers[A.state().site] || []).flatMap(c => c.orders || []).find(o => o.id === x.id);
      if (!find()) await A.sync.pull(); if (!find()) throw new Error('the order is gone'); await u.go('#/trace'); await u.nap(60);
      const want = {ordered:'I ordered it', here:'It’s here', told:'Tell them it’s in', done:'Picked up'}[x.to], before = find().status;
      for (const b of document.querySelectorAll('main .tracemore')) b.click();
      for (const e of document.querySelectorAll('main details')) e.open = true; await u.nap(20);
      // the card of this very order: the nearest box around the button that names the book, the person and the day they asked
      const asked = 'Asked, ' + A.fmtDate(x.d).replace(/, \d{4}$/, '') + '\n', up = (b, ok) => { let e = b; while (e && e.tagName !== 'MAIN' && !ok(e.innerText)) e = e.parentElement; return e && e.tagName !== 'MAIN' ? e : null; };
      const boxOf = b => up(b, t => t.includes(x.t) && t.includes(x.who) && t.includes(asked)) || up(b, t => t.includes(x.t) && t.includes(x.who)), btns = () => [...document.querySelectorAll('main button')].filter(b => u.vis(b) && b.innerText.trim() === want && boxOf(b));
      const exact = b => !!up(b, t => t.includes(x.t) && t.includes(x.who) && t.includes(asked)), more = () => { for (const b of document.querySelectorAll('main .tracemore')) b.click(); };
      if (!btns().some(exact)){ const q = [...document.querySelectorAll('main input')].find(e => u.vis(e) && /text|search/.test(e.type)); if (q){ q.value = x.who; q.dispatchEvent(new Event('input', {bubbles:true})); q.form && q.form.requestSubmit(); await u.nap(250); more(); } for (const e of document.querySelectorAll('main details')) e.open = true; await u.nap(20); }
      const b = btns().sort((a, b) => exact(b) - exact(a) || boxOf(a).innerText.length - boxOf(b).innerText.length)[0]; if (!b) throw new Error('no "' + want + '" for ' + x.t + ' (' + before + '): ' + u.text().slice(200, 900));
      const card = boxOf(b); b.click(); await u.nap(50);
      if (x.to === 'ordered'){ u.fill('Ordered from', 'Ingram'); u.fill('Order number', 'PO' + x.id.slice(-4)); u.fill('The latest day', x.due); await u.press('Save: it’s ordered'); }
      else if (x.to === 'told') await u.press('I told them', card.isConnected ? card : null, true);
      await u.nap(50); if (find().status === before) throw new Error('still ' + before + ' after  + want + : ' + card.innerText.slice(0, 500));  await u.send(); return find().status; }, {id:o.id, to, who:o.who, t:o.t, d:o.d, due:add(d, 9)});
    if (ok){ o.st = to; o.at = d; o.said = ok; } } }

const LIFE = require('./life.js');
async function oneDay(d){
  const rnd = dice(d), crew = plan(d), m = +d.slice(5, 7) - 1; if (!crew.length){ await LIFE.closedDay(d, ctx); return; }
  const open = crew[0], close = crew[crew.length - 1], t0 = Date.now();
  // opening
  await W.at(d, '08:30'); await LIFE.morning(d, ctx);
  await W.at(d, open.a.replace(':00', ':0' + (1 + Math.floor(rnd() * 5))));
  for (const c of crew.filter(c => c.a === open.a)) if (await clockIn(d, c.n)) L.punches.push({n:c.n, in:W.now(), d});
  await tryIt('opening list', d, await dev(open.n), async u => { await u.go('#/checklists'); await u.press(/^Opening \d/, null, true); for (let i = 0; i < 12; i++){ const b = [...document.querySelectorAll('main input[type=checkbox]')].find(x => u.vis(x) && !x.checked && !x.disabled && !x.dataset.did); if (!b) break; b.dataset.did = 1; b.click(); await u.nap(15); } await u.send(); return true; });
  // the middle of the day
  await W.at(d, '12:30'); const desk = crew.filter(c => c.a <= '12:00').pop() || open, mid = crew.find(c => c.a === '12:00'); if (mid && mid !== open && await clockIn(d, mid.n)) L.punches.push({n:mid.n, in:W.now(), d});
  for (let i = 0, k = rnd() * (m === 11 ? 4 : 1.6); i < k - .5; i++) await newOrder(d, rnd, desk.n);
  await moveOrders(d, desk.n);
  if (rnd() < .6){ const ok = await tryIt('customer wants', d, await dev(desk.n), async (u, t) => { await u.go('#/home'); u.fill('A customer wants', t); await u.press('Save'); await u.nap(50); await u.send(); return true; }, 'Do you get ' + BOOKS[Math.floor(rnd() * 12)][0] + '? For ' + CUST[Math.floor(rnd() * 24)]); if (ok) L.wants++; }
  // shift change
  for (const c of crew.filter(c => c !== open && c !== mid && c.a > '12:00')){ await W.at(d, c.a.replace(':00', ':02')); if (await clockIn(d, c.n)) L.punches.push({n:c.n, in:W.now(), d}); }
  await LIFE.day(d, ctx, rnd, crew);
  for (const c of crew.filter(c => c.b < close.b)){ await W.at(d, c.b.replace(':00', ':0' + Math.floor(rnd() * 9))); const k = L.punches.find(x => x.d === d && x.n === c.n && !x.out); if (await clockOut(d, c.n) && k) k.out = W.now(); }
  // closing: the day's sales, a note, clock out
  await W.at(d, close.b.replace(':00', ':06'));
  const goods = r2(660 * 1.06 * SEASON[m] * DOW[dow(d)] * (BAD ? BAD.factor(d) : 1) * (.8 + rnd() * .4)), refunds = rnd() < (BAD ? .25 : .12) ? r2(8 + rnd() * 30) : 0, tax = r2(goods * .055), gc = L.gifts.filter(g => g.d === d && g.kind === 'sold').reduce((a, g) => a + g.amt, 0), total = r2(goods + tax + refunds + gc), cash = r2(total * (.15 + rnd() * .12));
  const s = {total, cash, card:r2(total - cash), refunds, tax, gcSold:gc, net:goods};
  await tryIt('drawer', d, await dev(close.n), async (u, x) => { await u.go('#/till'); await u.nap(60); await u.press('Start today’s count instead', null, true); await u.nap(60); await u.press('Count it all now (closing)'); await u.nap(60); u.fill('Cash sales for the whole day', String(x.cash)); let c = Math.round((150 + x.cash) * 100) + x.off; const put = (w, v) => { const n = Math.floor(c / v); c -= n * v; u.fill(w, String(n)); };
    for (const [w, v] of [[/\$100 bills/, 10000], [/\$20 bills/, 2000], [/\$10 bills/, 1000], [/\$5 bills/, 500], [/\$1 bills/, 100], [/^Quarters/, 25], [/^Dimes/, 10], [/^Nickels/, 5], [/^Pennies/, 1]]) put(w, v);
    if (Math.abs(x.off) > 500) u.fill(/^Note for/, 'Counted twice, still off'); await u.press('Finish my drawer'); await u.nap(80); for (const w of [/^Finish/, /^Save/, 'Drawer closed and locked']) await u.press(w, null, true); await u.nap(40); await u.send();
    if (u.btn('Finish my drawer')) throw new Error('not finished: ' + [...document.querySelectorAll('main .msg, main .warn')].filter(u.vis).map(e => e.innerText).join(' / ').slice(0, 500)); return true; }, {cash, off:close.n === 'Ben' ? -Math.round(1500 + rnd() * 2600) : rnd() < .08 ? Math.round((rnd() - .6) * 3000) : Math.round((rnd() - .5) * 300)}) && L.drawer.push({d, n:close.n});
  // typed tonight, or kept on paper until somebody gets to it (a power cut, a sick week)
  const typeSales = async (d, s) => { const ok = await tryIt('sales typed', d, await dev(mgrOn(d)), async (u, x) => { await SSApp.sync.pull(); await u.go('#/sales'); u.fill('Day', x.d); await u.nap(30); u.fill('Total', String(x.total)); u.fill('Cash ($)', String(x.cash)); u.fill('Card ($)', String(x.card)); if (x.refunds) u.fill('Refunds', String(x.refunds)); if (x.gcSold) u.fill('Gift cards sold', String(x.gcSold)); u.fill('Sales tax in the total', String(x.tax)); await u.press('Save');
    await u.nap(40); const A = SSApp, got = ((A.state().cashflow[A.state().site] || {}).days || {})[x.d]; if (!got) for (const w of [/^Save anyway/, /^Yes/, /^Save it/, /^It.s right/]) if (await u.press(w, null, true)) break;
    const g2 = ((A.state().cashflow[A.state().site] || {}).days || {})[x.d]; if (!g2) throw new Error('not saved: ' + u.toast() + ' ' + [...document.querySelectorAll('main .msg')].map(e => e.innerText).join(' / ').slice(0, 400)); await u.send(); return true; }, Object.assign({d}, s));
  if (ok) L.days[d] = s; };
  if (BAD && BAD.LATE[d]) (L.paper = L.paper || []).push([d, s]); else await typeSales(d, s);
  for (const x of (L.paper || []).filter(x => BAD && BAD.LATE[x[0]] <= d)){ await typeSales(...x); L.paper = L.paper.filter(y => y !== x); }
  if (rnd() < .5 && await tryIt('note for next shift', d, await dev(close.n), async (u, t) => { await u.go('#/handoff'); u.fill('Not finished yet', t); await u.press('Pass it on'); await u.send(); return true; }, 'Shelve the cart by the window (' + d + ')')) L.notes++;
  const k = L.punches.find(x => x.d === d && x.n === close.n && !x.out); if (await clockOut(d, close.n) && k) k.out = W.now();
  L.speed.push([d, 'whole day', Date.now() - t0]);
}
const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'});
const ctx = {BAD, fmt, W, L, B, CREW, CUST, BOOKS, add, dow, r2, pad, on, plan, dev, own, mgrOn, tryIt, expense, clockIn, clockOut, UTIL, SEASON, M, member};
const snap = async name => { fs.copyFileSync(LF, LF.replace('.json', '-' + name.slice(2) + '.json')); for (const k of [...W.devs.keys()]) await W.drop(k); await B.pool.end(); const { Client } = require(process.env.PG_MODULE); const c = new Client({host:'127.0.0.1', port:+process.env.STUBE_PORT, user:'postgres', database:'template1'}); await c.connect();
  for (let i = 0; i < 10; i++) try { await c.query('drop database if exists ' + name); await c.query('create database ' + name + ' template postgres'); break; } catch (e) { if (i === 9) console.log('snapshot ' + name + ': ' + e.message); await new Promise(r => setTimeout(r, 300)); } await c.end(); };
(async () => {
  for (let d = FROM; d <= TO; d = add(d, 1)){
    const t = Date.now(); if (dow(d) === 1) for (const {page} of W.devs.values()) await page.reload().then(() => page.waitForFunction(() => window.SSApp && SSApp.myRole && !document.getElementById('app').hidden, null, {timeout:20000})).catch(e => W.errs.push({day:d, err:'reload ' + e.message})); // Monday: everyone opens the app anew
    await oneDay(d); fs.writeFileSync(LF, JSON.stringify(L));
    if (d.slice(8) === '01' || d === TO || process.env.YEAR_TALK) console.log(d, ((Date.now() - t) / 1000).toFixed(1) + 's', 'misses', Object.entries(L.miss).map(([k, v]) => k + ' ' + v.n).join(', ') || 'none', 'page errors', W.errs.length);
  }
  fs.writeFileSync(path.join(OUT, 'errs-' + FROM + '.json'), JSON.stringify(W.errs, null, 1));
  await snap('y_' + TO.replace(/-/g, '')); await (W.devs.size ? W.quit() : 0); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
