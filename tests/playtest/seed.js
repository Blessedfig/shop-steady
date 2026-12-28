// Seeds a playtest database. 'empty' = nothing (a brand-new owner). 'lived' = a store that has been running a while:
// set up, stock, expenses, a team linked to the test logins (Kayla = staff@, Max = mgr@), a schedule and past punches.
//   PGDATABASE=pt_teen node tests/playtest/seed.js lived
const { chromium } = require('playwright');
const path = require('path');
const B = require('../data-safety/bridge.js');
const ROOT = path.resolve(__dirname, '../..');
const kind = process.argv[2] || 'lived';
(async () => {
  if (kind === 'empty') { await B.pool.end(); return console.log('empty store'); }
  const br = await chromium.launch(); const ctx = await B.newDevice(br, ROOT); const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await B.signIn(p, 'owner@test.local');
  await p.evaluate(WEEK => {
    const A = SSApp, S = A.state(), D = A.D, site = S.site, today = A.isoDay(new Date()), day = n => A.addDays(today, n);
    const seed = JSON.parse(JSON.stringify(D.SEED));
    // Wave 10 (zv335): the demo's monthly bills carry note "Sample". Left in, the app's sample clean-up (shell.js
    // scrubSamples) took 34 of 61 seeded expenses out at the first sign-in, which the change log rightly showed as
    // "a lot was taken out of Expenses" at seed time. Give them a plain note instead.
    const strip = o => JSON.parse(JSON.stringify(o).replace(/ ?\(sample\)/gi, '').replace(/"(note|by|who|from)":"Sample"/g, '"$1":"Monthly bill"'));
    S.inv = strip(seed.inv); S.exp = strip(seed.exp).map((e, i) => Object.assign({id:'e-seed-' + i}, e));
    S.setup[site] = Object.assign(S.setup[site] || {}, {name:'Pine Street Books', type:'bookstore', quick:{step:4, done:true}});
    const team = [{id:'p-own', n:'Olive', tier:'owner'}, {id:'p-max', n:'Max', tier:'manager'}, {id:'p-sam', n:'Sam', tier:'staff'}, {id:'p-kay', n:'Kayla', tier:'staff'}];
    const at = (d, hh) => new Date(day(d) + 'T' + String(hh).padStart(2, '0') + ':00:00').toISOString();
    S.shifts = {v:1, team:{[site]:team}, sched:{[site]:[{id:'sc1', pid:'p-max', day:day(1), from:'09:00', to:'17:00'}, {id:'sc2', pid:'p-sam', day:day(2), from:'15:00', to:'20:00'}]},
      punches:{[site]:[{id:'pu1', pid:'p-max', who:'Max', in:at(-2, 9), out:at(-2, 17), brk:30, via:'tablet'}, {id:'pu2', pid:'p-sam', who:'Sam', in:at(-3, 15), out:at(-3, 20), brk:0, via:'phone'}]},
      checks:{}, lists:{}, published:{},
      // The owner filled in Opening alone, as the app now asks every owner to (round 5 follow-up). Never the code itself.
      openNote:{[site]:{key:'Lockbox by the back door; Olive texts you the lockbox code the night before your first opening.',
        panel:'Inside the back door, left wall. You have 30 seconds: the screen counts down and the red light blinks (no need to hear it).',
        code:'Olive gives it to you in person before your first opening. Never write it in the app.',
        text:'Olive (owner) 715-555-0100, or Max (manager) 715-555-0101. Text is fine.',
        solo:'Can\'t get in, or the alarm goes off: text Olive and Max, wait outside, and call the alarm company number on the panel sticker.'}}};
    S.pay = {people:{'p-max':{rate:17, email:'mgr@test.local'}, 'p-sam':{rate:12.5, email:''}, 'p-kay':{rate:11, email:'staff@test.local'}}};
    // 'week' (Dec 10): Kayla has just been started on Run the store in a week by the owner.
    if (WEEK) S.ramp = {[site]:[{id:'pl-week', who:'Kayla', tier:'staff', track:'week', start:today, mode:'new', done:{}, made:new Date().toISOString(), wk:{lim:{calls:2, drawer:5}}}]};
    A.save();
  }, kind === 'week');
  await p.waitForTimeout(4000);
  await p.evaluate(() => SSApp.sync && SSApp.sync.push && SSApp.sync.push()).catch(() => {});
  await p.waitForTimeout(2500);
  const keys = (await B.q('select key from app_docs order by key')).rows.map(r => r.key);
  console.log('seeded lived store; shared keys:', keys.join(', '));
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
