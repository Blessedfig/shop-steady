// Run: node tests/handover-test.js [screenshot folder]
// Walks the three ways in, end to end, in the demo build served from disk:
//   A. a consultant sets up a store whose manager quit, then the new owner works Day 1 from "Do this next"
//   B. a new hire's first days on the Front desk home
//   C. a first-time founder opening a new store
//   D. an expert (no hand-holding, "?" still explains)
//   E. Help like texting, on Today and on any screen: plain "Next up" + "Ask a question", no unexplained character (Dec 9)
// Counts taps per persona and fails on any page error.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const mk = async (vp) => {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: vp.width < 600 });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    page.errs = []; page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    // A fresh owner's one "Start here" is quick start first (step 1 of 2); these scenarios begin after it.
    // fixp1: the demo leads with "See it as" instead; a brand-new real store (demo off for this look) still gets Connect Shopify
    if (!page.fresh0){ await page.evaluate(() => { window.SSApp.demo = false; window.SSApp.route(); }); const t0 = await page.locator('main').innerText(); await page.evaluate(() => { window.SSApp.demo = true; }); page.qsFirst = /Start here/i.test(t0) && /Connect Shopify/.test(t0) && /I use another register or paper/.test(t0) && (t0.match(/Start here/gi) || []).length === 1 && !/Needs you|When you have a minute|Every day/.test(t0); }
    await page.evaluate(() => { const S = window.SSApp.state(); S.setup[S.site] = S.setup[S.site] || {}; S.setup[S.site].quick = {step:5, done:true}; window.SSApp.save(true); window.SSApp.route(); });
    await page.waitForTimeout(150);
    return page;
  };
  let taps = 0;
  const tap = async (page, loc) => { taps++; await loc.first().click(); await page.waitForTimeout(120); };
  const shot = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  const txt = page => page.locator('main').innerText();
  const view = (page, tier, hash) => page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash });

  // ---------- A. Manager quit: the consultant's setup ----------
  let page = await mk({ width: 1280, height: 900 });
  ok(page.qsFirst, 'A0: a brand-new store sees one thing: Start here, Connect Shopify (or set up without it), nothing else (Dec 9)');
  let t = await txt(page);
  ok(/Start here/i.test(t) && /Set the store up so anyone can run it/.test(t), 'A: Today leads with one "Start here" step on a store nobody wrote down');
  await shot(page, 'a0-today-start-here');
  taps = 0;
  await tap(page, page.locator('.todayhelp a.nextgo'));
  ok(/Who is taking over/.test(await txt(page)), 'A: Go opens the hand-over');
  await tap(page, page.getByRole('radio', { name: /Taking over a store/ }));
  await page.locator('main input[list=hoteam]').fill('Dana'); taps++;
  await shot(page, 'a1-handover-start');
  await tap(page, page.getByRole('button', { name: 'Start' }));
  t = await txt(page);
  ok(/Bring in what is already written down/.test(t) && /Found in your data/.test(t), 'A: step 2 shows what the app already knows');
  await shot(page, 'a2-handover-pull');
  const addAll = page.getByRole('button', { name: 'Add all of it' });
  if (await addAll.count()) await tap(page, addAll); else if (await page.getByRole('button', { name: 'Add', exact: true }).count()) await tap(page, page.getByRole('button', { name: 'Add', exact: true }));
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  ok(/Hours and the weekly rhythm/.test(await txt(page)), 'A: step 3 hours');
  await tap(page, page.getByRole('button', { name: /\+ Place the weekly book order/ }));
  await tap(page, page.getByRole('button', { name: /\+ Bank deposit/ }));
  const today = await page.evaluate(() => ['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()]);
  await page.locator('main select[aria-label^="Which day for Place"]').selectOption(today); taps++;
  await page.locator('main select[aria-label^="Which day for Bank"]').selectOption('fri'); taps++;
  await shot(page, 'a3-handover-hours');
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  await tap(page, page.getByRole('button', { name: /\+ Bring the sidewalk sign in/ }));
  await shot(page, 'a4-handover-openclose');
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  ok(/Who you buy from/.test(await txt(page)), 'A: step 5 vendors');
  await shot(page, 'a5-handover-vendors');
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  await shot(page, 'a6-handover-regulars');
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  ok(/The money picture/.test(await txt(page)), 'A: step 7 money');
  await page.getByLabel(/normal week's sales/).fill('3200'); taps++;
  await page.getByLabel(/Rent each month/).fill('1800'); taps++;
  await page.getByLabel(/Staff pay each month/).fill('4200'); taps++;
  await page.getByLabel(/Cash in the bank/).fill('9000'); taps++;
  await page.getByLabel(/Cash in the bank/).press('Tab');
  t = await txt(page);
  ok(/break even/.test(t) && /left over|missing/.test(t), 'A: money picture explains itself in plain words');
  await shot(page, 'a7-handover-money');
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  await tap(page, page.getByRole('button', { name: '+ Landlord' }));
  await page.locator('main input[aria-label="Landlord: name and phone"]').fill('Pat Miller 715-555-0100'); taps++;
  await page.getByLabel(/What breaks most often/).fill('The front door sticks in winter: lift and push.'); taps++;
  await page.getByLabel(/What breaks most often/).press('Tab');
  await shot(page, 'a8-handover-calls');
  await tap(page, page.getByRole('button', { name: 'Save and keep going' }));
  t = await txt(page);
  ok(/The store is written down|Almost there/.test(t), 'A: done screen');
  await shot(page, 'a9-handover-done');
  await tap(page, page.getByRole('button', { name: /Open Dana's plan/ }));
  t = await txt(page);
  ok(/Your first days/.test(t) && /Day 1: Get your bearings/.test(t), 'A: Dana\'s 5-day plan opens');
  console.log('INFO A setup taps (incl. typing fields): ' + taps);
  await shot(page, 'a10-ramp-day1');

  // Handbook
  await page.evaluate(() => location.hash = '#/handbook'); await page.waitForTimeout(200);
  t = await txt(page);
  ok(/How this store runs/.test(t) && /Every week/.test(t) && /Who we buy from/.test(t) && /front door sticks/.test(t) && /Pat Miller/.test(t), 'A: handbook has hours, rhythm, vendors, calls and what the old manager knew');
  await shot(page, 'a11-handbook');

  // Day 1 from Today, following only "Do this next"
  taps = 0;
  await page.evaluate(() => location.hash = '#/home'); await page.waitForTimeout(200);
  t = await txt(page);
  ok(/Day 1 of 5/i.test(t) && /Look at the money picture/.test(t), 'A: Today: next is Day 1 step 2 (handbook already read)');
  ok(/Your tools so far/i.test(t) && !/Run the shift/i.test(t), 'A: Today shows only the tools Day 1 needs');
  await shot(page, 'a12-today-day1');
  await tap(page, page.locator('.todayhelp a.nextgo'));
  ok(await page.locator('.coach').count() === 1, 'A: a coach tip waits on the screen the step points to');
  await shot(page, 'a13-coach-week');
  await page.evaluate(() => location.hash = '#/home'); await page.waitForTimeout(200); taps++;
  t = await txt(page);
  ok(/Open the store with the checklist/.test(t), 'A: visiting the screen ticked the step off; next is the opening checklist');
  await tap(page, page.locator('.todayhelp a.nextgo'));
  await tap(page, page.locator('.seg button', { hasText: 'Opening' }));
  for (let i = 0; i < 8; i++){ const box = page.locator('.cl-steps input[type=checkbox]:not(:checked)'); if (!(await box.count())) break; await tap(page, box); }
  await page.evaluate(() => location.hash = '#/home'); await page.waitForTimeout(200); taps++;
  await tap(page, page.locator('.todayhelp a.nextgo')); // schedule
  await page.evaluate(() => location.hash = '#/home'); await page.waitForTimeout(250); taps++;
  t = await txt(page);
  ok(/Day 1 done/i.test(t) && /Day 2 of 5/i.test(t), 'A: end of Day 1 shows a recap, then Day 2 is next');
  console.log('INFO A Day 1 taps: ' + taps);
  await shot(page, 'a14-today-recap');
  ok(!page.errs.length, 'A: no page errors ' + page.errs.join(' | '));

  // ---------- B. New hire on the Front desk home ----------
  await view(page, 'manager', '#/ramp'); await page.waitForTimeout(150);
  await page.locator('main form input[list=rampteam]').fill('Sam');
  await page.locator('main form select').first().selectOption('staff');
  await page.getByRole('button', { name: 'Make the plan' }).click(); await page.waitForTimeout(150);
  ok(/Sam's first days/.test(await txt(page)), 'B: manager made Sam a 3-day plan in one form');
  await shot(page, 'b0-manager-makes-plan');
  const phone = await mk({ width: 390, height: 844 });
  await phone.evaluate(s => { localStorage.setItem('shop-steady-v1', s); }, await page.evaluate(() => localStorage.getItem('shop-steady-v1')));
  await phone.reload(); await phone.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await view(phone, 'staff', '#/home'); await phone.waitForTimeout(200);
  t = await txt(phone);
  ok(/Day 1 of 3/i.test(t) && /Read "How this store runs"/.test(t), 'B: Front desk home leads with Day 1, step 1');
  ok(/more buttons open up as your first days go/.test(t), 'B: buttons for later days wait under More');
  await shot(phone, 'b1-frontdesk-day1-phone');
  taps = 0;
  await tap(phone, phone.locator('.todayhelp a.nextgo'));
  await shot(phone, 'b2-handbook-phone');
  await phone.evaluate(() => location.hash = '#/home'); await phone.waitForTimeout(200); taps++;
  t = await txt(phone);
  ok(/Front desk basics/.test(t), 'B: next is the Front desk basics course');
  await tap(phone, phone.locator('.todayhelp a.nextgo'));
  await shot(phone, 'b3-course-coach-phone');
  console.log('INFO B taps to reach the first course: ' + taps);
  ok(!phone.errs.length, 'B: no page errors ' + phone.errs.join(' | '));

  // ---------- C. First-time founder ----------
  const f = await mk({ width: 1280, height: 900 });
  taps = 0;
  await f.evaluate(() => location.hash = '#/handover'); await f.waitForTimeout(150);
  await tap(f, f.getByRole('radio', { name: /Starting a brand-new store/ }));
  await f.locator('main input[list=hoteam]').fill('Riley'); taps++;
  await tap(f, f.getByRole('button', { name: 'Start' }));
  ok(/Hours and the weekly rhythm/.test(await txt(f)), 'C: founder skips straight to hours (no vendors or regulars yet)');
  await tap(f, f.getByRole('button', { name: 'Save and keep going' }));
  await f.getByLabel(/Money you can put in/).fill('45000'); taps++;
  await f.getByLabel(/Rent each month/).fill('1400'); taps++;
  await f.getByLabel(/First stock and fixtures/).fill('22000'); taps++;
  await f.getByLabel(/First stock and fixtures/).press('Tab');
  await shot(f, 'c1-founder-money');
  await tap(f, f.getByRole('button', { name: 'Save and keep going' }));
  await tap(f, f.getByRole('button', { name: /Open Riley's plan/ }));
  t = await txt(f);
  ok(/Stage 1: Is this a business/.test(t) && /Stage 2/.test(t), 'C: founder plan in stages, with the why for each step');
  ok(/Write down your money picture/.test(t) && /Done in the app/.test(t), 'C: money picture step already ticked by the hand-over');
  console.log('INFO C setup taps: ' + taps);
  await shot(f, 'c2-founder-plan');
  await f.evaluate(() => location.hash = '#/home'); await f.waitForTimeout(200);
  ok(/Stage 1 of 8/i.test(await txt(f)), 'C: Today says what the founder does next');
  await shot(f, 'c3-founder-today');
  const fp = await mk({ width: 390, height: 844 });
  await fp.evaluate(s => { localStorage.setItem('shop-steady-v1', s); }, await f.evaluate(() => localStorage.getItem('shop-steady-v1')));
  await fp.reload(); await fp.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await shot(fp, 'c4-founder-today-phone');
  await fp.evaluate(() => location.hash = '#/ramp'); await fp.waitForTimeout(200);
  await shot(fp, 'c5-founder-plan-phone');
  ok(!f.errs.length && !fp.errs.length, 'C: no page errors ' + f.errs.concat(fp.errs).join(' | '));

  // ---------- D. Expert: basics skipped, no tips, "?" explains any screen ----------
  const e = await mk({ width: 1280, height: 900 });
  await e.evaluate(() => { SSRamp.add({ who: 'Owner', tier: 'owner', track: 'staff', start: SSApp.isoDay(new Date()), mode: 'expert' }); location.hash = '#/ramp'; });
  await e.waitForTimeout(200);
  t = await txt(e);
  ok(!/Front desk basics/.test(t) && /0 of 10 done/.test(t) && /Cash handling/.test(t), 'D: expert plan skips the basics, keeps the store\'s own steps');
  await e.evaluate(() => location.hash = '#/orders'); await e.waitForTimeout(200);
  ok(await e.locator('.coach').count() === 0, 'D: expert sees no tips');
  await e.getByRole('button', { name: 'Help for this screen' }).click(); await e.waitForTimeout(100);
  ok(/Nothing goes to the vendor until you press Send/.test(await txt(e)), 'D: "?" explains the screen');
  await shot(e, 'd1-expert-explain');
  ok(!e.errs.length, 'D: no page errors ' + e.errs.join(' | '));

  // ---------- E. June: help as a conversation ----------
  const j = await mk({ width: 1280, height: 900 });
  const last = p => p.locator('.junelog .junerow').last().innerText();
  ok(/Start here/i.test(await j.locator('main .todayhelp .nextup').innerText()), 'E: Today opens with the one next step, as a plain card');
  ok(!/June/.test(await j.locator('main').innerText()) && !/June/.test(await j.locator('.junefab').count() ? await j.locator('.junefab').getAttribute('aria-label') : ''), 'E: no unexplained character on Today (Christian, Dec 9)');
  ok(await j.locator('main .june input, main .junepanel').count() === 0, 'E: Today shows one main thing: no chat card (calm opening, Dec 9)');
  ok(await j.locator('main form.askline').count() === 1, 'E: on Today, asking is one slim line (Dec 11: "a chat box that can be minimal")');
  await j.locator('main form.askline input').fill('what\'s next'); await j.locator('main form.askline input').press('Enter'); await j.waitForTimeout(300);
  const J = '.junesheet';
  ok(/Set the store up so anyone can run it|Get your store running/.test(await last(j)), 'E: asking "what\'s next" answers in the chat');
  await j.locator(J+' input').fill('do we need insurance'); await j.locator(J+' input').press('Enter'); await j.waitForTimeout(150);
  ok(await j.locator(J+' .junehit').count() >= 1 && /Insurance/.test(await j.locator(J+' .junehit').first().innerText()), 'E: a typed question finds the lesson');
  ok(await j.locator(J+' .bub.mentor').count() === 1 && /Veronica|Augustus|Roscoe/.test(await last(j)), 'E: a mentor chimes in with their own bubble and face');
  await shot(j, 'e1-june-today-mentor');
  await j.locator(J+' .chat-chips button', { hasText: 'Ask a mentor' }).click(); await j.waitForTimeout(150);
  await j.locator(J+' .junelog button', { hasText: /^Roscoe/ }).last().click(); await j.waitForTimeout(150);
  ok(/Hi, I'm Roscoe/.test(await last(j)), 'E: "Ask a mentor" lets you pick who to talk to');
  await j.locator(J+' input').fill('zzqx flibber'); await j.locator(J+' input').press('Enter'); await j.waitForTimeout(150);
  ok(/I don't know that one yet/.test(await last(j)), 'E: says honestly when it doesn\'t know');
  await j.keyboard.press('Escape'); await j.waitForTimeout(100);
  await j.evaluate(() => location.hash = '#/orders'); await j.waitForTimeout(300);
  ok(await j.locator('.junefab').isVisible(), 'E: the small "?" button waits on every other screen');
  await j.locator('.junefab').click(); await j.waitForTimeout(150);
  await j.locator('.junesheet .chat-chips button', { hasText: 'What is this screen for?' }).click(); await j.waitForTimeout(150);
  ok(/Nothing goes to the vendor until you press Send/.test(await last(j)), 'E: the helper explains the screen you are on');
  await shot(j, 'e2-june-sheet-orders');
  await j.keyboard.press('Escape'); await j.waitForTimeout(100);
  ok(await j.locator('.junesheet').isHidden() && await j.locator('.junefab').isVisible(), 'E: Escape closes the helper');
  const jp = await mk({ width: 390, height: 844 });
  await view(jp, 'staff', '#/home'); await jp.waitForTimeout(200);
  await jp.locator('main form.askline button').click(); await jp.waitForTimeout(150); // Today asks through its one slim line (the corner "?" is for other screens)
  ok(await jp.locator('.junesheet .chat-chips button', { hasText: 'Ask a mentor' }).count() === 0, 'E: Front desk gets help without the mentors');
  await jp.locator('.junesheet .chat-chips button', { hasText: 'Something\'s broken' }).click(); await jp.waitForTimeout(150);
  ok(/call 911 first/.test(await last(jp)), 'E: "Something\'s broken" starts with safety');
  await shot(jp, 'e3-june-frontdesk-phone');
  await jp.keyboard.press('Escape'); await jp.evaluate(() => location.hash = '#/count'); await jp.waitForTimeout(300);
  await jp.locator('.junefab').click(); await jp.waitForTimeout(150);
  await shot(jp, 'e4-june-sheet-phone');
  ok(!j.errs.length && !jp.errs.length, 'E: no page errors ' + j.errs.concat(jp.errs).join(' | '));

  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
