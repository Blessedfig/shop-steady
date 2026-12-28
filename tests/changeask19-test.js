// Round 20 (Dec 19, zv114, council r30): the ? box works out change from two amounts, and links the change helper filled in.
// Run: node tests/changeask19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; }); await page.waitForTimeout(200);
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return { t: r.t || '', acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : '']) }; }, q);
  let r = await ask('customer pays $50 cash for an $18.25 book, what change');
  ok(/Change: \$31\.75/.test(r.t) && /1 \$20 bill, 1 \$10 bill, 1 \$1 bill, 3 quarters/.test(r.t) && /Count it back/.test(r.t), 'two amounts + cash: the change, the pieces, and the count-back');
  ok(r.acts.some(a => a[1] === '#/ringup/change'), 'with a button to the change helper');
  r = await ask('50 for 18.25 give change');
  ok(/Change: \$31\.75/.test(r.t), 'short form works too');
  for (const q of ['customer paid $40, wants a $10 refund', 'can I give $5 off a $30 book in cash', 'two friends split $23.50 each pays half with cash']) {
    r = await ask(q); ok(!/^Change: /.test(r.t), 'not taken for change: ' + q);
  }
  r = await ask('give change for $50');
  ok(/I need two amounts/.test(r.t), 'one amount: asks for both, not "not sure"');
  r = await ask('$50 cash for an $18.25 book');
  ok(r.acts.some(a => /Other way round/.test(a[0])), 'offers "Other way round?" in case the bigger number is the total');
  ok(/^Change: \$31\.75/.test(r.t), 'the change comes first');
  await page.evaluate(() => { SSApp.changePre = { t: 18.25, g: 50 }; location.hash = '#/ringup/change'; }); await page.waitForTimeout(600);
  const det = await page.evaluate(() => { const d = document.getElementById('change'); return d && d.open ? d.innerText : ''; });
  ok(/Change: \$31\.75/.test(det), 'the helper opens with the numbers filled in and the answer shown');
  await shot('changeask19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
