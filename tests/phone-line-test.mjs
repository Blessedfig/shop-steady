// The phone robot's fixed parts: honest greetings, fee math (same as supabase/phone.sql), TwiML, phone numbers,
// and turning a call into AI messages. Run: node tests/phone-line-test.mjs
import assert from 'assert';
import * as P from '../supabase/functions/phone-line/persona.js';

const s = {
  store_name: 'The Blessed Fig Tree',
  owner_name: 'Christian',
  spice: 'medium',
  fee_rule: 'greater',
  fee_flat: 5,
  fee_pct: 0.15,
  deposit_pct: 0.5,
  deposit_min: 10,
};

// 1. Every greeting, at every spice level, says it's a robot right away.
for (const spice of ['mild', 'medium', 'spicy'])
  for (const pick of [0, 0.5, 0.99]) {
    const g = P.greeting({ ...s, spice }, () => pick);
    const first = g
      .split(/(?<=[.!?])\s/)
      .slice(0, 3)
      .join(' ');
    assert(/robot/i.test(first), `greeting must say robot early: ${g}`);
    assert(!/\{\w+\}/.test(g), 'no blanks left: ' + g);
  }
// 1b. What we know about a number waits until the caller says their name or a title they ordered.
{
  const abby = {
    name: 'Abby Yoder',
    nickname: null,
    calls: 3,
    recent: [{ item: 'dune', title: 'The Winter Garden Book', status: 'arrived', at: '2026-11-30' }],
  };
  const heard = (...t) =>
    P.knows(abby, [{ role: 'robot', text: 'Abby? Winter Garden?' }, ...t.map(text => ({ role: 'caller', text }))]);
  assert(!heard() && !heard('Is my book in yet?') && !heard('I want a book for the garden'), 'not said yet');
  assert(heard("Hi, it's abby") && heard('Is the winter garden in?') && !P.knows(null, []), 'said');
  const said = (who, text) => P.knows(who, [{ role: 'caller', text }]);
  const will = { name: 'Will Hope', recent: [{ item: 'x', title: 'Wonder' }] };
  for (const t of [
    'When will my order come? I hope soon.',
    'Will it be in this week?',
    'I wonder if you are open',
    'I am calling for a friend',
  ])
    assert(!said(will, t), 'an everyday word is not a name or a title: ' + t);
  for (const t of [
    'Will',
    'Yes, Will Hope.',
    "It's Will",
    'My name is Will',
    'this is Mr. Hope',
    'Hi, Will here',
    'It is under Hope',
    'Hello, uh, Will Hope, I have a question about my order',
    'Is Wonder in yet?',
    'Wonder',
  ])
    assert(said(will, t), 'said: ' + t);
  assert(said({ name: "Mary O'Neil" }, "Hi there it's Mary O'Neil calling about a book"), 'a name with a mark in it');
  const before = P.systemPrompt(s, abby, 'x', null, false),
    after = P.systemPrompt(s, abby, 'x', null, true);
  assert(!/Abby|Yoder|Winter Garden/.test(before) && /called before/.test(before), before);
  assert(/Abby/.test(after) && /Winter Garden/.test(after));
  assert.deepStrictEqual(
    ['Abby Yoder', 'José', "Mary O'Neil", 'your bank: call 555', 'go to x.test/a', '', null].map(P.textName),
    ['Abby Yoder', 'José', "Mary O'Neil", '', '', '', ''],
    'only a name goes in a text',
  );
  const names = ['J.R. Smith', 'St. John', 'Mrs. Lee', 'Mary-Ann O’Neil', 'Sam Lee Jr.'];
  assert.deepStrictEqual(names.map(P.textName), names, 'a dot where names have one');
  for (const n of ['shop.test', 'Pay at shop.test now', 'ab.cd', 'x.ab', 'Sam.test'])
    assert.strictEqual(P.textName(n), '', 'a web address is not a name: ' + n);
}
assert(/robot/i.test(P.LINE_OFF(s)));

