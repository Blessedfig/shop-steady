// Runs supabase/functions/claude-nightly/index.ts in Node with a fake database and a fake Claude: supplier emails become
// answers (rules first, Claude only when none fits), scams are flagged and never sent to Claude, the cap and the No AI
// switch still leave a by-hand answer, and only a manager or the owner can ask for one answer. No outside calls.
// Run: node --experimental-strip-types --no-warnings tests/claude-nightly-fn-test.mjs
import fs from 'fs';
import assert from 'assert';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const fnDir = path.join(here, '../supabase/functions/claude-nightly');
const at = p => JSON.stringify(pathToFileURL(path.join(fnDir, p)).href);
const src = fs
  .readFileSync(path.join(fnDir, 'index.ts'), 'utf8')
  .replace(/^import Anthropic from "npm:[^"]+";/m, 'const Anthropic = (globalThis as any).__Anthropic;')
  .replace(/^import \{ jsonSchemaOutputFormat \} from "npm:[^"]+";/m, 'const jsonSchemaOutputFormat = (x: any) => x;')
  .replace(/^import \{ createClient \} from "npm:[^"]+";/m, 'const createClient = (globalThis as any).__createClient;')
  .replace(/client: Anthropic/g, 'client: any')
  .replace(/from "(\.\.?\/[^"]+)"/g, (_, p) => 'from ' + at(p));
