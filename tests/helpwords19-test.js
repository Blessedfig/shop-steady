// Round 19 (Dec 19, zv107 + zv109, council r25): the ? help box understands a long sentence and everyday words.
// Run: node tests/helpwords19-test.js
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
  let r = await ask('power flickered card reader restarted in the middle of a sale what do i do');
  ok(/Orders on the register/.test(r.t) && !/Close the store/.test(r.t), 'a long card-reader sentence gets the reader answer, with "check Orders first"');
  r = await ask('what do i do');
  ok(!/Not sure/.test(r.t) && r.acts.length >= 1, 'a short "what do i do" still gets what\'s next');
  r = await ask('what do i do about the card reader');
  ok(/Orders on the register|restart/i.test(r.t) && !/Close the store/.test(r.t), 'a short question with a topic gets the topic, not what\'s next');
  r = await ask('what ifs');
  ok(r.acts.some(a => a[1] === '#/room/whatifs'), '"what ifs" with a space works too');
  r = await ask('a customer asks to use the bathroom');
  ok(/restroom/i.test(r.t) && !/Not sure/.test(r.t), '"bathroom" gets the restroom answer');
  r = await ask('can someone use the toilet');
  ok(/restroom/i.test(r.t), '"toilet" too');
  r = await ask('Where is the What-ifs room?');
  ok(r.acts.some(a => a[1] === '#/room/whatifs') && r.acts.length === 3, '"What-ifs" lists the three practice rooms');
  r = await ask('practice room');
  ok(r.acts.some(a => a[1] === '#/room/closing'), '"practice room" too');
  r = await ask('the card reader is frozen');
  ok(/Orders on the register|restart/i.test(r.t), 'a frozen reader gets the reader answer');
  const short = await page.evaluate(() => SSApp.READER.short);
  ok(/charge twice/.test(short), 'the short reader answer says to check Orders first');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
