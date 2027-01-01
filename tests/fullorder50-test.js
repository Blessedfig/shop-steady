// Round 50 (Dec 19, zv233, zv227, zv231; council r105): "Add the name" on a save with no name; a saved request becomes a full order in Fix.

// Run: node tests/fullorder50-test.js [screenshot folder]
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
  await page.fill(B, 'dog man 5 for grandma 7155550612'); await page.locator(B).first().press('Enter'); await page.waitForTimeout(600);
  const last = () => page.evaluate(() => SSApp.state().wants.list[0]);
  ok(await page.locator('.toast[data-saveid] .namefix', { hasText: 'Add the name' }).count() === 1, 'a save with no name has "Add the name" (zv233)');
  await page.click('.toast[data-saveid] .namefix'); await page.waitForTimeout(300);
  ok(/Who is it for\? \(the person picking it up/.test(await page.locator('#toasttray').innerText()) && !(await page.locator('.toast .titlepart').count()), 'it asks who is picking it up, with no title button');
  await page.locator('.toast input.namefixin').fill('Mrs. Hersi'); await page.locator('.toast input.namefixin').press('Enter'); await page.waitForTimeout(300);
  let x = await last();
  ok(x.name === 'Mrs. Hersi' && x.text === 'dog man 5 for grandma' && x.nameFix === 'added', 'the name is saved and "for grandma" stays as a note: ' + JSON.stringify([x.name, x.text]));
  await page.evaluate(() => { SSApp.route = window.__orig; location.hash = '#/jot/mine'; SSApp.route(); }); await page.waitForTimeout(700);
  const row = page.locator('main li', { hasText: 'dog man 5' }).first();
  await row.locator('button.minefix').click(); await page.waitForTimeout(300);
  ok(await row.locator('input[aria-label="Needed by"]').count() === 1 && await row.locator('input[aria-label="Deposit taken ($)"]').count() === 1, 'Fix shows Needed by and Deposit taken together');
  await row.locator('input[aria-label="Needed by"]').fill('2026-12-30'); await row.locator('input[aria-label="Deposit taken ($)"]').fill('10');
  await row.locator('button', { hasText: /^Save changes$/ }).click(); await page.waitForTimeout(500);
  x = await last();
  ok(x.needBy === '2026-12-30' && +x.paid === 10 && x.edits && x.edits.length === 1, 'saving makes it a full order (date + $10), with history');
  const ds = await page.evaluate(() => { const p = SSApp.runWeek.myWeek && SSApp.runWeek.myWeek(); return 'ok'; });
  await page.evaluate(() => { location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(700);
  await page.locator('main button', { hasText: 'Put that back' }).first().click(); await page.waitForTimeout(400);
  x = await last();
  ok(!x.needBy && !(+x.paid > 0), '"Put that back" takes the date and deposit off again');
  // Order a customer's list, with the extra hints off (Expert): a missing hint printed the word "null" (bot pass 11)
  await page.evaluate(() => { const s = SSApp.state(); s.tier = 'manager'; SSApp.setHelpLevel('expert'); SSApp.save();
    (s.listorders = s.listorders || {})[s.site] = { lists: [{ id: 'nl', cust: 'Pat Sample', at: '2027-01-01', needBy: '', lines: [
      { id: 'a', ask: 'Tin Robot vol 13', title: 'Tin Robot vol 13', qty: 1, do: 'order', ch: 'amazon', g: 'other', checks: { prh: { r: 'no' }, faire: { r: 'no' } } },
      { id: 'b', ask: 'Paper Moon', title: 'Paper Moon', qty: 1, do: 'sold', ch: 'amazon', g: 'other' }] }] };
    location.hash = '#/listorder/nl'; SSApp.route(); });
  await page.waitForSelector('text=Order sheets');
  ok(await page.evaluate(() => SSApp.helpLevel() === 'expert' && !/\bnull\b/.test(document.querySelector('main').innerText)), 'a customer list never shows the word "null"');
  await page.evaluate(() => { const s = SSApp.state(), l = s.listorders[s.site].lists[0].lines[0]; Object.assign(l, { g: 'viz', ch: 'faire', checks: {} }); SSApp.save(); SSApp.route(); });
  await page.waitForSelector('text=No need to check');
  const vz = await page.innerText('main');
  ok(/No need to check: Penguin Random House, Hachette, Scholastic don't sell VIZ Media books\./.test(vz) && !/Check Penguin Random House/.test(vz), 'a VIZ book never asks for Penguin Random House');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
