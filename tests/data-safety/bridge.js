// A stand-in for Supabase's REST API (PostgREST subset), auth and storage, backed by the local Postgres from db.sh.
// Every request runs as the signed-in person (role authenticated + request.jwt.claims), so Row Level Security and
// the app's SQL functions behave as they do live.
const { Pool } = require(process.env.PG_MODULE || 'pg');
const REF = 'rtgpxuiwcdfdpnepfnoy', SUPA = 'https://' + REF + '.supabase.co';
const pool = new Pool({host:'127.0.0.1', port:+(process.env.STUBE_PORT || 54330), user:'postgres', database:process.env.PGDATABASE || 'postgres', max:8});
// Logins made during a run (a new hire's own email) get a made-up id of their own.
const idOf = email => USERS[email] || (USERS[email] = '00000000-0000-0000-0001-' + require('crypto').createHash('md5').update(email).digest('hex').slice(0, 12));
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
// The year run (tests/year) moves the day: everything here that says "now" says the made-up day's now.
const world = {now:() => Date.now()};
const USERS = {'owner@test.local':'00000000-0000-0000-0000-00000000000a', 'mgr@test.local':'00000000-0000-0000-0000-00000000000b', 'staff@test.local':'00000000-0000-0000-0000-00000000000c'};
const jwt = email => b64({alg:'HS256', typ:'JWT'}) + '.' + b64({sub:idOf(email), email, role:'authenticated', aal:'aal1', exp:Math.floor(world.now()/1000) + 3600, aud:'authenticated', session_id:'s-'+email}) + '.sig';
const session = email => ({access_token:jwt(email), token_type:'bearer', expires_in:3600, expires_at:Math.floor(world.now()/1000) + 3600, refresh_token:'r|' + email,
  user:{id:idOf(email), email, aud:'authenticated', role:'authenticated', app_metadata:{}, user_metadata:Object.assign({}, meta[email]), factors:[]}});
