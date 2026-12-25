// Family and owner-perk explainers (app/lib/ripple-family.js) and their lessons (app/basics-family-data.js): checks the
// hire-your-child, home office, family car and discount math against hand-worked examples, and that every lesson is
// complete and links to real lessons and sliders. Run: node tests/family-money-test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
// The figures follow the calendar, so each load runs on a fixed day.
const inYear = y => { class Day extends Date { constructor(...a) { a.length ? super(...a) : super(y + '-06-15T12:00:00'); } }
  const window = {}; return {window, ctx: vm.createContext({window, document: {}, console, Date: Day})}; };
const {window: win, ctx} = inYear(2026);
const load = (f, c) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), typeof c === 'object' ? c : ctx, {filename: f});
['app/lib/ripple.js', 'app/lib/ripple-owner.js', 'app/lib/ripple-family.js', 'app/basics-data.js', 'app/basics-owner-data.js', 'app/basics-family-data.js'].forEach(f => load(f));
const R = win.Ripple, F = R.family, K = R.KINDS, B = win.SSBasicsData;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ': got ' + a + ', expected ' + b + ' ± ' + tol);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const S = Object.assign({}, R.DEFAULTS, {cardFee: 2.7}); // 12% federal, 5.3% Wisconsin, SE on, QBI on
const tr = R.taxRate(S);

