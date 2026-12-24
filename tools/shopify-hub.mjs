#!/usr/bin/env node
// Sets up and looks after shopify-hub, the front door of the public Shopify app. See docs/SHOPIFY-HUB.md.
//
//   node tools/shopify-hub.mjs --setup --hub <project id> --client-id <Shopify Client ID> --site https://<our host>/app/
//        prepares the hub's own (empty) Supabase project and fills the addresses into the three public-app files
//   node tools/shopify-hub.mjs --store maple-42 [--billing]
//        lets a store use the app: gives the store and the hub a key only they share. Again = a new key.
//        --billing: Shopify charges this store, so the buttons follow its Shopify plan
//   node tools/shopify-hub.mjs --status            which shops are linked, and messages still waiting for a store
// The first two only say what they would do until you add --apply.
// Needs SUPABASE_ACCESS_TOKEN, and for --setup HUB_SHOPIFY_CLIENT_SECRET, in the environment. Never on the command line.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
import { ROOT, REF, HOME_REF, sql, quote, stores, api } from './lib/stores.mjs';

const args = {}, argv = process.argv.slice(2), FLAGS = ['setup', 'status', 'apply', 'billing'], VALUES = ['hub', 'client-id', 'site', 'store'];
function stop(m){ console.error(m); process.exit(1); }
for (let i = 0; i < argv.length; i++){ const k = argv[i].replace(/^--/, '');
  if (FLAGS.includes(k)) args[k] = true; else if (VALUES.includes(k) && argv[i + 1] && !argv[i + 1].startsWith('--')) args[k] = argv[++i]; else stop('Unknown or empty option: ' + argv[i]); }
const OUT = process.env.HUB_FILES || ROOT, file = f => path.join(OUT, f);
const FILES = { hub:'shopify-app/shared/hub.js', toml:'shopify-app/shopify.app.public.toml', page:'app/shopify-store.html' };
const saved = (fs.readFileSync(file(FILES.hub), 'utf8').match(/https:\/\/([a-z0-9]{20})\.supabase\.co/) || [])[1], hub = args.hub || saved;
if (!REF.test(hub || '')) stop('--hub: the hub\'s 20-letter Supabase project id');
if (hub === HOME_REF || stores().some(s => s.ref === hub)) stop('That project is a store. The hub needs its own, so no store\'s records sit next to it.');
if (!args.setup && !args.store && !args.status) stop('Say --setup, --store <code> or --status.');
const token = process.env.SUPABASE_ACCESS_TOKEN, sb = api(token), need = () => { if (!token) stop('SUPABASE_ACCESS_TOKEN is missing.'); };
const HUB = `https://${hub}.supabase.co`;

