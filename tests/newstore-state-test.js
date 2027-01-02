// Run: node tests/newstore-state-test.js
// Round 3 (Jan 1 2027, practice stores in Oregon, Texas, Georgia): a store outside Wisconsin reads its own state.
//   1. Oregon has no sales tax: no filing steps, no due day, no rate question.
//   2. Wisconsin's own lines are not shown as another state's; a Wisconsin store still sees every one of them.
//   3. Trip buttons of the first store don't show in a new store.
//   4. Due days come from the store's state (Georgia the 20th); a day the owner typed is never marked "(guess)".
//   5. Dates that land on a weekend or federal holiday move to the next working day.
//   6. What is due today and what is late come first on Today.
//   7. Pay below the state's minimum is named with the state's figure.
//   8. The 2027 mileage rate is 76.5 cents (IRS Notice 2027-02).
const { open } = require('./helpers-signedin.js');
let fails = 0;
const ok = (c, m, got) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m + (c || got === undefined ? '' : ' | got: ' + JSON.stringify(got).slice(0, 400)));
  if (!c) fails++;
};
const ME = 'zed@zed.test', REF = 'z'.repeat(20);
const STORE = { code: 'zed-9', url: `https://${REF}.supabase.co`, key: 'sb_publishable_zedzedzedzed' };

async function store(state, now, more) {
  const facts = {};
  const keep = (k, val) => (facts[k] = { site: 'main', key: k, val, source: 'typed', at: '2026-12-30T12:00:00Z', by: ME });
  keep('business.state', state);
  for (const k in more || {}) keep(k, more[k]);
  const x = await open({ roles: { [ME]: 'owner' }, docs: {}, rpc: {
    facts_read: () => ({ rank: 4, facts: Object.values(facts), spaces: [], routines: [] }),
    fact_set: a => { a.p_val == null ? delete facts[a.p_key] : keep(a.p_key, a.p_val); return true; },
    shopify_status: () => ({ connected: false }) } }, {});
  await x.p.clock.install({ time: new Date(now) });
  await x.blank();
  await x.setLogin(ME, 86400 * 365 * 3, 'store:' + STORE.code + ':', REF);
  await x.p.evaluate(s => localStorage.setItem('stube-store', JSON.stringify(s)), STORE);
  await x.p.goto(x.APP);
  await x.wait('in');
  await x.p.waitForFunction(() => window.SSApp && SSApp.VIEWS.taxlog && SSApp.VIEWS.lesson && SSApp.bizDay && SSApp.taxState().picked && window.SSGuideData && window.SSStaySafe && window.SSStepPics && window.SSSecurityData && SSApp.VIEWS.security && SSApp.VIEWS.papers && SSApp.VIEWS.teamvoice, null, { timeout: 60000 });
  await x.p.waitForTimeout(400);
  x.go = async h => {
    await x.p.evaluate(h => { if (location.hash === h) SSApp.route(); else location.hash = h; }, h);
    await x.p.waitForTimeout(500);
    return x.p.evaluate(() => { document.querySelectorAll('main details').forEach(d => (d.open = true)); return document.querySelector('main').innerText; });
  };
  return x;
}

