// Round 28 (Dec 19, zv144, zv143, zv145, council r55): typed words are never lost. Something else and Save-note boxes
// keep their draft (per person, same day); the "unsent message is back · Clear it" line on I need the owner sits under
// Send (nothing above Send moves) and Clear it can be put back; Save note says the owner sees it and carries the words over.
// Run: node tests/drafts28-test.js [screenshot folder]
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
  // 1. Something else keeps what was typed after going Home and back
  await page.evaluate(() => { location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  const q = page.locator('main input[aria-label="What do you need to know?"]');
  await q.fill('Can I put a book aside for a regular?'); await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.evaluate(() => { location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  ok((await q.inputValue()) === 'Can I put a book aside for a regular?', 'Something else box keeps the typed question');
  ok(await page.locator('main .draftback').count() === 1, 'and says the unsent words are back');
  await page.locator('main button', { hasText: /^Ask$/ }).click(); await page.waitForTimeout(400);
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  ok((await q.inputValue()) === '', 'once asked, the draft is gone');
  // 2. Save note says where it goes and carries the words to I need the owner
  await page.evaluate(() => { location.hash = '#/away/vendor'; SSApp.route(); }); await page.waitForTimeout(500);
  const note = page.locator('main input[aria-label="Who came, or what was wrong"]');
  await note.fill('Rep from a publisher left a card'); await page.waitForTimeout(150);
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/away/vendor'; SSApp.route(); }); await page.waitForTimeout(500);
  ok((await note.inputValue()) === 'Rep from a publisher left a card', 'a Save-note box keeps its draft too');
  await page.locator('main button', { hasText: 'Save note' }).click(); await page.waitForTimeout(300);
  ok(/owner sees it on their list/.test(await page.locator('main .notewhere').innerText()), 'Save note says the owner sees it');
  await shot('drafts28-note');
  await page.locator('main .notewhere button').click(); await page.waitForTimeout(600);
  const ta = page.locator('main textarea[aria-label="What do you need the owner for?"]');
  ok(/^.+: Rep from a publisher left a card$/.test(await ta.inputValue()), 'Ask the owner carries the note words over, after the topic (wave 5)');
  // 3. the back line sits under Send, so the tick box stays right under the text box
  const order = await page.evaluate(() => { const c = document.querySelector('main textarea').closest('.card'); const els = [...c.querySelectorAll('textarea, .checkrow, button, p')];
    const i = x => els.indexOf(x); const send = [...c.querySelectorAll('button')].find(b => /Send to the owner/.test(b.textContent));
    const back = [...c.querySelectorAll('p')].find(p => /unsent message is back/.test(p.textContent));
    return { tick: i(c.querySelector('.checkrow')), send: i(send), back: i(back), backShown: back && !back.hidden }; });
  ok(order.backShown && order.tick < order.send && order.send < order.back, 'the "message is back" line is under Send, not between box and tick');
  await page.locator('main button', { hasText: 'Clear it' }).click(); await page.waitForTimeout(300);
  ok((await ta.inputValue()) === '', 'Clear it clears');
  await page.locator('.toast button', { hasText: 'Put it back' }).click(); await page.waitForTimeout(300);
  ok(/: Rep from a publisher left a card$/.test(await ta.inputValue()), 'Put it back restores the message');
  await shot('drafts28-needowner');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
