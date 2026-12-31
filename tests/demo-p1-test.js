// Run: node tests/demo-p1-test.js [screenshot folder]
// The website's demo (fixp1): every website button opens it, so visitors see it first.
//   A. demo data: a made-up store name, never the real store's name (data.js and the demo's sample records), and the
//      demo's top line "Demo store, made-up numbers." lives in data.js
//   B. the demo shows that line at the top and the made-up name in the header; nothing on Home names the real store
//   C. the demo's first card is "See it as: Owner · Manager · New hire" (it sets View as), not "Connect Shopify"
//   D. speed: later.js asks for the files in parts (same files, same order), and Today redraws after the first part:
//      the sales line shows before every file is in; the loading line never pushes the page down (layout shift)
//   E. a real store (not the demo): no demo line, no See it as card
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); };
const read = f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8');
const REAL = /Blessed Fig|Fig Tree|Fig Rewards/i;

// A. demo data
{
  const box = { window: {} }; vm.runInNewContext(read('data.js'), box);
  const D = box.window.APP_DATA;
  ok(D.SITES[0].name === 'Lantern Row Books', 'A. the demo store has a made-up name (' + D.SITES[0].name + ')');
  ok(D.DEMO && D.DEMO.banner === 'Demo store, made-up numbers.', 'A. the demo line is in data.js');
  for (const f of ['data.js', 'rewards.js', 'rewards-app.js']) ok(!REAL.test(read(f)), 'A. no real store name in ' + f);
  const ca = read('connect-ai.js').match(/if \(demo\)\{[\s\S]*?\n {2}\}/);
  ok(ca && !REAL.test(ca[0]) && /Lantern Row Books/.test(ca[0]), 'A. the Connect your AI demo names the made-up store');
  ok(!REAL.test(read('start.js')) && !/blessed fig/i.test(read('opportunities.js')), 'A. no screen looks for the real name to spot the demo');
}

