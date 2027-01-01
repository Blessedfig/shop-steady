// Run: node --experimental-strip-types --no-warnings tests/mailbox-fn-test.mjs   (Node 22+)
// The real mailbox and send-order functions with a fake database, a fake mailbox and a fake Claude: only mail from the
// senders on the list is kept (checked the same way as app/mailwatch.js), an email the AI found nothing in isn't read
// again, a failed read gets one more try, a day has a limit, and the order file holds text, never a formula.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FN = path.join(ROOT, 'supabase', 'functions');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mailbox-'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// ---------- the fakes ----------
const db = {};
const table = t => (db[t] = db[t] || []);
const from = t => {
  const tests = [];
  let one = false;
  let count = false;
  let patch = null;
  const rows = () => table(t).filter(r => tests.every(f => f(r)));
  const q = {
    select: (_, o) => ((count = !!(o && o.count)), q),
    eq: (k, v) => (tests.push(r => r[k] === v), q),
    in: (k, v) => (tests.push(r => v.includes(r[k])), q),
    gte: (k, v) => (tests.push(r => r[k] >= v), q),
    lt: (k, v) => (tests.push(r => r[k] < v), q),
    update: v => ((patch = v), q),
    maybeSingle: () => ((one = true), q),
    insert: async v => (table(t).push({ id: table(t).length + 1, ...v }), { error: null }),
    upsert: async v => {
      if (!table(t).some(r => r.ref === v.ref)) table(t).push(v);
      return { error: null };
    },
    then: (a, b) => {
      if (patch) {
        const hit = rows();
        hit.forEach(r => Object.assign(r, patch));
        return Promise.resolve({ data: hit, error: null }).then(a, b);
      }
      return Promise.resolve({
        data: one ? rows()[0] || null : rows(),
        count: count ? rows().length : null,
        error: null,
      }).then(a, b);
    },
  };
  return q;
};
const rpc = {};
globalThis.__createClient = () => ({
  from,
  auth: { getUser: async () => ({ data: { user: { email: 'owner@test.local' } } }) },
  rpc: async (fn, a) => {
    if (rpc[fn]) return rpc[fn](a);
    if (fn === 'my_role') return { data: 'owner', error: null };
    if (fn === 'ai_reserve') {
      table('ai_spend').push({ id: table('ai_spend').length + 1, job: a.p_job, at: new Date().toISOString() });
      return { data: { ok: true, id: table('ai_spend').length }, error: null };
    }
    if (fn === 'ai_settle') return { data: null, error: null };
    if (fn === 'record_shipment_notice') {
      table('shipment_notices').push({ id: 1, source_id: a.p.source_id });
      return { data: { matched: 0 }, error: null };
    }
    return { data: null, error: { message: 'no such function' } };
  },
});
const ai = [];
let reply = () => ({});
globalThis.__Anthropic = class {
  constructor() {
    const create = async p => {
      ai.push(p);
      return { model: p.model, usage: {}, content: [{ type: 'text', text: JSON.stringify(reply(p)) }] };
    };
    this.messages = { create };
    this.beta = { messages: { create } };
  }
};
const ENV = {
  SUPABASE_URL: 'https://x.test',
  SUPABASE_ANON_KEY: 'a',
  SUPABASE_SERVICE_ROLE_KEY: 's',
  ANTHROPIC_API_KEY: 'k',
  ZOHO_CLIENT_ID: 'z',
  ZOHO_CLIENT_SECRET: 'z',
  ZOHO_REFRESH_TOKEN: 'z',
  ZOHO_ACCOUNT_ID: '1',
  RESEND_API_KEY: 'r',
  ORDER_FROM: 'orders@test.local',
};
let handler;
globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => (handler = f) };
let inbox = {}; // search words -> messages
let sent = null;
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (/oauth/.test(u)) return Response.json({ access_token: 't' });
  if (/messages\/search/.test(u)) return Response.json({ data: inbox[new URL(u).searchParams.get('searchKey')] || [] });
  if (/\/content$/.test(u)) return Response.json({ data: { content: '<p>Your package has shipped.</p>' } });
  if (/resend/.test(u)) sent = JSON.parse(o.body);
  return Response.json({});
};
async function load(name) {
  const src = fs
    .readFileSync(path.join(FN, name, 'index.ts'), 'utf8')
    .replace(/^import Anthropic from "npm:[^"]+";/m, 'const Anthropic = (globalThis as any).__Anthropic;')
    .replace(
      /^import \{ createClient \} from "npm:[^"]+";/m,
      'const createClient = (globalThis as any).__createClient;',
    )
    .replace(/from "(\.\.?\/[^"]+)"/g, (_, p) => `from "${pathToFileURL(path.join(FN, name, p)).href}"`);
  const f = path.join(TMP, name + '.mts');
  fs.writeFileSync(f, src);
  const mod = await import(pathToFileURL(f).href);
  const h = handler;
  const call = async (body, headers = {}) => {
    const r = await h(new Request('https://x.test/' + name, { method: 'POST', headers, body: JSON.stringify(body) }));
    return { status: r.status, j: await r.json() };
  };
  return { mod, call };
}
let id = 0;
const msg = (fromAddress, more) => ({
  messageId: 'm' + ++id,
  folderId: 'f',
  fromAddress,
  subject: 'Shipped',
  receivedTime: String(Date.now() - id * 1000),
  ...more,
});