assert.ok(!/["']npm:/.test(src), 'a new npm: import in the function needs a stand-in in this test');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nightly-')), 'fn.ts');
fs.writeFileSync(tmp, src);

let T, items, notes, spend, role, mode, left, calls, say;
const now = new Date().toISOString();
const mail = (id, body, sender = 'Dana Reed <dana@example.com>') => ({
  id,
  sender,
  subject: 'Hello',
  summary: body,
  received_at: now,
  kind: 'reply',
  done: false,
});
function reset() {
  T = {
    shopify_conn: [{ id: 1, cron_key: 'k' }],
    ok_settings: [{ id: 1, jobs: {} }],
    order_mail: [],
    vendor_mail: [],
    ok_seen: [],
  };
  items = [];
  notes = [];
  spend = [];
  calls = [];
  role = 'owner';
  mode = 'built';
  left = 10;
  say = () => ({
    needs_reply: true,
    ask: 'to know how many copies you want',
    reply: 'We would like [how many] copies, please.',
  });
}
class Q {
  constructor(t) {
    this.rows = t === 'ok_items' ? items.map(i => ({ ref: i.ref })) : T[t];
    this.t = t;
  }
  select() {
    return this;
  }
  eq(c, v) {
    this.rows = this.rows.filter(r => r[c] === v);
    return this;
  }
  gte(c, v) {
    this.rows = this.rows.filter(r => r[c] >= v);
    return this;
  }
  in(c, a) {
    this.rows = this.rows.filter(r => a.includes(r[c]));
    return this;
  }
  order() {
    return this;
  }
  limit() {
    return this;
  }
  maybeSingle() {
    return Promise.resolve({ data: this.rows[0] || null });
  }
  upsert(r) {
    T[this.t].push(r);
    return Promise.resolve({});
  }
  then(f) {
    return Promise.resolve({ data: this.rows, error: null }).then(f);
  }
}
const RPC = {
  my_role: () => role,
  ai_help_mode: () => mode,
  ok_budget: () => ({ left, cap: 15 }),
  ok_note: a => void notes.push(a.p_note),
  ok_spend_add: a => void spend.push(a.p_job),
  ok_item_add: a => items.push(a.p),
  ai_exp_cats: () => ['Other'],
};
globalThis.__createClient = () => ({
  auth: { getUser: async () => ({ data: { user: { email: 'x@example.com' } } }) },
  from: t => new Q(t),
  rpc: async (n, a) => ({ data: RPC[n](a) ?? null, error: null }),
});
globalThis.__Anthropic = class {
  static APIError = class extends Error {};
  static RateLimitError = class extends Error {};
  messages = {
    parse: async p => {
      calls.push(p.messages[0].content);
      return { stop_reason: 'end_turn', usage: { input_tokens: 500, output_tokens: 80 }, parsed_output: say(p) };
    },
  };
};
let handler;
globalThis.Deno = {
  env: {
    get: k => ({ SUPABASE_URL: 'https://db.test', ANTHROPIC_API_KEY: 'x' })[k] || (/KEY/.test(k) ? 'x' : undefined),
  },
  serve: f => (handler = f),
};
await import(pathToFileURL(tmp).href);
const run = async (body, key) => {
  const r = await handler(
    new Request('https://db.test/f', {
      method: 'POST',
      headers: key ? { 'x-sync-key': key } : {},
      body: JSON.stringify(body),
    }),
  );
  return { s: r.status, b: await r.json() };
};
const ok = m => console.log('PASS ' + m);

reset();
T.vendor_mail = [
  mail('a', 'Please send your resale certificate.'),
  mail('b', 'Our bank details have changed, please pay the new account.'),
  mail('c', 'How many copies do you want?'),
  mail('d', 'Thanks, all set!'),
  { ...mail('e', 'Can you send your W-9?'), done: true },
];
say = p =>
  /all set/.test(p.messages[0].content)
    ? { needs_reply: false, ask: '', reply: '' }
    : { needs_reply: true, ask: 'to know how many copies', reply: 'We would like [how many] copies, please.' };
let r = await run({ action: 'nightly' }, 'k');
assert.equal(r.b.replies, 3);
assert.deepEqual(
  items.map(i => i.ref),
  ['rep:a', 'rep:b', 'rep:c'],
);
assert.ok(items[1].payload.scam && /^Call before/.test(items[1].title));
assert.ok(calls.length === 2 && !calls.some(x => /bank details|resale/.test(x)));
assert.ok(/how many/.test(items[2].payload.text) && spend.length === 2 && T.ok_seen.length === 1);
ok('rules answer the usual asks for free, a scam is only flagged, Claude writes the rest');
r = await run({ action: 'nightly' }, 'k');
assert.ok(r.b.replies === 0 && calls.length === 2);
ok('a second run repeats nothing and costs nothing');

for (const [what, set] of [
  ['No AI', () => (mode = 'none')],
  ['the cap', () => (left = 0)],
]) {
  reset();
  set();
  T.vendor_mail = [
    mail('a', 'Please send your resale certificate.'),
    mail('c', 'How many copies do you want?'),
    mail('d', 'Thanks, all set!'),
  ];
  r = await run({ action: 'nightly' }, 'k');
  assert.ok(r.b.replies === 2 && calls.length === 0 && items[1].payload.text === '', what);
}
ok('No AI and a used-up month still leave an answer to finish by hand');
reset();
T.ok_settings[0].jobs = { replies: false };
T.vendor_mail = [mail('a', 'Please send your resale certificate.')];
assert.equal((await run({ action: 'nightly' }, 'k')).b.replies, 0);
ok('the owner can switch it off');

reset();
role = 'manager';
assert.ok((await run({ action: 'reply', text: 'How many copies do you want?' })).b.reply.includes('[how many]'));
assert.equal(items.length, 0);
assert.equal((await run({ action: 'reply', text: 'Please verify your account password.' })).b.scam, true);
assert.equal((await run({ action: 'now' })).s, 403);
say = () => ({ needs_reply: true, ask: 'x', reply: 'Pay at https://bad.example' });
assert.equal((await run({ action: 'reply', text: 'How many copies do you want?' })).s, 422);
role = 'staff';
assert.equal((await run({ action: 'reply', text: 'How many copies do you want?' })).s, 403);
assert.equal((await run({ action: 'reply' }, 'wrong')).s, 401);
ok('one pasted email: manager and up, nothing kept, unusable words dropped');
console.log('claude-nightly-fn-test passed');
