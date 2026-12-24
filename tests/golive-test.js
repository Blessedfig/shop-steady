// Run: node tests/golive-test.js [screenshot folder]
// Finish setup (#/golive): demo shows a sample, owner only, signed-in states (nothing set up / half / all done),
// the Today card shows only while steps are left, and no key value is ever shown.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForSelector('main .view');
    const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(500); };
    const txt = () => page.locator('main').innerText();

    await view('manager', '#/golive'); let t = await txt();
    ok(/owner/i.test(t) && !/steps? left/.test(t), tag + ': manager is turned away');
    await view('owner', '#/settings'); t = await txt(); ok(/Finish setup/.test(t), tag + ': tile in Settings');
    await view('owner', '#/golive'); t = await txt();
    ok(/Sample/.test(t) && /[23] steps left/.test(t), tag + ': demo sample, ' + (t.match(/\d steps? left/) || ['?'])[0]);
    ok(/Approve Shopify's new permissions/.test(t), tag + ': demo asks to reapprove Shopify scopes');
    await page.screenshot({ path: path.join(OUT, 'golive-demo-' + tag + '.png'), fullPage: true });

    // Signed in: swap in a fake database + functions.
    const fake = async (db, fn) => page.evaluate(o => { const A = window.SSApp; A.demo = false; A.myRole = 'owner';
      const chain = () => new Proxy(function(){}, { get: (t, k) => k === 'then' ? (res => res({ data: [], error: null })) : chain, apply: () => chain() });
      A.sb = { from: () => chain(), rpc: async name => name !== 'setup_status' ? { data: null, error: { message: 'stub' } } : o.db ? { data: o.db } : { error: { message: 'function public.setup_status() does not exist' } },
        functions: { invoke: async () => o.fn ? { data: o.fn } : { error: { message: 'not found', context: { status: 404 } } } } };
      A.golive.load(true); }, { db, fn });

    await fake(null, null); await view('owner', '#/golive'); t = await txt();
    ok(/5 steps left/.test(t), tag + ': nothing live yet = 5 steps');
    ok(/SUPABASE_ACCESS_TOKEN/.test(t) && /SUPABASE_PROJECT_REF/.test(t) && /rtgpxuiwcdfdpnepfnoy/.test(t), tag + ': step 1 names both GitHub secrets and the project id');
    ok(/can be checked once step 1 is done/.test(await page.locator('details.gostep').nth(1).evaluate(e => { e.open = true; return e.innerText; })), tag + ': later steps wait on step 1');
    await page.screenshot({ path: path.join(OUT, 'golive-new-' + tag + '.png'), fullPage: true });
    await view('owner', '#/home'); await page.waitForTimeout(400); t = await txt();
    ok(/Finish setup: 5 steps left/.test(t), tag + ': Today card while steps are left');

    const allKeys = { shopify: { SHOPIFY_CLIENT_ID: true, SHOPIFY_CLIENT_SECRET: true }, ai: { ANTHROPIC_API_KEY: true }, email_orders: { RESEND_API_KEY: false, ORDER_FROM: false }, zoho_watch: {}, gmail_watch: {}, phone: {} };
    await fake({ db_version: '2026-12-09', applied_at: '2026-12-06T17:00:00Z', shopify: { connected: true, shop: 'x', missing_scopes: ['read_discounts'] }, two_step_required: false },
      { ok: true, keys: { ...allKeys, ai: { ANTHROPIC_API_KEY: false } } });
    await view('owner', '#/golive'); t = await txt();
    ok(/3 steps left/.test(t) || /2 steps left/.test(t), tag + ': half done counts what is left (' + (t.match(/\d steps? left/) || [''])[0] + ')');
    ok(/Reconnect Shopify/.test(t) || /Approve Shopify's new permissions/.test(t), tag + ': asks to reapprove Shopify');
    ok(/Database last updated/.test(t), tag + ': shows when the database was updated');

    await page.evaluate(() => { const A = window.SSApp; const tm = A.state().shifts.team[A.state().site]; tm.push({ id: 'me', n: 'Christian', tier: 'owner' }); A.save(true); });
    await fake({ db_version: '2026-12-09', applied_at: '2026-12-06T17:00:00Z', shopify: { connected: true, shop: 'x', missing_scopes: [] }, two_step_required: false }, { ok: true, keys: allKeys });
    await view('owner', '#/golive'); t = await txt();
    ok(/All set/.test(t), tag + ': all done');
    await page.screenshot({ path: path.join(OUT, 'golive-done-' + tag + '.png'), fullPage: false });
    await view('owner', '#/home'); await page.waitForTimeout(400); t = await txt();
    ok(!/Finish setup:/.test(t), tag + ': no Today card when done');
    ok(!/shpat_|sk-ant-/.test(await page.content()), tag + ': no key values on the page');
    ok(errs.length === 0, tag + ': no page errors ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