const { mod, call } = await load('mailbox');
const tick = () => call({ action: 'tick' }, { 'x-sync-key': 'key' });
table('shopify_conn').push({ id: 1, cron_key: 'key' });

// ---------- 1. who sent it: the function and the app agree ----------
{
  const A = { state: () => ({}), homeHooks: [], register() {}, isoDay: () => '' };
  const ctx = vm.createContext({ window: { SSApp: A }, console });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'mailwatch.js'), 'utf8'), ctx);
  const app = ctx.window.SSMailWatch;
  const list = [
    ['updates@info.faire.com', 'faire.com', true],
    ['Faire <no-reply@faire.com>', 'faire.com', true],
    ['&quot;U.S. Bank&quot; &lt;alerts@notify.usbank.com&gt;', 'usbank.com', true],
    ['Alerts@USBank.com', 'usbank.com', true],
    ['alerts@usbank.com.other.test', 'usbank.com', false],
    ['alerts@notusbank.com', 'usbank.com', false],
    ['"alerts@usbank.com" <x@other.test>', 'usbank.com', false],
    ['<alerts@usbank.com> <x@other.test>', 'usbank.com', false],
    ['x@other.test, alerts@usbank.com', 'usbank.com', false],
    ['Other <x@other.test>, Bank <alerts@usbank.com>', 'usbank.com', false],
    ['x@other.test, Bank <alerts@usbank.com>', 'usbank.com', false],
    ['"Bank" <x@other.test>, "Bank" <alerts@usbank.com>', 'usbank.com', false],
    ['"Orders, Inc. (Books) <hello>" <orders@faire.com>', 'faire.com', true],
    ['info@faire.com <no-reply@faire.com>', 'faire.com', true],
    ['Penguin Random House, LLC <sdbatch@prh.com>', 'prh.com', true],
    // addresses a shop lends to its sellers and buyers
    ['Shop <abc@marketplace.amazon.com>', 'amazon.com', false],
    ['buyer <b1@members.ebay.com>', 'ebay.com', false],
    // and the shops' own longer addresses
    ['Amazon Business <auto-confirm@business.amazon.com>', 'amazon.com', true],
    ['eBay <ebay@reply.ebay.com>', 'ebay.com', true],
    ['usbank.com', 'usbank.com', false],
    ['', 'usbank.com', false],
    [null, 'usbank.com', false],
  ];
  const wrong = list.filter(([f, who, yes]) => mod.isFrom(f, who) !== yes || app.isFrom(f, who) !== yes);
  ok(
    !wrong.length,
    'the sender is the address itself, with longer addresses of the same company: ' + JSON.stringify(wrong),
  );
  ok(
    mod.isFrom('automated@airbnb.com', 'automated@airbnb.com') &&
      !mod.isFrom('guest@airbnb.com', 'automated@airbnb.com'),
    'a whole address on the list means only that address',
  );
}

// ---------- 2. what is kept ----------
{
  const good = ['a@usbank.com', 'b@mail.usbank.com', 'automated@airbnb.com'].map(f => msg(f));
  const bad = ['a@usbank.com.other.test', 'automated@airbnb.com.other.test', 'x@other.test'].map(f => msg(f));
  inbox = { 'sender:usbank.com': [good[0], bad[0], bad[2], good[1]], 'sender:automated@airbnb.com': [bad[1], good[2]] };
  const r = await call({ action: 'now' });
  ok(
    r.j.kept === 3 && db.order_mail.map(m => m.sender).join() === good.map(m => m.fromAddress).join(),
    'only mail from the senders on the list is kept',
  );
  table('vendor_mail_watch').push({ vendor_id: 'v1', domain: 'books.test' });
  inbox = { 'sender:books.test': [msg('ann@books.test'), msg('ann@books.test.other.test')] };
  await tick();
  ok((db.vendor_mail || []).length === 1, 'a supplier reply is filed only when it comes from that supplier');
}

