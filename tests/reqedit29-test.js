// Round 29 (Dec 19, zv147, zv150, zv145, council r59): a saved hold or request can be fixed in place (title, name,
// phone, hold-until), keeps its deposit, records who changed what, and can be undone.
// Run: node tests/reqedit29-test.js [screenshot folder]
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
  const text = () => page.locator('main').innerText();
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.wants = S.wants || { list: [] };
    S.wants.list.unshift({ id: 're1', site: S.site, at: new Date().toISOString(), by: 'Kayla', text: 'The Hobb', name: 'Noy Editcase', contact: '555-0917', paid: 5, hold: true, holdUntil: '2026-12-25', status: 'new' });
    SSApp.save(true); location.hash = '#/pickup'; SSApp.route(); });
  await page.waitForTimeout(400);
  await page.fill('input[aria-label="Customer name or phone"]', 'Editcase'); await page.waitForTimeout(300);
  await page.locator('main button', { hasText: 'Fix name, phone or title' }).click(); await page.waitForTimeout(200);
  ok(/The \$5\.00 deposit stays on it/.test(await text()), 'the edit form says the deposit stays');
  await page.fill('input[aria-label="Book or item"]', 'The Hobbit');
  await page.fill('input[aria-label="Phone or email"]', '555-0971');
  await page.fill('input[aria-label="Hold until"]', '2026-12-26');
  await shot('reqedit29-form');
  await page.locator('main button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(300);
  const x = () => page.evaluate(() => SSApp.state().wants.list.find(w => w.id === 're1'));
  let r = await x();
  ok(r.text === 'The Hobbit' && r.contact === '555-0971' && r.holdUntil === '2026-12-26' && r.paid === 5 && r.hold, 'title, phone and date fixed; deposit and hold kept');
  ok(r.edits && r.edits.length === 1 && r.edits[0].was.text === 'The Hobb' && r.edits[0].was.contact === '555-0917' && !('name' in r.edits[0].was), 'the change is recorded with what it was (only what changed)');
  ok(/Fixed, last by .+\(was: The Hobb · 555-0917/.test(await text()), 'the card says it was fixed and what it was');
  await page.locator('.toast button', { hasText: 'Undo' }).last().click(); await page.waitForTimeout(300);
  r = await x();
  ok(r.text === 'The Hobb' && r.contact === '555-0917' && r.holdUntil === '2026-12-25' && r.edits.length === 0, 'Undo puts it all back');
  // the last fix can be put back later from the card, not only from the 20-second message
  await page.locator('main button', { hasText: 'Fix name, phone or title' }).click(); await page.waitForTimeout(200);
  await page.fill('input[aria-label="Phone or email"]', '555-0971'); await page.locator('main button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.locator('main button', { hasText: 'Put that back' }).click(); await page.waitForTimeout(300);
  ok((await x()).contact === '555-0917' && (await x()).edits.length === 0, '"Put that back" on the card restores the last fix');
  await page.locator('main button', { hasText: 'Fix name, phone or title' }).click(); await page.waitForTimeout(200);
  await page.fill('input[aria-label="Phone or email"]', '555-09'); await page.locator('main button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(200);
  ok((await x()).contact === '555-0917' && /phone looks short/.test(await page.locator('body').innerText()), 'a short phone number is caught');
  await page.fill('input[aria-label="Phone or email"]', '555-0917');
  await page.fill('input[aria-label="Customer name"]', '');
  await page.locator('main button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(200);
  ok((await x()).name === 'Noy Editcase' && /keep the customer's name/.test(await page.locator('body').innerText()), 'with a deposit, the name can\'t be emptied');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
