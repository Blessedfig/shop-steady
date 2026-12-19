// Round 30 (Dec 19, zv151, zv153, zv154, council r62): the customer's name and phone leave the title ("call", "phone",
// "Name Sarah Lin"), names read after Mr./Mrs. or "holds", and a phone with the wrong number of digits is asked about.
// Run: node tests/titleclean30-test.js [screenshot folder]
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
  const rd = t => page.evaluate(t => { const s = SSApp.jotShorthand ? SSApp.jotShorthand(t) : t; const o = SSApp.orderFrom(s); return { ask: SSApp.holdTitle(o.ask), name: o.name, contact: o.contact }; }, t);
  let r = await rd('Hold The Hobit until next Friday, $5 deposit. Name Sarah Lin, phone 555-201-8843');
  ok(r.ask === 'The Hobit' && r.name === 'Sarah Lin' && r.contact === '555-201-8843', 'labelled name and phone leave the hold title: ' + JSON.stringify(r));
  r = await rd('Dana wants Fourth Wing paperback call 555-0142');
  ok(r.ask === 'Fourth Wing paperback' && r.name === 'Dana', '"call" before the number leaves the title: ' + JSON.stringify(r));
  r = await rd('Mr. Chen wants Pachinko, call 555-0123');
  ok(r.ask === 'Pachinko' && r.name === 'Mr. Chen', '"Mr. Chen wants" reads the name: ' + JSON.stringify(r));
  r = await rd('Lonesome Dove for Mrs Abbott');
  ok(r.ask === 'Lonesome Dove' && r.name === 'Mrs Abbott', '"for Mrs Abbott" is a name even with no phone: ' + JSON.stringify(r));
  r = await rd('Raj Patel holds Onyx Storm 555-01999');
  ok(r.name === 'Raj Patel' && /Onyx Storm/.test(r.ask) && !/Raj/.test(r.ask) && r.contact === '555-01999', '"Raj Patel holds" reads the name, and a mistyped phone is still the phone: ' + JSON.stringify(r));
  r = await rd('Call Me By Your Name by Aciman');
  ok(/Call Me By Your Name/.test(r.ask), 'a title that starts with "Call" is kept: ' + JSON.stringify(r));
  r = await rd('The Phone Booth, Ann 555-0100');
  ok(/The Phone Booth/.test(r.ask) && r.name === 'Ann', 'a title with "Phone" in it is kept: ' + JSON.stringify(r));
  r = await rd('Wings of Fire book 5 Mrs Vang 715-555-01234');
  ok(r.contact === '715-555-01234' && r.name === 'Mrs Vang' && r.ask === 'Wings of Fire book 5', 'round 31: an 11-digit number is kept whole, and "Mrs Vang" before it is the name: ' + JSON.stringify(r));
  r = await rd('Wings of Fire book 5, Kim +1 715-555-0100');
  ok(r.contact === '+1 715-555-0100' && r.name === 'Kim' && r.ask === 'Wings of Fire book 5', 'council r64: +1 in front is read whole, "book 5" stays in the title: ' + JSON.stringify(r));
  r = await rd('Educated, Lee 715-555-0100 ext 12');
  ok(r.contact === '715-555-0100 ext 12' && r.name === 'Lee' && r.ask === 'Educated', 'an extension stays with the number: ' + JSON.stringify(r));
  r = await rd('Dune, Al 1-715-555-0100');
  ok(r.contact === '1-715-555-0100' && r.name === 'Al', 'a number with the 1 in front is read whole: ' + JSON.stringify(r));
  r = await rd('Mrs Dalloway, Ann 555-0100');
  ok(r.ask === 'Mrs Dalloway' && r.name === 'Ann', 'a title "Mrs Dalloway" stays the title: ' + JSON.stringify(r));
  r = await rd('The Last Phone Call, Bo 555-0101');
  ok(r.ask === 'The Last Phone Call' && r.name === 'Bo', 'a title ending in "Call" before the name stays: ' + JSON.stringify(r));
  // council r62: the wrong-length phone saves as typed, marked to check, with a Fix
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const n0 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('Sam Ortiz wants Onyx Storm 555-01999'); await box.press('Enter'); await page.waitForTimeout(500);
  const last = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok((await page.evaluate(() => SSApp.state().wants.list.length)) === n0 + 1 && last.contact === '555-01999' && last.name === 'Sam Ortiz' && last.phoneCheck === true, 'it saves as typed, marked to check: ' + JSON.stringify({ t: last.text, n: last.name, c: last.contact, k: last.phoneCheck }));
  ok(/That phone has 8 digits/.test(await page.locator('body').innerText()), 'and says the phone has 8 digits');
  await page.locator('.toast button', { hasText: 'Fix it' }).last().click(); await page.waitForTimeout(600);
  ok((await page.evaluate(() => location.hash)) === '#/pickup' && (await page.inputValue('input[aria-label="Customer name or phone"]')) === 'Sam Ortiz', 'Fix it opens Customer pickup on that customer');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  await page.fill('input[aria-label="Customer name or phone"]', 'Ortiz'); await page.waitForTimeout(300);
  ok(/Check this number/.test(await page.locator('main').innerText()), 'the saved request shows "Check this number"');
  await page.locator('main button', { hasText: 'Fix name, phone or title' }).first().click(); await page.waitForTimeout(200);
  await page.fill('input[aria-label="Phone or email"]', '555-0199'); await page.locator('main button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(300);
  ok(!(await page.evaluate(() => SSApp.state().wants.list.find(w => w.name === 'Sam Ortiz').phoneCheck)), 'fixing the phone clears the mark');
  // the fix form checks the digits too
  await page.locator('main button', { hasText: 'Fix name, phone or title' }).first().click(); await page.waitForTimeout(200);
  await page.fill('input[aria-label="Phone or email"]', '715-555-01234'); await page.locator('main button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().wants.list.find(w => w.name === 'Sam Ortiz').phoneCheck) === true && /Check this number/.test(await page.locator('main').innerText()), 'an 11-digit number typed in the fix form is marked to check');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
