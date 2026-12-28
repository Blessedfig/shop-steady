// Front desk on the store tablet / own phone vs the owner on the computer, both working at once.
// Staff copies are masked (no costs, no other people's finished hours): their saves must not erase those.
const { chromium } = require('playwright');
const B = require('./bridge.js');
const ROOT = process.env.ROOT || require('path').resolve(__dirname, '../..');
const res = []; const ok = m => { res.push('PASS ' + m); console.log('PASS ' + m); }, bad = m => { res.push('FAIL ' + m); console.log('FAIL ' + m); };
const server = async k => ((await B.q('select data from app_docs where key=$1', [k])).rows[0] || {}).data;
(async () => {
  const br = await chromium.launch();
  const dev = async (email, vp) => { const ctx = await B.newDevice(br, ROOT, vp ? {viewport:vp, hasTouch:true, isMobile:true} : {}); const p = await ctx.newPage(); p.on('dialog', d => d.accept());
    p.on('pageerror', e => console.log('PAGEERR', email, e.message)); await B.signIn(p, email); return {ctx, p}; };
  const O = await dev('owner@test.local');
  // owner sets up the team (Sam linked to staff@test.local), an item with a cost, and Max's finished punches
  await O.p.evaluate(() => { const S = SSApp.state();
    S.shifts = {v:1, team:{main:[{id:'p-sam', n:'Sam', tier:'staff'}, {id:'p-max', n:'Max', tier:'manager'}]}, sched:{main:[]}, punches:{main:[
      {id:'pu-max1', pid:'p-max', who:'Max', in:'2026-12-07T15:00:00.000Z', out:'2026-12-07T23:00:00.000Z', brk:0, via:'phone'}]}, checks:{}, lists:{}, published:{}};
    S.pay = {people:{'p-sam':{rate:15, email:'staff@test.local'}, 'p-max':{rate:20, email:'mgr@test.local'}}};
    S.inv = {main:[{isbn:'9781111111111', t:'Test Book', a:'X', cat:'Fiction', cond:'new', have:4, min:2, sold30:3, cost:9.5, price:18, vendor:'PRH', lead:4, src:'stock'}]};
    SSApp.save(); });
  await O.p.waitForTimeout(3000);
  const s0 = await server('shifts'); if (!s0) { bad('owner setup did not save'); }
  const Sm = await dev('staff@test.local', {width:390, height:844});
  const myPay = await Sm.p.evaluate(() => SSApp.myPay);
  console.log('staff myPay', JSON.stringify(myPay), 'role', await Sm.p.evaluate(() => SSApp.myRole));
  const staffInv = await Sm.p.evaluate(() => JSON.stringify(SSApp.state().inv));
  if (/9\.5/.test(staffInv)) bad('staff device holds item costs'); else ok('staff device has no item costs (masked)');
  const staffSh = await Sm.p.evaluate(() => JSON.stringify(SSApp.state().shifts));
  if (/pu-max1/.test(staffSh)) bad('staff device holds Max\'s finished hours'); else ok('staff device has no one else\'s finished hours (masked)');

  // staff clocks in with one tap on their own phone (Today card)
  await Sm.p.evaluate(() => { location.hash = '#/home'; }); await Sm.p.waitForTimeout(800);
  const btn = await Sm.p.$('main button:has-text("Clock in")');
  if (!btn) bad('no Clock in button on the staff phone'); else { await btn.evaluate(b => b.click()); await Sm.p.waitForTimeout(300); }
  // meanwhile the owner fixes Max's punch on the computer
  await O.p.evaluate(() => { const pu = SSApp.state().shifts.punches.main.find(x => x.id === 'pu-max1'); pu.note = 'owner fixed'; SSApp.save(); });
  // staff changes a stock count (e.g. after a sale is miscounted)
  await Sm.p.evaluate(() => { const it = SSApp.state().inv.main[0]; it.have = 3; SSApp.save(); });
  await Sm.p.waitForTimeout(3500); await O.p.waitForTimeout(500);
  await O.p.evaluate(() => SSApp.sync.pull().then(() => SSApp.sync.push())); await Sm.p.evaluate(() => SSApp.sync.pull().then(() => SSApp.sync.push())); await Sm.p.waitForTimeout(2500);
  const sh = await server('shifts'), punches = (sh.punches || {}).main || [];
  const max = punches.find(x => x.id === 'pu-max1'), sam = punches.find(x => x.pid === 'p-sam' && !x.out);
  if (max && max.out && max.note === 'owner fixed') ok('Max\'s finished punch kept, with the owner\'s fix'); else bad('Max\'s punch damaged: ' + JSON.stringify(max));
  if (sam) ok('Sam\'s clock-in from the phone reached the database'); else bad('Sam\'s clock-in not on the server: ' + JSON.stringify(punches));
  const inv = (await server('inv')).main[0];
  if (inv.cost === 9.5 && inv.have === 3) ok('staff count change kept, item cost kept'); else bad('inventory after staff save: ' + JSON.stringify(inv));
  // owner's screen shows Sam on the clock
  await O.p.evaluate(() => SSApp.sync.pull()); const onClock = await O.p.evaluate(() => (SSApp.state().shifts.punches.main || []).some(x => x.pid === 'p-sam' && !x.out));
  if (onClock) ok('owner\'s computer shows Sam clocked in'); else bad('owner\'s computer does not show Sam clocked in');
  // staff clocks out while offline, then reconnects
  B.state.offline = true; const ob = await Sm.p.$('main button:has-text("Clock out")'); if (ob){ await ob.evaluate(b => b.click()); await Sm.p.waitForTimeout(1500); }
  B.state.offline = false; await Sm.p.evaluate(() => window.dispatchEvent(new Event('online'))); await Sm.p.waitForTimeout(4000);
  const sam2 = (((await server('shifts')).punches || {}).main || []).find(x => x.pid === 'p-sam');
  if (sam2 && sam2.out) ok('clock-out made offline reached the database once back online'); else bad('offline clock-out not on server: ' + JSON.stringify(sam2) + (ob ? '' : ' (no Clock out button)'));
  // staff adds a customer-wants note + a check-in, owner sees them
  console.log('\n' + res.filter(x => x.startsWith('FAIL')).length + ' failed of ' + res.length);
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
