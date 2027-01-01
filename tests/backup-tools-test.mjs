// Checks tools/backup-db.mjs and tools/restore-db.mjs against a small stand-in for Supabase (no network, no real data):
// tables and files are copied, secrets tables are left out, the run is recorded, and restore changes nothing without --apply.
// Then a bigger pretend store: long tables, a server that fails, and putting everything back in an empty database.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const db = {app_docs:[{key:'shifts', data:{a:1}, version:3, updated_at:'2026-12-06T00:00:00Z', updated_by:'owner@x'}],
  store_facts:[{site:'main', key:'hours', value:'9-5'}], shopify_conn:[{shop:'x', token:'SECRET'}], backup_runs:[]};
const files = {'business-papers':{'papers/ein/1.pdf':'PDFDATA'}};
const posted = [], uploads = [];
const srv = http.createServer((q, s) => { let body = ''; q.on('data', c => body += c); q.on('end', () => {
  const u = new URL(q.url, 'http://x'); const send = (code, j, h = {}) => { s.writeHead(code, {'content-type':'application/json', ...h}); s.end(j === undefined ? '' : JSON.stringify(j)); };
  if (q.headers.apikey === 'weak' && u.pathname === '/rest/v1/') return send(200, {definitions:{}});
  if (q.headers.apikey !== 'svc') return send(401, {});
  if (u.pathname === '/rest/v1/') return send(200, {definitions:Object.fromEntries(Object.keys(db).map(t => [t, {properties:{}}]))});
  const m = u.pathname.match(/^\/rest\/v1\/(\w+)$/);
  if (m && q.method === 'GET') return send(200, u.searchParams.get('offset') > 0 ? [] : db[m[1]] || []);
  if (m && q.method === 'HEAD') return send(200, undefined, {'content-range':'0-0/' + (db[m[1]] || []).length});
  if (m && q.method === 'POST'){ posted.push([m[1], JSON.parse(body)]); if (m[1] === 'backup_runs') db.backup_runs.push(JSON.parse(body)); return send(201); }
  if (u.pathname === '/storage/v1/bucket') return send(200, Object.keys(files).map(id => ({id})));
  const l = u.pathname.match(/^\/storage\/v1\/object\/list\/(.+)$/);
  if (l){ const b = decodeURIComponent(l[1]), pre = JSON.parse(body).prefix || '';
    const names = Object.keys(files[b]).filter(n => n.startsWith(pre ? pre + '/' : '')).map(n => n.slice(pre ? pre.length + 1 : 0));
    const out = [...new Set(names.map(n => n.split('/')[0]))].map(n => names.includes(n) ? {name:n, id:'f'} : {name:n, id:null});
    return send(200, out); }
  const o = u.pathname.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/);
  if (o && q.method === 'GET'){ s.writeHead(200); return s.end(files[o[1]][decodeURIComponent(o[2])]); }
  if (o && q.method === 'POST'){ uploads.push(o[2]); return send(200, {}); }
  send(404, {});
}); });
await new Promise(r => srv.listen(0, r));
const env = {...process.env, SUPABASE_URL:'http://127.0.0.1:' + srv.address().port, SUPABASE_SERVICE_KEY:'svc'};
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
const run = (f, a, e = {}) => new Promise((ok, no) => { import('node:child_process').then(({execFile}) =>
  execFile('node', [path.join(ROOT, 'tools', f), ...a], {env:{...env, ...e}}, (err, so, se) => err ? no(new Error(so + se)) : ok(so))); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); if (!c) fails++; };
