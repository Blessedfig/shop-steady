// The one AI meter every Edge Function uses (supabase/functions/_shared/aimeter.mjs): stores never bring a Claude key,
// so each call must be checked against the month's budget before it goes out and recorded after.
// Run: node tests/aimeter-test.mjs
import assert from 'node:assert/strict';
import { AiCapError, estimate, gate, metered, record, room, tokens, usd } from '../supabase/functions/_shared/aimeter.mjs';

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

// With supabase/ai-budget.sql: the cost is held before the call and settled after (the SQL side: tests/sql/ai-budget-test.sql)
function holdDb(cap, share) {
  const rows = new Map();
  let n = 0;
  const sum = who => [...rows.values()].filter(r => !who || r.email === who).reduce((t, r) => t + r.usd, 0);
  return {
    rows,
    sum,
    async rpc(fn, a) {
      if (fn === 'ai_reserve') {
        if (sum() + a.p_usd > cap) return { data: { ok: false, why: 'cap', left: cap - sum() }, error: null };
        if (a.p_email && sum(a.p_email) + a.p_usd > share) return { data: { ok: false, why: 'share', left: 0 }, error: null };
        rows.set(++n, { usd: a.p_usd, email: a.p_email, held: true });
        return { data: { ok: true, id: n }, error: null };
      }
      if (fn === 'ai_settle') {
        if (a.p_usd == null) rows.delete(a.p_id);
        else Object.assign(rows.get(a.p_id), { usd: a.p_usd, held: false });
        return { data: null, error: null };
      }
      throw new Error('unexpected ' + fn);
    },
  };
}
const big = { model: 'claude-sonnet-5-5', max_tokens: 16000, messages: [{ role: 'user', content: 'hi' }] };
{
  const db = holdDb(15, 99),
    calls = [];
  const slow = fakeClient(calls);
  slow.messages.create = async p => (calls.push(p), await new Promise(r => setTimeout(r, 5)), { model: p.model, usage: { input_tokens: 5000, output_tokens: 15000 } });
  const c = metered(slow, db, 'doc-import');
  const out = await Promise.allSettled(Array.from({ length: 250 }, () => c.messages.create(big)));
  assert.ok(db.sum() <= 15 && calls.length < 100 && calls.length > 50, calls.length + ' calls, $' + db.sum());
  assert.ok(out.filter(o => o.status === 'rejected').every(o => o.reason instanceof AiCapError && o.reason.code === 'ai-cap' && o.reason.status === 402));
  assert.ok([...db.rows.values()].every(r => !r.held));
  ok('250 calls at the same moment stay inside a $15 month (they reached $78 before)');
}
{
  const db = holdDb(15, 0.2),
    calls = [];
  const c = metered(fakeClient(calls), db, 'ask', 'desk@x.com');
  await c.beta.messages.stream(big).finalMessage();
  db.rows.get(1).usd = 0.19;
  await assert.rejects(() => c.messages.create(big), e => e.code === 'ai-share');
  await metered(fakeClient(calls), db, 'mailbox').messages.create(big);
  assert.equal(calls.length, 2);
  ok('one person stops at their share (ai-share, not ai-cap, so the device does not mark the whole store as out)');
}
{
  const db = holdDb(15, 99),
    c = fakeClient([]);
  c.messages.create = async () => { throw Object.assign(new Error('overloaded'), { status: 529 }); };
  c.beta.messages.create = async () => { throw new Error('Request timed out: timeout'); };
  const m = metered(c, db, 'ask');
  await assert.rejects(() => m.messages.create(big), /overloaded/);
  assert.equal(db.rows.size, 0);
  await assert.rejects(() => m.beta.messages.create(big), /timed out/);
  assert.equal(db.rows.size, 1);
  ok('a refused call gives its hold back; one we gave up waiting on keeps it, since it may have been charged');
}
{
  const photo = { type: 'image', source: { type: 'base64', data: 'A'.repeat(4000000) } };
  const e = estimate({ ...big, messages: [{ role: 'user', content: [photo] }] });
  assert.ok(e > 0.16 && e < 0.19, 'a photo is not counted by its letters: ' + e);
  assert.ok(estimate({ ...big, tools: [{ type: 'web_search_20260318', max_uses: 5 }] }) > e + 0.05);
  ok('the hold covers the longest answer, photos and web searches');
}
console.log('All passed');