// 2. The AI's instructions keep the honesty and kindness rules at every spice level.
for (const spice of ['mild', 'medium', 'spicy']) {
  const p = P.systemPrompt({ ...s, spice }, null, 'Tuesday');
  assert(
    /never pretend to be human/i.test(p) &&
      /never make fun of the caller/i.test(p) &&
      /only ever about you being a robot/i.test(p),
  );
  assert(/Never ask for card numbers/.test(p));
}
assert(/Abby/.test(P.systemPrompt(s, { name: 'Abby', calls: 2, text_ok: false, recent: [] }, 'x')));

// 3. Fee math: greater of 15% or $5; deposit half, at least $10, never more than the total.
assert.deepStrictEqual(P.feeMath(s, 18.99, 1), { subtotal: 18.99, fee: 5, total: 23.99, deposit: 12 });
assert.deepStrictEqual(P.feeMath(s, 64.99, 1), { subtotal: 64.99, fee: 9.75, total: 74.74, deposit: 37.37 });
assert.deepStrictEqual(P.feeMath({ ...s, fee_rule: 'flat', fee_flat: 7 }, 4.99, 1), {
  subtotal: 4.99,
  fee: 7,
  total: 11.99,
  deposit: 10,
});
assert.strictEqual(P.feeMath({ ...s, deposit_min: 50 }, 4.99, 1).deposit, 9.99);
assert.strictEqual(P.feeMath(s, null), null);
assert.match(P.feeWords(s).fee, /15% of the price, or \$5, whichever is more/);

// 4. TwiML: escaped, listens, hangs up, voicemail.
const t = P.sayAndListen('Polly.Matthew-Neural', 'Tom & Jerry <3', 'https://x/fn?step=turn&a=1');
assert(
  t.includes('Tom &amp; Jerry &lt;3') &&
    t.includes('step=turn&amp;a=1') &&
    t.includes('<Gather input="speech"') &&
    t.includes('<Redirect'),
);
assert(P.sayAndHangUp('v', 'bye').includes('<Hangup/>'));
const vm = P.voicemail('v', 'leave it', 'https://x?step=vm-done', 'https://x?step=vm-text');
assert(vm.includes('<Record') && vm.includes('transcribeCallback="https://x?step=vm-text"'));

// 5. Phone numbers.
assert.strictEqual(P.e164('(715) 555-0100'), '+17155550100');
assert.strictEqual(P.e164('1 715 555 0100'), '+17155550100');
assert.strictEqual(P.e164('555-0100'), null);

// 6. Call lines -> AI messages: starts with the caller, alternates, lookups go in as notes, ends on the caller.
const msgs = P.toMessages([
  { role: 'note', text: 'Call from +1715' },
  { role: 'robot', text: 'Hi, robot here.' },
  { role: 'caller', text: 'Dune please' },
  { role: 'robot', text: '' },
  { role: 'lookup', q: 'Dune', text: '[]' },
]);
assert.strictEqual(msgs[0].role, 'user');
for (let i = 1; i < msgs.length; i++) assert.notStrictEqual(msgs[i].role, msgs[i - 1].role);
assert.strictEqual(msgs.at(-1).role, 'user');
assert(msgs.at(-1).content.includes('look_up results for "Dune"'));
assert.strictEqual(P.toMessages([{ role: 'robot', text: 'Hi' }]).at(-1).content, '[silence]');

