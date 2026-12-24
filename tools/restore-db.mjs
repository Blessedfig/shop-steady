// Puts the store's records back from a nightly backup (made by tools/backup-db.mjs, opened as in docs/BACKUPS.md).
//
//   node tools/restore-db.mjs ./db-backup                      look only: what the backup holds next to what is live now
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
// Needs: SUPABASE_URL, SUPABASE_SERVICE_KEY (Supabase > Project settings > API > service_role). Node 20+.
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2);
const DIR = args.find(a => !a.startsWith('--')), APPLY = args.includes('--apply'), FILES = args.includes('--files');
const ti = args.indexOf('--tables'); const ONLY = ti >= 0 ? String(args[ti + 1] || '').split(',').filter(Boolean) : ['app_docs'];
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_KEY || '';
const NEVER = new Set(['audit_log','app_docs_history','backup_runs','ai_pass','shopify_conn','social_accounts','phone_settings','desk_pin_fails','ai_usage','ask_usage']);
if (!DIR || !fs.existsSync(path.join(DIR, '_summary.json'))){ console.error('Give the opened backup folder (the one with _summary.json).'); process.exit(1); }
if (!URL_ || !KEY){ console.error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY first.'); process.exit(1); }
const H = {apikey:KEY, Authorization:'Bearer '+KEY};
const sum = JSON.parse(fs.readFileSync(path.join(DIR, '_summary.json'), 'utf8'));
console.log(`Backup from ${sum.at}. ${APPLY ? 'PUTTING BACK' : 'Looking only (add --apply to put back)'}: ${ONLY.join(', ')}${FILES ? ' + files' : ''}\n`);

async function liveCount(t){
  const r = await fetch(`${URL_}/rest/v1/${encodeURIComponent(t)}?select=*`, {method:'HEAD', headers:{...H, Prefer:'count=exact', Range:'0-0'}});
  return r.ok ? (r.headers.get('content-range') || '').split('/')[1] : 'n/a (' + r.status + ')';
}
// Logs and ledgers whose ids the database numbers itself can't be put back row by row through the web API without making
// copies; restoring one of those is a SQL Editor job (ask for help), so this tool only reports them.
const NUMBERED = new Set(['books_inventory','business_profile_uses','online_changes','page_assist_uses','phone_outbox','rewards_codes',
  'rewards_holds','rewards_join_log','rewards_ledger','shopify_changes','shopify_sync_log','social_log']);

let bad = 0;
for (const t of ONLY){
  if (NEVER.has(t)){ console.log(`- ${t}: never restored (see the top of this file)`); continue; }
  const f = path.join(DIR, t + '.json');
  if (!fs.existsSync(f)){ console.log(`- ${t}: not in this backup`); continue; }
  const rows = JSON.parse(fs.readFileSync(f, 'utf8'));
  console.log(`- ${t}: ${rows.length} in the backup, ${await liveCount(t)} live now`);
  if (t === 'app_docs') rows.forEach(r => console.log(`    ${r.key.padEnd(14)} version ${r.version}, saved ${r.updated_at} by ${r.updated_by || '?'}`));
  if (!APPLY || !rows.length) continue;
  if (NUMBERED.has(t)){ console.log('    not put back: this one is restored in the SQL Editor (its ids are numbered by the database).'); continue; }
  for (let i = 0; i < rows.length; i += 200){
    const chunk = rows.slice(i, i + 200);
    const r = await fetch(`${URL_}/rest/v1/${encodeURIComponent(t)}`, {method:'POST',
      headers:{...H, 'Content-Type':'application/json', Prefer:'resolution=merge-duplicates,return=minimal'}, body:JSON.stringify(chunk)});
    if (!r.ok){ bad++; console.log(`    could not put back rows ${i}-${i + chunk.length}: ${r.status} ${(await r.text()).slice(0, 200)}`); }
  }
  console.log(`    put back.`);
}

if (FILES){
  const root = path.join(DIR, 'storage');
  const walk = d => fs.existsSync(d) ? fs.readdirSync(d, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
  const all = walk(root);
  console.log(`\nFiles: ${all.length} in the backup.`);
  if (APPLY) for (const full of all){
    const [bucket, ...rest] = path.relative(root, full).split(path.sep);
    const name = rest.join('/');
    const r = await fetch(`${URL_}/storage/v1/object/${encodeURIComponent(bucket)}/${rest.map(encodeURIComponent).join('/')}`, {method:'POST',
      headers:{...H, 'x-upsert':'true', 'Content-Type':'application/octet-stream'}, body:fs.readFileSync(full)});
    if (!r.ok){ bad++; console.log(`    ${bucket}/${name}: ${r.status}`); }
  }
}
console.log(bad ? `\nDone, with ${bad} problem(s) above.` : APPLY ? '\nDone.' : '\nNothing changed.');
process.exit(bad ? 1 : 0);
