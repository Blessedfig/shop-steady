// Run: node tests/staymoney-test.js [screenshot folder]. Rental money (app/staymoney.js):
//   - reading Airbnb's Transaction history and Vrbo's Payment history by column heading (old and new Airbnb headings),
//   - importing the same file twice doubles nothing, and an upcoming payout that later paid out is updated,
//   - profit per unit: tagged costs, shared costs split by nights, a building share moved from the store,
//   - every location side by side, and the demo screens render for the owner and stay closed to staff.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};

// The heading rows are the platforms' own (Airbnb help 418 and county TOT guides; Vrbo help "Export your payment details").
const AIRBNB_NEW = [
  'Date,Arriving by date,Type,Confirmation code,Booking date,Start date,End date,Nights,Guest,Listing,Details,Reference code,Currency,Amount,Paid out,Service fee,Fast pay fee,Cleaning fee,Gross earnings,Occupancy taxes,Earnings year',
  '11/08/2026,11/10/2026,Payout,,,,,,,,Transfer to Account ****1234,,USD,,"575.15",,,,,,',
  '11/08/2026,,Reservation,HMABC12345,10/30/2026,11/07/2026,11/09/2026,2,Pat Guest,Cozy Loft Above the Bookstore,,,USD,242.50,,7.50,,45.00,250.00,13.75,2026',
  '11/08/2026,,Reservation,HMDEF67890,11/01/2026,11/14/2026,11/17/2026,3,Lee Guest,Garden Suite,,,USD,332.65,,10.35,,45.00,343.00,18.87,2026',
  '11/20/2026,,Resolution Adjustment,HMABC12345,,,,,Pat Guest,Cozy Loft Above the Bookstore,Broken lamp,,USD,-20.00,,,,,,,2026'].join('\n');
const AIRBNB_OLD = [ // the older export: Host Fee, no End date
  'Date,Type,Confirmation Code,Start Date,Nights,Guest,Listing,Details,Reference,Currency,Amount,Paid Out,Host Fee,Cleaning Fee,Gross Earnings,Occupancy Taxes',
  '12/02/2026,Reservation,HMOLD00001,12/01/2026,1,Kim Guest,Garden Suite,,,USD,"$1,116.00",,$34.00,$45.00,"$1,150.00",$63.25'].join('\n');
const VRBO = [
  'RefID,Payout ID,Reservation ID,Check In,Check Out,Number of Nights,Source,Payment Date,Disbursement Date,Payment Type,Property ID,Guest Name,Taxable Revenue,Non-Taxable Revenue,Tax,Service Fee,Currency,Commission,VAT on Commission,Paid By Guest,Your Revenue,Payment Processing Fee,Stay Tax We Remit,Stay Tax You Remit,Payable To You,Payout',
  'R1,P1,HA-9XY1,2026-11-21,2026-11-23,2,Vrbo,2026-11-02,2026-11-22,Deposit,4455667,Sam Guest,230.00,0,12.65,21.00,USD,11.50,0,263.65,230.00,6.90,12.65,0,211.60,211.60'].join('\n');

