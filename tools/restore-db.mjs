// Puts the store's records back from a nightly backup (made by tools/backup-db.mjs, opened as in docs/BACKUPS.md).
//
//   node tools/restore-db.mjs ./db-backup --all                look only: what the backup holds next to what is live now
//   node tools/restore-db.mjs ./db-backup --all --apply        put everything back: team logins, every table, every file
//   node tools/restore-db.mjs ./db-backup --apply              put back the shared areas (app_docs) only
//   node tools/restore-db.mjs ./db-backup --apply --tables app_docs,store_facts,vendors
//   node tools/restore-db.mjs ./db-backup --apply --files      also upload the saved files again (papers, receipts...)
//
// Safe by design:
//   - Nothing changes without --apply.
//   - Rows are put back on top of what is live (matched by their key); live rows that the backup doesn't have stay.
//   - Each shared area that changes keeps its current copy in the undo list first (supabase/lockdown.sql + safekeep.sql),
//     so a restore can itself be undone from the app (Sign-in safety > Undo a wipe).
//   - The change log, undo copies, backup record and connection tokens are never restored.
//   - It counts what went in, says what was refused and why, and ends with an error if anything is missing.
// Rows go in through restore_rows() (supabase/safekeep.sql), which keeps the ids the database numbers itself and moves
// its counters past them. On a database without it, the tables that can go in the ordinary way still do.
// Needs: SUPABASE_URL, SUPABASE_SERVICE_KEY (Supabase > Project settings > API > service_role). Node 20+.
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2);
const DIR = args.find(a => !a.startsWith('--')), APPLY = args.includes('--apply'), ALL = args.includes('--all'), FILES = ALL || args.includes('--files');
const ti = args.indexOf('--tables');
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_KEY || '';
const NEVER = new Set(['audit_log','app_docs_history','backup_runs','ai_pass','shopify_conn','social_accounts','phone_settings','desk_pin_fails','ai_usage','ask_usage',
  'project_home','setup_applied']); // these two describe the database itself (its own address, which setup it has), so the new one keeps its own
const VIEWS = new Set(['shopify_sales_day','shopify_sellers_30','vendor_directory','vendor_mail_watch']); // they only show other tables; older backups hold them
const stop = m => { console.error(m); process.exit(1); };
const known = new Set(['--apply','--all','--files','--tables']); const odd = args.find(a => a.startsWith('--') && !known.has(a));
if (odd) stop(`"${odd}" is not something this tool knows. Use --all, --tables, --files and --apply.`);
if (ALL && ti >= 0) stop('Use --all or --tables, not both.');
if (!DIR || !fs.existsSync(path.join(DIR, '_summary.json'))) stop('Give the opened backup folder (the one with _summary.json).');
if (!URL_ || !KEY) stop('Set SUPABASE_URL and SUPABASE_SERVICE_KEY first.');
const H = {apikey:KEY, Authorization:'Bearer '+KEY};
const sum = JSON.parse(fs.readFileSync(path.join(DIR, '_summary.json'), 'utf8'));
const num = n => Number(n).toLocaleString('en-US'), many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const missing = []; // what did not go back, in words; anything here means this ends with an error
const wait = ms => new Promise(r => setTimeout(r, ms)), FIRST_WAIT = +(process.env.RETRY_MS || 2000);

