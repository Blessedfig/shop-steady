#!/usr/bin/env node
// Sets up a new store: its own private database, sign-in rules, server settings and store code. See docs/STORES.md.
//
//   node tools/new-store.mjs --code maple-42 --name "Maple Street Books" --owner owner@store.com            says what it would do
//   node tools/new-store.mjs ... --org <supabase org slug> --apply                                          does it (adds a paid Supabase project)
//   node tools/new-store.mjs ... --ref <project id> --apply                                                 picks up after a failure, or uses an empty project
//   add --functions to put the server functions live too, --invite to email the owner their sign-in link.
//
// Needs in the environment (never on the command line, never in this public repo):
//   SUPABASE_ACCESS_TOKEN                    Supabase > Account > Access tokens
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM   sign-in emails. Supabase's own mailer only reaches the project's team.
//   STORE_SECRET_<NAME>                      optional; saved in the store as <NAME>, for example STORE_SECRET_ANTHROPIC_API_KEY
//   APP_BASE                                 optional; the app's address if it is not the GitHub Pages one
// The store's name and owner email go into its own database only. The repo gets the code, address and public key.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
import { ROOT, DIR, CODE, REF, HOME_REF, sql, quote, stores, api } from './lib/stores.mjs';

const args = {}, argv = process.argv.slice(2), FLAGS = ['apply', 'functions', 'invite'], VALUES = ['code', 'name', 'owner', 'org', 'ref', 'size'];
for (let i = 0; i < argv.length; i++){ const k = argv[i].replace(/^--/, '');
  if (FLAGS.includes(k)) args[k] = true; else if (VALUES.includes(k) && argv[i + 1] && !argv[i + 1].startsWith('--')) args[k] = argv[++i]; else stop('Unknown or empty option: ' + argv[i]); }
function stop(m){ console.error(m); process.exit(1); }
const {code, name, org} = args, owner = String(args.owner || '').trim().toLowerCase(), size = args.size || 'micro';
if (!CODE.test(code || '') || code === 'home') stop('--code: 3 to 24 small letters, numbers or dashes (not "home"). Leave the store\'s real name out of it: the code is public.');
if (!name || name.length > 60) stop('--name: the store\'s name, up to 60 letters');
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(owner)) stop('--owner: the owner\'s sign-in email');
if (args.ref && !REF.test(args.ref)) stop('--ref: the 20-letter project id');
if (args.ref === HOME_REF) stop('That is the home store\'s live database. This tool never changes it.');
const had = stores().find(s => s.code === code || (args.ref && s.ref === args.ref));
if (had) stop('Already set up: ' + had.code + '. To bring it up to date, use tools/update-stores.mjs.');

const APP = (process.env.APP_BASE || 'https://blessedfig.github.io/shop-steady/app/').replace(/\/?$/, '/'), LINK = APP + '?store=' + code;
// The name goes into the invitation email: no line breaks, no {{ }} (the mail template's own marks), and safe inside its HTML.
const NAME = String(name).replace(/[{}\r\n]+/g, ' ').trim(), esc = t => t.replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
const FILES = ['setup', 'sync', 'private-areas', 'staff-safety', 'ask', 'morning-run', 'go-live-everything'];
const smtp = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'], mail = smtp.every(k => process.env[k]);
const extra = Object.keys(process.env).filter(k => /^STORE_SECRET_[A-Z0-9_]+$/.test(k)).map(k => ({name:k.slice(13), value:process.env[k]}));

console.log(`New store "${code}"
  Database    ${args.ref ? 'existing project ' + args.ref + ' (must be empty)' : 'a new Supabase project, size ' + size + ' (micro is about $10 a month)'}
  Files       ${FILES.join(', ')}
  Owner       ${owner}, the only person on the list
  Sign-in     by invitation only; emails ${mail ? 'through ' + process.env.SMTP_HOST : 'NOT set up (SMTP_... missing): nobody outside the Supabase team will get a code'}
  Settings    APP_URL, ALLOWED_ORIGIN${extra.map(x => ', ' + x.name).join('')}
  Functions   ${args.functions ? 'put live' : 'not put live (add --functions)'}
  Invite      ${args.invite ? 'emailed to the owner' : 'not sent (add --invite)'}
  Opens at    ${LINK}`);
if (!args.apply){ console.log('\nNothing was changed. Add --apply to do it.'); process.exit(0); }
const token = process.env.SUPABASE_ACCESS_TOKEN; if (!token) stop('SUPABASE_ACCESS_TOKEN is missing.');
if (!args.ref && !org) stop('--org: the Supabase organization slug to add the project to');
if (args.invite && !mail) stop('--invite needs the SMTP_... settings, or the email will not arrive.');