try {
  await run('backup-db.mjs', [], {OUT:out});
  ok(fs.existsSync(path.join(out, 'app_docs.json')) && fs.existsSync(path.join(out, 'store_facts.json')), 'tables copied');
  ok(!fs.existsSync(path.join(out, 'shopify_conn.json')), 'connection tokens left out');
  ok(fs.readFileSync(path.join(out, 'storage', 'business-papers', 'papers', 'ein', '1.pdf'), 'utf8') === 'PDFDATA', 'uploaded files copied');
  ok(db.backup_runs.length === 1 && db.backup_runs[0].ok === true && db.backup_runs[0].files === 1, 'run recorded for the app');
  for (const [k, why] of [['wrong', 'a wrong key'], ['weak', 'a key that sees no records']]){
    const o2 = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
    const failed = await run('backup-db.mjs', [], {OUT:o2, SUPABASE_SERVICE_KEY:k}).then(() => false, () => true);
    ok(failed && !fs.existsSync(path.join(o2, '_summary.json')), why + ' stops the job instead of saving an empty backup');
    fs.rmSync(o2, {recursive:true, force:true});
  }
  posted.length = 0;
  const look = await run('restore-db.mjs', [out, '--tables', 'app_docs,store_facts,audit_log', '--files']);
  ok(posted.length === 0 && uploads.length === 0 && /Nothing changed/.test(look), 'restore without --apply changes nothing');
  await run('restore-db.mjs', [out, '--apply', '--into=' + new URL(env.SUPABASE_URL).host, '--tables', 'app_docs,shopify_conn,audit_log', '--files']);
  ok(posted.some(([t]) => t === 'app_docs') && !posted.some(([t]) => t === 'shopify_conn' || t === 'audit_log'), 'restore puts back areas, never tokens or the log');
  ok(uploads.length === 1, 'restore --files uploads files again');
} catch(e){ console.log('FAIL ' + e.message); fails++; }
srv.close(); fs.rmSync(out, {recursive:true, force:true});

