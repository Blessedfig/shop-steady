// Nightly copy of the store's records from Supabase (run by .github/workflows/nightly-backup.yml).
// Reads every table with the service key and writes one JSON file per table into OUT (default ./db-backup).
// Connection secrets (Shopify, social and phone tokens) are left out on purpose: reconnecting is safer than restoring them.
// Needs: SUPABASE_URL, SUPABASE_SERVICE_KEY. Node 20+.
import fs from 'node:fs'; import path from 'node:path';
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_KEY || '';
const OUT = process.env.OUT || 'db-backup';
if (!URL_ || !KEY){ console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY (repo secrets).'); process.exit(1); }
const SKIP = new Set(['shopify_conn','social_accounts','phone_settings','desk_pin_fails','ai_usage','ask_usage','page_assist_uses','page_assist_cap']);
const H = {apikey:KEY, Authorization:'Bearer '+KEY};
fs.mkdirSync(OUT, {recursive:true});
// The table list comes from the database itself (PostgREST's description of the public schema).
const spec = await (await fetch(URL_ + '/rest/v1/', {headers:H})).json();
const tables = Object.keys(spec.definitions || {}).filter(t => !SKIP.has(t)).sort();
let total = 0; const summary = {};
for (const t of tables){
  const rows = []; const page = 1000;
  for (let from = 0; ; from += page){
    const r = await fetch(`${URL_}/rest/v1/${encodeURIComponent(t)}?select=*`, {headers:{...H, Range:`${from}-${from + page - 1}`, 'Range-Unit':'items'}});
    if (!r.ok){ summary[t] = 'skipped: ' + r.status; break; }
    const batch = await r.json(); rows.push(...batch);
    if (batch.length < page) break;
  }
  if (typeof summary[t] === 'string') continue;
  fs.writeFileSync(path.join(OUT, t + '.json'), JSON.stringify(rows));
  summary[t] = rows.length; total += rows.length;
}
fs.writeFileSync(path.join(OUT, '_summary.json'), JSON.stringify({at:new Date().toISOString(), tables:summary, left_out:[...SKIP]}, null, 1));
console.log(`Backed up ${tables.length} tables, ${total} rows.`);
