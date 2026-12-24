// Run: node tests/shopify-store-test.js [screenshot folder]
// The two screens an owner uses to connect a store on the public Shopify app: the page inside Shopify admin
// (app/shopify-store.html, with Shopify's own scripts and the hub as stand-ins) and Stock > Shopify in our app.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '', APP = 'https://shop.test/app/', REF = 'a'.repeat(20);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.webp':'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ serviceWorkers:'block', viewport:{ width:900, height:900 }, deviceScaleFactor:OUT ? 2 : 1 }), errs = [], sent = []; let answer = () => ({});
  const J = (r, o, s = 200) => r.fulfill({ status:s, contentType:'application/json', headers:{ 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' }, body:JSON.stringify(o) });
  await ctx.route('https://cdn.shopify.com/**', r => r.fulfill({ status:200, contentType:'text/javascript', body:/app-bridge/.test(r.request().url()) ? 'window.shopify = { idToken: async () => "tok" };'
    : 'customElements.define("s-text-field", class extends HTMLElement { connectedCallback(){ if (!this.i){ this.i = document.createElement("input"); this.i.setAttribute("aria-label", this.getAttribute("label")); this.append(this.i); } } get value(){ return this.i.value; } });'
      + '["s-section","s-banner"].forEach(t => customElements.define(t, class extends HTMLElement { connectedCallback(){ if (!this.d && this.getAttribute("heading")){ this.d = document.createElement("h2"); this.d.textContent = this.getAttribute("heading"); this.prepend(this.d); } } }));' }));
  await ctx.route('https://hub.test/**', r => { const q = r.request(); if (q.method() === 'OPTIONS') return J(r, {}); const body = q.postDataJSON(); sent.push([q.headers().authorization, body]); const a = answer(body); return J(r, a, a.error ? 400 : 200); });
  await ctx.route('https://shop.test/**', r => { const f = path.join(ROOT, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) return r.fulfill({ status:404, body:'' });
    let t = fs.readFileSync(f); if (/shopify-store\.html$/.test(f)) t = String(t).replace(/(stube-hub" content=")[^"]*/, '$1https://hub.test/'); r.fulfill({ status:200, body:t, contentType:types[path.extname(f)] || 'application/octet-stream' }); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog'); d.dismiss(); });
  const text = () => p.innerText('body'), press = t => p.locator('s-button', { hasText:t }).first().click(), see = t => p.getByText(t).first().waitFor({ timeout:5000 }), shot = n => OUT && p.screenshot({ path:path.join(OUT, n + '.png') });

  let linked = false;
  answer = q => q.action === 'hub-status' ? { linked, store:linked ? 'Maple' : '', code:'maple-42', again:'' } : q.action === 'hub-link' ? (/^WRONG/.test(q.code) ? { error:'bad-code' } : q.yes ? { linked:true, store:'Maple', code:'maple-42' } : { confirm:'Maple <img src=x onerror=alert(1)>' })
    : { open:[{ title:'Dune <b>x</b>', name:'Pat', price:12.5, needBy:'2027-01-02' }], alarms:[{ title:'Emma', name:'Kim', alarms:[{ t:'Paid, but nobody ordered it.' }] }] };
  await p.goto(APP + 'shopify-store.html'); await see('Get a connect code'); await shot('connect');
  ok(!/myshopify/i.test(await text()), 'it never asks for the shop\'s address (Shopify already knows it)');
  await p.fill('input', 'WRONG'); await press('Continue'); await see(/didn't work\. Codes/); ok(true, 'a wrong code says what to do');
  await p.fill('input', 'abcd-efgh'); await press('Continue'); await see(/Only continue if/); await shot('confirm');
  ok(!sent.some(x => x[1].yes) && !await p.locator('#page img').count(), 'it names the store and waits for a yes; a store\'s name is only ever text');
  await press('Not my store'); await see('Get a connect code'); ok(!sent.some(x => x[1].yes), 'Not my store connects nothing');
  await p.fill('input', 'abcd-efgh'); await press('Continue'); await see(/Only continue if/); await press('Yes, connect'); await see(/Connected to Maple/); await shot('linked');
  const t = await text(); ok(/Emma for Kim/.test(t) && /Paid, but nobody ordered it/.test(t) && /Dune <b>x<\/b> for Pat · \$12\.50/.test(t), 'connected: late orders first, then what waits for an OK');
  ok(/\?store=maple-42#\/wantbook$/.test(await p.locator('s-button', { hasText:'Open customer orders' }).getAttribute('href')) && sent.every(x => x[0] === 'Bearer tok'), 'links open that store; every call carries Shopify\'s token');
  linked = true; await p.reload(); await see(/Connected to Maple/); ok(sent.at(-2)[1].action === 'hub-renew' && sent.at(-1)[1].action === 'summary', 'next time it goes straight in, and asks for its access to be repaired if it broke');
  answer = q => q.action === 'hub-status' ? { linked:false, again:'Maple' } : { error:'token-failed' };
  await p.reload(); await see(/Connect this shop to Maple/); await press('Yes, connect'); await see(/didn't give access/); ok(true, 'installed again: one tap, and a problem is explained');

  // our own app, Stock > Shopify, as the owner of a store on the public app
  await p.setViewportSize({ width:390, height:844 }); await p.goto(APP + '404-blank'); await p.evaluate(r => localStorage.setItem('stube-store', JSON.stringify({ code:'maple-42', url:'https://' + r + '.supabase.co', key:'sb_publishable_maplemaple' })), REF);
  await p.goto(APP); for (let i = 0; i < 100 && !await p.evaluate(() => !!(window.SSApp && SSApp.sb)); i++) await p.waitForTimeout(50);
  await p.evaluate(() => { const A = SSApp, rows = [{ id:'d1', kind:'data', who:'pat@x.test', held:{ a:1 }, due_at:'2027-01-20T12:00:00Z', got_at:'2026-12-21' }, { id:'e1', kind:'erase', note:'Deleted 1 Shopify customer record.', done_at:'2026-12-20T12:00:00Z' }];
    const list = d => { const q = { select:() => q, order:() => q, limit:async () => ({ data:d }) }; return q; };
    A.myRole = 'owner'; A.state().tier = 'owner'; window.__done = [];
    A.sb = { rpc:async (f, a) => f === 'shopify_status' ? { data:{ connected:false } } : (window.__done.push([f, a]), {}), from:() => list(rows), functions:{ invoke:async (f, o) => (window.__done.push([f, o.body]), { data:{ code:'ABCD-EFGH', minutes:15 } }) } };
    document.querySelectorAll('#gate').forEach(x => x.hidden = true); const v = document.createElement('main'); v.id = 'probe'; document.body.prepend(v); A.R.shopify(v); });

  {
    const m = p.locator('#probe'); await m.getByText('Get a connect code').waitFor({ timeout:5000 });
    ok(!await m.locator('input').count(), 'the owner isn\'t asked to type a Shopify address');
    await m.getByRole('button', { name:'Get a connect code' }).click(); await m.getByText('ABCD-EFGH').waitFor(); ok(/next 15 minutes/.test(await m.innerText()), 'one tap shows the code and how long it lasts');
    ok(/asked what you have on them/.test(await m.innerText()) && /1 done/.test(await m.innerText()), 'a customer\'s privacy request shows with its date');
    if (OUT) await m.screenshot({ path:path.join(OUT, 'app-shopify.png') });
    const [dl] = await Promise.all([p.waitForEvent('download'), m.getByRole('button', { name:'Save the file' }).click()]); ok(dl.suggestedFilename() === 'customer-data.json', 'the owner can save what is held');
    await p.evaluate(() => { SSApp.route = () => {}; }); await m.getByRole('button', { name:'Mark done' }).click(); await p.waitForTimeout(100);
    ok(await p.evaluate(() => window.__done.some(x => x[0] === 'privacy_done' && x[1].p_id === 'd1')), 'and mark it done');
  }
  ok(!errs.length, 'no errors on any page' + (errs.length ? ': ' + errs[0] : '')); await b.close();
  console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
