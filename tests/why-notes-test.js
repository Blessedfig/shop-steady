// Run: node tests/why-notes-test.js [screenshot folder]
// Checks the "why can't I?" notes in the app (demo build served from disk; signed-in states are simulated).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const txt = () => page.locator('main').innerText();
  const set = (o) => page.evaluate(o => { const A = window.SSApp; Object.assign(A, o.A || {});
    if (o.sb === 'off') A.sb = { rpc: async () => ({ data: { connected: false } }), from: () => ({}) };
    if (o.sb === 'notables') A.sb = { rpc: async () => ({ error: { message: 'Could not find the function public.shopify_status' } }), from: () => ({}) };
    if (o.sb === 'none') delete A.sb; if (o.tier) { A.state().tier = o.tier; A.save(true); } A.fillSwitchers(); location.hash = o.hash; A.route(); }, o);

  // 1. Demo, viewing as Store manager, open an owner screen by link: explain + switch button (not a silent Home).
  await set({ tier: 'manager', hash: '#/payroll' });
  let t = await txt();
  ok(/Can't open this here/i.test(t) && /(is for the|is on for) /i.test(t), 'manager view on #/payroll explains instead of going Home');
  ok(/You are viewing the app as/.test(t), 'says it is the View as setting');
  await page.getByRole('button', { name: /Switch to .* view/ }).first().click();
  await page.waitForTimeout(200);
  t = await txt();
  ok(!/Can't open this here/i.test(t) && (await page.evaluate(() => window.SSApp.state().tier)) === 'owner', 'Switch button opens the screen as owner');

  // 2. Signed in as a manager (simulated): an owner screen says the login level and offers the owner fix in a fold.
  await set({ A: { myRole: 'manager', myEmail: 'pat@example.com' }, tier: 'manager', hash: '#/bizinfo' });
  t = await txt();
  ok(/set as .* in the database/.test(t) && /pat@example.com/.test(t), 'manager login: names the login and its level');
  // anchor 24 (a08): a login below owner gets no database line and no "I'm the owner" fold; they ask the owner
  ok(/Ask the owner to do this\. If you are the owner, your login was set up at the wrong level/.test(t), 'manager login: asks the owner instead');
  ok(!/desk_members/.test(t) && (await page.locator('details summary', { hasText: "I'm the owner" }).count()) === 0, 'no "I\'m the owner" fold or SQL line for a manager login');
  await page.screenshot({ path: OUT + '/2-manager-login-owner-screen.png', fullPage: false });

  // 3. Signed in as the owner but viewing as manager: the bar on every screen, and the Shopify Connect note.
  await set({ A: { myRole: 'owner', myEmail: 'owner@example.com', demo: false }, sb: 'off', tier: 'manager', hash: '#/shopify' });
  await page.waitForTimeout(300);
  t = await txt();
  ok(/You are viewing as .*Some .* tools are hidden/.test(t), 'View-as bar shows for an owner viewing as manager');
  ok(/Connecting Shopify is for the/.test(t) && /Switch to .* view/.test(t), 'Shopify: says why Connect is hidden, with a switch');
  await page.screenshot({ path: OUT + '/3-owner-as-manager-shopify.png', fullPage: false });
  await page.getByRole('button', { name: /Switch to .* view/ }).first().click();
  await page.waitForTimeout(300);
  ok(await page.getByRole('button', { name: 'Connect Shopify' }).count() === 1, 'after switching, the Connect Shopify button shows');
  t = await txt();
  ok(!/You are viewing as/.test(t), 'bar goes away at your own level');

  // 4. Shopify tables missing: not "Not connected yet", but what to run.
  await set({ sb: 'notables', tier: 'owner', hash: '#/shopify' });
  await page.waitForTimeout(300);
  t = await txt();
  ok(/isn't set up in the database yet/.test(t) && /Open Finish setup/.test(t) && /SQL Editor/.test(t), 'Shopify with no tables points to Finish setup, with the by-hand SQL link');

  // 5. Module switched off: says so and what it does; the owner turns it on right there (wave 2, zv268).
  await page.evaluate(() => { const A = window.SSApp, S = A.state(); S.mods[S.site] = S.mods[S.site] || {}; S.mods[S.site].weekly = { on: false, tiers: ['manager', 'owner'] }; A.save(true); });
  await set({ A: { demo: true, myRole: null }, sb: 'none', tier: 'owner', hash: '#/week' });
  t = await txt();
  ok(/switched off for this store/.test(t) && /What it does/.test(t) && await page.locator('main button', { hasText: /^Turn on / }).count() === 1, 'module off: explains, with a Turn on button for the owner');
  await page.evaluate(() => { const A = window.SSApp, S = A.state(); delete S.mods[S.site].weekly; A.save(true); });

  // 6. A function error that means a missing key turns into words + a Supabase link.
  const r = await page.evaluate(async () => {
    const A = window.SSApp; A.myRole = 'owner';
    const err = { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: { status: 503, json: async () => ({ error: 'not-configured' }) } };
    const a = await A.fnErr('ask', err);
    const nf = await A.fnErr('social-post', { name: 'FunctionsHttpError', message: 'x', context: { status: 404, json: async () => { throw 1; } } });
    A.myRole = 'manager'; const m = await A.fnErr('ask', err);
    return { a, nf, m };
  });
  ok(!/ANTHROPIC_API_KEY|Supabase/.test(r.a.msg) && /ANTHROPIC_API_KEY/.test(r.a.fixText) && /functions\/secrets$/.test(r.a.fix), 'missing AI key: plain words; the secret name is on the owner\'s fix link');
  ok(/switched on/.test(r.nf.msg) && /\/functions$/.test(r.nf.fix), 'function not deployed: says so, links to Functions');
  ok(/Ask the owner/.test(r.m.msg) && !r.m.fix, 'a manager is told to ask the owner, no Supabase link');

  // 7. Every owner/manager screen at every level: no crash, and nothing silently lands on Home.
  await page.evaluate(() => { const A = window.SSApp; A.myRole = undefined; A.demo = true; A.sb = undefined; });
  const views = await page.evaluate(() => Object.keys(window.SSApp.VIEWS).filter(k => k !== 'home'));
  let quiet = [];
  for (const tier of ['staff', 'lead', 'manager', 'owner']) for (const v of views) {
    await set({ tier, hash: '#/' + v });
    const on = await page.evaluate(v => window.SSApp.viewOn(v), v);
    const body = await txt();
    const moved = await page.evaluate(v => !/^#\/(home)?$/.test(location.hash) && !location.hash.startsWith('#/' + v), v); // pass 8: front desk #/events goes to its sign-ups
    if (!on && !moved && !/Can't open this here/i.test(body)) quiet.push(tier + ':' + v);
  }
  ok(!quiet.length, 'no screen silently drops to Home (' + views.length + ' screens x 4 levels)' + (quiet.length ? ' ' + quiet.join(',') : ''));
  await set({ tier: 'manager', hash: '#/payroll' });
  await page.screenshot({ path: OUT + '/1-manager-view-owner-screen.png', fullPage: false });
  ok(!errs.filter(e => !/favicon|Failed to load resource|supabase/i.test(e)).length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
