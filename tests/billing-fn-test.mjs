// Run: STRIPE_DIR=<folder with node_modules/stripe> node --experimental-strip-types tests/billing-fn-test.mjs
//   (or just `npm install`, which brings it in: then STRIPE_DIR is not needed)
// The "billing" Edge Function with Stripe's real library, a stand-in Stripe that remembers customers and plans, two made-up
// stores and a fake clock. Nothing online is touched.
// Optional: STRIPE_MOCK=http://127.0.0.1:12111 also sends every Stripe call to stripe-mock, Stripe's own checker, which
// refuses unknown or malformed fields.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const stripeAt = createRequire(path.join(process.env.STRIPE_DIR || ROOT, 'x.js')).resolve('stripe'), Stripe = (await import(pathToFileURL(stripeAt))).default;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DAY = 86400000, T0 = Date.parse('2027-01-04T15:00:00Z'), RealDate = Date; let clock = T0;
globalThis.Date = class extends RealDate { constructor(...a){ super(...(a.length ? a : [clock])); } static now(){ return clock; } };
const secs = () => Math.floor(clock / 1000), pass = d => { clock += d * DAY; };

// ---------- stand-ins ----------
const ROWS = []; let dbDown = false;
globalThis.__db = () => { const f = []; let op = 'select', val, one = false, dup;
  const q = { select:() => q, eq:(k, v) => (f.push([k, v]), q), order:() => q, maybeSingle:() => (one = true, q), update:v => (op = 'update', val = v, q), upsert:(v, o) => (op = 'upsert', val = v, dup = o, q),
    then(res){ if (dbDown) return res({ data:null, error:{ message:'db down' } });
      const hit = ROWS.filter(r => f.every(([k, v]) => r[k] === v));
      if (op === 'update') hit.forEach(r => Object.assign(r, val));
      if (op === 'upsert' && !ROWS.some(r => r.code === val.code)) ROWS.push({ billed_by:'stripe', trial_ends:new Date(clock + 14 * DAY).toISOString(), customer:null, subscription:null, status:null, renews_at:null, cancel_at:null, ended_at:null, unpaid_since:null, synced_at:null, shop:null, shop_id:null, ...val });
      return res({ data:one ? (hit[0] ? { ...hit[0] } : null) : hit.map(r => ({ ...r })), error:null }); } }; return q; };
