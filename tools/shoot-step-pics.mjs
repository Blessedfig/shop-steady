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
async function shot(name, first, last, dots, top = 16) {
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
  const A = await a.boundingBox(), Z = await z.boundingBox(), below = 7;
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

// ---------- Papers and money: the screens those lessons send you to ----------
await page.evaluate(() => { window.SSApp.state().tier = 'owner'; window.SSApp.save(true); });
const M = t => 'main ' + t, btn = t => `main button:has-text("${t}")`;
await go('#/bizinfo');
const legal = M('label:has-text("Legal business name")');
await page.locator(legal + ' input').first().fill('Juniper Books LLC');
await shot('biz-name', legal, legal, [[legal + ' input', 'right']]);
await go('#/expenses');
await shot('exp-photo', M('.rrtip'), M('label:has(input[type=file])') + ' >> nth=0', [[M('label:has(input[type=file])'), 'left']]);
await page.locator(M('select[name=cat]')).first().selectOption('Insurance');
await page.locator(M('label:has-text("Amount") input')).first().fill('1450');
await shot('exp-insurance', M('label:has(select[name=cat])'), M('label:has-text("Amount")'), [[M('select[name=cat]'), 'right'], [M('label:has-text("Amount") input'), 'right']]);
await go('#/week');
const left = M('table:has(th:has-text("This week so far")) tr:has-text("Left over")');
await page.waitForTimeout(1500); // the sales come in a moment after the page
await shot('week-left', left, left, [[left, 'left']], 2);
await go('#/loans');
const slide = async (label, n) => { const f = page.locator(M(`.rp-sl:has-text("${label}") input[type=number]`)).first(); await f.fill(n); await f.blur(); await page.waitForTimeout(200); };
await slide('Amount you get', '24000'); await slide('Fixed fee or total interest', '2088'); await slide('Share of daily', '17'); await slide('Your sales a', '22000');
await shot('loan-in', M('.rp-sl:has-text("Amount you get")'), M('.rp-sl:has-text("Fixed fee")'), [[M('.rp-sl:has-text("Amount you get") input[type=number]'), 'right'], [M('.rp-sl:has-text("Fixed fee") input[type=number]'), 'right']]);
await shot('loan-rate', M('.rp-say') + ' >> nth=0', M('.rp-say') + ' >> nth=0', [[M('.rp-say'), 'right']]);
await go('#/books');
const profit = M('.stat:has-text("Estimated profit")');
await shot('books-off', M('.stat:has-text("Other write-offs")') + ' >> nth=0', M('.stat:has-text("Estimated profit") + .stat') + ' >> nth=0', [[M('.stat:has-text("Other write-offs") b'), 'left'], [profit + ' b', 'left'], [M('.stat:has-text("Estimated profit") + .stat b'), 'left']]);
await go('#/yearend');
await shot('year-stand', M('h2:has-text("Where you stand")'), M('h2:has-text("Where you stand") + .taxdue'), [[M('h2:has-text("Where you stand") + .taxdue b'), 'left']]);
const sep = M('div:has(> div > b:has-text("Retirement: SEP-IRA"))');
await page.locator(sep + ' >> nth=-1').locator('input[type=number]').fill('3000'); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
await shot('year-sep', sep + ' >> nth=-1', sep + ' >> nth=-1', [[sep + ' >> nth=-1 >> input[type=number]', 'right']]);
await go('#/setup');
await shot('setup-download', btn('Download everything'), M('.downloadcard'), [[btn('Download everything'), 'right']]);
await go('#/records');
await shot('rec-import', M('a:has-text("Import a folder")'), btn('Add one by hand'), [[M('a:has-text("Import a folder")'), 'right'], [btn('Add one by hand'), 'right']]);
await go('#/payroll');
await shot('payroll-setup', M('h2:has-text("Set up pay periods")'), M('form:has(h2:has-text("Set up pay periods")) label') + ' >> nth=1', [[M('form:has(h2:has-text("Set up pay periods")) select'), 'right'], [M('form:has(h2:has-text("Set up pay periods")) select') + ' >> nth=1', 'right']]);
await go('#/ripple/future');
const FIFTEEN = btn('$15 minimum');
await page.locator(FIFTEEN).click(); await page.waitForTimeout(400);
await shot('rule-fifteen', btn('Today\'s Wisconsin rules'), FIFTEEN, [[FIFTEEN, 'right']]);
const way = M('.rp-step:has-text("Way 1: sell more")');
await shot('rule-sellmore', way, way, [[way + ' .amt', 'after']]);
await go('#/decide');
const plan = btn('Plan for a rule change');
await shot('rule-plan', plan, plan, [[plan, 'right']]);
await go('#/bills');
await page.locator(M('textarea')).first().fill('Your statement from Sample Bank is ready. Statement balance: $2,140.55. Minimum payment due: $70.00. Payment due date: 01/18/2027.');
await page.locator(btn('Read it')).click(); await page.waitForTimeout(400);
await shot('bill-read', M('textarea') + ' >> nth=0', btn('Use this'), [[M('textarea'), 'right'], [M('li:has-text("Statement: balance")'), 'left'], [btn('Use this'), 'right']]);
await page.evaluate(() => { const find = o => o && typeof o === 'object' ? (o.who === 'Sample Bank' ? o : Object.values(o).map(find).find(Boolean)) : null, a = find(window.SSApp.state()); a.login = 'https://www.samplebank.example/'; window.SSApp.save(true); });
await go('#/home'); await go('#/bills');
const CARD = M('details.billacct:has-text("Store credit card")');
await page.locator(CARD + ' summary').first().click(); await page.waitForTimeout(400);
const PAY = CARD + ' a:has-text("Sign in and pay on")', PAID = CARD + ' button:has-text("I paid this")';
await shot('bill-due', CARD + ' summary', PAY, [[CARD + ' .billstate', 'left'], [PAY, 'right']]);
await page.locator(CARD + ' input[placeholder="Amount"]').fill('70');
await shot('bill-paid', CARD + ' input[placeholder="Amount"]', PAID, [[CARD + ' input[placeholder="Amount"]', 'right'], [PAID, 'right']]);
await go('#/papers');
await shot('pap-list', M('h2:has-text("Almost every vendor asks")'), M('summary:has-text("Seller\'s permit")'), [[M('summary:has-text("EIN letter") .chip'), 'after'], [M('summary:has-text("Seller\'s permit") .chip'), 'after']]);
await browser.close();
