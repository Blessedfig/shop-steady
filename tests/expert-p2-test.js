// p2 (bot p07, a 15-year bookstore manager): a real Expert mode.
//   1. The help choice is named "I know my way (Expert: less help)"; Ask the app knows expert / less help / beginner.
//   2. Expert tucks how-to lines behind a small "?" (class "teach"); a screen's intro opens with the title's "?".
//      Numbers stay. Nothing changes for "Show me around" or for someone who never chose.
//   3. Expert hides learning tiles from Stock and Today (still in the Menu) and clerk nudges from a manager's clock card.
//   4. Pin to Today: "Your shortcuts", per person.
//   5. Keys on a computer: g t / g p / g s / g m, "/" Ask, "?" the list; never while typing in a box.
//   6. Add a shift: no pop-up for an open shift (Enter can't OK it); Expert keeps Who and times after a save.
//   7. A manager's own late count waits for the owner; "Nobody scheduled yet" + "Usually here (from last week):".

// Run: node tests/expert-p2-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const flat = t => String(t || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') }); // pinned clock (CI is UTC); a Thursday
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSShifts && SSApp.pinTile, null, { timeout: 30000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); SSApp.fillSwitchers && SSApp.fillSwitchers(); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const level = async (m, tier) => { await go('#/home', tier); await page.evaluate(x => SSApp.setHelpLevel(x), m); await page.waitForTimeout(400); };
  const main = async () => flat(await page.locator('main').innerText());
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => a[0]) }; }, q);

  // ---------- 1. the name, and Ask ----------
  ok(await page.locator('#helpSel option[value=expert]').textContent() === 'I know my way (Expert: less help)', '1. the Help menu says "I know my way (Expert: less help)"');
  for (const q of ['expert mode', 'how do I get less help', 'beginner mode', 'I want more help']) {
    const r = await ask(q);
    ok(/^Help level now: /.test(r.t) && r.acts.some(a => /^Switch to (Expert \(less help\)|Show me around)$/.test(a)), '1. Ask "' + q + '": the help level with a Switch button (' + r.t.split('\n')[0] + ')');
  }
  ok(!/^Help level now/.test((await ask('do I need a tax expert for sales tax')).t), '1. "a tax expert" is not the help level');
  await page.evaluate(() => SSApp.setHelpLevel('new'));
  let r = await ask('expert mode');
  ok(/Show me around\./.test(r.t.split('\n')[0]) && r.acts[0] === 'Switch to Expert (less help)', '1. on Show me around it offers Expert');

  // ---------- 2. tucked help (manager Today) ----------
  await level('new', 'manager'); await go('#/home', 'manager');
  let t = await main();
  ok(/Staff questions, time fixes and time-off asks show here/.test(t) && await page.locator('main .teachq').count() === 0 && await page.locator('main .tilepin').count() === 0, '2. Show me around: help lines show, no tucked "?" and no Pin');
  ok(await page.locator('main .areadoors a[href="#/learn"]').count() === 1, '2. Show me around: the Learn door is on Today');
  await level('expert', 'manager'); await go('#/home', 'manager');
  t = await main();
  ok(!/Staff questions, time fixes and time-off asks show here/.test(t) && await page.locator('main .askedempty a[href="#/asked"]').isVisible(), '2. Expert: "Staff questions… show here" is tucked away, Open Asked of you stays');
  const hq = page.locator('main .headline .teachq');
  if (await hq.count()) {
    ok(!/Sales without the tax/.test(flat(await page.locator('main .headline').innerText())) && /\$[\d,]+/.test(flat(await page.locator('main .headline').innerText())), '2. Expert: the sales number stays, "Sales without the tax" is behind "?"');
    await hq.click(); await page.waitForTimeout(200);
    ok(/Sales without the tax/.test(flat(await page.locator('main .headline').innerText())) && await hq.getAttribute('aria-expanded') === 'true', '2. tapping "?" shows it');
  } else ok(true, '2. (no sales headline in this demo moment)');
  ok(await page.locator('main .areadoors a[href="#/learn"]').count() === 0, '2. Expert: no Learn door on Today (Menu still has it)');
  ok(await page.locator('main .timefixlink').count() === 0 && await page.locator('main .sharedon').count() === 0, '2. Expert manager: no "Forgot to clock in? Ask the owner or a manager" or "Turn on PINs" on the clock card');
  await shot('expert-p2-today');

  // Receiving: intro and Learn line open with the title's "?"; "Getting orders in" behind its own "?"
  await go('#/receiving', 'manager');
  const lede = page.locator('main .head > p.muted');
  ok(await lede.count() === 1 && !(await lede.isVisible()), '2. Receiving: the intro line is tucked');
  ok(await page.locator('main .lt-mini').count() === 0 || !(await page.locator('main .lt-mini').isVisible()), '2. Receiving: "🎓 Learn this" is tucked');
  const orders = page.locator('main .card', { has: page.locator('h2', { hasText: 'Getting orders in' }) });
  ok(!(await orders.locator('ul').isVisible()) && await orders.locator('.teachq').count() === 1, '2. "Getting orders in": the how-to behind one "?"');
  await orders.locator('.teachq').click(); await page.waitForTimeout(150);
  ok(await orders.locator('ul').isVisible(), '2. its "?" shows the how-to');
  await page.locator('main .head .helpq').click(); await page.waitForTimeout(200);
  ok(await lede.isVisible() && await page.locator('main .helpbox').count() === 1, '2. the title "?" shows the intro line with the screen help');
  await page.locator('main .head .helpq').click(); await page.waitForTimeout(150);
  ok(!(await lede.isVisible()), '2. and tucks it again');
  // damage: the window rule (due dates) stays, the long why goes behind "?"
  await go('#/damage', 'manager');
  t = await main();
  ok(/report within 5 days of delivery/.test(t) && !/Five days is the safe rule/.test(t), '2. Report damage: "report within 5 days" stays, the paragraph is behind "?"');
  // Timesheets: the figure stays, the why is tucked
  await go('#/timesheets', 'manager');
  t = await main();
  ok(/With employer taxes: about \$[\d,.]+\./.test(t) && !/Employer taxes add about/.test(t) && !/California/.test(t), '2. Timesheets: "With employer taxes: about $X." stays; the employer tax and overtime paragraphs are tucked');
  await shot('expert-p2-timesheets');

  // ---------- 3. learning tiles ----------
  await go('#/stock', 'manager');
  let tiles = await page.locator('main a.tile').evaluateAll(l => l.map(a => a.getAttribute('href')));
  ok(!tiles.some(x => ['#/talk', '#/guides', '#/vendorbasics'].includes(x)) && tiles.includes('#/receiving'), '3. Expert Stock: no Talk it through / How-to guides / vendor basics tiles');
  ok(await page.evaluate(() => SSApp.listed('talk') && SSApp.listed('guides')), '3. they are still listed (Menu and search)');
  await level('new', 'manager'); await go('#/stock', 'manager');
  tiles = await page.locator('main a.tile').evaluateAll(l => l.map(a => a.getAttribute('href')));
  ok(tiles.includes('#/guides'), '3. Show me around: How-to guides tile is there');

  // ---------- 4. Pin to Today ----------
  await level('expert', 'manager'); await go('#/stock', 'manager');
  const pin = page.locator('main .tilewrap', { has: page.locator('a[href="#/receiving"]') }).locator('.tilepin');
  ok(await pin.getAttribute('aria-label') === 'Pin Receiving to Today', '4. each tile has a small Pin ("Pin Receiving to Today")');
  await pin.click(); await page.waitForTimeout(300);
  ok(await pin.getAttribute('aria-pressed') === 'true', '4. Pin turns on');
  await go('#/home', 'manager');
  const row = page.locator('main .pinrow');
  ok(await row.count() === 1 && await row.locator('a[href="#/receiving"]').count() === 1, '4. Today has "Your shortcuts" with Receiving');
  ok(await page.evaluate(() => { const r = SSApp.state().ramp.pins; return Object.values(r).some(l => l.includes('receiving')); }), '4. kept with the help choice (ramp.pins)');
  await shot('expert-p2-pins');
  await row.locator('.tilepin').click(); await page.waitForTimeout(500);
  ok(await page.locator('main .pinrow').count() === 0, '4. Unpin from Today takes it off');
  await level('new', 'manager'); await page.evaluate(() => SSApp.setPins(['receiving'])); await go('#/home', 'manager');
  ok(await page.locator('main .pinrow').count() === 0, '4. Show me around: no shortcuts row');

  // ---------- 5. keys ----------
  await level('expert', 'manager'); await go('#/home', 'manager');
  await page.locator('main h1, main .head').first().click({ position: { x: 1, y: 1 } }).catch(() => {});
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await page.keyboard.press('g'); await page.keyboard.press('s'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => location.hash) === '#/stock', '5. "g s" opens Stock');
  await page.keyboard.press('g'); await page.keyboard.press('t'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => location.hash) === '#/home', '5. "g t" opens Today');
  await page.keyboard.press('?'); await page.waitForTimeout(200);
  ok(await page.locator('main .keyhelp').count() === 1 && /g p People/.test(flat(await page.locator('main .keyhelp').innerText())), '5. "?" shows the keys list');
  await page.keyboard.press('?'); await page.waitForTimeout(150);
  ok(await page.locator('main .keyhelp').count() === 0, '5. "?" again hides it');
  await page.keyboard.press('/'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !!document.activeElement && document.activeElement.matches('.askline input')), '5. "/" puts the cursor in Ask the app');
  await page.keyboard.type('g m'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => location.hash) === '#/home' && await page.locator('main .askline input').inputValue() === 'g m', '5. typing "g m" in a box types it, no jump');
  await level('new', 'manager'); await go('#/home', 'manager');
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await page.keyboard.press('g'); await page.keyboard.press('s'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => location.hash) === '#/home', '5. Show me around: no keys');

  // ---------- 6. Add a shift ----------
  await level('expert', 'manager');
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); });
  await go('#/schedule', 'manager');
  const f = page.locator('form', { has: page.locator('h2', { hasText: /Add a shift/ }) });
  await f.locator('input[name=rep][value="2027-01-01"]').check({ force: true });
  await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
  dialogs.length = 0;
  await f.locator('input[name=end]').press('Enter'); await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const n = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site].length; });
  ok(dialogs.length === 0 && await n() === 0 && await f.locator('.openask').count() === 1, '6. Enter with nobody in Who: no pop-up, nothing saved, it asks in the form');
  await f.locator('.openask button', { hasText: 'Add an open shift' }).click(); await page.waitForTimeout(600);
  ok(await n() === 1 && await page.evaluate(() => { const s = SSApp.state(); return !s.shifts.sched[s.site][0].who; }), '6. "Add an open shift" saves it open');
  await f.locator('input[name=rep][value="2027-01-02"]').check({ force: true });
  await f.locator('select[name=who]').selectOption('Alex (sample)');
  await f.locator('input[name=start]').fill('09:00'); await f.locator('input[name=end]').fill('13:00');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  ok(await f.locator('select[name=who]').inputValue() === 'Alex (sample)' && await f.locator('input[name=start]').inputValue() === '09:00' && await f.locator('input[name=end]').inputValue() === '13:00', '6. Expert: after a save Who and times stay (Alex, 9 to 1)');
  ok(/Tick the days for the next one\./.test(flat(await f.innerText())), '6. and the form says "Tick the days for the next one."');
  await level('new', 'manager'); await go('#/schedule', 'manager');
  await f.locator('input[name=rep][value="2027-01-02"]').check({ force: true });
  await f.locator('select[name=who]').selectOption('Sam (sample)');
  await f.locator('input[name=start]').fill('14:00'); await f.locator('input[name=end]').fill('18:00');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  ok(await f.locator('select[name=who]').inputValue() === '' && await f.locator('input[name=start]').inputValue() === '', '6. Show me around: Who and times start empty again (as before)');

  // ---------- 7. slips ----------
  const tillSrc = fs.readFileSync(path.join(ROOT, 'app/till.js'), 'utf8');
  ok(/until ' \+\s*\(S\(\)\.tier === 'manager' \? 'the owner' : 'a manager or the owner'\) \+\s*' marks it reviewed\./.test(tillSrc), '7. a manager\'s own late count "waits … until the owner marks it reviewed"');
  await page.evaluate(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], alex = T.find(x => x.n === 'Alex (sample)');
    s.shifts.sched[site] = []; s.shifts.punches[site] = [{ id: 'p2x', pid: alex.id, who: alex.n, in: new Date('2026-12-26T09:00:00').toISOString(), out: new Date('2026-12-26T17:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  await go('#/home', 'manager');
  t = flat(await page.locator('main .workingline').innerText().catch(() => ''));
  ok(/^Nobody scheduled yet\. .*Usually here \(from last week\): Alex Sat 9am to 5pm\./.test(t), '7. Today: "Nobody scheduled yet. … Usually here (from last week): Alex Sat 9am to 5pm." (' + t.slice(0, 120) + ')');

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
