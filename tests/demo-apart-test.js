// Run: node tests/demo-apart-test.js
// The demo (app/?demo) is kept apart from a real store on the same device (app/stores.js).
//   A. signed in, then the demo: sample data only, nothing real shown or changed, nothing sent, and leaving it is back in the store
//   B. "Start over with sample data" in the demo leaves the real store's records alone, here and on the server
//   C. the demo first, then a sign-in: nothing made up reaches the store
//   D. what an older version's demo left under the real store's names goes at the sign-in, all of it
//   E. the same for a store opened with a code; F. the app never opens as the demo because one file didn't load
const {open, ok, end} = require('./helpers-signedin.js');
const A20 = 'a'.repeat(20), mk = {code:'maple-42', url:`https://${A20}.supabase.co`, key:'sb_publishable_maplemaple'};
const docs = () => ({
  people:{version:3, data:{v:1, customers:{main:[{id:'c1', n:'REAL-CUST', phone:'555-0100', orders:[]}], annex:[]}}},
  exp:{version:2, data:[{id:'e1', site:'main', date:'2026-12-01', cat:'Rent or mortgage', amt:41, note:'REAL-BILL'}]},
  setup:{version:2, data:{main:{name:'Real Store', quick:{done:true}, type:'retail'}}},
  inv:{version:1, data:{main:[{id:'i1', name:'REAL-ITEM', sku:'R1', qty:3}]}}});
