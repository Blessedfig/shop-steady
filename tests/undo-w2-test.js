// Wave 2 (zv270, zv266, zv267; council r120): one save message with an Undo at a time, the Undo names its request and
// says what it took back (with Put it back); "It's here" on a request nobody ordered asks first; a "Something's wrong"
// report has its own photo button and is listed under I need the owner > My reports; Learn this names the real button.
// Run: node tests/undo-w2-test.js [screenshot folder]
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
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const W = () => page.evaluate(() => ((SSApp.state().wants || {}).list || []).map(w => w.text));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); });
  await page.waitForTimeout(300);
  const box = () => page.locator('input[aria-label="A customer wants"]').first();
  const jot = async t => { if (!(await box().count())) await page.evaluate(() => document.querySelector('main').prepend(SSApp.quickJot()));
    const n = (await W()).length; await box().fill(t); await box().press('Enter');
    for (let i = 0; i < 50 && (await W()).length === n; i++) await page.waitForTimeout(100); // a busy machine can take longer than a fixed wait
    await page.waitForTimeout(500); };
  await jot('Night Garden new hardcover for Pat Example 715-555-0199');
  await jot('Moon Atlas for Sam Sample 715-555-0123');
  // 1. one message with an Undo at a time, and its Undo names its own request
  const undos = await page.locator('#toasttray .toast button', { hasText: 'Undo' }).allInnerTexts();
  ok(undos.length === 1 && /Moon Atlas/.test(undos[0]), 'after two saves only the newest message has an Undo, and it names it (' + undos.join(' | ') + ')');
  await shot('undo-w2-toast');
  await page.locator('#toasttray .toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(400);
  let list = await W();
  ok(list.some(t => /Night Garden/.test(t)) && !list.some(t => /Moon Atlas/.test(t)), 'Undo takes back only the newer request; the older one stays');
  const said = (await page.locator('#toasttray').innerText());
  ok(/Taken back\. Removed the request for Moon Atlas/.test(said) && !/nothing was saved/.test(said), 'the message says what was removed (' + said.replace(/\s+/g, ' ').slice(0, 90) + ')');
  await page.locator('#toasttray .toast button', { hasText: 'Put it back' }).click(); await page.waitForTimeout(400);
  list = await W();
  ok(list.some(t => /Moon Atlas/.test(t)) && list.some(t => /Night Garden/.test(t)), 'Put it back restores it');
  // a box that shows up late (within a second of a redraw) keeps what is typed into it right away
  await page.evaluate(() => { const old = box0(); if (!old) document.querySelector('main').prepend(SSApp.quickJot()); box0().focus(); SSApp.route(); document.querySelectorAll('main .jotcard').forEach(x => x.remove());
    function box0() { return document.querySelector('input[aria-label="A customer wants"]'); } });
  const late = await page.evaluate(async () => { document.querySelector('main').prepend(SSApp.quickJot()); const el = document.querySelector('input[aria-label="A customer wants"]'); el.focus(); el.value = 'River Songs'; el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300)); const v = el.value; el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); return v; });
  ok(late === 'River Songs', 'text typed into a box that was drawn late is not wiped (' + late + ')');
  // plain messages don't pile up either
  await page.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); SSApp.toast('one'); SSApp.toast('two'); });
  ok((await page.locator('#toasttray .toast').count()) === 1, 'a new plain message replaces the old one');
  // 2. "It's here" on a request nobody ordered asks first
  await page.evaluate(() => { location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[aria-label="Customer name or phone"]', 'Pat Example'); await page.waitForTimeout(300);
  await page.locator('button', { hasText: "It's here: picked up" }).first().click(); await page.waitForTimeout(200);
  ok(/This was never ordered\. Is the book really here\?/.test(await page.locator('main').innerText()), 'a never-ordered request asks if the book is really here');
  await page.locator('button', { hasText: 'No, keep it on the list' }).click(); await page.waitForTimeout(200);
  const st = () => page.evaluate(() => SSApp.state().wants.list.find(x => /Night Garden/.test(x.text)).status);
  ok(await st() === 'new', 'No keeps it on the list');
  await page.locator('button', { hasText: "It's here: picked up" }).first().click();
  await page.locator('button', { hasText: 'Yes, mark picked up anyway' }).click();
  await page.fill('input[aria-label="Price on the register ($)"]', '28'); await page.locator('button', { hasText: 'Picked up: show what to collect' }).click(); await page.waitForTimeout(300);
  ok(await st() === 'done', 'Yes, then the price, marks it picked up');
  // 3. Something's wrong: a photo button, a message that says where it went, and My reports
  await page.evaluate(() => { location.hash = '#/checklists'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.locator('main button', { hasText: "Something's wrong" }).first().click();
  ok(await page.locator('main .wrongbox button', { hasText: 'Add a photo' }).count() === 1 && await page.locator('main .wrongbox button', { hasText: 'a photo helps' }).count() === 0, 'the form has its own photo button, and Send no longer promises one');
  await page.locator('main .wrongbox select').selectOption('Something else');
  await page.locator('main .wrongbox input[type="text"]').fill('Shelf bracket broke in the back');
  await page.locator('main .wrongbox button', { hasText: /^Send$/ }).click(); await page.waitForTimeout(400);
  ok(/My reports/.test(await page.locator('#toasttray').innerText()), 'after sending it says where it went and where to find it');
  await page.evaluate(() => { location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(500);
  const mine = await page.locator('section[aria-label="My reports"]').innerText().catch(() => '');
  ok(/Shelf bracket broke/.test(mine) && /✓ Sent|Sending|Open/.test(mine), 'I need the owner lists the report with its status (' + mine.replace(/\s+/g, ' ').slice(0, 80) + ')');
  await shot('undo-w2-reports');
  // 4. Learn this names the real button
  const src = fs.readFileSync(path.join(ROOT, 'app/counter-data.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'app/training.js'), 'utf8');
  ok(!/Report not done/.test(src) && /Something\\?'s wrong/.test(src), 'the checklist lesson says "Something\'s wrong", the real button');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
