// Run as root: node tests/new-store-test.mjs     (needs Postgres 14+ server files, like tests/sql-apply.sh)
// Sets up two made-up stores with the real tools/new-store.mjs. Supabase's Management API is a stand-in on this machine;
// each project it "creates" is a real, separate local Postgres database running our real files. Nothing online is touched.
//   A. looking changes nothing; the home store, a used database and a bad code are refused
//   B. each store has only its own owner, its own address in the timers, and no example people
//   C. one store's owner is nobody in the other store and can't read or save anything there
//   D. an older database (like the live one) keeps its own address when the new file runs over it
//   E. updating every store keeps its records, address and people
//   F. signed-in people have the table rights each access rule needs, without leaning on Supabase's defaults
//      (books_inventory has no UPDATE on purpose: month-end stock values are added or deleted, never edited)
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
const vers = fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a), VER = process.env.PGVER || vers[0], BIN = `/usr/lib/postgresql/${VER}/bin`;
for (const f of ['pg_cron.control', 'pg_cron--1.0.sql', 'pg_net.control', 'pg_net--1.0.sql']) fs.copyFileSync(path.join(HERE, 'sql', f), `/usr/share/postgresql/${VER}/extension/${f}`);
const DIR = fs.mkdtempSync('/var/tmp/stube-stores.'), OUT = path.join(os.tmpdir(), 'stores-' + process.pid);
spawnSync('chown', ['postgres', DIR]); fs.mkdirSync(OUT);
const pg = (cmd, args, input) => { const r = spawnSync('runuser', ['-u', 'postgres', '--', cmd, ...args], {input, encoding:'utf8', cwd:'/', maxBuffer:1e8}); if (r.status) throw new Error((r.stderr || r.stdout || '').split('\n').filter(l => /ERROR|error|FATAL/.test(l)).slice(0, 3).join(' ')); return r.stdout; };
const psql = (db, sql) => pg('psql', ['-h', DIR, '-p', '54331', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-q', '-X', '-A', '-t'], sql).trim();
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const file = f => fs.readFileSync(path.join(ROOT, 'supabase', f + '.sql'), 'utf8');
const makeDb = db => { psql('postgres', `create database ${db}`); psql(db, 'create extension if not exists pgcrypto with schema public;' + fs.readFileSync(path.join(HERE, 'sql/stub-supabase.sql'), 'utf8')); };

const HOME = fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/https:\/\/([a-z0-9]{20})/)[1];
const REFS = ['aaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbb'], calls = [], conf = {}, secrets = {}; let made = 0;
const api = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  const u = new URL(q.url, 'http://x'), body = b ? JSON.parse(b) : null, m = u.pathname.match(/^\/v1\/projects\/([a-z0-9]{20})(\/.*)$/); calls.push(q.method + ' ' + u.pathname);
  const send = (c, o) => { s.writeHead(c, {'Content-Type':'application/json'}); s.end(JSON.stringify(o)); };
  try {
    if (q.method === 'POST' && u.pathname === '/v1/projects'){ const ref = REFS[made++]; makeDb('db_' + ref); return send(201, {ref}); }
    if (u.pathname.startsWith('/auth/v1/invite')) return send(200, {});
    const [, ref, p] = m;
    if (p === '/health') return send(200, [{name:'db', status:'ACTIVE_HEALTHY'}]);
    if (p === '/database/query') return send(201, /^\s*select/i.test(body.query) ? JSON.parse(psql('db_' + ref, `select coalesce(json_agg(t), '[]') from (${body.query}) t`)) : (psql('db_' + ref, body.query), []));
    if (p === '/config/auth'){ conf[ref] = body; return send(200, {}); }
    if (p === '/secrets'){ secrets[ref] = body; return send(201, {}); }
    if (p === '/api-keys') return send(200, [{type:'publishable', api_key:'sb_publishable_test_' + ref}, {type:'secret', api_key:'sb_secret_test_' + ref}]);
    send(404, {message:'no such call'});
  } catch(e){ send(500, {message:e.message}); } }); });