const meta = {}; // user_metadata per login (e.g. password_set), kept while this process runs
const fnCache = {};
async function fnInfo(name){
  if (fnCache[name]) return fnCache[name];
  const r = await pool.query(`select p.proargnames names, p.proargmodes::text[] modes, array(select format_type(t, null) from unnest(p.proargtypes) t) types, p.proretset rs,
     t.typtype tt, format_type(p.prorettype, null) rt, p.pronargdefaults nd from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
     where n.nspname = 'public' and p.proname = $1`, [name]);
  return fnCache[name] = r.rows.map(x => { const ins = (x.names || []).filter((_, i) => !x.modes || ['i','b','v'].includes(x.modes[i]));
    return {ins, types:x.types, rs:x.rs, comp:x.tt === 'c' || x.rt === 'record', rt:x.rt}; });
}
const ident = s => '"' + String(s).replace(/"/g, '""') + '"';
function whereOf(params, vals){
  const out = [];
  for (const [k, v] of params){
    if (['select','order','limit','offset','on_conflict','columns'].includes(k)) continue;
    const m = String(v).match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|like|ilike|cs)\.(.*)$/s); if (!m) continue;
    const [, not, op, raw] = m; let sql;
    if (op === 'in'){ const items = raw.replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); vals.push(items); sql = `${ident(k)}::text = any($${vals.length}::text[])`; }
    else if (op === 'is'){ sql = `${ident(k)} is ${raw === 'null' ? 'null' : raw === 'true' ? 'true' : 'false'}`; }
    else if (op === 'cs'){ vals.push(raw); sql = `${ident(k)} @> $${vals.length}`; }
    else { vals.push(raw); const o = {eq:'=', neq:'<>', gt:'>', gte:'>=', lt:'<', lte:'<=', like:'like', ilike:'ilike'}[op]; sql = `${ident(k)}::text ${o} $${vals.length}::text`;
      if (['gt','gte','lt','lte'].includes(op)) sql = `${ident(k)} ${o} $${vals.length}`; }
    out.push(not ? `not (${sql})` : sql);
  }
  return out.length ? ' where ' + out.join(' and ') : '';
}
function cols(sel){ if (!sel || sel === '*' || /[()]/.test(sel)) return '*'; return sel.split(',').map(s => s.trim()).filter(Boolean).map(s => s.includes(':') ? ident(s.split(':')[1]) + ' as ' + ident(s.split(':')[0]) : ident(s)).join(','); }
function orderOf(o){ if (!o) return ''; return ' order by ' + o.split(',').map(x => { const [c, d, n] = x.split('.'); return ident(c) + (d === 'desc' ? ' desc' : ' asc') + (n === 'nullslast' ? ' nulls last' : n === 'nullsfirst' ? ' nulls first' : ''); }).join(','); }
async function asUser(email, fn){
  const c = await pool.connect();
  try { await c.query('begin'); await c.query(email ? 'set local role authenticated' : 'set local role anon');
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(email ? {sub:idOf(email), email, role:'authenticated', aal:'aal1'} : {role:'anon'})]);
    const r = await fn(c); await c.query('commit'); return r; }
  catch(e){ await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
const MAX_ROWS = 1000; // Supabase never hands back more than this in one answer, whatever .limit() says
const log = [];
const storage = {};
const state = {offline:false, failSaves:0, slow:0, emailOf:{}};
async function handle(route){
  const req = route.request(), u = new URL(req.url()), p = u.pathname, method = req.method();
  const j = (x, s = 200, h = {}) => route.fulfill({status:s, contentType:'application/json', headers:Object.assign({'access-control-allow-origin':'*'}, h), body:x === undefined ? '' : JSON.stringify(x)});
  if (method === 'OPTIONS') return route.fulfill({status:200, headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}});
  if (state.offline) return route.abort('internetdisconnected');
  if (state.slow) await new Promise(r => setTimeout(r, state.slow));
  const auth = (req.headers()['authorization'] || '').replace(/^Bearer /, '');
  let email = null; try { const pl = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()); email = pl.email || null; } catch(e){}
  let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null; } catch(e){ body = null; }
  try {
    if (p.startsWith('/auth/v1/')){
      if (p === '/auth/v1/user' && method === 'PUT' && email && body && body.data) meta[email] = Object.assign(meta[email] || {}, body.data);
      if (p === '/auth/v1/user') return email ? j(session(email).user) : j({message:'no'}, 401);
      if (p === '/auth/v1/token'){ const rt = (body && body.refresh_token) || ''; const e = rt.split('|')[1]; return e ? j(session(e)) : j({error:'invalid_grant', error_description:'bad'}, 400); }
      if (p === '/auth/v1/logout') return route.fulfill({status:204, body:''});
      if (p.startsWith('/auth/v1/factors')) return j([]);
      return j({});
    }
    if (p.startsWith('/storage/v1/')){
      const m = p.match(/^\/storage\/v1\/object\/(?:sign\/|list\/)?([^/]+)\/?(.*)$/);
      if (method === 'POST' && p.startsWith('/storage/v1/object/list/')) return j(Object.keys(storage).filter(k => k.startsWith(m[1] + '/')).map(k => ({name:k.slice(m[1].length + 1)})));
      if (method === 'POST' && p.startsWith('/storage/v1/object/sign/')) return j({signedURL:'/object/sign/' + m[1] + '/' + m[2] + '?token=x'});
      if ((method === 'POST' || method === 'PUT') && m){ storage[m[1] + '/' + m[2]] = req.postDataBuffer(); log.push({storage:'put', key:m[1] + '/' + m[2], email}); return j({Key:m[1] + '/' + m[2]}); }
      if (method === 'DELETE'){ (body && body.prefixes || []).forEach(x => delete storage[m[1] + '/' + x]); return j([]); }
      if (method === 'GET' && m) return storage[m[1] + '/' + m[2]] ? route.fulfill({status:200, body:storage[m[1] + '/' + m[2]]}) : j({message:'not found'}, 404);
      return j([]);
    }
    if (p.startsWith('/functions/v1/')) return j({error:'function not deployed in test'}, 404);
    const rpc = p.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (rpc){
      const name = rpc[1], args = Object.assign({}, body || {}); if (method === 'GET') for (const [k, v] of u.searchParams) args[k] = v;
      if (name === 'save_doc' && state.failSaves > 0){ state.failSaves--; return j({message:'Failed to fetch (test: flaky network)'}, 503); }
      const ovs = await fnInfo(name); const keys = Object.keys(args);
      const ov = ovs.find(o => keys.every(k => o.ins.includes(k))) || ovs[0];
      if (!ov) return j({message:'Could not find the function public.' + name + ' in the schema cache', code:'PGRST202'}, 404);
      const vals = [], parts = keys.map(k => { const t = ov.types[ov.ins.indexOf(k)]; let v = args[k];
        // A json/jsonb argument is sent as JSON, whatever its type, like PostgREST does: a plain string "own" was
        // passed as the text own and refused ("Token own is invalid"), so round 54's "Own or rent?" never saved here.
        if (v !== null && v !== undefined && /json/.test(t)) v = JSON.stringify(v);
        else if (v !== null && typeof v === 'object' && !Array.isArray(v)) v = JSON.stringify(v);
        vals.push(v); return `${ident(k)} => $${vals.length}::${t}`; });
      const r = await asUser(email, c => c.query(`select * from public.${ident(name)}(${parts.join(',')})`, vals));
      log.push({rpc:name, email, args: name === 'save_doc' ? {p_key:args.p_key, p_base:args.p_base} : args});
      if (ov.rs || ov.comp) return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? j(r.rows[0] || null) : j(ov.rs ? r.rows : (r.rows[0] || null));
      if (ov.rt === 'void') return j(null);
      return j(r.rows[0] ? r.rows[0][name] : null);
    }
    const tm = p.match(/^\/rest\/v1\/(\w+)$/);
    if (tm){
      const T = 'public.' + ident(tm[1]), params = [...u.searchParams], vals = [], prefer = req.headers()['prefer'] || '';
      const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
      let sql;
      if (method === 'GET' || method === 'HEAD'){ sql = `select ${cols(u.searchParams.get('select'))} from ${T}${whereOf(params, vals)}${orderOf(u.searchParams.get('order'))}${u.searchParams.get('limit') ? ' limit ' + (+u.searchParams.get('limit')) : ''}${u.searchParams.get('offset') ? ' offset ' + (+u.searchParams.get('offset')) : ''}`; }
      else if (method === 'POST'){
        const rows = Array.isArray(body) ? body : [body]; if (!rows.length) return j([]);
        const ks = [...new Set(rows.flatMap(r => Object.keys(r)))];
        vals.push(JSON.stringify(rows));
        sql = `insert into ${T} (${ks.map(ident).join(',')}) select ${ks.map(ident).join(',')} from jsonb_populate_recordset(null::${T}, $1::jsonb)`;
        if (/resolution=merge-duplicates/.test(prefer)){ const oc = u.searchParams.get('on_conflict'); const conf = oc ? oc.split(',') : (await pool.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary`, [T])).rows.map(x => x.attname);
          sql += ` on conflict (${conf.map(ident).join(',')}) do update set ${ks.filter(k => !conf.includes(k)).map(k => `${ident(k)} = excluded.${ident(k)}`).join(',') || conf.map(k => `${ident(k)} = excluded.${ident(k)}`).join(',')}`; }
        else if (/resolution=ignore-duplicates/.test(prefer)) sql += ' on conflict do nothing';
        sql += ' returning *';
      } else if (method === 'PATCH'){ const ks = Object.keys(body || {}); vals.push(JSON.stringify(body)); sql = `update ${T} set ${ks.map(k => `${ident(k)} = (jsonb_populate_record(null::${T}, $1::jsonb)).${ident(k)}`).join(',')}${whereOf(params, vals)} returning *`; }
      else if (method === 'DELETE'){ sql = `delete from ${T}${whereOf(params, vals)} returning *`; }
      if (method === 'GET'){ const lm = +u.searchParams.get('limit'); if (!lm || lm > MAX_ROWS) sql = sql.replace(/ limit \d+/, '').replace(/( offset \d+)?$/, ' limit ' + MAX_ROWS + '$1'); }
      const r = await asUser(email, c => c.query(sql, vals));
      log.push({table:tm[1], method, email, n:r.rowCount});
      if (method !== 'GET' && !/return=representation/.test(prefer)) return route.fulfill({status:method === 'POST' ? 201 : 204, headers:{'access-control-allow-origin':'*'}, body:''});
      if (single){ if (r.rows.length !== 1) return j({message:'JSON object requested, multiple (or no) rows returned', code:'PGRST116'}, 406); return j(r.rows[0]); }
      return j(r.rows, 200, {'content-range':'0-' + Math.max(0, r.rows.length - 1) + '/' + r.rows.length});
    }
    return j({message:'not handled: ' + p}, 404);
  } catch(e){
    log.push({error:e.message, path:p, email});
    return j({message:e.message, code:e.code || 'P0001', details:e.detail || null, hint:e.hint || null}, 400);
  }
}
async function attach(ctx){ await ctx.route(SUPA + '/**', handle); }
// A browser context that serves the app from disk at https://shop.test/shop-steady/ (repo root ROOT).
const fs = require('fs'), path = require('path');
const TYPES = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.mjs':'text/javascript'};
async function newDevice(browser, ROOT, opt = {}){
  const ctx = await browser.newContext(Object.assign({viewport:{width:1280, height:900}, serviceWorkers:'block'}, opt));
  await ctx.route(/^https:\/\/(?!shop\.test|rtgpxuiwcdfdpnepfnoy)/, r => r.abort());
  await ctx.route('https://shop.test/**', r => { let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':TYPES[path.extname(f)] || 'application/octet-stream'}}); });
  await attach(ctx);
  return ctx;
}
async function signIn(page, email, hash = '#/home'){
  await page.goto('https://shop.test/shop-steady/app/' + hash);
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), ['sb-' + REF + '-auth-token', session(email)]);
  await page.reload();
  await page.waitForFunction(() => window.SSApp && SSApp.myRole && !document.getElementById('app').hidden, null, {timeout:20000});
  await page.waitForFunction(() => { const s = document.querySelector('.syncst'); return s && /Saved|Up to date|offline|Not synced|not set up/i.test(s.textContent); }, null, {timeout:20000}).catch(() => {});
  await page.evaluate(() => {
    document.querySelectorAll('.sspw-back').forEach(x => x.remove());
    try { localStorage.setItem('sspw-later', String(Date.now())); } catch (e) {} // the offer waits for Home: "Not now"
  });
}
const q = (sql, v) => pool.query(sql, v);
module.exports = {world, attach, newDevice, signIn, session, q, log, state, storage, pool, REF, SUPA};