(async () => {
  // ---------- Oregon ----------
  let x = await store('OR', '2027-01-02T10:00:00');
  let t = await x.go('#/lesson/salestax');
  ok(/Oregon has no sales tax/.test(t), '1 the lesson says Oregon has no sales tax', t.slice(0, 300));
  ok(!/collect sales tax for Oregon|filing frequency|Put every due date/.test(t), '1 no filing steps in the lesson');
  t = await x.go('#/money');
  ok(!/How often does Oregon|We guessed quarterly/.test(t), '1 Money does not ask how often Oregon wants it');
  t = await x.go('#/start');
  ok(/Oregon has no sales tax/.test(t) && !/Sales tax rate, state and local/.test(t), '1 Quick start explains it in place of the rate box', t.slice(0, 900));
  ok((await x.p.evaluate(() => SSApp.noSalesTax())) === true, '1 the app knows it');
  ok(await x.p.evaluate(() => { SSApp.setStoreTax(3); const a = SSApp.noSalesTax(); SSApp.setStoreTax(null); return a === false; }), '1 a rate the owner saved wins');

  const RX = /Wisconsin|\bDWD\b|\bDFI\b|WWBIC|S-211|BadgerCare/;
  for (const r of ['#/lesson/structure', '#/lesson/hiring', '#/lesson/protect', '#/lesson/persguar', '#/guide/permit', '#/safetyplan', '#/security', '#/papers', '#/teamvoice', '#/lesson/help', '#/lesson/rulechange']) {
    t = await x.go(r);
    const hit = t.split('\n').filter(l => RX.test(l));
    ok(t.length > 100 && !hit.length, '2 nothing of Wisconsin\'s on ' + r, hit);
  }
  ok(/Oregon/.test(await x.go('#/guide/permit')), '2 the permit guide names Oregon');

  t = await x.go('#/taxlog');
  ok(!/Post office · 2 mi|Office supply store/.test(t), '3 no trip buttons of another store');
  t = await x.go('#/mileage');
  ok(/76\.5¢/.test(t) && /Notice 2027-02/.test(t), '8 2027 mileage and its source are on the screen');
  // 100 miles in 2027: 100 x $0.765 = $76.50
  ok((await x.p.evaluate(() => SSApp.mileValue([{ date: '2027-03-01', mi: 100 }]))) === 76.5, '8 100 miles are worth $76.50');

  // Jan 15 2028 is a Saturday, Monday Jan 17 is Martin Luther King Jr. Day: Tuesday the 18th
  ok((await x.p.evaluate(() => SSApp.bizDay('2028-01-15'))) === '2028-01-18', '5 Jan 15 2028 moves past MLK Day to Jan 18');
  // Apr 15 2028 is a Saturday; Sunday Apr 16 is Emancipation Day, kept on Monday the 17th in DC: Tuesday the 18th
  ok((await x.p.evaluate(() => SSApp.bizDay('2028-04-15'))) === '2028-04-18', '5 federal: Apr 15 2028 moves past Emancipation Day to Apr 18');
  ok((await x.p.evaluate(() => SSApp.bizDay('2028-04-15', true))) === '2028-04-17', '5 a state return does not wait for a DC holiday');

  ok((await x.p.evaluate(() => SSApp.stateMinWage().r)) === 15.55, '7 Oregon is $15.55');
  ok(/bureau of labor|labor/i.test(await x.p.evaluate(() => SSApp.laborOffice().name)), '7 and its labor office is named');
  // the same device, the store's state changed to Wisconsin: every word comes back
  const back = await x.p.evaluate(async () => { await SSApp.facts.set('business.state', 'WI', { site: SSApp.state().site }); await new Promise(r => setTimeout(r, 300)); SSApp.stateLayer(); return JSON.stringify([SSBasicsData.lessons.structure, SSGuideData.guides.permit]); });
  ok(/DFI/.test(back) && /Wisconsin/.test(back) && !/ownState/.test(back), '2 Wisconsin\'s lines come back for a Wisconsin store', back.slice(0, 200));
  // and out again, all files in: a list shared by a lesson and the Security screen is put right in both
  const never = await x.p.evaluate(async () => { await SSApp.facts.set('business.state', 'OR', { site: SSApp.state().site }); await new Promise(r => setTimeout(r, 300)); return JSON.stringify(SSSecurityData.never); });
  ok(/\(a crime\)/.test(never) && !/Wisconsin/.test(never), '2 the camera list names no Wisconsin in one pass', never);
  await x.b.close();

  // ---------- Wisconsin: nothing changed ----------
  x = await store('WI', '2027-01-02T10:00:00');
  t = await x.go('#/lesson/salestax');
  ok(/My Tax Account/.test(t) && /last day of the month/i.test(t), '2 the Wisconsin sales tax lesson is as it was');
  ok(/Wisconsin/.test(await x.go('#/guide/permit')), '2 and so is the permit guide');
  await x.b.close();

  // ---------- Georgia: its own day, and a typed day ----------
  x = await store('GA', '2027-02-01T10:00:00', { 'business.year_started': 1999, 'business.store_name': 'Zed Gifts', 'business.city': 'Macon' });
  ok((await x.p.evaluate(() => String(SSApp.salesDueDay()))) === '20', '4 Georgia returns are due the 20th');
  t = await x.go('#/lesson/salestax');
  ok(/the 20th/.test(t) && !/April 30|Apr 30/.test(t), '4 the lesson says the 20th, no other dates');
  await x.p.evaluate(() => { const s = SSApp.state(); s.duties = s.duties || {}; const d = (s.duties[s.site] = s.duties[s.site] || {}); d.a = Object.assign({}, d.a, { salesDay: '20' }); SSApp.setStoreTax(7); SSApp.save(); });
  t = await x.go('#/money');
  ok(!/\(guess\)/.test(t), '4 a day the owner typed is not marked (guess)', t.split('\n').filter(l => /guess/.test(l)));

  // ---------- Feb 1: what is due today and late ----------
  await x.p.evaluate(() => { const s = SSApp.state(); const a = s.duties[s.site].a; Object.assign(a, { sells: 'yes', staff: 'yes', salesTax: 'month', entity: 'sole' }); s.setup = s.setup || {}; s.setup[s.site] = Object.assign({}, s.setup[s.site], { type: 'retail', quick: { done: true } }); SSApp.save(); });
  const needs = await x.p.evaluate(() => SSAreas.needs.map(f => { try { return f() || []; } catch (e) { return []; } }).flat().map(n => n && n.t).filter(Boolean));
  const due = needs.find(n => /^Due today/.test(n)) || '';
  ok(/941/.test(due) && /W-2/.test(due) && /940/.test(due), '6 Form 941, 940 and W-2s are due today', needs.slice(0, 12));
  ok(!needs.some(n => /2028/.test(n)), '6 nothing for January 2028 yet', needs.filter(n => /2028/.test(n)));
  t = await x.go('#/home');
  ok(t.indexOf('Due today') > -1, '6 and Today shows it', t.slice(0, 900));
  await x.b.close();

  // ---------- no state picked is not tested here; Texas teens ----------
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
