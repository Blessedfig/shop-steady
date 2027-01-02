// Seeds a playtest database. 'empty' = nothing (a brand-new owner). 'lived' = a store that has been running a while:
// set up, stock, expenses, a team linked to the test logins (Kayla = staff@, Max = mgr@), a schedule and past punches.
// Wave 11 (roadmap step 0): last year and this year of sales, bills, stock bought and pay that agree (books-seed.js),
// 'lived:cafe', 'lived:cleaning', 'lived:games' = the same lived store as another kind (kinds-seed.js).
// the state (WI) and its tax rate, and the owner named as the persona (OWNER_NAME, from run.sh), not one made-up name for all.
//   PGDATABASE=pt_teen OWNER_NAME=Dana node tests/playtest/seed.js lived
const { chromium } = require('playwright');
const path = require('path');
const B = require('../data-safety/bridge.js');
const M = require('./books-seed.js');
const ROOT = path.resolve(__dirname, '../..');
const [kind, biz = 'bookstore'] = (process.argv[2] || 'lived').split(':'), KS = require('./kinds-seed.js'), K = KS[biz] || null, OWNER = process.env.OWNER_NAME || 'Store Owner';
(async () => {
  if (kind === 'empty') { await B.pool.end(); return console.log('empty store'); }
  const br = await chromium.launch(); const ctx = await B.newDevice(br, ROOT); const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await B.signIn(p, 'owner@test.local');
  const now = new Date(), money = M.make(now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0'));
  if (K) KS.dress(biz, money);
  const said = await p.evaluate(async ([WEEK, OWNER, M, biz, K]) => {
    const A = SSApp, S = A.state(), D = A.D, site = S.site, today = A.isoDay(new Date());
    const seed = JSON.parse(JSON.stringify(D.SEED));
    // Wave 10 (zv335): the demo's monthly bills carry note "Sample". Left in, the app's sample clean-up (shell.js
    // scrubSamples) took 34 of 61 seeded expenses out at the first sign-in, which the change log rightly showed as
    // "a lot was taken out of Expenses" at seed time. Give them a plain note instead.
    const strip = o => JSON.parse(JSON.stringify(o).replace(/ ?\(sample\)/gi, '').replace(/"(note|by|who|from)":"Sample"/g, '"$1":"Monthly bill"'));
    // the main store's bills come from books-seed.js, so they agree with its sales; the second location keeps the demo's
    S.inv = strip(seed.inv); if (K) S.inv.main = K.inv; S.exp = strip(seed.exp).filter(e => e.site !== 'main').concat(M.exp).map((e, i) => Object.assign({id:'e-seed-' + i}, e));
    S.setup[site] = Object.assign(S.setup[site] || {}, {name:K ? K.name : 'Pine Street Books', type:biz, quick:{step:4, done:true}});
    const team = [{id:'p-own', n:OWNER, tier:'owner'}, {id:'p-max', n:'Max', tier:'manager'}, {id:'p-sam', n:'Sam', tier:'staff'}, {id:'p-kay', n:'Kayla', tier:'staff'}];
    const loc = t => new Date(t).toISOString();
    S.shifts = {v:1, team:{[site]:team}, sched:{[site]:M.sched},
      // Dec 27 (a09): Sam forgot to clock out yesterday (one open clock-in), so bots can find and fix a missed clock-out
      punches:{[site]:M.punches.filter(x => !(x.pid === 'p-sam' && x.in.slice(0, 10) === A.addDays(today, -1))).map(x => Object.assign({}, x, {in:loc(x.in), out:loc(x.out)}))
        .concat([{id:'pu-open-sam', pid:'p-sam', who:'Sam', in:loc(A.addDays(today, -1) + 'T12:02:00'), out:null, brk:0, via:'tablet'}])},
      checks:{}, lists:{}, published:{},
      // The owner filled in Opening alone, as the app now asks every owner to (round 5 follow-up). Never the code itself.
      openNote:{[site]:{key:'Lockbox by the back door; the owner texts you the lockbox code the night before your first opening.',
        panel:'Inside the back door, left wall. You have 30 seconds: the screen counts down and the red light blinks (no need to hear it).',
        code:'The owner gives it to you in person before your first opening. Never write it in the app.',
        text:OWNER + ' (owner) 715-555-0100, or Max (manager) 715-555-0101. Text is fine.',
        solo:'Can\'t get in, or the alarm goes off: text the owner and Max, wait outside, and call the alarm company number on the panel sticker.'}}};
    S.pay = {people:{'p-max':{rate:17, email:'mgr@test.local'}, 'p-sam':{rate:12.5, email:''}, 'p-kay':{rate:11, email:'staff@test.local'}}};
    // 'week' (Dec 10): Kayla has just been started on Run the store in a week by the owner.
    if (WEEK) S.ramp = {[site]:[{id:'pl-week', who:'Kayla', tier:'staff', track:'week', start:today, mode:'new', done:{}, made:new Date().toISOString(), wk:{lim:{calls:2, drawer:5}}}]};
    if (A.setStoreTax) A.setStoreTax(5.5, site);
    S.cashflow = S.cashflow || {}; S.cashflow[site] = Object.assign(S.cashflow[site] || {}, {days:M.days});
    A.save();
    const out = [];
    if (A.facts) for (const [k, v] of [['business.state', 'WI'], ['business.year_started', 2017]])
      try { await A.facts.set(k, v); } catch (e) { out.push('fact ' + k + ' not saved: ' + e.message); }
    return out;
  }, [kind === 'week', OWNER, money, biz, K && {name:K.name, inv:K.inv}]);
  said.forEach(x => console.log(x));
  await p.waitForTimeout(4000);
  await p.evaluate(() => SSApp.sync && SSApp.sync.push && SSApp.sync.push()).catch(() => {});
  await p.waitForTimeout(2500);
  const keys = (await B.q('select key from app_docs order by key')).rows.map(r => r.key);
  console.log('seeded lived store; shared keys:', keys.join(', '));
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
