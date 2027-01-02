// New Year's Day 2027 at the practice store: Pine Street Books has all of 2026 in its books (tests/playtest/books-seed.js),
// a team of four, a repeating week, bills on their due dates and a cash drawer. Everything after this happens in the year.
const W = require('./world.js'), M = require('../playtest/books-seed.js'), { B } = W;
const PEOPLE = [['owner@test.local', 'owner', 'Dana Holt'], ['mgr@test.local', 'manager', 'Max Ruiz'], ['staff@test.local', 'staff', 'Kayla Berg'], ['sam@test.local', 'staff', 'Sam Otto']];
const member = (email, role, name) => B.q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [B.session(email).user.id, email])
  .then(() => B.q(`insert into public.desk_members(email, role, name) values ($1, $2, $3) on conflict (email) do update set role = excluded.role, name = excluded.name`, [email, role, name]));
async function seed(){
  await W.at('2027-01-01', '10:00');
  for (const p of PEOPLE) await member(...p);
  const p = await W.device('owner@test.local', 'laptop'), money = M.make('2027-01-01');
  const out = await p.evaluate(async M => {
    const A = SSApp, S = A.state(), D = A.D, site = S.site, seed = JSON.parse(JSON.stringify(D.SEED));
    const strip = o => JSON.parse(JSON.stringify(o).replace(/ ?\(sample\)/gi, '').replace(/"(note|by|who|from)":"Sample"/g, '"$1":"Monthly bill"'));
    S.inv = strip(seed.inv); S.exp = M.exp.map((e, i) => Object.assign({id:'e26-' + i}, e));
    S.setup[site] = Object.assign(S.setup[site] || {}, {name:'Pine Street Books', type:'bookstore', pos:'none', quick:{step:4, done:true}});
    S.shifts = {v:1, team:{[site]:[]}, sched:{[site]:[]}, punches:{[site]:[]}, checks:{}, lists:{}, published:{}};
    const said = [];
    for (const x of [{n:'Dana', tier:'owner', pin:'4827', email:'owner@test.local', rate:0}, {n:'Max', tier:'manager', pin:'3951', email:'mgr@test.local', rate:17}, {n:'Sam', tier:'staff', pin:'7264', email:'sam@test.local', rate:12.5}, {n:'Kayla', tier:'staff', pin:'6183', email:'staff@test.local', rate:11}]) said.push(x.n + ' ' + await A.teamAdd(x));
    // last month's hours, so the first pay period of January has its December days
    const team = S.shifts.team[site], id = n => team.find(t => t.n === n);
    S.shifts.punches[site] = M.punches.map(u => { const t = id(u.who); return Object.assign({}, u, {pid:t.id, in:new Date(u.in).toISOString(), out:new Date(u.out).toISOString()}); });
    const wk = {Max:[[1, '09:00', '17:00'], [2, '09:00', '17:00'], [3, '09:00', '17:00'], [4, '09:00', '17:00']], Sam:[[3, '15:00', '20:00'], [5, '15:00', '20:00'], [6, '15:00', '20:00']], Kayla:[[4, '15:00', '20:00'], [6, '10:00', '16:00']], Dana:[[5, '09:00', '15:00']]};
    for (let i = 0; i < 2; i++) Object.entries(wk).forEach(([n, l]) => l.forEach(([d, a, b]) => { const day = A.addDays('2026-12-27', i * 7 + d); if (day >= '2027-01-01') S.shifts.sched[site].push({id:A.uid(), who:n, date:day, start:a, end:b}); }));
    if (A.setStoreTax) A.setStoreTax(5.5, site);
    S.cashflow = S.cashflow || {}; S.cashflow[site] = Object.assign(S.cashflow[site] || {}, {days:M.days, bank:14250, bankAt:'2027-01-01', bills:[{id:'b-rent', t:'Rent', amt:1800, every:'month', next:'2027-02-01'}, {id:'b-ins', t:'Insurance', amt:96, every:'month', next:'2027-01-20'}, {id:'b-net', t:'Phone and internet', amt:89.99, every:'month', next:'2027-01-15'}]});
    A.save();
    for (const [k, v] of [['business.state', 'WI'], ['business.year_started', 2017]]) try { await A.facts.set(k, v); } catch (e) { said.push(k + ': ' + e.message); }
    for (let i = 0; i < 4 && A.sync.waiting(); i++) await A.sync.push();
    said.push('waiting to send: ' + A.sync.waiting()); return said;
  }, money);
  console.log(out.join(' | '));
  return money;
}
module.exports = {seed, member, PEOPLE};
if (require.main === module) seed().then(async () => { console.log((await B.q('select key, length(data::text) n from app_docs order by 2 desc limit 8')).rows); console.log(W.errs); await W.quit(); }).catch(e => { console.error(e); process.exit(1); });
