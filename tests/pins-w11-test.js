// Wave 11 (Dec 26, bot report zv345 #1): tablet PINs a thief could guess.
//   1. an easy PIN (1111, 1234, 1212) is turned down with the reason; a PIN in use still says so
//   2. people whose PIN is easy show "Easy PIN: change it" on Team; a new PIN takes it away
//   3. 5 wrong PINs for one name lock that name: "Too many tries. Ask a manager or wait 15 minutes."
//      Even the right PIN waits, a coworker still taps in, the owner gets a note, and Unlock PIN entry clears it
// Run: node tests/pins-w11-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(hs => { SSApp.state().tier = 'owner'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const lastToast = () => page.locator('.toast').last().innerText().catch(() => '');
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(400); };
  const who = () => page.evaluate(() => (SSApp.state().kioskWho || {}).n || null);
  const tile = n => page.locator('main .whotile', { hasText: n }).first();
  const row = n => page.locator('main .item').filter({ has: page.locator('b', { hasText: new RegExp('^' + n + ' ') }) }).first();
  const setPin = async (n, pin) => {
    if (!(await row(n).locator('.pinbox').count())) await row(n).locator('button', { hasText: /^(Change PIN|Set a PIN)$/ }).click();
    await row(n).locator('.pinbox input').fill(pin); await row(n).locator('.pinbox button[type=submit]').click(); await page.waitForTimeout(500);
    return row(n).locator('.pinerr').innerText().catch(() => '');
  };

  // ---------- 1, 2. Team: easy PINs ----------
  await go('#/team', 1200);
  ok(await page.locator('main .chip.weakpin').count() >= 3, 'the sample PINs are easy: Team says "Easy PIN: change it"');
  for (const pin of ['1234', '0000', '1212', '987654']) ok(/too easy to guess/.test(await setPin('Alex', pin)), 'turned down: ' + pin);
  await shot('pins-w11-easy');
  ok(await setPin('Alex', '7350') === '' || await row('Alex').locator('.pinbox').count() === 0, 'a mixed PIN is saved');
  await page.waitForTimeout(400);
  ok(await row('Alex').locator('.chip.weakpin').count() === 0 && await row('Sam').locator('.chip.weakpin').count() === 1, 'the new PIN takes the easy mark away; Sam still has it');
  ok(/in use/.test(await setPin('Sam', '7350')), 'a PIN in use still says so');
  await page.locator('main .pinbox button', { hasText: 'Cancel' }).click().catch(() => {});

  // ---------- 3. 5 wrong PINs lock one name ----------
  await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  await go('#/kiosk', 1200);
  await tile('Alex').tap(); await page.waitForTimeout(200);
  for (const pin of ['1357', '2468', '9753']) await pad(pin);
  ok(/2 tries left/.test(await lastToast()), 'after 3 misses it says how many tries are left');
  await pad('8642'); await pad('3579');
  ok(!(await who()) && /Too many tries\. Ask a manager or wait 15 minutes\./.test(await lastToast()), 'the fifth miss: "Too many tries. Ask a manager or wait 15 minutes."');
  await shot('pins-w11-locked');
  await pad('7350');
  ok(!(await who()) && /Too many tries/.test(await lastToast()), 'even the right PIN waits');
  const note = await page.evaluate(() => { const S = SSApp.state(); return ((S.pay.teamOK || {})[S.site] || []).map(o => o.t).join(' | '); });
  ok(/Too many wrong PINs for Alex/.test(note), 'the owner gets a note: ' + note.slice(0, 90));
  await tile('Sam').tap(); await page.waitForTimeout(200); await pad('2222');
  ok(/Sam/.test(await who() || ''), 'a coworker still taps in');
  await page.evaluate(() => { SSApp.state().kioskWho = null; localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.save(true); });
  await go('#/team', 1200);
  await page.locator('main button', { hasText: 'Unlock PIN entry' }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !SSApp.state().shifts.pinMiss), 'Unlock PIN entry clears it');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
