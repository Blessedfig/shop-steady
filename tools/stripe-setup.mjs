#!/usr/bin/env node
// Sets up Stripe for the store plan, or changes its price. See docs/BILLING.md. Safe to run again.
//   STRIPE_SECRET_KEY=sk_test_... node tools/stripe-setup.mjs --price 79            says what it would do
//   STRIPE_SECRET_KEY=sk_test_... node tools/stripe-setup.mjs --price 79 --apply    does it, in Stripe's test mode
// A live key is refused unless you add --live. It never charges anyone.
// A new price is for new stores. Stores already paying keep the price they signed up at.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const stop = m => { console.error(m); process.exit(1); };
const a = process.argv.slice(2), at = a.indexOf('--price'), dollars = at < 0 ? '' : a[at + 1] || '';
const extra = a.filter((x, i) => !(i === at || (at >= 0 && i === at + 1) || ['--apply', '--live'].includes(x)));
if (extra.length) stop('Unknown option: ' + extra[0]);
if (!/^\d{1,4}(\.\d\d)?$/.test(dollars) || +dollars < 1) stop('--price: dollars a month, like 79 or 79.50');
const cents = Math.round(+dollars * 100), key = process.env.STRIPE_SECRET_KEY || '', live = /^(sk|rk)_live_/.test(key), apply = a.includes('--apply');
if (!live && !/^(sk|rk)_test_/.test(key)) stop('STRIPE_SECRET_KEY is missing. Copy it from Stripe > Developers > API keys (test mode).');
if (live && !a.includes('--live')) stop('That is a live key, for real money. Use the test key, or add --live once everything is ready.');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = process.env.BILLING_URL || fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/STUBE_BILLING = "([^"]+)"/)[1];
const API = process.env.STRIPE_API || 'https://api.stripe.com', VERSION = '2026-12-16.endive', LOOKUP = 'stube_store_monthly';
const flat = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => { const n = pre ? `${pre}[${k}]` : k; return v && typeof v === 'object' ? flat(v, n) : [[n, String(v)]]; });
async function call(method, p, body){
  const q = body ? new URLSearchParams(flat(body)) : null;
  const r = await fetch(API + p + (method === 'GET' && q ? '?' + q : ''), {method, headers:{Authorization:'Bearer ' + key, 'Stripe-Version':VERSION}, body:method === 'GET' ? undefined : q || undefined});
  const j = await r.json(); if (r.status === 404) return null; if (!r.ok) throw new Error(p + ': ' + (j.error && j.error.message || r.status)); return j;
}
const EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed'];
try {
  const product = await call('GET', '/v1/products/stube_store');
  const old = (await call('GET', '/v1/prices', {lookup_keys:[LOOKUP], active:true})).data[0];
  const conf = (await call('GET', '/v1/billing_portal/configurations', {active:true, limit:100})).data.find(c => c.metadata && c.metadata.app === 'stube');
  const hook = (await call('GET', '/v1/webhook_endpoints', {limit:100})).data.find(w => w.url === HOOK);
  const same = old && old.unit_amount === cents && old.currency === 'usd';
  console.log(`Stripe, ${live ? 'LIVE (real money)' : 'test mode'}
  Plan      ${product ? 'already there' : 'add "Downtown Stube, one store"'}
  Price     ${same ? `already $${dollars} a month` : `${old ? `change from $${old.unit_amount / 100} to` : 'set'} $${dollars} a month per store, plus sales tax where it applies`}
  Portal    ${conf ? 'already there' : 'let owners change the card, see receipts, and cancel at the end of the month'}
  Messages  ${hook ? 'already there' : 'send plan changes to ' + HOOK}`);
  if (!apply){ console.log('\nNothing was changed. Add --apply to do it.'); process.exit(0); }
  if (!product) await call('POST', '/v1/products', {id:'stube_store', name:'Downtown Stube, one store', description:'One store location. Everyone who works there is included.'});
  if (!same) await call('POST', '/v1/prices', {product:'stube_store', currency:'usd', unit_amount:cents, recurring:{interval:'month'}, tax_behavior:'exclusive', lookup_key:LOOKUP, transfer_lookup_key:true});
  if (!conf) await call('POST', '/v1/billing_portal/configurations', {metadata:{app:'stube'}, business_profile:{headline:'Your Downtown Stube plan'}, features:{
    payment_method_update:{enabled:true}, invoice_history:{enabled:true}, customer_update:{enabled:true, allowed_updates:['name', 'email', 'address', 'tax_id']},
    subscription_cancel:{enabled:true, mode:'at_period_end', cancellation_reason:{enabled:true, options:['too_expensive', 'missing_features', 'switched_service', 'unused', 'too_complex', 'other']}}}});
  if (!hook){ const w = await call('POST', '/v1/webhook_endpoints', {url:HOOK, enabled_events:EVENTS});
    console.log('\nSave this in Supabase > Edge Functions > Secrets as STRIPE_WEBHOOK_SECRET. Stripe shows it only once:\n' + w.secret); }
  console.log('\nDone.');
} catch(e){ stop('Stopped: ' + e.message); }
