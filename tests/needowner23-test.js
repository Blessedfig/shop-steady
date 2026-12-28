// Round 23 (Dec 19, zv126/zv121/zv115, council r40): "I need the owner" keeps the typed message when you look at a
// ready answer, never moves the Send button, and only suggests real topic matches. Run: node tests/needowner23-test.js [shots]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; Object.keys(localStorage).filter(k => k.startsWith('ss-needowner-draft')).forEach(k => localStorage.removeItem(k)); location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(500);
  const ta = page.locator('textarea[aria-label="What do you need the owner for?"]');
  const send = page.locator('main button', { hasText: 'Send to the owner' });
  const y0 = (await send.boundingBox()).y;
  await ta.fill('A kid broke a $12 mug and the parent will not pay, I did not charge them'); await page.waitForTimeout(1000);
  const y1 = (await send.boundingBox()).y;
  ok(Math.abs(y1 - y0) < 2, 'the Send button does not move when suggestions show (' + Math.round(y0) + ' -> ' + Math.round(y1) + ')');
  const sug = await page.locator('main .readyans a').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(!sug.some(x => /check|phone|charging|favor/.test(x)), 'no "pay by check" or "charge a phone" from passing words: ' + sug.join(' '));
  ok(sug.length === 0 || sug[0] === '#/away/broke', 'a broken item, if anything: ' + sug.join(' '));
  await shot('needowner23');
  // leave for a ready answer and come back: the message is still there
  await ta.fill('driver wants me to sign for a package for the upstairs guest'); await page.locator('main label.checkrow input').check(); await page.waitForTimeout(1000);
  ok(/Your message stays/.test(await page.locator('main').innerText()), 'the suggestion says the message stays');
  await page.locator('main .readyans summary').first().click(); await page.waitForTimeout(300);
  ok(/#\/needowner/.test(await page.evaluate(() => location.hash)) && /sign/i.test(await page.locator('main .readyans details[open]').innerText()), 'tapping a suggestion opens it right here, without leaving the page');
  await page.locator('main .readyans a').first().click(); await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = '#/needowner'; }); await page.waitForTimeout(600);
  ok(/sign for a package/.test(await ta.inputValue()) && await page.locator('main label.checkrow input').isChecked(), 'back on I need the owner: the message and "Needed today" are still there');
  ok(/Your unsent message is back/.test(await page.locator('main').innerText()), 'with "Your unsent message is back · Clear it"');
  await send.click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('ss-needowner-draft'))), 'once sent, the kept copy is cleared');
  await page.evaluate(() => { location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(await ta.inputValue() === '', 'and the box starts empty next time');
  // the logged messages: a short drawer gets the drawer answer, not a lost child
  await ta.fill('owner says my drawer was $10 short yesterday, what do I do'); await page.waitForTimeout(1000);
  const s2 = await page.locator('main .readyans a').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(!s2.includes('#/away/lostchild') && (s2.length === 0 || s2[0] === '#/away/money'), 'a short drawer: no lost-child suggestion: ' + s2.join(' '));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
