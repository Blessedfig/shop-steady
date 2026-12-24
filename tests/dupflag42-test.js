// Round 42 (Dec 19, zv199; council r88): "Possible duplicate" only when the customer AND the title match.

// Run: node tests/dupflag42-test.js [screenshot folder]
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
  const r = await page.evaluate(() => {
    const S = SSApp.state(); S.wants = S.wants || { list: [] }; const site = S.site;
    const mk = (id, text, name, contact, hold) => ({ id, text, name, contact, site, status: 'new', at: new Date().toISOString(), ...(hold ? { hold: true } : {}) });
    const a = mk('d1', 'Hold Babel', 'Ruth', '715-555-0151', true), b = mk('d2', 'Yellowface', 'Ruth', '715-555-0151');
    const c = mk('d3', 'Babel: An Arcane History', 'Ruth', '715-555-0151'), d = mk('d4', 'The Wild Robbot', 'Mai', '715-555-0131'), e = mk('d5', 'The Wild Robot', 'Mai', '');
    const f = mk('d6', 'The Book of Doors', 'Sam', '715-555-0170'), g = mk('d7', 'The Book of Night', 'Sam', '715-555-0170');
    S.wants.list = [a, b]; const ab = SSApp.sameCustomer(b).length, also = SSApp.alsoForCustomer(b).map(y => y.text);
    S.wants.list = [a, b, c]; const ac = SSApp.sameCustomer(c).map(y => y.id);
    S.wants.list = [d, e]; const de = SSApp.sameCustomer(e).length;
    S.wants.list = [f, g]; const fg = SSApp.sameCustomer(g).length;
    S.wants.list = []; SSApp.save(true);
    return { ab, also, ac, de, fg };
  });
  ok(r.ab === 0 && r.also.join() === 'Hold Babel', 'a hold of one book and an order of another: no duplicate flag, a calm "also has" instead');
  ok(r.ac.join() === 'd1', 'the same book with a subtitle is still flagged (and not the other book)');
  ok(r.de === 1, 'a one-letter typo in the title is still flagged');
  ok(r.fg === 0, '"The Book of Doors" and "The Book of Night" are different books');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); }); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('Dog Man 13 for Nora 715-555-0150'); await box.press('Enter'); await page.waitForTimeout(500);
  await box.fill('Wings of Fire 2 for Nora 715-555-0150'); await box.press('Enter'); await page.waitForTimeout(500);
  const t = await page.locator('body').innerText();
  ok(!/already had a request saved/.test(t) && /Nora also has: Dog Man 13/.test(t), 'the save message says what else Nora has, with no remove-one warning');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
