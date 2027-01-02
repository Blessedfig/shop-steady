// A whole new store, from nothing, for one tester (Jan 1 2027). Nothing online is touched and no money moves:
//   - the store's database is made by the real tools/new-store.mjs, talking to a stand-in for Supabase on this machine
//   - sign-in emails land in a pretend mailbox, with working links and codes
//   - the store's server functions are the real files in supabase/functions, run here with no outside keys
//   - paying goes to pretend Stripe pages (only if this copy of the app has supabase/functions/billing)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawnSync, spawn } = require('child_process'), { AsyncLocalStorage } = require('async_hooks'), { createRequire } = require('module'), { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '../..'), MODS = process.env.NS_MODULES || '/tmp/nsmod/node_modules';
process.env.PG_MODULE = process.env.PG_MODULE || path.join(MODS, 'pg');
const SITE = 'https://shop.test/shop-steady/', APP = SITE + 'app/', DAY = 86400000;
const HOME_REF = 'hhhhhhhhhhhhhhhhhhhh', HOME = `https://${HOME_REF}.supabase.co`;
const wait = ms => new Promise(r => setTimeout(r, ms));
const PSQL = ['-h', '/var/tmp/stube-live', '-p', '54330', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-X', '-A', '-t'];
function psql(db, sql){ const r = spawnSync('runuser', ['-u', 'postgres', '--', 'psql', ...PSQL, '-d', db], {input:sql, encoding:'utf8', cwd:'/', maxBuffer:1e8});
  if (r.status) throw new Error((r.stderr || '').split('\n').filter(l => /ERROR|FATAL/.test(l)).slice(0, 3).join(' ') || r.stderr); return r.stdout.trim(); }
function bridge(ref, db){ const f = require.resolve('../data-safety/bridge.js'); delete require.cache[f]; process.env.BRIDGE_REF = ref; process.env.PGDATABASE = db; return require(f); }
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const SERVICE_KEY = b64({alg:'HS256', typ:'JWT'}) + '.' + b64({role:'service_role'}) + '.sig';
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');

// The clock: a tester can jump ahead some days. This program and the browsers move together (the database doesn't).
const RealDate = Date; let ahead = 0;
global.Date = class extends RealDate { constructor(...a){ super(...(a.length ? a : [RealDate.now() + ahead])); } static now(){ return RealDate.now() + ahead; } };

async function make({id, code, name, owner, out, pay = true, ai = false}){
  const W = {code, mail:[], log:[], out, site:SITE, app:APP, set ahead(ms){ ahead = ms; for (const d of [db, hasPay && homeDb]) if (d) psql(d, `update public.ns_clock set ahead = '${Math.round(ms)} milliseconds'`); }, get ahead(){ return ahead; }};
  const ref = (id.replace(/[^a-z0-9]/g, '') + 'x'.repeat(20)).slice(0, 20), db = 'ns_' + id.replace(/\W/g, '_'), homeDb = db + '_home', STORES = path.join(out, 'stores');
  fs.rmSync(STORES, {recursive:true, force:true}); fs.mkdirSync(STORES, {recursive:true});
  const fresh = d => { psql('postgres', `drop database if exists ${d} with (force)`); psql('postgres', `create database ${d} template template0`);
    psql(d, 'create extension if not exists pgcrypto with schema public;' + fs.readFileSync(path.join(ROOT, 'tests/sql/stub-supabase.sql'), 'utf8') + CLOCK); };
  // Testers jump ahead in time. In this copy the database files read the time from ns_now(), which jumps with them.
  const CLOCK = `create table public.ns_clock (ahead interval not null); insert into public.ns_clock values ('0'); revoke all on public.ns_clock from public, anon, authenticated;
    create function public.ns_now() returns timestamptz language sql stable security definer set search_path = '' as $$ select pg_catalog.now() + (select ahead from public.ns_clock) $$; grant execute on function public.ns_now() to public;`;
  const movable = q => q.replace(/(?<![\w.])now\(\)|(?<![\w.])(?:clock_timestamp|statement_timestamp)\(\)/gi, 'public.ns_now()').replace(/(?<![\w.'])current_date(?![\w'])/gi, '(public.ns_now()::date)');
  let auth = {}, secrets = [];
  // ---------- the stand-in for Supabase's management calls, used by new-store.mjs ----------
  const api = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', async () => {
    const u = new URL(q.url, 'http://x'), body = b ? JSON.parse(b) : null, p = u.pathname.replace(/^\/v1\/projects\/[a-z0-9]{20}/, '');
    const send = (c, o) => { s.writeHead(c, {'Content-Type':'application/json'}); s.end(JSON.stringify(o)); };
    try {
      if (q.method === 'POST' && u.pathname === '/v1/projects'){ fresh(db); return send(201, {ref}); }
      if (p === '/health') return send(200, [{name:'db', status:'ACTIVE_HEALTHY'}]);
      if (p === '/database/query') return send(201, /^\s*select/i.test(body.query) ? JSON.parse(psql(db, `select coalesce(json_agg(t), '[]') from (${body.query}) t`)) : (psql(db, movable(body.query)), []));
      if (p === '/config/auth'){ auth = body; return send(200, {}); }
      if (p === '/secrets'){ secrets = body; return send(201, {}); }
      if (p === '/api-keys') return send(200, [{type:'publishable', api_key:'sb_publishable_test_' + ref}, {type:'secret', api_key:SERVICE_KEY}]);
      if (u.pathname === '/auth/v1/invite'){ await userFor(body.email, true); invite(body.email, u.searchParams.get('redirect_to')); return send(200, {}); }
      send(404, {message:'no such call ' + p});
    } catch(e){ send(500, {message:e.message}); } }); });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + api.address().port;

  // ---------- sign-in and emails ----------
  let B = null; const pass = {}, been = new Set(), codes = []; // codes = {email, token, hash, at, type}
  async function userFor(email, add){ email = email.toLowerCase();
    const r = psql(db, `select id from auth.users where email = '${email.replace(/'/g, "''")}'`);
    let uid = r; if (!uid && add){ uid = crypto.randomUUID(); psql(db, `insert into auth.users(id, email) values ('${uid}', '${email.replace(/'/g, "''")}')`); }
    if (uid && B) B.USERS[email] = uid; return uid; }
  const okRedirect = to => to && to.startsWith(APP) ? to : auth.site_url || APP;
  function newCode(email, type, to){ const c = {email, type, token:String(crypto.randomInt(100000, 999999)), hash:crypto.randomBytes(14).toString('hex'), at:Date.now()}; codes.push(c);
    c.link = `https://${ref}.supabase.co/auth/v1/verify?token=${c.hash}&type=${type}&redirect_to=${encodeURIComponent(okRedirect(to))}`; return c; }
  function post(to, subject, html){ W.mail.push({to, subject, html, at:new Date().toISOString(), links:[...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]*)/g)].map(m => ({url:m[1].replace(/&amp;/g, '&'), text:m[2]}))}); }
  const fill = (t, c) => t.replace(/\{\{ if \.Data\.invited_by \}\}(.*?)\{\{ else \}\}(.*?)\{\{ end \}\}/g, (m, a, b) => c.by ? a : b).replace(/\{\{ \.Data\.invited_by \}\}/g, () => c.by).replace(/\{\{ \.Token \}\}/g, c.token).replace(/\{\{ \.ConfirmationURL \}\}/g, c.link);
  function invite(email, to, by){ const c = Object.assign(newCode(email.toLowerCase(), 'invite', to), {by}); post(email, auth.mailer_subjects_invite || 'You have been invited', fill(auth.mailer_templates_invite_content || '<a href="{{ .ConfirmationURL }}">Accept the invite</a>', c)); }
  const session = email => B.session(email);
  async function authCall(route){
    const req = route.request(), u = new URL(req.url()), p = u.pathname.replace('/auth/v1', ''), m = req.method();
    const cors = {'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'*'};
    const j = (o, s = 200) => route.fulfill({status:s, contentType:'application/json', headers:cors, body:JSON.stringify(o)});
    if (m === 'OPTIONS') return route.fulfill({status:200, headers:cors});
    let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch(e){}
    if (p === '/otp'){ const e = String(b.email || '').toLowerCase(); if (!await userFor(e)) return j({code:422, error_code:'otp_disabled', msg:'Signups not allowed for otp'}, 422);
      const last = codes.filter(c => c.email === e && c.type === 'magiclink').pop(); if (last && Date.now() - last.at < 60000) return j({code:429, error_code:'over_email_send_rate_limit', msg:'For security purposes, you can only request this after ' + Math.ceil(60 - (Date.now() - last.at) / 1000) + ' seconds.'}, 429);
      const c = newCode(e, 'magiclink', u.searchParams.get('redirect_to')); post(e, auth.mailer_subjects_magic_link || 'Your Magic Link', fill(auth.mailer_templates_magic_link_content || '<a href="{{ .ConfirmationURL }}">Log in</a>', c)); return j({}); }
    if (p === '/verify' && m === 'GET'){ const c = codes.find(x => x.hash === u.searchParams.get('token')), to = okRedirect(u.searchParams.get('redirect_to')).split('#')[0];
      const good = c && !c.used && Date.now() - c.at < DAY; if (good){ c.used = true; been.add(c.email); }
      const s = good ? session(c.email) : null, frag = good ? `access_token=${s.access_token}&expires_at=${s.expires_at}&expires_in=3600&refresh_token=${encodeURIComponent(s.refresh_token)}&token_type=bearer&type=${c.type}` : 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
      return route.fulfill({status:200, contentType:'text/html', body:`<script>location.replace(${JSON.stringify(to + '#' + frag)})</script>`}); }
    if (p === '/verify'){ const c = codes.filter(x => x.email === String(b.email || '').toLowerCase() && !x.used && Date.now() - x.at < 3600000).pop(); if (!c || c.token !== b.token) return j({code:403, error_code:'otp_expired', msg:'Token has expired or is invalid'}, 403); c.used = true; been.add(c.email); return j(session(c.email)); }
    if (p === '/token' && u.searchParams.get('grant_type') === 'password'){ const e = String(b.email || '').toLowerCase(); return await userFor(e) && pass[e] && pass[e] === b.password ? j(session(e)) : j({code:400, error_code:'invalid_credentials', msg:'Invalid login credentials'}, 400); }
    if (p === '/user' && m === 'PUT' && b.password){ let e = null; try { e = JSON.parse(Buffer.from(req.headers().authorization.split('.')[1], 'base64url')).email; } catch(x){} if (!e) return j({msg:'no'}, 401); pass[e] = b.password; }
    if (p === '/invite'){ if (been.has(b.email.toLowerCase())) return j({code:422, error_code:'email_exists', msg:'A user with this email address has already been registered'}, 422); await userFor(b.email, true); invite(b.email, u.searchParams.get('redirect_to'), (b.data || {}).invited_by); return j({id:B.USERS[b.email.toLowerCase()], email:b.email}); }
    return B.handle(route);
  }

  // ---------- pretend Stripe ----------
  const S = W.stripe = {customers:[], subs:[], sessions:[], n:0, cardBad:false}, secs = () => Math.floor(Date.now() / 1000), hasPay = pay && fs.existsSync(path.join(ROOT, 'supabase/functions/billing/index.ts'));
  const PRICE = {id:'price_1', object:'price', lookup_key:'stube_store_monthly', product:'stube_store', unit_amount:7900, currency:'usd'}, AI = {id:'price_ai', object:'price', lookup_key:'stube_ai_monthly', product:'stube_ai', unit_amount:1000, currency:'usd'};
  const list = data => ({object:'list', data, has_more:false});
  const parse = s => { const o = {}; for (const [k, v] of new URLSearchParams(s)){ const p = k.split(/[[\]]+/).filter(Boolean); let c = o; p.slice(0, -1).forEach(x => c = c[x] = c[x] || {}); c[p.at(-1)] = v; } return o; };
  const tick = () => S.subs.forEach(s => { if (s.status === 'trialing' && s.trial_end <= secs()) { s.status = S.cardBad ? 'past_due' : 'active'; s.items.data.forEach(i => i.current_period_end = s.trial_end + 30 * 86400); }
    while (s.status === 'active' && s.items.data[0].current_period_end <= secs()){ if (s.cancel_at_period_end){ s.status = 'canceled'; s.ended_at = s.items.data[0].current_period_end; } else if (S.cardBad) s.status = 'past_due'; else s.items.data.forEach(i => i.current_period_end += 30 * 86400); } });
  function stripe(m, u, raw){ tick(); const q = parse(m === 'GET' ? u.search.slice(1) : raw || ''), p = u.pathname.replace('/v1', '');
    if (p === '/prices') return list([PRICE, ai && AI].filter(x => x && Object.values(q.lookup_keys || {}).includes(x.lookup_key)));
    if (p === '/customers'){ const c = {id:'cus_' + ++S.n, object:'customer', ...q}; S.customers.push(c); return c; }
    if (p === '/subscriptions') return list(S.subs.filter(s => s.customer === q.customer));
    if (p === '/checkout/sessions'){ if (m === 'GET') return list(S.sessions.filter(s => s.customer === q.customer && s.status === 'open')); const s = {id:'cs_' + ++S.n, object:'checkout.session', status:'open', ...q}; s.url = 'https://checkout.stripe.com/c/' + s.id; S.sessions.push(s); return s; }
    if (/\/expire$/.test(p)){ const s = S.sessions.find(x => p.includes('/' + x.id + '/')); s.status = 'expired'; return s; }
    if (p === '/invoices/create_preview') return {object:'invoice', amount_due:q.subscription_details ? 450 : S.subs.find(s => s.id === q.subscription).items.data.reduce((t, i) => t + i.price.unit_amount, 0)};
    if (p === '/subscription_items'){ const s = S.subs.find(x => x.id === q.subscription), i = {id:'si_' + ++S.n, price:AI, current_period_end:s.items.data[0].current_period_end}; s.items.data.push(i); return i; }
    if (/^\/subscription_items\//.test(p)){ const i = p.split('/').pop(); S.subs.forEach(s => s.items.data = s.items.data.filter(x => x.id !== i)); return {id:i, deleted:true}; }
    if (p === '/billing_portal/configurations') return list([]);
    if (p === '/billing_portal/sessions') return {id:'bps_1', url:'https://billing.stripe.com/p/' + q.customer + '?back=' + encodeURIComponent(q.return_url)};
    throw new Error('pretend Stripe has no ' + m + ' ' + p); }
  const shell = (t, b) => `<!doctype html><meta name=viewport content="width=device-width"><title>${t}</title><body style="font:16px system-ui;max-width:26rem;margin:2rem auto;padding:0 1rem"><p style="background:#fe9;padding:.5rem">Pretend Stripe page for testing. No money moves.</p>${b}`;
  const usd = c => '$' + (c / 100).toFixed(2);
  function stripePage(route){ const u = new URL(route.request().url()), q = parse(route.request().postData() || ''), html = b => route.fulfill({status:200, contentType:'text/html', body:b}), go = to => html(`<script>location.replace(${JSON.stringify(to)})</script>`); tick();
    if (u.host === 'checkout.stripe.com'){ const s = S.sessions.find(x => u.pathname.endsWith('/' + x.id)); if (!s || s.status !== 'open') return html(shell('Stripe', '<h1>This page has expired</h1><p>Go back to the store\'s app and start again.</p>'));
      const end = s.subscription_data && +s.subscription_data.trial_end, prices = Object.values(s.line_items).map(l => l.price === 'price_ai' ? AI : PRICE), sum = prices.reduce((t, x) => t + x.unit_amount, 0);
      if (route.request().method() === 'POST'){
        if (!/^4242/.test((q.card || '').replace(/\s/g, ''))) return html(shell('Stripe', '<p role=alert>Your card was declined.</p><p><a href="">Try another card</a></p>'));
        s.status = 'complete'; S.subs.push({id:'sub_' + ++S.n, object:'subscription', customer:s.customer, status:end ? 'trialing' : 'active', trial_end:end || null, created:secs(), cancel_at:null, cancel_at_period_end:false, ended_at:null, items:{data:prices.map(p => ({id:'si_' + ++S.n, price:p, current_period_end:end || secs() + 30 * 86400}))}}); return go(s.success_url); }
      return html(shell('Checkout', `<p><a href="${esc(s.cancel_url)}">← Back</a></p><h1>Subscribe to Downtown Stube</h1><p>${usd(sum)} per month${end ? '. Free until ' + new Date(end * 1000).toLocaleDateString('en-US', {month:'long', day:'numeric'}) + ', total due today $0.00' : ', total due today ' + usd(sum)}</p><form method=post><p><label>Card number <input name=card></label></p><p><label>MM / YY <input name=exp></label></p><p><label>CVC <input name=cvc></label></p><p><button>${end ? 'Start trial' : 'Subscribe'}</button></p></form>`)); }
    const cus = u.pathname.split('/').pop(), s = S.subs.filter(x => x.customer === cus).pop(), back = u.searchParams.get('back'), ends = s && new Date(s.items.data[0].current_period_end * 1000).toLocaleDateString('en-US');
    if (route.request().method() === 'POST'){ if (q.do === 'cancel') { s.cancel_at_period_end = true; s.cancel_at = s.items.data[0].current_period_end; } if (q.do === 'keep'){ s.cancel_at_period_end = false; s.cancel_at = null; } if (q.do === 'card'){ S.cardBad = false; if (s.status === 'past_due'){ s.status = 'active'; s.items.data.forEach(i => i.current_period_end = secs() + 30 * 86400); } } }
    return html(shell('Billing', `<p><a href="${esc(back)}">← Return to Downtown Stube</a></p><h1>Current plan</h1><p>$79.00 per month. ${s ? (s.cancel_at ? 'Cancels ' : 'Renews ') + ends + ' (' + s.status + ')' : 'No plan'}</p><form method=post><button name=do value="${s && s.cancel_at ? 'keep' : 'cancel'}">${s && s.cancel_at ? 'Renew plan' : 'Cancel plan'}</button> <button name=do value=card>Update payment method (a good test card)</button></form>`)); }

  // ---------- server functions: the real files, run here ----------
  const als = new AsyncLocalStorage(), FN = path.join(out, 'fn'), loaded = {}; fs.rmSync(FN, {recursive:true, force:true}); fs.cpSync(path.join(ROOT, 'supabase/functions'), FN, {recursive:true});
  const at = createRequire(path.join(MODS, 'x.js')), href = m => pathToFileURL(at.resolve(m)).href; let H = null; fs.writeFileSync(path.join(FN, 'package.json'), '{"type":"module"}');
  for (const f of fs.readdirSync(FN, {recursive:true})) if (/\.(ts|mjs|js)$/.test(f)){ const x = path.join(FN, f); fs.writeFileSync(x, fs.readFileSync(x, 'utf8').replace(/["']npm:(@supabase\/supabase-js|@anthropic-ai\/sdk(?:\/[\w/-]+)?|stripe|web-push)(@[\d.]+)?["']/g, (_, m) => JSON.stringify(href(m)))); }
  global.Deno = {env:{get:k => (als.getStore() || {})[k]}, serve:f => { global.__served = f; }};
  const env = home => home ? {SUPABASE_URL:HOME, SUPABASE_ANON_KEY:'anon', SUPABASE_SERVICE_ROLE_KEY:SERVICE_KEY, APP_BASE:APP, ALLOWED_ORIGIN:'https://shop.test', ...(hasPay ? {STRIPE_SECRET_KEY:'sk_test_x', STRIPE_WEBHOOK_SECRET:'whsec_x'} : {})}
    : {SUPABASE_URL:`https://${ref}.supabase.co`, SUPABASE_ANON_KEY:'sb_publishable_test_' + ref, SUPABASE_SERVICE_ROLE_KEY:SERVICE_KEY, ...Object.fromEntries(secrets.map(x => [x.name, x.value]))};
  let loading = Promise.resolve();
  const handler = (name, home) => { const k = name + (home ? '@home' : ''); return loading = loading.then(async () => { if (loaded[k]) return loaded[k]; if (!fs.existsSync(path.join(FN, name, 'index.ts'))) return null;
    await als.run(env(home), () => import(pathToFileURL(path.join(FN, name, 'index.ts')).href + (home ? '?home' : ''))); return loaded[k] = global.__served; }); };
  async function fnCall(route, home){ const req = route.request(), name = new URL(req.url()).pathname.split('/')[3], f = await handler(name, home).catch(e => { W.log.push('function ' + name + ' did not load: ' + e.message); return null; });
    if (!f) return route.fulfill({status:404, contentType:'application/json', headers:{'access-control-allow-origin':'*'}, body:'{"code":"NOT_FOUND","message":"Requested function was not found"}'});
    const h = {...req.headers()}; delete h['content-length'];
    const r = await als.run(env(home), () => f(new Request(req.url(), {method:req.method(), headers:h, body:['GET', 'HEAD', 'OPTIONS'].includes(req.method()) ? undefined : req.postDataBuffer() || ''}))).catch(e => { W.log.push('function ' + name + ' stopped: ' + e.stack); return new Response('{"error":"stopped"}', {status:500}); });
    const ab = Buffer.from(await r.arrayBuffer()); W.log.push(`fn ${name} ${r.status}`); return route.fulfill({status:r.status, headers:{...Object.fromEntries(r.headers), 'access-control-allow-origin':'*', 'access-control-allow-headers':'*'}, body:ab}); }
  // fetch() inside those functions stays on this machine too
  const BOOKS = [['The Women', 'Kristin Hannah', 2024, '9781250178633', "St. Martin's Press"], ['Dune', 'Frank Herbert', 1965, '9780441013593', 'Ace'], ['Where the Wild Things Are', 'Maurice Sendak', 1963, '9780060254926', 'HarperCollins'], ['The Hobbit', 'J.R.R. Tolkien', 1937, '9780547928227', 'Mariner Books'], ['James', 'Percival Everett', 2024, '9780385550369', 'Doubleday']];
  const inner = (url, init = {}) => new Promise((res, rej) => { const hd = Object.fromEntries(new Headers(init.headers)); hd.authorization = hd.authorization || (hd.apikey && hd.apikey.startsWith('ey') ? 'Bearer ' + hd.apikey : '');
    const body = init.body == null ? null : typeof init.body === 'string' ? init.body : Buffer.from(init.body).toString();
    W.route({request:() => ({url:() => url, method:() => (init.method || 'GET').toUpperCase(), headers:() => hd, postData:() => body, postDataBuffer:() => body == null ? null : Buffer.from(body)}),
      fulfill:o => res(new Response([204, 304].includes(o.status) ? null : o.body || '', {status:o.status || 200, headers:{...(o.contentType ? {'content-type':o.contentType} : {}), ...(o.headers || {})}})), abort:() => rej(new TypeError('fetch failed'))}).catch(rej); });
  const realFetch = global.fetch;
  global.fetch = async (input, init) => { if (!als.getStore()) return realFetch(input, init); const r = input instanceof Request ? input : null, url = r ? r.url : String(input), u = new URL(url); if (r) init = {method:r.method, headers:r.headers, body:['GET', 'HEAD'].includes(r.method) ? null : await r.text(), ...init};
    if (/supabase\.co$/.test(u.host)) return inner(url, init);
    if (u.host === 'api.stripe.com') return Response.json(stripe((init && init.method || 'GET').toUpperCase(), u, init && init.body ? String(init.body) : ''));
    if (u.host === 'shop.test'){ const m = u.pathname.match(/app\/stores\/([\w.-]+)$/), f = m && path.join(STORES, m[1]); return f && fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', {status:404}); }
    if (u.host === 'openlibrary.org'){ const q = (u.searchParams.get('q') || u.searchParams.get('title') || u.searchParams.get('isbn') || '').toLowerCase(); return Response.json({docs:BOOKS.filter(b => b[3].includes(q.replace(/\D/g, '') || '-') || q.split(/\W+/).filter(w => w.length > 2).some(w => (b[0] + ' ' + b[1]).toLowerCase().includes(w))).map(b => ({title:b[0], author_name:[b[1]], first_publish_year:b[2], isbn:[b[3]], publisher:[b[4]]}))}); }
    throw new TypeError('fetch failed (no outside network in tests): ' + u.host); };

  // ---------- one router for every address ----------
  W.route = async route => { const u = new URL(route.request().url());
    if (u.host === ref + '.supabase.co') return u.pathname.startsWith('/auth/v1/') ? authCall(route) : u.pathname.startsWith('/functions/v1/') ? fnCall(route, false) : B.handle(route);
    if (u.host === HOME_REF + '.supabase.co' && u.pathname.startsWith('/auth/v1/') && route.request().method() === 'POST'){ const pw = u.pathname.endsWith('/token');
      return route.fulfill({status:pw ? 400 : 422, contentType:'application/json', headers:{'access-control-allow-origin':'*', 'access-control-allow-headers':'*'}, body:JSON.stringify(pw ? {code:400, error_code:'invalid_credentials', msg:'Invalid login credentials'} : {code:422, error_code:'otp_disabled', msg:'Signups not allowed for otp'})}); }
    if (u.host === HOME_REF + '.supabase.co') return u.pathname.startsWith('/functions/v1/') ? fnCall(route, true) : H ? H.handle(route) : route.abort();
    if (/^(checkout|billing)\.stripe\.com$/.test(u.host)) return stripePage(route);
    return route.abort(); };
  const TYPES = {'.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json', '.mjs':'text/javascript', '.mp4':'video/mp4'};
  W.attach = async ctx => { await ctx.route(/^https:\/\/(?!shop\.test)/, W.route);
    await ctx.route('https://shop.test/**', r => { let p = decodeURIComponent(new URL(r.request().url()).pathname).replace(/^\/shop-steady/, ''); if (!p || p.endsWith('/')) p = (p || '/') + 'index.html';
      const m = p.match(/^\/app\/stores\/([\w.-]+)$/), f = m ? path.join(STORES, m[1]) : path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({status:404, body:'Not found'});
      // the address of the service that takes payment points at the pretend one
      const body = p === '/app/config.js' ? fs.readFileSync(f, 'utf8').replace(/https:\/\/[a-z0-9]{20}\.supabase\.co/g, HOME) : fs.readFileSync(f); return r.fulfill({status:200, body, headers:{'content-type':TYPES[path.extname(f)] || 'application/octet-stream'}}); }); };

  // ---------- make the store the way we would for a customer ----------
  const run = args => new Promise(done => { const c = spawn('node', [path.join(ROOT, 'tools/new-store.mjs'), ...args], {env:{PATH:process.env.PATH, STORES_DIR:STORES, SUPABASE_API:base, STORE_URL:base, SUPABASE_ACCESS_TOKEN:'test', POLL_MS:'10', APP_BASE:APP, SMTP_HOST:'smtp.test', SMTP_PORT:'465', SMTP_USER:'u', SMTP_PASS:'p', SMTP_FROM:'hello@stube.test'}});
    let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('close', code => done({code, o})); });
  const r = await run(['--code', code, '--name', name, '--owner', owner, '--org', 'org', '--apply', '--invite']); fs.writeFileSync(path.join(out, 'new-store.log'), r.o); if (r.code) throw new Error('new-store.mjs: ' + r.o);
  if (hasPay){ fresh(homeDb); psql(homeDb, movable(fs.readFileSync(path.join(ROOT, 'supabase/billing.sql'), 'utf8'))); H = bridge(HOME_REF, homeDb); }
  B = W.bridge = bridge(ref, db); await userFor(owner); W.psql = sql => psql(db, sql); W.homeSql = sql => psql(homeDb, sql); W.db = db; W.auth = auth;
  W.close = async () => { api.close(); await B.pool.end(); if (H) await H.pool.end(); };
  return W;
}
module.exports = {make, SITE, APP, wait};