// ---------- a bigger pretend store ----------
// Answers like PostgREST: rows after a key, at most `max` a page, counts, links between tables, ids only the database may number.
const KEYS = {desk_members:['email'], app_docs:['key'], vendors:['id'], catalog_titles:['item_key'], purchase_orders:['id'], vendor_aliases:['vendor_id','name'], rewards_members:['user_id'], rewards_ledger:['id'], receipts:['id'], phone_outbox:['id'], backup_runs:['id'], app_photos:['id'], project_home:['id']};
const LINK = {purchase_orders:{vendor_id:'vendors'}, vendor_aliases:{vendor_id:'vendors'}, rewards_ledger:{user_id:'rewards_members'}};
const COLS = {catalog_titles:['item_key','title','isbn13']}, NUMBERS = new Set(['rewards_ledger','phone_outbox']), MADE = {catalog_titles:'isbn13'};
function store(data, o = {}){
  const d = Object.fromEntries(Object.keys(KEYS).map(t => [t, structuredClone(data[t] || [])])), s = {d, users:o.users || [], up:{}, seen:[], views:o.views || [], max:o.max || 1000, fn:o.fn !== false, on:null};
  const key = (t, r) => KEYS[t].map(k => String(r[k])).join('|'), cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const put = (t, rows) => { for (const r of rows) for (const [c, to] of Object.entries(LINK[t] || {})) if (r[c] != null && !d[to].some(x => x[KEYS[to][0]] === r[c])) return [409, {code:'23503', message:`${t} points to a ${to} row that is not there`}];
    if (t === 'rewards_members' && rows.some(r => !s.users.some(x => x.id === r.user_id))) return [409, {code:'23503', message:'no such sign-in'}];
    if (rows.some(r => r.bad)) return [400, {code:'23514', message:'breaks a rule'}];
    for (const r of rows){ const i = d[t].findIndex(x => key(t, x) === key(t, r)); if (i < 0) d[t].push(r); else d[t][i] = {...d[t][i], ...r}; } return null; };
  s.srv = http.createServer((q, w) => { const chunks = []; q.on('data', c => chunks.push(c)); q.on('end', () => {
    const body = Buffer.concat(chunks), u = new URL(q.url, 'http://x'), P = u.searchParams, send = (c, j, h) => { w.writeHead(c, h); w.end(j === undefined ? '' : JSON.stringify(j)); };
    const p = decodeURIComponent(u.pathname); s.seen.push(q.method + ' ' + p); const forced = s.on && s.on(q, p, P); if (forced) return send(...forced);
    if (p === '/rest/v1/') return send(200, {definitions:Object.fromEntries([...Object.keys(d), ...s.views].map(t => [t, {properties:Object.fromEntries((COLS[t] || [...KEYS[t] || [], ...Object.keys(LINK[t] || {})]).map(c =>
      [c, {description:(KEYS[t] || []).includes(c) ? 'This is a Primary Key.<pk/>' : LINK[t]?.[c] ? `This is a Foreign Key to \`x\`.<fk table='${LINK[t][c]}' column='id'/>` : undefined}]))}]))});
    if (p === '/rest/v1/rpc/restore_rows'){ if (!s.fn) return send(404, {code:'PGRST202', message:'Could not find the function'}); const b = JSON.parse(body), e = put(b.p_table, b.p_rows); return e ? send(...e) : send(200, b.p_rows.length); }
    const t = (/^\/rest\/v1\/(\w+)$/.exec(p) || [])[1];
    if (t && !d[t]) return send(403, {});
    if (t && q.method === 'HEAD') return send(200, undefined, {'content-range':'0-0/' + d[t].length});
    if (t && q.method === 'GET'){
      let rows = [...d[t]].sort((a, b) => KEYS[t].reduce((n, k) => n || cmp(a[k], b[k]), 0)); const k = KEYS[t][0];
      if (P.get(k)){ const v = P.get(k).slice(3), eq = P.get(k).startsWith('eq.'); rows = rows.filter(r => eq ? String(r[k]) === v : typeof r[k] === 'number' ? r[k] > +v : r[k] > v); }
      if (P.get('or')){ const [, a, b, c] = /^\(\w+\.gt\."(.*?)",and\(\w+\.eq\."(.*?)",\w+\.gt\."(.*)"\)\)$/.exec(P.get('or')), un = x => x.replace(/\\(.)/g, '$1'); rows = rows.filter(r => r[k] > un(a) || (r[k] === un(b) && r[KEYS[t][1]] > un(c))); }
      return send(200, rows.slice(+P.get('offset') || 0).slice(0, Math.min(s.max, +P.get('limit') || 1e9))); }
    if (t && q.method === 'POST'){ const rows = [].concat(JSON.parse(body)); if (t === 'backup_runs'){ d[t].push(rows[0]); return send(201); }
      if (rows.some(r => MADE[t] in r)) return send(400, {code:'428C9', message:`cannot insert a non-DEFAULT value into column "${MADE[t]}"`, details:`Column "${MADE[t]}" is a generated column.`});
      if (NUMBERS.has(t)) return send(400, {code:'428C9', message:'cannot insert a non-DEFAULT value into column "id"', details:'Column "id" is an identity column defined as GENERATED ALWAYS.'});
      const e = put(t, rows); return e ? send(...e) : send(201); }
    if (p === '/auth/v1/admin/users'){ if (q.method === 'GET') return send(200, {users:P.get('page') === '1' ? s.users : []}); const b = JSON.parse(body); s.users.push(b); return send(200, b); }
    if (p === '/storage/v1/bucket') return send(200, [{id:'papers'}]);
    if (p === '/storage/v1/object/list/papers'){ const {offset} = JSON.parse(body); return send(200, offset ? [] : Object.keys(o.files || {}).map(name => ({name, id:'f'}))); }
    const f = (/^\/storage\/v1\/object\/papers\/(.+)$/.exec(p) || [])[1];
    if (f && q.method === 'GET'){ w.writeHead(200); return w.end(o.files[f]); }
    if (f){ const ty = q.headers['content-type']; if (!['application/pdf','image/jpeg','image/png'].includes(ty)) return send(400, {message:`mime type ${ty} is not supported`}); s.up[f] = ty; return send(200, {}); }
    send(404, {}); }); });
  return new Promise(r => s.srv.listen(0, '127.0.0.1', () => { s.url = 'http://127.0.0.1:' + s.srv.address().port; s.into = '--into=' + new URL(s.url).host; r(s); }));
}
const tool = (f, a, s, e = {}) => new Promise(done => { import('node:child_process').then(({execFile}) => execFile('node', [path.join(ROOT, 'tools', f), ...a],
  {env:{...process.env, SUPABASE_URL:s.url, SUPABASE_SERVICE_KEY:'svc', RETRY_MS:'5', ...e}}, (err, so, se) => done({code:err ? err.code : 0, text:so + se}))); });