const HOME = 'https://' + 'h'.repeat(20) + '.supabase.co', A = 'https://' + 'a'.repeat(20) + '.supabase.co', B = 'https://' + 'b'.repeat(20) + '.supabase.co';
const LIST = { 'maple-42':{ code:'maple-42', url:A, key:'sb_publishable_maple' }, 'cedar-7':{ code:'cedar-7', url:B, key:'sb_publishable_cedar' }, 'evil-1':{ code:'evil-1', url:'https://evil.example.com', key:'x' }, 'sneaky-1':{ code:'sneaky-1', url:HOME, key:'x' } };
const PEOPLE = { [HOME]:{ chris:['chris@home.test', 'owner'], helper:['helper@home.test', 'staff'] }, [A]:{ ann:['ann@maple.test', 'owner'], sam:['sam@maple.test', 'staff'], ex:['ex@maple.test', null] }, [B]:{ bob:['bob@cedar.test', 'owner'] } };
const S = { customers:[], subs:[], sessions:[], price:null, portal:[] }, calls = [], refused = []; let stripeDown = false, n = 0;
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers:{ 'content-type':'application/json' } }), listOf = data => J({ object:'list', data, has_more:false });
const parse = s => { const o = {}; for (const [k, v] of new URLSearchParams(s)){ const p = k.split(/[[\]]+/).filter(Boolean); let c = o; p.slice(0, -1).forEach(x => c = c[x] = c[x] || {}); c[p.at(-1)] = v; } return o; };
const HUB = 'https://' + 'c'.repeat(20) + '.supabase.co', LINKS = {}, SHOPS = {}, asked = []; let shopifyDown = false; // Shopify: the hub's list, and each shop's plan
const planOf = (o = {}) => ({ cancelAtEndOfCycle:false, trialEndsAt:null, currentBillingCycle:{ endTime:new Date(clock + 30 * DAY).toISOString() }, items:[{ handle:'downtown-stube', price:{ amount:'79.00' } }], pendingUpdate:null, ...o });
const real = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase(), H = new Headers(init.headers);
  if (u.host === 'api.stripe.com'){
    const body = parse(m === 'GET' ? u.search.slice(1) : String(init.body || '')); calls.push([m, u.pathname, body]);
    if (stripeDown) return J({ error:{ message:'down', type:'api_error' } }, 500);
    if (process.env.STRIPE_MOCK){ const r = await real(process.env.STRIPE_MOCK + u.pathname + u.search, { method:m, headers:{ Authorization:'Bearer sk_test_123', 'content-type':'application/x-www-form-urlencoded' }, body:m === 'GET' ? undefined : init.body }); if (!r.ok) refused.push(m + ' ' + u.pathname + ' ' + (await r.text()).slice(0, 300)); }
    if (u.pathname === '/v1/prices') return listOf(S.price ? [S.price] : []);
    if (u.pathname === '/v1/customers'){ const c = { id:'cus_' + ++n, ...body }; S.customers.push(c); return J(c); }
    if (u.pathname === '/v1/subscriptions') return S.customers.some(c => c.id === body.customer) ? listOf(S.subs.filter(s => s.customer === body.customer)) : J({ error:{ code:'resource_missing', message:'No such customer', type:'invalid_request_error' } }, 400);
    if (u.pathname === '/v1/checkout/sessions'){ if (m === 'GET') return listOf(S.sessions.filter(s => s.customer === body.customer && s.status === 'open')); const s = { id:'cs_' + ++n, status:'open', ...body, url:'https://checkout.stripe.com/c/' + n }; S.sessions.push(s); return J(s); }
    if (/\/expire$/.test(u.pathname)){ const s = S.sessions.find(x => u.pathname.includes(x.id)); s.status = 'expired'; return J(s); }
    if (u.pathname === '/v1/invoices/create_preview') return J({ amount_due:8335 });
    if (u.pathname === '/v1/billing_portal/configurations') return listOf(S.portal);
    if (u.pathname === '/v1/billing_portal/sessions') return J({ url:'https://billing.stripe.com/p/' + body.customer + '/' + (body.configuration || 'default') });
    throw new Error('unexpected Stripe call ' + u.pathname);
  }
  if (u.origin === HUB){ const q = JSON.parse(init.body); asked.push('hub'); return u.pathname === '/functions/v1/shopify-hub/billing' && H.get('x-billing-key') === 'hubkey' ? J(LINKS[q.code] || { linked:false }) : J({ error:'bad-key' }, 401); }
  if (u.host === 'partners.shopify.com'){ const q = JSON.parse(init.body), v = q.variables; asked.push('shopify');
    if (shopifyDown) return J({ errors:[{ message:'Shop not found' }] });
    if (u.pathname !== '/4242/api/2026-10/graphql.json' || H.get('x-shopify-access-token') !== 'prtapi_x' || v.app !== 'gid://shopify/App/77') return J({ errors:'wrong' }, 401);
    if (/^mutation/.test(q.query)){ SHOPS[v.shop].cancelAtEndOfCycle = true; return J({ data:{ appSubscriptionCancel:{ userErrors:[] } } }); }
    return J({ data:{ activeSubscription:SHOPS[v.shop] || null } }); }
  const s = u.pathname.match(/\/app\/stores\/(.+)\.json$/); if (s) return LIST[s[1]] ? J(LIST[s[1]]) : new Response('nf', { status:404 });
  const p = PEOPLE[u.origin]; if (!p) throw new Error('called a server it must not: ' + u.origin);
  const who = p[(H.get('authorization') || '').replace('Bearer ', '')];
  if (u.pathname === '/auth/v1/user') return who ? J({ email:who[0] }) : J({ msg:'bad jwt' }, 401);
  if (u.pathname === '/rest/v1/rpc/my_role') return J(who ? who[1] : null);
  throw new Error('unexpected call ' + u); };

