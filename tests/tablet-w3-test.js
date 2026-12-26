// Wave 3 (Dec 24, bot reports zv271 gift shop owner, zv272 new manager; council r121 #13, #25, #10, #14): the shared tablet.
//   1. Store mode locks the Money page too (no "spent this month" at the counter); a manager's PIN opens it
//   2. turning Store mode on with no manager or owner PIN asks the one turning it on to set theirs first
//   3. Set a PIN on Team is a PIN box on the page (no browser pop-up), and the list says "PIN set"
//   4. the first Clock in tap after a PIN counts, and the card says so
//   5. a login removed under Team logins no longer shows as "Clocks in on own phone" on Team
//   6. no screen claims the data is "backed up off-site"
// Run: node tests/tablet-w3-test.js [screenshot folder]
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
  const page = await ctx.newPage(); const errs = []; let prompts = 0;
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { if (d.type() === 'prompt') prompts++; d.accept(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const team = () => page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].map(p => ({ n: p.n, tier: p.tier, pin: !!p.pinHash })));
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); };

  // ---------- 2. Store mode on with no manager or owner PIN: set yours first ----------
  const kept = await page.evaluate(() => { const t = SSApp.state().shifts.team[SSApp.state().site]; const k = {}; t.forEach(p => { if (p.tier === 'manager' || p.tier === 'owner') { k[p.id] = p.pinHash; delete p.pinHash; } }); return k; });
  await go('owner', '#/kiosk');
  await page.locator('main button', { hasText: 'Make this the store tablet' }).click(); await page.waitForTimeout(500);
  const kioskKey = () => page.evaluate(() => localStorage.getItem('shop-steady-kiosk'));
  ok(!(await kioskKey()) && await page.locator('main .mgrpin').count() === 1 && /First, set your own PIN/.test(await main()), 'no manager or owner PIN: Store mode waits and asks for your own PIN first');
  await shot('tablet-w3-mgrpin');
  await page.locator('main .mgrpin input[name="pin"]').fill('2222'); await page.locator('main .mgrpin button[type="submit"]').click(); await page.waitForTimeout(500);
  ok(!(await kioskKey()) && /too easy/.test(await page.locator('.toast').last().innerText()), 'an easy PIN (2222) is turned down (wave 11)');
  await page.locator('main .mgrpin input[name="pin"]').fill('9731'); await page.locator('main .mgrpin button[type="submit"]').click(); await page.waitForTimeout(700);
  const t2 = await team();
  ok(!!(await kioskKey()) && t2.some(p => p.tier === 'owner' && p.pin), 'with the PIN saved, Store mode goes on (owner PIN set)');
  await page.evaluate(k => { SSApp.state().shifts.team[SSApp.state().site].forEach(p => { if (k[p.id] && !p.pinHash) p.pinHash = k[p.id]; }); SSApp.save(true); }, kept);

  // ---------- 1. Money is locked at the counter ----------
  await go('owner', '#/money');
  const mt = await main();
  ok(/A manager opens this one/.test(mt) && !/spent this month/.test(mt), 'Store mode: Money shows the lock, not the money');
  await shot('tablet-w3-money');
  await go('owner', '#/kiosk');
  await pad('3333'); await page.waitForTimeout(600);
  await go('owner', '#/money');
  ok(!/A manager opens this one/.test(await main()), 'after a manager taps in, Money opens');
  await page.evaluate(() => { SSApp.state().kioskWho = null; SSApp.save(true); });

  // ---------- 4. the first Clock in tap counts ----------
  await page.evaluate(() => { const S = SSApp.state(); (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; }); SSApp.save(true); });
  await go('owner', '#/kiosk');
  await pad('1111');
  await page.locator('main button.kioskin').tap();
  await page.waitForTimeout(300);
  const open1 = await page.evaluate(() => { const S = SSApp.state(); return (S.shifts.punches[S.site] || []).filter(p => !p.out).length; });
  ok(open1 === 1 && /Clocked in ✓/.test(await page.locator('main .clocknote').innerText().catch(() => '')), 'one tap right after the PIN clocks in, and the card says "Clocked in ✓"');
  await shot('tablet-w3-clockin');
  await page.locator('main .kioskcard button', { hasText: /^Done$/ }).tap(); await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); });

  // ---------- 3. Set a PIN: a box on the page, and "PIN set" on the list ----------
  await page.evaluate(() => { const t = SSApp.state().shifts.team[SSApp.state().site]; delete t.find(p => p.tier === 'staff').pinHash; SSApp.save(true); });
  await go('manager', '#/team', 1200);
  ok(await page.locator('main .chip.pinset').count() >= 2 && await page.locator('main .chip', { hasText: 'No PIN yet' }).count() === 1, 'Team shows "PIN set ✓" and one "No PIN yet"');
  const setBtn = page.locator('main button', { hasText: /^Set a PIN$/ });
  ok(await setBtn.count() === 1, 'the one without a PIN has "Set a PIN"');
  await setBtn.click(); await page.waitForTimeout(200);
  ok(prompts === 0 && await page.locator('main .pinbox input[type="password"]').count() === 1, 'it opens a PIN box on the page, no pop-up');
  await page.locator('main .pinbox input').fill('4826'); await page.locator('main .pinbox button[type="submit"]').click(); await page.waitForTimeout(700);
  ok(await page.locator('main .chip', { hasText: 'No PIN yet' }).count() === 0 && /PIN set for/.test(await page.locator('.toast').last().innerText()), 'saved: "PIN set for …", and nobody is left without a PIN');
  await shot('tablet-w3-team');

  // ---------- 5. a removed login no longer reads as "clocks in on own phone" ----------
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.tier === 'staff'); S.pay = S.pay || { people: {} }; S.pay.people = S.pay.people || {};
    S.pay.people[p.id] = Object.assign(S.pay.people[p.id] || {}, { wasEmail: 'clerk@example.com' }); delete S.pay.people[p.id].email; p.loginOff = '2026-12-24'; SSApp.save(true); });
  await go('manager', '#/team', 1200);
  const tt = await main();
  ok(/Login removed/.test(tt) && /clerk@example\.com can no longer sign in/.test(tt), 'Team: "Login removed", with what that means');
  const sync = fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8');
  ok(/e\.wasEmail = e\.email; delete e\.email/.test(sync) && /Removing…/.test(sync) && /Not removed: /.test(sync), 'Team logins: Removing… until the server says so, and the link on Team is cleared');

  // ---------- 6. backup claims ----------
  const src = ['region-data.js', 'basics-data.js', 'safety.js'].map(f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8')).join('\n');
  ok(!/backed up off-site/.test(src) && /Hosted nightly backups aren\\'t running yet/.test(src), 'no "backed up off-site" claim; the records tip says nightly backups are not running yet');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