const read = (dir, t) => JSON.parse(fs.readFileSync(path.join(dir, t + '.json'), 'utf8'));
const many = (n, f) => Array.from({length:n}, (_, i) => f(i));
const full = {
  desk_members:[{email:'owner@test.local', role:'owner', name:'Olive'}, {email:'gone@test.local', role:'lead', name:'Lena'}],
  app_docs:[{key:'notes', data:{a:1}, version:3, updated_at:'2026-12-01T00:00:00Z', updated_by:'x'}],
  vendors:[{id:'v1', name:'Zed'}, {id:'v2', name:'Able'}],
  catalog_titles:many(1203, i => ({item_key:'k' + String(i).padStart(5, '0'), title:'T' + i, isbn13:'978' + i})),
  purchase_orders:[{id:'a1', vendor_id:'v2', po_number:'PO-1001'}],
  vendor_aliases:many(5, i => ({vendor_id:'v' + (1 + i % 2), name:`a "quoted", (odd) \\ name ${i}`})),
  rewards_members:[{user_id:'u1', email:'a@test.local', member_no:'1'}, {user_id:'u2', email:'b@test.local', member_no:'2'}],
  rewards_ledger:many(1100, i => ({id:i + 1, user_id:i % 2 ? 'u1' : 'u2', points:i})), receipts:many(4, i => ({id:'r' + i})),
  phone_outbox:[{id:7, to_phone:'+15550000000', body:'hi', sent_at:null, tries:0}, {id:8, to_phone:'+15550000000', body:'hi', sent_at:'2026-12-01', tries:1}],
};
const papers = {'one.pdf':'%PDF-1', 'two.JPG':'jpg', noending:Buffer.from('\x89PNG....', 'latin1')};
const dirs = [], folder = () => { const f = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-')); dirs.push(f); return f; };
const stores = [], open = async (...a) => { const s = await store(...a); stores.push(s); return s; };
try {
  // copying: long tables, a slow start, a server that hands out fewer rows than asked, rows taken away meanwhile
  const good = folder(), src = await open(full, {files:papers, views:['vendor_directory'], max:500}); let busy = 2, took = false;
  src.on = (q, p, P) => { if (p.endsWith('/receipts') && busy-- > 0) return [503, {}];
    if (p.endsWith('/rewards_ledger') && P.get('id') && !took){ took = true; src.d.rewards_ledger.splice(0, 3); } };
  let r = await tool('backup-db.mjs', [], src, {OUT:good});
  ok(r.code === 0 && src.d.backup_runs[0].ok === true && read(good, 'receipts').length === 4, 'backup: a request that fails twice is tried again, and a view that can\'t be read is no problem');
  ok(read(good, 'catalog_titles').length === 1203 && new Set(read(good, 'catalog_titles').map(x => x.item_key)).size === 1203 && read(good, 'vendor_aliases').length === 5, 'backup: every row once, also when the server hands out fewer than asked');
  ok(src.d.rewards_ledger.every(x => read(good, 'rewards_ledger').some(y => y.id === x.id)), 'backup: rows taken away while it runs don\'t make it skip others');

  const part = folder(); src.on = (q, p) => p.endsWith('/receipts') ? [500, {}] : p.endsWith('/object/papers/one.pdf') ? [500, {}] : null;
  r = await tool('backup-db.mjs', [], src, {OUT:part});
  const run2 = src.d.backup_runs[1];
  ok(r.code === 1 && run2.ok === false && /receipts/.test(run2.note) && /one\.pdf/.test(run2.note), 'backup: a table or file that can\'t be copied makes the run fail, and it is recorded as failed');
  ok(read(part, 'catalog_titles').length === 1203 && read(part, '_summary').ok === false && /receipts/.test(r.text), 'backup: what was copied is kept, marked as not complete');
  src.on = (q, p) => q.method === 'HEAD' && p.endsWith('/vendors') ? [200, undefined, {'content-range':'0-0/9'}] : null;
  r = await tool('backup-db.mjs', [], src, {OUT:folder()});
  ok(r.code === 1 && /vendors: only 2 of 9 rows/.test(src.d.backup_runs[2].note), 'backup: fewer rows than the table holds is not a good backup');

  // putting everything back in an empty database
  src.on = null; fs.rmSync(good, {recursive:true}); fs.mkdirSync(good); await tool('backup-db.mjs', [], src, {OUT:good});
  const to = await open({desk_members:[full.desk_members[0]], app_docs:[{key:'notes', version:1}]}, {users:[{id:'new2', email:'b@test.local'}]});
  r = await tool('restore-db.mjs', [good, '--all'], to);
  ok(r.code === 0 && !to.seen.some(x => /^POST/.test(x)) && /Nothing changed/.test(r.text) && /Lena \(lead\)/.test(r.text), 'restore --all looks first, changes nothing, and names who would get their access back');
  const t0 = Math.floor(Date.now() / 1000); to.seen.length = 0;
  r = await tool('restore-db.mjs', [good, '--all', '--apply'], to);
  ok(r.code === 1 && !to.seen.some(x => /^POST/.test(x)) && /already holds 2 rows in 2 tables/.test(r.text) && r.text.includes('add ' + to.into), 'a database with records in it is not touched until its address is given');
  r = await tool('restore-db.mjs', [good, '--all', '--apply', '--into=other.test'], to);
  ok(r.code === 1 && !to.seen.some(x => /^POST/.test(x)), 'and another address is refused');
  r = await tool('restore-db.mjs', [good, '--all', '--apply', to.into], to);
  const same = t => JSON.stringify([...to.d[t]].map(x => JSON.stringify(x)).sort()) === JSON.stringify([...src.d[t]].map(x => JSON.stringify(x)).sort());
  ok(r.code === 0 && ['desk_members','vendors','catalog_titles','purchase_orders','vendor_aliases','receipts'].every(same), 'restore --all puts every row back');
  ok(/put back 1,203 of 1,203/.test(r.text) && /Done\. Put back ([\d,]+) of \1 rows and 3 of 3 files/.test(r.text) && to.d.desk_members.length === 2, 'and says how many of how many');
  ok(to.d.app_docs[0].version >= t0 && to.d.app_docs[0].data.a === 1, 'shared areas get a version number above any phone\'s');
  ok(to.d.rewards_members.map(x => x.user_id).sort().join() === 'new2,u1' && to.d.rewards_ledger.length === src.d.rewards_ledger.length && !to.d.rewards_ledger.some(x => x.user_id === 'u2'), 'rewards: a missing sign-in is made again, and points follow someone who signed up again');
  ok(to.d.phone_outbox.find(x => x.id === 7).tries === 3 && to.d.phone_outbox.find(x => x.id === 8).tries === 1, 'texts still waiting that night are not sent now');
  ok(to.up['one.pdf'] === 'application/pdf' && to.up['two.JPG'] === 'image/jpeg' && to.up.noending === 'image/png', 'each file goes back as the kind of file it is');
  ok(!to.d.backup_runs.length, 'the backup record is not restored');

  ok(to.d.project_home.length === 1 && to.d.project_home[0].url === to.url, 'a new database is told its own address, so its timers run');
  to.d.project_home[0].url = 'https://kept.test'; r = await tool('restore-db.mjs', [good, '--all', '--apply', to.into], to);
  ok(r.code === 0 && to.d.project_home[0].url === 'https://kept.test' && /kept\.test, not/.test(r.text), 'one that has an address keeps it, and a different one is said');

  // a backup that is not whole never ends with "Done", and a damaged file stops it before anything goes in
  const copy = async change => { const d = folder(); fs.cpSync(good, d, {recursive:true}); change(d); const s = await open({}, {users:[{id:'u1', email:'a@test.local'}, {id:'u2', email:'b@test.local'}]}); return {s, r:await tool('restore-db.mjs', [d, '--all', '--apply'], s)}; };
  const edit = (d, t, f) => fs.writeFileSync(path.join(d, t + '.json'), JSON.stringify(f(read(d, t))));
  let c = await copy(() => {}); ok(c.r.code === 0 && /\nDone\./.test(c.r.text), 'an empty database is filled without asking');
  c = await copy(d => edit(d, '_summary', x => ({...x, ok:false, problems:['file papers/three.pdf (500)']})));
  ok(c.r.code === 1 && !/\nDone\./.test(c.r.text) && /three\.pdf/.test(c.r.text) && c.s.d.receipts.length === 4, 'a PARTIAL backup: the rest goes back, and it ends saying what is missing');
  c = await copy(d => edit(d, 'receipts', x => x.slice(1)));
  ok(c.r.code === 1 && !/\nDone\./.test(c.r.text) && /receipts: the backup says 4 rows, but the file holds 3/.test(c.r.text), 'fewer rows in a file than the backup says');
  c = await copy(d => fs.rmSync(path.join(d, 'storage', 'papers', 'one.pdf')));
  ok(c.r.code === 1 && !/\nDone\./.test(c.r.text) && /one\.pdf/.test(c.r.text), 'a file that is gone from the folder');
  c = await copy(d => fs.writeFileSync(path.join(d, 'vendors.json'), '[{"id":"v1","na'));
  ok(c.r.code === 1 && !c.s.seen.some(x => /^POST/.test(x)) && /vendors\.json/.test(c.r.text) && /nothing was changed/.test(c.r.text), 'a damaged file stops it before anything is put in');
  r = await tool('restore-db.mjs', [good, '--apply', '--tables', 'vendors', 'receipts'], c.s);
  ok(r.code === 1 && !c.s.seen.some(x => /^POST/.test(x)) && /"receipts" doesn't belong/.test(r.text), 'a stray word is refused, not skipped');

  // the locked file opens without openssl or tar (plain Windows has no openssl), with what the nightly job really runs
  const {execFileSync} = await import('node:child_process'), lock = folder(), away = folder(), yml = fs.readFileSync(path.join(ROOT, '.github/workflows/nightly-backup.yml'), 'utf8');
  const long = 'x'.repeat(120) + '.pdf'; fs.cpSync(good, path.join(lock, 'db-backup'), {recursive:true}); fs.writeFileSync(path.join(lock, 'db-backup', 'storage', 'papers', long), 'long name');
  const line = /^ *(tar -czf - db-backup \| openssl .*)$/m.exec(yml)[1]; execFileSync('bash', ['-c', 'name=locked.enc; ' + line], {cwd:lock, env:{...process.env, BACKUP_PASSPHRASE:'a long pass phrase é'}});
  const unlock = (pass, file) => { try { return {code:0, text:execFileSync('node', [path.join(ROOT, 'tools/restore-db.mjs'), '--unlock', file], {cwd:away, env:{...process.env, BACKUP_PASSPHRASE:pass}, stdio:'pipe'}).toString()}; } catch(e){ return {code:e.status, text:String(e.stderr)}; } };
  let u = unlock('not it', path.join(lock, 'locked.enc')); ok(u.code === 1 && /passphrase is not the right one/.test(u.text) && !fs.existsSync(path.join(away, 'db-backup')), '--unlock: a wrong passphrase is said in plain words');
  u = unlock('a long pass phrase é', path.join(lock, 'locked.enc'));
  ok(u.code === 0 && fs.readFileSync(path.join(away, 'db-backup', 'storage', 'papers', long), 'utf8') === 'long name' && fs.readdirSync(good).filter(f => f.endsWith('.json')).every(f => fs.readFileSync(path.join(good, f)).equals(fs.readFileSync(path.join(away, 'db-backup', f)))), '--unlock: opens what the nightly job locked, every file the same');
  u = unlock('a long pass phrase é', path.join(lock, 'locked.enc')); ok(u.code === 1 && /already/.test(u.text), '--unlock: never mixes two backups in one folder');

  // refusals are said, counted and end with an error
  fs.writeFileSync(path.join(good, 'vendors.json'), JSON.stringify([...full.vendors, {id:'v3', name:'Bad', bad:true}]));
  const some = await open({}); r = await tool('restore-db.mjs', [good, '--apply', '--tables', 'purchase_orders,vendors'], some);
  ok(r.code === 1 && some.d.vendors.length === 2 && /put back 2 of 3/.test(r.text) && /1: 400 breaks a rule/.test(r.text) && /NOT everything/.test(r.text), 'a refused row is named with the reason, the good ones still go in, and it ends with an error');
  ok(some.d.purchase_orders.length === 1, '--tables in any order: what others point to goes first');
  fs.rmSync(path.join(good, 'receipts.json')); r = await tool('restore-db.mjs', [good, '--all'], some);
  ok(r.code === 1 && /receipts: not in this backup/.test(r.text), 'a table missing from the backup is said before anything is put back');

  // a database without the function
  const old = await open({}, {fn:false, users:[{id:'u1', email:'a@test.local'}, {id:'u2', email:'b@test.local'}]});
  r = await tool('restore-db.mjs', [good, '--apply', '--tables', 'catalog_titles,rewards_ledger,rewards_members'], old);
  ok(r.code === 1 && old.d.catalog_titles.length === 1203 && old.d.rewards_members.length === 2 && /go-live-everything\.sql/.test(r.text) && /rewards_ledger: .*restore_rows/.test(r.text), 'without the restore function: what can go back does, and it says what can\'t and how to fix it');
} catch(e){ console.log('FAIL ' + e.stack); fails++; }
stores.forEach(s => s.srv.close()); dirs.forEach(f => fs.rmSync(f, {recursive:true, force:true}));

// both tools name every view, so none is taken for a table that failed
const sql = fs.readdirSync(path.join(ROOT, 'supabase')).filter(f => f.endsWith('.sql')).map(f => fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8')).join('\n');
const views = [...new Set([...sql.matchAll(/^\s*create (?:or replace )?(?:materialized )?view (?:if not exists )?(?:public\.)?(\w+)/gim)].map(x => x[1]))].sort().join();
for (const f of ['backup-db.mjs', 'restore-db.mjs']) ok([...(fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8').match(/VIEWS = new Set\(\[(.*?)\]/) || ['', ''])[1].matchAll(/'(\w+)'/g)].map(x => x[1]).sort().join() === views, f + ' knows every view (' + views + ')');
if (fails){ console.log(fails + ' failed'); process.exit(1); } else console.log('Backup tools check passed.');