// ---------- load the function ----------
const ENV = { SUPABASE_URL:HOME, SUPABASE_ANON_KEY:'anon', SUPABASE_SERVICE_ROLE_KEY:'service', STRIPE_SECRET_KEY:'sk_test_x', STRIPE_WEBHOOK_SECRET:'whsec_test' };
fs.writeFileSync('/tmp/billing-fake-sb.mjs', 'export const createClient = () => ({ from:() => globalThis.__db() });');
fs.writeFileSync('/tmp/billing.mts', fs.readFileSync(path.join(ROOT, 'supabase/functions/billing/index.ts'), 'utf8').replace('"npm:stripe@23.4.0"', JSON.stringify(pathToFileURL(stripeAt).href)).replace('"npm:@supabase/supabase-js@2"', '"/tmp/billing-fake-sb.mjs"'));
let handler, loads = 0; const load = async env => { globalThis.Deno = { env:{ get:k => env[k] }, serve:f => { handler = f; } }; await import('/tmp/billing.mts?' + ++loads); };
const ask = async (who, body) => { const r = await handler(new Request('https://fn/billing', { method:'POST', headers:{ Authorization:'Bearer ' + who, 'content-type':'application/json' }, body:JSON.stringify(body) })); return { s:r.status, ...await r.json() }; };
const maple = (who, action, more) => ask(who, { store:'maple-42', action, ...more }), row = () => ROWS.find(r => r.code === 'maple-42');
const signer = new Stripe('sk_test_x').webhooks;
const hook = async (customer, secret = 'whsec_test') => { const payload = JSON.stringify({ id:'evt_' + ++n, object:'event', type:'customer.subscription.updated', data:{ object:{ customer } } });
  return (await handler(new Request('https://fn/billing', { method:'POST', headers:{ 'stripe-signature':signer.generateTestHeaderString({ payload, secret, timestamp:secs() }) }, body:payload }))).status; };
const logs = console.error; console.error = () => {};

// 1. off until there is a key and a price
await load({ ...ENV, STRIPE_SECRET_KEY:'' }); let r = await maple('ann', 'status'); ok(r.on === false && !ROWS.length && !calls.length, 'off without a Stripe key: the app stays free, no trial starts');
await load(ENV); r = await maple('ann', 'status'); ok(r.on === false && !ROWS.length, 'off without a price');
S.price = { id:'price_1', unit_amount:7900, currency:'usd' };

// 2. who gets in
r = await maple('nobody', 'status'); ok(r.s === 401, 'no sign-in, no answer');
r = await maple('bob', 'checkout'); ok(r.s === 401 && !ROWS.length, 'another store\'s owner is nobody here');
r = await maple('ex', 'status'); ok(r.s === 401, 'someone taken off the list is refused');
r = await ask('ann', { store:'evil-1', action:'status' }); ok(r.s === 404, 'a store file pointing at a foreign server is refused');
r = await ask('chris', { store:'sneaky-1', action:'checkout' }); ok(r.s === 404, 'a store file pointing at the home store is refused');
r = await ask('ann', { store:'../config', action:'status' }); ok(r.s === 404, 'a made-up code is refused');
r = await maple('sam', 'status'); ok(r.on && r.paused === false && !ROWS.length, 'staff opening the app first doesn\'t start the trial');

