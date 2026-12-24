// The one AI meter every Edge Function uses (supabase/functions/_shared/aimeter.mjs): stores never bring a Claude key,
// so each call must be checked against the month's budget before it goes out and recorded after.
// Run: node tests/aimeter-test.mjs
import assert from 'node:assert/strict';
import { AiCapError, gate, metered, record, room, tokens, usd } from '../supabase/functions/_shared/aimeter.mjs';

const ok = m => console.log('PASS ' + m);

function fakeDb(left, opts = {}) {
  const spent = [];
  return {
    spent,
    async rpc(fn, args) {
      if (opts.missing) return { data: null, error: { message: 'function ok_budget does not exist' } };
      if (fn === 'ok_budget') return { data: { left, cap: 25 }, error: null };
      if (fn === 'ok_spend_add') {
        spent.push(args);
        left -= args.p_usd;
        return { data: null, error: null };
      }
      throw new Error('unexpected ' + fn);
    },
  };
}
function fakeClient(calls) {
  const reply = { model: 'claude-haiku-5-5', usage: { input_tokens: 1000, output_tokens: 100 } };
  return {
    messages: { create: async p => (calls.push(p), reply) },
    beta: {
      messages: {
        create: async p => (calls.push(p), reply),
        stream: p => ({ finalMessage: async () => (calls.push(p), reply), abort() {} }),
      },
    },
  };
}

assert.deepEqual(tokens({ input_tokens: 100, cache_creation_input_tokens: 100, cache_read_input_tokens: 10, output_tokens: 7 }), {
  inTok: 235,
  outTok: 7,
});
assert.equal(usd('claude-haiku-5-5', 1000, 100), 0.00015);
ok('tokens and dollars: cache writes counted at 1.25x, unknown models at Opus prices');

{
  const db = fakeDb(10),
    calls = [];
  const c = metered(fakeClient(calls), db, 'ask');
  await c.messages.create({ model: 'claude-haiku-5-5' });
  await c.beta.messages.create({ model: 'claude-haiku-5-5' });
  await c.beta.messages.stream({ model: 'claude-haiku-5-5' }).finalMessage();
  assert.equal(calls.length, 3);
  assert.equal(db.spent.length, 3);
  assert.equal(db.spent[0].p_job, 'ask');
  assert.equal(db.spent[0].p_in, 1000);
  ok('with budget left, create, beta create and streams all go out and are each recorded');
}

{
  const db = fakeDb(0.01),
    calls = [];
  const c = metered(fakeClient(calls), db, 'ask');
  await assert.rejects(() => c.messages.create({ model: 'x' }), AiCapError);
  await assert.rejects(() => c.beta.messages.create({ model: 'x' }), AiCapError);
  await assert.rejects(() => gate(db), AiCapError);
  assert.equal(calls.length, 0);
  assert.equal(db.spent.length, 0);
  ok('with the budget used up, no call goes out (AiCapError, the screens fall back to by hand)');
}

{
  const db = fakeDb(0, { missing: true }),
    calls = [];
  const c = metered(fakeClient(calls), db, 'ask');
  await c.messages.create({ model: 'x' });
  assert.equal(calls.length, 1);
  assert.equal((await room(db)).ok, true);
  ok('before okay.sql runs, calls go through as they did');
}

{
  const db = fakeDb(5);
  await record(db, 'book-ai', 'claude-opus-5-5', { input_tokens: 0, output_tokens: 0, server_tool_use: { web_search_requests: 3 } });
  assert.equal(db.spent[0].p_usd, 0.03);
  const broken = { rpc: async () => { throw new Error('down'); } };
  await record(broken, 'ask', 'x', {});
  ok('web searches cost $0.01 each; a meter that cannot write never breaks the answer');
}
console.log('All passed');