const run = (tool, args, env = {}) => new Promise(done => { const c = spawn('node', [path.join(ROOT, 'tools', tool), ...args], {env:{PATH:process.env.PATH, STORES_DIR:OUT, SUPABASE_API:'http://127.0.0.1:' + api.address().port, SUPABASE_ACCESS_TOKEN:'test', POLL_MS:'10', ...env}});
  let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('close', code => done({code, o})); });
const as = (email, sql) => `begin; select set_config('request.jwt.claims', '{"email":"${email}","role":"authenticated"}', true); set local role authenticated; ${sql}; commit;`;
const last = s => s.split('\n').pop();

try {
  pg(`${BIN}/initdb`, ['-D', DIR + '/data', '-A', 'trust', '-U', 'postgres']);
  pg(`${BIN}/pg_ctl`, ['-D', DIR + '/data', '-o', `-k ${DIR} -p 54331 -c listen_addresses=''`, '-l', DIR + '/log', '-w', 'start']);
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  const one = ['--code', 'maple-42', '--name', "Maple's Books", '--owner', 'Ann@Maple.test', '--org', 'org'], two = ['--code', 'cedar-7', '--name', 'Cedar Cafe', '--owner', 'bob@cedar.test', '--org', 'org'];

  let r = await run('new-store.mjs', one);
  ok(r.code === 0 && /Nothing was changed/.test(r.o) && !calls.length, 'A. without --apply nothing is called or written');
  r = await run('new-store.mjs', [...one, '--ref', HOME, '--apply']); ok(r.code === 1 && /home store/.test(r.o) && !calls.length, 'A. the home store\'s live database is refused before any call');
  r = await run('new-store.mjs', ['--code', '../x', ...one.slice(2), '--apply']); ok(r.code === 1 && !calls.length, 'A. a bad code is refused');
  r = await run('new-store.mjs', [...one, '--apply', '--invite']); ok(r.code === 1 && /SMTP/.test(r.o) && !calls.length, 'A. no invite without a working mailer');

  r = await run('new-store.mjs', [...one, '--apply'], {STORE_SECRET_ANTHROPIC_API_KEY:'made-up'}); ok(r.code === 0, 'B. first store set up' + (r.code ? ': ' + r.o : ''));
  r = await run('new-store.mjs', [...two, '--apply']); ok(r.code === 0, 'B. second store set up' + (r.code ? ': ' + r.o : ''));
  const A = 'db_' + REFS[0], B = 'db_' + REFS[1];
  ok(psql(A, 'select email, role from desk_members') === 'ann@maple.test|owner' && psql(B, 'select email, role from desk_members') === 'bob@cedar.test|owner', 'B. each store lists only its own owner');
  ok([A, B].every((d, i) => psql(d, "select fn_url('shopify-sync')") === `https://${REFS[i]}.supabase.co/functions/v1/shopify-sync`), 'B. each store\'s timers call its own address');
  ok(!new RegExp(HOME).test(psql(A, "select string_agg(prosrc, ' ') from pg_proc where pronamespace = 'public'::regnamespace")), 'B. the home store\'s address is nowhere in a new store');
  ok(psql(A, 'select store_name from rewards_program') === "Maple's Books", 'B. the rewards app carries the store\'s own name');
  ok(conf[REFS[0]].disable_signup === true && /\?store=maple-42$/.test(conf[REFS[0]].site_url) && secrets[REFS[0]].some(x => x.name === 'ANTHROPIC_API_KEY'), 'B. invitation only, and sign-in emails open the right store');
  const inv = conf[REFS[0]]; ok(/Maple's Books/.test(inv.mailer_subjects_invite) && /Maple's Books/.test(inv.mailer_templates_invite_content) && /works once/.test(inv.mailer_templates_invite_content) && /Email me a sign-in code/.test(inv.mailer_templates_invite_content) && /<b>maple-42<\/b>/.test(inv.mailer_templates_invite_content), 'B. the invitation names the store, its code, and the way in once the link is used');
  const pubFiles = fs.readdirSync(OUT).map(f => fs.readFileSync(path.join(OUT, f), 'utf8')).join('');
  ok(fs.readdirSync(OUT).length === 6 && !/maple's|ann@|sb_secret|made-up|cedar cafe/i.test(pubFiles), 'B. the public files hold no name, email or secret');
  const n = calls.length; r = await run('new-store.mjs', [...one, '--apply']); ok(r.code === 1 && calls.length === n, 'B. the same code can\'t be set up twice');

  psql(A, as('ann@maple.test', `select save_doc('people', '{"pay":"secret-A"}', 0)`));
  ok(last(psql(A, as('ann@maple.test', 'select count(*) from read_docs(array[\'people\'])'))) === '1', 'C. an owner reads her own store');
  ok(last(psql(B, as('ann@maple.test', 'select is_desk_member() or my_role() is not null'))) === 'f', 'C. she is nobody in the other store');
  ok(last(psql(B, as('ann@maple.test', 'select count(*) from app_docs'))) === '0' && !/secret-A/.test(psql(B, 'select coalesce(string_agg(data::text, \' \'), \'\') from app_docs')), 'C. the other store has none of her records');
  let refused = false; try { psql(B, as('ann@maple.test', `select save_doc('people', '{}', 0)`)); } catch(e){ refused = true; } ok(refused, 'C. and she can\'t save there');
  let hidden = false; try { psql(A, as('ann@maple.test', 'select * from project_home')); } catch(e){ hidden = true; } ok(hidden, 'C. the address table can\'t be read from the web');
  r = await run('new-store.mjs', ['--code', 'birch-9', ...one.slice(2), '--ref', 'c'.repeat(20), '--apply']); ok(r.code === 1, 'C. an unknown project is refused');

  makeDb('db_' + 'd'.repeat(20)); const D = 'db_' + 'd'.repeat(20);
  for (const f of ['setup', 'sync', 'private-areas', 'staff-safety', 'ask', 'morning-run']) psql(D, file(f));
  psql(D, `create function public.shopify_tick() returns void language plpgsql as $$ begin perform net.http_post(url := 'https://${HOME}.supabase.co/functions/v1/shopify-sync'); end $$; insert into app_docs(key, data, version) values ('people', '{"kept":1}', 3);`);
  psql(D, file('go-live-everything')); psql(D, file('go-live-everything'));
  ok(psql(D, "select fn_url('mailbox')") === `https://${HOME}.supabase.co/functions/v1/mailbox`, 'D. an older database keeps its own address');
  ok(psql(D, "select data->>'kept', version from app_docs where key='people'") === '1|3', 'D. and its records');
  r = await run('new-store.mjs', ['--code', 'birch-9', ...one.slice(2), '--ref', 'd'.repeat(20), '--apply']); ok(r.code === 1 && /already holds/.test(r.o), 'D. a database with records in it is refused');

  r = await run('update-stores.mjs', ['--apply']); ok(r.code === 0 && /ok cedar-7/.test(r.o) && /ok maple-42/.test(r.o), 'E. every store updates' + (r.code ? ': ' + r.o : ''));
  ok(/secret-A/.test(psql(A, "select data::text from app_docs where key='people'")) && psql(A, "select fn_url('x')").includes(REFS[0]) && psql(A, 'select count(*) from desk_members') === '1', 'E. records, address and people stay');

  const miss = psql(A, `select string_agg(distinct p.tablename || ' ' || c.cmd, ', ') from pg_policies p, lateral unnest(case p.cmd when 'ALL' then array['SELECT','INSERT','UPDATE','DELETE'] else array[p.cmd] end) c(cmd)
    where p.schemaname = 'public' and p.tablename || c.cmd <> 'books_inventoryUPDATE' and 'authenticated' = any(p.roles) and not has_table_privilege('authenticated', format('public.%I', p.tablename), c.cmd)
      and not (c.cmd in ('INSERT','UPDATE') and has_any_column_privilege('authenticated', format('public.%I', p.tablename), c.cmd))`);
  ok(!miss, 'F. every access rule has its table right' + (miss ? ': missing ' + miss : ''));
} catch(e){ ok(false, 'stopped: ' + e.stack); }
finally { api.close(); try { pg(`${BIN}/pg_ctl`, ['-D', DIR + '/data', '-m', 'immediate', 'stop']); } catch(e){} fs.rmSync(DIR, {recursive:true, force:true}); fs.rmSync(OUT, {recursive:true, force:true}); }
console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