// One request, tried up to 4 times when the connection drops or the server is busy.
async function ask(url, opt = {}){
  for (let n = 1; ; n++){
    try {
      const r = await fetch(url, {...opt, headers:{...H, ...opt.headers}, signal:AbortSignal.timeout(120e3)}), text = await r.text();
      let j = null; try { j = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
      if (r.ok || n >= 4 || !(r.status >= 500 || r.status === 429)) return {ok:r.ok, status:r.status, headers:r.headers, j, code:(j && j.code) || '', why:`${r.status} ${(j && (j.message || j.msg || j.error)) || text}`.trim().slice(0, 200)};
    } catch(e){ if (n >= 4) return {ok:false, status:0, j:null, code:'', why:'no answer (' + ((e.cause && e.cause.code) || e.message) + ')'}; }
    await wait(FIRST_WAIT * 2 ** (n - 1));
  }
}
const post = (url, body, headers) => ask(url, {method:'POST', headers:{'Content-Type':'application/json', ...headers}, body:JSON.stringify(body)});
async function liveCount(t){
  const r = await ask(`${URL_}/rest/v1/${encodeURIComponent(t)}?select=*`, {method:'HEAD', headers:{Prefer:'count=exact', Range:'0-0'}});
  return r.ok ? +(r.headers.get('content-range') || '').split('/')[1] : null;
}
async function liveRows(t, cols){
  const r = await ask(`${URL_}/rest/v1/${encodeURIComponent(t)}?select=${cols}&limit=1000`);
  return r.ok && Array.isArray(r.j) ? r.j : [];
}

// ---------- which tables, in which order ----------
const sr = await ask(URL_ + '/rest/v1/');
if (!sr.ok || !sr.j || !(sr.j.definitions || {}).app_docs) stop(`The store's tables are not there (${sr.ok ? 'no app_docs' : sr.why}). Check the address and the service_role key. On a new project, run supabase/go-live-everything.sql in the SQL Editor first.`);
const live = sr.j.definitions;
const linksOf = t => Object.values((live[t] || {}).properties || {}).map(c => (/<fk table='([^']+)'/.exec(c.description || '') || [])[1]).filter(x => x && x !== t);
// Team logins first (a phone that reconnects is only let in when its login is there), then the shared areas, then every
// table after the ones it points to.
function inOrder(list){
  const left = new Set(list), out = [];
  const take = (t, path) => { if (!left.has(t) || path.has(t)) return; path.add(t); linksOf(t).forEach(x => take(x, path)); if (left.delete(t)) out.push(t); };
  ['desk_members', 'app_docs', ...[...list].sort()].forEach(t => take(t, new Set()));
  return out;
}
const inBackup = fs.readdirSync(DIR).filter(f => f.endsWith('.json') && f !== '_summary.json').map(f => f.slice(0, -5));
const ONLY = ALL ? inOrder(inBackup.filter(t => !NEVER.has(t) && !VIEWS.has(t))) : ti >= 0 ? inOrder(new Set(String(args[ti + 1] || '').split(',').filter(Boolean))) : ['app_docs'];

console.log(`Backup from ${sum.at}. Database: ${new URL(URL_).host}`);
console.log(`${APPLY ? 'PUTTING BACK' : 'Looking only (add --apply to put back)'}: ${ALL ? 'everything' : ONLY.join(', ') + (FILES ? ' + files' : '')}\n`);
if (sum.ok === false || (sum.problems || []).length) console.log(`This backup was not complete when it was made:\n  - ${sum.problems.join('\n  - ')}\n`);
if (ALL) for (const [t, n] of Object.entries(sum.tables || {})) if (!NEVER.has(t) && !VIEWS.has(t) && !inBackup.includes(t))
  missing.push(`${t}: not in this backup (${typeof n === 'string' ? n : 'the file is gone'})`);

// ---------- putting rows in ----------
let byFunction = true; const dropCols = {};
// null when they went in, else {code, why}
async function send(t, rows){
  if (byFunction){
    const r = await post(URL_ + '/rest/v1/rpc/restore_rows', {p_table:t, p_rows:rows});
    if (r.ok) return Number(r.j) === rows.length ? null : {code:'short', why:`the database took ${r.j} of ${rows.length}`};
    if (!(r.code === 'PGRST202' || (r.status === 404 && !r.code))) return r;
    byFunction = false;
    console.log('    This database has no restore_rows function yet, so some tables can\'t go back. To fix that, run supabase/go-live-everything.sql in the SQL Editor, then run this again.');
  }
  for (;;){
    const cols = dropCols[t] || [];
    const r = await post(`${URL_}/rest/v1/${encodeURIComponent(t)}`, cols.length ? rows.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => !cols.includes(k)))) : rows, {Prefer:'resolution=merge-duplicates,return=minimal'});
    if (r.ok) return null;
    // a column the database works out by itself: leave it to the database
    const c = r.code === '428C9' && /generated column/i.test(JSON.stringify(r.j)) && (/column "([^"]+)"/.exec(r.why) || [])[1];
    if (c && !cols.includes(c)){ dropCols[t] = [...cols, c]; continue; }
    return r.code === '428C9' ? {code:r.code, why:'the database numbers these itself, so they need the restore_rows function'} : r;
  }
}
// Pieces of at most 200 rows and about 4 MB (photos are long).
function pieces(rows){
  const out = []; let now = [], size = 0;
  for (const r of rows){ const n = JSON.stringify(r).length; if (now.length && (now.length >= 200 || size + n > 4e6)){ out.push(now); now = []; size = 0; } now.push(r); size += n; }
  if (now.length) out.push(now); return out;
}
// A refused piece is tried once more after the rest (a row can point to one further down), then split to find the bad rows.
async function putBack(t, rows){
  let todo = pieces(rows), done = 0; const why = {};
  for (let before = Infinity; todo.length && todo.length < before; ){
    before = todo.length; const again = [];
    for (const p of todo){ const e = await send(t, p); if (!e) done += p.length; else again.push({p, e}); }
    todo = again.map(x => x.p);
    if (again.length && again.every(x => x.e.code === '428C9' || x.e.status === 0)){ again.forEach(({p, e}) => { why[e.why] = (why[e.why] || 0) + p.length; }); return {done, why}; }
  }
  const split = async p => {
    const e = await send(t, p);
    if (!e){ done += p.length; return; }
    if (p.length === 1){ why[e.why] = (why[e.why] || 0) + 1; return; }
    const half = p.length >> 1; await split(p.slice(0, half)); await split(p.slice(half));
  };
  for (const p of todo) await split(p);
  return {done, why};
}

