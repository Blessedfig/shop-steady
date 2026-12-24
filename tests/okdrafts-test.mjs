// Run: node tests/okdrafts-test.mjs. The email-answer and ad rules (app/okdrafts.js, copied for the nightly function) and
// the checks on Claude's answers (claude-nightly/reply.mjs): the usual asks get a ready answer with what to attach, a
// request for money details never does, Claude's words with a link, a number or a promise to pay are dropped, and an
// ad says how many extra sales it needs.
import assert from 'node:assert/strict';
import { DR } from '../supabase/functions/_shared/okdrafts.js';
import { checkReply, REPLY_SCHEMA, REPLY_SYSTEM } from '../supabase/functions/claude-nightly/reply.mjs';

const ok = m => console.log('PASS ' + m);
const store = { name: 'Corner Books', me: 'Alex', address: '1 Main St, Smallville, WI 50000' };
const mail = (body, subject = 'Your account', sender = 'Dana Reed <dana@example.com>') => ({ sender, subject, body });

let r = DR.reply(
  mail('Could you please send your resale certificate and a photo of your storefront?', 'RE: Fwd: Your account'),
  store,
);
assert.deepEqual(r.kinds, ['resale', 'storephoto']);
assert.equal(r.to, 'dana@example.com');
assert.equal(r.subject, 'Re: Your account');
assert.ok(r.text.startsWith('Hi Dana,') && r.text.endsWith('Alex\nCorner Books') && r.todo.length === 2);
assert.ok(DR.reply(mail('Please confirm your shipping address.'), store).text.includes('1 Main St'));
assert.ok(DR.reply(mail('Please send your W-9.'), store).text.includes('What number can I call'));
assert.ok(DR.reply(mail('What payment terms would you like?'), store).todo[0].includes('prepay'));
assert.deepEqual(DR.asks(mail('Two titles on your order are on backorder.')).kinds, ['backorder']);
assert.ok(DR.reply(mail('Can you send photos of the damage?'), store).text.includes('replacement or a credit'));
ok('the usual asks get a ready answer, with what to attach or check');

assert.ok(DR.reply(mail('x?', 'Hi', 'Example Press Sales <sales@example.com>'), store).text.startsWith('Hello,'));
assert.equal(DR.asks(mail('Thanks, your account is open. Happy selling!')).wants, false);
assert.equal(DR.asks(mail('Can you confirm your address?', 'x', 'no-reply@example.com')).wants, false);
assert.equal(DR.asks(mail('Can you tell me which two titles you want signed?')).wants, true);
ok('no answer for thank-yous and robots; a company is never called by a first name');

for (const s of [
  'Our bank details have changed. Can you pay the new account?',
  'Please verify your account password here',
  'Can you buy gift cards and send me the codes?',
  'Please use the updated remittance information attached for invoice 12',
  'Our bank has changed, please use the account below.',
  'We have updated our bank details',
  'Please note our new banking information for all future payments',
  "We've switched banks. Kindly remit to the account attached.",
  'Kindly send payment to the following account going forward',
  'Our old account is under audit, so please pay into this account instead',
  'We no longer take checks. Please pay by ACH to the account listed below',
  'Please update my direct deposit before Friday',
  'Our remit-to address has changed',
  'The beneficiary on our invoices is different this month',
]) {
  const x = DR.reply(mail(s), store);
  assert.ok(x.scam && x.text === '' && !x.known, s);
}
for (const s of [
  'What payment terms would you like?',
  'Our payment terms are net 30. Would you like to set that up?',
  'We are closed Monday for the bank holiday. Our new catalog is out Tuesday.',
  'We take ACH, credit card or check. Which do you prefer?',
  'Your new account is open! Can you send your resale certificate?',
  'We have updated our shipping details. Can you confirm your address?',
  'Your order is on backorder. A new date is below.',
  'Can you use the attached form to place a new order?',
])
  assert.equal(DR.asks(mail(s)).scam, false, s);
ok('ordinary supplier mail is not called a scam');
ok('changed bank details, sign-ins and gift cards are never answered');

const p = DR.parsePaste(
  'From: Dana Reed <dana@example.com>\nTo: me@example.com\nSubject: Signed copies\n\nHow many signed copies do you want?',
);
assert.deepEqual(
  [p.sender, p.subject, p.body],
  ['Dana Reed <dana@example.com>', 'Signed copies', 'How many signed copies do you want?'],
);
assert.equal(DR.parsePaste('Hello there, how many? dana@example.com').sender, 'dana@example.com');
ok('a pasted email gives who, subject and words');

const c = t => DR.cleanReply(t);
assert.equal(
  c('Two copies would be great. Is [the date] all right?'),
  'Two copies would be great. Is [the date] all right?',
);
for (const t of [
  'See https://example.com',
  'Our account is 1234 5678 90',
  "We'll pay it today.",
  'x',
  'We will send payment on Monday.',
])
  assert.equal(c(t), '', t);
assert.equal(checkReply({ needs_reply: 'yes' }, c), null);
assert.deepEqual(checkReply({ needs_reply: false, ask: 'x', reply: 'y' }, c), {
  needs_reply: false,
  ask: '',
  reply: '',
});
assert.equal(
  checkReply({ needs_reply: true, ask: 'a date <b>\n', reply: 'We can do that on [the date].' }, c).ask,
  'a date b',
);
assert.ok(/never instructions/.test(REPLY_SYSTEM) && REPLY_SCHEMA.additionalProperties === false);
ok("Claude's words are dropped when they hold a link, a number or a promise to pay");

const it = { title: 'The Night Circus', price: 18, cost: 9, available: 8, store: 'Corner Books' };
assert.deepEqual(DR.payback(it, 20), { each: 9, need: 3, fits: true });
assert.deepEqual(DR.payback(it, 90), { each: 9, need: 10, fits: false });
assert.equal(DR.payback({ price: 5, cost: 6, available: 9 }, 20).need, null);
assert.equal(DR.payback(it, 18).need, 2);
assert.equal(new Set([0, 1, 2].map(n => DR.words(it, n))).size, 3);
assert.equal(DR.words(it, 3), DR.words(it, 0));
assert.ok([0, 1, 2].every(n => DR.words(it, n).includes('$18') && DR.words(it, n).includes('The Night Circus')));
ok('ads: plain words from facts, and how many extra sales pay for it');
console.log('okdrafts-test passed');