// 3. trial
r = await maple('ann', 'status'); ok(r.state === 'trial' && r.trial_ends === new Date(T0 + 14 * DAY).toISOString() && r.amount === 7900 && r.test === true, 'the owner\'s first visit starts 14 free days');
r = await maple('sam', 'status'); ok(JSON.stringify(Object.keys(r).sort()) === '["on","paused","s"]', 'staff never see dates or amounts');
ok((await maple('sam', 'checkout')).s === 403 && (await maple('sam', 'portal')).s === 403, 'staff can\'t pay or cancel');
ok((await maple('ann', 'stores')).s === 400 && (await maple('ann', 'set', { code:'maple-42', billed_by:'free' })).s === 400 && row().billed_by === 'stripe', 'a store\'s owner can\'t see other stores or make their own free');

// 4. start paying, with free days left
pass(4); r = await maple('ann', 'checkout'); let cs = S.sessions.at(-1);
ok(r.url.startsWith('https://checkout.stripe.com/') && +cs.subscription_data.trial_end === (T0 + 14 * DAY) / 1000 && cs.line_items[0].quantity === '1' && cs.line_items[0].price === 'price_1', 'one plan for one store, first charge when the trial ends');
ok(cs.success_url === 'https://blessedfig.github.io/shop-steady/app/?store=maple-42#/billing/paid' && cs.customer === row().customer, 'Stripe sends them back to their own store');
await maple('ann', 'checkout'); ok(S.customers.length === 1 && S.sessions.filter(s => s.status === 'open').length === 1, 'a second tab closes the first payment page: never two plans');
const sub = { id:'sub_1', customer:row().customer, status:'trialing', created:secs(), cancel_at_period_end:false, cancel_at:null, ended_at:null, items:{ data:[{ current_period_end:(T0 + 14 * DAY) / 1000 }] } }; S.subs.push(sub);
ok(await hook(sub.customer) === 200 && row().status === 'trialing', 'Stripe\'s message is saved');
ok(await hook(sub.customer, 'whsec_wrong') === 400, 'a forged message is refused'); ok(await hook('cus_stranger') === 200, 'a customer that isn\'t ours is ignored');
r = await maple('ann', 'status'); ok(r.state === 'paid' && r.next_amount === 8335 && r.renews_at === new Date(T0 + 14 * DAY).toISOString(), 'the plan is on, with the exact next charge');
ok((await maple('ann', 'checkout')).error === 'has-plan', 'can\'t buy a second plan');
S.portal = [{ id:'bpc_other', metadata:{} }, { id:'bpc_1', metadata:{ app:'stube' } }]; r = await maple('ann', 'portal'); ok(r.url.endsWith('/bpc_1'), 'the card and receipts page uses our settings');

// 5. a failed card
pass(40); sub.status = 'past_due'; await hook(sub.customer); r = await maple('ann', 'status'); const failed = clock;
ok(r.state === 'unpaid' && !r.paused && r.pause_on === new Date(failed + 14 * DAY).toISOString(), 'a failed card gives 14 days');
pass(5); await hook(sub.customer); ok(row().unpaid_since === new Date(failed).toISOString(), 'another failed try doesn\'t restart the clock');
sub.status = 'canceled'; sub.ended_at = secs(); await hook(sub.customer); r = await maple('ann', 'status'); ok(r.state === 'unpaid' && !r.paused && r.restart, 'Stripe giving up early doesn\'t cut the 14 days short');
sub.status = 'past_due'; pass(9.1); r = await maple('sam', 'status'); ok(r.paused === true, 'then the app pauses for everyone');
sub.status = 'active'; r = await maple('sam', 'status'); ok(r.paused === false && row().unpaid_since === null, 'paid, but the message got lost: it checks Stripe before pausing, and opens');