// ---------- things to get right for a few tables ----------
const notes = [];
// Who gets back in: someone taken off the team after the backup was made is in it.
async function sayTeam(rows){
  const now = new Map((await liveRows('desk_members', 'email,role')).map(r => [r.email, r.role]));
  const back = rows.filter(r => !now.has(r.email)), moved = rows.filter(r => now.has(r.email) && now.get(r.email) !== r.role);
  if (back.length){
    console.log(`    These people are not on the team list now and ${APPLY ? 'get' : 'would get'} their access back: ${back.map(r => `${r.name || r.email} (${r.role})`).join(', ')}`);
    notes.push('Check the team list. The backup brings back anyone who was on it that night. If someone has left since, remove them on the Team screen now, before the phones are back on.');
  }
  if (moved.length) console.log(`    These people ${APPLY ? 'get' : 'would get'} their level from the backup: ${moved.map(r => `${r.name || r.email} (${now.get(r.email)} now, ${r.role} in the backup)`).join(', ')}`);
}
// A phone keeps its own copy with a version number and only looks for a higher one. The time in seconds is higher than any
// number an area can have reached, so every phone takes the restored copy and adds its own changes on top.
async function newVersions(rows){
  const now = new Map((await liveRows('app_docs', 'key,version')).map(r => [r.key, +r.version])), t = Math.floor(Date.now() / 1000);
  return rows.map(r => ({...r, version:Math.max(t, (now.get(r.key) || 0) + 1, +r.version || 0)}));
}
// Rewards members are tied to their sign-in, and sign-ins are not in the backup. Members without one get a new sign-in
// under the same id and email (no email is sent; they sign in with a code as always). Someone who already signed up again
// has a new id, so their points move to it.
const newId = {};
async function memberLogins(rows){
  const ids = new Set(), byEmail = new Map();
  for (let page = 1; ; page++){
    const r = await ask(`${URL_}/auth/v1/admin/users?page=${page}&per_page=500`), list = (r.j && r.j.users) || [];
    if (!r.ok){ console.log(`    The list of sign-ins could not be read (${r.why}), so members whose sign-in is gone may be refused.`); return; }
    list.forEach(u => { ids.add(u.id); if (u.email) byEmail.set(u.email.toLowerCase(), u.id); });
    if (list.length < 500) break;
  }
  const gone = rows.filter(r => !ids.has(r.user_id)), again = gone.filter(r => byEmail.has(r.email)), make = gone.filter(r => !byEmail.has(r.email));
  again.forEach(r => { newId[r.user_id] = byEmail.get(r.email); });
  if (again.length) console.log(`    ${many(again.length, 'member')} signed up again since: their points go to the new sign-in.`);
  if (make.length) console.log(`    ${many(make.length, 'member')} without a sign-in here: a new one ${APPLY ? 'is' : 'would be'} made with the same email (no email is sent).`);
  if (APPLY) for (const r of make){
    const x = await post(URL_ + '/auth/v1/admin/users', {id:r.user_id, email:r.email, email_confirm:true});
    if (!x.ok) console.log(`    No sign-in could be made for member ${r.member_no}: ${x.why}`);
    else if (x.j && x.j.id && x.j.id !== r.user_id) newId[r.user_id] = x.j.id;
  }
}
// Texts and store changes that were waiting that night went out long ago (or no longer fit). They go back as not sent.
function calm(t, rows){
  let n = 0;
  const out = rows.map(r => {
    if (t === 'phone_outbox' && !r.sent_at && r.tries < 3){ n++; return {...r, tries:3, error:'From a backup, so not sent'}; }
    if (t === 'shopify_changes' && r.status === 'pending' && r.auto_rule){ n++; return {...r, status:'dropped', error:'From a backup, so not sent'}; }
    return r;
  });
  if (n) console.log(`    ${num(n)} still waiting to go out that night: put back as not sent, so nothing old goes out now.`);
  return out;
}

