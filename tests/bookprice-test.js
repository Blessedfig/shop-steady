// Run: node tests/bookprice-test.js
// The shared pricing core (app/lib/bookprice.js) and that every book-pricing screen really uses it: Price used books,
// Old and rare books, Price a stack, Price check and Order a customer's list give the same answers from the same rules.
const path = require('path');
const ROOT = path.join(__dirname, '..');
const BP = require(path.join(ROOT, 'app', 'lib', 'bookprice.js'));
const U = require(path.join(ROOT, 'app', 'usedin.js'));
const I = require(path.join(ROOT, 'app', 'intake.js'));
const S = require(path.join(ROOT, 'app', 'stack.js'));
const P = require(path.join(ROOT, 'app', 'pricelook.js'));
const L = require(path.join(ROOT, 'app', 'listorder.js'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

ok(BP.isbn13('0-671-82086-9') === '9780671820862' && BP.isbn13('9780671820863') === '' && BP.isbn10('9780671820862') === '0671820869', 'ISBN: 10 -> 13, bad checksum refused, 13 -> 10');
ok(BP.addonPrice('978014044913651799') === 17.99 && BP.addonPrice('978014044913690000') === null, 'cover price from the barcode add-on');
ok(BP.conditionPrice(17.99, 'G').price === 6 && BP.conditionPrice(7.99, 'R').price === 2, 'condition share of cover, $2 floor');
const w = BP.weighComps([{ sold: true, price: 12 }, { sold: false, price: 16 }, { sold: false, price: 20 }]);
ok(Math.round(w.avg) === 13 && w.sold === 1 && w.n === 3, 'comps: sold x2, asking -20%: $13');
ok(BP.isOld({ year: 1979 }) && BP.isOld({ isbnRaw: '0671820869' }) && !BP.isOld({ year: 2015 }), 'old: before 1990 or ISBN-10 only');
ok(BP.marginCheck(18, 10.8, 0.5).need === 21.99 && BP.marginCheck(20, 10, 0.5).ok, 'margin rule');
ok(BP.searches({ title: 'Doomsday' })[0][0] === 'eBay sold', 'searches: eBay sold first');

// every screen gives the same answer, because each one calls the core
ok(U.isbn13 === BP.isbn13 && U.CONDS === BP.CONDS && U.addonPrice === BP.addonPrice, 'Price used books uses the core ISBN and conditions');
ok(U.suggest(17.99, 'G').price === BP.conditionPrice(17.99, 'G').price, 'Price used books: same condition price');
ok(S.compsPrice('12', '16, 20').price === 13 && I.suggest({ comps: [{ type: 'Sold', price: 12 }, { type: 'Asking', price: 16 }, { type: 'Asking', price: 20 }] }).price === 13, 'Price a stack and Old and rare books: same comps price ($13)');
ok(S.compsPrice('10', '', { discount: 0.5 }).price === 10 && I.suggest({ comps: [{ type: 'Asking', price: 20 }] }, { discount: 0.5 }).price === 10, 'the store\'s own asking cut reaches both');
ok(S.isOld({ year: 1985 }) === BP.isOld({ year: 1985 }), 'Price a stack: same old-book rule');
ok(P.priceForMargin === BP.priceForMargin && P.marginCheck === BP.marginCheck, 'Price check uses the core margin rule');
ok(L.isbn13('ISBN 0-671-82086-9') === '9780671820862' && L.isbn10('9780671820862') === '0671820869', 'Order a customer\'s list: same ISBN checks');
const urls = [U.lookLinks({ title: 'Doomsday', isbn: '9780671820877' })[0][1], S.searchLinks({ title: 'Doomsday' })[0][1], I.searchLinks({ title: 'Doomsday' })[0][1], P.webLinks({ title: 'Doomsday' })[0][1]];
ok(urls.every(u => u === urls[0]), 'all four screens open the same eBay sold search');
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
