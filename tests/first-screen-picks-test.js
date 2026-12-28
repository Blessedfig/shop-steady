// Run: node tests/first-screen-picks-test.js [screenshot folder]
// The four first-screen picks from the right-now playtest (Christian, Dec 10: "fix the opening screen"):
//   1. no "choose a password" pop-up over Today: the ask is one quiet line on Today (Choose one / Not now)
//   2. the header names the store you're in, not "Downtown Stube"
//   3. the timing note no longer says "no names are kept" next to ticks that show names
//   4. Shopify connect asks for the shop's name in plain words; a name, an admin link or the old address all work
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

// 1 without a browser: afterSignIn hands the ask to the app when given a nudge
{
  const vm = require('vm'), made = [];
  const doc = { getElementById: () => null, querySelector: () => null, head: { appendChild: () => {} }, body: { appendChild: x => made.push(x) },
    createElement: () => ({ setAttribute() {}, append() {}, addEventListener() {}, appendChild() {}, style: {} }), createTextNode: t => t, addEventListener() {}, removeEventListener() {} };
  const store = {}; const ctx = { window: {}, document: doc, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, Date, String, Object };
  ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'lib', 'pw.js'), 'utf8'), ctx);
  let got = null; ctx.window.SSPw.afterSignIn({}, { email: 'a@b.c', user_metadata: {} }, 'code', { nudge: (open, later) => { got = { open, later }; } });
  ok(!!got && made.length === 0, '1: after an emailed-code sign-in, the password ask goes to the app, no pop-up is opened');
  got.later(); let again = null; ctx.window.SSPw.afterSignIn({}, { email: 'a@b.c', user_metadata: {} }, 'code', { nudge: () => { again = 1; } });
  ok(again === null, '1: "Not now" holds (no ask again on this device for a week)');
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part: no playwright'); return end(); }
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const f = path.join(ROOT, q); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  // 2: header = the store's name
  const names = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.setup = S.setup || {}; S.setup[S.site] = Object.assign({}, S.setup[S.site], { quick: { step: 5, done: true } });
    SSApp.save && SSApp.save(); SSApp.route(); return [(document.querySelector('header .brand .brand-store') || {}).textContent, SSApp.site().name]; });
  ok(names[0] === names[1] && names[0] !== 'Downtown Stube', '2: the header names the store (' + names[0] + ')');
  // 1: the nudge shows as a line on Today, and opens the dialog only when tapped
  await page.evaluate(() => { SSApp.pwNudge = { open: done => { window.__opened = 1; done(); }, later: () => { window.__later = 1; } }; SSApp.route(); });
  const line = page.locator('main .pwline');
  ok(await line.count() === 1 && /Choose a password/.test(await line.textContent()), '1: Today shows one quiet password line');
  ok(await page.locator('.sspw-back').count() === 0, '1: nothing covers Today');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'first-screen-picks-today.png') });
  await line.getByRole('button', { name: 'Not now' }).click();
  ok(await page.evaluate(() => window.__later === 1 && !SSApp.pwNudge) && await page.locator('main .pwline').count() === 0, '1: Not now hides the line');
  // 5: the chat on Today is one slim line (Dec 11: "a lot of useless info for a chat box that can be minimal")
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.locator('main form.askline').count() === 1 && await page.locator('main .junepanel, main .chat-chips').count() === 0, '5: Today has one slim ask line, no chat card, bubbles or chips');
  const h5 = await page.locator('main form.askline').evaluate(e => e.getBoundingClientRect().height);
  ok(h5 <= 64, '5: the ask line is one row (' + Math.round(h5) + 'px tall)');
  ok(await page.locator('.junefab').isHidden(), '5: no second "?" button on Today (the line is the way to ask there)');
  await page.locator('main form.askline input').fill('When do we close?'); await page.locator('main form.askline input').press('Enter');
  await page.locator('.junesheet').waitFor({ state: 'visible' }); await page.waitForFunction(() => !/…$/.test((document.querySelector('.junesheet .junelog') || {}).innerText || '…'));
  const st = await page.locator('.junesheet').innerText();
  ok(/When do we close\?/.test(st) && st.split('\n').length > 3, '5: sending opens the full conversation with the question asked and answered');
  await page.locator('.junesheet').getByRole('button', { name: 'Close' }).click();
  await page.evaluate(() => { location.hash = '#/checklists'; }); await page.waitForTimeout(800);
  ok(await page.locator('.junefab').isVisible(), '5: on other screens the corner "?" is back');
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(400);
  // 4: Shopify address in plain words
  const sa = await page.evaluate(() => ['blessed-fig', 'https://admin.shopify.com/store/blessed-fig/products?x=1', 'Blessed-Fig.myshopify.com', 'theblessedfigtree.com', ''].map(SSApp.shopAddress));
  ok(sa[0] === 'blessed-fig.myshopify.com' && sa[1] === 'blessed-fig.myshopify.com' && sa[2] === 'blessed-fig.myshopify.com', '4: a name, an admin link or the old address all become the Shopify address');
  ok(sa[3] === '' && sa[4] === '', '4: the shop\'s own web address is caught with a plain hint, not sent to Shopify');
  // 3: the timing note's own words
  const tj = fs.readFileSync(path.join(ROOT, 'app', 'timing.js'), 'utf8');
  ok(!/No names are kept/.test(tj) && /your name only shows where you did the work/.test(tj), '3: the timing note no longer says "no names are kept" beside named ticks');
  ok(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close(); end();
})().catch(e => { console.log('FAIL ' + e.message); fails++; end(); });
function end() { console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0); }
