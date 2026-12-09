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

// 1. Every greeting, at every spice level, new or repeat caller, says it's a robot right away.
for (const spice of ['mild', 'medium', 'spicy'])
  for (const pick of [0, 0.5, 0.99])
    for (const caller of [
      null,
      { name: 'Abby', calls: 3, recent: [{ item: 'Dune', status: 'arrived', at: '2026-11-30' }] },
    ]) {
      const g = P.greeting({ ...s, spice }, caller, () => pick);
      const first = g
        .split(/(?<=[.!?])\s/)
        .slice(0, 3)
        .join(' ');
      assert(/robot/i.test(first), `greeting must say robot early: ${g}`);
      assert(!/\{\w+\}/.test(g), 'no blanks left: ' + g);
      if (caller)
        assert(g.includes('Abby') && g.includes('Dune is waiting'), 'repeat caller by name with their pickup: ' + g);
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
console.log('phone-line: all checks passed');