const COUNTED = {purchase_orders:'purchase orders', auto_receipts:'automatic check-ins'}; // ids with a counter that only the function can move on
let rowsIn = 0, rowsAll = 0, hadRows = 0;
for (const t of ONLY){
  if (NEVER.has(t)){ console.log(`- ${t}: never restored (see the top of this file)`); continue; }
  if (VIEWS.has(t)){ console.log(`- ${t}: only shows other tables, nothing to put back`); continue; }
  const f = path.join(DIR, t + '.json');
  if (!fs.existsSync(f)){ console.log(`- ${t}: not in this backup`); missing.push(`${t}: not in this backup`); continue; }
  let rows = JSON.parse(fs.readFileSync(f, 'utf8')); rowsAll += rows.length;
  if (!live[t]){ if (rows.length){ console.log(`- ${t}: ${num(rows.length)} in the backup, but this database has no such table`); missing.push(`${t}: ${many(rows.length, 'row')}, this database has no such table (run supabase/go-live-everything.sql first)`); } continue; }
  const n0 = await liveCount(t); if (n0 && rows.length) hadRows++;
  console.log(`- ${t}: ${num(rows.length)} in the backup, ${n0 === null ? '?' : num(n0)} live now`);
  if (t === 'app_docs' && rows.length) rows.forEach(r => console.log(`    ${r.key.padEnd(14)} version ${r.version}, saved ${r.updated_at} by ${r.updated_by || '?'}`));
  if (!rows.length) continue;
  if (t === 'desk_members') await sayTeam(rows);
  if (t === 'rewards_members') await memberLogins(rows);
  if (!APPLY) continue;
  if (t === 'app_docs') rows = await newVersions(rows);
  if (/^rewards_/.test(t)) rows = rows.map(r => newId[r.user_id] ? {...r, user_id:newId[r.user_id]} : r);
  const {done, why} = await putBack(t, calm(t, rows));
  rowsIn += done;
  console.log(`    put back ${num(done)} of ${num(rows.length)}${done === rows.length ? '' : '. Refused:'}`);
  Object.entries(why).forEach(([w, n]) => console.log(`      ${num(n)}: ${w}`));
  if (done < rows.length) missing.push(`${t}: ${num(rows.length - done)} of ${many(rows.length, 'row')} refused (${Object.keys(why)[0]})`);
  if (!byFunction && COUNTED[t]) missing.push(`the counter for ${COUNTED[t]}: without the restore_rows function the next one would get a number that is already used`);
}
// Look once more when it is all in: nothing that went in may have been taken out again.
if (APPLY && ALL) for (const t of ONLY){
  if (!live[t]) continue;
  const want = JSON.parse(fs.readFileSync(path.join(DIR, t + '.json'), 'utf8')).length, n = want ? await liveCount(t) : 0;
  if (n !== null && n < want && !missing.some(m => m.startsWith(t + ':'))) missing.push(`${t}: only ${num(n)} of ${num(want)} there at the end`);
}

