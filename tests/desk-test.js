// Run: node tests/desk-test.js [screenshot folder]
// Desk station (app/desk.js + the desk rules in app/wantbook.js): a question from the counter shows on the Desk, one tap
// answers it, a second desk can't answer it again, staff don't get the screen, and it fits a phone and a computer.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const WB = require(path.join(ROOT, 'app', 'wantbook.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); };

// A. rules
const T = Date.parse('2026-12-20T16:00:00Z');
const d = {list:[{id:'old', kind:'other', text:'from September', at:'2026-09-01T10:00:00Z', status:'open'}]};
const a = WB.deskAsk(d, {kind:'return', text:'No receipt, says she bought it last week. Call 715.610.4558 or a@b.co', staff:'77'}, T, 'x1');
ok(!d.list.some(x => x.id === 'old'), 'desk: questions older than ' + WB.DESK_KEEP_DAYS + ' days are deleted');
ok(/\[phone\]/.test(a.text) && /\[email\]/.test(a.text) && !/4558|a@b/.test(a.text), 'desk: phone numbers and emails are taken out');
ok(WB.deskAsk(d, {kind:'nonsense'}, T, 'x2').kind === 'other' && WB.deskAsk(d, {kind:'nonsense'}, T, 'x3').text === 'Question', 'desk: unknown kind becomes "Question"');
let bd = WB.deskBoard(d, T + 6 * 60000);
ok(bd.open.length === 3 && bd.late === 3 && bd.open[0].who === 'Staff 77', 'desk: open questions, late after ' + WB.DESK_LATE_MIN + ' min, staff shown by id until named');
d.names = {'77':'Sam'};
ok(WB.deskBoard(d, T).open[0].who === 'Sam', 'desk: named staff show by name');
ok(WB.deskAnswer(d, 'x1', {text:'Store credit is OK', by:'Christian'}, T + 60000).status === 'answered' && WB.deskAnswer(d, 'x1', {text:'No'}, T + 61000) === null, 'desk: first answer wins');
ok(WB.deskBoard(d, T + 120000).done.length === 1, 'desk: answered today listed');
ok(/paid work time/.test(WB.deskWorkNote(true, false)) && WB.deskWorkNote(true, true) === '' && WB.deskWorkNote(false, false) === '', 'desk: paid-time note only for hourly people off the clock');
let big = {list:[]}; for (let i = 0; i < 450; i++) WB.deskAsk(big, {kind:'other', text:'q' + i}, T, 'b' + i);
ok(big.list.length === 400 && big.list[0].id === 'b50', 'desk: list capped at 400');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1440, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(200); };
    const txt = () => page.locator('main').innerText();
    await page.evaluate(() => { const s = SSApp.state(), now = Date.now();
      s.posdesk = {list:[], names:{}};
      SSWantBook.deskAsk(s.posdesk, {kind:'ok', text:'The Wandering Inn for Heidi: $24.99 is 46%. OK?', staff:'4242', device:'Counter iPad'}, now - 7 * 60000, 'q1');
      SSWantBook.deskAsk(s.posdesk, {kind:'stuck', text:'Old paper gift card, $20. Do I take it?', staff:'4242'}, now - 60000, 'q2');
      s.posopen = {list:[{at:new Date(now).toISOString(), internet:true, printer:false, scanner:true, reader:true, drawer:true}]};
      SSApp.save(true); });
    await go('owner', '#/desk');
    { const t = await txt(); ok(/From the counter/.test(t) && /Wandering Inn for Heidi/.test(t) && /gift card/.test(t) && /2 from the counter/.test(t) && /printer/.test(t) && !/\bundefined\b|\bNaN\b/.test(t), tag + ': desk shows both questions, the late count and the opening check'); }
    if (OUT) await page.screenshot({ path: path.join(OUT, 'desk-' + tag + '.png'), fullPage: tag === 'phone' });
    await page.locator('.card', { hasText: 'Wandering Inn for Heidi' }).getByRole('button', { name: 'Yes, go ahead' }).click(); await page.waitForTimeout(200);
    { const s = await page.evaluate(() => SSApp.state().posdesk.list.find(x => x.id === 'q1')); ok(s.status === 'answered' && s.answer === 'Yes, go ahead', tag + ': one tap answers the counter'); }
    ok(!/Wandering Inn for Heidi: \$24\.99 is 46%\. OK\?\n/.test((await txt()).split('Answered today')[0]) && /Answered today \(1\)/.test(await txt()), tag + ': answered question moves to Answered today');
    await page.locator('.card', { hasText: 'gift card' }).locator('summary', { hasText: 'Who is this?' }).click();
    await page.locator('.card', { hasText: 'gift card' }).getByLabel('Their first name').fill('Sam');
    await page.locator('.card', { hasText: 'gift card' }).getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(150);
    ok(/SAM/.test(await txt()), tag + ': naming a POS staff id shows their name');
    const input = page.locator('.card', { hasText: 'gift card' }).getByLabel('Your answer');
    await input.fill('Yes, ring it as a custom sale'); await input.press('Enter'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => SSApp.state().posdesk.list.find(x => x.id === 'q2').answer) === 'Yes, ring it as a custom sale', tag + ': typed answer sent with Enter');
    await go('staff', '#/desk');
    ok(!/Wandering Inn/.test(await txt()), tag + ': staff don\'t get the desk');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(wide, tag + ': nothing runs off the side');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
