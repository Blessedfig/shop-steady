// Nightly copy of the store's records from Supabase (run by .github/workflows/nightly-backup.yml).
// Reads every table with the service key and writes one JSON file per table into OUT (default ./db-backup),
// then copies every uploaded file (business papers, receipt photos, vendor feeds, social pictures) into OUT/storage/.
// Connection secrets (Shopify, social and phone tokens) are left out on purpose: reconnecting is safer than restoring them.
// Every table is read in key order, a page at a time, and its rows are counted against the database before and after. A
// request that fails is tried again. If any table or file still could not be copied, the rest is kept (the job locks it
// too, as a PARTIAL copy) but the run is recorded as failed and this ends with an error, so it never looks like a good one.
// The run is recorded in public.backup_runs (supabase/safekeep.sql), so the app's Sign-in safety screen can say when the
// last good backup was, and warn when backups stop or fail.
// Needs: SUPABASE_URL, SUPABASE_SERVICE_KEY. Node 20+. Optional: SKIP_FILES=1 to copy tables only.
import fs from 'node:fs'; import path from 'node:path';
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_KEY || '';
const OUT = process.env.OUT || 'db-backup';
if (!URL_ || !KEY){ console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY (repo secrets).'); process.exit(1); }
// Left out on purpose: tokens, passes, door codes and the app's own counters.
const SKIP = new Set(['ai_pass','shopify_conn','social_accounts','phone_settings','desk_pin_fails','store_doors','ai_usage','ask_usage','page_assist_uses','page_assist_cap','backup_runs']);
// Views: they only show what is in the tables, so there is nothing in them to copy (or to put back).
const VIEWS = new Set(['shopify_sales_day','shopify_sellers_30','vendor_directory','vendor_mail_watch']);
const H = {apikey:KEY, Authorization:'Bearer '+KEY};
fs.mkdirSync(OUT, {recursive:true});
const problems = [];
const wait = ms => new Promise(r => setTimeout(r, ms));
const FIRST_WAIT = +(process.env.RETRY_MS || 2000), STOP_AT = Date.now() + 14 * 60e3; // the job itself is stopped at 20 minutes

// One request, tried up to 4 times when the connection drops, the answer is cut off or the server is busy.
// use(r) reads the answer, so a download that breaks halfway is tried again too.
async function ask(url, opt, use){
  for (let n = 1; ; n++){
    if (Date.now() > STOP_AT && !url.endsWith('/backup_runs')) return {ok:false, status:'ran out of time'};
    let why, again = true;
    try {
      const r = await fetch(url, {...opt, headers:{...H, ...(opt && opt.headers)}, signal:AbortSignal.timeout(60e3)});
      if (r.ok) return {ok:true, status:r.status, headers:r.headers, body:use ? await use(r) : null};
      why = r.status; again = r.status >= 500 || r.status === 429 || r.status === 408;
      await r.arrayBuffer().catch(() => {});
    } catch(e){ why = e.name === 'TimeoutError' ? 'no answer' : (e.cause && e.cause.code) || e.message; }
    if (!again || n >= 4) return {ok:false, status:why};
    await wait(FIRST_WAIT * 2 ** (n - 1));
  }
}
const asJson = r => r.json(), asBytes = async r => Buffer.from(await r.arrayBuffer());

async function record(ok, tables, rows, files){
  const r = await ask(URL_ + '/rest/v1/backup_runs', {method:'POST', headers:{'Content-Type':'application/json', Prefer:'return=minimal'},
    body:JSON.stringify({ok, tables, rows_n:rows, files, note:problems.length ? problems.join('; ').slice(0, 480) : null})});
  if (!r.ok) console.log('Could not record the run (supabase/safekeep.sql not run yet?): ' + r.status);
}

// ---------- one table ----------
const total_ = r => { const n = (r.headers.get('content-range') || '').split('/')[1]; return /^\d+$/.test(n || '') ? +n : null; };
const quoted = v => '"' + String(v).replace(/[\\"]/g, '\\$&') + '"';
// The rows after this one, in key order: a > x, or a = x and b > y, and so on for a key of several columns.
const after = (keys, row) => keys.length === 1 ? `&${encodeURIComponent(keys[0])}=gt.${encodeURIComponent(row[keys[0]])}`
  : '&or=' + encodeURIComponent('(' + keys.map((k, i) => { const parts = [...keys.slice(0, i).map(x => `${x}.eq.${quoted(row[x])}`), `${k}.gt.${quoted(row[k])}`];
    return parts.length > 1 ? `and(${parts.join(',')})` : parts[0]; }).join(',') + ')');
async function readOnce(t, keys){
  const url = `${URL_}/rest/v1/${encodeURIComponent(t)}?select=*`, rows = [];
  let page = 1000, before = null, last = null;
  const count = async () => { const r = await ask(url, {method:'HEAD', headers:{Prefer:'count=exact', Range:'0-0', 'Range-Unit':'items'}}); return r.ok ? {n:total_(r)} : {error:r.status}; };
  { const c = await count(); if (c.error) return c; before = c.n; }
  for (;;){
    // no key to go by: by position, which is all there is
    const r = await ask(url + (keys.length ? `&order=${encodeURIComponent(keys.join(','))}&limit=${page}${last ? after(keys, last) : ''}` : `&limit=${page}&offset=${rows.length}`), {}, asJson);
    if (!r.ok && page > 100 && !/^4/.test(r.status)){ page = 100; continue; } // long rows (emails, photos): ask for fewer at a time
    if (!r.ok) return {error:r.status};
    if (!Array.isArray(r.body)) return {error:'an answer that is not a list'};
    if (!r.body.length) break;                       // only an empty page is the end: the server may hand out fewer than asked
    for (const x of r.body) rows.push(x);
    last = r.body[r.body.length - 1];
  }
  const c = await count(); if (c.error) return c;
  return {rows, least:before === null || c.n === null ? null : Math.min(before, c.n)};
}
// Fewer rows than the table held both before and after means some were missed: read it again.
async function readTable(t, keys){
  let got;
  for (let n = 1; n <= 3; n++){
    got = await readOnce(t, keys);
    if (got.error) return got;
    if (got.least !== null && got.rows.length >= got.least) return got;
  }
  return got.least === null ? {...got, short:'its rows could not be counted'} : {...got, short:`only ${got.rows.length} of ${got.least} rows`};
}

let total = 0, tables = [], files = 0;
try {
  // The table list comes from the database itself (PostgREST's description of the public schema).
  const sr = await ask(URL_ + '/rest/v1/', {}, asJson);
  if (!sr.ok) throw new Error('Supabase answered ' + sr.status + '. Check SUPABASE_URL and SUPABASE_SERVICE_KEY.');
  const spec = sr.body;
  tables = Object.keys(spec.definitions || {}).filter(t => !SKIP.has(t) && !VIEWS.has(t)).sort();
  // A key that may not see the records must never leave an empty "good" backup behind.
  if (!tables.includes('app_docs')) throw new Error('The key can\'t see the store\'s records. Use the service_role (secret) key.');
  const keyOf = t => Object.entries(spec.definitions[t].properties || {}).filter(([, c]) => /<pk\/>/.test(c.description || '')).map(([n]) => n);
  const summary = {};
  for (const t of tables){
    const got = await readTable(t, keyOf(t));
    if (got.error){ summary[t] = 'not copied: ' + got.error; problems.push(`${t} not copied (${got.error})`); continue; }
    if (got.short) problems.push(`${t}: ${got.short}`);
    fs.writeFileSync(path.join(OUT, t + '.json'), JSON.stringify(got.rows));
    summary[t] = got.rows.length; total += got.rows.length;
  }

  // Uploaded files, bucket by bucket (Supabase Storage). Folders are listed one level at a time.
  const fileList = {};
  if (!process.env.SKIP_FILES){
    const br = await ask(URL_ + '/storage/v1/bucket', {}, asJson);
    if (!br.ok) problems.push(`the list of file folders (${br.status})`);
    for (const b of br.body || []){
      fileList[b.id] = [];
      const list = (prefix, offset, search) => ask(`${URL_}/storage/v1/object/list/${encodeURIComponent(b.id)}`, {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({prefix, limit:100, offset, sortBy:{column:'name', order:'asc'}, ...(search ? {search} : {})})}, asJson);
      const walk = async prefix => {
        for (let offset = 0; ; offset += 100){
          const r = await list(prefix, offset);
          if (!r.ok){ problems.push(`files in ${b.id}/${prefix} (${r.status})`); return; }
          for (const it of r.body){
            const name = prefix ? prefix + '/' + it.name : it.name;
            if (!it.id){ await walk(name); continue; }            // a folder
            const safe = name.split('/').filter(p => p && p !== '..' && p !== '.').join('/');
            const d = await ask(`${URL_}/storage/v1/object/${encodeURIComponent(b.id)}/${safe.split('/').map(encodeURIComponent).join('/')}`, {}, asBytes);
            if (!d.ok){
              // taken away by someone since the list was made: nothing is missing
              const again = await list(prefix, 0, it.name);
              if (again.ok && !again.body.some(x => x.name === it.name)) continue;
              problems.push(`file ${b.id}/${safe} (${d.status})`); continue;
            }
            const dest = path.join(OUT, 'storage', b.id, safe);
            fs.mkdirSync(path.dirname(dest), {recursive:true});
            fs.writeFileSync(dest, d.body);
            fileList[b.id].push(safe); files++;
          }
          if (r.body.length < 100) return;
        }
      };
      await walk('');
    }
  }
  const good = !problems.length;
  fs.writeFileSync(path.join(OUT, '_summary.json'), JSON.stringify({ok:good, at:new Date().toISOString(), tables:summary, files:fileList, left_out:[...SKIP], problems}, null, 1));
  await record(good, tables.length, total, files);
  if (good) console.log(`Backed up ${tables.length} tables, ${total} rows, ${files} files.`);
  else {
    console.error(`This backup is NOT complete. Copied ${total} rows and ${files} files, but not:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
} catch(e){
  problems.push(String(e.message || e));
  await record(false, tables.length, total, files);
  console.error('Backup failed: ' + e.message); process.exit(1);
}
