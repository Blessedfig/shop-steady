// Round 23 (Dec 19, zv123/zv125, council r38): a deposit or hold needs a name and phone; the same deposit saved twice
// in an hour is caught; an old one without a name can be found and fixed. Run: node tests/depositname23-test.js [shots]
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
  const n = () => page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  const n0 = await n();
  ok(await page.evaluate(() => SSApp.jotAdd('Dune', '', '', { paid: 10 })) === null && await n() === n0, 'a $10 deposit with no name or phone is not saved');
  ok(/needs the customer's name and a phone/.test(await page.locator('body').innerText()), 'and says why');
  ok(!!(await page.evaluate(() => SSApp.jotAdd('Dune', 'Jay Lee', '715-555-0170', { paid: 10 }))) && await n() === n0 + 1, 'with name and phone it saves');
  ok(await page.evaluate(() => SSApp.jotAdd('Dune', 'Jay Lee', '715-555-0170', { paid: 10 })) === null && await n() === n0 + 1, 'the same title and deposit again within the hour is caught');
  ok(/Already saved/.test(await page.locator('body').innerText()), 'with "Already saved ... fix it there"');
  await page.locator('.toast button', { hasText: 'Save anyway' }).last().click(); await page.waitForTimeout(300);
  ok(await n() === n0 + 2, '"Save anyway" saves a real second one');
  ok(await page.evaluate(() => SSApp.jotAdd('Dune 2', 'Jay Lee', 'x', { paid: 10 })) === null, 'a junk phone ("x") does not count');
  ok(await page.evaluate(() => SSApp.jotAdd('Dune 3', 'Pat No-Phone', '', { paid: 10 })) === null, 'a name but no phone: not saved yet');
  await page.locator('.toast button', { hasText: "They won't give a phone" }).last().click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const x = SSApp.state().wants.list[0]; return x.text === 'Dune 3' && x.noContact === true && x.name === 'Pat No-Phone'; }), '"They won\'t give a phone: save with the name" saves it, flagged');
  ok(!!(await page.evaluate(() => SSApp.jotAdd('Iron Flame', '', '', {}))), 'a plain note with no money still saves with no name');
  // hold: name and phone on the question, required
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(500);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('hold 2 books until Saturday, $5 deposit'); await box.press('Enter'); await page.waitForTimeout(300);
  ok(await page.locator('input[aria-label="Hold for (name)"]:visible').count() === 1, 'the hold question asks for a name and phone');
  const n1 = await n();
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(300);
  ok(await n() === n1 && await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')) === 'Hold for (name)', 'empty name: not saved, focus goes to Name');
  await page.locator('input[aria-label="Hold for (name)"]:visible').fill('Olena K');
  await page.locator('input[aria-label="Their phone or email"]:visible').fill('715-555-0190');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(300);
  const w = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok(w.hold && w.name === 'Olena K' && w.contact === '715-555-0190' && w.paid === 5 && new Date(w.holdUntil + 'T12:00').getDay() === 6, 'saved with name, phone, $5 and Saturday');
  const tt = await page.locator('body').innerText();
  ok(/Ring the \$5\.00 on the register as a deposit/.test(tt) && !/ask for a deposit/.test(tt), 'the message says to ring the $5, and doesn\'t ask for a deposit already taken');
  // an old deposit with no name shows on Customer pickup and can be fixed
  await page.evaluate(() => { const S = SSApp.state(); S.wants.list.unshift({ id: 'noname1', site: S.site, at: new Date().toISOString(), text: 'Wings of Fire 3', status: 'new', paid: 10 }); SSApp.save(true); location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('input[aria-label="Customer name or phone"]', 'Wings of Fire'); await page.waitForTimeout(400);
  ok(/No name or phone/.test(await page.locator('main').innerText()), 'a deposit with no name is listed on Customer pickup, marked');
  await page.locator('main button', { hasText: 'Add name and phone' }).first().click(); await page.waitForTimeout(200);
  await page.locator('main input[aria-label="Customer name"]').last().fill('Jaden P'); await page.locator('main input[aria-label="Phone or email"]').last().fill('715-555-0155');
  await page.locator('main .reqact button', { hasText: /^Save$/ }).click(); await page.waitForTimeout(300);
  const f = await page.evaluate(() => SSApp.state().wants.list.find(x => x.id === 'noname1'));
  ok(f.name === 'Jaden P' && f.contact === '715-555-0155', 'and the name and phone can be added there');
  await shot('depositname23');
  // the owner's sort list counts the ones with money and no name
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.wants.list.unshift({ id: 'noname2', site: S.site, at: new Date().toISOString(), text: 'Some held book', status: 'new', hold: true }); SSApp.save(true); location.hash = '#/wants'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(/1 has money or a hold but no name or phone/.test(await page.locator('main').innerText()), 'the owner\'s list counts the ones with money or a hold and no name');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; });
  // the order form never pre-fills a deposit that wasn't taken
  await page.evaluate(() => { location.hash = '#/wantbook'; }); await page.waitForTimeout(500);
  ok(await page.evaluate(() => [...document.querySelectorAll('input[aria-label="Deposit taken, in dollars"]')].every(i => !i.value || i.value === '0')), 'the order form leaves "Deposit taken" empty until someone types it');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