try {
  if (args.status){ need();
    const rows = await sb.query(hub, `select s.code, h.shop, h.linked_at::date::text as linked, h.uninstalled_at::date::text as removed from hub_stores s left join hub_shops h on h.ref = s.ref order by s.code`);
    rows.forEach(r => console.log(`${r.code}  ${r.shop || 'not linked'}${r.removed ? '  app removed ' + r.removed : r.linked ? '  since ' + r.linked : ''}`));
    const late = await sb.query(hub, `select topic, shop, got_at::date::text as got, tries, note from hub_events where done_at is null order by got_at`);
    console.log(late.length ? 'WAITING, a store has not taken these yet (privacy requests have a 30-day limit):' : 'No messages waiting.');
    late.forEach(r => console.log(`  ${r.got}  ${r.topic}  ${r.shop}  ${r.tries} tries  ${r.note || ''}`));
    process.exit(late.length ? 2 : 0);
  }
  if (args.setup){
    const id = args['client-id'], site = String(args.site || '').replace(/\/?$/, '/'), secret = process.env.HUB_SHOPIFY_CLIENT_SECRET;
    if (!/^[a-f0-9]{32}$/.test(id || '')) stop('--client-id: the public app\'s Client ID (32 letters and numbers)');
    if (id === (fs.readFileSync(path.join(ROOT, 'shopify-app/shopify.app.toml'), 'utf8').match(/client_id = "(\w+)"/) || [])[1]) stop('That is the home store\'s private app. The public app is a second one.');
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/([\w-]+\/)*$/.test(site)) stop('--site: where the app\'s pages are, like https://app.example.com/app/');
    console.log(`Hub project ${hub}\n  Database    shopify-hub.sql\n  Settings    HUB_SHOPIFY_CLIENT_ID, HUB_SHOPIFY_CLIENT_SECRET\n  Function    shopify-hub\n  Files       ${Object.values(FILES).join(', ')}`);
    if (!args.apply){ console.log('\nNothing was changed. Add --apply to do it.'); process.exit(0); }
    need(); if (!secret) stop('HUB_SHOPIFY_CLIENT_SECRET is missing.');
    const [t] = await sb.query(hub, `select to_regclass('public.app_docs') is not null as store`); if (t.store) throw new Error('that project is set up as a store');
    await sb.query(hub, sql('shopify-hub'));
    await sb.query(hub, `insert into public.hub_home (id, url) values (1, ${quote(HUB)}) on conflict (id) do update set url = excluded.url`);
    await sb.post(hub, '/secrets', [{name:'HUB_SHOPIFY_CLIENT_ID', value:id}, {name:'HUB_SHOPIFY_CLIENT_SECRET', value:secret}]);
    if (!process.env.SKIP_FUNCTIONS) execFileSync('bash', [path.join(ROOT, 'tools/deploy-functions.sh'), hub, 'shopify-hub'], {cwd:ROOT, stdio:'inherit'});
    const edit = (f, fn) => fs.writeFileSync(file(f), fn(fs.readFileSync(file(f), 'utf8')));
    edit(FILES.hub, s => s.replace(/HUB = '[^']*'/, `HUB = '${HUB}/functions/v1/shopify-hub'`));
    edit(FILES.toml, s => s.replace(/client_id = "[^"]*"/, `client_id = "${id}"`).replace(/https:\/\/[^"]*shopify-store\.html/g, site + 'shopify-store.html').replace(/https:\/\/[^"]*\/webhooks/g, HUB + '/functions/v1/shopify-hub/webhooks'));
    edit(FILES.page, s => s.replace(/(shopify-api-key" content=")[^"]*/, '$1' + id).replace(/(stube-hub" content=")[^"]*/, `$1${HUB}/functions/v1/shopify-hub`));
    console.log('\nDone. Commit the three files, then: cd shopify-app && npx shopify app deploy --config public');
  }
  if (args.store){
    const st = stores().find(s => s.code === args.store); if (!st) stop('No store "' + args.store + '" in app/stores/. Make it with tools/new-store.mjs first.');
    console.log(`Store "${st.code}" (${st.ref}) and hub ${hub}: a new shared key${args.billing ? ', plans billed by Shopify' : ''}`);
    if (args.billing) console.log(`  Shopify will charge this store, so our own billing must not: also set billed_by to "shopify" for "${st.code}" in the billing function, or it is charged twice.\n  Settle first what the Shopify plans include: our billing opens the whole app to a store marked "shopify".`);
    if (!args.apply){ console.log('\nNothing was changed. Add --apply to do it.'); process.exit(0); } need();
    const [has] = await sb.query(st.ref, `select to_regclass('public.privacy_requests') is not null as ok`); if (!has.ok) throw new Error('the store\'s database needs updating first: node tools/update-stores.mjs --apply --code ' + st.code);
    const [n] = await sb.query(st.ref, 'select store_name from public.rewards_program where id = 1'), key = crypto.randomBytes(32).toString('hex');
    await sb.query(hub, `insert into public.hub_stores (ref, code, name, key) values (${quote(st.ref)}, ${quote(st.code)}, ${quote(String(n.store_name).slice(0, 60))}, ${quote(key)}) on conflict (ref) do update set code = excluded.code, name = excluded.name, key = excluded.key, stopped = false`);
    await sb.post(st.ref, '/secrets', [{name:'HUB_URL', value:HUB}, {name:'HUB_KEY', value:key}, {name:'STORE_REF', value:st.ref}, ...(args.billing ? [{name:'POS_BILLING', value:'on'}] : [])]);
    console.log('Done. The owner gets a connect code in Stock > Shopify.');
  }
} catch(e){ stop('Stopped: ' + e.message + '\nThe home store was not touched. It is safe to run this again.'); }