// 6. canceling
sub.cancel_at_period_end = true; sub.items.data[0].current_period_end = secs() + 10 * 86400; await hook(sub.customer); r = await maple('ann', 'status'); ok(r.state === 'ending' && !r.paused && r.cancel_at === new Date((secs() + 10 * 86400) * 1000).toISOString(), 'canceled: stays open for the days paid for');
pass(10); sub.status = 'canceled'; sub.ended_at = secs(); await hook(sub.customer); r = await maple('ann', 'status'); ok(r.state === 'ended' && r.paused, 'then it pauses');
await maple('ann', 'checkout'); ok(!S.sessions.at(-1).subscription_data.trial_end && S.customers.length === 1, 'starting again: same customer, no second free trial');
S.subs.push({ ...sub, id:'sub_x', status:'incomplete', created:secs() + 1 }); r = await maple('ann', 'status'); ok(r.state === 'ended', 'an unfinished payment isn\'t a plan');
S.subs.push({ ...sub, id:'sub_2', status:'active', cancel_at_period_end:false, ended_at:null, created:secs() }); r = await maple('ann', 'status'); ok(r.state === 'paid' && !r.paused && row().subscription === 'sub_2', 'a new plan opens the app again');

// 7. trouble never locks a store
stripeDown = true; pass(1); r = await maple('ann', 'status'); ok(r.s === 500 && r.error === 'try-again', 'Stripe down: an error, which the app treats as "stay open"'); stripeDown = false;
dbDown = true; ok(await hook(sub.customer) === 500, 'our database down: Stripe is told to try again'); dbDown = false;

// 8. trial with no plan, and the home store's list
r = await ask('bob', { store:'cedar-7', action:'status' }); pass(12.5); r = await ask('bob', { store:'cedar-7', action:'status' }); ok(r.state === 'trial' && r.first_charge === null, 'inside the last 2 days the first charge is today (Stripe\'s rule), and it says so');
pass(2); r = await ask('bob', { store:'cedar-7', action:'status' }); ok(r.state === 'trial-over' && !r.paused, 'trial over: a week to decide'); pass(7); r = await ask('bob', { store:'cedar-7', action:'status' }); ok(r.paused, 'then it pauses');
const home = (who, action, more) => ask(who, { store:'home', action, ...more });
ok((await home('helper', 'stores')).s === 403 && (await home('ann', 'stores')).s === 401 && (await home('chris', 'checkout')).s === 400, 'only the home store\'s owner sees the list, and the home store can\'t be charged');
r = await home('chris', 'stores'); ok(r.stores.map(x => x.code + ' ' + x.state).join() === 'maple-42 paid,cedar-7 trial-over', 'the list shows both stores');
r = await home('chris', 'set', { code:'cedar-7', trial_days:14 }); ok(r.stores.find(x => x.code === 'cedar-7').state === 'trial', '14 more free days opens it');
r = await home('chris', 'set', { code:'maple-42', billed_by:'free' }); ok(r.error === 'cancel-first', 'a store Stripe is charging can\'t be marked free');
r = await home('chris', 'set', { code:'cedar-7', billed_by:'free' }); pass(400); r = await ask('bob', { store:'cedar-7', action:'status' }); ok(r.state === 'free' && !r.paused, 'a free store never pauses');
ok((await home('chris', 'set', { code:'cedar-7', trial_days:9999 })).s === 400, 'silly numbers are refused');

// 9. moving from test to live, and sales tax
S.customers.length = 0; r = await maple('ann', 'status', { fresh:true }); ok(r.state === 'trial-over' && row().customer === null, 'test customers are forgotten when the live key goes in');
await load({ ...ENV, STRIPE_TAX:'on' }); await maple('ann', 'checkout'); ok(S.sessions.at(-1).automatic_tax.enabled === 'true', 'with STRIPE_TAX=on, Stripe works out sales tax');
if (process.env.STRIPE_MOCK) ok(!refused.length, 'Stripe\'s own checker accepts every call' + (refused.length ? ':\n  ' + [...new Set(refused)].join('\n  ') : ''));

