// Round 48 (Dec 19, zv225; council r102): different volumes of one series are not flagged as duplicates.

// Run: node tests/volnum48-test.js [screenshot folder]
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
    const A = SSApp, m = (a, b) => A.titlesAlike({ text: a, name: 'Tran' }, { text: b, name: 'Tran' });
    return {
      v12v13: m('spy x family 12', 'spy x family 13'),
      same12: m('spy x family 12', 'Spy x Family 12'),
      lead0: m('spy x family 12', 'spy x family 012'),
      vol1: m('naruto vol 1', 'naruto 1'),
      vol1v2: m('naruto vol 1', 'naruto vol. 2'),
      hash: m('one piece #13', 'one piece 14'),
      big: m('one piece 105', 'one piece 106'),
      book2: m('wings of fire book 2', 'wings of fire book 3'),
      nonum: m('spy x family', 'spy x family 13'),
      dbz: m('dragon ball 3', 'dragon ball z 4'),
      year: m('best american essays 2024', 'best american essays 2025'),
      glued: m('jjk9', 'jjk 8'),
      glued2: m('jjk 7', 'jjk9'),
      gluedSame: m('jjk8', 'jjk 8'),
      v9: m('naruto v9', 'naruto v10'),
      x2: m('lego x2', 'lego x3'),
    };
  });
  ok(r.v12v13 === false, 'vol 12 and vol 13 are different books');
  ok(r.same12 && r.lead0, 'the same number (any case, "012") is still a possible duplicate');
  ok(r.vol1 === true && r.vol1v2 === false, '"vol 1" = "1", "vol 1" ≠ "vol. 2"');
  ok(r.hash === false && r.big === false && r.book2 === false, '"#13" vs 14, 105 vs 106, book 2 vs book 3 are different');
  ok(r.nonum === true, 'no number on one side keeps the usual check');
  ok(r.dbz === true, 'a different rest of the title falls back to the usual check');
  ok(r.glued === false && r.glued2 === false && r.gluedSame === true, '"jjk9" is volume 9 next to "jjk 8" (zv227), "jjk8" = "jjk 8"');
  ok(r.v9 === false, '"v9" vs "v10" are different volumes');
  ok(r.x2 === true, '"x2"-style glued words are not volumes (usual check)');
  ok(r.year === true, 'years are not volume numbers (usual check)');
  // on the page: saving vol 13 after vol 12 says "also has", not "Same book?"
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.state().wants = { list: [] }; SSApp.route = () => document.querySelector('main').replaceChildren(SSApp.quickJot()); SSApp.route(); });
  const B = 'input[aria-label="A customer wants"]';
  for (const v of ['spy x family 12 for Tran 7155550421', 'spy x family 13 for Tran 7155550421']) { await page.fill(B, v); await page.locator(B).first().press('Enter'); await page.waitForTimeout(600); }
  const t = await page.locator('#toasttray').innerText();
  ok(!/Same book\?/.test(t) && /Tran also has: spy x family 12/.test(t), 'saving vol 13 says "Tran also has: spy x family 12", not "Same book?": ' + t.replace(/\n/g, ' | ').slice(0, 200));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