// ---------- files ----------
// Each file store only takes the kinds of file it is meant for, so each file goes up as what it is.
const TYPES = {pdf:'application/pdf', jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', heic:'image/heic', gif:'image/gif', json:'application/json',
  csv:'text/csv', txt:'text/plain', tsv:'text/tab-separated-values', xml:'application/xml', zip:'application/zip', xls:'application/vnd.ms-excel',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
function typeOf(name, b){
  const byName = TYPES[(/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase()]; if (byName) return byName;
  const s = b.subarray(0, 12).toString('latin1');
  return s.startsWith('%PDF') ? TYPES.pdf : s.startsWith('\xff\xd8\xff') ? TYPES.jpg : s.startsWith('\x89PNG') ? TYPES.png : /^RIFF.{4}WEBP/s.test(s) ? TYPES.webp : /^.{4}ftyp(heic|heix|mif1)/s.test(s) ? TYPES.heic : 'application/octet-stream';
}
let filesIn = 0, filesAll = 0;
if (FILES){
  const root = path.join(DIR, 'storage');
  const walk = d => fs.existsSync(d) ? fs.readdirSync(d, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
  const all = walk(root); filesAll = all.length;
  console.log(`\nFiles: ${num(all.length)} in the backup.`);
  const listed = Object.values(sum.files || {}).reduce((n, l) => n + l.length, 0);
  if (listed > all.length) missing.push(`${many(listed - all.length, 'file')} listed in the backup but not in the folder`);
  if (APPLY){
    for (const full of all){
      const [bucket, ...rest] = path.relative(root, full).split(path.sep), body = fs.readFileSync(full);
      const r = await ask(`${URL_}/storage/v1/object/${encodeURIComponent(bucket)}/${rest.map(encodeURIComponent).join('/')}`, {method:'POST',
        headers:{'x-upsert':'true', 'Content-Type':typeOf(rest[rest.length - 1], body)}, body});
      if (r.ok) filesIn++; else { console.log(`    refused: ${bucket}/${rest.join('/')}: ${r.why}`); missing.push(`file ${bucket}/${rest.join('/')} (${r.why})`); }
    }
    console.log(`    put back ${num(filesIn)} of ${num(all.length)}`);
  }
}

if (ALL){
  if (hadRows && !APPLY) notes.push(`This database already has records in ${many(hadRows, 'table')}. A live row with the same key as one in the backup is replaced by the older one.`);
  notes.push('Not in any backup, so set these up again: everyone\'s sign-in (same emails as before), door codes, the phone line settings, and the connections to Shopify, social pages and AI apps.');
}
if (notes.length) console.log('\nGood to know:\n- ' + notes.join('\n- '));
const got = [ONLY.length ? `${num(rowsIn)} of ${many(rowsAll, 'row')}` : '', FILES ? `${num(filesIn)} of ${many(filesAll, 'file')}` : ''].filter(Boolean).join(' and ');
if (missing.length) console.log(`\n${APPLY ? `NOT everything is back. Put back ${got}. Missing` : 'Nothing changed. This would be missing'}:\n- ${missing.join('\n- ')}`);
else console.log(APPLY ? `\nDone. Put back ${got}.` : '\nNothing changed.');
process.exit(missing.length ? 1 : 0);
