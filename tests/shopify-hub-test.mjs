// Run as root: node --experimental-strip-types --no-warnings tests/shopify-hub-test.mjs   (Node 22+, Postgres 14+ server files)
// Two made-up shops and two made-up stores, end to end: tools/shopify-hub.mjs, the shopify-hub, shopify-link and pos-api
// functions, and the real database files, on three separate throwaway databases (hub, store A, store B). Shopify and
// Supabase's Management API are stand-ins on this machine; nothing online is touched.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process'; import { AsyncLocalStorage } from 'node:async_hooks'; import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
const VER = process.env.PGVER || fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0], BIN = `/usr/lib/postgresql/${VER}/bin`;
for (const f of ['pg_cron.control', 'pg_cron--1.0.sql', 'pg_net.control', 'pg_net--1.0.sql']) fs.copyFileSync(path.join(HERE, 'sql', f), `/usr/share/postgresql/${VER}/extension/${f}`);
const DIR = fs.mkdtempSync('/var/tmp/stube-hub.'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-'));
spawnSync('chown', ['postgres', DIR]);
const pg = (cmd, args, input) => { const r = spawnSync('runuser', ['-u', 'postgres', '--', cmd, ...args], { input, encoding: 'utf8', cwd: '/', maxBuffer: 1e8 }); if (r.status) throw new Error((r.stderr || r.stdout || '').split('\n').filter(l => /ERROR|error|FATAL/.test(l)).slice(0, 3).join(' ')); return r.stdout; };
const psql = (db, sql) => pg('psql', ['-h', DIR, '-p', '54332', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-q', '-X', '-A', '-t'], sql).trim();
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const HUB = 'h'.repeat(20), A = 'a'.repeat(20), B = 'b'.repeat(20), db = ref => 'db_' + ref, lit = v => v == null ? 'null' : "'" + String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''") + "'";

// ---------- a small stand-in for supabase-js that runs on the real databases ----------
const env = new AsyncLocalStorage();
const people = { 'owner-a': ['ann@maple.test', 'owner'], 'staff-a': ['sam@maple.test', 'staff'] };
function client(url, key, opt) {
  const ref = url.match(/https:\/\/(\w{20})/)[1], run = sql => { try { return { data: JSON.parse(psql(db(ref), sql) || 'null'), error: null }; } catch (e) { return { data: null, error: { message: e.message, code: /duplicate key/.test(e.message) ? '23505' : 'x' } }; } };
  const from = table => { const st = { w: [], op: 'select' };
    const cond = () => st.w.length ? ' where ' + st.w.join(' and ') : '';
    const go = () => {
      const T = `public.${table}`, all = q => `with q as (${q}) select coalesce(json_agg(q), '[]') from q`;
      let r;
      if (st.op === 'select') r = run(all(`select ${st.cols || '*'} from ${T}${cond()}${st.order || ''}${st.limit || ''}`));
      else if (st.op === 'delete') r = run(all(`delete from ${T}${cond()} returning *`));
      else { const cols = Object.keys(st.row).map(c => `"${c}"`).join(',');
        const src = `select ${cols} from json_populate_record(null::${T}, ${lit(JSON.stringify(st.row))})`;
        if (st.op === 'update') r = run(all(`update ${T} set (${cols}) = (${src})${cond()} returning *`).replace(/set \(("\w+")\) = \(/, 'set $1 = ('));
        else r = run(all(`insert into ${T} (${cols}) ${src}${st.op === 'upsert' ? ` on conflict (${st.key}) do update set ${Object.keys(st.row).map(c => `"${c}" = excluded."${c}"`).join(',')}` : ''} returning *`)); }
      if (st.count) r.count = (r.data || []).length;
      if (st.one && r.data) { r.data = r.data[0] ?? null; if (!r.data && st.one === 'must') r.error = { message: 'no rows' }; }
      return r; };
    const q = { select(c, o) { if (st.op === 'select') st.cols = c; st.count = o?.count; return q; }, order(c) { st.order = ` order by ${c}`; return q; }, limit(n) { st.limit = ` limit ${n}`; return q; },
      eq(k, v) { st.w.push(`${k} = ${lit(v)}`); return q; }, gt(k, v) { st.w.push(`${k} > ${lit(v)}`); return q; }, gte(k, v) { st.w.push(`${k} >= ${lit(v)}`); return q; }, ilike(k, v) { st.w.push(`${k} ilike ${lit(v)}`); return q; },
      is(k) { st.w.push(`${k} is null`); return q; }, in(k, v) { st.w.push(`${k} in (${v.map(lit)})`); return q; },
      or(x) { st.w.push('(' + x.split(',').map(t => { const [k, o, ...v] = t.split('.'); return o === 'is' ? `${k} is null` : `${k} ${o === 'lt' ? '<' : '='} ${lit(v.join('.'))}`; }).join(' or ') + ')'); return q; },
      insert(r) { st.op = 'insert'; st.row = r; return q; }, update(r) { st.op = 'update'; st.row = r; return q; }, delete() { st.op = 'delete'; return q; }, upsert(r) { st.op = 'upsert'; st.row = r; st.key = 'shop' in r && 'ref' in r ? 'shop' : 'id'; return q; },
      single() { st.one = 'must'; return q; }, maybeSingle() { st.one = 'may'; return q; }, then(y, n) { return Promise.resolve().then(go).then(y, n); } };
    return q; };
  const me = people[(opt?.global?.headers?.Authorization || '').replace('Bearer ', '')];
  return { from, auth: { getUser: async () => ({ data: { user: me ? { email: me[0] } : null } }) },
    rpc: async (fn, a = {}) => fn === 'my_role' ? { data: me ? me[1] : null } : run(`select to_json(x) from (select public.${fn}(${Object.entries(a).map(([k, v]) => `${k} => ${Array.isArray(v) ? `array[${v}]::bigint[]` : lit(v)}`)}) as x) t`.replace('to_json(x)', 'to_json(t.x)').replace(/select to_json\(t\.x\) from \(select public\.shopify_forget_shop\(\) as x\) t/, "with f as (select public.shopify_forget_shop()) select json_build_object('ok', count(*)) from f")) };
}
globalThis.__client = client;
fs.writeFileSync(path.join(TMP, 'sb.mjs'), 'export const createClient = (...a) => globalThis.__client(...a);');

// ---------- the functions, each project with its own secrets ----------
const conf = {}, fns = {}; let latest = null, down = new Set();
globalThis.Deno = { env: { get: k => ({ TOKEN_WAIT_MS: '20', ...conf[env.getStore()] })[k] }, serve: f => { latest = f; } };
fs.cpSync(path.join(ROOT, 'supabase/functions/_shared'), path.join(TMP, '_shared'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'package.json'), '{"type":"module"}');
for (const n of ['shopify-hub', 'shopify-link', 'pos-api', 'shopify-sync']) { fs.mkdirSync(path.join(TMP, n)); const f = path.join(TMP, n, 'index.ts');
  fs.writeFileSync(f, fs.readFileSync(path.join(ROOT, 'supabase/functions', n, 'index.ts'), 'utf8').replace('"npm:@supabase/supabase-js@2"', '"../sb.mjs"')); await import(pathToFileURL(f)); fns[n] = latest; }
const at = (ref, fn, req) => env.run(ref, () => fns[fn](req));

// ---------- Shopify: gives access that lasts an hour; each renewal ends the one before ----------
const APP = 'c'.repeat(32), SECRET = 'shpss_public_test', shops = {}, asked = []; let nth = 0;
const grant = s => { nth++; Object.assign(shops[s], { access: 'shpua_' + s[0] + nth, refresh: 'shprt_' + s[0] + nth }); return { access_token: shops[s].access, refresh_token: shops[s].refresh, expires_in: 3600, refresh_token_expires_in: 7776000, scope: 'read_products,read_inventory,read_orders,read_returns' }; };
const answer = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
const net = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url), store = u.host.match(/^(\w{20})\.supabase\.co$/);
  if (store) { if (down.has(store[1])) throw new Error('down'); return at(store[1], u.pathname.split('/')[3], new Request(url, o)); }
  if (/myshopify\.com$/.test(u.host)) {
    const s = shops[u.host]; if (!s) return answer({}, 404);
    if (u.pathname === '/admin/oauth/access_token') { const b = JSON.parse(o.body); asked.push(b);
      if (b.client_id !== APP || b.client_secret !== SECRET) return answer({ error: 'invalid_client' }, 401);
      if (b.grant_type === 'refresh_token') { await new Promise(r => setTimeout(r, 60)); return b.refresh_token === s.refresh ? answer(grant(u.host)) : answer({ error: 'invalid_request' }, 400); }
      return b.expiring === '1' && b.subject_token ? answer(grant(u.host)) : answer({ error: 'invalid_subject_token' }, 400); }
    if (o.headers['X-Shopify-Access-Token'] !== s.access) return answer({ errors: 'bad token' }, 401);
    if (/shop \{ id \}/.test(o.body)) return s.noId ? answer({ errors: 'later' }) : answer({ data: { shop: { id: 'gid://shopify/Shop/' + (Object.keys(shops).indexOf(u.host) + 1) } } });
    return answer({ data: { order: { name: s.order, createdAt: '2026-12-20T10:00:00Z', lineItems: { nodes: [] }, transactions: [], returns: { nodes: [] } } } });
  }
  return net(url, o);
};
const b64 = x => Buffer.from(x).toString('base64url');
const token = (shop, o = {}, secret = SECRET) => { const now = Math.floor(Date.now() / 1000), h = b64('{"alg":"HS256","typ":"JWT"}') + '.' + b64(JSON.stringify({ iss: `https://${shop}/admin`, dest: 'https://' + shop, aud: APP, sub: '42', exp: now + 60, nbf: now - 5, ...o })); return h + '.' + crypto.createHmac('sha256', secret).update(h).digest('base64url'); };
const post = async (ref, fn, pathname, body, headers) => { const r = await at(ref, fn, new Request(`https://${ref}.supabase.co/functions/v1/${fn}${pathname}`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { s: r.status, j: await r.json() }; };
const shop = (s, body, t = token(s)) => post(HUB, 'shopify-hub', '', body, { Authorization: 'Bearer ' + t });
let hookN = 0;
const hook = (topic, s, payload, o = {}) => { const raw = JSON.stringify(payload), id = o.id || 'wh-' + ++hookN;
  return post(HUB, 'shopify-hub', '/webhooks', raw, { 'x-shopify-topic': topic, 'x-shopify-shop-domain': s, 'x-shopify-webhook-id': id, 'x-shopify-triggered-at': o.at || new Date().toISOString(), 'x-shopify-hmac-sha256': o.sig || crypto.createHmac('sha256', SECRET).update(raw).digest('base64') }); };

// ---------- Supabase's Management API ----------
const api = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  const m = q.url.match(/^\/v1\/projects\/(\w{20})(\/.*)$/), body = b ? JSON.parse(b) : null, send = (c, o) => { s.writeHead(c, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(o)); };
  try {
    if (m[2] === '/database/query') return send(201, /^\s*select/i.test(body.query) ? JSON.parse(psql(db(m[1]), `select coalesce(json_agg(t), '[]') from (${body.query}) t`)) : (psql(db(m[1]), body.query), []));
    if (m[2] === '/secrets') { body.forEach(x => { conf[m[1]][x.name] = x.value; }); return send(201, {}); }
    send(404, {});
  } catch (e) { send(500, { message: e.message }); } }); });