(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:label === 'phone' ? 2 : 1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const setSite = id => p.evaluate(id => { const s = SSApp.state(); s.site = id; SSApp.save(true); }, id);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const clearToasts = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

    if (label === 'phone'){
      const d = await p.evaluate(([AN, AO, V]) => { const M = SSStayMoney, n = M.readFile(AN), o = M.readFile(AO), v = M.readFile(V);
        const list = [], map = {'Cozy Loft Above the Bookstore':'Unit A', 'Garden Suite':'Unit B', '4455667':'Unit C'}; let i = 0; const mk = () => 'x' + (++i);
        const first = M.mergeIn(list, n.recs, map, mk), again = M.mergeIn(list, n.recs, map, mk);
        // the same stay, now paid out for a different amount (an upcoming payout that changed): updated, not doubled
        const changed = M.readFile(AN.replace('332.65,,10.35', '330.65,,12.35')), upd = M.mergeIn(list, changed.recs, map, mk);
        M.mergeIn(list, v.recs, map, mk); M.mergeIn(list, o.recs, map, mk);
        const stay = list.find(r => r.code === 'HMABC12345' && r.kind === 'stay'), adj = list.find(r => r.kind === 'adjust'), vr = list.find(r => r.src === 'vrbo'), old = list.find(r => r.code === 'HMOLD00001');
        const p = M.period('2026-11', '2026-12-06');
        const exp = [{site:'stays', date:'2026-11-10', cat:'Cleaning and janitorial', amt:45, unit:'Unit A'}, {site:'stays', date:'2026-11-12', cat:'Supplies', amt:70},
          {site:'main', date:'2026-11-18', cat:'Utilities', amt:400}, {site:'stays', date:'2026-11-25', cat:'Supplies', amt:30, unit:'Unit A, Unit B'}];
        const s = M.summary({inc:list, exp, site:'stays', units:['Unit A', 'Unit B', 'Unit C'], split:'nights', alloc:[{cat:'Utilities', from:'main', pct:25}], p});
        const even = M.summary({inc:list, exp, site:'stays', units:['Unit A', 'Unit B', 'Unit C'], split:'even', alloc:[], p});
        const L = M.lines({sites:[{id:'main', name:'Store'}, {id:'stays', name:'Rentals', rental:true}], stays:{stays:{inc:list, alloc:[{cat:'Utilities', from:'main', pct:25}]}}, exp, sales:{main:{'2026-11':5000}}, shopify:{}, p});
        const row = u => s.rows.find(r => r.unit === u);
        return {src:[n.src, o.src, v.src], payouts:n.payouts, nRecs:n.recs.length, first, again, upd, count:list.length,
          stay, adj, vr, old, checkStay:M.check(stay), checkBad:M.check(Object.assign({}, stay, {payout:200})),
          A:row('Unit A'), B:row('Unit B'), C:row('Unit C'), tot:s.tot, evenShared:even.rows.map(r => r.shared), L,
          nums:[M.num('$1,116.00'), M.num('(20.00)'), M.num('-7.5'), M.num('')], days:[M.day('12/5/26'), M.day('2026-12-05'), M.day('11/08/2026')],
          bad:M.readFile('Name,Email\nA,b').err }; }, [AIRBNB_NEW, AIRBNB_OLD, VRBO]);
      if (d.src.join() === 'airbnb,airbnb,vrbo') ok('knows an Airbnb file (new and old headings) from a Vrbo file'); else bad('detect ' + d.src);
      if (/Airbnb|Vrbo/.test(d.bad || '')) ok('a file from somewhere else gets a plain message'); else bad('other file ' + d.bad);
      if (d.payouts === 1 && d.nRecs === 3) ok('Airbnb: the bank payout line is counted, not stored; 2 stays + 1 adjustment kept'); else bad('airbnb lines ' + d.payouts + '/' + d.nRecs);
      if (d.stay.gross === 250 && d.stay.fees === 7.5 && d.stay.cleaning === 45 && d.stay.tax === 13.75 && d.stay.payout === 242.5 && d.stay.checkIn === '2026-11-07' && d.stay.checkOut === '2026-11-09' && d.stay.unit === 'Unit A' && d.stay.taxBy === 'platform')
        ok('Airbnb stay: guest paid, fee, cleaning fee, tax (platform sent it), payout, dates and unit'); else bad('airbnb stay ' + JSON.stringify(d.stay));
      if (d.adj.gross === -20 && /Resolution/.test(d.adj.note)) ok('a resolution adjustment comes in as its own line'); else bad('adjust ' + JSON.stringify(d.adj));
      if (d.old.gross === 1150 && d.old.fees === 34 && d.old.payout === 1116 && d.old.checkOut === '2026-12-02') ok('older Airbnb export (Host Fee, $ and commas, no end date) reads the same'); else bad('old ' + JSON.stringify(d.old));
      if (d.vr.gross === 230 && d.vr.fees === 18.4 && d.vr.payout === 211.6 && d.vr.unit === 'Unit C' && d.vr.nights === 2 && d.vr.tax === 12.65) ok('Vrbo: revenue, commission + processing fee, payout, stay tax, unit by property id'); else bad('vrbo ' + JSON.stringify(d.vr));
      if (d.first.added === 3 && d.again.added === 0 && d.again.same === 3) ok('the same file twice adds nothing'); else bad('twice ' + JSON.stringify([d.first, d.again]));
      if (d.upd.updated === 1 && d.upd.added === 0) ok('a stay whose payout changed is updated in place, not doubled'); else bad('update ' + JSON.stringify(d.upd));
      if (!d.checkStay && /Paid out/.test(d.checkBad)) ok('a line that does not add up is flagged'); else bad('check ' + d.checkStay + ' / ' + d.checkBad);
      if (JSON.stringify(d.nums) === '[1116,-20,-7.5,0]' && d.days.join() === '2026-12-05,2026-12-05,2026-11-08') ok('money and dates in every format the files use'); else bad('num/day ' + d.nums + ' ' + d.days);
      // Unit A: 2 nights, Unit B: 3 nights (Garden Suite, Nov 14) , Unit C: 2 nights (Vrbo Nov 21). Shared pool $70 by nights 2/7, 3/7, 2/7.
      // Utilities 25% of $400 = $100, split the same way. Unit A also has $45 cleaning + half of $30.
      const near = (a, b) => Math.abs(a - b) < 0.02;
      if (near(d.A.direct, 60) && near(d.B.direct, 15) && near(d.A.shared, 20) && near(d.B.shared, 30) && near(d.C.shared, 20)) ok('tagged costs stay on their unit; "Unit A, Unit B" is halved; untagged split by nights'); else bad('costs ' + JSON.stringify([d.A, d.B, d.C]));
      if (near(d.A.building + d.B.building + d.C.building, 100) && near(d.B.building, 42.86)) ok('a 25% share of the store\'s utilities lands on the units'); else bad('building ' + [d.A.building, d.B.building, d.C.building]);
      if (near(d.A.net, 250 - 7.5 - 20) && near(d.A.profit, 222.5 - 60 - 20 - 28.57) && d.A.stays === 1 && d.A.nights === 2) ok('Unit A profit: stays less fees and the refund, less its costs'); else bad('A ' + JSON.stringify(d.A));
      if (near(d.A.cleaningIn, 45) && near(d.A.cleaningOut, 45)) ok('cleaning fees guests paid next to what cleaning cost'); else bad('cleaning ' + d.A.cleaningIn + '/' + d.A.cleaningOut);
      if (near(d.tot.nights, 7) && near(d.tot.occ, 7 / 90)) ok('occupancy: 7 of 90 unit-nights in November'); else bad('occ ' + d.tot.nights + ' ' + d.tot.occ);
      if (d.evenShared.every(x => near(x, 70 / 3))) ok('the owner can split shared costs evenly instead'); else bad('even ' + d.evenShared);
      const st = d.L.rows.find(r => r.id === 'main'), rn = d.L.rows.find(r => r.id === 'stays');
      if (near(st.in, 5000) && near(st.moved, -100) && near(st.profit, 4700) && near(rn.moved, 100) && near(rn.profit, rn.in - 145 - 100) && near(d.L.tot.profit, st.profit + rn.profit))
        ok('side by side: the building share moves off the store onto the rentals, and the total is unchanged'); else bad('lines ' + JSON.stringify(d.L));
    }

    // owner, demo: the rentals location
    await setTier('owner'); await setSite('stays'); await p.evaluate(() => { try { sessionStorage.setItem('shop-steady-stays-period', '2026-11'); } catch(e){} });
    await go('#/stays');
    let t = await main();
    for (const w of ['Rental money', 'Each unit', 'Unit A', 'Unit B', 'Bring in what the platforms paid', 'Stay taxes', 'Your rules']) if (!t.includes(w)) bad(label + ' rental money missing "' + w + '"');
    if (/profit, all units/.test(t)) ok(label + ': Rental money shows each unit and the total'); else bad(label + ' no profit tile');
    if (label === 'phone'){ await clearToasts(); await p.screenshot({path:OUT + '/stays-1-units-phone.png'}); }
    if (label === 'desktop'){ await clearToasts(); await p.screenshot({path:OUT + '/stays-2-desktop.png', fullPage:true}); }
    // upload a real-shaped file through the screen
    const f = path.join(require('os').tmpdir(), 'airbnb-test.csv'); fs.writeFileSync(f, AIRBNB_NEW);
    const before = await p.evaluate(() => SSApp.state().stays.stays.inc.length);
    await p.setInputFiles('#stays-import input[type=file]', f); await p.waitForTimeout(500);
    const msg = await p.evaluate(() => document.querySelector('#stays-import').textContent);
    const after = await p.evaluate(() => SSApp.state().stays.stays.inc.length);
    if (after === before + 3 && /3 new/.test(msg)) ok(label + ': uploading the Airbnb file adds its stays'); else bad(label + ' upload ' + before + '->' + after + ' ' + msg.slice(0, 200));
    await p.waitForTimeout(1800);
    await p.setInputFiles('#stays-import input[type=file]', f); await p.waitForTimeout(500);
    if (await p.evaluate(() => SSApp.state().stays.stays.inc.length) === after) ok(label + ': the same file again adds nothing'); else bad(label + ' doubled');
    await p.waitForTimeout(1800);
    t = await main();
    if (/not matched to a unit|Which unit is each listing/.test(t) && /Cozy Loft Above the Bookstore/.test(t)) ok(label + ': new listings ask which unit they are'); else bad(label + ' listing map');
    // expenses: a unit box on the rentals location
    await go('#/expenses');
    const opts = await p.evaluate(() => [...document.querySelectorAll('select[name=unit] option')].map(o => o.textContent));
    if (opts[0] === 'Shared by all units' && opts.includes('Unit C')) ok(label + ': Expenses asks which unit (or shared)'); else bad(label + ' unit box ' + opts);
    // side by side
    await go('#/lines'); t = await main();
    if (/Every business side by side/.test(t) && /Upstairs stays/.test(t) && /The Blessed Fig Tree/.test(t) && /All together/.test(t)) ok(label + ': every location side by side'); else bad(label + ' lines ' + t.slice(0, 200));
    if (label === 'phone'){ await clearToasts(); await p.screenshot({path:OUT + '/stays-3-lines-phone.png'}); }
    // staff never see it
    await setTier('staff'); await go('#/stays'); t = await main();
    if (!/Each unit/.test(t)) ok(label + ': staff can\'t open Rental money'); else bad(label + ' staff see rental money');
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log('\n' + errs.length + ' failed'); process.exit(1); }
  console.log('\nAll rental money checks passed');
})();