// ---------- 3. each email is read by AI once ----------
{
  const key = 'sender:shipment-tracking@amazon.com';
  const ship = more => msg('shipment-tracking@amazon.com', more);
  const nothing = { vendor_name: 'Amazon', tracking: [], lines: [] };
  inbox = { [key]: [ship(), ship(), msg('shipment-tracking@amazon.com.other.test')] };
  reply = () => nothing;
  for (let i = 0; i < 3; i++) await tick();
  ok(ai.length === 2, 'nothing useful in it: read once, not every half hour (' + ai.length + ')');

  ai.length = 0;
  inbox = { [key]: [ship()] };
  reply = () => {
    throw new Error('overloaded');
  };
  for (let i = 0; i < 4; i++) await tick();
  ok(ai.length === 2, 'the call failed: one more try, then no more (' + ai.length + ')');

  ai.length = 0;
  inbox = { [key]: [ship()] };
  reply = () => ({ ...nothing, tracking: ['TBA000000000001'] });
  await tick();
  await tick();
  ok(ai.length === 1 && db.shipment_notices.length === 1, 'one with a tracking number is saved as before, once');

  // no money left this month: not counted as a try, so it is read when there is money again
  ai.length = 0;
  inbox = { [key]: [ship()] };
  rpc.ai_reserve = async () => ({ data: { ok: false, why: 'cap', left: 0 }, error: null });
  await tick();
  await tick();
  delete rpc.ai_reserve;
  reply = () => nothing;
  await tick();
  ok(ai.length === 1, 'an email that could not be read for lack of budget waits its turn');

  ai.length = 0;
  db.ai_spend = [];
  inbox = { [key]: Array.from({ length: 60 }, () => ship()) };
  for (let i = 0; i < 6; i++) await tick();
  ok(ai.length === 20, 'at most 20 a day (' + ai.length + ')');

  ai.length = 0;
  db.ai_spend = Array.from({ length: 10 }, () => ({ job: 'mailbox', at: new Date().toISOString() }));
  inbox = { [key]: Array.from({ length: 25 }, () => ship()) };
  const both = await Promise.all([tick(), tick()]);
  ok(
    ai.length === 10 && both.filter(r => r.j.skipped).length === 1,
    'two checks at the same moment: one reads, the day still ends at 20 (' + (10 + ai.length) + ')',
  );
  db.ai_spend = [];
  await tick();
  ok(ai.length === 20, 'and the next check has its turn again');
  const turn = db.ok_seen.find(r => r.ref === 'mailbox-turn') || {};
  turn.at = new Date(Date.now() - 6e4).toISOString();
  ok((await tick()).j.skipped, 'a check that is still going keeps its turn');
  turn.at = new Date(Date.now() - 11 * 6e4).toISOString();
  ok(!(await tick()).j.skipped, 'one that stopped halfway gives it up');
}

// ---------- 4. the emailed order file ----------
{
  const { call: send } = await load('send-order');
  const line = (title, note) => ({ item_key: '9780000000001', qty: 2, title, note, unit_cost: 5, availability: 'low' });
  rpc.list_orders = async () => ({
    data: [
      {
        id: 'o1',
        po_number: 'PO-1',
        vendor: { name: 'Books' },
        lines: [
          line('Plain, "quoted"', '=1+1'),
          line('Two', '+15550000000'),
          line('Three', '-12.50'),
          line('Four', '@x'),
        ],
      },
    ],
    error: null,
  });
  const r = await send({ po: 'o1', store: 'Test' });
  const csv = decodeURIComponent(escape(atob(sent.attachments[0].content))).split('\r\n');
  ok(
    r.j.ok && csv[1].endsWith(",'=1+1") && csv[2].endsWith(",'+15550000000") && csv[4].endsWith(",'@x"),
    'a note that starts like a formula stays text in the order file',
  );
  ok(
    csv[1].startsWith('9780000000001,2,"Plain, ""quoted""",PO-1,Low stock,5,') && csv[3].endsWith(',-12.50'),
    'numbers and everyday text are unchanged',
  );
  ok((await send(null)).status === 404, 'an empty request gets a plain answer');
}

fs.rmSync(TMP, { recursive: true, force: true });
if (fails) {
  console.log(fails + ' failed');
  process.exit(1);
}
console.log('Mailbox check passed.');