// 10. a store that Shopify bills
const SHOPENV = { SHOPIFY_PARTNER_ID:'4242', SHOPIFY_PARTNER_TOKEN:'prtapi_x', SHOPIFY_APP_ID:'77', SHOPIFY_APP_HANDLE:'downtown-stube-app', HUB_URL:HUB, HUB_BILLING_KEY:'hubkey' }, cedar = (action, more) => ask('bob', { store:'cedar-7', action, ...more }), crow = () => ROWS.find(x => x.code === 'cedar-7'), GID = 'gid://shopify/Shop/5';
await home('chris', 'set', { code:'cedar-7', billed_by:'shopify' }); r = await cedar('status', { fresh:true }); ok(r.state === 'shopify' && !r.paused && !asked.length, 'Shopify: marked but not set up: never pauses, asks nobody');
await load({ ...ENV, ...SHOPENV, SHOPIFY_PARTNER_TOKEN:'' }); r = await cedar('status', { fresh:true }); ok(r.state === 'shopify' && !asked.length, 'Shopify: one setting missing keeps it off');
await load({ ...ENV, ...SHOPENV }); await home('chris', 'set', { code:'cedar-7', trial_days:14 });
r = await cedar('status', { fresh:true }); ok(r.state === 'trial' && r.via === 'shopify' && r.linked === false, 'Shopify: on, no shop linked: the free trial runs'); ok((await cedar('checkout')).error === 'link-first', 'Shopify: connect the shop before picking a plan');
LINKS['cedar-7'] = { linked:true, shop:'evil.example.com/x', shop_id:GID }; ok((await cedar('checkout')).s === 500, 'Shopify: a shop address that isn\'t one is refused');
LINKS['cedar-7'] = { linked:true, shop:'cedar.myshopify.com', shop_id:GID }; r = await cedar('checkout'); ok(r.url === 'https://admin.shopify.com/store/cedar/charges/downtown-stube-app/pricing_plans', 'Shopify: the button opens Shopify\'s own plan page');
SHOPS[GID] = planOf({ items:[{ handle:'special-orders', price:{ amount:'14.00' } }] }); r = await cedar('status', { fresh:true }); ok(r.state === 'trial', 'Shopify: a smaller plan doesn\'t open the whole app');
SHOPS[GID] = planOf(); r = await cedar('status', { fresh:true }); ok(r.state === 'paid' && r.amount === 7900 && r.renews_at === new Date(clock + 30 * DAY).toISOString() && !r.test, 'Shopify: the whole-app plan is on, with its price and next charge');
ok((await cedar('checkout')).error === 'has-plan' && (await cedar('portal')).s === 400, 'Shopify: no second plan, and no Stripe page');
ok((await home('chris', 'set', { code:'cedar-7', billed_by:'stripe' })).error === 'cancel-first', 'Shopify: can\'t move to Stripe while Shopify is charging');
pass(20); ok((await cedar('cancel')).state === 'ending', 'Shopify: canceling keeps the days paid for'); r = await cedar('status'); ok(!r.paused && r.cancel_at === crow().cancel_at, 'Shopify: and says until when');
LINKS['cedar-7'].linked = false; r = await cedar('status', { fresh:true }); ok(r.state === 'ending' && !r.paused, 'Shopify: removing the app doesn\'t cut the paid days short');
delete LINKS['cedar-7']; pass(10.1); SHOPS[GID] = null; r = await cedar('status', { fresh:true }); ok(r.state === 'ended' && r.paused && crow().ended_at < new Date().toISOString(), 'Shopify: then it pauses, even after the hub forgot the shop'); ok(crow().shop === null && crow().shop_id === null, 'Shopify: and then we forget the shop too');
LINKS['cedar-7'] = { linked:true, shop:'cedar.myshopify.com', shop_id:null }; ok((await cedar('status')).s === 500, 'Shopify: a shop whose id isn\'t known yet is "ask later", not "no plan"');
LINKS['cedar-7'] = { linked:true, shop:'cedar.myshopify.com', shop_id:GID }; SHOPS[GID] = planOf(); r = await cedar('status'); ok(r.state === 'paid' && !r.paused, 'Shopify: picking the plan again opens it');
SHOPS[GID] = null; r = await cedar('status', { fresh:true }); ok(r.state === 'unpaid' && !r.paused, 'Shopify: a plan that vanishes (an unpaid Shopify bill) gives 14 days'); pass(5); await cedar('status', { fresh:true }); pass(9.1); ok((await cedar('status')).paused, 'Shopify: then it pauses, and asking again doesn\'t restart the clock');
SHOPS[GID] = planOf({ pendingUpdate:{ items:[{ handle:'special-orders' }] } }); r = await cedar('status'); ok(r.state === 'ending', 'Shopify: moving to a smaller plan ends this one when the month does');
shopifyDown = true; ok((await cedar('status', { fresh:true })).s === 500, 'Shopify: no answer is an error, which the app treats as "stay open"'); shopifyDown = false;
r = await home('chris', 'stores'); ok(r.stores.find(x => x.code === 'cedar-7').state === 'ending' && r.stores.find(x => x.code === 'maple-42').billed_by === 'stripe', 'Shopify: the home list shows both kinds');
SHOPS[GID] = null; await cedar('status', { fresh:true }); r = await home('chris', 'set', { code:'cedar-7', billed_by:'stripe' }); ok(!r.error && (await cedar('checkout')).url.startsWith('https://checkout.stripe.com/'), 'Shopify: once that plan is over, the store can pay by Stripe');
r = await home('chris', 'set', { code:'cedar-7', billed_by:'shopify' }); ok(!r.error && !S.sessions.some(x => x.customer === crow().customer && x.status === 'open'), 'Shopify: moving over closes a Stripe page left open');
S.subs.push({ ...sub, id:'sub_z', customer:crow().customer, status:'active' }); const was = JSON.stringify(crow()); await hook(crow().customer); ok(JSON.stringify(crow()) === was, 'Shopify: a late message from Stripe changes nothing');
await load({ ...SHOPENV, SUPABASE_URL:HOME, SUPABASE_ANON_KEY:'anon', SUPABASE_SERVICE_ROLE_KEY:'service' }); SHOPS[GID] = planOf(); r = await cedar('status', { fresh:true }); ok(r.state === 'paid', 'Shopify: works with no Stripe account at all'); ok((await maple('ann', 'status')).on === false && (await home('chris', 'stores')).amount === null, 'Shopify: stores not marked for it stay free then');

// 11. the setup tool refuses the wrong key and changes nothing by default
globalThis.Date = RealDate; const tool = (env, ...a) => { try { return execFileSync('node', [path.join(ROOT, 'tools/stripe-setup.mjs'), ...a], { env:{ PATH:process.env.PATH, ...env }, encoding:'utf8', stdio:'pipe' }); } catch(e){ return 'STOP ' + e.stderr; } };
ok(/live key/.test(tool({ STRIPE_SECRET_KEY:'sk_live_x' }, '--price', '79', '--apply')), 'setup tool: a live key is refused without --live');
ok(/STOP --price/.test(tool({ STRIPE_SECRET_KEY:'sk_test_x' }, '--price', '7,9')) && /Unknown/.test(tool({ STRIPE_SECRET_KEY:'sk_test_x' }, '--price', '79', '--aply')), 'setup tool: typos are refused');
if (process.env.STRIPE_MOCK){ const o = tool({ STRIPE_SECRET_KEY:'sk_test_123', STRIPE_API:process.env.STRIPE_MOCK }, '--price', '79', '--apply'); ok(/Done/.test(o), 'setup tool: Stripe\'s checker accepts every call' + (/Done/.test(o) ? '' : ': ' + o)); }
console.error = logs; console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
