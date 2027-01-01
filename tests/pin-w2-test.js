// Wave 2 (Dec 24, zv270, zv269; council r120 #16): shared tablet PINs. Only a manager or the owner turns them on, and only
// once someone has a PIN; there is always a way out; "No PIN yet?" is a button; the time fix stays on Home; personal
// screens ask for the PIN; Store rules buttons carry the rule's name, and Save rule puts focus on the rule.
// Run: node tests/pin-w2-test.js [screenshot folder]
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
  let pinAns = '1111';
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(pinAns) : d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const shared = () => page.evaluate(() => localStorage.getItem('shop-steady-shared'));
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 1000); };
  const main = () => page.locator('main').innerText();

  // 1. a clerk is not offered PINs; a manager is
  await go('staff', '#/clock', 1200);
  ok(await page.locator('main .sharedon').count() === 0 && /A manager or the owner can turn on PINs/.test(await main()), 'staff: no PIN switch, a line saying who can turn it on');
  await go('manager', '#/clock', 1200);
  ok(await page.locator('main .sharedon').count() === 1, 'manager: the PIN switch is there');

  // 2. nobody has a PIN: it explains and stays off
  const hashes = await page.evaluate(() => { const t = SSApp.state().shifts.team[SSApp.state().site]; const keep = t.map(p => p.pinHash); t.forEach(p => delete p.pinHash); return keep; });
  await page.locator('main .sharedon').click(); await page.waitForTimeout(500);
  ok(!(await shared()) && /Nobody has a PIN yet/.test(await page.locator('.toast').last().innerText()), 'no PINs yet: it stays off and says to set PINs on Team first');
  ok(await page.locator('.toast button', { hasText: 'Open Team' }).count() === 1, 'with an Open Team button');
  await page.evaluate(h => { const t = SSApp.state().shifts.team[SSApp.state().site]; t.forEach((p, i) => { if (h[i]) p.pinHash = h[i]; }); }, hashes);
  await go('manager', '#/clock', 1200);
  await page.locator('main .sharedon').click(); await page.waitForTimeout(500);
  ok((await shared()) === '1', 'with PINs set, a manager turns PINs on');

  // 3. PIN mode: "No PIN yet?" is a button that opens what to do, with the time fix in it
  await go('staff', '#/clock', 1200);
  const nb = page.locator('main .nopinbtn');
  ok(await nb.count() === 1 && (await nb.getAttribute('aria-expanded')) === 'false', '"No PIN yet? What to do" is a button, closed');
  await nb.click(); await page.waitForTimeout(200);
  ok((await nb.getAttribute('aria-expanded')) === 'true' && /Ask the owner or a manager to set one/.test(await main()) && await page.locator('main .nopinhelp .timefixlink').isVisible(), 'it opens the steps and the Forgot to clock in button');
  await shot('pin-w2-nopin');

  // 4. Home keeps Forgot to clock in (wave 6: Home on a shared device is "Who's working?", with "No PIN yet?")
  await go('staff', '#/home', 1200);
  ok(/#\/kiosk/.test(page.url()) && await page.locator('main .whotile').count() > 1, 'Home in PIN mode: Who\'s working?');
  await page.locator('main .nopinbtn').click(); await page.waitForTimeout(200);
  const hf = page.locator('main .nopinhelp .timefixlink');
  ok(await hf.count() === 1, 'and Forgot to clock in is there');
  await hf.click(); await page.waitForTimeout(600);
  ok((await page.evaluate(() => location.hash)) === '#/needowner', 'and opens I need the owner with the time fix');

  // 5. personal screens wait for the PIN
  await go('staff', '#/schedule', 1200);
  ok(await page.locator('main .pingate').count() === 1 && !/\/h|Hours and pay|\$\d/.test(await main()), 'My schedule and pay: PIN first, no pay shown');
  await shot('pin-w2-gate');
  const me = await page.evaluate(() => (SSApp.state().shifts.team[SSApp.state().site].find(p => p.tier === 'staff') || {}).n);
  await page.locator('main .pingate button', { hasText: 'Show it (PIN)' }).click(); await page.waitForTimeout(200);
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').click(); await page.locator('main .pinkeys button[aria-label="Enter"]').click(); await page.waitForTimeout(700); };
  // Wave 6: a PIN taps that person in, so it shows their own schedule and pay, never the login's (signed in as me)
  await pad('2222');
  ok(await page.locator('main .pingate').count() === 0 && (await page.evaluate(() => SSApp.me())) === 'Sam (sample)' && !/Alex/.test(await main()), 'a PIN opens that person\'s own (Sam), not the login\'s (' + me + ')');
  await page.evaluate(() => { localStorage.setItem('shop-steady-shared', '1'); SSApp.state().kioskWho = null; SSApp.save(true); }); // unlock lasts 2 minutes: check the gate on a fresh page
  await page.evaluate(() => SSApp.ownerAsk('Where is the tape?', false)); // asked under the login, nobody tapped in
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await go('staff', '#/needowner', 1200);
  ok(await page.locator('main .pingate').count() === 1 && !/Where is the tape/.test(await main()) && await page.locator('main textarea').count() > 0, 'I need the owner opens, My questions waits for the PIN');
  await go('staff', '#/jot/mine', 1200);
  ok(await page.locator('main .pingate').count() === 1 && !/Questions to the owner today/.test(await main()), 'Saved by you today waits for the PIN');

  // 6. way out: staff PIN does not turn it off; with no manager or owner PIN, anyone can
  await go('staff', '#/safety', 800);
  pinAns = '1111'; await page.locator('main .sharedoff').click(); await page.waitForTimeout(600);
  ok((await shared()) === '1', 'a staff PIN still does not turn PINs off');
  await page.evaluate(() => { SSApp.state().shifts.team[SSApp.state().site].forEach(p => { if (p.tier === 'manager' || p.tier === 'owner') delete p.pinHash; }); });
  await page.locator('main .sharedoff').click(); await page.waitForTimeout(600);
  ok(!(await shared()), 'no manager or owner PIN: one confirm turns PINs off (no dead end)');
  await go('staff', '#/schedule', 1200);
  ok(await page.locator('main .pingate').count() === 0, 'PINs off: the schedule opens as before');

  // 7. Store rules: buttons name their rule; Save rule focuses the rule
  await go('owner', '#/rules', 1000);
  await page.evaluate(() => { const d = document.querySelector('main details.rulesugtopic'); if (d) d.open = true; const i = document.querySelector('main details.rulesug'); if (i) i.open = true; }); // fixw33: suggestions fold by topic
  const keep = page.locator('main button', { hasText: /^Keep$/ }).first();
  const kl = await keep.getAttribute('aria-label');
  ok(/^Keep rule: .{10,}/.test(kl || ''), 'Keep carries the rule (' + kl + ')');
  ok(/^Change the words of rule: /.test(await page.locator('main button', { hasText: 'Change the words' }).first().getAttribute('aria-label') || '') && /^Skip rule: /.test(await page.locator('main button', { hasText: /^Skip$/ }).first().getAttribute('aria-label') || ''), 'Change the words and Skip carry the rule too');
  await page.locator('main button', { hasText: 'Change the words' }).first().click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.name === 'rule'), 'Change the words: focus is in the rule box');
  await page.locator('main button', { hasText: 'Save rule' }).click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const a = document.activeElement; return !!a && a.tagName === 'H2' && !!a.closest('.rulecard'); }), 'Save rule: focus is on the saved rule');
  ok(/Saved/.test(await page.locator('.toast[role="status"]').last().innerText()), 'and "Saved" is in a live message');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
