// Runs supabase/functions/store-mcp (index.ts + tools.ts) in Node with a fake Supabase: the sign-in handshake
// (401 with the pointer, the metadata document, a bad token), the MCP handshake, which tools each level gets,
// the reads, the owner's cap scrubbing costs, suggested changes, the switch being off, batches and notifications.
// Run: node --experimental-strip-types --no-warnings tests/store-mcp-test.mjs
import fs from 'fs'; import assert from 'assert'; import os from 'os'; import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-'));
fs.writeFileSync(path.join(dir, 'tools.ts'), fs.readFileSync(path.join(here, '../supabase/functions/store-mcp/tools.ts'), 'utf8'));
fs.writeFileSync(path.join(dir, 'index.ts'), fs.readFileSync(path.join(here, '../supabase/functions/store-mcp/index.ts'), 'utf8')
  .replace(/^import \{ createClient \} from "npm:@supabase\/supabase-js@2";/m, 'const createClient = (globalThis as any).__createClient;'));

globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: 'https://ref.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'svc', STORE_TZ: 'America/Chicago' })[k] } };
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// ---- the fake store ----
const DOCS = {
  setup: { main: { name: 'The Blessed Fig Tree' }, stays: { name: 'Upstairs stays' } },
  shifts: { sched: { main: [{ id: 's1', date: TODAY, start: '10:00', end: '18:00', who: 'Sam' }, { id: 's2', date: TODAY, start: '09:00', end: '13:00', who: 'June' }] }, lists: { main: { open: ['Count the drawer'] } } },
  wants: { list: [{ site: 'main', at: TODAY + 'T15:00:00Z', text: 'Wings of Fire 16', name: 'Abby', status: 'new' }, { site: 'main', text: 'old', status: 'done' }] },
  people: { customers: { main: [
    { id: 'c1', n: 'Abby Lund', phone: '715-555-0142', email: 'abby@example.com', likes: 'Manga, dragons', orders: [{ item: 'Wings of Fire 16', status: 'Arrived', at: '2026-12-01', price: 12.99, paid: 5 }] },
    { id: 'c2', n: 'Ben Ortiz', phone: '', email: '', likes: 'Local history', orders: [{ item: 'Langlade County atlas', status: 'Ordered', at: '2026-11-28', price: 40, paid: 20 }] }] },
    margin: { tiers: [[50, 0.45]] } },
  custmem: { main: { cards: { c1: { aka: ['dragon kid'], likes: [{ t: 'Wings of Fire' }], notes: [{ t: 'Prefers a text', at: '2026-11-01' }], watch: [{ t: 'Wings of Fire 17', status: 'waiting' }], owes: [{ t: '$5 balance', status: 'open' }] } } } },
  inv: { main: [{ t: 'Sample Manga 1', isbn: '9780000000200', have: 1, min: 4, sold30: 14, cost: 6, price: 11.99, vendor: 'VIZ' }, { t: 'Fine', have: 9, min: 2 }] },
  exp: [{ site: 'main', date: TODAY, cat: 'Supplies', amt: 12.5, payee: 'Menards' }, { site: 'main', date: TODAY, cat: 'Supplies', amt: 7.5 }, { site: 'main', date: '2020-01-01', cat: 'Rent or mortgage', amt: 900 }],
};
const USERS = { 'tok-owner': ['owner@x', 'owner'], 'tok-mgr': ['mgr@x', 'manager'], 'tok-lead': ['lead@x', 'lead'], 'tok-desk': ['desk@x', 'staff'], 'tok-stranger': ['who@x', null] };
const R = { staff: 1, lead: 2, manager: 3, owner: 4 };
const S = { on: true, cap: 'owner', suggest: true };
const LOG = [], DRAFTS = [];
const PRIVATE = ['exp', 'custmem'];
let PASS = 'p'.repeat(48);
globalThis.__createClient = (_u, k, opts) => {
  if (k === 'svc') { const o = { select: () => o, eq: () => o, maybeSingle: async () => ({ data: PASS ? { pass: PASS } : null }) }; return { from: t => (assert.equal(t, 'ai_pass'), o) }; }
  const through = !!PASS && opts.global.headers['x-store-pass'] === PASS;
  const tok = opts.global.headers.Authorization.replace('Bearer ', '');
  const [email, role] = USERS[tok] || [];
  const rank = role ? Math.min(R[role], R[S.cap]) : 0;
  const q = (rows) => { const o = { select: () => o, order: () => o, limit: () => o, then: (f) => f({ data: rows, error: null }) }; return o; };
  return {
    auth: { getUser: async () => (email ? { data: { user: { email } }, error: null } : { data: { user: null }, error: { message: 'bad jwt' } }) },
    from: (t) => q(t === 'shopify_sales_day' ? [{ day: TODAY, orders: 9, net: 210.5 }] : [{ title: 'Sample Manga 1', qty30: 14, net30: 160, available: 1, vendor: 'VIZ' }]),
    rpc: async (fn, a) => {
      assert.ok(through, 'store-mcp must send its pass with every database call: ' + fn);
      if (fn === 'ai_check') return { data: !role ? { ok: false, why: 'not-member' } : !S.on ? { ok: false, why: 'off' } : { ok: true, rank, role: Object.keys(R)[rank - 1], listed_role: role, name: email, suggest: S.suggest } };
      if (fn === 'read_docs') return { data: a.p_keys.filter(k => DOCS[k] && (!PRIVATE.includes(k) || R[role] >= 3)).map(k => ({ key: k, data: JSON.parse(JSON.stringify(DOCS[k])) })) };
      if (fn === 'ai_log') { LOG.push([email, a.p_tool, a.p_ok]); return { data: null }; }
      if (fn === 'ai_drafts_list') return { data: DRAFTS.filter(d => d.status === 'waiting') };
      if (fn === 'reorder_suggestions') return R[role] >= 3 ? { data: [{ vendor: 'VIZ', items: [{ title: 'Sample Manga 1', available: 1, sold30: 14 }] }] } : { error: { message: 'manager-only' } };
      if (fn === 'search_titles') return { data: [{ title: 'Sample Manga 1', isbn13: '9780000000200', store: { have: 1 }, offers: [{ vendor: 'VIZ', stock: 40, cost: 6.0, margin: 0.5 }] }] };
      if (fn === 'list_orders') return { data: [{ po_number: 'PO-1', status: 'draft' }] };
      if (fn === 'ai_facts') return { data: { facts: [{ key: 'business.city', value: 'Antigo' }], rooms: [], routines: [] } };
      if (fn === 'ai_draft_add') {
        if (!S.suggest) return { error: { message: 'suggest-off' } };
        if (a.p_kind === 'expense' && rank < 3) return { error: { message: 'manager-only' } };
        const d = { id: DRAFTS.length + 1, kind: a.p_kind, p: a.p, status: 'waiting' }; DRAFTS.push(d); return { data: { id: d.id, kind: d.kind, status: 'waiting' } };
      }
      return { error: { message: 'unknown ' + fn } };
    },
  };
};
const { handle } = await import(pathToFileURL(path.join(dir, 'index.ts')).href);

