// Run: node tools/shoot-step-pics.mjs
// Pictures of our own screens for lesson steps, saved as app/art/steps/<name>.webp. Shot from the demo with a made-up
// delivery, so nothing from a real store shows. Numbered dots are added on top and match the key in app/step-pics-data.js.
// Run it again after a screen in a lesson changes (tests/step-pics-test.js says when its words did).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
await ctx.route('https://shop.test/**', r => {
  let f = decodeURIComponent(new URL(r.request().url()).pathname);
  if (f.endsWith('/')) f += 'index.html';
  f = join(ROOT, f);
  return existsSync(f) ? r.fulfill({ status: 200, body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
});
const page = await ctx.newPage();
await page.goto('https://shop.test/app/?demo#/home');
await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));

// Frame what sits between two elements, put the dots on, and save it as webp.
async function shot(name, first, last, dots) {
  // bars that float over the page would cover the part being shot
  await page.evaluate(() => document.querySelectorAll('body *').forEach(e => { if (/fixed|sticky/.test(getComputedStyle(e).position)) e.style.visibility = 'hidden'; }));
  const a = page.locator(first).first(), z = page.locator(last).last();
  await a.evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120));
  await page.waitForTimeout(200);
  for (const [i, [sel, side]] of dots.entries())
    await page.locator(sel).first().evaluate((e, { n, side }) => {
      const r = e.getBoundingClientRect(), d = document.createElement('span');
      d.className = 'shot-dot'; d.textContent = n;
      const x = side === 'left' ? r.left - 14 : side === 'after' ? r.right + 18 : r.right - 8, y = side === 'right' ? r.top + 2 : side === 'left' ? r.top + 12 : r.top + r.height / 2;
      d.style.cssText = `position:fixed;z-index:9999;left:${x - 14}px;top:${y - 14}px;width:28px;height:28px;border-radius:50%;background:#A8461A;border:2px solid #fff;box-sizing:border-box;color:#fff;font:800 16px/24px sans-serif;text-align:center`;
      document.body.append(d);
    }, { n: i + 1, side });
  const A = await a.boundingBox(), Z = await z.boundingBox(), top = 16, below = 7;
  // always the full width of the phone, so every shot shows its words at the same size
  const png = await page.screenshot({ clip: { x: 0, y: A.y - top, width: 390, height: Z.y + Z.height + below - A.y + top } });
  const webp = await page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    document.querySelectorAll('.shot-dot').forEach(d => d.remove());
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, png.toString('base64'));
  writeFileSync(join(ROOT, 'app/art/steps', name + '.webp'), Buffer.from(webp, 'base64'));
  console.log(name, Math.round(webp.length * 0.75 / 1024) + ' KB');
}

// ---------- Checking in a box ----------
await page.evaluate(() => {
  const A = window.SSApp, S = A.state(), line = (code, t, qty) => ({ id: 'l' + code, code, t, a: '', qty, cost: null, price: null, got: 0, bad: 0, quote: '', check: '' });
  S.tier = 'staff';
  S.receiving = [{ id: 'shot1', site: S.site, ven: 'Harbor & Pine Books', ref: 'HP-2291', status: 'arrived', charges: [], by: '',
    lines: [line('9780000000019', 'The Lake Road', 2), line('9780000000026', 'Winter Birds', 1), line('9780000000033', 'Pie for Breakfast', 3)] }];
  A.save(true); location.hash = '#/checkin';
});
await page.waitForSelector('a.item[href="#/checkin/shot1"]');
await shot('checkin-pick', 'a.item[href="#/checkin/shot1"]', 'a.item[href="#/checkin/shot1"]', [['a.item[href="#/checkin/shot1"]', 'right']]);
await page.evaluate(() => { location.hash = '#/checkin/shot1'; });
await page.waitForSelector('.cidone button');
const scan = async code => {
  const f = page.locator('main input').filter({ visible: true }).first();
  await f.fill(code); await f.press('Enter'); await page.waitForTimeout(300);
};
const BIG = 'main .msg.big';
await scan('9780000000019');
await shot('checkin-ok', BIG, BIG, [[BIG, 'right']]);
await scan('9780000000019'); await scan('9780000000019');
await shot('checkin-extra', BIG, BIG, [[BIG, 'right']]);
await page.evaluate(() => { const l = window.SSApp.state().receiving[0].lines; l.push({ ...l[0], id: 'x', code: '9780000000040', t: 'Garden Year', qty: 0, got: 0 }); });
await scan('9780000000040');
await shot('checkin-notslip', BIG, BIG, [[BIG, 'right']]);
const birds = 'main .item:has-text("Winter Birds")';
await page.locator(birds + ' .cibad').click(); await page.waitForTimeout(300);
await shot('checkin-bad', birds, birds, [[birds + ' .cibad', 'right'], [birds + ' button:has-text("Photo of damage")', 'right']]);
await shot('checkin-done', '.cidone button', '.cidone button', [['.cidone button', 'right']]);

