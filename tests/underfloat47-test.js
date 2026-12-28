// Round 47 (Dec 19, zv222; council r100): "Balanced" says when the drawer is still under the float, and why.
// Run: node tests/underfloat47-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  const setup = (inTotal, inNote) => page.evaluate(([inTotal, inNote]) => { const S = SSApp.state(); const st = S.till.sites[S.site]; const now = new Date().toISOString();
    st.sessions = [{ id: 'u1', site: S.site, who: SSApp.me(), closedBy: SSApp.me(), inAt: now, closeAt: now, inTotal, ...(inNote ? { inNote } : {}), left: 148, toSafe: 0, diff: 0, sales: 0, refunds: 0, events: [] }];
    st.float = 150; SSApp.save(true); SSApp.route(); }, [inTotal, inNote]);
  await setup(148, 'short 2 at start'); await page.waitForTimeout(500);
  let t = await page.locator('main .tillresult').innerText();
  ok(/Balanced for your shift/.test(t) && /The drawer is still \$2\.00 under the \$150\.00 float\. This is the same as when your shift started\. Your note is with the owner\. The next person counts in \$148\.00\. Nothing more to do\./.test(t), 'a short start says it is still under the float, why, and what to do: ' + t.replace(/\n/g, ' | '));
  await setup(150, ''); await page.waitForTimeout(500);
  t = await page.locator('main .tillresult').innerText();
  ok(/still \$2\.00 under/.test(t) && /on the drawer record the owner sees/.test(t) && !/same as when your shift started/.test(t), 'a full start that ends under the float says the owner sees it on the record');
  await page.evaluate(() => { const S = SSApp.state(); const st = S.till.sites[S.site]; st.sessions[0].left = 150; st.sessions[0].inTotal = 150; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  t = await page.locator('main .tillresult').innerText();
  ok(/✅ Balanced/.test(t) && !/for your shift/.test(t) && !/under the/.test(t), 'a full drawer says plain Balanced, nothing extra');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
