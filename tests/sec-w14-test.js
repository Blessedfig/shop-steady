// Run: node tests/sec-w14-test.js [screenshot folder]
// Security asks, Dec 26 (anchor 3):
//   1. "Did you file 2025? Paid with the return" (lender package) is kept in the owner-only 'duties' area, not in
//      'tax', which staff logins can read and write. (The database check is in tests/data-safety/plans-test.js.)
//   2. "Owner or manager: set your PIN" on the store tablet: the owner hears of it, and a team note says who, when,
//      and "If this wasn't you, change it on Team".
//   3. A no-PIN stop time: the owner's side says "Name picked on the tablet, not checked by a PIN".
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- 1. where the answer is kept (code) ----------
const cap = fs.readFileSync(path.join(ROOT, 'app/capital.js'), 'utf8');
const sync = fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8');
const only = (sync.match(/const OWNER_ONLY = \[([^\]]*)\]/) || [])[1] || '';
ok(/'duties'/.test(only) && !/'tax'/.test(only), '1. duties is owner only, tax is not (other screens read it)');
ok(!/\btax\.filed\b|t\.filed\b/.test(cap) && /d\.filed = d\.filed \|\| \{\}/.test(cap), '1. capital.js keeps "filed" under duties[site], never under tax');

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(fails ? 1 : 0); }
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 30000 });
  await page.evaluate(() => { SSShifts.ensure(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };

  // ---------- 2. first PIN set from the tablet pad ----------
  const saved = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site], was = t.map(p => p.pinHash); t.forEach(p => { delete p.pinHash; });
    S.ownTier = 'owner'; S.kioskWho = null; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); SSApp.save(true); return was; });
  await go('owner', '#/kiosk', 1000);
  await page.locator('main .ownpinbtn').first().tap(); await page.waitForTimeout(400);
  const form = page.locator('main form.mgrpin');
  const sel = form.locator('select[name=who]');
  if (await sel.count()) { const opts = await sel.locator('option').allInnerTexts(); const i = opts.findIndex(t => /Owner/.test(t)); await sel.selectOption({ index: i < 0 ? 0 : i }); }
  const nm = form.locator('input[name=n]'); if (await nm.count()) await nm.fill('Sample Owner');
  await form.locator('input[name=pin]').fill('4826');
  await form.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
  const notes = await page.evaluate(() => { const S = SSApp.state(); return ((S.pay.teamOK || {})[S.site] || []).map(o => o.t); });
  const note = notes.find(t => /^A PIN was set for .+ on the store tablet at /.test(t)) || '';
  ok(/at \d{1,2}:\d{2}\s?[AP]M, .+\d{4}\. If this wasn't you, change it on Team\.$/.test(note), '2. a team note with the name and time: ' + note);
  await page.evaluate(was => { const S = SSApp.state(); S.shifts.team[S.site].forEach((p, i) => { if (was[i]) p.pinHash = was[i]; }); localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; SSApp.save(true); }, saved);
  await go('owner', '#/asked', 1000);
  ok((await page.locator('main').innerText()).includes("If this wasn't you, change it on Team"), '2. the owner sees it under Asked of you');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sec-w14-pinnote.png'), fullPage: true });

  // ---------- 3. no-PIN stop time, owner's side ----------
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.knowAsk('TIME FIX: This is Alex. I have no PIN for the shared tablet, so I could not clock out on Sat, Dec 26. I stopped at 5:30 PM. Please add my end time.');
    SSApp.knowAsk('Where is the tape?'); SSApp.save(true); });
  await go('owner', '#/asked', 1000);
  const rows = await page.locator('main .askrow').allInnerTexts();
  const fix = rows.find(t => /This is Alex\. I have no PIN/.test(t)) || '', plain = rows.find(t => /Where is the tape/.test(t)) || '';
  ok(/Name picked on the tablet, not checked by a PIN/.test(fix), '3. the no-PIN stop time is marked "Name picked on the tablet, not checked by a PIN"');
  ok(plain && !/not checked by a PIN/.test(plain), '3. other questions are not');
  if (OUT) await page.locator('main .askrow', { hasText: 'I have no PIN' }).first().screenshot({ path: path.join(OUT, 'sec-w14-nopin.png') });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
