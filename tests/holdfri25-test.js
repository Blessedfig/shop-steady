// Round 25 (Dec 19, zv131, council r46): "til fri" is read, the hold words leave the title, the hold rule shows before saving,
// and saved orders/holds are named once on the jot page, not listed again as notes to sort.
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
  const of = t => page.evaluate(t => SSApp.orderFrom(t), t);
  let o = await of('the hobbit hold til fri Dev 715-555-0144');
  ok(o.needBy && new Date(o.needBy + 'T12:00').getDay() === 5, '"til fri" is a Friday: ' + JSON.stringify(o));
  ok(await page.evaluate(() => SSApp.holdTitle(SSApp.orderFrom('the hobbit hold til fri, Dev, 715-555-0144').ask)) === 'the hobbit', 'the hold words leave the title');
  o = await of('Dune pickup tmrw'); ok(!!o.needBy && !/tmrw|tomorrow/i.test(o.ask), '"tmrw" is tomorrow and leaves the title: ' + JSON.stringify(o));
  ok(await page.evaluate(() => SSApp.holdTitle(SSApp.orderFrom('Hold The Night Circus (paperback) until next Tuesday').ask)) === 'The Night Circus (paperback)', 'round 26: "Hold The Night Circus … until next Tuesday" saves as the book');
  o = await of('The Hobbit hardcover. Paid nothing yet, needs it by Friday'); ok(!/paid nothing|\.\./i.test(o.ask) && /The Hobbit hardcover/.test(o.ask), 'round 26: "Paid nothing yet" leaves the title: ' + JSON.stringify(o));
  const fav = q => page.evaluate(q => SSApp.findSituations(q).some(x => x.id === 'favor'), q);
  ok((await fav('bag')) && (await fav('keep')) && (await fav('counter')), 'council r47: "bag", "keep", "counter" find the behind-the-counter card');
  ok(!(await fav('they said keep the change')) && !(await fav('counter-offer on a used book')) && !(await fav('I did not charge them')), 'council r47: "keep the change", "counter-offer", "did not charge them" do not');
  o = await of('Dune, paid in full'); ok(/paid in full/.test(o.ask), '"paid in full" is not stripped: ' + JSON.stringify(o));
  o = await of('Dune deposit $20'); ok(o.paid === 20 && o.ask === 'Dune', '"deposit $20" is still read: ' + JSON.stringify(o));
  ok(await page.evaluate(() => ['Hold the hobbit', 'Hold Me Closer', 'the hobbit hold til fri', 'Dune'].every(t => !/null|undefined/.test(SSApp.holdTitle(SSApp.orderFrom(t).ask) + ' ' + SSApp.orderFrom(t).ask + ' ' + SSApp.orderFrom(t).name))), 'council r47: no "null" or "undefined" in any read');
  o = await of('Friday Night Lights'); ok(!o.needBy, '"Friday Night Lights" is a title, not a date');
  o = await of('Sat Nov poems'); ok(!o.needBy, '"Sat Nov" is not a date');
  ok(await page.evaluate(() => SSApp.holdTitle('The Hold Steady') === 'The Hold Steady' && SSApp.holdTitle('Hold Me Closer') === 'Hold Me Closer'), 'titles with Hold in them keep it');
  o = await of('Saturday Night Fever soundtrack'); ok(!o.needBy, 'a title with a day name is not a date');
  // a hold date past the store's limit says so before saving
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('hold Dune for Sam 715-555-0111 til Jan 30'); await box.press('Enter'); await page.waitForTimeout(300);
  ok(/past the store's 3-day hold limit/.test(await page.locator('main').innerText()), 'a far date warns before saving, while the customer is there');
  await page.locator('main button.holdmax:visible').click(); await page.waitForTimeout(100);
  ok(!/past the store's 3-day hold limit/.test(await page.locator('main').innerText()), 'one tap sets the 3-day limit');
  await page.locator('input[aria-label="Hold until"]:visible').fill('2027-01-30'); await page.locator('input[aria-label="Hold until"]:visible').dispatchEvent('change'); await page.waitForTimeout(100);
  await page.locator('input[aria-label="Deposit taken, in dollars"]:visible').fill('10'); await page.waitForTimeout(100);
  ok(/Deposit read as \$10\.00/.test(await page.locator('main').innerText()), 'the note follows what is typed');
  ok(!/\bnull\b/.test(await page.locator('main').innerText()), 'round 26: no stray "null" on the hold card');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(400);
  const w = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok(w.hold && w.text === 'Dune', 'saved hold title is just the book: ' + w.text);
  // the jot page: saved orders/holds named once, notes listed to sort
  await page.evaluate(() => { const s = SSApp.state(); s.wants.list.unshift({ id: 'n1', site: s.site, by: SSApp.me(), status: 'new', text: 'likes cozy mysteries', at: new Date().toISOString() }); SSApp.save(true); location.hash = '#/jot'; SSApp.route(); });
  await page.waitForTimeout(500);
  const t = await page.locator('main').innerText();
  ok(/orders? (and holds )?saved|order or hold saved/.test(t) && /Customer pickup › Saved requests/.test(t), 'saved orders and holds are named once, with where they wait');
  const sortList = await page.locator('main .card', { hasText: 'Notes waiting to be sorted' }).innerText().catch(() => '');
  ok(/likes cozy mysteries/.test(sortList) && !/Dune/.test(sortList), 'the sort list has the note, not the hold: ' + sortList.replace(/\s+/g, ' '));
  await shot('holdfri25');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
