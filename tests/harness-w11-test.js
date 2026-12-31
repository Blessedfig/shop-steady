// Wave 11 (roadmap step 0, fair measuring): the playtest harness itself, no browser and no database.
//   - The lived store's money (tests/playtest/books-seed.js): all of last year and this year up to yesterday, bills,
//     stock bought and pay that agree, so profit is believable; this month's pay comes from the time clock only.
//   - No made-up "Olive": the owner login is named as the persona, or "Store Owner".
//   - KEEP_DB runs copy a fresh base built from this repo's database files (zv341, zv344 missed safekeep and takeout).
//   - The frozen anchor panel a01-a12 (docs/improve/ANCHORS.md) and tests/playtest/score.js.
// Run: node tests/harness-w11-test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const M = require('./playtest/books-seed.js');
const P = require('./playtest/personas.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);

for (const today of ['2026-12-26', '2027-01-04', '2026-07-15']) {
  const r = M.make(today), y0 = +today.slice(0, 4) - 1, days = Object.keys(r.days).sort();
  ok(days[0] <= y0 + '-01-03' && days[days.length - 1] < today && days[days.length - 1] >= M.make(today).punches.slice(-1)[0].in.slice(0, 10), today + ': sales from the start of last year up to yesterday (' + days[0] + ' to ' + days[days.length - 1] + ')');
  ok(!days.some(d => M.closed(d)) && !days.some(d => d.endsWith('-12-25')), today + ': no sales on Sundays or Christmas');
  ok(JSON.stringify(M.make(today)) === JSON.stringify(r), today + ': the same day gives the same numbers');
  ok(Object.values(r.days).every(e => Math.abs(e.cash + e.card - e.total) < 0.02 && e.total > e.tax && e.tax > 0), today + ': each day adds up (cash + card = total)');
  const last = String(y0), net = sum(days.filter(d => d.startsWith(last)), d => { const e = r.days[d]; return e.total - e.refunds - e.tax; });
  const ex = r.exp.filter(e => e.date.startsWith(last)), spent = sum(ex, e => e.amt), cat = c => sum(ex.filter(e => e.cat === c), e => e.amt);
  ok(net > 150000 && net < 300000, last + ': a year of sales a small store would have (' + Math.round(net) + ')');
  ok(spent / net > 0.8 && spent / net < 0.95, last + ': profit is believable, 5% to 20% (' + Math.round(net - spent) + ')');
  ok(cat('Inventory purchases') / net > 0.45 && cat('Inventory purchases') / net < 0.6, last + ': stock bought is about half of sales');
  ok(cat('Rent or mortgage') === 21600 && cat('Payroll') > 30000 && cat('Payroll taxes') > 0, last + ': twelve rents and a year of payroll');
  const month = today.slice(0, 7);
  ok(!r.exp.some(e => e.date >= month && /Payroll/.test(e.cat)), today + ': no Payroll line this month (its pay comes from the time clock)');
  ok(r.punches.length > 5 && r.punches.every(x => x.in.slice(0, 10) < today && x.out > x.in), today + ': time-clock punches up to yesterday');
  ok(!r.exp.some(e => e.date >= today), today + ': no bill dated today or later');
}

// no made-up owner name in the test logins or the seed
ok(!/Olive/.test(read('tests/data-safety/db.sh')) && !/Olive/.test(read('tests/playtest/seed.js')), 'db.sh and seed.js name nobody "Olive"');
ok(P.ownerName('newowner') === 'Dottie' && P.ownerName('teen') === 'Store Owner' && P.ownerName('zv345') === 'Store Owner', 'the owner login is named as an owner persona, else "Store Owner"');
ok(!Object.keys(P).includes('ownerName'), 'ownerName is not taken for a persona');
// KEEP_DB copies a fresh base from this repo's files
const run = read('tests/playtest/run.sh');
ok(/INTO=\$BASE bash .*db\.sh/.test(run) && /template \$BASE/.test(run), 'KEEP_DB runs build a fresh base and copy it');
ok(/INTO/.test(read('tests/data-safety/db.sh')), 'db.sh can build a database on the running test server');

// the anchor panel: 12 frozen bots, 4 new owners, 3 running-store owners, 2 managers, 3 staff
const A = Object.keys(P).filter(k => /^a\d\d$/.test(k)).sort(), by = g => A.filter(k => P[k].anchor === g).length;
ok(A.join() === 'a01,a02,a03,a04,a05,a06,a07,a08,a09,a10,a11,a12', 'anchors a01 to a12');
ok(A.every((k, i) => P[k].port === 48201 + i && P[k].db === 'pt_' + k && P[k].week.length >= 5), 'anchors on ports 48201-48212, databases pt_a01...');
ok(by('new') === 4 && by('lived') === 3 && by('mgr') === 2 && by('staff') === 3, 'anchor groups: 4 new owners, 3 running-store owners, 2 managers, 3 staff');
ok(A.filter(k => P[k].anchor === 'new').every(k => P[k].seed === 'empty') && A.filter(k => P[k].anchor !== 'new').every(k => P[k].seed === 'lived'), 'new owners start empty, the rest on the running store');
const ports = Object.values(P).map(p => p.port);
ok(ports.every((x, i) => ports.indexOf(x) === i), 'no two personas share a port');
ok(!A.some(k => /Olive/.test(P[k].who)), 'no anchor is called Olive');
ok(fs.existsSync(path.join(ROOT, 'docs/improve/ANCHORS.md')) && /30%.*30%.*15%.*25%/.test(read('docs/improve/ANCHORS.md')), 'ANCHORS.md has the fixed weights');
// score.js reads both report shapes
const Sc = require('./playtest/score.js');
const a = Sc.parse('# x (summary). Scores 6/6/6/6/5 = 5.8. Expert: recover from a bad day 2.'),
  b = Sc.parse('## Verdict\n- Intuitive: 6. ok\n- Teaches by doing: 7.\n- Feels good: 6.\n- Never a dead end: 6.\n- Trustworthy with my data: 7. x\n- **Wage claim: 6/10.** y');
ok(a && a.avg === 5.8 && a.experts.length === 1 && b && b.five.join() === '6,7,6,6,7' && b.experts[0] === 'Wage claim 6', 'score.js reads summary and full reports');
ok(Sc.WEIGHT.new + Sc.WEIGHT.lived + Sc.WEIGHT.mgr + Sc.WEIGHT.staff === 1, 'panel weights add up to 1');

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
