// Run: node tests/billing-test.js [screenshot folder]
// Plan and billing (#/billing) in a made-up store that is signed in, with a stand-in billing service:
//   A. each state says what happens next and offers the right button   B. paused: what closes, what stays open
//   C. staff never see money   D. no answer from billing: the app stays open   E. the home store's list   F. the demo
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '', APP = 'https://shop.test/shop-steady/app/';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.webp':'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const inDays = n => new Date(Date.now() + n * 86400000).toISOString(), base = { on:true, test:true, paused:false, amount:7900, currency:'usd', trial_ends:inDays(9), next_amount:null, first_charge:null, restart:false }, shop = { via:'shopify', test:false, amount:null, linked:true };

(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (o = {}) => { // o: {store, role, reply, size}
    const ctx = await b.newContext({ viewport:o.size || { width:390, height:844 }, serviceWorkers:'block', deviceScaleFactor:OUT ? 2 : 1 }), sent = [];
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'shop.test') return r.fulfill({ status:200, contentType:'application/json', headers:{ 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' }, body:'[]' });
      let p = u.pathname.replace(/^\/shop-steady/, ''); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status:404, body:'nf' }); r.fulfill({ status:200, body:fs.readFileSync(f), contentType:types[path.extname(f)] || 'application/octet-stream' }); });
    const st = { reply:o.reply };
    await ctx.route('**/functions/v1/billing', r => { const h = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status:200, headers:h });
      const q = r.request().postDataJSON(); sent.push({ ...q, auth:r.request().headers().authorization }); if (!st.reply) return r.abort(); const a = st.reply(q); r.fulfill({ status:a.error ? 409 : 200, headers:h, contentType:'application/json', body:JSON.stringify(a) }); });
    await ctx.route('https://checkout.stripe.com/**', r => r.fulfill({ status:200, contentType:'text/html', body:'<h1>Stripe</h1>' }));
    if (o.store !== 'home') await ctx.addInitScript(() => localStorage.setItem('stube-store', JSON.stringify({ code:'maple-42', url:'https://' + 'a'.repeat(20) + '.supabase.co', key:'sb_publishable_maplemaple' })));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
    await page.goto(APP + (o.demo ? '?demo' : '')); await page.waitForFunction(() => window.SSApp && window.SSApp.billing, null, { polling:50 }).catch(() => {});
    if (!o.demo) await page.evaluate(role => { const A = SSApp; A.sb.auth.getSession = async () => ({ data:{ session:{ access_token:'tok-' + role } } }); A.myRole = role; A.state().tier = role;
      document.getElementById('gate').hidden = true; document.getElementById('app').hidden = false; A.fillSwitchers(); location.hash = '#/home'; A.route(); return A.billing.check(); }, o.role || 'owner');
    const go = async h => { await page.evaluate(h => { if (location.hash === h) SSApp.route(); else location.hash = h; }, h); await page.waitForTimeout(250); return page.locator('main').innerText(); };
    return { page, go, sent, st }; };
  const shot = (p, n) => OUT ? p.screenshot({ path:path.join(OUT, n + '.png'), fullPage:true }) : null;

  // A
  let s = { ...base, state:'trial', first_charge:inDays(9) }; const t = await open({ reply:q => q.action === 'status' ? s : { url:'https://checkout.stripe.com/c/1' } });
  let x = await t.go('#/billing'); await shot(t.page, 'billing-trial');
  ok(/9 days left/.test(x) && /\$79 a month on/.test(x) && /Nothing today/.test(x) && /Hiring someone never raises it/.test(x) && /Test mode/.test(x), 'A. trial: days left, the first charge and its date, test mode shown');
  ok(t.sent.every(q => q.store === 'maple-42' && q.auth === 'Bearer tok-owner'), 'A. asks for this store with this person\'s own sign-in');
  ok(!/free trial ends/.test(await t.go('#/home')), 'A. no nagging with 9 days left');
  for (const [name, more, want, btn] of [
    ['trial-ending', { state:'trial', trial_ends:inDays(1.5) }, /2 days left[\s\S]*first charge is \$79 a month today/, 'Set up payment'],
    ['trial-over', { state:'trial-over', trial_ends:inDays(-1), pause_on:inDays(6) }, /free trial is over[\s\S]*keeps working until/, 'Start the plan'],
    ['paid', { state:'paid', renews_at:inDays(20), next_amount:8335 }, /plan is on[\s\S]*Next charge: \$83\.35 on/, 'Change card, receipts or cancel'],
    ['ending', { state:'ending', cancel_at:inDays(6) }, /Your plan ends[\s\S]*won't be charged again/, 'Turn it back on'],
    ['unpaid', { state:'unpaid', pause_on:inDays(11) }, /payment didn't go through[\s\S]*Fix it by/, 'Fix the card'],
    ['unpaid-canceled', { state:'unpaid', pause_on:inDays(3), restart:true }, /payment didn't go through/, 'Start the plan again'],
    ['free', { state:'free' }, /uses the app free/, null], ['shopify', { state:'shopify' }, /Shopify bills you/, null],
    ['shop-trial', { ...shop, state:'trial' }, /9 days left[\s\S]*no need to do it early[\s\S]*Shopify shows the price/, 'Pick the plan on Shopify'],
    ['shop-over', { ...shop, state:'trial-over', trial_ends:inDays(-1), pause_on:inDays(6) }, /free trial is over[\s\S]*keeps working until/, 'Pick the plan on Shopify'],
    ['shop-paid', { ...shop, state:'paid', amount:7900, renews_at:inDays(20) }, /plan is on[\s\S]*\$79, on your Shopify bill\. Next charge/, 'Cancel the plan'],
    ['shop-ending', { ...shop, state:'ending', cancel_at:inDays(6) }, /Your plan ends/, 'Start the plan again on Shopify'],
    ['shop-unpaid', { ...shop, state:'unpaid', restart:true, pause_on:inDays(11) }, /Shopify shows no plan[\s\S]*Check your bill/, 'Start the plan again on Shopify']]){
    s = { ...base, ...more }; x = await t.go('#/billing'); await shot(t.page, 'billing-' + name);
    if (/^shop-/.test(name)) ok(!/Stripe/.test(x), 'A. ' + name + ' never mentions Stripe');
    ok(want.test(x) && !/undefined|null|NaN|Invalid/.test(x) && (btn ? await t.page.getByRole('button', { name:btn, exact:true }).count() === 1 : true), 'A. ' + name);
    if (['trial-ending', 'trial-over', 'ending', 'unpaid'].includes(name)) { const x2 = await t.go('#/home'); await shot(t.page, 'today-' + name); ok(/free trial|plan is canceled|payment didn't go through/.test(x2), 'A. ' + name + ' shows on Today'); } }
  s = { ...base, ...shop, linked:false, state:'trial' }; ok(/Connect your Shopify first/.test(await t.go('#/billing')) && await t.page.getByRole('link', { name:'Connect your Shopify' }).count() === 1, 'A. shop not linked: connect it first');
  s = { ...base, ...shop, state:'paid', amount:7900, renews_at:inDays(20) }; await t.go('#/billing'); const n0 = t.sent.filter(q => q.action === 'cancel').length; await t.page.getByRole('button', { name:'Cancel the plan' }).click();
  ok(t.sent.filter(q => q.action === 'cancel').length === n0, 'A. canceling asks once more'); await t.page.getByRole('button', { name:/Yes, cancel/ }).click(); await t.page.waitForTimeout(250); ok(t.sent.some(q => q.action === 'cancel'), 'A. then cancels');
  s = { ...base, state:'paid', renews_at:inDays(20) }; ok(/Thank you!/.test(await t.go('#/billing/paid')), 'A. back from Stripe: thanks');
  s = { ...base, state:'trial' }; ok(/hasn't confirmed/.test(await t.go('#/billing/paid')), 'A. back before Stripe confirms: says so, no thanks yet');
  t.st.reply = q => q.action === 'status' ? s : { error:'has-plan' }; await t.go('#/billing'); await t.page.getByRole('button', { name:'Set up payment' }).click(); await t.page.waitForTimeout(200);
  ok(/already has a plan/.test(await t.page.locator('.toast').last().innerText()) && await t.page.getByRole('button', { name:'Set up payment' }).isEnabled(), 'A. a refusal is explained');
  t.st.reply = q => q.action === 'status' ? s : { url:'https://checkout.stripe.com/c/1' }; await t.page.getByRole('button', { name:'Set up payment' }).click(); await t.page.waitForURL(/checkout\.stripe\.com/); ok(true, 'A. the button goes to Stripe\'s page');

  // B, C
  s = { ...base, state:'ended', paused:true, ended_at:inDays(-1), pause_on:inDays(-1) }; const p = await open({ reply:() => s });
  x = await p.go('#/home'); await shot(p.page, 'paused-owner'); ok(/Nothing has been deleted/.test(x) && /Plan and billing/.test(x), 'B. paused: the owner sees why and where to fix it');
  ok(/paused/.test(await p.go('#/inventory')) && /Download all/.test(await p.go('#/setup')) && !/app is paused/.test(await p.go('#/schedule')), 'B. stock closes; the data download and the schedule stay open');
  await p.go('#/billing'); s = { ...base, state:'paid', renews_at:inDays(30) }; await p.go('#/billing'); ok(!/paused/i.test(await p.go('#/inventory')), 'B. paid: everything opens at once');
  const k = await open({ role:'staff', reply:() => ({ on:true, paused:true }) }); x = await k.go('#/home'); await shot(k.page, 'paused-staff');
  ok(/tell the owner/.test(x) && !/\$|payment|card|billing/i.test(x), 'C. paused staff are told to ask the owner, nothing about money'); ok(!/app is paused/.test(await k.go('#/clock')), 'C. and can still clock in and out');
  ok(!/\$79|Set up payment/.test(await k.go('#/billing')), 'C. staff can\'t open the billing screen');

  // D
  const d = await open({}); ok(!/paused/i.test(await d.go('#/inventory')) && /keeps working as usual/.test(await d.go('#/billing')), 'D. billing unreachable: the app stays open');
  const f = await open({ reply:() => ({ on:false }) }); ok(/Free while we're testing/.test(await f.go('#/billing')), 'D. not switched on yet: free');

  // E, F
  const list = [{ code:'cedar-7', billed_by:'stripe', state:'trial', trial_ends:inDays(5), paused:false }, { code:'maple-42', billed_by:'stripe', state:'paid', renews_at:inDays(12), paused:false }, { code:'oak-3', billed_by:'free', state:'free', paused:false }];
  const h = await open({ store:'home', size:{ width:1280, height:900 }, reply:q => { if (q.action === 'set') Object.assign(list[0], { billed_by:q.billed_by, state:q.billed_by === 'stripe' ? 'trial' : q.billed_by }); return { on:true, test:true, amount:7900, currency:'usd', stores:list }; } });
  ok(!h.sent.length, 'E. the home store never checks for a plan'); x = await h.go('#/billing'); await shot(h.page, 'billing-stores'); ok(/1 of 3 stores paying/.test(x) && /cedar-7/.test(x), 'E. its owner sees every store');
  await h.page.getByRole('button', { name:'Make it free' }).click(); await h.page.waitForTimeout(250); ok(h.sent.at(-1).code === 'cedar-7' && h.sent.at(-1).billed_by === 'free' && await h.page.getByRole('button', { name:'Stop being free' }).count() === 2, 'E. and can make one free');
  await h.page.getByRole('button', { name:'Stop being free' }).first().click(); await h.page.waitForTimeout(250);
  await h.page.getByRole('button', { name:'Shopify bills it' }).click(); await h.page.waitForTimeout(250); ok(h.sent.at(-1).code === 'cedar-7' && h.sent.at(-1).billed_by === 'shopify' && /Billed by Shopify/.test(await h.page.locator('main').innerText()), 'E. or mark one as billed by Shopify');
  await h.page.getByRole('button', { name:'Bill it here instead' }).click(); await h.page.waitForTimeout(250); ok(h.sent.at(-1).billed_by === 'stripe', 'E. and undo it');
  const m = await open({ demo:true, store:'home' }); ok(/Free while we're testing/.test(await m.go('#/billing')) && !m.sent.length, 'F. the public demo shows no price and calls nothing');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].join(' | ') : '')); await b.close(); console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