// ---------- A barcode scanner: the box to scan into ----------
await page.evaluate(() => window.scrollTo(0, 0));
await shot('scan-app', 'main [data-scan]', 'main button:has-text("Scan with camera")', [['main [data-scan]', 'right'], ['main button:has-text("Scan with camera")', 'right']]);

// ---------- Handing over a pickup ----------
await page.evaluate(() => {
  const S = window.SSApp.state();
  S.people = S.people || {}; S.people.customers = { ...S.people.customers, [S.site]: [{ id: 'shotp', n: 'Linda Park', phone: '715-555-0142', orders: [{ id: 'o1', item: 'Moon Harbor, Vol. 3', status: 'Arrived, customer told', price: 14, paid: 5 }] }] };
  window.SSApp.save(true); location.hash = '#/pickup';
});
await page.waitForSelector('main input[type=search]');
const FIND = 'main input[type=search]';
await page.locator(FIND).fill('linda'); await page.waitForTimeout(300);
await shot('pickup-find', FIND, 'main .item:has-text("Linda Park") .item b', [[FIND, 'right'], ['main .item:has-text("Linda Park") .item .chip', 'after']]);
await shot('pickup-done', 'main .item:has-text("Linda Park") .item', 'main .item:has-text("Linda Park") .item', [['main .pickpay', 'left'], ['main button:has-text("Picked up")', 'right']]);

// ---------- A damaged box: which order was it? ----------
await page.evaluate(() => { const S = window.SSApp.state(); S.tier = 'owner'; Object.assign(S.receiving[0], { ven: 'Faire', ref: 'HP-2291' }); window.SSApp.save(true); location.hash = '#/damage'; });
await page.waitForSelector('main [data-scan]');
await page.locator('main [data-scan]').fill('Winter Birds'); await page.waitForTimeout(300);
await shot('damage-find', 'main [data-scan]', 'main a.item[href="#/damage/shot1"]', [['main [data-scan]', 'right'], ['main a.item[href="#/damage/shot1"]', 'right']]);

// ---------- Going downstairs ----------
const go = async hash => { await page.evaluate(h => { location.hash = h; window.scrollTo(0, 0); }, hash); await page.waitForTimeout(700); };
await go('#/downstairs');
const DOWN = 'main button:has-text("Going downstairs")';
await shot('down-start', 'main .card h2', DOWN, [['main .card select', 'right'], [DOWN, 'right']]);
await page.locator(DOWN).click(); await page.waitForTimeout(400);
const UP = 'main button:has-text("I\'m back up")';
await shot('down-up', 'main .card h2', UP, [[UP, 'right']]);
await page.locator(UP).click();

// ---------- A theft in Write-offs ----------
await go('#/taxlog');
await page.locator('main button:has-text("Write-off or giveaway")').click(); await page.waitForTimeout(300);
await page.locator('main select[name=why]').selectOption('stolen');
await page.locator('main input[name=item]').fill('3 art books, report 26-04417');
await page.locator('main input[name=qty]').fill('3'); await page.locator('main input[name=cost]').fill('20.50');
await page.locator('main input[name=cost]').blur();
await shot('theft-log', 'main label:has(select[name=why])', 'main label:has(input[name=cost])', [['main select[name=why]', 'right'], ['main input[name=item]', 'right'], ['main input[name=cost]', 'right']]);
await browser.close();