t('2026 federal tax for a single filer', () => {
  assert.strictEqual(F.fedTax(0), 0); near(F.fedTax(12400), 1240, 0.01); near(F.fedTax(20000), 1240 + 7600 * 0.12, 0.01);
});
t('child under 18 in a one-owner business: no FICA, no FUTA, no WI UI, no federal tax under $16,100', () => {
  const v = {rate: 12, hours: 8, weeks: 40, age: 15, sole: 1, roth: 50, yrs: 45, ret: 6};
  const r = K.kidpay.calc(v, S);
  near(r.wages, 3840, 0.01); near(r.owner, 3840 * tr.all, 0.01);
  near(r.emp.fica + r.emp.futa + r.emp.ui, 0, 0.001); assert.strictEqual(r.kid.all, 0);
  near(r.net, r.owner - r.emp.wc, 0.01); near(r.roth, 1920, 0.01); assert.ok(!r.kid.mustFile);
});
t('child 18-20: FICA both sides, still no FUTA; 21+: FUTA too', () => {
  const v = {rate: 12, hours: 8, weeks: 40, age: 19, sole: 1, roth: 0, yrs: 10, ret: 6};
  const r = K.kidpay.calc(v, S); near(r.emp.fica, 3840 * 0.0765, 0.01); near(r.kid.fica, 3840 * 0.0765, 0.01); assert.strictEqual(r.emp.futa, 0);
  const r21 = K.kidpay.calc(Object.assign({}, v, {age: 21}), S); near(r21.emp.futa, 3840 * 0.006, 0.01);
});
t('S-corp or corporation loses the payroll breaks', () => {
  const r = K.kidpay.calc({rate: 12, hours: 8, weeks: 40, age: 15, sole: 0, roth: 0, yrs: 10, ret: 6}, S);
  assert.ok(r.emp.fica > 0 && r.emp.futa > 0 && r.kid.fica > 0);
});
t('over the standard deduction: child must file, owes federal tax', () => {
  const r = K.kidpay.calc({rate: 15, hours: 30, weeks: 50, age: 16, sole: 1, roth: 0, yrs: 10, ret: 6}, S); // $22,500
  assert.ok(r.kid.mustFile); near(r.kid.fed, (22500 - 16100) * 0.10, 0.01);
});
t('January 1 switches the sliders to the 2027 figures', () => {
  const y27 = inYear(2027); ['app/lib/ripple.js', 'app/lib/ripple-owner.js', 'app/lib/ripple-family.js'].forEach(f => load(f, y27.ctx));
  const R7 = y27.window.Ripple, F7 = R7.family;
  assert.strictEqual(F7.FAM.std, 16600); assert.strictEqual(F7.FAM.ctc, 2300); near(F7.fedTax(20000), 1280 + 7200 * 0.12, 0.01);
  const r = R7.KINDS.kidpay.calc({rate: 15, hours: 30, weeks: 50, age: 16, sole: 1, roth: 0, yrs: 10, ret: 6}, S);
  near(r.kid.fed, (22500 - 16600) * 0.10, 0.01);
  near(R7.KINDS.carmiles.calc({biz: 1000, total: 12000, ops: 0, interest: 0, price: 0, park: 0}, S).std, 760, 0.01);
});
t('Roth capped at $7,500 and at earnings', () => {
  assert.strictEqual(K.kidpay.calc({rate: 20, hours: 30, weeks: 50, age: 17, sole: 1, roth: 100, yrs: 1, ret: 0}, S).roth, 7500);
});
t('home office: simple way capped at 300 sq ft; real-cost share; profit cap', () => {
  const base = {sq: 120, home: 1200, own: 0, housing: 12000, util: 3000, ins: 600, basis: 0, profit: 60000};
  const r = K.homeoffice.calc(base, S); near(r.simple, 600, 0.01); near(r.real, 0.1 * 15600, 0.01); assert.strictEqual(r.best, 'real');
  near(K.homeoffice.calc(Object.assign({}, base, {sq: 400}), S).simple, 1500, 0.01);
  const own = K.homeoffice.calc(Object.assign({}, base, {own: 1, basis: 156000}), S); near(own.dep, 0.1 * 156000 / 39, 0.01);
  const cap = K.homeoffice.calc(Object.assign({}, base, {profit: 500}), S); near(cap.ded, 500, 0.01); assert.ok(cap.carry > 0);
  near(r.save, r.ded * tr.all, 0.01);
});
t('family car: blended 2026 mileage rate, real costs, 50% depreciation rule', () => {
  const v = {biz: 3000, total: 12000, ops: 4500, interest: 0, price: 0, park: 60};
  const r = K.carmiles.calc(v, S); near(r.std, 3000 * 0.7425 + 60, 0.01); near(r.actual, 0.25 * 4500 + 60, 0.01); assert.strictEqual(r.best, 'std');
  const big = K.carmiles.calc({biz: 9000, total: 12000, ops: 6000, interest: 800, price: 40000, park: 0}, S);
  near(big.dep, Math.min(40000 * 0.75, 20300 * 0.75), 0.01); assert.strictEqual(big.best, 'actual');
  const low = K.carmiles.calc({biz: 4000, total: 12000, ops: 6000, interest: 0, price: 40000, park: 0}, S);
  near(low.dep, Math.min(40000 / 3 * 0.1, 12300 / 3), 0.01);
});
t('perks: discount beats write-off; membership break-even; 2/10 net 30 ≈ 37%', () => {
  const r = K.perks.calc({spend: 6000, disc: 5, fee: 179, cb: 0, early: 0, days: 20, resale: 0}, S);
  near(r.disc, 300, 0.01); near(r.after, (300 - 179) * (1 - tr.all), 0.01); assert.ok(r.worth);
  near(r.writeoffNeeded, 300 / tr.all, 0.01);
  const e = K.perks.calc({spend: 10000, disc: 0, fee: 0, cb: 0, early: 2, days: 20, resale: 0}, S); near(e.earlyRate, 0.3724, 0.001);
  assert.ok(!K.perks.calc({spend: 1000, disc: 5, fee: 179, cb: 0, early: 0, days: 20, resale: 0}, S).worth);
  const rs = K.perks.calc({spend: 1000, disc: 0, fee: 0, cb: 0, early: 0, days: 20, resale: 100}, S); near(rs.resaleTax, 55, 0.01);
});
t('every explainer renders without a page (numbers only)', () => {
  // render() builds DOM; here only check calc() outputs are finite for the slider defaults
  ['kidpay', 'homeoffice', 'carmiles', 'perks'].forEach(k => {
    const v = {}; K[k].sliders.forEach(x => v[x[0]] = x[5]);
    const r = K[k].calc(v, S); Object.values(r).filter(x => typeof x === 'number').forEach(x => assert.ok(Number.isFinite(x), k));
  });
});
t('lessons complete, sourced, linked to real lessons and sliders', () => {
  ['familyhire', 'familybreaks', 'homeoffice', 'familycar', 'ownerperks'].forEach(id => {
    const l = B.lessons[id]; assert.ok(l, id);
    ['t', 'tip', 'now', 'short', 'steps', 'proof', 'numbers', 'deep', 'sources', 'links', 'calc'].forEach(f => assert.ok(l[f] && (l[f].length || typeof l[f] === 'string'), id + ' needs ' + f));
    assert.strictEqual(l.checked, '2026-12-13'); assert.ok(l.mentor, id + ' mentor');
    const kind = l.calc.replace('ripple:', ''); assert.ok(K[kind], id + ' slider ' + kind);
    l.links.forEach(([, href]) => { const m = href.match(/^#\/lesson\/(\w+)/); if (m) assert.ok(B.lessons[m[1]], id + ' links to missing lesson ' + m[1]); });
    l.sources.forEach(u => assert.ok(/^https:\/\//.test(u), id + ' source ' + u));
  });
  assert.ok(B.lessons.writeoffs.links.some(x => x[1] === '#/lesson/familyhire'));
  assert.ok(B.learnAt.expenses.includes('ownerperks') && B.learnAt.books.includes('homeoffice'));
});
t('no private household details in the shared files', () => {
  const txt = fs.readFileSync(path.join(__dirname, '..', 'app/basics-family-data.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'app/lib/ripple-family.js'), 'utf8');
  assert.ok(!/Christian|Antigo|Blessed Fig|partner's name/i.test(txt));
});
console.log(n + ' family money checks passed');