// D (rules). later.js: the same files in the same order, asked for in parts; the first part ends with what Today's top needs
{
  const added = [];
  const doc = { head: { appendChild: s => added.push(s) }, createElement: () => ({}), getElementById: () => null };
  const box = { window: {}, document: doc, location: { hash: '#/home' }, console };
  vm.runInNewContext(read('later.js'), box);
  const LATER = box.window.SSLater, stops = (read('later.js').match(/const STOPS = \[([^\]]*)\]/) || [])[1].match(/'[^']+'/g).map(x => x.slice(1, -1));
  ok(stops.length && stops.every(f => LATER.includes(f)), 'D. every stop is a file in the list (' + stops.join(', ') + ')');
  const first = LATER.indexOf(stops[0]) + 1;
  ok(added.length === first && ['weekly.js', 'shifts.js', 'inbox.js'].every(f => added.some(s => s.src === f)), 'D. at first only the files up to ' + stops[0] + ' are asked for (' + added.length + ')');
  for (let i = 0; i < added.length; i++) added[i].onload();
  ok(added.length === LATER.length && added.every((s, i) => s.src === LATER[i]), 'D. then the rest, each file once, in the same order (' + added.length + ' of ' + LATER.length + ')');
  ok(added.every(s => s.async === false), 'D. files still run in order');
  const css = fs.readFileSync(path.join(ROOT, 'app', 'styles.css'), 'utf8').match(/\.firstload\{[^}]*\}/)[0];
  ok(/margin:0 auto/.test(css) && /top:20vh/.test(css), 'D. the loading line is moved down, not pushed by a margin that moves the whole page');
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const LATER = (() => { const box = { window: {}, document: { head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null }, location: { hash: '' } }; vm.runInNewContext(read('later.js'), box); return box.window.SSLater; })();
  const SLOW = LATER.slice(LATER.indexOf('jot.js') + 1);
  const b = await chromium.launch();
  const mk = async slow => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', async rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
      const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
      // slow: every file after the first part takes 6 s (a slow phone, roughly)
      const name = q.replace(/^\/app\//, ''); if (slow && SLOW.includes(name)) await new Promise(r => setTimeout(r, 6000));
      rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }).catch(() => {}); });
    await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    return c;
  };
  const shot = (page, n) => OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };

  // D. slow files: Today is whole before every file is in, and nothing moved the page
  await step('D', async () => {
    const c = await mk(true), page = await c.newPage();
    await page.clock.setFixedTime(new Date('2026-12-31T11:00:00'));
    await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); });
    await page.addInitScript(() => { new MutationObserver(() => { const m = document.querySelector('main');
      if (!window.__sales && m && /in sales yesterday/.test(m.textContent)) window.__sales = { all: !!(window.SSApp && SSApp.allLoaded && SSApp.allLoaded()), seeAs: !!m.querySelector('.seeas') }; }).observe(document, { subtree: true, childList: true }); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 40000, polling: 200 });
    const r = await page.evaluate(() => Object.assign({ cls: window.__cls }, window.__sales));
    ok(r.all === false && r.seeAs, 'D. Today shows the sales line and See it as before every file is in (' + JSON.stringify(r) + ')');
    ok(r.cls < 0.1, 'D. layout shift while opening is under 0.1 (' + r.cls.toFixed(3) + ')');
    await shot(page, 'demo-p1-early');
    await c.close();
  });

  const c = await mk(false), page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 30000 });
  await page.waitForTimeout(800);

  // B. the demo line and the made-up name
  await step('B', async () => {
    const r = await page.evaluate(() => { const db = document.getElementById('demoBar');
      return { bar: db && !db.hidden && db.offsetHeight > 0 ? db.textContent : '', brand: document.querySelector('header .brand').textContent, all: document.body.innerText, title: document.title }; });
    ok(r.bar === 'Demo store, made-up numbers.', 'B. the demo line shows at the top (' + r.bar + ')');
    ok(/Lantern Row Books/.test(r.brand) && /Lantern Row Books/.test(r.title), 'B. the header and the tab name the made-up store (' + r.brand.trim() + ')');
    ok(!REAL.test(r.all), 'B. nothing on Home names the real store');
    await shot(page, 'demo-p1-home');
  });

  // C. See it as
  await step('C', async () => {
    const first = await page.evaluate(() => { const v = document.querySelector('main .view'), c = v && v.querySelector('.card'); return c ? c.className + ' | ' + c.innerText : ''; });
    ok(/seeas/.test(first) && /See it as:/.test(first) && /Owner/.test(first) && /Manager/.test(first) && /New hire/.test(first), 'C. the first card is See it as: Owner · Manager · New hire (' + first.replace(/\s+/g, ' ').slice(0, 80) + ')');
    ok(!/Connect Shopify/.test(await page.locator('main').innerText()), 'C. no Connect Shopify card on the demo Home');
    const pressed = () => page.evaluate(() => [...document.querySelectorAll('main .seeas button')].filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.textContent).join(','));
    ok(await pressed() === 'Owner', 'C. Owner is the one picked');
    await page.locator('main .seeas button', { hasText: 'Manager' }).click(); await page.waitForTimeout(700);
    let r = await page.evaluate(() => ({ tier: SSApp.state().tier, sel: document.getElementById('tierSel').value, hash: location.hash }));
    ok(r.tier === 'manager' && r.sel === 'manager' && /home/.test(r.hash), 'C. Manager sets View as to Manager and stays on Today (' + JSON.stringify(r) + ')');
    ok(await pressed() === 'Manager', 'C. the card is still first and shows Manager picked');
    await page.locator('main .seeas button', { hasText: 'New hire' }).click(); await page.waitForTimeout(700);
    r = await page.evaluate(() => ({ tier: SSApp.state().tier, sel: document.getElementById('tierSel').value }));
    ok(r.tier === 'staff' && r.sel === 'staff', 'C. New hire views the app as the newest level (' + JSON.stringify(r) + ')');
    await shot(page, 'demo-p1-newhire');
    // the New hire screen is the Front desk's own Today: its "Previewing as" bar is the way back
    await page.locator('main .viewbar button', { hasText: 'Back to Owner view' }).click(); await page.waitForTimeout(700);
    r = await page.evaluate(() => ({ tier: SSApp.state().tier, sel: document.getElementById('tierSel').value }));
    ok(r.tier === 'owner' && r.sel === 'owner' && await pressed() === 'Owner', 'C. back to Owner, See it as is first again (' + JSON.stringify(r) + ')');
    await page.locator('main .seeas button', { hasText: 'Manager' }).click(); await page.waitForTimeout(700);
    await page.locator('main .seeas button', { hasText: 'Owner' }).click(); await page.waitForTimeout(700);
    ok(await page.evaluate(() => SSApp.state().tier) === 'owner', 'C. from Manager, Owner on the card goes back');
  });
  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await c.close();

  // E. a real store: no demo line, no See it as
  await step('E', async () => {
    const c2 = await mk(false), p2 = await c2.newPage();
    await p2.goto('https://shop.test/shop-steady/app/#/home');
    await p2.waitForFunction(() => window.SSApp && SSApp.setupOf, null, { timeout: 15000 });
    await p2.waitForTimeout(500);
    const r = await p2.evaluate(() => ({ demo: SSApp.demo, bar: document.getElementById('demoBar').hidden, see: !!document.querySelector('.seeas'), name: SSApp.setupOf('main').name }));
    ok(r.demo === false && r.bar && !r.see, 'E. a real store has no demo line and no See it as (' + JSON.stringify(r) + ')');
    ok(r.name === 'Your store', 'E. a real store never gets the demo\'s name (' + r.name + ')');
    await c2.close();
  });
  await b.close(); done();
})();