// 7. Day-off mode (Dec 7 2026). Monday Dec 7 2026, noon in Wisconsin.
const MON = new Date('2026-12-07T18:00:00Z');
assert.strictEqual(P.localDay(MON, 'America/Chicago').dow, 1);
assert.strictEqual(P.dayOff({ ...s }, MON).on, false, 'no days off set: not off');
let d = P.dayOff({ ...s, dayoff_days: [1] }, MON);
assert.deepStrictEqual(d, { on: true, why: 'schedule', back: 'tomorrow' }, 'Monday is a regular day off, back Tuesday');
d = P.dayOff({ ...s, dayoff_days: [0, 1] }, new Date('2026-12-06T18:00:00Z'));
assert.strictEqual(d.back, 'on Tuesday', 'Sunday and Monday off: back on Tuesday');
d = P.dayOff({ ...s, dayoff_on: true, dayoff_until: '2026-12-08', dayoff_days: [3] }, MON);
assert.deepStrictEqual(
  [d.on, d.why, d.back],
  [true, 'switch', 'on Thursday'],
  'off through Tuesday, Wednesday is a day off too: back Thursday',
);
assert.strictEqual(
  P.dayOff({ ...s, dayoff_on: true, dayoff_until: '2026-12-06' }, MON).on,
  false,
  'the switch ends after its last day',
);
assert.strictEqual(
  P.dayOff({ ...s, dayoff_on: true }, MON).back,
  null,
  'switched on with no end date: no guess at when',
);
assert.strictEqual(P.dayOff({ ...s, dayoff_on: true, dayoff_until: '2026-12-20' }, MON).back, 'on Monday, December 21');
assert.strictEqual(P.dayOff({ ...s, dayoff_days: [1], back_note: 'Tuesday at 10' }, MON).back, 'Tuesday at 10');
const off = {
  ...s,
  dayoff_days: [1],
  on_shift_note: 'Sam is at the counter until 5',
  hours_note: 'Tuesday to Saturday 10 to 6',
  ring_number: '+17155550199',
};
const dg = P.dayOffGreeting(off, P.dayOff(off, MON));
assert(
  /robot/i.test(
    dg
      .split(/(?<=[.!?])\s/)
      .slice(0, 2)
      .join(' '),
  ) &&
    dg.includes('Christian is off today and back tomorrow') &&
    dg.includes('Sam is at the counter until 5.'),
  dg,
);
assert(/robot/i.test(P.vipRing(off)) && P.vipRing(off).includes('always-ring'));
const dp = P.systemPrompt(off, null, 'Monday', P.dayOff(off, MON));
assert(
  /DAY OFF/.test(dp) &&
    dp.includes('Tuesday to Saturday 10 to 6') &&
    /call nine one one/.test(dp) &&
    /use pitch/.test(dp) &&
    /ring_owner/.test(dp) &&
    /Never give out Christian's personal number/.test(dp),
);
assert(/never pretend to be human/i.test(dp), 'honesty rule still there on a day off');
assert(!/DAY OFF/.test(P.systemPrompt(off, null, 'Tuesday', { on: false })), 'work days: no day-off rules');
assert(
  !/use ring_owner/.test(P.systemPrompt({ ...off, ring_for: 'nothing' }, null, 'Monday', P.dayOff(off, MON))),
  'ring nothing: no ringing in the rules',
);
assert(
  /take a message like any other/.test(
    P.systemPrompt({ ...off, filter_pitches: false }, null, 'x', { on: true, back: null }),
  ),
);
// Who may ring the cell.
assert.deepStrictEqual([P.mayRing(off, 'emergency'), P.mayRing(off, 'vip')], [true, true]);
assert.deepStrictEqual(
  [
    P.mayRing({ ...off, ring_for: 'emergency' }, 'vip'),
    P.mayRing({ ...off, ring_for: 'nothing' }, 'emergency'),
    P.mayRing({ ...off, ring_number: null }, 'emergency'),
  ],
  [false, false, false],
);
// The safety net and the ring.
assert(
  P.looksUrgent('the window is broken and the alarm is going') &&
    P.looksUrgent('I smell gas in the store') &&
    !P.looksUrgent('do you have The Firm by John Grisham'),
);
assert(!P.looksUrgent("it's really important I talk to him"), 'important is not an emergency');
const dial = P.sayAndDial('v', 'Ringing now', '+17155550199', 'https://x?step=dial-done&why=vip', '+17155550100');
assert(
  dial.includes('<Dial timeout="20" action="https://x?step=dial-done&amp;why=vip"') &&
    dial.includes('callerId="+17155550100"') &&
    dial.includes('<Number>+17155550199</Number>'),
);
assert(
  P.RESPOND_TOOL.input_schema.properties.action.enum.includes('pitch') &&
    P.RESPOND_TOOL.input_schema.properties.message,
);
console.log('phone-line: all checks passed');
