// Owner money explainers (app/lib/ripple-owner.js): checks the health coverage, premium vs deductible,
// health insurance write-off and hire-to-grow math against hand-worked examples. Run: node tests/owner-money-test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const win = {}; const ctx = vm.createContext({window: win, document: {}, console});
for (const f of ['app/lib/ripple.js', 'app/lib/ripple-owner.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, {filename: f});
const R = win.Ripple, O = R.owner, K = R.KINDS;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ': got ' + a + ', expected ' + b + ' ± ' + tol);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const S = Object.assign({}, R.DEFAULTS, {cardFee: 2.7}); // 12% federal, 4.4% Wisconsin (the bracket that goes with it), SE on, QBI on

t('poverty line 2026', () => { assert.strictEqual(O.fpl(1), 15960); assert.strictEqual(O.fpl(3), 27320); });
t('help share 2027 bands', () => {
  near(O.share(120), 0.0215, 1e-9); near(O.share(175), (4.30 + (6.78 - 4.30) * 0.5) / 100, 1e-9);
  near(O.share(350), 0.1022, 1e-9); assert.strictEqual(O.share(401), null);
});
t('cliff: help stops above 400%', () => {
  const line = O.fpl(3) * 4; // $109,280 for 3 people
  assert.ok(O.helpYear(3, line - 100, 2000) > 10000);
  assert.strictEqual(O.helpYear(3, line + 100, 2000), 0);
});
t('BadgerCare: adults at 100%, kids to 306%', () => {
  const ppl = [{adult: true, age: 35}, {adult: false}];
  const low = O.household(ppl, O.fpl(2) * 0.9, 700); assert.ok(low.list.every(x => x.bc)); assert.strictEqual(low.pay, 0);
  const mid = O.household(ppl, O.fpl(2) * 2.5, 700); assert.ok(!mid.list[0].bc && mid.list[1].bc && mid.list[1].kidPrem);
  const hi = O.household(ppl, O.fpl(2) * 3.5, 700); assert.ok(!hi.list[1].bc);
});
t('cover: married vs not both computed', () => {
  const v = {you: 76000, retire: 0, adults: 2, partner: 30000, kids: 1, kidsP: 0, age: 32, silver: 700};
  const r = K.cover.calc(v, S); assert.ok(r.single && r.single.length === 2);
  assert.ok(r.mPay >= 0 && r.sPay >= 0);
  // married at ~$100k for 3 people is under the cliff, so gets help
  assert.ok(!r.married.cliff && r.married.help > 0);
});
t('sehi: saves income tax only, never SE tax', () => {
  const v = {prem: 8000, profit: 60000, retire: 0, emp: 0, biz: 1500, n: 1, other: 0, bench: 0};
  const r = K.sehi.calc(v, S), tr = R.taxRate(S);
  near(r.ded, 8000, 0.01); near(r.real, 8000 * (0.12 * 0.8 + 0.044), 0.01, 'real saving');
  assert.ok(r.real < r.asBiz); near(r.biz, 1500 * tr.all, 0.01);
  // $6k-$11k deduction at 12% + 4.4% saves roughly $840-$1,540, not the full amount
  const lo = K.sehi.calc(Object.assign({}, v, {prem: 6000}), S).real, hi = K.sehi.calc(Object.assign({}, v, {prem: 11000}), S).real;
  assert.ok(lo > 800 && lo < 900 && hi > 1450 && hi < 1600, lo + ' ' + hi);
});
t('sehi: employer-plan months and the profit cap shrink it', () => {
  const r = K.sehi.calc({prem: 12000, profit: 60000, retire: 0, emp: 6, biz: 0, n: 1, other: 0, bench: 0}, S); near(r.ded, 6000, 0.01);
  const c = K.sehi.calc({prem: 12000, profit: 8000, retire: 0, emp: 0, biz: 0, n: 1, other: 0, bench: 0}, S);
  near(c.ded, 8000 - 8000 * 0.9235 * 0.153 / 2, 0.01); assert.ok(c.capped > 0);
});
t('sehi: lower income brings more Marketplace help', () => {
  const r = K.sehi.calc({prem: 8000, profit: 70000, retire: 0, emp: 0, biz: 0, n: 3, other: 0, bench: 1800}, S);
  assert.ok(r.more > 0 && r.more < r.ded * 0.2, 'more help ' + r.more);
});
t('plan: bills math and best plan', () => {
  const m = {ded: 1000, co: 0.2, oop: 5000};
  assert.strictEqual(O.billCost(m, 500), 500); assert.strictEqual(O.billCost(m, 6000), 2000); assert.strictEqual(O.billCost(m, 100000), 5000);
  const quiet = K.plan.calc({adults: 1, kids: 0, age: 30, silver: 700, help: 0, fplp: 450, bills: 500}, S);
  assert.strictEqual(quiet.best.k, 'bronze');
  const big = K.plan.calc({adults: 1, kids: 0, age: 30, silver: 700, help: 0, fplp: 450, bills: 60000}, S);
  assert.notStrictEqual(big.best.k, 'bronze');
  const csr = K.plan.calc({adults: 1, kids: 0, age: 30, silver: 700, help: 0, fplp: 140, bills: 500}, S);
  assert.ok(/94/.test(csr.plans[1].t));
});
t('hiregrow: true cost, break-even and verdicts', () => {
  const base = {rate: 14, hours: 20, weeks: 50, sales: 4500, ramp: 4, profit: 76000, need: 40000, n: 3, bench: 0};
  const r = K.hiregrow.calc(base, S, {firstHire: true});
  near(r.e.wages, 14000, 0.01); assert.ok(r.cost > 15000 && r.cost < 17000, 'cost ' + r.cost);
  near(r.beSales, r.perMo / 0.42, 0.01); assert.ok(r.pays && r.payback && r.ok);
  const no = K.hiregrow.calc(Object.assign({}, base, {sales: 500}), S, {firstHire: true}); assert.ok(!no.pays);
  const tight = K.hiregrow.calc(Object.assign({}, base, {need: 90000}), S, {firstHire: true}); assert.ok(!tight.ok);
  // a dip saves income + SE tax
  assert.ok(no.tax1 < 0);
});
console.log(n + ' owner money checks passed');
