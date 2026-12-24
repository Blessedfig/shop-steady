#!/usr/bin/env node
// Brings every store's database up to date with supabase/go-live-everything.sql (safe to run again).
//   node tools/update-stores.mjs                     lists the stores
//   node tools/update-stores.mjs --apply [--code x]  does it, one store at a time; stops at the first problem
//                                                    add --details on your own computer to see the database's own words;
//                                                    without it only the error code shows, because GitHub's log is public
//   node tools/update-stores.mjs --refs              prints the project ids (used by the Go live workflow)
// The home store is not in app/stores/, so it is never included; the Go live workflow updates it. Needs SUPABASE_ACCESS_TOKEN.
import { stores, api, sql } from './lib/stores.mjs';
const a = process.argv.slice(2), one = a.includes('--code') ? a[a.indexOf('--code') + 1] : null, list = stores().filter(s => !a.includes('--code') || s.code === one);
if (a.includes('--refs')){ console.log(list.map(s => s.ref).join('\n')); process.exit(0); }
console.log(list.length ? 'Stores: ' + list.map(s => s.code).join(', ') : 'No stores to update.');
if (!a.includes('--apply')){ if (list.length) console.log('Nothing was changed. Add --apply to do it.'); process.exit(0); }
if (!process.env.SUPABASE_ACCESS_TOKEN){ console.error('SUPABASE_ACCESS_TOKEN is missing.'); process.exit(1); }
const sb = api(process.env.SUPABASE_ACCESS_TOKEN);
for (const s of list){
  try { await sb.query(s.ref, sql('go-live-everything')); console.log('ok ' + s.code); }
  catch(e){ console.error('Stopped at ' + s.code + ': ' + (a.includes('--details') ? e.message : e.status ? 'HTTP ' + e.status + (e.state ? ', SQLSTATE ' + e.state : '') : 'no answer from Supabase') + '\nStores after it were not changed.'); process.exit(1); }
}
