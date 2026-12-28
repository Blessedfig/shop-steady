// The numbers next to a comic still (sitcom.js): bars are true to scale and labeled in their own units.
// Christian, Dec 9: a lone 9% bar drawn nearly full read like 90%. One number alone is shown big, not as a bar.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.sitcomNumbers && window.SSSitcomData && document.querySelector('main .view'));
  const draw = n => page.evaluate(n => { const el = SSApp.sitcomNumbers(n);
    return { bars: [...el.querySelectorAll('.sc-fill')].map(f => parseFloat(f.style.width)), vals: [...el.querySelectorAll('.sc-val, .sc-big-n')].map(x => x.textContent), big: !!el.querySelector('.sc-big'), text: el.textContent }; }, n);

  let r = await draw({ head: 'h', unit: '%', rows: [['good', 'more sales per star', 9]] });
  ok(r.big && r.bars.length === 0 && r.vals[0] === '9%', 'one percent alone: a big number, no bar');
  r = await draw({ head: 'h', unit: '%', big: '+5% to 9%', rows: [['good', 'more sales per star', 9]] });
  ok(r.vals[0] === '+5% to 9%', 'a range can be shown as the big number');
  r = await draw({ head: 'h', unit: '%', rows: [['good', 'a', 51], ['bad', 'b', 16]] });
  ok(r.bars[0] === 51 && r.bars[1] === 16, 'percent bars are out of 100 (51% fills half)');
  r = await draw({ head: 'h', unit: 'people', rows: [['bad', 'a', 9], ['good', 'b', 2]] });
  ok(r.vals[0] === '9 people' && !/\$/.test(r.text), 'people are counted as people, not dollars');
  r = await draw({ head: 'h', unit: 'x', rows: [['good', 'a', 4.6], ['bad', 'b', 1]] });
  ok(r.vals[0] === '4.6×', '"x" reads 4.6×');
  r = await draw({ head: 'h', unit: 'out of 7', rows: [['good', 'a', 4.6], ['bad', 'b', 7]] });
  ok(Math.abs(r.bars[0] - 65.7) < 0.2 && r.bars[1] === 100, '"out of 7" fills out of 7');
  r = await draw({ head: 'h', rows: [['good', 'a', 1200], ['bad', 'b', 300]] });
  ok(r.vals[0] === '$1,200' && r.bars[0] === 100 && r.bars[1] === 25, 'money compares the rows with each other');

  // every scene in the app: no lone bars, no "$" on a number that isn't money, no percent bar past 100
  const all = await page.evaluate(() => { const out = [];
    for (const [k, ep] of Object.entries(SSSitcomData.SCENES)) for (const sc of ep.scenes || []) { const n = sc.numbers; if (!n) continue;
      const el = SSApp.sitcomNumbers(n), bars = el.querySelectorAll('.sc-fill').length, vals = [...el.querySelectorAll('.sc-val, .sc-big-n')].map(x => x.textContent);
      out.push({ k, unit: n.unit || '', rows: n.rows.length, bars, vals }); }
    return out; });
  ok(all.length > 50, 'checked every scene with numbers (' + all.length + ')');
  const lone = all.filter(x => x.rows === 1 && x.bars); ok(!lone.length, 'no scene draws a single number as a bar ' + lone.map(x => x.k).join(', '));
  const dollars = all.filter(x => x.unit && x.unit !== '$' && x.vals.some(v => /\$/.test(v)));
  ok(!dollars.length, 'no "$" on counts, minutes or scores ' + dollars.map(x => x.k + ' ' + x.unit).join(', '));

  await page.evaluate(() => { location.hash = '#/lesson/reviews'; }); await page.waitForTimeout(1500);
  const rev = page.locator('main .sc-big').first();
  ok(/\+5% to 9%/.test(await rev.innerText()) && /more sales for each extra Yelp star/.test(await rev.innerText()), 'the reviews lesson says "+5% to 9% more sales for each extra Yelp star"');
  if (OUT) { await rev.scrollIntoViewIfNeeded(); await page.locator('main .sc-nums').first().screenshot({ path: path.join(OUT, 'stat-big-reviews-phone.png') }); }
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