const FILES = path.join(TMP, 'files'), STORES = path.join(TMP, 'stores');
for (const f of ['shopify-app/shared/hub.js', 'shopify-app/shopify.app.public.toml', 'app/shopify-store.html']) { fs.mkdirSync(path.dirname(path.join(FILES, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(FILES, f)); }
fs.mkdirSync(STORES); for (const [code, ref] of [['maple-42', A], ['cedar-7', B]]) fs.writeFileSync(path.join(STORES, code + '.json'), JSON.stringify({ code, url: `https://${ref}.supabase.co`, key: 'sb_publishable_x' }));
const tool = (...a) => new Promise(done => { const c = spawn('node', [path.join(ROOT, 'tools/shopify-hub.mjs'), ...a], { env: { PATH: process.env.PATH, HUB_FILES: FILES, STORES_DIR: STORES, SKIP_FUNCTIONS: '1', SUPABASE_API: 'http://127.0.0.1:' + api.address().port, SUPABASE_ACCESS_TOKEN: 't', HUB_SHOPIFY_CLIENT_SECRET: SECRET } }); let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('close', code => done({ code, o })); });

const file = f => fs.readFileSync(path.join(ROOT, 'supabase', f + '.sql'), 'utf8'), M = 'maple.myshopify.com', C = 'cedar.myshopify.com';
const conn = ref => JSON.parse(psql(db(ref), 'select row_to_json(c) from shopify_conn c')), count = (ref, sql) => +psql(db(ref), 'select count(*) from ' + sql);
try {
  pg(`${BIN}/initdb`, ['-D', DIR + '/data', '-A', 'trust', '-U', 'postgres']); pg(`${BIN}/pg_ctl`, ['-D', DIR + '/data', '-o', `-k ${DIR} -p 54332 -c listen_addresses=''`, '-l', DIR + '/log', '-w', 'start']);
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  for (const ref of [HUB, A, B]) { conf[ref] = { SUPABASE_URL: `https://${ref}.supabase.co`, SUPABASE_SERVICE_ROLE_KEY: 's', SUPABASE_ANON_KEY: 'a' }; psql('postgres', 'create database ' + db(ref)); psql(db(ref), 'create extension if not exists pgcrypto with schema public;' + fs.readFileSync(path.join(HERE, 'sql/stub-supabase.sql'), 'utf8')); }
  for (const [ref, name] of [[A, "Maple's Books"], [B, 'Cedar Cafe']]) { for (const f of ['setup', 'sync', 'private-areas', 'staff-safety', 'ask', 'morning-run', 'go-live-everything']) psql(db(ref), file(f)); psql(db(ref), `update rewards_program set store_name = ${lit(name)}`); }

  // ---------- setting up ----------
  const home = fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/https:\/\/([a-z0-9]{20})/)[1], setup = ['--setup', '--hub', HUB, '--client-id', APP, '--site', 'https://app.stube.test/app/'];
  ok((await shop(M, { action: 'hub-status' })).s === 503, 'before it is set up, the hub answers nobody');
  let r = await tool(...setup); ok(r.code === 0 && /Nothing was changed/.test(r.o) && !conf[HUB].HUB_SHOPIFY_CLIENT_ID, 'setup only looks, until --apply');
  r = await tool(...setup.map(x => x === HUB ? home : x), '--apply'); ok(r.code === 1 && /is a store/.test(r.o), 'the home store\'s live project is refused as the hub');
  r = await tool(...setup.map(x => x === HUB ? A : x), '--apply'); ok(r.code === 1, 'and so is any other store');
  r = await tool(...setup, '--apply'); ok(r.code === 0, 'hub set up' + (r.code ? ': ' + r.o : ''));
  const made = ['shopify-app/shared/hub.js', 'shopify-app/shopify.app.public.toml', 'app/shopify-store.html'].map(f => fs.readFileSync(path.join(FILES, f), 'utf8'));
  ok(made.every(x => x.includes(HUB) && !/(content|HUB|uri|url|client_id)[^\n]*SET-BY-SETUP/.test(x) && !x.includes(SECRET)) && made[1].includes(`client_id = "${APP}"`), 'the addresses are filled in, the secret is in none of the files');
  for (const c of ['maple-42', 'cedar-7']) { r = await tool('--store', c, '--apply'); ok(r.code === 0, c + ' may use the app' + (r.code ? ': ' + r.o : '')); }
  ok(conf[A].HUB_KEY.length === 64 && conf[A].HUB_KEY !== conf[B].HUB_KEY && !Object.values(conf[A]).includes(SECRET), 'each store has its own key, and never the app\'s secret');
  shops[M] = { order: '#MAPLE' }; shops[C] = { order: '#CEDAR' };

  // ---------- who gets in ----------
  ok((await shop(M, { action: 'hub-status' }, 'nope')).s === 401 && (await shop(M, { action: 'hub-status' }, token(M, {}, 'other'))).s === 401, 'no token, or one Shopify didn\'t sign: 401');
  ok((await shop(M, { action: 'hub-status' }, token(M, { aud: 'x' }))).s === 401 && (await shop(M, { action: 'hub-status' }, token(M, { exp: 1000 }))).s === 401, 'a token for another app, or an old one: 401');
  r = await shop(M, { action: 'stock', q: 'x' }); ok(r.s === 409 && r.j.error === 'not-linked', 'a shop with no store gets nothing');

  // ---------- linking ----------
  const code = who => post(A, 'shopify-link', '', { action: 'code' }, { Authorization: 'Bearer ' + who });
  ok((await code('')).s === 401 && (await code('staff-a')).s === 403, 'only a signed-in owner gets a connect code');
  let c1 = (await code('owner-a')).j.code; ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c1), 'the owner gets one');
  ok(!psql(db(HUB), 'select string_agg(c::text, \'\') from hub_codes c').includes(c1.replace('-', '')), 'the hub keeps only its fingerprint');
  const old = c1; c1 = (await code('owner-a')).j.code;
  r = await shop(M, { action: 'hub-link', code: old, yes: true }); ok(r.j.error === 'bad-code', 'a new code ends the one before');
  r = await shop(M, { action: 'hub-link', code: c1.toLowerCase() }); ok(r.j.confirm === "Maple's Books" && !conn(A).shop, 'the code first says whose store it is; nothing is linked yet');
  down.add(A); r = await shop(M, { action: 'hub-link', code: c1, yes: true }); down.delete(A);
  ok(r.j.error === 'store-down' && !(await shop(M, { action: 'hub-status' })).j.linked, 'store not answering: not half linked');
  c1 = (await code('owner-a')).j.code; r = await shop(M, { action: 'hub-link', code: c1, yes: true });
  ok(r.j.linked && r.j.code === 'maple-42' && conn(A).shop === M && conn(A).access_token === shops[M].access, 'linked: the store has its shop and its access' + (r.j.error ? ' ' + r.j.error : ''));
  ok(!conn(B).access_token && !new RegExp('shpua_|shprt_').test(pg('pg_dump', ['-h', DIR, '-p', '54332', '-U', 'postgres', '--data-only', db(HUB)])), 'the other store got nothing, and the hub kept no access');
  r = await shop(C, { action: 'hub-link', code: c1, yes: true }); ok(r.j.error === 'bad-code', 'a used code is dead');
  const c2 = (await code('owner-a')).j.code; r = await shop(C, { action: 'hub-link', code: c2, yes: true }); ok(r.j.error === 'store-taken' && conn(A).shop === M, 'a second shop can\'t take over a store that has one');
  for (let i = 0; i < 9; i++) r = await shop(C, { action: 'hub-link', code: 'WRONG' + i }); ok(r.s === 429, 'guessing codes is stopped');
  psql(db(HUB), 'delete from hub_tries');
  r = await post(HUB, 'shopify-hub', '/store', { action: 'code' }, { 'x-store': B, 'x-hub-key': conf[A].HUB_KEY }); ok(r.s === 401, 'one store\'s key doesn\'t work for another');
  const cb = (await post(HUB, 'shopify-hub', '/store', { action: 'code' }, { 'x-store': B, 'x-hub-key': conf[B].HUB_KEY })).j.code; r = await shop(C, { action: 'hub-link', code: cb, yes: true }); ok(r.j.linked && conn(B).shop === C, 'the second shop links to its own store');

  // ---------- each shop reaches only its own store ----------
  psql(db(A), `insert into shopify_variants (variant_id, product_title, price, available, barcode, status) values (1, 'Maple Atlas', 20, 3, '9780345539786', 'ACTIVE')`);
  psql(db(B), `insert into shopify_variants (variant_id, product_title, price, available, barcode, status) values (1, 'Cedar Mug', 9, 5, '9780345539786', 'ACTIVE')`);
  const stock = async s => (await shop(s, { action: 'stock', q: '9780345539786' })).j.items?.[0]?.title;
  ok(await stock(M) === 'Maple Atlas' && await stock(C) === 'Cedar Mug', 'the same button answers from each shop\'s own store');
  r = await shop(M, { action: 'save', req: { title: 'Dune', name: 'Pat', contact: '715-555-0199' } });
  ok(r.j.ok && /Dune/.test(psql(db(A), "select data from app_docs where key='wants'")) && !count(B, "app_docs where key='wants'"), 'an order taken at one shop is saved only in its store' + (r.j.error || ''));
  r = await post(A, 'pos-api', '', { action: 'stock', q: 'x1' }, { 'x-hub-key': 'x'.repeat(64), 'x-hub-shop': M }); ok(r.s === 401, 'pos-api refuses a made-up hub key');
  r = await post(A, 'pos-api', '', { action: 'stock', q: 'x1' }, { 'x-hub-key': conf[A].HUB_KEY, 'x-hub-shop': C }); ok(r.s === 403, 'and another shop\'s name, even with the right key');
  const order = s => shop(s, { action: 'order', id: '1' });
  ok((await order(M)).j.order?.name === '#MAPLE' && (await order(C)).j.order?.name === '#CEDAR', 'orders are read from the right shop with that store\'s access');

  // ---------- access that runs out ----------
  const soon = () => psql(db(A), "update shopify_conn set token_expires_at = now() + interval '1 minute'"), was = shops[M].access, n0 = asked.length; soon();
  const five = await Promise.all([1, 2, 3, 4, 5].map(() => order(M)));
  ok(five.every(x => x.j.order?.name === '#MAPLE') && asked.length === n0 + 1 && shops[M].access !== was && conn(A).access_token === shops[M].access, 'five calls at once as it runs out: renewed once, all five answered');
  soon(); shops[M].refresh = 'changed'; psql(db(A), "update shopify_conn set token_expires_at = now() - interval '1 minute'");
  r = await order(M); ok(r.j.error === 'not-connected' && /renew/.test(psql(db(A), 'select note from shopify_sync_log order by id desc limit 1')), 'Shopify refuses to renew: it says so instead of guessing');
  r = await shop(M, { action: 'hub-renew' }); ok(r.j.ok && (await order(M)).j.order, 'opening the app in Shopify puts it right');
  const n1 = asked.length; r = await shop(M, { action: 'hub-renew' }); ok(r.j.ok && asked.length === n1, 'access that works is left alone');
  psql(db(A), 'update shopify_conn set refreshing_at = now()'); r = await shop(M, { action: 'hub-renew', force: true });
  ok(r.j.error === 'busy' && asked.length === n1, 'new access is never fetched while the store is renewing the old one'); psql(db(A), 'update shopify_conn set refreshing_at = null');
  r = await shop(M, { action: 'hub-renew', force: true }); ok(r.j.ok && asked.length === n1 + 1 && psql(db(A), 'select refreshing_at is null from shopify_conn') === 't', 'one more permission allowed: new access, and the hold is over');
  r = await post(HUB, 'shopify-hub', '/store', { action: 'refresh', shop: C, refresh_token: 'x' }, { 'x-store': A, 'x-hub-key': conf[A].HUB_KEY }); ok(r.s === 409, 'a store can\'t renew another shop\'s access');

  // ---------- our own billing asks which shop a store linked ----------
  const bill = (code, key) => post(HUB, 'shopify-hub', '/billing', { code }, { 'x-billing-key': key }), BK = 'k'.repeat(40), idOf = s => 'gid://shopify/Shop/' + (Object.keys(shops).indexOf(s) + 1);
  ok((await bill('maple-42', '')).s === 503, 'billing is off until it has a key'); conf[HUB].HUB_BILLING_KEY = BK;
  ok((await bill('maple-42', 'x'.repeat(40))).s === 401 && (await bill('maple-42', conf[A].HUB_KEY)).s === 401, 'a wrong key, or a store\'s own key, gets nothing');
  r = await bill('maple-42', BK); ok(r.j.linked && r.j.shop === M && r.j.shop_id === idOf(M) && (await bill('cedar-7', BK)).j.shop_id === idOf(C), 'each store\'s own shop, with the id Shopify gave the hub');
  r = await bill('nobody', BK); ok(r.j.linked === false && !r.j.shop, 'a store that never linked: no shop');
  psql(db(HUB), `update hub_shops set shop_id = null where shop = '${M}'`); shops[M].noId = true; r = await shop(M, { action: 'hub-renew' }); ok(r.j.ok && (await bill('maple-42', BK)).j.shop_id === null, 'no id from Shopify: the store keeps working');
  shops[M].noId = false; await shop(M, { action: 'hub-renew' }); ok((await bill('maple-42', BK)).j.shop_id === idOf(M), 'and opening the page fetches it later');

  // ---------- privacy: asking what is held ----------
  const PAT = { id: 77, email: 'pat@x.test', phone: '+1 715 555 0199' };
  for (const ref of [A, B]) psql(db(ref), `insert into shopify_customers (id, name, email, phone) values (77, 'Pat Doe', 'Pat@x.test', '+17155550199'), (78, 'Lee Roe', 'lee@x.test', null);
    insert into shopify_orders (order_id, name, day, at, customer, customer_id, total) values (501, '#501', current_date, now(), 'Pat Doe', 77, 30), (502, '#502', current_date, now(), 'Lee Roe', 78, 12);
    insert into shopify_order_lines (line_id, order_id, day, at, title, qty, net) values (1, 501, current_date, now(), 'Atlas', 1, 30);
    insert into app_docs (key, data, version) values ('people', '{"staff":{"main":[{"id":"s1","n":"Pat Doe","email":"pat@x.test"}]},"customers":{"main":[{"id":"c1","n":"Pat Doe","email":"","phone":"(715) 555-0199","notes":"secret-note","orders":[{"id":"o1","item":"Food for Thought (9780345539786) for Tim","price":30}]},{"id":"c2","n":"Lee Roe","email":"lee@x.test"}]}}', 1),
      ('custmem', '{"main":{"cards":{"c1":{"notes":[{"t":"secret-note"}],"shopId":"77"},"c2":{"notes":[{"t":"lee-note"}]}}}}', 1);
    insert into ai_drafts (site, kind, note_text, cust_name, cust_contact) values ('main', 'note', 'secret-note draft', 'Pat Doe', '715 555-0199');
    update app_docs set data = data || '{"x":1}', version = 2 where key in ('people','custmem');`);
  const raw = { shop_id: 1, shop_domain: M, customer: PAT, orders_requested: [501], data_request: { id: 9 } };
  ok((await hook('customers/data_request', M, raw, { sig: 'AAAA' })).s === 401 && !count(HUB, 'hub_events'), 'a message Shopify didn\'t sign: 401, nothing kept');
  r = await hook('customers/data_request', M, raw, { id: 'd1' }); const held = psql(db(A), "select held::text from privacy_requests where id = 'd1'");
  ok(r.s === 200 && /Pat@x\.test/.test(held) && /#501/.test(held) && /secret-note/.test(held) && /Dune/.test(held) && !/Lee|lee-note|"s1"/.test(held), 'data request: everything on that customer is gathered for the owner, and nobody else');
  ok(psql(db(A), "select (due_at::date - got_at::date) from privacy_requests where id='d1'") === '30' && !count(B, 'privacy_requests'), 'with 30 days to answer, only in that shop\'s store');
  ok(!count(HUB, 'hub_events where payload is not null'), 'the hub erased its copy');
  await hook('customers/data_request', M, raw, { id: 'd1' }); ok(count(A, 'privacy_requests') === 1, 'the same message twice is done once');
  const as = (mail, sql) => `begin; select set_config('request.jwt.claims', '{"email":"${mail}","role":"authenticated"}', true); set local role authenticated; ${sql}; commit;`;
  psql(db(A), "insert into desk_members (email, role) values ('ann@maple.test', 'owner'), ('mo@maple.test', 'manager')");
  const last = s => s.split('\n').pop();
  ok(last(psql(db(A), as('mo@maple.test', 'select count(*) from privacy_requests'))) === '0' && last(psql(db(A), as('ann@maple.test', 'select count(*) from privacy_requests'))) === '1', 'the owner sees it, a manager doesn\'t');
  psql(db(A), as('ann@maple.test', "select privacy_done('d1')")); ok(psql(db(A), "select done_by, held is null, who is null from privacy_requests where id='d1'") === 'ann@maple.test|t|t', 'marked done: the gathered copy is deleted');

  // ---------- privacy: deleting a customer ----------
  down.add(A); r = await hook('customers/redact', M, { shop_domain: M, customer: PAT, orders_to_redact: [501] }, { id: 'e1' }); down.delete(A);
  ok(r.s === 200 && count(A, 'shopify_customers') === 2 && count(HUB, 'hub_events where done_at is null') === 1, 'store down: Shopify still hears yes, and the message waits');
  r = await tool('--status'); ok(r.code === 2 && /WAITING/.test(r.o) && /customers\/redact/.test(r.o) && !/pat@/i.test(r.o), 'the status check shows it, without the customer');
  ok((await post(HUB, 'shopify-hub', '/tick', {}, { 'x-tick-key': 'no' })).s === 401, 'the timer needs its key');
  r = await post(HUB, 'shopify-hub', '/tick', {}, { 'x-tick-key': psql(db(HUB), 'select key from hub_home') }); ok(r.j.done === 1, 'the timer hands it over later');
  const dump = ref => pg('pg_dump', ['-h', DIR, '-p', '54332', '-U', 'postgres', '--data-only', db(ref)]);
  const left = dump(A); ok(!/7155550199|555-0199|secret-note|for Tim/.test(left), 'erased everywhere, older saved copies included' + (left.match(/.{40}(7155550199|555-0199|secret-note|for Tim)/) || [''])[0]);
  ok(psql(db(A), 'select total, customer is null from shopify_orders where order_id=501') === '30|t' && /Food for Thought/.test(left) && /lee-note/.test(left) && /"n": "Pat Doe", "id": "s1"/.test(left), 'the sale stays without the name; other customers and staff records are untouched');
  ok(/secret-note/.test(dump(B)), 'the other store, with the same customer, is untouched');

  // ---------- removing the app ----------
  const long = new Date(Date.now() - 9e7).toISOString();
  await hook('app/uninstalled', M, {}, { at: long }); ok(conn(A).access_token, 'a late "removed" message from before the link changes nothing');
  await hook('app/uninstalled', M, {}); ok(!conn(A).access_token && conn(A).shop === M && (await shop(M, { action: 'stock', q: 'xx' })).j.error === 'not-linked', 'app removed: access gone at once, buttons stop');
  r = await shop(M, { action: 'hub-status' }); ok(!r.j.linked && r.j.again === "Maple's Books", 'installed again: it remembers the store'); r = await bill('maple-42', BK); ok(r.j.linked === false && r.j.shop === M && r.j.shop_id === idOf(M), 'removed, but paid days can run on: billing still sees which shop it was');
  r = await shop(M, { action: 'hub-link', yes: true }); ok(r.j.linked && conn(A).access_token, 'one tap, no new code');
  await hook('shop/redact', M, { shop_domain: M }); ok(count(A, 'shopify_customers') === 1 && conn(A).access_token, 'the 48-hour delete doesn\'t wipe a shop that came back');
  await shop(M, { action: 'save', req: { title: 'Emma', name: 'Kim', contact: 'kim@x.test' } });
  await hook('app/uninstalled', M, {}); await hook('shop/redact', M, { shop_domain: M });
  ok(['shopify_customers', 'shopify_orders', 'shopify_order_lines', 'shopify_variants'].every(t => !count(A, t)) && !conn(A).shop && !/kim@x/.test(dump(A)), 'removed for good: everything from Shopify is deleted');
  ok(/Lee Roe/.test(psql(db(A), "select data from app_docs where key='people'")) && /Emma/.test(psql(db(A), "select data from app_docs where key='wants'")), 'the store keeps its own records');
  ok(count(B, 'shopify_customers') === 2 && await stock(C) === 'Cedar Mug', 'the other store never noticed');
  const c3 = (await code('owner-a')).j.code; shops['new.myshopify.com'] = { order: '#NEW' }; r = await shop('new.myshopify.com', { action: 'hub-link', code: c3, yes: true }); ok(r.j.linked && conn(A).shop === 'new.myshopify.com', 'after that, a different shop can use the store');
  ok((await hook('customers/redact', 'ghost.myshopify.com', { customer: PAT })).s === 200 && !count(HUB, 'hub_events where done_at is null'), 'a shop we never served: answered, nothing held');
  psql(db(HUB), `update hub_stores set stopped = true where ref = '${B}'`); ok((await shop(C, { action: 'stock', q: 'xx' })).j.error === 'not-linked', 'a stopped store is cut off');
} catch (e) { ok(false, 'stopped: ' + e.stack); }
finally { api.close(); try { pg(`${BIN}/pg_ctl`, ['-D', DIR + '/data', '-m', 'immediate', 'stop']); } catch { /* not started */ } fs.rmSync(DIR, { recursive: true, force: true }); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
