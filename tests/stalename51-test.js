// Round 51 (Dec 19, zv237; council r106): an old "Is joy the name? Yes" pop-up overwrote a name fixed by hand. It now acts only while the request is unchanged, closes when the request is fixed, and has a real "No".

// Run: node tests/minefix48-test.js [screenshot folder]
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const home = () => page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.evaluate(() => { window.__orig = SSApp.route; });
  await home(); await page.waitForTimeout(300);
  const B = 'input[aria-label="A customer wants"]';
  const save = async v => { await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await page.fill(B, v); await page.locator(B).first().press('Enter'); await page.waitForTimeout(700); };
  const find = re => page.evaluate(s => SSApp.state().wants.list.find(w => new RegExp(s).test(w.text)), re);
  const tray = () => page.evaluate(() => (document.querySelector('#toasttray') || document.body).innerText);
  // (a) changed since the save (another device, or a fix elsewhere): Yes does nothing to the data
  await save('a wish for joy 715-555-0632');
  const tz = page.locator('.toast[data-saveid]').last();
  ok(await tz.locator('.namefix').count() === 1 && await tz.locator('.namefixno').count() === 1, 'the ask has Yes and a "No, it\'s the title"');
  await page.evaluate(() => { const x = SSApp.state().wants.list.find(w => /wish/.test(w.text)); x.name = 'Tom Vue'; x.text = 'A Wish for Joy'; (x.edits = x.edits || []).push({ at: new Date().toISOString(), was: { name: '' } }); SSApp.save(); });
  await tz.locator('.namefix').click(); await page.waitForTimeout(300);
  let x = await find('Wish');
  ok(x.name === 'Tom Vue' && x.text === 'A Wish for Joy', 'an old Yes leaves a hand fix alone (got ' + JSON.stringify([x.name, x.text]) + ')');
  ok(/Already fixed: saved for Tom Vue: A Wish for Joy\./.test(await tray()), 'and says what is saved');
  // (a') same text typed back still counts as changed (edit count)
  await save('the moon for hope 715-555-0633');
  const t2 = page.locator('.toast[data-saveid]').last();
  await page.evaluate(() => { const x = SSApp.state().wants.list.find(w => /moon/.test(w.text)); (x.edits = x.edits || []).push({ at: new Date().toISOString(), was: { name: 'x' } }); SSApp.save(); });
  await t2.locator('.namefix').click(); await page.waitForTimeout(300);
  x = await find('moon');
  ok(!x.name && /for hope/.test(x.text), 'a hand edit back to the same words still blocks the old Yes');
  // (b) fixing it by hand closes its save pop-up
  await save('owl diaries 3 for june 715-555-0634');
  ok(await page.locator('.toast[data-saveid]').count() === 1, 'save pop-up is open');
  await page.evaluate(() => { SSApp.route = window.__orig; location.hash = '#/jot/mine'; SSApp.route(); }); await page.waitForTimeout(700);
  const row = page.locator('main li', { hasText: 'owl diaries 3' }).first();
  await row.locator('button.minefix').click(); await page.waitForTimeout(300);
  await row.locator('.reqedit input[aria-label="Customer name"]').fill('June Moua');
  await row.locator('button', { hasText: /^Save changes$/ }).first().click(); await page.waitForTimeout(500);
  ok(await page.locator('.toast[data-saveid]').count() === 0, 'a fix by hand closes the older save pop-up for that request');
  x = await find('owl diaries');
  ok(x.name === 'June Moua', 'the hand fix is kept');
  // (c) No is a real answer: the word stays in the title and the name is asked
  await home(); await page.waitForTimeout(300);
  await save('babel for hope 715-555-0635');
  await page.locator('.toast[data-saveid]').last().locator('.namefixno').click(); await page.waitForTimeout(300);
  x = await find('babel');
  ok(x.nameFix === 'no' && /for hope/.test(x.text) && !x.name, 'No keeps "for hope" in the title and is logged');
  ok(await page.locator('.toast input.namefixin').count() === 1 && (await page.inputValue('.toast input.namefixin')) === '' && /Who is it for\?/.test(await tray()) && await page.locator('.toast .titlepart').count() === 0, 'then asks who it is for, empty box');
  await page.locator('.toast input.namefixin').fill('Kim Lo'); await page.locator('.toast input.namefixin').press('Enter'); await page.waitForTimeout(300);
  x = await find('babel');
  ok(x.name === 'Kim Lo' && x.text === 'babel for hope' && x.nameFix === 'added', 'the name typed is saved, title untouched (got ' + JSON.stringify([x.name, x.text, x.nameFix]) + ')');
  // an unchanged request: Yes still works as before
  await save('wonder for nora 715-555-0636');
  await page.locator('.toast[data-saveid]').last().locator('.namefix').click(); await page.waitForTimeout(300);
  x = await find('^wonder');
  ok(x.name === 'Nora' && x.text === 'wonder', 'Yes on a fresh save still sets the name');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