const MADE = /Sample|\(sample\)|Faire \(net 60/;
(async () => {
  const db = {roles:{'olive@t.local':'owner'}, docs:docs()}, x = await open(db, {files:{'/app/stores/maple-42.json':JSON.stringify(mk)}}), {p} = x;
  const demo = async (hash = '#/home') => { await p.goto(x.APP + '?demo' + hash); for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.SSApp && SSApp.demo && SSApp.allLoaded() && document.querySelector('main .view')))); i++) await p.waitForTimeout(100); await p.waitForTimeout(500); };
  const server = () => JSON.stringify(Object.fromEntries(Object.entries(db.docs).map(([k, d]) => [k, d.data])));
  const real = async () => { const d = await x.device(); return JSON.stringify(Object.entries(d).filter(([k]) => !/demo:/.test(k)).sort()); };

  // A
  await x.start('olive@t.local'); await x.wait('saved');
  await x.blank(); // nothing of the app is running: what is on the device now is what must still be there after the demo
  const before = await real(), was = server(); let asks = 0; p.on('request', r => { if (/supabase\.co/.test(r.url())) asks++; });
  db.saves = []; db.calls = [];
  await demo('#/people');
  ok(await p.evaluate(() => SSApp.demo && !SSApp.sb) && /Demo with sample data/.test(await p.innerText('header.top')), 'A. a signed-in device opens ?demo as the demo');
  ok(!/REAL-/.test(await p.evaluate(() => JSON.stringify(SSApp.state()) + document.body.innerText)), 'A. nothing of the real store shows in it');
  ok(await p.evaluate(() => !Object.keys(localStorage).some(k => /auth-token|shop-steady-who/.test(k)) && Object.keys(localStorage).includes('shop-steady-v1')), 'A. it cannot see the sign-in, and its own names read as usual');
  await p.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = Object.assign({}, S.setup[S.site], {name:'Renamed in the demo'}); S.exp = []; sessionStorage.setItem('ss-probe', '1'); SSApp.save(); });
  await p.waitForTimeout(1800);
  // B
  await demo('#/setup'); await p.getByRole('button', {name:'Start over with sample data'}).click(); await p.waitForTimeout(1800);
  await x.blank();
  ok(await real() === before, 'A, B. the real store\'s copy, its sign-in and its offline database are exactly as before');
  ok(!asks && !db.saves.length && server() === was, 'A, B. the demo never talked to the server');
  await demo(); await p.evaluate(() => document.getElementById('signOut').click()); await p.waitForURL(u => !/demo/.test(String(u))); // "Leave demo"
  ok(await x.wait('in') && !/demo/.test(p.url()), 'A. Leave demo opens the real store, still signed in');
  await x.wait('saved'); await p.waitForTimeout(1800);
  ok(await p.evaluate(() => { const S = SSApp.state(); return S.people.customers.main[0].n === 'REAL-CUST' && S.exp.length === 1 && S.setup.main.name === 'Real Store'; }) && /REAL-CUST/.test(server()) && /REAL-BILL/.test(server()) && /Real Store/.test(server()), 'B. its records are all there, here and on the server');

  // C
  const fresh = async () => { await x.blank(); await p.evaluate(async () => { localStorage.clear(); sessionStorage.clear(); for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); }); db.docs = {setup:docs().setup}; db.saves = []; };
  await fresh(); await p.goto(x.APP); await x.wait('gate'); await p.click('#demoBtn');
  await p.waitForURL(/\?demo/); for (const v of ['money', 'team', 'payroll', 'people', 'books', 'cashflow']){ await demo('#/' + v); }
  ok(await p.evaluate(() => SSApp.demo && JSON.stringify(SSApp.state()).length > 5000), 'C. Try the demo on the sign-in page opens it, with data in it');
  await x.start('olive@t.local'); await x.wait('saved'); await p.waitForTimeout(1500);
  ok(!MADE.test(server()) && !(db.docs.exp && db.docs.exp.data.length) && !/"rate":\s*[1-9]/.test(server()), 'C. after a sign-in nothing made up is in the shared copy');
  ok(await p.evaluate(() => !(SSApp.state().exp || []).length), 'C. or on the screen');

  // D: the same records, saved where the older version kept them
  await fresh(); await demo('#/money'); await demo('#/team');
  await p.evaluate(() => { const L = STUBE.raw; Object.keys(localStorage).forEach(k => L.setItem(k, localStorage.getItem(k))); L.setItem('shop-steady-facts', '{"facts":{"business.county":"MADE-UP"}}'); });
  ok(/"exp":\[\{/.test(await p.evaluate(() => STUBE.raw.getItem('shop-steady-v1'))), 'D. (an older demo\'s copy is on the device)');
  await x.start('olive@t.local'); await x.wait('saved'); await p.waitForTimeout(1500);
  ok(!MADE.test(server()) && !(db.docs.exp && db.docs.exp.data.length) && !/MADE-UP/.test(await real()), 'D. none of it reaches the store, and it is off the device');

  // the older version's "Start over" was tapped on a signed-in device, and the app opens again after the update
  await fresh(); db.docs = docs(); await demo(); const seed = await p.evaluate(() => JSON.stringify(SSApp.fresh())); await x.start('olive@t.local'); await x.wait('saved');
  await x.blank(); await p.evaluate(s => localStorage.setItem('shop-steady-v1', s), seed); await p.goto(x.APP); await x.wait('in'); await x.wait('saved'); await p.waitForTimeout(1800);
  ok(/REAL-CUST/.test(server()) && /REAL-BILL/.test(server()) && /REAL-ITEM/.test(server()) && !MADE.test(server()) && await p.evaluate(() => /REAL-CUST/.test(JSON.stringify(SSApp.state()))), 'D. a real copy the older demo wrote over is loaded again, never sent as removals');

  // the same, when the first open after the update doesn't get as far as clearing it
  for (const how of ['signed out by then', 'closed halfway', 'offline with a sign-in to renew']){
    await fresh(); db.docs = docs(); await x.start('olive@t.local'); await x.wait('saved');
    await x.blank(); await p.evaluate(s => localStorage.setItem('shop-steady-v1', s), seed);
    if (how === 'signed out by then'){ await p.evaluate(k => localStorage.removeItem(k), x.key()); await p.goto(x.APP); await x.wait('gate'); await p.waitForTimeout(1500);
      ok(!/seed|Sample|sample/.test(await p.evaluate(() => localStorage.getItem('shop-steady-parked') || '')), 'D. ' + how + ': nothing made up is kept aside as someone\'s work'); }
    if (how === 'closed halfway'){ await p.route('**/app/sync.js', r => r.abort()); await p.goto(x.APP); await p.waitForTimeout(1500); await p.unroute('**/app/sync.js'); }
    if (how === 'offline with a sign-in to renew'){ db.mode = 'net'; await x.setLogin('olive@t.local', -50); await p.goto(x.APP); await p.waitForTimeout(2500); db.mode = 'ok'; }
    await x.start('olive@t.local'); await x.wait('saved'); await p.waitForTimeout(1800);
    ok(/REAL-CUST/.test(server()) && /REAL-BILL/.test(server()) && /REAL-ITEM/.test(server()) && !MADE.test(server()) && await p.evaluate(() => /REAL-CUST/.test(JSON.stringify(SSApp.state())) && !localStorage.getItem('ss-demo-left')), 'D. ' + how + ': the store\'s records are all still there after');
  }
  // (both ways round: the plain page opened first after the update, or the demo)
  for (const first of ['plain', 'demo']) {
  // typed into the older demo by someone who never signed in: it moves to the demo's own names, and never into the store
  await fresh(); await demo(); await p.evaluate(() => { SSApp.state().exp.push({id:'t1', site:'main', date:'2026-12-02', cat:'Supplies', amt:9, note:'TYPED-IN-DEMO'}); SSApp.save(true);
    const L = STUBE.raw; L.setItem('shop-steady-v1', localStorage.getItem('shop-steady-v1')); localStorage.clear(); L.setItem('shop-steady-jot-link', 'MY-LINK'); L.setItem('ss-needowner-draft:x', 'MY-DRAFT'); });
  if (first === 'plain') { await p.goto(x.APP); await x.wait('gate'); } await demo(); ok(/TYPED-IN-DEMO/.test(await p.evaluate(() => JSON.stringify(SSApp.state()))), 'D. what was typed in the older demo is still in the demo, ' + first + ' page first');
  await x.start('olive@t.local'); await x.wait('saved'); await p.waitForTimeout(1500); ok(!/TYPED-IN-DEMO/.test(server()) && !/TYPED-IN-DEMO/.test(await real()), 'D. and never in the store');
  ok(await p.evaluate(() => STUBE.raw.getItem('shop-steady-jot-link') === 'MY-LINK' && STUBE.raw.getItem('ss-needowner-draft:x') === 'MY-DRAFT'), 'D. their Quick notes link and note to the owner stay, ' + first + ' page first'); }

  // a device someone uses with work not sent yet is never taken for that
  await fresh(); await x.start('olive@t.local'); await x.wait('saved'); db.mode = 'net';
  await p.evaluate(() => { SSApp.state().exp.push({id:'e9', site:'main', date:'2026-12-02', cat:'Supplies', amt:9, note:'NOT-SENT-YET'}, {id:'e10', site:'main', date:'2026-12-02', cat:'Supplies', amt:9, note:'(sample) label'}); SSApp.save(true); });
  await p.reload(); await x.wait('in'); db.mode = 'ok'; await p.evaluate(() => SSApp.sync.push()); await p.waitForTimeout(1500);
  ok(/NOT-SENT-YET/.test(server()), 'D. work not sent yet on a device in use still goes out');

  // E
  await fresh(); await p.evaluate(m => localStorage.setItem('stube-store', JSON.stringify(m)), mk); await x.setLogin('olive@t.local', 3600, 'store:maple-42:', A20);
  db.docs = docs(); await p.goto(x.APP); await x.wait('in'); await x.wait('saved'); await x.blank(); const b2 = await real();
  await demo('#/setup'); ok(!/REAL-/.test(await p.evaluate(() => JSON.stringify(SSApp.state()))), 'E. a store opened with a code: its records don\'t show in the demo');
  await p.getByRole('button', {name:'Start over with sample data'}).click(); await p.waitForTimeout(500); await x.blank();
  ok(await real() === b2, 'E. and are untouched');
  await p.goto(x.APP); ok(await x.wait('in') && await p.evaluate(() => STUBE.code === 'maple-42'), 'E. after the demo that store opens again');

  // F
  await x.ctx.route(/vendor\/supabase/, r => r.abort());
  await p.goto(x.APP); for (let i = 0; i < 60 && !(await p.isVisible('#gateMsg').catch(() => false)); i++) await p.waitForTimeout(100);
  ok(/didn't finish loading/.test(await p.innerText('#gate')) && !(await p.isVisible('#pwForm')) && await p.evaluate(() => !SSApp.demo && document.getElementById('app').hidden), 'F. with the sign-in file missing the app says so and never opens as the demo');
  const e = x.errs.filter(m => m); ok(!e.length, 'no page errors' + (e.length ? ': ' + e.join(' | ') : ''));
  await x.b.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
