// Run: node tests/reorder-test.js
// Reorder as it sells (app/reorder.js), rules only: keep-in-stock refill, the manga vol 1 & 2 rule, test-buy scorecard
// and budget, and the Amazon Business order body.
const path = require('path');
const R = require(path.join(__dirname, '..', 'app', 'reorder.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

const inv = [
  { isbn: '9781974700001', t: 'Chainsaw Man, Vol. 1', have: 0, cat: 'Manga' },
  { isbn: '9781974700002', t: 'Chainsaw Man, Vol. 2', have: 1, cat: 'Manga' },
  { isbn: '9781974700005', t: 'Chainsaw Man, Vol. 5', have: 2, cat: 'Manga' },
  { isbn: '9781646090001', t: 'Apothecary Diaries 01 (Manga)', have: 3, cat: 'Manga' },
  { isbn: '9781646090002', t: 'Apothecary Diaries 02 (Manga)', have: 0, cat: 'Manga' },
  { isbn: '9781646090006', t: 'Apothecary Diaries 06 (Manga)', have: 1, cat: 'Manga' },
  { isbn: '9781975300003', t: 'Spy x Family, Vol. 3', have: 2, cat: 'Manga' },
  { isbn: '9780000000101', t: 'Some Novel', have: 0, cat: 'Fiction' },
  { isbn: '9780000000999', t: 'Used Manga, Vol. 1', have: 0, cat: 'Manga', cond: 'used' },
];
const keep = { 'chainsaw man': { v1: 2, other: 1 }, 'some novel': { v1: 2, other: 2 } };
const targetFor = t => {
  const s = R.seriesOf(t).toLowerCase(),
    k = keep[s];
  if (!k) return null;
  const v = R.volOf(t);
  return { keep: v === 1 || v == null ? k.v1 : k.other };
};
let need = R.refillNeeds(inv, { targetFor });
const by = i => need.find(x => x.isbn === i);
ok(
  by('9781974700001') && by('9781974700001').qty === 2 && /keep-in-stock \(0 of 2\)/.test(by('9781974700001').why),
  'Chainsaw Man 1: 0 of 2 kept -> order 2',
);
ok(!by('9781974700002') && !by('9781974700005'), 'Chainsaw Man 2 and 5 are at their numbers: nothing');
ok(by('9780000000101') && by('9780000000101').qty === 2, 'a novel below its number is refilled too');
ok(
  by('9781646090002') && by('9781646090002').qty === 1 && /vol 2 at 0 while vol 6 is/.test(by('9781646090002').why),
  'manga rule: Apothecary 2 at 0 while 6 is on the shelf -> 1',
);
ok(!by('9781646090001'), 'Apothecary 1 is on the shelf: nothing');
const spy = need.filter(x => /Spy x Family/.test(x.title));
ok(
  spy.length === 2 && spy.every(x => x.noIsbn && !x.isbn) && spy.some(x => /Vol\. 1$/.test(x.title)),
  'Spy x Family 3 on the shelf, vols 1 and 2 not in Shopify: both listed to find the ISBN',
);
ok(!need.some(x => x.isbn === '9780000000999'), 'used copies are never refilled');
need = R.refillNeeds(inv, {
  targetFor,
  onOrder: it => (it.isbn === '9781974700001' ? 2 : 0),
  queued: it => (it.isbn === '9780000000101' ? 1 : 0),
});
ok(
  !by('9781974700001') && need.find(x => x.isbn === '9780000000101').qty === 1,
  'already on order (2) or already on the list (1) is taken off',
);
need = R.refillNeeds(inv, { targetFor, manga12: false });
ok(!need.some(x => /Manga rule/.test(x.why)), 'the manga rule can be switched off');

// test buys
const t = { qty: 2, cost: 6, placedOn: '2026-10-01' };
ok(R.scoreTest(t, 0, '2026-12-01', { weeks: 6, sell: 0.5 }).state === 'keep', 'both sold after 8 weeks: keep');
ok(R.scoreTest(t, 2, '2026-12-01', { weeks: 6, sell: 0.5 }).state === 'stop', 'none sold after 8 weeks: stop');
ok(R.scoreTest(t, 1, '2026-10-20', { weeks: 6 }).state === 'running', 'before 6 weeks: still running');
ok(
  R.scoreTest(t, null, '2026-12-01', {}).state === 'unknown' &&
    R.scoreTest({ qty: 1 }, 0, '2026-12-01').state === 'waiting',
  'not checked in / not ordered yet are said plainly',
);
const b = R.budgetLeft(
  [
    { qty: 2, cost: 6, placedOn: '2026-12-03' },
    { qty: 1, cost: 10, placedOn: '2026-11-20' },
    { qty: 3, cost: 5 },
  ],
  100,
  '2026-12',
);
ok(b.spent === 12 && b.left === 88, "budget counts this month's ordered tests only: $12 spent, $88 left");

// Amazon Business order body
const body = R.amazonOrderBody({
  id: 'stube-1',
  po: 'stube-1',
  buyer: 'owner@example.com',
  group: 'G1',
  trial: true,
  lines: [{ asin: '1442426713', qty: 2, price: 4.99 }],
});
ok(
  body.lineItems[0].attributes[0].productReference.id === '1442426713' && body.lineItems[0].quantity === 2,
  'Amazon line: ASIN (ISBN-10) and quantity',
);
ok(
  body.lineItems[0].expectations[0].amount.amount === 4.99,
  "expected unit price sent, so Amazon's price safeguard can refuse a jump",
);
ok(
  body.attributes.some(a => a.attributeType === 'TrialMode') &&
    body.attributes.some(
      a => a.paymentMethodReference && a.paymentMethodReference.paymentMethodReferenceType === 'StoredPaymentMethod',
    ),
  "trial mode, and Amazon's stored payment method (no card in the app)",
);
ok(
  /PO-1 from Test Books/.test(
    R.poText({ po: 'PO-1', store: 'Test Books', lines: [{ qty: 1, isbn: '9781', title: 'X' }] }),
  ) && /no remainders/.test(R.poText({ po: 'P', store: 'S', lines: [] })),
  'email purchase order text',
);
const links = R.amazonCartLinks([
  { asin: '1442426713', qty: 2 },
  { asin: 'bad', qty: 1 },
  { asin: 'b0example1', qty: 0 },
]);
ok(
  links.length === 1 &&
    links[0] ===
      'https://www.amazon.com/gp/aws/cart/add.html?ASIN.1=1442426713&Quantity.1=2&ASIN.2=B0EXAMPLE1&Quantity.2=1',
  'Amazon cart link: ASINs + quantities, bad ASINs dropped, quantity at least 1',
);
const many = R.amazonCartLinks(Array.from({ length: 30 }, (_, i) => ({ asin: String(1000000000 + i), qty: 1 })));
ok(
  many.length === 2 &&
    /ASIN\.25=/.test(many[0]) &&
    !/ASIN\.26=/.test(many[0]) &&
    /^[^?]+\?ASIN\.1=1000000025/.test(many[1]),
  'long Amazon lists split into links of 25, each numbered from 1',
);
ok(R.amazonCartLinks([]).length === 0, 'no ISBNs: no cart link');
console.log(fails ? fails + ' FAILED' : 'All passed');
process.exit(fails ? 1 : 0);
