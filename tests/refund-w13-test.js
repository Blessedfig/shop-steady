// Dec 26 anchor 2 playtests (a08, a10, a11, a12): counter answers.
//   1. Refund steps: the limit check (type the amount, Check) comes before the register step; the answer line names
//      the limit once the amount is typed; the amount box says "the total on the receipt, tax included"
//   2. Ask the app: "customer was rude to me" and "called me names" find the new starter "A customer is rude or
//      yelling at me", not the coworker answer or "someone called in"; the old answers still match their own questions
//   3. Ask the app: after Enter on Today's ask line the focus moves into the sheet and the status line reads the answer
//   4. No-PIN stop time: I need the owner asks "Who are you?" (team names) and won't send without a name
// Run: node tests/refund-w13-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.clock.setFixedTime(new Date('2026-12-26T15:30:00'));
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 700); };
  const main = () => page.locator('main').innerText();
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.away = Object.assign({}, hb.away); hb.away.lim = Object.assign({}, hb.away.lim, { refund: 25 }); SSApp.save(true); });

  // ---------- 1. refund: limit check before the register ----------
  await go('staff', '#/away/refund');
  await page.evaluate(() => document.querySelectorAll('main details.retrulefold').forEach(d => { d.open = true; })); // fixp4: folded on a phone
  const steps = await page.locator('main .retorder li').allInnerTexts();
  ok(steps.length === 3 && /tap Check/.test(steps[1]) && /Over your limit/.test(steps[1]) && /Then do the return on the register/.test(steps[2]), 'steps: answer, then type the amount and Check, then the register (' + steps.map(s => s.slice(0, 30)).join(' | ') + ')');
  ok(!/register/.test(steps[1]), 'the Check step says nothing about the register');
  ok(/Type the total on the receipt, tax included\./.test(await page.locator('main .taxin').innerText()), 'the amount box says: the total on the receipt, tax included');
  ok(await page.evaluate(() => { const i = document.querySelector('main input[aria-label="Amount in dollars"]'); return i && i.getAttribute('aria-describedby') === 'taxin' && !!document.getElementById('taxin'); }), 'the tax line is read with the amount box');
  for (const [g, v] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']])
    await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click();
  await page.waitForTimeout(200);
  ok(/if it's \$25(\.00)? or less/.test(await page.locator('main .retpin').innerText()), 'no amount yet: the answer line says "if it\'s $25.00 or less"'); // anchor 4 wording
  ok(/once Check says yes/.test(await page.locator('main .regsteps').textContent()), 'the register steps say: once Check says yes');
  await page.fill('main input[aria-label="Amount in dollars"]', '20'); await page.waitForTimeout(150);
  let pin = await page.locator('main .retpin').innerText();
  ok(/Inside your \$25(\.00)? limit/.test(pin), '$20 typed: the answer line says it is inside the $25 limit (' + pin + ')');
  await page.fill('main input[aria-label="Amount in dollars"]', '48'); await page.waitForTimeout(150);
  pin = await page.locator('main .retpin').innerText();
  ok(/over your \$25(\.00)? limit/.test(pin) && !/Inside/.test(pin), '$48 typed: the answer line says over the $25 limit, ask the owner first');
  await shot('refund-w13-steps');

  // ---------- 2. Ask the app: a rude customer ----------
  const ask = q => page.evaluate(async q => (await SSJune.answer(q)).t || '', q);
  let a = await ask('customer was rude to me what do i do');
  ok(/A customer is rude or yelling at me/.test(a) && !/complains a coworker/.test(a), '"customer was rude to me" gets the rude-to-me answer');
  ok(/1\. Stay calm/.test(a) && /don't have to take abuse/.test(a) && /I'll have the owner call you/.test(a) && /call 911/.test(a), 'it is numbered steps: stay calm, no abuse, owner call, 911 if unsafe');
  ok(/(owner hasn't written their|You have not written your) own rule/.test(await page.evaluate(async q => { const t0 = SSApp.state().tier; SSApp.state().tier = 'owner'; const r = (await SSJune.answer(q)).t || ''; SSApp.state().tier = t0; return r; }, 'customer was rude to me what do i do')), 'it is marked a starter the owner confirms (owner; staff see no such line, fixp1)');
  a = await ask('a customer yelled at me and called me names');
  ok(/A customer is rude or yelling at me/.test(a) && !/called in/.test(a), '"called me names" does not hit "someone called in"');
  ok(/complains a coworker was rude/.test(await ask('a customer complains my coworker was rude')), 'a complaint about a coworker still gets the coworker answer');
  ok(/called in/.test(await page.evaluate(() => SSApp.findSituations('my coworker called in sick', 2).map(x => x.t).join(' | '))), 'a coworker who called in sick still finds the sick answer');
  await go('staff', '#/away/rudeme');
  // Dec 27 anchor 11 (a12): staff's card starts kind; the starter mark is for managers and the owner
  ok(/Sorry that happened\. You did nothing wrong\./.test(await main()) && !/Follow this\./.test(await main()) && await page.locator('main .away-ans a[href="#/needowner"]').count() === 1, 'the full answer starts kind and has an I need the owner button');
  await go('manager', '#/away/rudeme');
  ok(/Follow this\./.test(await main()), 'a manager sees the starter mark');
  await go('staff', '#/away/rudeme');
  ok(!(await page.evaluate(() => (window.SSReferee.RULES || []).find(x => x[0] === 'rudeme')[2])).split(/\d\. /).some(x => x.length > 160), 'each step is short');

  // ---------- 3. Ask the app sheet is announced ----------
  await go('staff', '#/home', 900);
  const line = page.locator('main form.askline input');
  if (await line.count()) {
    await line.fill('customer is yelling at me'); await line.press('Enter');
    await page.waitForTimeout(900);
    const st = await page.evaluate(() => { const sh = document.querySelector('.junesheet'); return { inSheet: !!(sh && sh.contains(document.activeElement)), said: ((sh && sh.querySelector('[role="status"][aria-live="polite"]')) || {}).textContent || '' }; });
    ok(st.inSheet, 'after Enter, the focus is inside the Ask the app sheet');
    ok(/rude or yelling at me/.test(st.said), 'the status line reads the answer out');
  } else ok(false, 'Today has the ask line');

  // ---------- 4. no-PIN stop time names the person ----------
  await page.evaluate(() => { localStorage.setItem('ss-needowner-draft:' + SSApp.me(), JSON.stringify({ q: SSApp.stopFixText(), urg: false, at: Date.now(), app: true })); });
  await go('staff', '#/needowner', 900);
  const who = page.locator('main select[aria-label="Who are you?"]');
  ok(await who.isVisible(), 'the stop-time message asks "Who are you?"');
  const opts = await who.locator('option').allInnerTexts();
  ok(opts.length > 1 && opts.every(o => !/@|\d{3}/.test(o)), 'the pick lists team names only (' + opts.length + ' choices)');
  await page.locator('main input[aria-label="The time you stopped working"]').fill('15:00');
  const before = await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine().length : 0));
  await page.locator('main button', { hasText: /^Send to the owner$/ }).click(); await page.waitForTimeout(200);
  ok(/Pick your name first/.test(await page.locator('main .sendfail').innerText()), 'no name picked: not sent, "Pick your name first"');
  const nm = opts[1];
  await who.selectOption(nm); await page.waitForTimeout(100);
  const txt = await page.locator('main textarea[aria-label="What do you need the owner for?"]').inputValue();
  ok(txt.startsWith('TIME FIX: This is ' + nm + '. I have no PIN') && /I stopped at 3:00 PM/.test(txt), 'the name goes in the message (' + txt.slice(0, 70) + ')');
  await shot('refund-w13-who');
  await page.locator('main button', { hasText: /^Send to the owner$/ }).click(); await page.waitForTimeout(400);
  const sent = await page.evaluate(() => { const S = SSApp.state(); return JSON.stringify(S).includes('This is '); });
  ok(sent && (await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine().length : 0))) >= before, 'it sends with the name');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
