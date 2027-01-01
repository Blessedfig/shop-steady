// Checks tools/backup-db.mjs and tools/restore-db.mjs against a small stand-in for Supabase (no network, no real data):
// tables and files are copied, secrets tables are left out, the run is recorded, and restore changes nothing without --apply.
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
  if (m && q.method === 'GET') return send(200, db[m[1]] || []);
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
  await run('restore-db.mjs', [out, '--apply', '--tables', 'app_docs,shopify_conn,audit_log', '--files']);
  ok(posted.some(([t]) => t === 'app_docs') && !posted.some(([t]) => t === 'shopify_conn' || t === 'audit_log'), 'restore puts back areas, never tokens or the log');
  ok(uploads.length === 1, 'restore --files uploads files again');
} catch(e){ console.log('FAIL ' + e.message); fails++; }
srv.close(); fs.rmSync(out, {recursive:true, force:true});
if (fails){ console.log(fails + ' failed'); process.exit(1); } else console.log('Backup tools check passed.');
