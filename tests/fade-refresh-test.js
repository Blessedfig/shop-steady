// Run: node tests/fade-refresh-test.js [screenshot folder]
// Help that fades (ramp.js A.helpFaded) and spaced refreshers (training.js #/refresh): a guide used 5 times shows the
// short version with "Show the full help again"; Today offers Expert once 6 screens have faded; a course passed 8 days
// ago puts a refresher on Today; the refresher shows the right answer and why, and schedules the next one.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('https://shop.test/shop-steady/app/?demo#/home'); await p.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const go = async (tier, hash) => { await p.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await p.waitForTimeout(250); };
  const txt = () => p.locator('main').innerText();
  await p.evaluate(() => window.SSApp.setHelpLevel('new'));

  // Fading help on a guide
  await go('manager', '#/guide/faire'); let t = await txt();
  ok(!/tucked away/.test(t), 'a guide opened once shows the full help');
  await p.evaluate(() => { const A = window.SSApp, me = String(A.me()), u = JSON.parse(localStorage.getItem('shop-steady-uses') || '{}'); u[me + '|#/guide/faire'] = {n:5, t:0}; localStorage.setItem('shop-steady-uses', JSON.stringify(u)); A.route(); });
  await p.waitForTimeout(250); t = await txt();
  ok(/tucked away/.test(t) && await p.evaluate(() => window.SSApp.helpFaded('#/guide/faire')), 'after 5 uses the guide fades to the short version');
  await p.screenshot({ path: path.join(OUT, 'fade-guide.png') });
  await p.getByRole('button', { name: 'Show the full help again' }).click(); await p.waitForTimeout(250); t = await txt();
  ok(!/tucked away/.test(t), '"Show the full help again" brings it back for that screen');

  // Expert offer on Today
  await p.evaluate(() => { const A = window.SSApp, me = String(A.me()), u = {}; ['#/a','#/b','#/c','#/d','#/e','#/f'].forEach(k => u[me + '|' + k] = {n:6, t:0}); localStorage.setItem('shop-steady-uses', JSON.stringify(u)); localStorage.removeItem('shop-steady-fadeoffer'); });
  await go('manager', '#/home'); t = await txt();
  ok(/You know your way around now/.test(t), 'Today offers Expert mode once several screens have faded');
  await p.getByRole('button', { name: 'Keep the tips' }).click(); await p.waitForTimeout(150);
  await go('manager', '#/home'); t = await txt();
  ok(!/You know your way around now/.test(t), 'the offer stays dismissed');

  // Spaced refresher (passed as the staff person on this device)
  await go('staff', '#/training');
  const cid = await p.evaluate(() => { const A = window.SSApp, s = A.state(), t = s.training = s.training || {}; t.done = t.done || {};
    const me = String(A.me()); t.done.frontdesk = t.done.frontdesk || {}; t.done.frontdesk[me] = new Date(Date.now() - 8 * 864e5).toISOString(); t.refresh = {}; A.save(true); return 'frontdesk'; });
  await go('staff', '#/home'); t = await txt();
  ok(/Quick refresher/.test(t), 'a course passed 8 days ago puts a refresher on Today');
  await go('staff', '#/refresh/' + cid); t = await txt();
  ok(/Quick refresher/.test(t) && await p.locator('main fieldset').count() >= 1, 'refresher page shows questions');
  const n = await p.locator('main fieldset').count();
  for (let i = 0; i < n; i++) await p.locator('main fieldset').nth(i).locator('input[type=radio]').first().check();
  await p.getByRole('button', { name: 'Check my answers' }).click(); await p.waitForTimeout(200); t = await txt();
  ok(/Right\.|The answer is/.test(t), 'each answer shows right or the correct answer, with why');
  await p.screenshot({ path: path.join(OUT, 'refresher.png'), fullPage: true });
  const k = await p.evaluate(() => { const A = window.SSApp; return A.state().training.refresh.frontdesk[String(A.me())].k; });
  ok(k === 1, 'the next refresher is scheduled (step 1 of 2)');
  await go('staff', '#/home'); t = await txt();
  ok(!/Quick refresher: Front/.test(t), 'no refresher right after doing one');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
