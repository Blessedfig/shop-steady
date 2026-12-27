// Run: node tests/jar-test.js
// When something comes up + the Book jar, without a browser:
//   A. every playbook answers the same seven questions, and the book jar one says plainly it's not tax-deductible
//   B. the jar's numbers: money in, books out, what's left, how many people gave
//   C. what a jar book costs: our cost plus tax by default, shelf price plus tax if the owner picks that
//   D. the thank-you post names only donors who said yes, never a kid, and says "not a charity"
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const state = { site: 's1', tier: 'owner' };
const A = { state: () => state, isoDay: d => d.toISOString().slice(0, 10), uid: (() => { let i = 0; return () => 'id' + (++i); })(), me: () => 'Tester', save: () => {},
  h: () => ({}), head: () => ({}), toast: () => {}, fmtDate: d => d, register: m => { A.mod = m; }, addScreenTips: () => {}, site: () => ({ name: 'Test Books' }) };
const ctx = { window: { SSApp: A }, console, Date, Set, Object, Array, String, Math, JSON, RegExp, Number };
ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'jar.js'), 'utf8'), ctx);
const J = ctx.window.SSJar;
ok(!!J && A.mod && A.mod.views.sudden && A.mod.views.jar, 'jar.js loads and registers #/sudden and #/jar');

// A
const KEYS = ['yes', 'online', 'counter', 'money', 'records', 'rules', 'tell'];
ok(J.plays.length >= 6 && J.plays.every(p => KEYS.every(k => Array.isArray(p.steps[k]) && p.steps[k].length)), 'all ' + J.plays.length + ' playbooks answer the seven questions');
const jar = J.plays.find(p => p.id === 'jar');
ok(jar && /not tax-deductible/i.test(jar.steps.rules.join(' ')), 'book jar playbook: says gifts are not tax-deductible');
ok(/Charge tax/.test(jar.steps.online.join(' ')) && /physical product/.test(jar.steps.online.join(' ')), 'book jar playbook: Shopify product steps (no tax, no shipping)');
ok(['price','cost'].every(r => /not a charity/.test(J.wording('Test Books', r).page) && /not tax-deductible/.test(J.wording('Test Books', r).card)), 'product page and counter card wording say it (both price rules)');
ok(/regular shelf price plus sales tax, just like any customer/.test(J.wording('Test Books','price').page) && !/our cost/.test(J.wording('Test Books','price').page) && /at our cost/.test(J.wording('Test Books','cost').page), 'shelf-price wording never promises "at our cost"; at-cost wording does');

// B
const j = J.J('s1');
ok(j.set.rule === 'price', 'new jar defaults to shelf price');
j.gifts.push({ id: 'g1', amt: 25, from: 'Pat', public: true, how: 'online' }, { id: 'g2', amt: 10, from: 'pat ', public: true, how: 'online' }, { id: 'g3', amt: 20, from: 'Lee', public: false, how: 'hand' }, { id: 'g4', amt: 7.5, from: '', how: 'jar' });
j.books.push({ id: 'b1', title: 'Dog Man', paid: 5.28 }, { id: 'b2', title: 'Wings of Fire 1', paid: 4.22 });
const t = J.tally(j);
ok(t.inn === 62.5 && t.out === 9.5 && t.left === 53 && t.books === 2, 'in $62.50, out $9.50, left $53.00, 2 books');
ok(t.people === 3, 'people who gave: Pat (twice) + Lee + one anonymous jar count = 3');

// C
ok(J.jarPrice('cost', 6, 12, 0.055) === 6.33, 'our cost $6.00 + 5.5% tax = $6.33');
ok(J.jarPrice('price', 6, 12, 0.055) === 12.66, 'shelf $12.00 + 5.5% tax = $12.66');

// E. someone bought a book to give: it sits on the gift shelf, isn't jar money, and a kid takes it for $0
j.gifts.push({ id: 'g5', amt: 12.66, how: 'book', from: 'Sam', note: 'Wings of Fire 2' });
j.books.push({ id: 'b3', title: 'Wings of Fire 2', paid: 0, shelf: true });
const t2 = J.tally(j);
ok(t2.inn === 62.5 && t2.left === 53 && t2.bought === 1 && t2.shelf === 0 && t2.books === 3, 'a bought book: not jar money, gift shelf 1 then 0 after a kid takes it, 3 books given');
j.gifts.push({ id: 'g6', amt: 8, how: 'book', from: 'Ann' });
ok(J.tally(j).shelf === 1, 'another bought book waits on the gift shelf');
ok(/gift shelf/.test(jar.steps.counter.join(' ')) && /for the book jar/.test(jar.steps.online.join(' ')), 'playbook: buy a book to give, at the counter and online');

// D
ok(/regular shelf price plus sales tax/.test(J.tallyPost(j,'Test Books')) && !/at our cost/.test(J.tallyPost(j,'Test Books')), 'post at shelf price: no at-cost promise');
j.set.rule = 'cost'; ok(/at our cost/.test(J.tallyPost(j,'Test Books')), 'post at cost says so'); j.set.rule = 'price';
const post = J.tallyPost(j, 'Test Books', 'https://example.com/products/book-jar');
ok(/Money in: \$62\.50\. Spent on books: \$9\.50\. Left in the jar: \$53\.00\. Books given: 3\./.test(post), 'post: money in, spent, left, books given');
ok(/Thank you, Pat, and everyone who gave quietly\./.test(post) && !/Lee/.test(post), 'post: names Pat once (said yes), never Lee (said no)');
ok(/not a charity/.test(post) && /https:\/\/example\.com/.test(post), 'post: not a charity, with the link');
ok(!/Dog Man/.test(post), 'post: no titles or kids, only numbers');

// E. a book the store gives from its own stock stays out of the jar's money, with cost and use tax kept for the books
const before = J.tally(j);
j.books.push({ id: 'b9', title: 'Store copy', payer: 'store', paid: 0, cost: 6, useTax: J.useTaxOn(6, 0.055) });
const t3 = J.tally(j);
ok(t3.left === before.left && t3.books === before.books, 'store-given book: jar balance and jar book count unchanged');
ok(t3.storeBooks === 1 && t3.storeCost === 6 && t3.useTax === 0.33, 'store-given book: cost $6.00, WI use tax $0.33 on cost');
ok(J.quiet.length >= 4 && !J.quiet.some(([k, t]) => /afford|need|poor|free/i.test(t)), 'quiet script never asks about money or need, never says free');

console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