const sb = api(token), wait = ms => new Promise(r => setTimeout(r, ms));
let ref = args.ref;
try {
  if (!ref){
    // The database password isn't kept: nothing here needs it, and Supabase can reset it.
    const p = await sb.create({name:'stube-' + code, organization_slug:org, db_pass:crypto.randomBytes(24).toString('base64url'), region_selection:{type:'smartGroup', code:'americas'}, desired_instance_size:size});
    ref = p.ref || p.id; if (!REF.test(ref || '')) throw new Error('Supabase did not return a project id');
    console.log('Project ' + ref + ' created. Waiting for it to start…');
  }
  const every = Number(process.env.POLL_MS || 10000);
  for (let i = 0; ; i++){
    let up = false; try { const s = await sb.get(`/v1/projects/${ref}/health?services=db&services=auth&services=rest`); up = s.length > 0 && s.every(x => x.status === 'ACTIVE_HEALTHY'); } catch(e){ if (i > 5 && !/ (404|5\d\d):/.test(e.message)) throw e; }
    if (up) break; if (i >= 60) throw new Error('the project did not start within 10 minutes'); await wait(every);
  }
  // Never run on a database somebody already uses.
  const [t] = await sb.query(ref, `select to_regclass('public.app_docs') is not null as made`);
  if (t.made){ const [n] = await sb.query(ref, 'select count(*)::int as n from public.app_docs'); if (n.n) throw new Error('this database already holds a store\'s records; nothing was changed'); }

  for (const f of FILES){ await sb.query(ref, sql(f)); console.log('  ok ' + f + '.sql'); }
  await sb.query(ref, `begin;
insert into public.project_home (id, url) values (1, ${quote(`https://${ref}.supabase.co`)}) on conflict (id) do update set url = excluded.url;
delete from public.desk_members where email in ('owner@example.com', 'manager@example.com', 'you@example.com');
insert into public.desk_members (email, role) values (${quote(owner)}, 'owner') on conflict (email) do update set role = 'owner';
update public.rewards_program set name = 'Rewards', store_name = ${quote(name)}, deals = '[]'::jsonb where id = 1;
commit;`);
  const members = await sb.query(ref, 'select email, role from public.desk_members');
  if (members.length !== 1 || members[0].email !== owner || members[0].role !== 'owner') throw new Error('the list of people is not just the owner');

  const code6 = '<p>Your sign-in code is <b>{{ .Token }}</b></p><p>Or <a href="{{ .ConfirmationURL }}">tap here to sign in</a>.</p><p>Didn\'t ask for this? You can ignore it.</p>';
  await sb.patch(ref, '/config/auth', {site_url:LINK, uri_allow_list:APP + '**', disable_signup:true, external_email_enabled:true, mailer_otp_length:6,
    mailer_subjects_magic_link:'Your Downtown Stube sign-in code', mailer_templates_magic_link_content:code6, mailer_subjects_invite:`You're invited to ${NAME} on Downtown Stube`,
    mailer_templates_invite_content:`<p>{{ if .Data.invited_by }}{{ .Data.invited_by }} added you to{{ else }}You've been added to{{ end }} <b>${esc(NAME)}</b> on Downtown Stube, the app the store runs on.</p><p><a href="{{ .ConfirmationURL }}">Open ${esc(NAME)}</a></p><p>That button works once, for a short time. After that, or on another device, open <a href="${LINK}">${LINK}</a>, type this email address and tap "Email me a sign-in code".</p><p>Your store code, if the app asks for it: <b>${code}</b></p><p>Not expecting this? You can ignore it.</p>`,
    ...(mail ? {smtp_host:process.env.SMTP_HOST, smtp_port:process.env.SMTP_PORT, smtp_user:process.env.SMTP_USER, smtp_pass:process.env.SMTP_PASS, smtp_admin_email:process.env.SMTP_FROM, smtp_sender_name:'Downtown Stube'} : {})});
  await sb.post(ref, '/secrets', [{name:'APP_URL', value:LINK}, {name:'ALLOWED_ORIGIN', value:new URL(APP).origin}, ...extra]);
  console.log('  ok sign-in rules and settings');

  const keys = async () => (await sb.get(`/v1/projects/${ref}/api-keys?reveal=true`)) || [];
  let list = await keys();
  if (!list.some(k => k.type === 'publishable')){ await sb.post(ref, '/api-keys', {type:'publishable', name:'default'}); list = await keys(); }
  const pub = list.find(k => k.type === 'publishable').api_key;

  if (args.functions) execFileSync('bash', [path.join(ROOT, 'tools/deploy-functions.sh'), ref], {cwd:ROOT, stdio:'inherit'});

  // Last, so a half-made store never has a working code.
  const icons = [['icon-192', '192x192'], ['icon-512', '512x512'], ['icon-maskable-512', '512x512']].map(([f, sizes]) => ({src:`../icons/${f}.png`, sizes, type:'image/png', ...(f.includes('maskable') ? {purpose:'maskable'} : {})}));
  const man = (page, id, title, hash) => ({id:`../${id}?store=${code}`, name:title, short_name:title, start_url:`../${page}?store=${code}${hash}`, scope:page ? '../rewards' : '../', display:'standalone', background_color:page ? '#1B4332' : '#F2F5F0', theme_color:'#1B4332', icons});
  const write = (f, o) => fs.writeFileSync(path.join(DIR, f), JSON.stringify(o, null, 2) + '\n');
  fs.mkdirSync(DIR, {recursive:true});
  write(code + '.json', {code, url:`https://${ref}.supabase.co`, key:pub});
  write(code + '.webmanifest', man('', '', 'Downtown Stube', '#/home'));
  write(code + '-rewards.webmanifest', man('rewards.html', 'rewards.html', 'Rewards', '#/home'));
  console.log('  ok app/stores/' + code + '.json (commit the three files; the code works once they are on the site)');

  if (args.invite){
    if (!list.some(k => k.type === 'secret')){ await sb.post(ref, '/api-keys', {type:'secret', name:'default', secret_jwt_template:{role:'service_role'}}); list = await keys(); }
    const r = await fetch(`${process.env.STORE_URL || `https://${ref}.supabase.co`}/auth/v1/invite?redirect_to=${encodeURIComponent(LINK)}`, {method:'POST', headers:{apikey:list.find(k => k.type === 'secret').api_key, 'Content-Type':'application/json'}, body:JSON.stringify({email:owner})});
    if (!r.ok) throw new Error('the store is ready, but the invite did not send (' + r.status + ')'); console.log('  ok invite sent');
  }
  console.log('\nDone: ' + LINK);
} catch(e){ stop('\nStopped: ' + e.message + (ref ? `\nTo pick up from here, run it again with --ref ${ref}. The home store was not touched.` : '')); }
