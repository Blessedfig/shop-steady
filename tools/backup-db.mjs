// Nightly copy of the store's records from Supabase (run by .github/workflows/nightly-backup.yml).
// Reads every table with the service key and writes one JSON file per table into OUT (default ./db-backup),
// then copies every uploaded file (business papers, receipt photos, vendor feeds, social pictures) into OUT/storage/.
// Connection secrets (Shopify, social and phone tokens) are left out on purpose: reconnecting is safer than restoring them.
// At the end it records the run in public.backup_runs (supabase/safekeep.sql), so the app's Sign-in safety screen can say
// when the last good backup was, and warn when backups stop.
// Needs: SUPABASE_URL, SUPABASE_SERVICE_KEY. Node 20+. Optional: SKIP_FILES=1 to copy tables only.
import fs from 'node:fs'; import path from 'node:path';
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_KEY || '';
const OUT = process.env.OUT || 'db-backup';
if (!URL_ || !KEY){ console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY (repo secrets).'); process.exit(1); }
const SKIP = new Set(['ai_pass','shopify_conn','social_accounts','phone_settings','desk_pin_fails','store_doors','ai_usage','ask_usage','page_assist_uses','page_assist_cap','backup_runs']);
const H = {apikey:KEY, Authorization:'Bearer '+KEY};
fs.mkdirSync(OUT, {recursive:true});
const problems = [];

async function record(ok, tables, rows, files){
  try {
    const r = await fetch(URL_ + '/rest/v1/backup_runs', {method:'POST', headers:{...H, 'Content-Type':'application/json', Prefer:'return=minimal'},
      body:JSON.stringify({ok, tables, rows_n:rows, files, note:problems.length ? problems.join('; ').slice(0, 480) : null})});
    if (!r.ok) console.log('Could not record the run (supabase/safekeep.sql not run yet?): ' + r.status);
  } catch(e){ console.log('Could not record the run: ' + e.message); }
}

let total = 0, tables = [], files = 0;
try {
  // The table list comes from the database itself (PostgREST's description of the public schema).
  const sr = await fetch(URL_ + '/rest/v1/', {headers:H});
  if (!sr.ok) throw new Error('Supabase answered ' + sr.status + '. Check SUPABASE_URL and SUPABASE_SERVICE_KEY.');
  const spec = await sr.json();
  tables = Object.keys(spec.definitions || {}).filter(t => !SKIP.has(t)).sort();
  // A key that may not see the records must never leave an empty "good" backup behind.
  if (!tables.includes('app_docs')) throw new Error('The key can\'t see the store\'s records. Use the service_role (secret) key.');
  // Read in key order, so a row saved while we page through a long table isn't missed.
  const keyOf = t => Object.entries(spec.definitions[t].properties || {}).filter(([, c]) => /<pk\/>/.test(c.description || '')).map(([n]) => n).join(',');
  const summary = {};
  for (const t of tables){
    const rows = [], page = 1000, order = keyOf(t);
    for (let from = 0; ; from += page){
      const r = await fetch(`${URL_}/rest/v1/${encodeURIComponent(t)}?select=*${order ? '&order=' + encodeURIComponent(order) : ''}`, {headers:{...H, Range:`${from}-${from + page - 1}`, 'Range-Unit':'items'}});
      if (!r.ok){ summary[t] = 'skipped: ' + r.status; break; }
      const batch = await r.json(); rows.push(...batch);
      if (batch.length < page) break;
    }
    if (typeof summary[t] === 'string'){ problems.push(t + ' ' + summary[t]); continue; }
    fs.writeFileSync(path.join(OUT, t + '.json'), JSON.stringify(rows));
    summary[t] = rows.length; total += rows.length;
  }
  if (typeof summary.app_docs !== 'number') throw new Error('The store\'s main records could not be read: ' + summary.app_docs);

  // Uploaded files, bucket by bucket (Supabase Storage). Folders are listed one level at a time.
  const fileList = {};
  if (!process.env.SKIP_FILES){
    const br = await fetch(URL_ + '/storage/v1/bucket', {headers:H});
    const buckets = br.ok ? await br.json() : [];
    if (!br.ok) problems.push('file list ' + br.status);
    for (const b of buckets){
      fileList[b.id] = [];
      const walk = async prefix => {
        for (let offset = 0; ; offset += 100){
          const r = await fetch(`${URL_}/storage/v1/object/list/${encodeURIComponent(b.id)}`, {method:'POST', headers:{...H, 'Content-Type':'application/json'},
            body:JSON.stringify({prefix, limit:100, offset, sortBy:{column:'name', order:'asc'}})});
          if (!r.ok){ problems.push(`files in ${b.id}/${prefix} ${r.status}`); return; }
          const items = await r.json();
          for (const it of items){
            const name = prefix ? prefix + '/' + it.name : it.name;
            if (!it.id){ await walk(name); continue; }            // a folder
            const safe = name.split('/').filter(p => p && p !== '..' && p !== '.').join('/');
            const d = await fetch(`${URL_}/storage/v1/object/${encodeURIComponent(b.id)}/${safe.split('/').map(encodeURIComponent).join('/')}`, {headers:H});
            if (!d.ok){ problems.push(`file ${b.id}/${safe} ${d.status}`); continue; }
            const dest = path.join(OUT, 'storage', b.id, safe);
            fs.mkdirSync(path.dirname(dest), {recursive:true});
            fs.writeFileSync(dest, Buffer.from(await d.arrayBuffer()));
            fileList[b.id].push(safe); files++;
          }
          if (items.length < 100) return;
        }
      };
      await walk('');
    }
  }
  fs.writeFileSync(path.join(OUT, '_summary.json'), JSON.stringify({at:new Date().toISOString(), tables:summary, files:fileList, left_out:[...SKIP], problems}, null, 1));
  console.log(`Backed up ${tables.length} tables, ${total} rows, ${files} files.` + (problems.length ? ' Problems: ' + problems.join('; ') : ''));
  await record(true, tables.length, total, files);
} catch(e){
  problems.push(String(e.message || e));
  await record(false, tables.length, total, files);
  console.error('Backup failed: ' + e.message); process.exit(1);
}
