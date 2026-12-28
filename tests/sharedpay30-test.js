// Round 30 (Dec 19, zv154, zv152, council r63): "Shared tablet? Turn on PINs" can be undone at once and turned off on
// Sign-in safety; the hours and pay card shows a waiting time fix and today's punches.
// Run: node tests/sharedpay30-test.js [screenshot folder]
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
  let pinAns = '3333'; // the sample manager PIN
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(pinAns) : d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const shared = () => page.evaluate(() => localStorage.getItem('shop-steady-shared'));
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/clock'; SSApp.route(); }); await page.waitForTimeout(1200);
  await page.locator('main button', { hasText: 'Shared tablet? Turn on PINs for this device' }).click(); await page.waitForTimeout(400);
  ok((await shared()) === '1', 'turning PINs on marks the device shared');
  ok(/signs out after 12 hours without use/.test(await page.locator('.toast').last().innerText()), 'round 31: the message says a shared device also signs out after 12 hours');
  await page.locator('.toast button', { hasText: 'Undo' }).last().click(); await page.waitForTimeout(400);
  ok(!(await shared()), 'Undo right away turns it off again');
  await page.evaluate(() => { localStorage.setItem('shop-steady-shared', '1'); location.hash = '#/safety'; SSApp.route(); }); await page.waitForTimeout(600);
  const off = page.locator('main .sharedoff');
  ok(await off.count() === 1, 'Sign-in safety has the off switch the message points to');
  pinAns = '1111'; // a staff PIN is not enough (round 32, council r69)
  await off.click(); await page.waitForTimeout(600);
  ok((await shared()) === '1', 'round 32: a staff PIN does not turn PINs off');
  ok(/ss-needowner-draft/.test(await page.evaluate(() => Object.keys(localStorage).join(' '))), 'and the owner message is written, ready on I need the owner');
  pinAns = '3333';
  await off.click(); await page.waitForTimeout(600);
  ok(!(await shared()), 'a manager PIN turns PINs off');
  ok(await page.locator('main .sharedcard').count() === 0 && !/This is a shared device/.test(await page.locator('main').innerText()), 'round 31: the page redraws, so the Stay signed in card agrees at once');
  const pr = await page.evaluate(() => ['what is my PIN', 'I forgot my pin number', 'pin this to our pinterest board'].map(q => (SSApp.askLocal(q) || {}).href || 'none'));
  ok(pr[0] === '#/clock' && pr[1] === '#/clock' && pr[2] !== '#/clock', 'round 32: Ask sends "what is my PIN" to the clock, not Pinterest (' + pr.join(' ') + ')');
  await page.evaluate(() => { localStorage.setItem('shop-steady-shared', '1'); SSApp.state().tier = 'staff'; location.hash = '#/clock'; SSApp.route(); }); await page.waitForTimeout(1200);
  await page.locator('main .nopinbtn').click(); await page.waitForTimeout(200); // wave 2 (zv270): "No PIN yet?" is a button now
  ok(await page.locator('main .pinson').count() === 1 && /Ask the owner or a manager to set one for you now/.test(await page.locator('main').innerText()), 'the PIN pad says PINs are on here and how to get a PIN');
  await page.evaluate(() => localStorage.removeItem('shop-steady-shared'));
  // hours and pay: a waiting time fix shows
  await page.evaluate(() => { SSApp.state().tier = 'staff'; });
  await page.evaluate(() => SSApp.ownerAsk('TIME FIX: I forgot to clock in on Sat, Dec 19. I started at 10:00 AM (the app clocked me in at 2:41 PM). Please fix my start time.', false));
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/schedule'; SSApp.route(); }); await page.waitForTimeout(800);
  const pay = page.locator('main .timefixpay');
  ok(await pay.count() === 1 && /1 time fix waiting/.test(await pay.innerText()) && /I started at 10:00 AM/.test(await pay.innerText()) && /so far, not final/.test(await page.locator('main').innerText()), 'the hours and pay card shows the waiting time fix, and the hours as not final');
  ok(!/Tap a day to see or change who works/.test(await page.locator('main').innerText()), 'the schedule tip no longer reads as a manager instruction');
  await shot('sharedpay30');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
