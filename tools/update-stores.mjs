#!/usr/bin/env node
// Brings every store's database up to date with supabase/go-live-everything.sql and social-hub.sql (each is safe to run again).
//   node tools/update-stores.mjs                     lists the stores
//   node tools/update-stores.mjs --apply [--code x]  does it, one store at a time; stops at the first problem
//   node tools/update-stores.mjs --refs              prints the project ids (used by the function deploy workflow)
// The home store is not in app/stores/, so it is never included; its owner updates it by hand. Needs SUPABASE_ACCESS_TOKEN.
import { stores, api, sql } from './lib/stores.mjs';
const a = process.argv.slice(2), one = a.includes('--code') ? a[a.indexOf('--code') + 1] : null, list = stores().filter(s => !a.includes('--code') || s.code === one);
if (a.includes('--refs')){ console.log(list.map(s => s.ref).join('\n')); process.exit(0); }
console.log(list.length ? 'Stores: ' + list.map(s => s.code).join(', ') : 'No stores to update.');
if (!a.includes('--apply')){ if (list.length) console.log('Nothing was changed. Add --apply to do it.'); process.exit(0); }
if (!process.env.SUPABASE_ACCESS_TOKEN){ console.error('SUPABASE_ACCESS_TOKEN is missing.'); process.exit(1); }
const sb = api(process.env.SUPABASE_ACCESS_TOKEN);
for (const s of list){
  try { for (const f of ['go-live-everything', 'social-hub']) await sb.query(s.ref, sql(f)); console.log('ok ' + s.code); }
  catch(e){ console.error('Stopped at ' + s.code + ': ' + e.message + '\nStores after it were not changed.'); process.exit(1); }
}
