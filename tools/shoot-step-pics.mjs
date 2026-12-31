// Run: node tools/shoot-step-pics.mjs
// Pictures of our own screens for lesson steps, saved as app/art/steps/<name>.webp. Shot from the demo with a made-up
// delivery, so nothing from a real store shows. Numbered dots are added on top and match the key in app/step-pics-data.js.
// Run it again after a screen in a lesson changes (tests/step-pics-test.js says when its words did).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSizes } from './step-pic-sizes.mjs';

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
// the button rides along the bottom of the screen now, so it is let down to its own place first
await page.evaluate(() => { const d = document.querySelector('.cidone'); d.classList.remove('stickybar'); d.style.visibility = ''; });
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
const left = M('table:has(th:has-text("This week so far")) tr:has-text("Left over this week")');
await page.waitForTimeout(1500); // the sales come in a moment after the page
await shot('week-left', left, left, [[left, 'left']], 2);
await go('#/loans');
const slide = async (label, n) => { const f = page.locator(M(`.rp-sl:has-text("${label}") input[type=number]`)).first(); await f.fill(n); await f.blur(); await page.waitForTimeout(200); };
await slide('Amount you get', '10000'); await slide('Fixed fee or total interest', '870'); await slide('Share of daily', '17'); await slide('Your sales a', '9200');
await shot('loan-in', M('.rp-sl:has-text("Amount you get")'), M('.rp-sl:has-text("Fixed fee")'), [[M('.rp-sl:has-text("Amount you get") input[type=number]'), 'right'], [M('.rp-sl:has-text("Fixed fee") input[type=number]'), 'right']]);
await shot('loan-rate', M('.rp-say') + ' >> nth=0', M('.rp-say') + ' >> nth=0', [[M('.rp-say'), 'right']]);
await go('#/books');
const profit = M('.stat:has-text("Estimated profit")');
await shot('books-off', M('.stat:has-text("Other write-offs")') + ' >> nth=0', M('.stat:has-text("Estimated profit") + .stat') + ' >> nth=0', [[M('.stat:has-text("Other write-offs") b'), 'left'], [profit + ' b', 'left'], [M('.stat:has-text("Estimated profit") + .stat b'), 'left']]);
await go('#/yearend');
const PAYBY = M('.taxdue b:has-text("by Jan 15")') + ' >> nth=0';
await shot('year-stand', M('h2:has-text("Where you stand")'), PAYBY, [[PAYBY, 'left']]);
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
// ---------- Running the store: orders, regulars, shifts ----------
const fill = (sel, v) => page.locator(sel).first().fill(v), tap = async sel => { await page.locator(sel).first().click(); await page.waitForTimeout(500); };
await go('#/checklists');
await tap(M('button[data-part=close]'));
const steps = ['Reshelve books', 'Note anything', 'Tidy the register'].map(t => M(`.checkrow:has-text("${t}")`));
for (const s of steps.slice(0, 2)) await tap(s + ' input');
await tap(M('button:has-text("Nothing sold out")'));
await shot('ck-tick', steps[0], steps[2], [[steps[0] + ' input', 'left'], [steps[2] + ' input', 'left']]);
const WRONG = 'What happened? (optional)';
if (!await page.locator(M(`input[placeholder="${WRONG}"]`)).first().isVisible()) await tap(btn('Something\'s wrong'));
await page.locator(M('label:has-text("Which step?") select')).selectOption({ index: 1 });
await fill(M(`input[placeholder="${WRONG}"]`), 'Drawer is $3 short');
await shot('ck-wrong', M('label:has-text("Which step?")'), M('button:text-is("Send")'), [[M('label:has-text("Which step?") select'), 'right'], [M(`input[placeholder="${WRONG}"]`), 'right'], [M('button:text-is("Send")'), 'right']]);
await go('#/whois');
await page.evaluate(() => { const S = window.SSApp.state(); S.people.customers[S.site] = [{ id: 'shotm', n: 'Maya Hill', aka: '', phone: '715-555-0142', likes: ['fantasy', 'manga'], notify: [{ id: 'n1', t: 'Moon Harbor 4', d: '2026-12-12' }], orders: [{ id: 'o1', item: 'Moon Harbor, Vol. 3', status: 'Arrived', ven: 'Harbor & Pine', price: 14, paid: 5 }] }]; window.SSApp.save(true); });
await go('#/home'); await go('#/whois');
await fill(M('input[placeholder^="Name, nickname"]'), 'manga'); await page.waitForTimeout(400);
const MAYA = M('a:has-text("Maya Hill"), main button:has-text("Maya Hill")');
await shot('reg-find', M('input[placeholder^="Name, nickname"]'), MAYA, [[M('input[placeholder^="Name, nickname"]'), 'right'], [MAYA, 'right']]);
await tap(MAYA);
const ORD = M('h2:has-text("Special and finder orders")'), LINE = M('span:has-text("Harbor & Pine")') + ' >> nth=-1';
await shot('reg-card', ORD, LINE, [[ORD, 'left'], [LINE, 'left']]);
const TELL = M('input[placeholder^="e.g. Black Butler 4"]');
await fill(TELL, 'Black Butler 4');
await shot('reg-tell', M('h2:has-text("Tell them when it")'), M('p:has-text("remind you. You text")') + ' >> nth=-1', [[TELL, 'right']]);
await go('#/out');
const GONE = M('input[placeholder="Scan, or type a title"]');
await fill(GONE, 'Winter Birds');
await shot('out-type', GONE, btn('Scan with camera'), [[GONE, 'right'], [btn('Scan with camera'), 'right']]);
const ASKED = M('label:has-text("A customer asked for it")');
await page.locator(ASKED).first().click();
await shot('out-asked', ASKED, ASKED, [[ASKED, 'after']]);
await shot('out-tap', M('button:text-is("Out")'), btn('Running low'), [[M('button:text-is("Out")'), 'right'], [btn('Running low'), 'right']]);
await go('#/clock');
await shot('clk-pin', M('button:text-is("1")'), M('button:text-is("Enter")'), [[M('button:text-is("Enter")'), 'right']]);
for (let i = 0; i < 4; i++) await page.locator(M('button:text-is("1")')).click();
await tap(M('button:text-is("Enter")'));
await tap(M('button:text-is("Clock in")'));
await shot('clk-in', M('button:text-is("Clock out")'), M('.msg:has-text("Clocked in")') + ' >> nth=-1', [[M('.msg:has-text("Clocked in")') + ' >> nth=-1', 'right']]);
await shot('clk-break', btn('Start meal break'), btn('Start meal break'), [[btn('Start meal break'), 'right']]);
await go('#/checklists');
await shot('hand-open', M('.cl-progress a'), M('.cl-progress a'), [[M('.cl-progress a'), 'right']]);
await go('#/handoff');
for (const [name, label, say] of [['hand-todo', 'Not finished yet', 'Kids shelf is half sorted. Box is on the back table.'], ['hand-promise', 'Promised a customer', 'Linda Park: call her by noon about Moon Harbor 3.'], ['hand-coming', 'Coming in', 'Two boxes from Harbor & Pine tomorrow morning.'], ['hand-odd', 'Anything odd', 'Back door sticks. Pull up, then push.']]) {
  const f = M(`label:has-text("${label}")`);
  await page.locator(f + ' textarea').first().fill(say);
  await shot(name, f, name === 'hand-odd' ? btn('Pass it on') : f, name === 'hand-odd' ? [[f + ' textarea', 'right'], [btn('Pass it on'), 'right']] : [[f + ' textarea', 'right']]);
}
await go('#/wantbook');
await tap(M('button:has-text("In 2 weeks")'));
await shot('want-when', M('h2:has-text("When do they need it")'), M('button:has-text("In 2 weeks")'), [[M('button:has-text("In 2 weeks")'), 'right']]);
await fill(M('textarea'), 'the lake road, m. hale');
await shot('want-what', M('textarea') + ' >> nth=0', btn('Scan the barcode'), [[M('textarea'), 'right'], [btn('Scan the barcode'), 'right']]);
await go('#/allin');
await fill(M('label:has-text("Vendor") input'), 'Harbor & Pine Books'); await fill(M('label:has-text("Order or PO") input'), 'HP-2291');
await fill(M('label:has-text("Items") textarea'), '9780000000019 2\n9780000000026 1');
await tap(M('button:text-is("Add")'));
await shot('in-top', M('.card:has-text("on the way")') + ' >> nth=0', btn('It came'), [[M('.card:has-text("on the way")') + ' >> nth=0', 'right'], [btn('It came'), 'right']]);
await tap(btn('It came'));
await shot('in-check', M('h2:has-text("Delivered: check these in")'), btn('Check it in'), [[btn('Check it in'), 'right']]);
await go('#/tobuy');
await fill(M('input[placeholder*="After God"]'), '9780000000019 The Lake Road x2');
await tap(M('button:text-is("Add")'));
const DUP = M('*:has-text("Already ordered 2")') + ' >> nth=-1';
await shot('log-already', DUP, DUP, [[DUP, 'left']], 90);
await go('#/events');
await fill(M('label:has-text("What it was") input'), 'Lake Poems reading, with R. Hale');
await fill(M('label:has-text("How many came") input'), '17');
await shot('evt-add', M('label:has-text("Date")'), M('label:has-text("What it was")'), [[M('label:has-text("Date") input'), 'right'], [M('label:has-text("What it was") input'), 'right']]);
await shot('evt-save', M('label:has-text("How many came")'), M('label:has-text("How many came")'), [[M('label:has-text("How many came") input'), 'right']]);
await go('#/schedule');
await shot('sch-copy', btn('Copy last week'), btn('Copy last week'), [[btn('Copy last week'), 'right']]);
const WHO = M('label:has-text("Who"):has(select)');
await page.locator(WHO + ' select').last().selectOption({ index: 1 });
await shot('sch-add', M('label:has-text("Start"):has(input[type=time])'), btn('Save shift'), [[WHO + ' >> nth=-1 >> select', 'right'], [btn('Save shift'), 'right']]);
await page.locator(WHO + ' select').last().selectOption({ index: 0 });
await shot('sch-open', WHO + ' >> nth=-1', WHO + ' >> nth=-1', [[WHO + ' >> nth=-1 >> select', 'right']]);
await shot('sch-hours', M('h2:has-text("Planned hours this week")'), M('h2:has-text("Planned hours this week") ~ ul') + ' >> nth=0', [[M('h2:has-text("Planned hours this week") ~ ul li'), 'left']]);
// ---------- Buying, keys, AI helpers ----------
const R = 'right';
await go('#/listorder');
const LIST = M('label:has-text("The list") textarea'), CHECK = btn('Check the list');
await fill(LIST, 'Ana: The Lake Road\nBen: Winter Birds\nMoon Harbor 3 x2');
await shot('lo-type', M('label:has-text("The list")'), CHECK, [[LIST, R], [CHECK, R]]);
await go('#/bookmix');
const AIM = M('input[placeholder="A section, like Manga"]');
if (!await page.locator(AIM).first().isVisible()) await tap(M('summary:has-text("Set your aim")'));
await fill(AIM, 'Manga');
const PCT = M('input[type=number]') + ' >> nth=0';
await page.locator(PCT).fill('40');
await shot('mix-aim', M('h3:has-text("Aim: Category")'), PCT, [[AIM, R], [PCT, R]]);
await go('#/keepstock');
await fill(M('input[placeholder="Series name"]'), 'Moon Harbor');
await tap(btn('Add a series'));
const KEEP = M('table input[type=number]');
await shot('km-line', M('table'), KEEP, [[KEEP + ' >> nth=0', R], [KEEP + ' >> nth=1', R]]);
await go('#/access');
const USUAL = btn('Add the usual list'), LEAVE = M('button:has-text("Make their checklist")');
await shot('acc-add', M('h2:has-text("What the store has")'), USUAL, [[USUAL, R]]);
await tap(USUAL);
const GONE_NAME = M('input[placeholder="Name"]');
await fill(GONE_NAME, 'Alex');
await shot('acc-leave', GONE_NAME, LEAVE, [[GONE_NAME, R], [LEAVE, R]]);
const TAKE = M('label:has-text("Who takes over the store") input'), NEXT = M('label:has-text("who next") input');
await fill(TAKE, 'Pat Reed, 715-555-0160'); await fill(NEXT, 'Linda Park, 715-555-0142');
await shot('acc-cant', M('label:has-text("Who takes over the store")'), NEXT, [[TAKE, R], [NEXT, R]]);
await go('#/buybudget');
await shot('bb-top', M('h2:has-text("buying money")'), M(':text-is("new-book money")'), [[M('h2:has-text("buying money")'), 'left']]);
const PUT = btn('Put ticked restock'), GO = M('button:has-text("in Reorder and reinvest"), main a:has-text("in Reorder and reinvest")');
await shot('bb-list', PUT, btn('Open the running order list') + ', ' + M('a:has-text("Open the running order list")'), [[PUT, R]]);
const BE = M('li:has-text("Break-even:")'), IDLE = M('li:has-text("If it doesn\'t sell:")'), SPEND = M('input[type=range]') + ' >> nth=-1';
await shot('bb-spend', M('label:has-text("Spend on new stock")'), IDLE, [[SPEND, R], [BE, 'left'], [IDLE, 'left']]);
await shot('bb-go', GO, GO, [[GO, R]]);
await go('#/space');
const LEN = M('label:has-text("Length (ft)") input') + ' >> nth=-1', WID = M('label:has-text("Width (ft)") input') + ' >> nth=-1', ROOM = btn('Add room');
await page.locator(LEN).fill('30'); await page.locator(WID).fill('20');
await shot('sp-room', M('label:has-text("Length (ft)")') + ' >> nth=-1', ROOM, [[LEN, R], [WID, R], [ROOM, R]]);
await go('#/connectai');
await shot('ai-on', M('h2:has-text("AI connections")'), btn('Turn off'), [[M('h2:has-text("AI connections")'), 'left']]);
await shot('ai-wait', M('h2:has-text("Waiting for you")'), btn('Dismiss') + ' >> nth=0', [[btn('Accept'), R], [btn('Dismiss'), R]]);
await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = false; }));
const CL = M('summary:has-text("Claude")') + ' >> nth=0', GPT = M('summary:has-text("ChatGPT")') + ' >> nth=0';
await shot('ai-pick', CL, GPT, [[CL, 'left'], [GPT, 'left']]);
await go('#/aichats');
await shot('ch-drop', M('h2:has-text("Drop the file here")'), M('input[type=file]'), [[M('input[type=file]'), R]]);
await go('#/okay');
const SURE = btn('OK the 2 sure ones');
await shot('ok-top', M('h2:has-text("that Claude is sure of")'), SURE, [[M('h2:has-text("that Claude is sure of")'), 'left'], [SURE, R]]);
const REO = M('h3:has-text("Reorder draft for"), main b:has-text("Reorder draft for"), main strong:has-text("Reorder draft for")');
const ADDIT = btn('OK, add to the order'), NOPE = M('button:text-is("No")');
await shot('ok-why', REO, M(':text("5 sold, 1 left")'), [[M(':text("Why: Each sold")'), 'left'], [M(':text("5 sold, 1 left")'), 'left']]);
await shot('ok-count', M(':text("2 sold, 0 left")'), NOPE, [[ADDIT, R], [NOPE, R]]);
const MAIL = M(':text("Open in my email")'), WORDS = M('textarea') + ' >> nth=0';
await shot('ok-mail', WORDS, MAIL, [[WORDS, R], [M('li:has-text("Attach your resale")'), 'left'], [MAIL, R]], 6);
const POST = btn('OK, make it a post');
await shot('ok-post', M(':text("If you run an ad, spend")'), POST, [[M(':text("has to bring")'), 'left'], [POST, R]]);
await shot('ok-undo', btn('Show the last 7 days'), btn('Show the last 7 days'), [[btn('Show the last 7 days'), R]]);
// ---------- Team voice and skills, as staff see them ----------
await page.evaluate(() => { window.SSApp.state().tier = 'staff'; window.SSApp.save(true); });
await go('#/teamvoice');
await tap(M('.heardrights summary'));
const WHOREAD = M('.heardwho p') + ' >> nth=0', OWN = M('li:has-text("Your name goes with it")');
await shot('tv-open', WHOREAD, OWN, [[WHOREAD, 'left'], [OWN, 'left']]);
const MIND = M('textarea[placeholder^="Say it how"]'), TALK = btn('Tap and talk'), FIX = M('label:has-text("What would fix it") input'), HEARD = btn('Next: check what I heard');
await fill(MIND, 'The label printer jammed twice again and I am sick of it.');
await shot('tv-say', M('label:has-text("on your mind")'), TALK, [[MIND, R], [TALK, R]]);
await fill(FIX, 'A new roller. $12.');
await shot('tv-fix', M('label:has-text("What would fix it")'), FIX, [[FIX, R]]);
await shot('tv-check', M('label:has-text("Leave my name off")'), M(':text-is("Nothing is sent yet.")'), [[HEARD, R]]);
await go('#/skills');
const JOB = t => M(`:text("${t}")`) + ' >> nth=0';
await shot('sk-open', JOB('Open the store'), JOB('Close the store'), [[JOB('Open the store'), 'left']], 28);
// ---------- Loans and theft ----------
await page.evaluate(() => { window.SSApp.state().tier = 'owner'; window.SSApp.save(true); });
await go('#/security');
const LOSS = M('label:has-text("Shrink, % of sales") input'), LOST = M(':text("missing a year, at shelf price")') + ' >> nth=-1';
await fill(LOSS, '2'); await page.waitForTimeout(400);
await shot('tc-type', M('label:has-text("Shrink, % of sales")'), LOST, [[LOSS, R], [LOST, 'after']]);
await go('#/loanready');
const WHAT = M('label:has-text("What it\'s for") select'), AMT = M('input[inputmode=numeric]') + ' >> nth=0';
await shot('fp-amount', M('input[type=range]') + ' >> nth=0', WHAT, [[AMT, R], [WHAT, R]], 2);
await shot('fc-likely', M('h2:has-text("How likely is a yes")'), M(':text("Fill these in first")') + ' >> nth=-1', [[M('h2:has-text("How likely is a yes")'), 'left'], [M(':text("Fill these in first")') + ' >> nth=-1', 'left']]);
const CU = M(':text("Credit union or community")') + ' >> nth=-1';
await page.locator(CU).evaluate(e => { let c = e; while (c && !/total cost/.test(c.innerText)) c = c.parentElement; c.id = 'cucard'; });
await shot('fp-card', '#cucard', '#cucard', [['#cucard :text("a year") >> nth=-1', 'left'], ['#cucard :text("total cost") >> nth=-1', 'left']]);
// ---------- Business plan, building, safety plan and posts ----------
await go('#/bizplan');
const LOAN = M('button:has-text("A loan")'), INV = M('button:has-text("An investor")'), YOURS = M('a.btn:has-text("Your building")');
await page.locator(LOAN).click();
await shot('pr-who', M('h2:has-text("Who is it for?")'), M('button:has-text("Master copy")'), [[LOAN, R]]);
await page.locator(M('.bp-wants')).evaluate(e => { e.open = true; }); await page.waitForTimeout(200);
await shot('pr-wants', M('.bp-wants summary'), M('.bp-wants li') + ' >> nth=2', [[M('.bp-wants li') + ' >> nth=0', 'left'], [M('.bp-wants li') + ' >> nth=1', 'left']]);
await shot('bl-open', M('a:has-text("Print or save as PDF")'), M('a.btn:has-text("Get loan-ready")'), [[YOURS, R]]);
await page.locator(INV).click();
await shot('nv-pick', M('h2:has-text("Who is it for?")'), M('button:has-text("Master copy")'), [[INV, R]]);
await shot('nv-honest', M('.bp-honest'), M('.bp-honest'), [[M('.bp-honest'), R]]);
await page.locator(M('#bp-funding > summary')).click();
await shot('nv-deal', M('#bp-deal h3'), M('#bp-deal .lr-out'), [[M('#bp-deal select'), R], [M('#bp-deal .lr-out li') + ' >> nth=0', 'left']]);
await go('#/building');
const ROOF = M('tr:has-text("Roof covering")') + ' >> nth=0', YEAR = ROOF + ' >> input >> nth=0', PRICE = ROOF + ' >> input >> nth=1';
await fill(YEAR, '2004'); await page.locator(YEAR).blur(); await page.waitForTimeout(300);
await fill(PRICE, '18000'); await page.locator(PRICE).blur(); await page.waitForTimeout(300);
await shot('bl-year', ROOF, ROOF, [[YEAR, R], [PRICE, R]]);
await shot('bl-due', M('.bd-due'), M('.bd-due'), [[M('.bd-due li') + ' >> nth=0', 'left'], [M('.bd-due p') + ' >> nth=0', 'left']]);
await page.locator(M('summary:has-text("Upkeep on a schedule")')).click();
await page.locator(M('details:has-text("Upkeep on a schedule") li input') + ' >> nth=0').check(); await page.waitForTimeout(300);
const DUTY = M('details:has-text("Upkeep on a schedule") li');
await shot('bl-upkeep', DUTY + ' >> nth=0', DUTY + ' >> nth=1', [[DUTY + ' >> nth=0', 'left'], [DUTY + ' >> nth=1', 'left']]);
await go('#/safetyplan/edit');
const PLAN = t => M(`label:has-text("${t}") input, main label:has-text("${t}") textarea`) + ' >> nth=0';
for (const [t, v] of [['Address to tell 911', '100 Main St, corner of Elm'], ['Police non-emergency', '715-555-0100'], ['Hide room', 'Office: solid door, lock'], ['Meet spot', 'Across the street, by the bank']]) await fill(PLAN(t), v);
await shot('em-fill', M('label:has-text("Address to tell 911")'), PLAN('Meet spot'), [[PLAN('Address to tell 911'), R], [PLAN('Hide room'), R], [PLAN('Meet spot'), R]]);
await page.evaluate(() => { window.SSApp.state().tier = 'staff'; window.SSApp.save(true); });
await go('#/post');
const FACE = M('label:has-text("No customer\'s face") input'), SEND = M('button:has-text("Send for OK")');
for (const t of ["No customer's face", "No children's faces", 'Prices and names', 'Nothing private']) await page.locator(M(`label:has-text("${t}") input`)).check();
await shot('po-send', M('legend:has-text("Before you send it")'), SEND, [[FACE, 'left'], [SEND, R]]);
await browser.close();
writeSizes();