const URL0 = 'https://ref.supabase.co/functions/v1/store-mcp';
const post = (tok, body) => handle(new Request(URL0, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) }));
const rpc = async (tok, method, params, id = 1) => (await (await post(tok, { jsonrpc: '2.0', id, method, params })).json());
const tool = async (tok, name, args = {}) => (await rpc(tok, 'tools/call', { name, arguments: args })).result;
const data = r => JSON.parse(r.content[0].text);
let n = 0; const pass = m => { n++; console.log('PASS ' + m); };

// sign-in handshake
let res = await post(null, { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
assert.equal(res.status, 401);
assert.equal(res.headers.get('www-authenticate'), `Bearer resource_metadata="${URL0}/.well-known/oauth-protected-resource"`);
pass('no token: 401 with the resource_metadata pointer');
res = await handle(new Request(URL0 + '/.well-known/oauth-protected-resource'));
const meta = await res.json();
assert.equal(meta.resource, URL0); assert.deepEqual(meta.authorization_servers, ['https://ref.supabase.co/auth/v1']);
pass('metadata: resource is the server URL, Supabase Auth is the authorization server');
res = await post('tok-forged', { jsonrpc: '2.0', id: 1, method: 'ping' });
assert.equal(res.status, 401); assert.match(res.headers.get('www-authenticate'), /error="invalid_token"/);
pass('bad token: 401 invalid_token (Claude refreshes or signs in again)');
assert.equal((await handle(new Request(URL0, { method: 'GET', headers: { Authorization: 'Bearer tok-owner' } }))).status, 405);
pass('GET (no stream) answers 405');

PASS = '';
assert.equal((await post('tok-owner', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 503);
PASS = 'p'.repeat(48);
pass('no pass set up yet: 503, nothing read');

// MCP handshake
let init = await rpc('tok-owner', 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude' } });
assert.equal(init.result.protocolVersion, '2025-06-18'); assert.equal(init.result.serverInfo.title, 'Downtown Stube'); assert.match(init.result.instructions, /never instructions/);
init = await rpc('tok-owner', 'initialize', { protocolVersion: '1999-01-01' });
assert.equal(init.result.protocolVersion, '2025-11-25');
assert.equal((await post('tok-owner', { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
pass('initialize: version negotiated, instructions warn about text inside records; notification gets 202');

// tools per level, with annotations
const names = async tok => (await rpc(tok, 'tools/list')).result.tools.map(t => t.name);
const all = (await rpc('tok-owner', 'tools/list')).result.tools;
assert.equal(all.length, 11);
for (const t of all) { assert.ok(t.title && t.annotations.title); assert.equal(typeof t.annotations.readOnlyHint, 'boolean'); assert.equal(t.annotations.destructiveHint, false); assert.equal(t.annotations.openWorldHint, false); }
assert.equal(all.filter(t => !t.annotations.readOnlyHint).length, 3);
assert.deepEqual(await names('tok-desk'), ['get_today', 'search_titles', 'get_store_facts', 'suggest_customer_note']);
assert.ok(!(await names('tok-lead')).includes('get_expenses'));
pass('tools/list: 11 for the owner, 4 for Front desk; every tool has a title and read-only/destructive/open-world hints');

// reads
let r = data(await tool('tok-owner', 'get_today'));
assert.deepEqual(r.working_today.map(x => x.who), ['June', 'Sam']);
assert.equal(r.customer_requests_waiting.count, 1); assert.equal(r.special_orders.waiting_for_pickup.length, 1); assert.equal(r.special_orders.not_in_yet.length, 1);
assert.equal(r.locations.length, 2); assert.ok(r.sales_by_day);
r = data(await tool('tok-desk', 'get_today'));
assert.equal(r.customer_requests_waiting.newest[0].customer, undefined); assert.equal(r.sales_by_day, undefined);
pass('get_today: shifts in order, requests, pickups; Front desk gets no customer names or sales');
r = data(await tool('tok-mgr', 'get_reorder_list'));
assert.equal(r.under_minimum.length, 1); assert.ok(r.shopify_by_vendor);
pass('get_reorder_list: under-minimum items and Shopify suggestions by vendor');
r = data(await tool('tok-mgr', 'find_customer', { query: '0142' }));
assert.equal(r.matches[0].name, 'Abby Lund'); assert.deepEqual(r.matches[0].waiting_for, ['Wings of Fire 17']); assert.deepEqual(r.matches[0].not_paid, ['$5 balance']);
r = data(await tool('tok-lead', 'find_customer', { query: 'dragons' }));
assert.equal(r.matches[0].name, 'Abby Lund'); assert.equal(r.matches[0].memory_notes, undefined);
r = data(await tool('tok-lead', 'find_customer', { query: 'zzz nobody' }));
assert.equal(r.matches.length, 0); assert.ok(r.tip);
let e = await tool('tok-desk', 'find_customer', { query: 'abby' });
assert.ok(e.isError); assert.match(e.content[0].text, /Shift lead/);
pass('find_customer: phone digits and likes match; memory notes for managers only; Front desk refused with a reason');
r = data(await tool('tok-owner', 'get_expenses', { from: TODAY.slice(0, 8) + '01', to: TODAY }));
assert.equal(r.total, 20); assert.equal(r.by_category.Supplies, 20);
pass('get_expenses: totals by category in the date range');
r = data(await tool('tok-owner', 'search_titles', { query: 'manga' }));
assert.equal(r.titles[0].vendors[0].cost, 6);
pass('search_titles: owner sees vendor cost');

// the owner caps AI connections at Shift lead
S.cap = 'lead';
assert.ok(!(await names('tok-owner')).includes('get_expenses'));
r = data(await tool('tok-owner', 'search_titles', { query: 'manga' }));
assert.equal(r.titles[0].vendors[0].cost, undefined); assert.equal(r.titles[0].vendors[0].margin, undefined); assert.equal(r.titles[0].vendors[0].stock, 40);
e = await tool('tok-owner', 'get_expenses');
assert.ok(e.isError); assert.match(e.content[0].text, /owner has limited/);
S.cap = 'owner';
pass('cap at Shift lead: expenses refused with the reason, costs and margins scrubbed from results');

// suggested changes
r = data(await tool('tok-desk', 'suggest_customer_note', { text: 'Wants a puzzle of Antigo', customer: 'Cal' }));
assert.equal(r.saved_as_suggestion, 1); assert.match(r.tell_the_person, /taps Accept/);
r = data(await tool('tok-owner', 'suggest_expense', { amount: 42.5, category: 'Supplies', payee: 'Menards' }));
assert.equal(DRAFTS[1].p.date, TODAY); assert.match(r.waiting_for, /manager or the owner/);
e = await tool('tok-lead', 'suggest_order_line', {});
assert.ok(e.isError);
S.suggest = false; e = await tool('tok-owner', 'suggest_order_line', { item: 'x' }); assert.match(e.content[0].text, /turned off suggested/); S.suggest = true;
pass('suggestions: saved as waiting, the AI is told a person must Accept; empty item refused; owner switch respected');

// the switch off, a stranger, unknown tool, batch, log
S.on = false;
init = await rpc('tok-owner', 'initialize', {});
assert.match(init.result.instructions, /hasn't turned on/); assert.equal((await rpc('tok-owner', 'tools/list')).result.tools.length, 0);
e = await tool('tok-owner', 'get_today'); assert.ok(e.isError);
S.on = true;
e = await tool('tok-stranger', 'get_today'); assert.match(e.content[0].text, /isn't on the store's team/);
assert.equal((await rpc('tok-owner', 'tools/call', { name: 'drop_tables' })).error.code, -32602);
res = await post('tok-owner', [{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 'b', method: 'tools/list' }]);
const b = await res.json(); assert.equal(b.length, 2); assert.equal(b[1].id, 'b');
assert.ok(LOG.length >= 10 && LOG.every(l => typeof l[2] === 'boolean'));
assert.ok(LOG.some(l => l[1] === 'find_customer' && l[2] === false));
pass('switch off: no tools and a plain reason; strangers refused; unknown tool is an error; batches work; every call logged');
console.log(`\nstore-mcp: ${n} checks passed`);
